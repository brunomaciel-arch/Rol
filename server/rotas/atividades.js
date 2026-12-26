// Atividades da igreja (cultos, reuniões de oração, estudos…): data, horário, tema e quantidade de pessoas.

import { Router } from 'express';
import { db, transacao, erro } from '../db.js';
import { oficiosDetalhados } from '../servicos.js';
import { ehDataValida, hojeISO, somarDias } from '../regras/datas.js';

export const atividades = Router();

export const CATEGORIAS = {
  culto: 'Culto',
  oracao: 'Reunião de oração',
  estudo: 'Estudo bíblico',
  evangelizacao: 'Evangelização',
  sociedade: 'Sociedade interna',
  outro: 'Outra atividade',
};

/** Como a atividade entra nos atos pastorais, quando o pastor pedir. */
const ATOS = {
  culto: { rotulo: 'Dirigi o culto', tipo: 'culto', combinado: 0 },
  pregacao: { rotulo: 'Preguei', tipo: 'pregacao', combinado: 0 },
  culto_pregacao: { rotulo: 'Dirigi e preguei', tipo: 'culto', combinado: 1 },
  estudo_biblico: { rotulo: 'Dei o estudo bíblico', tipo: 'estudo_biblico', combinado: 0 },
  mocidade: { rotulo: 'Trabalho com adolescentes e jovens', tipo: 'mocidade', combinado: 0 },
  infancia: { rotulo: 'Trabalho com a infância', tipo: 'infancia', combinado: 0 },
  evangelizacao: { rotulo: 'Evangelização', tipo: 'evangelizacao', combinado: 0 },
};
const chaveAto = (a) => Object.keys(ATOS).find((k) => ATOS[k].tipo === a.ato_tipo && ATOS[k].combinado === a.ato_combinado) ?? null;

const texto = (v, max) => String(v ?? '').trim().slice(0, max) || null;
function hora(v) {
  if (!v) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw erro(400, 'Horário inválido.');
  return v;
}
const diaDaSemana = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

function atividade(id) {
  const a = db().prepare('SELECT * FROM atividades WHERE id = ?').get(Number(id));
  if (!a) throw erro(404, 'Atividade não encontrada.');
  return { ...a, ativa: !!a.ativa };
}

const REGISTROS = `SELECT r.id, r.atividade_id, r.data, r.hora, r.tema, r.quantidade, r.ato_id, a.nome AS atividade, a.categoria, t.tipo AS ato_tipo, t.combinado AS ato_combinado, t.oficio_id
  FROM atividade_registros r JOIN atividades a ON a.id = r.atividade_id LEFT JOIN atos_pastorais t ON t.id = r.ato_id`;

const pastores = () => oficiosDetalhados(hojeISO()).filter((o) => o.oficio === 'ministro' && o.ativos.length).map((o) => ({ id: o.id, nome: o.nome }));

atividades.get('/', (_req, res) => {
  const hoje = hojeISO();
  const lista = db().prepare('SELECT * FROM atividades ORDER BY ativa DESC, dia_semana IS NULL, dia_semana, hora, nome COLLATE NOCASE').all();
  res.json({
    categorias: CATEGORIAS,
    atos: Object.entries(ATOS).map(([id, a]) => ({ id, rotulo: a.rotulo })),
    pastores: pastores(),
    atividades: lista.map((a) => {
      const u = db().prepare('SELECT data, quantidade FROM atividade_registros WHERE atividade_id = ? ORDER BY data DESC, hora DESC LIMIT 1').get(a.id);
      // Última vez em que a atividade deveria ter acontecido, e se já foi registrada.
      const ultimoDia = a.dia_semana == null ? null : somarDias(hoje, -((diaDaSemana(hoje) - a.dia_semana + 7) % 7));
      return {
        ...a,
        ativa: !!a.ativa,
        registros: db().prepare('SELECT COUNT(*) n FROM atividade_registros WHERE atividade_id = ?').get(a.id).n,
        ultimo: u ?? null,
        falta: a.ativa && ultimoDia && !db().prepare('SELECT 1 FROM atividade_registros WHERE atividade_id = ? AND data = ?').get(a.id, ultimoDia) ? ultimoDia : null,
      };
    }),
  });
});

// ---------------- Registros ----------------
atividades.get('/registros', (req, res) => {
  const de = ehDataValida(req.query.de) ? req.query.de : '0000-01-01';
  const ate = ehDataValida(req.query.ate) ? req.query.ate : '9999-12-31';
  const id = Number(req.query.atividade) || null;
  res.json(
    db()
      .prepare(`${REGISTROS} WHERE r.data BETWEEN ? AND ? ${id ? 'AND r.atividade_id = ?' : ''} ORDER BY r.data DESC, r.hora DESC, r.id DESC`)
      .all(...(id ? [de, ate, id] : [de, ate]))
      .map((r) => ({ ...r, ato: r.ato_id ? chaveAto(r) : null })),
  );
});

function validarRegistro(b) {
  const a = atividade(b.atividade_id);
  if (!ehDataValida(b.data)) throw erro(400, 'Informe uma data válida.');
  if (b.data > hojeISO()) throw erro(400, 'Registre somente atividades já realizadas.');
  const q = b.quantidade === '' || b.quantidade == null ? NaN : Number(b.quantidade);
  if (!Number.isInteger(q) || q < 0 || q > 100000) throw erro(400, 'Informe a quantidade de pessoas.');
  return { atividade_id: a.id, data: b.data, hora: hora(b.hora), tema: texto(b.tema, 200), quantidade: q };
}

