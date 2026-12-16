/**
 * Rol — ponte com o Google Drive
 * ==============================
 *
 * Este script roda na conta Google da igreja e faz duas coisas:
 *
 *  1. CAIXA DE ENTRADA DO FORMULÁRIO
 *     O formulário de cadastro (no celular de quem preenche) envia o cadastro já CIFRADO para cá.
 *     O script só guarda o arquivo na pasta "Rol/Cadastros recebidos" do Drive. Ele não consegue
 *     ler o conteúdo: só o Rol da igreja tem a chave para abrir.
 *
 *  2. SINCRONIZAÇÃO DA BASE DA IGREJA
 *     O Rol envia e baixa o arquivo da igreja (.sipb), que também já sai cifrado com a senha da
 *     igreja. O script guarda as últimas versões em "Rol/Bases", confere se ninguém salvou por cima
 *     (versão) e controla a trava "em uso em outro computador".
 *
 * Quem pode o quê:
 *  - Qualquer pessoa com o endereço do script pode DEPOSITAR um cadastro (nada mais).
 *  - Ler cadastros, enviar e baixar bases exige a CHAVE abaixo, que só o Rol conhece.
 *
 * Não altere nada abaixo desta linha, exceto se souber o que está fazendo.
 * O próprio Rol preenche a CONFIG quando você clica em "Copiar script".
 */

const CONFIG = {
  // Chave secreta gerada pelo Rol (não compartilhe). O Rol a preenche automaticamente.
  CHAVE: '__CHAVE_DO_ROL__',
  // Impressões das chaves dos formulários desta conta. Vazio = aceita cadastros de qualquer igreja do Rol.
  IMPRESSOES: [],
  // Manda um e-mail (sem dados pessoais) para esta conta quando chega um cadastro novo.
  AVISAR_POR_EMAIL: true,
  // Nome da pasta principal no Drive.
  PASTA: 'Rol',
  // Quantas versões anteriores de cada base guardar (cópias de segurança).
  MANTER_VERSOES: 10,
  // Proteções da caixa de entrada pública.
  LIMITE_CADASTRO_KB: 256,
  LIMITE_CADASTROS_POR_HORA: 60,
  // Tempo da trava "em uso" sem renovação (o Rol renova enquanto está aberto).
  TRAVA_MINUTOS: 10,
};

const VERSAO_SCRIPT = 1;
const PASTAS = { bases: 'Bases', recebidos: 'Cadastros recebidos', importados: 'Cadastros importados' };

// ---------------------------------------------------------------------------- instalação

/** Rode esta função uma vez no editor (botão "Executar") para autorizar o script e criar as pastas. */
function instalar() {
  if (!chaveValida()) throw new Error('A CHAVE não foi preenchida. Copie o script de novo pelo Rol.');
  Object.keys(PASTAS).forEach((k) => subpasta(PASTAS[k]));
  Logger.log('Tudo certo. Pasta "%s" pronta no seu Drive. Agora publique: Implantar → Nova implantação.', CONFIG.PASTA);
}

// ---------------------------------------------------------------------------- entrada

/** Abrir o endereço no navegador mostra só que a ponte está ativa (nenhum dado). */
function doGet() {
  return json({ ok: true, servico: 'rol-ponte', versao: VERSAO_SCRIPT });
}

function doPost(e) {
  const texto = (e && e.postData && e.postData.contents) || '';
  let pedido;
  try {
    pedido = JSON.parse(texto);
  } catch (_) {
    return json({ ok: false, erro: 'pedido_invalido' });
  }
  if (!pedido || typeof pedido !== 'object') return json({ ok: false, erro: 'pedido_invalido' });
  try {
    if (pedido.acao === 'cadastro') return json(receberCadastro(pedido.envelope, texto.length));
    if (!chaveConfere(pedido.chave)) return json({ ok: false, erro: 'chave_invalida' });
    const acoes = {
      estado: estado,
      enviar_base: enviarBase,
      baixar_base: baixarBase,
      travar: travar,
      liberar: liberar,
      listar_cadastros: listarCadastros,
      baixar_cadastro: baixarCadastro,
      arquivar_cadastro: arquivarCadastro,
    };
    const acao = acoes[pedido.acao];
    if (!acao) return json({ ok: false, erro: 'acao_desconhecida' });
    return json(acao(pedido));
  } catch (err) {
    return json({ ok: false, erro: 'falha', detalhe: String((err && err.message) || err) });
  }
}

