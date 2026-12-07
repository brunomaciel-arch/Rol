// Proteção dos dados de cada igreja.
//
// Cada igreja tem uma senha aleatória, gerada na criação. O arquivo da igreja (.sipb) guarda
// o banco SQLite inteiro cifrado com AES-256-GCM; a chave é derivada da senha por scrypt.
// Sem a senha não é possível ler nem alterar o arquivo (o GCM detecta qualquer adulteração).
//
// Formato .sipb:  "SIPB" (4) · versão (1) · sal (16) · iv (12) · tag (16) · dados cifrados

import crypto from 'node:crypto';

const MAGICO = Buffer.from('SIPB');
const VERSAO = 1;
const CAB = 4 + 1 + 16 + 12 + 16;
// Alfabeto sem caracteres ambíguos (sem 0/O, 1/I/L): 31 símbolos ≈ 4,95 bits cada.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const GRUPOS = 6;
const POR_GRUPO = 4;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function erroSenha(status, mensagem, codigo) {
  return Object.assign(new Error(mensagem), { status, codigo });
}

/** Senha aleatória no formato XXXX-XXXX-XXXX-XXXX-XXXX-XXXX (~118 bits de entropia). */
export function gerarSenha() {
  const grupos = [];
  for (let g = 0; g < GRUPOS; g++) {
    let s = '';
    for (let i = 0; i < POR_GRUPO; i++) s += ALFABETO[crypto.randomInt(ALFABETO.length)];
    grupos.push(s);
  }
  return grupos.join('-');
}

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

export function novoSal() {
  return crypto.randomBytes(16);
}

export function ehArquivoProtegido(buf) {
  return Buffer.isBuffer(buf) && buf.length > CAB && buf.subarray(0, 4).equals(MAGICO);
}

export function cifrar(dados, chave, sal) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([MAGICO, Buffer.from([VERSAO]), sal, iv, c.getAuthTag(), corpo]);
}

/** Lê o sal do cabeçalho (para derivar a chave antes de decifrar). */
export function salDe(buf) {
  if (!ehArquivoProtegido(buf)) throw erroSenha(422, 'Arquivo não reconhecido como dados protegidos do Rol.');
  if (buf[4] !== VERSAO) throw erroSenha(422, 'Versão do arquivo protegido não suportada.');
  return buf.subarray(5, 21);
}

/** Decifra com a chave; lança "senha incorreta" se a autenticação falhar. */
export function decifrar(buf, chave) {
  salDe(buf);
  const iv = buf.subarray(21, 33);
  const tag = buf.subarray(33, 49);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', chave, iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(buf.subarray(CAB)), d.final()]);
  } catch {
    throw erroSenha(401, 'Senha incorreta.', 'SENHA_INCORRETA');
  }
}

/** Decifra um arquivo .sipb a partir da senha. */
export function abrirComSenha(buf, senha) {
  if (!normalizarSenha(senha)) throw erroSenha(401, 'Informe a senha da igreja.', 'SENHA_INCORRETA');
  const sal = Buffer.from(salDe(buf));
  const chave = derivarChave(senha, sal);
  return { dados: decifrar(buf, chave), chave, sal };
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
