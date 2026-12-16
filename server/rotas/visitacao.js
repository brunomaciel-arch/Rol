// Plano de visitação (Área pastoral): famílias, responsáveis, agenda e registro das visitas.

import { Router } from 'express';
import { db, erro } from '../db.js';
import { ehDataValida, hojeISO, somarDias } from '../regras/datas.js';
import { TIPOS_ATO } from '../regras/pastoral.js';
import { MOTIVOS, atribuir, definirIntervalo, distribuir, gerarPlano, painel, visitantes } from '../visitacao.js';

export const visitacao = Router();

const texto = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

visitacao.get('/', (_req, res) => res.json(painel()));

visitacao.put('/config', (req, res) => {
  const n = Number(req.body.intervalo_meses);
  if (!Number.isInteger(n) || n < 1 || n > 36) throw erro(400, 'Intervalo entre visitas: de 1 a 36 meses.');
  definirIntervalo(n);
  res.json({ intervalo: n });
});

visitacao.post('/responsaveis', (req, res) => {
  const pessoas = (req.body.pessoas ?? []).map(Number).filter(Number.isInteger);
  if (!pessoas.length) throw erro(400, 'Informe a família.');
  const vid = req.body.visitante_id == null || req.body.visitante_id === '' ? null : Number(req.body.visitante_id);
  if (vid != null && !visitantes().some((v) => v.id === vid)) throw erro(400, 'O responsável deve ser pastor, presbítero ou diácono em exercício.');
  atribuir(pessoas, vid);
  res.json({ ok: true });
});

visitacao.post('/distribuir', (req, res) => {
  const ids = (req.body.visitantes ?? []).map(Number);
  if (!ids.length) throw erro(400, 'Escolha ao menos um visitante.');
  res.json(distribuir(ids, !!req.body.todas));
});

visitacao.post('/gerar', (req, res) => {
  const de = req.body.de && ehDataValida(req.body.de) ? req.body.de : hojeISO();
  const ate = req.body.ate && ehDataValida(req.body.ate) ? req.body.ate : somarDias(de, 30);
  if (ate < de) throw erro(400, 'Período inválido.');
  const porSemana = Math.min(10, Math.max(1, Number(req.body.porSemana) || 2));
  res.status(201).json(gerarPlano({ de, ate, porSemana, apenasPendentes: req.body.apenasPendentes !== false }));
});

// ---------------- Visitas ----------------
const VISITA_SQL = `SELECT v.*, p.nome AS pessoa_nome, p.logradouro, p.numero, p.complemento, p.bairro, p.cidade, p.telefone, p.telefone2
  FROM visitas v JOIN pessoas p ON p.id = v.pessoa_id`;

visitacao.get('/visitas', (req, res) => {
  const cond = [];
  const args = [];
  if (['planejada', 'realizada', 'cancelada'].includes(req.query.status)) {
    cond.push('v.status = ?');
    args.push(req.query.status);
  }
  if (req.query.visitante) {
    cond.push('v.visitante_id = ?');
    args.push(Number(req.query.visitante));
  }
  if (req.query.de && ehDataValida(req.query.de)) {
    cond.push('COALESCE(v.realizada_em, v.data_prevista) >= ?');
    args.push(req.query.de);
  }
  if (req.query.ate && ehDataValida(req.query.ate)) {
    cond.push('COALESCE(v.realizada_em, v.data_prevista) <= ?');
    args.push(req.query.ate);
  }
  const lista = db()
    .prepare(`${VISITA_SQL} ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''} ORDER BY COALESCE(v.realizada_em, v.data_prevista) ${req.query.status === 'realizada' ? 'DESC' : 'ASC'}, v.id LIMIT 1000`)
    .all(...args);
  res.json(lista.map((v) => ({ ...v, motivo_rotulo: MOTIVOS[v.motivo]?.rotulo ?? v.motivo, endereco: [v.logradouro, v.numero, v.complemento].filter(Boolean).join(', ') || null })));
});

