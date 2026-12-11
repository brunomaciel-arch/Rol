// Consultas compostas usadas por várias rotas.

import { db } from './db.js';
import { derivarEstado } from './regras/situacao.js';
import { estadoOficio, estadoMandato, progressoMandato } from './regras/oficiais.js';
import { FUNCOES } from './regras/catalogo.js';
import { hojeISO } from './regras/datas.js';

export function cfg() {
  return db().prepare('SELECT * FROM igreja WHERE id = 1').get();
}

export function eventosPorPessoa() {
  const mapa = new Map();
  for (const ev of db().prepare('SELECT * FROM movimentacoes ORDER BY data, id').all()) {
    if (!mapa.has(ev.pessoa_id)) mapa.set(ev.pessoa_id, []);
    mapa.get(ev.pessoa_id).push(ev);
  }
  return mapa;
}

/** Todas as pessoas com estado derivado na data de referência. */
export function membrosComEstado(ref = hojeISO()) {
  const c = cfg();
  const eventos = eventosPorPessoa();
  return db()
    .prepare('SELECT * FROM pessoas ORDER BY nome COLLATE NOCASE')
    .all()
    .map((pessoa) => ({ pessoa, estado: derivarEstado(pessoa, eventos.get(pessoa.id) || [], c, ref) }));
}

export function estadoDe(pessoaId, ref = hojeISO()) {
  const pessoa = db().prepare('SELECT * FROM pessoas WHERE id = ?').get(pessoaId);
  if (!pessoa) return null;
  const eventos = db().prepare('SELECT * FROM movimentacoes WHERE pessoa_id = ? ORDER BY data, id').all(pessoaId);
  return { pessoa, eventos, estado: derivarEstado(pessoa, eventos, cfg(), ref) };
}

/** Ofícios com mandatos e estado derivado. */
export function oficiosDetalhados(ref = hojeISO(), filtroPessoa = null) {
  const c = cfg();
  const sql = `
    SELECT o.*, p.nome AS pessoa_nome, p.genero, p.telefone, p.email
    FROM oficios o LEFT JOIN pessoas p ON p.id = o.pessoa_id
    ${filtroPessoa ? 'WHERE o.pessoa_id = ?' : ''}
    ORDER BY COALESCE(p.nome, o.nome_livre) COLLATE NOCASE`;
  const oficios = filtroPessoa ? db().prepare(sql).all(filtroPessoa) : db().prepare(sql).all();
  const mandatos = db().prepare('SELECT * FROM mandatos ORDER BY inicio DESC').all();
  const porOficio = new Map();
  for (const m of mandatos) {
    if (!porOficio.has(m.oficio_id)) porOficio.set(m.oficio_id, []);
    porOficio.get(m.oficio_id).push({
      ...m,
      estado: estadoMandato(m, c, ref),
      progresso: progressoMandato(m, ref),
      funcao_rotulo: FUNCOES[m.funcao]?.rotulo,
    });
  }
  const estados = new Map();
  return oficios.map((o) => {
    const ms = porOficio.get(o.id) || [];
    let estadoMembro = null;
    if (o.pessoa_id) {
      if (!estados.has(o.pessoa_id)) estados.set(o.pessoa_id, estadoDe(o.pessoa_id, ref)?.estado);
      estadoMembro = estados.get(o.pessoa_id);
    }
    return {
      ...o,
      nome: o.pessoa_nome || o.nome_livre,
      mandatos: ms,
      ...estadoOficio(o, ms, c, ref, estadoMembro),
    };
  });
}

/** pessoa_id -> funções com mandato em exercício. */
export function funcoesAtivas(ref = hojeISO()) {
  const mapa = new Map();
  for (const o of oficiosDetalhados(ref)) {
    if (!o.pessoa_id) continue;
    for (const m of o.ativos) {
      if (!mapa.has(o.pessoa_id)) mapa.set(o.pessoa_id, []);
      mapa.get(o.pessoa_id).push(m.funcao);
    }
  }
  return mapa;
}

// ---------------------------------------------------------------- Conselho e assinaturas
const TITULO = { ministro: 'Rev.', presbitero: 'Presb.', diacono: 'Diác.' };

/** Tira o título que já venha no nome ("Rev. Fulano" → "Fulano"), para não repeti-lo. */
export const semTitulo = (n) => String(n || '').replace(/^(Rev(\.|erendo)?|Revda?\.|Presb(\.|ítero)|Diác(\.|ono)|Pr\.|Pastor)\s+/i, '').trim();
export const comTitulo = (titulo, n) => `${titulo} ${semTitulo(n)}`.trim();

/** "Rev. Fulano" / "Presb. Beltrano" conforme o ofício (sem ofício: só o nome). */
export function nomeComTitulo(pessoaId, nomeLivre = null, ref = hojeISO()) {
  if (!pessoaId) return nomeLivre || '';
  const p = db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(pessoaId);
  if (!p) return nomeLivre || '';
  const of = db().prepare("SELECT oficio FROM oficios WHERE pessoa_id = ? ORDER BY CASE oficio WHEN 'ministro' THEN 0 WHEN 'presbitero' THEN 1 ELSE 2 END LIMIT 1").get(pessoaId);
  return of ? comTitulo(TITULO[of.oficio] ?? '', p.nome) : p.nome;
}

/** Cargo da Mesa do Conselho em exercício na data (Presidente, Secretário…). */
export function cargoConselho(cargo, ref = hojeISO()) {
  const r = db()
    .prepare(`SELECT pessoa_id, nome_livre FROM cargos WHERE orgao = 'conselho' AND cargo = ? AND inicio <= ? AND (fim IS NULL OR fim >= ?) ORDER BY inicio DESC LIMIT 1`)
    .get(cargo, ref, ref);
  return r ? { pessoa_id: r.pessoa_id, nome: nomeComTitulo(r.pessoa_id, r.nome_livre, ref) } : null;
}

/** Membros do Conselho em exercício: pastores (mandato pastoral ativo) e presbíteros em exercício. */
export function composicaoConselho(ref = hojeISO()) {
  const pastores = [];
  const presbiteros = [];
  for (const o of oficiosDetalhados(ref)) {
    const funcs = (o.ativos || []).map((m) => m.funcao);
    const item = { pessoa_id: o.pessoa_id, nome: semTitulo(o.nome), titulo: '' };
    if (o.oficio === 'ministro' && funcs.some((f) => f.startsWith('pastor_'))) pastores.push({ ...item, titulo: 'Rev.', funcao: 'pastor' });
    else if (o.oficio === 'presbitero' && funcs.includes('presbitero')) presbiteros.push({ ...item, titulo: 'Presb.', funcao: 'presbitero' });
  }
  const pastorPrincipal = pastores[0] ?? null;
  const presidente = cargoConselho('Presidente', ref) ?? (pastorPrincipal ? { pessoa_id: pastorPrincipal.pessoa_id, nome: comTitulo('Rev.', pastorPrincipal.nome) } : null);
  const secretario = cargoConselho('Secretário', ref);
  return { pastores, presbiteros, presidente, secretario };
}
