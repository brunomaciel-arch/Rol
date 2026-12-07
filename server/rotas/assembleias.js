import { Router } from 'express';
import { db, erro } from '../db.js';
import { MATERIAS_ASSEMBLEIA } from '../regras/catalogo.js';
import { gerarAssembleia, maioria } from '../regras/assembleia.js';
import { ehDataValida, hojeISO } from '../regras/datas.js';
import { cfg, membrosComEstado, funcoesAtivas } from '../servicos.js';

export const assembleias = Router();

function gerar(body) {
  const tipo = body.tipo === 'ordinaria' ? 'ordinaria' : 'extraordinaria';
  const data = body.data && ehDataValida(body.data) ? body.data : hojeISO();
  const materias = Array.isArray(body.materias) ? body.materias.filter((m) => MATERIAS_ASSEMBLEIA[m]) : [];
  if (!materias.length) throw erro(400, 'Escolha ao menos uma matéria da pauta.');
  // Estado de cada membro calculado NA DATA da assembleia (idade e carência).
  return gerarAssembleia(membrosComEstado(data), { tipo, materias, data }, cfg(), funcoesAtivas(hojeISO()));
}

assembleias.post('/gerar', (req, res) => {
  const r = gerar(req.body);
  res.json({ ...r, maioria: req.body.presentes ? maioria(Number(req.body.presentes)) : null });
});

assembleias.get('/', (_req, res) => {
  res.json(
    db().prepare('SELECT id, tipo, data, materias, presentes, observacoes, criado_em FROM assembleias ORDER BY data DESC').all()
      .map((a) => ({ ...a, materias: JSON.parse(a.materias) })),
  );
});

assembleias.get('/:id', (req, res) => {
  const a = db().prepare('SELECT * FROM assembleias WHERE id = ?').get(Number(req.params.id));
  if (!a) throw erro(404, 'Assembleia não encontrada.');
  res.json({ ...a, materias: JSON.parse(a.materias), snapshot: JSON.parse(a.snapshot) });
});

assembleias.post('/', (req, res) => {
  const r = gerar(req.body);
  const presentes = req.body.presentes ? Number(req.body.presentes) : null;
  const out = db()
    .prepare('INSERT INTO assembleias (tipo, data, materias, snapshot, presentes, observacoes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(r.tipo, r.data, JSON.stringify(r.materias), JSON.stringify(r), presentes, req.body.observacoes || null);
  res.status(201).json({ id: Number(out.lastInsertRowid) });
});

assembleias.delete('/:id', (req, res) => {
  const r = db().prepare('DELETE FROM assembleias WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Assembleia não encontrada.');
  res.json({ ok: true });
});
