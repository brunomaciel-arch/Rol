// Proteção dos dados de cada igreja.
//
// Cada igreja tem uma senha aleatória, gerada na criação, e pode ter também uma CHAVE DE
// RECUPERAÇÃO (para imprimir e guardar com o pastor ou o Conselho). O arquivo da igreja (.sipb)
// guarda o banco SQLite inteiro cifrado com AES-256-GCM; sem a senha ou a chave de recuperação
// não é possível lê-lo nem alterá-lo (o GCM detecta qualquer adulteração).
//
// Formato v3 (atual): igual ao v2, com o banco COMPACTADO (gzip) antes de cifrar.
// Formato v2 (até a 1.4, ainda lido):
//   "SIPB" (4) · 2 (1) · tamanho do cabeçalho (4, BE) · cabeçalho JSON · iv (12) · tag (16) · dados
//   O banco é cifrado com uma CHAVE DE DADOS aleatória. O cabeçalho traz "cofres" (slots): a chave
//   de dados cifrada uma vez com a senha e, se houver, outra vez com a chave de recuperação
//   (cada cofre: scrypt + AES-256-GCM). Qualquer um dos dois segredos abre o arquivo.
// Formato v1 (versões anteriores, ainda lido):
//   "SIPB" (4) · 1 (1) · sal (16) · iv (12) · tag (16) · dados — chave derivada direto da senha.

import crypto from 'node:crypto';
import zlib from 'node:zlib';

const MAGICO = Buffer.from('SIPB');
const VERSAO = 1;
const VERSAO2 = 2;
const VERSAO3 = 3;
const CAB = 4 + 1 + 16 + 12 + 16;
// Alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L): 31 símbolos ≈ 4,95 bits cada.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const POR_GRUPO = 4;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function erroSenha(status, mensagem, codigo) {
  return Object.assign(new Error(mensagem), { status, codigo });
}

function aleatoria(grupos) {
  const g = [];
  for (let i = 0; i < grupos; i++) {
    let s = '';
    for (let j = 0; j < POR_GRUPO; j++) s += ALFABETO[crypto.randomInt(ALFABETO.length)];
    g.push(s);
  }
  return g.join('-');
}

/** Senha aleatória no formato XXXX-XXXX-XXXX-XXXX-XXXX-XXXX (~118 bits de entropia). */
export const gerarSenha = () => aleatoria(6);

/** Chave de recuperação: 8 grupos de 4 (~158 bits), distinta da senha pelo tamanho. */
export const gerarChaveRecuperacao = () => aleatoria(8);

/** Aceita a senha digitada com ou sem hífens, espaços ou minúsculas. */
export function normalizarSenha(senha) {
  return String(senha || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function formatarSenha(senha) {
  return normalizarSenha(senha).match(/.{1,4}/g)?.join('-') ?? '';
}

export function derivarChave(senha, sal) {
  return crypto.scryptSync(normalizarSenha(senha), sal, 32, SCRYPT);
}

/**
 * Senha escolhida pela própria pessoa (tesouraria, gabinete pastoral): diferencia maiúsculas e
 * minúsculas e aceita símbolos — só unifica a forma Unicode (acentos digitados de jeitos diferentes).
 */
export const normalizarSenhaLivre = (senha) => String(senha ?? '').normalize('NFKC');

function derivarChaveLivre(senha, sal) {
  return crypto.scryptSync(normalizarSenhaLivre(senha), sal, 32, SCRYPT);
}

export function novoSal() {
  return crypto.randomBytes(16);
}

export function ehArquivoProtegido(buf) {
  return Buffer.isBuffer(buf) && buf.length > CAB && buf.subarray(0, 4).equals(MAGICO);
}

const versaoDe = (buf) => (ehArquivoProtegido(buf) ? buf[4] : null);
const temCofres = (buf) => [VERSAO2, VERSAO3].includes(versaoDe(buf));
/** Decifra o corpo de um arquivo com cofres (v2 ou v3, este compactado). */
function abrirCorpo(buf, chaveDados, iv, tag, corpo) {
  const dados = desgcm(chaveDados, iv, tag, corpo);
  return versaoDe(buf) === VERSAO3 ? zlib.gunzipSync(dados) : dados;
}

export function cifrarGcm(chave, dados) {
  return gcm(chave, dados);
}

export function decifrarGcm(chave, iv, tag, corpo) {
  return desgcm(chave, iv, tag, corpo);
}

function gcm(chave, dados) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return { iv, tag: c.getAuthTag(), corpo };
}

function desgcm(chave, iv, tag, corpo) {
  const d = crypto.createDecipheriv('aes-256-gcm', chave, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(corpo), d.final()]);
}

