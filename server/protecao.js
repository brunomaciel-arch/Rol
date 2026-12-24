// Proteção contra perda de dados: cópia automática, cifrada, numa SEGUNDA pasta escolhida
// pela igreja (pendrive, HD externo, pasta sincronizada do Google Drive/OneDrive/Dropbox).
//
// Quando copia:
//   • ao abrir a igreja, se a última cópia externa tiver mais de 20 horas;
//   • ao fechar a igreja ou o aplicativo, se algo foi alterado na sessão;
//   • quando o usuário pede ("Copiar agora").
// Os anexos dos documentos vão uma vez só, cifrados, para a pasta "… - anexos" ao lado das cópias;
// ao restaurar uma cópia dali, o Rol os encontra sozinho.
// Guarda as 10 cópias mais recentes de cada igreja na pasta. Os arquivos são os mesmos .sipb
// cifrados: abrem com a senha ou com a chave de recuperação da igreja.

import fs from 'node:fs';
import path from 'node:path';
import { db, perfil, imagemCifrada } from './db.js';
import { copiarAnexos } from './anexos.js';
import { registrar, registrarErro } from './registro.js';

const MANTER = 10;
const INTERVALO_MS = 20 * 60 * 60 * 1000;
let alterado = false;

const meta = (k) => db().prepare('SELECT valor FROM meta WHERE chave = ?').get(k)?.valor ?? null;
function definir(k, v) {
  if (v == null) db().prepare('DELETE FROM meta WHERE chave = ?').run(k);
  else db().prepare('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(k, v);
}

export const marcarAlteracao = () => (alterado = true);

function nomeBase() {
  const nome = db().prepare('SELECT nome FROM igreja WHERE id = 1').get()?.nome || perfil();
  return `Rol - ${nome.replace(/[^\p{L}\p{N} _.-]/gu, '').trim()} (${perfil()})`;
}

function carimboLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}`;
}

export function configuracaoExterna() {
  const pasta = meta('backup_externo_pasta');
  const ultimo = meta('backup_externo_ultimo');
  const erroUltimo = meta('backup_externo_erro');
  let copias = [];
  let disponivel = null;
  if (pasta) {
    disponivel = fs.existsSync(pasta);
    if (disponivel) {
      const base = nomeBase();
      try {
        copias = fs
          .readdirSync(pasta)
          .filter((f) => f.startsWith(base) && f.endsWith('.sipb'))
          .map((f) => ({ arquivo: f, tamanho: fs.statSync(path.join(pasta, f)).size, criado: fs.statSync(path.join(pasta, f)).mtime.toISOString() }))
          .sort((a, b) => (a.criado < b.criado ? 1 : -1));
      } catch {
        disponivel = false;
      }
    }
  }
  const dias = ultimo ? Math.floor((Date.now() - Date.parse(ultimo)) / 86400000) : null;
  return { pasta, disponivel, ultimo, dias, erro: erroUltimo, copias };
}

export function definirPastaExterna(pasta) {
  if (pasta == null || pasta === '') {
    definir('backup_externo_pasta', null);
    definir('backup_externo_erro', null);
    return;
  }
  const p = path.resolve(String(pasta));
  if (!fs.existsSync(p) || !fs.statSync(p).isDirectory()) throw Object.assign(new Error('Pasta não encontrada.'), { status: 400 });
  definir('backup_externo_pasta', p);
  definir('backup_externo_erro', null);
}

/** Copia a igreja aberta para a pasta externa. Retorna o caminho, ou null se não configurada. */
export function copiarParaExterna(motivo = 'manual') {
  const pasta = meta('backup_externo_pasta');
  if (!pasta) return null;
  try {
    if (!fs.existsSync(pasta)) throw new Error('Pasta indisponível (pendrive ou HD externo desconectado?).');
    const base = nomeBase();
    const destino = path.join(pasta, `${base} ${carimboLocal()}.sipb`);
    copiarAnexos(db(), perfil(), path.join(pasta, `${base} - anexos`));
    const tmp = `${destino}.tmp`;
    fs.writeFileSync(tmp, imagemCifrada());
    fs.renameSync(tmp, destino);
    const antigas = fs
      .readdirSync(pasta)
      .filter((f) => f.startsWith(base) && f.endsWith('.sipb'))
      .map((f) => ({ f, t: fs.statSync(path.join(pasta, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t)
      .slice(MANTER);
    for (const a of antigas) fs.rmSync(path.join(pasta, a.f), { force: true });
    definir('backup_externo_ultimo', new Date().toISOString());
    definir('backup_externo_erro', null);
    alterado = false;
    registrar('info', `Backup externo (${motivo}) concluído`);
    return destino;
  } catch (e) {
    definir('backup_externo_erro', e.message);
    registrarErro(`Backup externo (${motivo}) falhou`, e);
    if (motivo === 'manual') throw Object.assign(new Error(`Não foi possível copiar: ${e.message}`), { status: 409 });
    return null;
  }
}

/** Ao abrir a igreja: copia se a última cópia externa for antiga. */
export function backupExternoAoAbrir() {
  alterado = false;
  const ultimo = meta('backup_externo_ultimo');
  if (!ultimo || Date.now() - Date.parse(ultimo) > INTERVALO_MS) copiarParaExterna('abertura');
}

/** Ao fechar a igreja ou o aplicativo: copia se houve alteração. */
export function backupExternoAoFechar() {
  try {
    db();
  } catch {
    return; // nenhuma igreja aberta
  }
  if (alterado) copiarParaExterna('fechamento');
}