// ---------------------------------------------------------------------------- caixa de entrada

function receberCadastro(env, tamanho) {
  if (tamanho > CONFIG.LIMITE_CADASTRO_KB * 1024) return { ok: false, erro: 'grande_demais' };
  const campos = ['chave', 'iv', 'dados'];
  if (!env || env.formato !== 'secretaria-ipb-cadastro' || campos.some((c) => typeof env[c] !== 'string' || !env[c])) {
    return { ok: false, erro: 'formato' };
  }
  if (CONFIG.IMPRESSOES.length && CONFIG.IMPRESSOES.indexOf(env.igreja) < 0) return { ok: false, erro: 'igreja' };
  const envio = String(env.envio || '').replace(/[^a-f0-9]/gi, '').slice(0, 32);
  if (envio.length < 8) return { ok: false, erro: 'formato' };

  // Limite simples contra enxurrada de envios.
  const cache = CacheService.getScriptCache();
  const chaveHora = 'cad:' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHH');
  const n = Number(cache.get(chaveHora) || 0);
  if (n >= CONFIG.LIMITE_CADASTROS_POR_HORA) return { ok: false, erro: 'muitos_envios' };
  cache.put(chaveHora, String(n + 1), 3600);

  const nome = 'cadastro-' + envio + '.sipc';
  // Reenvio do mesmo cadastro (ex.: a pessoa tocou duas vezes): não duplica.
  if (temArquivo(subpasta(PASTAS.recebidos), nome) || temArquivo(subpasta(PASTAS.importados), nome)) {
    return { ok: true, repetido: true };
  }
  // Guarda só os campos conhecidos do envelope cifrado.
  const limpo = {
    formato: env.formato, versao: env.versao, igreja: env.igreja, envio: env.envio,
    chave: env.chave, iv: env.iv, dados: env.dados,
  };
  subpasta(PASTAS.recebidos).createFile(nome, JSON.stringify(limpo), 'application/json');

  if (CONFIG.AVISAR_POR_EMAIL) {
    try {
      MailApp.sendEmail(
        Session.getEffectiveUser().getEmail(),
        'Rol: chegou um cadastro novo',
        'Um novo cadastro de membro foi recebido pelo formulário.\n\n' +
          'Abra o Rol e vá em Cadastros para importar. O conteúdo está protegido e não aparece neste e-mail.'
      );
    } catch (_) {
      /* o aviso nunca pode impedir o recebimento */
    }
  }
  return { ok: true };
}

function listarCadastros() {
  const lista = [];
  const it = subpasta(PASTAS.recebidos).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    lista.push({ id: f.getId(), nome: f.getName(), recebido_em: f.getDateCreated().toISOString(), tamanho: f.getSize() });
  }
  lista.sort((a, b) => (a.recebido_em < b.recebido_em ? -1 : 1));
  return { ok: true, cadastros: lista };
}

function baixarCadastro(p) {
  const f = arquivoNaPasta(p.id, PASTAS.recebidos);
  if (!f) return { ok: false, erro: 'nao_encontrado' };
  return { ok: true, nome: f.getName(), texto: f.getBlob().getDataAsString() };
}

/** Depois de importar, o Rol move o cadastro para "Cadastros importados". */
function arquivarCadastro(p) {
  const f = arquivoNaPasta(p.id, PASTAS.recebidos);
  if (!f) return { ok: false, erro: 'nao_encontrado' };
  f.moveTo(subpasta(PASTAS.importados));
  return { ok: true };
}

// ---------------------------------------------------------------------------- bases das igrejas