/** Cria, atualiza ou retira o ato pastoral ligado ao registro. `ato` ausente = não mexer na escolha. */
function sincronizarAto(c, r, atual, b) {
  const escolha = b.ato === undefined ? (atual?.ato_id ? chaveAto(atual) : null) : b.ato || null;
  if (b.ato === undefined && atual?.ato_id && !escolha) return atual.ato_id; // ato reclassificado na Área pastoral: fica como está
  if (!escolha) {
    if (atual?.ato_id) c.prepare('DELETE FROM atos_pastorais WHERE id = ?').run(atual.ato_id);
    return null;
  }
  const t = ATOS[escolha];
  if (!t) throw erro(400, 'Tipo de ato pastoral inválido.');
  const ps = pastores();
  const oficio = Number(b.oficio_id) || atual?.oficio_id || ps[0]?.id;
  if (!oficio || !(ps.some((p) => p.id === oficio) || oficio === atual?.oficio_id)) throw erro(400, 'Escolha o pastor.');
  const dados = { oficio, tipo: t.tipo, combinado: t.combinado, data: r.data, descricao: r.tema, quantidade: r.quantidade };
  if (atual?.ato_id) {
    c.prepare(`UPDATE atos_pastorais SET oficio_id = :oficio, tipo = :tipo, combinado = :combinado, data = :data, descricao = :descricao, quantidade = :quantidade,
               atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`).run({ ...dados, id: atual.ato_id });
    return atual.ato_id;
  }
  return Number(c.prepare('INSERT INTO atos_pastorais (oficio_id, tipo, combinado, data, descricao, quantidade) VALUES (:oficio, :tipo, :combinado, :data, :descricao, :quantidade)').run(dados).lastInsertRowid);
}

const mesmoHorario = (r, menos = 0) => {
  if (db().prepare("SELECT 1 FROM atividade_registros WHERE atividade_id = ? AND data = ? AND COALESCE(hora, '') = ? AND id <> ?").get(r.atividade_id, r.data, r.hora ?? '', menos)) throw erro(409, 'Esta atividade já foi registrada nessa data e horário.');
};

atividades.post('/registros', (req, res) => {
  const r = validarRegistro(req.body);
  mesmoHorario(r);
  const id = transacao((c) =>
    Number(c.prepare('INSERT INTO atividade_registros (atividade_id, data, hora, tema, quantidade, ato_id) VALUES (:atividade_id, :data, :hora, :tema, :quantidade, :ato_id)').run({ ...r, ato_id: sincronizarAto(c, r, null, req.body) }).lastInsertRowid),
  );
  res.status(201).json({ id });
});

atividades.put('/registros/:id', (req, res) => {
  const atual = db().prepare(`${REGISTROS} WHERE r.id = ?`).get(Number(req.params.id));
  if (!atual) throw erro(404, 'Registro não encontrado.');
  const r = validarRegistro({ ...atual, ...req.body });
  mesmoHorario(r, atual.id);
  transacao((c) => {
    const ato_id = sincronizarAto(c, r, atual, req.body);
    c.prepare('UPDATE atividade_registros SET atividade_id = :atividade_id, data = :data, hora = :hora, tema = :tema, quantidade = :quantidade, ato_id = :ato_id WHERE id = :id').run({ ...r, ato_id, id: atual.id });
  });
  res.json({ ok: true });
});

atividades.delete('/registros/:id', (req, res) => {
  const atual = db().prepare('SELECT * FROM atividade_registros WHERE id = ?').get(Number(req.params.id));
  if (!atual) throw erro(404, 'Registro não encontrado.');
  transacao((c) => {
    c.prepare('DELETE FROM atividade_registros WHERE id = ?').run(atual.id);
    if (atual.ato_id) c.prepare('DELETE FROM atos_pastorais WHERE id = ?').run(atual.ato_id);
  });
  res.json({ ok: true });
});

// ---------------- Atividades que se repetem ----------------
function validarAtividade(b) {
  const nome = texto(b.nome, 80);
  if (!nome || nome.length < 2) throw erro(400, 'Informe o nome da atividade.');
  const dia = b.dia_semana === '' || b.dia_semana == null ? null : Number(b.dia_semana);
  if (dia != null && (!Number.isInteger(dia) || dia < 0 || dia > 6)) throw erro(400, 'Dia da semana inválido.');
  return { nome, categoria: CATEGORIAS[b.categoria] ? b.categoria : 'outro', dia_semana: dia, hora: hora(b.hora), ativa: b.ativa === false ? 0 : 1 };
}

atividades.post('/', (req, res) => {
  const lista = Array.isArray(req.body.atividades) ? req.body.atividades : [req.body];
  const ids = transacao((c) => lista.map((b) => Number(c.prepare('INSERT INTO atividades (nome, categoria, dia_semana, hora, ativa) VALUES (:nome, :categoria, :dia_semana, :hora, :ativa)').run(validarAtividade(b)).lastInsertRowid)));
  res.status(201).json({ id: ids[0], ids });
});

atividades.put('/:id', (req, res) => {
  const a = atividade(req.params.id);
  db().prepare('UPDATE atividades SET nome = :nome, categoria = :categoria, dia_semana = :dia_semana, hora = :hora, ativa = :ativa WHERE id = :id').run({ ...validarAtividade({ ...a, ...req.body }), id: a.id });
  res.json({ ok: true });
});

atividades.delete('/:id', (req, res) => {
  const a = atividade(req.params.id);
  if (db().prepare('SELECT 1 FROM atividade_registros WHERE atividade_id = ?').get(a.id)) throw erro(409, 'Esta atividade já tem registros. Para manter o histórico, desative-a.', { codigo: 'TEM_REGISTROS' });
  db().prepare('DELETE FROM atividades WHERE id = ?').run(a.id);
  res.json({ ok: true });
});
