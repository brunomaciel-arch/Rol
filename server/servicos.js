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