// ---------------------------------------------------------------- formato v1 (legado)
export function cifrar(dados, chave, sal) {
  const { iv, tag, corpo } = gcm(chave, dados);
  return Buffer.concat([MAGICO, Buffer.from([VERSAO]), sal, iv, tag, corpo]);
}

/** Lê o sal do cabeçalho v1 (para derivar a chave antes de decifrar). */
export function salDe(buf) {
  if (!ehArquivoProtegido(buf)) throw erroSenha(422, 'Arquivo não reconhecido como dados protegidos do Rol.');
  if (buf[4] !== VERSAO) throw erroSenha(422, 'Versão do arquivo protegido não suportada.');
  return buf.subarray(5, 21);
}

/** Decifra um arquivo v1 com a chave; lança "senha incorreta" se a autenticação falhar. */
export function decifrar(buf, chave) {
  salDe(buf);
  try {
    return desgcm(chave, buf.subarray(21, 33), buf.subarray(33, 49), buf.subarray(CAB));
  } catch {
    throw erroSenha(401, 'Senha incorreta.', 'SENHA_INCORRETA');
  }
}

// ---------------------------------------------------------------- formato v2 (cofres)
/**
 * Cofre: a chave de dados cifrada com um segredo (senha ou chave de recuperação).
 * modo 'livre': senha escolhida pela pessoa (ver normalizarSenhaLivre); sem modo: senha gerada pelo Rol.
 */
export function criarCofre(tipo, segredo, chaveDados, modo = null) {
  const sal = novoSal();
  const k = modo === 'livre' ? derivarChaveLivre(segredo, sal) : derivarChave(segredo, sal);
  const { iv, tag, corpo } = gcm(k, chaveDados);
  return { tipo, ...(modo ? { modo } : {}), sal: sal.toString('base64'), iv: iv.toString('base64'), tag: tag.toString('base64'), chave: corpo.toString('base64') };
}

function abrirCofre(cofre, segredo) {
  try {
    const sal = Buffer.from(cofre.sal, 'base64');
    const k = cofre.modo === 'livre' ? derivarChaveLivre(segredo, sal) : derivarChave(segredo, sal);
    return desgcm(k, Buffer.from(cofre.iv, 'base64'), Buffer.from(cofre.tag, 'base64'), Buffer.from(cofre.chave, 'base64'));
  } catch {
    return null;
  }
}

/** Sessão nova de uma igreja: chave de dados aleatória + cofre da senha. */
export function novaSessao(senha) {
  const chaveDados = crypto.randomBytes(32);
  return { chaveDados, cofres: [criarCofre('senha', senha, chaveDados)] };
}

/** Acrescenta (ou troca) o cofre da chave de recuperação. Retorna a sessão atualizada. */
export function comRecuperacao(sessao, chaveRecuperacao) {
  return { ...sessao, cofres: [...sessao.cofres.filter((c) => c.tipo !== 'recuperacao'), criarCofre('recuperacao', chaveRecuperacao, sessao.chaveDados)] };
}

