// Gabinete pastoral (área com senha própria): aconselhamentos e relatório anual do ministro.
//
// • esboço: anotação ainda em preparo (não aparece no histórico de ninguém);
// • efetuado: aconselhamento realizado — entra no histórico de cada membro ligado a ele.
// Um aconselhamento pode ser ligado a membros do rol (um ou vários, ex.: um casal), a um
// visitante (só nome e contato, dentro do gabinete) ou ficar "solto".
//
// Ao marcar como efetuado por um ministro, o Rol pode registrar um ATO PASTORAL de
// aconselhamento para o relatório do pastor — sem nome de ninguém e sem conteúdo.

import { Router } from 'express';
import { db, erro } from '../db.js';
import { bancoArea, alterarArea } from '../areas.js';
import { relatorioMinistro, salvarMinistro } from '../relatorioMinistro.js';
import { preencher } from '../ipb/modelos.js';
import { anoValido, enviarPlanilha } from './relatorio.js';

export const gabinete = Router();
const G = 'gabinete';
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Ministros e presbíteros que podem aconselhar (do governo da igreja). */
function conselheiros() {
  return db()
    .prepare(
      `SELECT o.id, o.oficio, COALESCE(p.nome, o.nome_livre) AS nome
       FROM oficios o LEFT JOIN pessoas p ON p.id = o.pessoa_id
       WHERE o.oficio IN ('ministro','presbitero')
       ORDER BY CASE o.oficio WHEN 'ministro' THEN 0 ELSE 1 END, nome`,
    )
    .all();
}

function nomeConselheiro(a) {
  if (a.conselheiro_oficio_id) {
    const c = db().prepare('SELECT COALESCE(p.nome, o.nome_livre) nome FROM oficios o LEFT JOIN pessoas p ON p.id = o.pessoa_id WHERE o.id = ?').get(a.conselheiro_oficio_id);
    if (c) return c.nome;
  }
  return a.conselheiro_nome ?? null;
}

function completar(b, a) {
  const pessoas = b.prepare('SELECT pessoa_id AS id, nome FROM aconselhamento_pessoas WHERE aconselhamento_id = ? ORDER BY nome').all(a.id);
  // Nome atual do rol (se a pessoa ainda existir); senão, o nome guardado.
  for (const p of pessoas) p.nome = db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(p.id)?.nome ?? p.nome;
  return { ...a, pessoas, conselheiro: nomeConselheiro(a) };
}

function dados(body, atual = {}) {
  const pegar = (k, fn) => (k in body ? fn(body[k]) : atual[k] ?? null);
  const a = {
    status: ['esboco', 'efetuado'].includes(body.status) ? body.status : atual.status ?? 'esboco',
    data: pegar('data', (v) => (v ? String(v) : null)),
    tema: pegar('tema', (v) => texto(v, 120)),
    vinculo: ['membros', 'visitante', 'solto'].includes(body.vinculo) ? body.vinculo : atual.vinculo ?? 'membros',
    visitante_nome: pegar('visitante_nome', (v) => texto(v, 120)),
    visitante_contato: pegar('visitante_contato', (v) => texto(v, 120)),
    conselheiro_oficio_id: pegar('conselheiro_oficio_id', (v) => (v ? Number(v) : null)),
    conselheiro_nome: pegar('conselheiro_nome', (v) => texto(v, 120)),
    anotacoes: pegar('anotacoes', (v) => texto(v, 50000)),
    encaminhamentos: pegar('encaminhamentos', (v) => texto(v, 5000)),
    proximo_encontro: pegar('proximo_encontro', (v) => (v ? String(v) : null)),
  };
  if (a.data && !DATA.test(a.data)) throw erro(400, 'Data inválida.');
  if (a.proximo_encontro && !DATA.test(a.proximo_encontro)) throw erro(400, 'Data do próximo encontro inválida.');
  if (a.status === 'efetuado' && !a.data) throw erro(400, 'Informe a data em que o aconselhamento foi feito.');
  if (a.status === 'efetuado' && a.data > new Date().toISOString().slice(0, 10)) throw erro(400, 'Um aconselhamento efetuado não pode ter data futura.');
  if (a.conselheiro_oficio_id && !db().prepare("SELECT 1 FROM oficios WHERE id = ? AND oficio IN ('ministro','presbitero')").get(a.conselheiro_oficio_id)) {
    throw erro(400, 'Conselheiro não encontrado entre os ministros e presbíteros.');
  }
  if (a.vinculo !== 'visitante') {
    a.visitante_nome = null;
    a.visitante_contato = null;
  } else if (!a.visitante_nome) throw erro(400, 'Informe o nome do visitante.');
  return a;
}

