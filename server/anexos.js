// Arquivos anexados aos documentos, FORA do arquivo da igreja — cada um cifrado com a própria chave.
//
//   dados/anexos/<igreja>/<32 hex>     iv (12) · tag (16) · conteúdo (AES-256-GCM)
//
// A chave de cada arquivo fica na tabela `anexos`, dentro do banco cifrado da igreja: sem a senha
// da igreja, o arquivo não abre. Assim o arquivo da igreja continua pequeno (ele é regravado e
// sincronizado inteiro a cada alteração) e cada anexo viaja uma única vez.
//
// Exportações e backups protegidos escolhidos pela pessoa levam os anexos dentro de si, na tabela
// temporária `anexos_bytes`, que é desfeita ao importar. As cópias automáticas não repetem os
// anexos: eles continuam na pasta por 30 dias depois de deixarem de ser usados.

import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pastaDadosPadrao } from './caminho-dados.js';
import { cifrarGcm, decifrarGcm } from './cripto.js';

export const DIR_ANEXOS = path.join(pastaDadosPadrao(), 'anexos');
const NOME = /^[0-9a-f]{32}$/;
const CARENCIA_MS = 30 * 24 * 60 * 60 * 1000;
const ARQ_ORFAOS = 'sem-uso.json';

export const dirAnexos = (id) => path.join(DIR_ANEXOS, id);

/** Dados de um anexo novo: nome aleatório no disco e chave própria. */
export function novoAnexo(bytes) {
  const chave = crypto.randomBytes(32);
  return { arquivo: crypto.randomBytes(16).toString('hex'), chave: chave.toString('base64'), cifrado: cifrarAnexo(chave, bytes) };
}

function cifrarAnexo(chave, bytes) {
  const { iv, tag, corpo } = cifrarGcm(chave, bytes);
  return Buffer.concat([iv, tag, corpo]);
}

/** Conteúdo do anexo, ou null se o arquivo estiver corrompido ou não for daquela chave. */
export function decifrarAnexo(cifrado, chaveB64) {
  try {
    return decifrarGcm(Buffer.from(chaveB64, 'base64'), cifrado.subarray(0, 12), cifrado.subarray(12, 28), cifrado.subarray(28));
  } catch {
    return null;
  }
}

function gravar(destino, buf) {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(`${destino}.tmp`, buf);
  fs.renameSync(`${destino}.tmp`, destino);
}

export function guardarAnexo(id, arquivo, cifrado) {
  if (!NOME.test(arquivo)) throw new Error('Nome de anexo inválido.');
  gravar(path.join(dirAnexos(id), arquivo), cifrado);
}

export const temAnexo = (id, arquivo) => NOME.test(arquivo) && fs.existsSync(path.join(dirAnexos(id), arquivo));

/** Bytes cifrados do anexo neste computador, ou null. */
export function lerAnexo(id, arquivo) {
  return temAnexo(id, arquivo) ? fs.readFileSync(path.join(dirAnexos(id), arquivo)) : null;
}

const subpastas = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name));
  } catch {
    return [];
  }
};

/**
 * Traz para a igreja os anexos que faltam e que já existem neste computador: de outra igreja da
 * lista (ex.: um backup reimportado) ou de uma pasta "… - anexos" ao lado do arquivo importado.
 */
export function recuperarAnexos(c, id, pastaOrigem = null) {
  const faltam = c.prepare('SELECT arquivo, chave FROM anexos').all().filter((a) => !temAnexo(id, a.arquivo));
  if (!faltam.length) return 0;
  const pastas = [...subpastas(DIR_ANEXOS), ...(pastaOrigem ? subpastas(pastaOrigem).filter((p) => p.endsWith(' - anexos')) : [])];
  let n = 0;
  for (const a of faltam) {
    if (!NOME.test(a.arquivo)) continue;
    for (const p of pastas) {
      try {
        const buf = fs.readFileSync(path.join(p, a.arquivo));
        if (!decifrarAnexo(buf, a.chave)) continue;
        guardarAnexo(id, a.arquivo, buf);
        n++;
        break;
      } catch {
        /* não está nesta pasta */
      }
    }
  }
  return n;
}