function estado(p) {
  const props = PropertiesService.getScriptProperties();
  if (p.igreja) {
    const id = idIgreja(p.igreja);
    return { ok: true, base: lerMeta(id), trava: travaAtiva(id), versoes: versoesDe(id) };
  }
  const bases = [];
  const todas = props.getProperties();
  Object.keys(todas).forEach((k) => {
    if (k.indexOf('base:') === 0) bases.push(Object.assign({ igreja: k.slice(5) }, JSON.parse(todas[k])));
  });
  return { ok: true, bases: bases, versao_script: VERSAO_SCRIPT };
}

function enviarBase(p) {
  const id = idIgreja(p.igreja);
  const dispositivo = texto(p.dispositivo, 80);
  if (!dispositivo) return { ok: false, erro: 'dispositivo' };
  if (typeof p.dados !== 'string' || !p.dados) return { ok: false, erro: 'dados' };

  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    const meta = lerMeta(id);
    const atual = meta ? meta.versao : 0;
    // Só aceita se quem envia partiu da versão que está na nuvem — senão apagaria o trabalho de outro computador.
    if (Number(p.versao_base) !== atual) {
      return { ok: false, erro: 'conflito', versao_atual: atual, por: meta && meta.por, em: meta && meta.em };
    }
    const emUso = travaAtiva(id);
    if (emUso && emUso.dispositivo !== dispositivo) return { ok: false, erro: 'em_uso', trava: emUso };

    const bytes = Utilities.base64Decode(p.dados);
    // Todo arquivo de igreja do Rol começa com "SIPB" e já está cifrado.
    if (bytes.length < 40 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'SIPB') {
      return { ok: false, erro: 'nao_e_base_do_rol' };
    }
    const hash = hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
    if (p.sha256 && p.sha256 !== hash) return { ok: false, erro: 'corrompido_no_envio' };

    const nova = atual + 1;
    const nome = id + '__v' + ('00000' + nova).slice(-6) + '.sipb';
    const arquivo = subpasta(PASTAS.bases).createFile(Utilities.newBlob(bytes, 'application/octet-stream', nome));
    const novaMeta = {
      versao: nova, arquivo: arquivo.getId(), tamanho: bytes.length, sha256: hash,
      em: new Date().toISOString(), por: dispositivo, nome: texto(p.nome, 120) || (meta && meta.nome) || '',
    };
    PropertiesService.getScriptProperties().setProperty('base:' + id, JSON.stringify(novaMeta));
    podarVersoes(id);
    return { ok: true, versao: nova, sha256: hash };
  } finally {
    trava.releaseLock();
  }
}

function baixarBase(p) {
  const id = idIgreja(p.igreja);
  const meta = lerMeta(id);
  if (!meta) return { ok: false, erro: 'nao_encontrada' };
  let arquivo;
  let versao = meta.versao;
  if (p.versao && Number(p.versao) !== meta.versao) {
    // Restaurar uma versão anterior guardada.
    versao = Number(p.versao);
    const nome = id + '__v' + ('00000' + versao).slice(-6) + '.sipb';
    const it = subpasta(PASTAS.bases).getFilesByName(nome);
    if (!it.hasNext()) return { ok: false, erro: 'versao_nao_encontrada' };
    arquivo = it.next();
  } else {
    arquivo = DriveApp.getFileById(meta.arquivo);
  }
  const bytes = arquivo.getBlob().getBytes();
  return {
    ok: true, versao: versao, versao_atual: meta.versao, em: meta.em, por: meta.por,
    sha256: hex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes)),
    dados: Utilities.base64Encode(bytes),
  };
}

/** Marca a igreja como "em uso" neste computador. Com forcar:true, assume a trava de outro (ex.: computador que travou). */
function travar(p) {
  const id = idIgreja(p.igreja);
  const dispositivo = texto(p.dispositivo, 80);
  if (!dispositivo) return { ok: false, erro: 'dispositivo' };
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const atual = travaAtiva(id);
    if (atual && atual.dispositivo !== dispositivo && !p.forcar) return { ok: false, erro: 'em_uso', trava: atual };
    const nova = {
      dispositivo: dispositivo, nome: texto(p.nome, 80),
      ate: new Date(Date.now() + CONFIG.TRAVA_MINUTOS * 60000).toISOString(),
    };
    PropertiesService.getScriptProperties().setProperty('trava:' + id, JSON.stringify(nova));
    return { ok: true, trava: nova };
  } finally {
    lock.releaseLock();
  }
}

