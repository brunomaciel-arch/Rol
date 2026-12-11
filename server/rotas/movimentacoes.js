import { Router } from 'express';
import { db, erro } from '../db.js';
import { TIPOS } from '../regras/catalogo.js';
import { eventosValidos } from '../regras/situacao.js';
import { ehDataValida, hojeISO } from '../regras/datas.js';
import { membrosComEstado } from '../servicos.js';

export const movimentacoes = Router();

movimentacoes.get('/', (req, res) => {
  const { de, ate, grupo, tipo } = req.query;
  const where = [];
  const p = {};
  if (de && ehDataValida(de)) { where.push('m.data >= :de'); p.de = de; }
  if (ate && ehDataValida(ate)) { where.push('m.data <= :ate'); p.ate = ate; }
  if (tipo && TIPOS[tipo]) { where.push('m.tipo = :tipo'); p.tipo = tipo; }
  const linhas = db()
    .prepare(`SELECT m.*, p.nome AS pessoa_nome FROM movimentacoes m JOIN pessoas p ON p.id = m.pessoa_id
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY m.data DESC, m.id DESC LIMIT 2000`)
    .all(p);
  const retificados = new Set(db().prepare('SELECT retifica_id FROM movimentacoes WHERE retifica_id IS NOT NULL').all().map((r) => r.retifica_id));
  res.json(
    linhas
      .map((m) => ({ ...m, rotulo: TIPOS[m.tipo]?.rotulo, grupo: TIPOS[m.tipo]?.grupo, base: TIPOS[m.tipo]?.base, retificado: retificados.has(m.id) }))
      .filter((m) => !grupo || m.grupo === grupo),
  );
});

movimentacoes.post('/:id/retificar', (req, res) => {
  const id = Number(req.params.id);
  const motivo = (req.body.motivo || '').trim();
  if (motivo.length < 5) throw erro(400, 'Descreva o motivo da retificação.');
  const ev = db().prepare('SELECT * FROM movimentacoes WHERE id = ?').get(id);
  if (!ev) throw erro(404, 'Lançamento não encontrado.');
  if (ev.tipo === 'retificacao') throw erro(422, 'Uma retificação não pode ser retificada.');
  const ja = db().prepare('SELECT id FROM movimentacoes WHERE retifica_id = ?').get(id);
  if (ja) throw erro(422, 'Este lançamento já foi retificado.');
  const hoje = hojeISO();
  const r = db()
    .prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, observacao, retifica_id) VALUES (?, 'retificacao', ?, ?, ?)`)
    .run(ev.pessoa_id, hoje, motivo, id);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

/** Estatística anual — base para o relatório do Conselho (EST art. 30 XIV). */
movimentacoes.get('/estatisticas', (req, res) => {
  const ano = Number(req.query.ano) || new Date().getFullYear();
  const de = `${ano}-01-01`;
  const ate = `${ano}-12-31`;
  const todos = db().prepare('SELECT * FROM movimentacoes ORDER BY data, id').all();
  const validos = eventosValidos(todos).filter((e) => e.data >= de && e.data <= ate);
  const contagem = {};
  // Transcrições do rol anterior (implantação do sistema) não são recepções do ano.
  for (const e of validos) if (TIPOS[e.tipo]?.estatistica !== false) contagem[e.tipo] = (contagem[e.tipo] || 0) + 1;

  const fimAno = membrosComEstado(ate);
  const inicioAno = membrosComEstado(`${ano - 1}-12-31`);
  const conta = (lista, rol) => lista.filter(({ estado }) => estado.noRol && estado.rol === rol).length;

  res.json({
    ano,
    porTipo: Object.entries(contagem).map(([tipo, n]) => ({ tipo, rotulo: TIPOS[tipo]?.rotulo, grupo: TIPOS[tipo]?.grupo, n })),
    rol: {
      inicio: { comungantes: conta(inicioAno, 'comungante'), naoComungantes: conta(inicioAno, 'nao_comungante') },
      fim: { comungantes: conta(fimAno, 'comungante'), naoComungantes: conta(fimAno, 'nao_comungante') },
    },
  });
});