export const temRecuperacao = (sessao) => !!sessao?.cofres?.some((c) => c.tipo === 'recuperacao');

/** Sessão nova protegida por uma senha escolhida pela pessoa (áreas com senha própria). */
export function novaSessaoLivre(senha) {
  const chaveDados = crypto.randomBytes(32);
  return { chaveDados, cofres: [criarCofre('senha', senha, chaveDados, 'livre')] };
}

/** Troca a senha (livre) de uma sessão, mantendo a chave de dados e o cofre de recuperação. */
export function comSenhaLivre(sessao, senha) {
  return { ...sessao, cofres: [...sessao.cofres.filter((c) => c.tipo !== 'senha'), criarCofre('senha', senha, sessao.chaveDados, 'livre')] };
}

/**
 * Abre um arquivo v2 tentando só os cofres dos tipos indicados (ex.: ['senha'] ou ['recuperacao']).
 * Retorna { dados, sessao, via } ou lança "senha incorreta".
 */
export function abrirComCofre(buf, segredo, tipos) {
  if (!String(segredo ?? '').trim()) throw erroSenha(401, 'Informe a senha.', 'SENHA_INCORRETA');
  if (!temCofres(buf)) throw erroSenha(422, 'Dados protegidos em formato não reconhecido.');
  const { cofres, iv, tag, corpo } = lerV2(buf);
  for (const cofre of cofres.filter((c) => tipos.includes(c.tipo))) {
    const chaveDados = abrirCofre(cofre, segredo);
    if (!chaveDados) continue;
    try {
      return { dados: abrirCorpo(buf, chaveDados, iv, tag, corpo), sessao: { chaveDados, cofres }, via: cofre.tipo };
    } catch {
      throw erroSenha(422, 'Dados protegidos corrompidos ou adulterados.');
    }
  }
  throw erroSenha(401, tipos.includes('recuperacao') && !tipos.includes('senha') ? 'Chave de recuperação incorreta.' : 'Senha incorreta.', 'SENHA_INCORRETA');
}

/**
 * Decifra um arquivo v2 com a chave de dados de uma sessão já aberta (sem pedir a senha).
 * Retorna os dados e a sessão do arquivo, ou null se o arquivo usa outra chave de dados.
 */
export function abrirComChaveDados(buf, chaveDados) {
  if (!temCofres(buf)) return null;
  const { cofres, iv, tag, corpo } = lerV2(buf);
  try {
    return { dados: abrirCorpo(buf, chaveDados, iv, tag, corpo), sessao: { chaveDados, cofres } };
  } catch {
    return null;
  }
}

export function cifrarArquivo(dados, sessao) {
  const cab = Buffer.from(JSON.stringify({ cofres: sessao.cofres }), 'utf8');
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(cab.length);
  const { iv, tag, corpo } = gcm(sessao.chaveDados, zlib.gzipSync(dados, { level: 5 }));
  return Buffer.concat([MAGICO, Buffer.from([VERSAO3]), tam, cab, iv, tag, corpo]);
}

function lerV2(buf) {
  const tam = buf.readUInt32BE(5);
  const ini = 9 + tam;
  if (tam > 64 * 1024 || buf.length < ini + 28) throw erroSenha(422, 'Arquivo protegido corrompido.');
  let cab;
  try {
    cab = JSON.parse(buf.subarray(9, ini).toString('utf8'));
  } catch {
    throw erroSenha(422, 'Arquivo protegido corrompido.');
  }
  return { cofres: cab.cofres ?? [], iv: buf.subarray(ini, ini + 12), tag: buf.subarray(ini + 12, ini + 28), corpo: buf.subarray(ini + 28) };
}

/** Diz se o arquivo pode ser aberto com uma chave de recuperação. */
export function arquivoTemRecuperacao(buf) {
  return temCofres(buf) && lerV2(buf).cofres.some((c) => c.tipo === 'recuperacao');
}