function liberar(p) {
  const id = idIgreja(p.igreja);
  const atual = travaAtiva(id);
  if (atual && atual.dispositivo === texto(p.dispositivo, 80)) {
    PropertiesService.getScriptProperties().deleteProperty('trava:' + id);
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------- apoio

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function chaveValida() {
  return typeof CONFIG.CHAVE === 'string' && CONFIG.CHAVE.length >= 32 && CONFIG.CHAVE.indexOf('__') !== 0;
}

/** Compara a chave sem atalhos (o tempo não revela quantos caracteres acertaram). */
function chaveConfere(recebida) {
  if (!chaveValida() || typeof recebida !== 'string' || recebida.length !== CONFIG.CHAVE.length) return false;
  let dif = 0;
  for (let i = 0; i < recebida.length; i++) dif |= recebida.charCodeAt(i) ^ CONFIG.CHAVE.charCodeAt(i);
  return dif === 0;
}

function idIgreja(v) {
  const id = String(v || '');
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)) throw new Error('Identificação de igreja inválida.');
  return id;
}

function texto(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function lerMeta(id) {
  const v = PropertiesService.getScriptProperties().getProperty('base:' + id);
  return v ? JSON.parse(v) : null;
}

function travaAtiva(id) {
  const v = PropertiesService.getScriptProperties().getProperty('trava:' + id);
  if (!v) return null;
  const t = JSON.parse(v);
  return new Date(t.ate).getTime() > Date.now() ? t : null;
}

function versoesDe(id) {
  const lista = [];
  const it = subpasta(PASTAS.bases).getFiles();
  const prefixo = id + '__v';
  while (it.hasNext()) {
    const f = it.next();
    const nome = f.getName();
    if (nome.indexOf(prefixo) === 0) {
      lista.push({ versao: Number(nome.slice(prefixo.length, prefixo.length + 6)), em: f.getDateCreated().toISOString(), tamanho: f.getSize() });
    }
  }
  return lista.sort((a, b) => b.versao - a.versao);
}

/** Mantém só as últimas versões de cada base; as mais antigas vão para a lixeira do Drive. */
function podarVersoes(id) {
  const prefixo = id + '__v';
  const arquivos = [];
  const it = subpasta(PASTAS.bases).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf(prefixo) === 0) arquivos.push(f);
  }
  arquivos.sort((a, b) => (a.getName() < b.getName() ? 1 : -1));
  arquivos.slice(Math.max(1, CONFIG.MANTER_VERSOES)).forEach((f) => f.setTrashed(true));
}

function raiz() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('pasta_raiz');
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (_) {
      /* pasta apagada: cria de novo */
    }
  }
  const nova = DriveApp.createFolder(CONFIG.PASTA);
  props.setProperty('pasta_raiz', nova.getId());
  return nova;
}

function subpasta(nome) {
  const r = raiz();
  const it = r.getFoldersByName(nome);
  return it.hasNext() ? it.next() : r.createFolder(nome);
}

function temArquivo(pasta, nome) {
  return pasta.getFilesByName(nome).hasNext();
}

/** Só devolve o arquivo se ele estiver mesmo na pasta indicada (nada fora dela pode ser lido). */
function arquivoNaPasta(id, nomePasta) {
  if (typeof id !== 'string' || !id) return null;
  let f;
  try {
    f = DriveApp.getFileById(id);
  } catch (_) {
    return null;
  }
  const alvo = subpasta(nomePasta).getId();
  const pais = f.getParents();
  while (pais.hasNext()) if (pais.next().getId() === alvo) return f;
  return null;
}

function hex(bytes) {
  return bytes.map((b) => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