function dadosVisita(b, parcial = false) {
  const v = {};
  if (!parcial || 'pessoa_id' in b) {
    const p = db().prepare('SELECT id FROM pessoas WHERE id = ?').get(Number(b.pessoa_id));
    if (!p) throw erro(400, 'Escolha quem será visitado.');
    v.pessoa_id = p.id;
  }
  if (!parcial || 'visitante_id' in b || 'visitante_nome' in b) {
    const vid = b.visitante_id ? Number(b.visitante_id) : null;
    const vis = vid ? visitantes().find((x) => x.id === vid) : null;
    if (vid && !vis) {
      const p = db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(vid);
      if (!p) throw erro(400, 'Visitante não encontrado.');
      Object.assign(v, { visitante_id: vid, visitante_nome: p.nome, visitante_tipo: 'outro' });
    } else if (vis) Object.assign(v, { visitante_id: vis.id, visitante_nome: vis.nome, visitante_tipo: vis.tipo });
    else {
      const nome = texto(b.visitante_nome, 120);
      if (!nome) throw erro(400, 'Informe quem fará a visita.');
      Object.assign(v, { visitante_id: null, visitante_nome: nome, visitante_tipo: 'outro' });
    }
  }
  if (!parcial || 'motivo' in b) v.motivo = MOTIVOS[b.motivo] ? b.motivo : 'rotina';
  if ('urgente' in b) v.urgente = b.urgente ? 1 : 0;
  if (!parcial || 'data_prevista' in b) {
    if (b.data_prevista && !ehDataValida(b.data_prevista)) throw erro(400, 'Data prevista inválida.');
    v.data_prevista = b.data_prevista || null;
  }
  if ('observacao' in b) v.observacao = texto(b.observacao, 500);
  return v;
}

visitacao.post('/visitas', (req, res) => {
  const v = dadosVisita(req.body);
  const realizada = req.body.realizada_em && ehDataValida(req.body.realizada_em);
  if (realizada && req.body.realizada_em > hojeISO()) throw erro(400, 'A data da visita realizada está no futuro.');
  const cols = { ...v, status: realizada ? 'realizada' : 'planejada', realizada_em: realizada ? req.body.realizada_em : null };
  const r = db()
    .prepare(`INSERT INTO visitas (${Object.keys(cols).join(', ')}) VALUES (${Object.keys(cols).map(() => '?').join(', ')})`)
    .run(...Object.values(cols));
  const id = Number(r.lastInsertRowid);
  if (realizada && req.body.registrarAto) registrarAto(id);
  res.status(201).json({ id });
});

const visitaOu404 = (id) => {
  const v = db().prepare('SELECT * FROM visitas WHERE id = ?').get(Number(id));
  if (!v) throw erro(404, 'Visita não encontrada.');
  return v;
};

visitacao.put('/visitas/:id', (req, res) => {
  const atual = visitaOu404(req.params.id);
  if (atual.status !== 'planejada') throw erro(409, 'Só visitas planejadas podem ser alteradas.');
  const v = dadosVisita(req.body, true);
  const cols = Object.keys(v);
  if (cols.length) db().prepare(`UPDATE visitas SET ${cols.map((c) => `${c} = ?`).join(', ')}, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`).run(...Object.values(v), atual.id);
  res.json({ ok: true });
});

/** Se quem visitou é pastor, a visita entra também nos atos pastorais dele. */
function registrarAto(visitaId) {
  const v = visitaOu404(visitaId);
  if (v.ato_id || !v.visitante_id) return null;
  const oficio = db().prepare("SELECT id FROM oficios WHERE pessoa_id = ? AND oficio = 'ministro'").get(v.visitante_id);
  if (!oficio) return null;
  const tipo = MOTIVOS[v.motivo]?.ato ?? 'visita';
  const r = db()
    .prepare('INSERT INTO atos_pastorais (oficio_id, tipo, data, pessoa_id, descricao, observacao) VALUES (?, ?, ?, ?, ?, ?)')
    .run(oficio.id, tipo, v.realizada_em, v.pessoa_id, `Plano de visitação — ${MOTIVOS[v.motivo]?.rotulo ?? 'visita'}`, null);
  db().prepare('UPDATE visitas SET ato_id = ? WHERE id = ?').run(Number(r.lastInsertRowid), v.id);
  return Number(r.lastInsertRowid);
}