/**
 * Abre um arquivo protegido (v1 ou v2) com a senha OU a chave de recuperação.
 * Retorna { dados, sessao, via } — a sessão (sempre v2) serve para gravar de volta.
 * Um arquivo v1 é aberto pela senha e recebe uma sessão v2 nova (migração automática).
 */
export function abrirComSenha(buf, segredo) {
  if (!normalizarSenha(segredo)) throw erroSenha(401, 'Informe a senha da igreja.', 'SENHA_INCORRETA');
  const v = versaoDe(buf);
  if (v === VERSAO) {
    const chave = derivarChave(segredo, Buffer.from(salDe(buf)));
    return { dados: decifrar(buf, chave), sessao: novaSessao(segredo), via: 'senha' };
  }
  if (!temCofres(buf)) throw erroSenha(422, ehArquivoProtegido(buf) ? 'Versão do arquivo protegido não suportada.' : 'Arquivo não reconhecido como dados protegidos do Rol.');
  const { cofres, iv, tag, corpo } = lerV2(buf);
  // A chave de recuperação tem 32 caracteres; a senha, 24: tenta primeiro o cofre provável.
  const provavel = normalizarSenha(segredo).length > 24 ? 'recuperacao' : 'senha';
  const ordem = [...cofres].sort((a, b) => (b.tipo === provavel) - (a.tipo === provavel));
  for (const cofre of ordem) {
    const chaveDados = abrirCofre(cofre, segredo);
    if (!chaveDados) continue;
    try {
      return { dados: abrirCorpo(buf, chaveDados, iv, tag, corpo), sessao: { chaveDados, cofres }, via: cofre.tipo };
    } catch {
      throw erroSenha(422, 'Arquivo protegido corrompido ou adulterado.');
    }
  }
  throw erroSenha(401, provavel === 'recuperacao' ? 'Chave de recuperação incorreta.' : 'Senha incorreta.', 'SENHA_INCORRETA');
}

export function senhasIguais(a, b) {
  const x = Buffer.from(normalizarSenha(a));
  const y = Buffer.from(normalizarSenha(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---------------------------------------------------------------- formulário de cadastro
// Cada igreja tem um par de chaves RSA-OAEP. A chave PÚBLICA vai embutida no formulário
// avulso: o navegador de quem preenche cifra a resposta (AES-256-GCM, com a chave AES
// protegida pela RSA). A chave PRIVADA fica dentro do banco cifrado da igreja — só o
// aplicativo, com a igreja aberta, consegue ler as respostas.

export function gerarParChavesFormulario() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'der' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publica: publicKey.toString('base64'), privada: privateKey, impressao: impressaoChave(publicKey.toString('base64')) };
}

/** Identificador curto da chave pública: liga uma resposta à igreja que gerou o formulário. */
export function impressaoChave(publicaB64) {
  return crypto.createHash('sha256').update(Buffer.from(publicaB64, 'base64')).digest('hex').slice(0, 16);
}

/** Decifra uma resposta (.sipc) produzida pelo formulário. */
export function decifrarCadastro(resposta, privadaPem) {
  let chaveAes;
  try {
    chaveAes = crypto.privateDecrypt(
      { key: privadaPem, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(resposta.chave, 'base64'),
    );
    const iv = Buffer.from(resposta.iv, 'base64');
    const bruto = Buffer.from(resposta.dados, 'base64');
    // WebCrypto entrega texto cifrado || tag (16 bytes)
    const d = crypto.createDecipheriv('aes-256-gcm', chaveAes, iv);
    d.setAuthTag(bruto.subarray(bruto.length - 16));
    const claro = Buffer.concat([d.update(bruto.subarray(0, bruto.length - 16)), d.final()]);
    return JSON.parse(claro.toString('utf8'));
  } catch {
    throw erroSenha(422, 'Não foi possível ler o cadastro: arquivo corrompido ou de outra igreja.');
  }
}