function pessoasDe(body, vinculo) {
  if (vinculo !== 'membros') return [];
  const ids = [...new Set((Array.isArray(body.pessoas) ? body.pessoas : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 20);
  return ids.map((id) => {
    const p = db().prepare('SELECT id, nome FROM pessoas WHERE id = ?').get(id);
    if (!p) throw erro(400, 'Pessoa não encontrada no rol.');
    return p;
  });
}

/**
 * Ato pastoral de aconselhamento (só data e conselheiro): conta no relatório do ministro sem
 * revelar quem foi aconselhado nem o assunto. Só para ministros.
 */
function sincronizarAto(a, registrar) {
  const ministro = a.conselheiro_oficio_id && db().prepare("SELECT 1 FROM oficios WHERE id = ? AND oficio = 'ministro'").get(a.conselheiro_oficio_id);
  const deve = registrar && a.status === 'efetuado' && ministro;
  if (!deve) {
    if (a.ato_id) db().prepare('DELETE FROM atos_pastorais WHERE id = ?').run(a.ato_id);
    return null;
  }
  if (a.ato_id && db().prepare('SELECT 1 FROM atos_pastorais WHERE id = ?').get(a.ato_id)) {
    db().prepare("UPDATE atos_pastorais SET oficio_id = ?, data = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?").run(a.conselheiro_oficio_id, a.data, a.ato_id);
    return a.ato_id;
  }
  return Number(
    db().prepare("INSERT INTO atos_pastorais (oficio_id, tipo, data, pessoas) VALUES (?, 'aconselhamento', ?, 'Registro reservado (gabinete pastoral)')").run(a.conselheiro_oficio_id, a.data).lastInsertRowid,
  );
}

// ---------------------------------------------------------------- rotas

gabinete.get('/conselheiros', (_req, res) => res.json(conselheiros()));

gabinete.get('/aconselhamentos', (req, res) => {
  const b = bancoArea(G);
  const w = [];
  const p = {};
  if (['esboco', 'efetuado'].includes(req.query.status)) (w.push('a.status = :status'), (p.status = req.query.status));
  if (Number(req.query.pessoa)) (w.push('a.id IN (SELECT aconselhamento_id FROM aconselhamento_pessoas WHERE pessoa_id = :pessoa)'), (p.pessoa = Number(req.query.pessoa)));
  const lista = b.prepare(`SELECT a.* FROM aconselhamentos a ${w.length ? `WHERE ${w.join(' AND ')}` : ''} ORDER BY a.status = 'efetuado', COALESCE(a.data, a.criado_em) DESC, a.id DESC`).all(p).map((a) => completar(b, a));
  const busca = typeof req.query.busca === 'string' ? req.query.busca.trim().toLocaleLowerCase('pt-BR') : '';
  const filtrada = busca
    ? lista.filter((a) => [a.tema, a.anotacoes, a.encaminhamentos, a.visitante_nome, a.conselheiro, ...a.pessoas.map((x) => x.nome)].some((t) => t && t.toLocaleLowerCase('pt-BR').includes(busca)))
    : lista;
  res.json({
    aconselhamentos: filtrada,
    contagem: { esboco: lista.filter((a) => a.status === 'esboco').length, efetuado: lista.filter((a) => a.status === 'efetuado').length },
  });
});

gabinete.get('/aconselhamentos/:id', (req, res) => {
  const b = bancoArea(G);
  const a = b.prepare('SELECT * FROM aconselhamentos WHERE id = ?').get(Number(req.params.id));
  if (!a) throw erro(404, 'Aconselhamento não encontrado.');
  res.json(completar(b, a));
});

function gravarPessoas(b, id, pessoas) {
  b.prepare('DELETE FROM aconselhamento_pessoas WHERE aconselhamento_id = ?').run(id);
  const ins = b.prepare('INSERT INTO aconselhamento_pessoas (aconselhamento_id, pessoa_id, nome) VALUES (?, ?, ?)');
  for (const p of pessoas) ins.run(id, p.id, p.nome);
}

gabinete.post('/aconselhamentos', (req, res) => {
  const a = dados(req.body);
  const pessoas = pessoasDe(req.body, a.vinculo);
  const id = alterarArea(G, (b) => {
    const novo = Number(
      b.prepare(`INSERT INTO aconselhamentos (status, data, tema, vinculo, visitante_nome, visitante_contato, conselheiro_oficio_id, conselheiro_nome, anotacoes, encaminhamentos, proximo_encontro)
        VALUES (:status, :data, :tema, :vinculo, :visitante_nome, :visitante_contato, :conselheiro_oficio_id, :conselheiro_nome, :anotacoes, :encaminhamentos, :proximo_encontro)`).run(a).lastInsertRowid,
    );
    gravarPessoas(b, novo, pessoas);
    const ato = sincronizarAto({ ...a, ato_id: null }, req.body.registrar_ato !== false);
    b.prepare('UPDATE aconselhamentos SET ato_id = ? WHERE id = ?').run(ato, novo);
    return novo;
  });
  res.status(201).json({ id });
});

gabinete.put('/aconselhamentos/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(G, (b) => {
    const atual = b.prepare('SELECT * FROM aconselhamentos WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Aconselhamento não encontrado.');
    const a = dados(req.body, atual);
    b.prepare(`UPDATE aconselhamentos SET status = :status, data = :data, tema = :tema, vinculo = :vinculo, visitante_nome = :visitante_nome, visitante_contato = :visitante_contato,
      conselheiro_oficio_id = :conselheiro_oficio_id, conselheiro_nome = :conselheiro_nome, anotacoes = :anotacoes, encaminhamentos = :encaminhamentos,
      proximo_encontro = :proximo_encontro, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`).run({ ...a, id });
    if ('pessoas' in req.body || 'vinculo' in req.body) gravarPessoas(b, id, pessoasDe(req.body.pessoas ? req.body : { pessoas: b.prepare('SELECT pessoa_id FROM aconselhamento_pessoas WHERE aconselhamento_id = ?').all(id).map((x) => x.pessoa_id) }, a.vinculo));
    const ato = sincronizarAto({ ...a, ato_id: atual.ato_id }, 'registrar_ato' in req.body ? req.body.registrar_ato !== false : !!atual.ato_id || atual.status === 'esboco');
    b.prepare('UPDATE aconselhamentos SET ato_id = ? WHERE id = ?').run(ato, id);
  });
  res.json({ ok: true });
});