visitacao.post('/visitas/:id/realizar', (req, res) => {
  const v = visitaOu404(req.params.id);
  if (v.status !== 'planejada') throw erro(409, 'Esta visita já foi encerrada.');
  const data = req.body.data && ehDataValida(req.body.data) ? req.body.data : hojeISO();
  if (data > hojeISO()) throw erro(400, 'A data da visita está no futuro.');
  db().prepare(`UPDATE visitas SET status = 'realizada', realizada_em = ?, observacao = COALESCE(?, observacao), atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`)
    .run(data, texto(req.body.observacao, 500), v.id);
  const ato = req.body.registrarAto !== false ? registrarAto(v.id) : null;
  res.json({ ok: true, ato_id: ato });
});

visitacao.post('/visitas/:id/cancelar', (req, res) => {
  const v = visitaOu404(req.params.id);
  if (v.status !== 'planejada') throw erro(409, 'Esta visita já foi encerrada.');
  db().prepare(`UPDATE visitas SET status = 'cancelada', observacao = COALESCE(?, observacao), atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`).run(texto(req.body.motivo, 300), v.id);
  res.json({ ok: true });
});

visitacao.delete('/visitas/:id', (req, res) => {
  const v = visitaOu404(req.params.id);
  if (v.status === 'realizada') throw erro(409, 'Visita realizada não se exclui.');
  db().prepare('DELETE FROM visitas WHERE id = ?').run(v.id);
  res.status(204).end();
});

/** Visitas da pessoa (ficha do membro). */
visitacao.get('/pessoa/:id', (req, res) => {
  res.json(db().prepare(`${VISITA_SQL} WHERE v.pessoa_id = ? ORDER BY COALESCE(v.realizada_em, v.data_prevista) DESC`).all(Number(req.params.id)).map((v) => ({ ...v, motivo_rotulo: MOTIVOS[v.motivo]?.rotulo ?? v.motivo })));
});

/**
 * Histórico de visitas de uma pessoa (ficha do membro): visitas do plano (realizadas e agendadas)
 * e atos pastorais de visita registrados direto na área pastoral para ela.
 */
const TIPOS_VISITA = ['visita', 'visita_enfermo', 'visita_afastado', 'culto_domestico', 'assistencia_necessitados'];
visitacao.get('/historico/:id', (req, res) => {
  const id = Number(req.params.id);
  const doPlano = db()
    .prepare(`SELECT v.id, v.status, v.motivo, v.data_prevista, v.realizada_em, v.visitante_nome, v.visitante_tipo, v.observacao, v.ato_id
              FROM visitas v WHERE v.pessoa_id = ? AND v.status != 'cancelada'`)
    .all(id)
    .map((v) => ({
      origem: 'plano',
      id: v.id,
      data: v.status === 'realizada' ? v.realizada_em : v.data_prevista,
      realizada: v.status === 'realizada',
      rotulo: MOTIVOS[v.motivo]?.rotulo ?? v.motivo,
      quem: v.visitante_nome,
      observacao: v.observacao,
      ato_id: v.ato_id,
    }));
  const ligados = new Set(doPlano.map((v) => v.ato_id).filter(Boolean));
  const atos = db()
    .prepare(`SELECT a.id, a.tipo, a.data, a.local, a.observacao, COALESCE(p.nome, o.nome_livre) AS quem
              FROM atos_pastorais a JOIN oficios o ON o.id = a.oficio_id LEFT JOIN pessoas p ON p.id = o.pessoa_id
              WHERE a.pessoa_id = ? AND a.tipo IN (${TIPOS_VISITA.map(() => '?').join(',')})`)
    .all(id, ...TIPOS_VISITA)
    .filter((a) => !ligados.has(a.id))
    .map((a) => ({ origem: 'ato', id: a.id, data: a.data, realizada: true, rotulo: TIPOS_ATO[a.tipo]?.rotulo ?? a.tipo, quem: a.quem, observacao: a.local || null }));
  const lista = [...doPlano.map(({ ato_id: _a, ...v }) => v), ...atos].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  res.json({ visitas: lista, realizadas: lista.filter((v) => v.realizada).length, agendadas: lista.filter((v) => !v.realizada).length });
});