/** Anexos que vieram dentro do arquivo importado vão para a pasta da igreja. */
export function absorverAnexos(c, id) {
  if (!c.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'anexos_bytes'").get()) return;
  for (const { arquivo } of c.prepare('SELECT arquivo FROM anexos_bytes').all()) {
    const a = c.prepare('SELECT b.conteudo, a.chave FROM anexos_bytes b JOIN anexos a ON a.arquivo = b.arquivo WHERE b.arquivo = ?').get(arquivo);
    if (a && NOME.test(arquivo) && !temAnexo(id, arquivo)) guardarAnexo(id, arquivo, cifrarAnexo(Buffer.from(a.chave, 'base64'), Buffer.from(a.conteudo)));
  }
  c.exec('DROP TABLE anexos_bytes; VACUUM');
}

export const SQL_BYTES = 'CREATE TABLE anexos_bytes (arquivo TEXT PRIMARY KEY, conteudo BLOB NOT NULL)';

/** Conteúdo (em claro) de cada anexo presente neste computador: [{ arquivo, conteudo }]. */
export function* conteudosAnexos(c, id) {
  for (const a of c.prepare('SELECT arquivo, chave FROM anexos').all()) {
    const buf = lerAnexo(id, a.arquivo);
    const conteudo = buf && decifrarAnexo(buf, a.chave);
    if (conteudo) yield { arquivo: a.arquivo, conteudo };
  }
}

/** Imagem SQLite da igreja com os anexos dentro (para exportar). */
export function imagemComAnexos(c, id) {
  const imagem = c.serialize();
  if (!c.prepare('SELECT 1 FROM anexos LIMIT 1').get()) return Buffer.from(imagem);
  const t = new DatabaseSync(':memory:');
  try {
    t.deserialize(imagem);
    t.exec(SQL_BYTES);
    const ins = t.prepare('INSERT INTO anexos_bytes (arquivo, conteudo) VALUES (?, ?)');
    for (const a of conteudosAnexos(c, id)) ins.run(a.arquivo, a.conteudo);
    return Buffer.from(t.serialize());
  } finally {
    t.close();
  }
}

/** Quantos anexos a igreja tem, quanto ocupam e quantos não estão neste computador. */
export function resumoAnexos(c, id) {
  const l = c.prepare('SELECT arquivo, tamanho FROM anexos').all();
  return { quantidade: l.length, tamanho: l.reduce((s, a) => s + a.tamanho, 0), ausentes: l.filter((a) => !temAnexo(id, a.arquivo)).length };
}

/**
 * Apaga de uma pasta os anexos que a igreja deixou de usar há mais de 30 dias. Até lá, restaurar
 * uma cópia de segurança ainda encontra o arquivo.
 */
export function limparSemUso(c, dir, agora = Date.now()) {
  if (!fs.existsSync(dir)) return;
  const usados = new Set(c.prepare('SELECT arquivo FROM anexos').all().map((a) => a.arquivo));
  const arq = path.join(dir, ARQ_ORFAOS);
  let antes = {};
  try {
    antes = JSON.parse(fs.readFileSync(arq, 'utf8'));
  } catch {
    /* primeira vez */
  }
  const depois = {};
  for (const f of fs.readdirSync(dir)) {
    if (!NOME.test(f) || usados.has(f)) continue;
    const desde = antes[f] ?? agora;
    if (agora - desde > CARENCIA_MS) fs.rmSync(path.join(dir, f), { force: true });
    else depois[f] = desde;
  }
  if (JSON.stringify(antes) !== JSON.stringify(depois)) fs.writeFileSync(arq, JSON.stringify(depois));
}

/** Copia para uma pasta (backup externo) os anexos que ainda não estão lá. */
export function copiarAnexos(c, id, destino) {
  for (const { arquivo } of c.prepare('SELECT arquivo FROM anexos').all()) {
    const alvo = path.join(destino, arquivo);
    if (!temAnexo(id, arquivo) || fs.existsSync(alvo)) continue;
    gravar(alvo, lerAnexo(id, arquivo));
  }
  limparSemUso(c, destino);
}