gabinete.delete('/aconselhamentos/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(G, (b) => {
    const atual = b.prepare('SELECT ato_id FROM aconselhamentos WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Aconselhamento não encontrado.');
    if (atual.ato_id) db().prepare('DELETE FROM atos_pastorais WHERE id = ?').run(atual.ato_id);
    b.prepare('DELETE FROM aconselhamentos WHERE id = ?').run(id);
  });
  res.json({ ok: true });
});

/** Histórico de uma pessoa: só aconselhamentos EFETUADOS (esboços não entram). */
gabinete.get('/pessoa/:id', (req, res) => {
  const b = bancoArea(G);
  const lista = b
    .prepare(`SELECT a.id, a.data, a.tema, a.conselheiro_oficio_id, a.conselheiro_nome, a.proximo_encontro FROM aconselhamentos a
              JOIN aconselhamento_pessoas ap ON ap.aconselhamento_id = a.id
              WHERE ap.pessoa_id = ? AND a.status = 'efetuado' ORDER BY a.data DESC`)
    .all(Number(req.params.id))
    .map((a) => ({ ...a, conselheiro: nomeConselheiro(a) }));
  res.json(lista);
});

// ---------------------------------------------------------------- relatório anual do ministro

const oficioDe = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);

gabinete.post('/relatorio/planilha', (req, res) => {
  const ano = anoValido(req.body.ano);
  const r = relatorioMinistro(bancoArea(G), ano, oficioDe(req.body.oficio));
  if (!r.oficio) throw erro(409, 'Cadastre o ministro em Oficiais e governo.');
  enviarPlanilha(res, `Relatorio do ministro ${ano}`, preencher('ministro', ano, [(id) => r.valores[id]]).arquivo());
});

gabinete.get('/relatorio/:ano/paginas', (req, res) => {
  const ano = anoValido(req.params.ano);
  const r = relatorioMinistro(bancoArea(G), ano, oficioDe(req.query.oficio));
  if (!r.oficio) throw erro(409, 'Cadastre o ministro em Oficiais e governo.');
  res.json({ titulo: `Relatório do ministro ${ano}`, paginas: preencher('ministro', ano, [(id) => r.valores[id]]).paginas() });
});

gabinete.get('/relatorio/:ano', (req, res) => res.json(relatorioMinistro(bancoArea(G), anoValido(req.params.ano), oficioDe(req.query.oficio))));

gabinete.put('/relatorio/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  const oficio = oficioDe(req.body.oficio);
  if (!oficio || typeof req.body.valores !== 'object') throw erro(400, 'Nada para salvar.');
  alterarArea(G, (b) => salvarMinistro(b, ano, oficio, req.body.valores));
  res.json(relatorioMinistro(bancoArea(G), ano, oficio));
});
