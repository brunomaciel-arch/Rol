// Área pastoral: pastores (ofícios de ministro), atos pastorais, férias e licenças, relatórios.

import { Router } from 'express';
import { db, limpar, erro } from '../db.js';
import { ATRIBUICOES, TIPOS_ATO, TIPOS_LICENCA, alertasLicencas, panorama, consolidar, diasLicenca, rotuloAto } from '../regras/pastoral.js';
import { ehDataValida, hojeISO, somarMeses } from '../regras/datas.js';
import { oficiosDetalhados } from '../servicos.js';

export const pastoral = Router();

function pastorOu404(id) {
  const o = db().prepare("SELECT * FROM oficios WHERE id = ? AND oficio = 'ministro'").get(Number(id));
  if (!o) throw erro(404, 'Pastor não encontrado.');
  return o;
}

function intervalo(q) {
  const de = q.de && ehDataValida(q.de) ? q.de : '0000-01-01';
  const ate = q.ate && ehDataValida(q.ate) ? q.ate : '9999-12-31';
  if (de > ate) throw erro(400, 'Período inválido.');
  return { de, ate };
}

const ATO_SQL = `SELECT a.*, p.nome AS pessoa_nome FROM atos_pastorais a LEFT JOIN pessoas p ON p.id = a.pessoa_id`;
const comRotulo = (a) => ({ ...a, rotulo: rotuloAto(a), atribuicao: TIPOS_ATO[a.tipo]?.atribuicao ?? 'outros', base: TIPOS_ATO[a.tipo]?.base, quantidadeRotulo: TIPOS_ATO[a.tipo]?.quantidade ?? null });

pastoral.get('/catalogo', (_req, res) => res.json({ atribuicoes: ATRIBUICOES, tipos: TIPOS_ATO, licencas: TIPOS_LICENCA }));

// ---------------- Pastores ----------------
pastoral.get('/', (_req, res) => {
  const ref = hojeISO();
  const umAno = somarMeses(ref, -12);
  const pastores = oficiosDetalhados(ref)
    .filter((o) => o.oficio === 'ministro')
    .map((o) => {
      const atos = db().prepare('SELECT tipo, subtipo, combinado, data FROM atos_pastorais WHERE oficio_id = ? AND data >= ?').all(o.id, umAno);
      const licencas = db().prepare('SELECT * FROM licencas_pastorais WHERE oficio_id = ? ORDER BY inicio').all(o.id);
      const emLicenca = licencas.find((l) => l.inicio <= ref && l.fim >= ref) || null;
      const { alertas, feriasAno } = alertasLicencas(licencas, ref);
      const total = db().prepare('SELECT COUNT(*) n FROM atos_pastorais WHERE oficio_id = ?').get(o.id).n;
      return {
        ...o,
        atual: o.ativos[0] ?? null,
        totalAtos: total,
        atos12m: atos.length,
        panorama: panorama(atos),
        emLicenca: emLicenca ? { ...emLicenca, rotulo: TIPOS_LICENCA[emLicenca.tipo].rotulo } : null,
        feriasAno,
        alertas: [...o.alertas, ...alertas],
      };
    })
    // em exercício primeiro
    .sort((a, b) => Number(!!b.atual) - Number(!!a.atual) || a.nome.localeCompare(b.nome, 'pt-BR'));
  res.json(pastores);
});

pastoral.put('/pastores/:id', (req, res) => {
  const o = pastorOu404(req.params.id);
  const b = req.body;
  if (b.data_ordenacao && !ehDataValida(b.data_ordenacao)) throw erro(400, 'Data de ordenação inválida.');
  if (!o.pessoa_id && !b.nome_livre?.trim()) throw erro(400, 'Informe o nome do pastor.');
  db().prepare(`UPDATE oficios SET nome_livre = :nome_livre, data_ordenacao = :data_ordenacao, igreja_ordenacao = :igreja_ordenacao,
                telefone = :telefone, email = :email, presbiterio = :presbiterio, observacoes = :observacoes WHERE id = :id`)
    .run(limpar({
      id: o.id,
      nome_livre: o.pessoa_id ? null : b.nome_livre?.trim(),
      data_ordenacao: b.data_ordenacao,
      igreja_ordenacao: b.igreja_ordenacao?.trim(),
      telefone: b.telefone?.trim(),
      email: b.email?.trim(),
      presbiterio: b.presbiterio?.trim(),
      observacoes: b.observacoes?.trim(),
    }));
  res.json({ ok: true });
});

// ---------------- Atos pastorais ----------------
function validarAto(b) {
  if (!TIPOS_ATO[b.tipo]) throw erro(400, 'Escolha o tipo de atividade.');
  if (!ehDataValida(b.data)) throw erro(400, 'Informe uma data válida.');
  if (b.data > hojeISO()) throw erro(400, 'Registre somente atividades já realizadas.');
  const t = TIPOS_ATO[b.tipo];
  let subtipo = null;
  if (t.subtipos) {
    if (!t.subtipos[b.subtipo]) throw erro(400, `Escolha: ${t.subtipoRotulo.toLowerCase()}.`);
    subtipo = b.subtipo;
  }
  const combinado = t.combinavel && (b.combinado === true || b.combinado === 1 || b.combinado === '1') ? 1 : 0;
  const qtd = b.quantidade === '' || b.quantidade == null ? null : Number(b.quantidade);
  if (qtd != null && (!Number.isInteger(qtd) || qtd < 0 || qtd > 100000)) throw erro(400, 'Quantidade inválida.');
  return limpar({
    tipo: b.tipo,
    subtipo,
    combinado,
    data: b.data,
    descricao: b.descricao?.trim(),
    local: b.local?.trim(),
    pessoa_id: b.pessoa_id ? Number(b.pessoa_id) : null,
    pessoas: b.pessoas?.trim(),
    quantidade: qtd,
    texto_biblico: b.texto_biblico?.trim(),
    observacao: b.observacao?.trim(),
  });
}

pastoral.get('/:id/atos', (req, res) => {
  const o = pastorOu404(req.params.id);
  const { de, ate } = intervalo(req.query);
  let lista = db().prepare(`${ATO_SQL} WHERE a.oficio_id = ? AND a.data BETWEEN ? AND ? ORDER BY a.data DESC, a.id DESC`).all(o.id, de, ate).map(comRotulo);
  if (req.query.atribuicao) {
    const at = req.query.atribuicao;
    lista = lista.filter((a) => a.atribuicao === at || (a.combinado && ['palavra', 'culto'].includes(at)));
  }
  res.json(lista);
});

pastoral.post('/:id/atos', (req, res) => {
  const o = pastorOu404(req.params.id);
  const a = validarAto(req.body);
  const r = db()
    .prepare(`INSERT INTO atos_pastorais (oficio_id, tipo, subtipo, combinado, data, descricao, local, pessoa_id, pessoas, quantidade, texto_biblico, observacao)
              VALUES (:oficio_id, :tipo, :subtipo, :combinado, :data, :descricao, :local, :pessoa_id, :pessoas, :quantidade, :texto_biblico, :observacao)`)
    .run({ oficio_id: o.id, ...a });
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

pastoral.put('/atos/:id', (req, res) => {
  const a = validarAto(req.body);
  const r = db()
    .prepare(`UPDATE atos_pastorais SET tipo = :tipo, subtipo = :subtipo, combinado = :combinado, data = :data, descricao = :descricao, local = :local, pessoa_id = :pessoa_id,
              pessoas = :pessoas, quantidade = :quantidade, texto_biblico = :texto_biblico, observacao = :observacao,
              atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`)
    .run({ ...a, id: Number(req.params.id) });
  if (!r.changes) throw erro(404, 'Registro não encontrado.');
  res.json({ ok: true });
});

pastoral.delete('/atos/:id', (req, res) => {
  const r = db().prepare('DELETE FROM atos_pastorais WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Registro não encontrado.');
  res.json({ ok: true });
});

/** Atos pastorais ligados a um membro (para a ficha). */
pastoral.get('/membro/:pessoaId', (req, res) => {
  const lista = db()
    .prepare(`SELECT a.*, COALESCE(p.nome, o.nome_livre) AS pastor_nome FROM atos_pastorais a
              JOIN oficios o ON o.id = a.oficio_id LEFT JOIN pessoas p ON p.id = o.pessoa_id
              WHERE a.pessoa_id = ? ORDER BY a.data DESC LIMIT 50`)
    .all(Number(req.params.pessoaId))
    .map(comRotulo);
  res.json(lista);
});

// ---------------- Relatório ----------------
pastoral.get('/:id/relatorio', (req, res) => {
  const o = pastorOu404(req.params.id);
  const { de, ate } = intervalo(req.query);
  const atos = db().prepare(`${ATO_SQL} WHERE a.oficio_id = ? AND a.data BETWEEN ? AND ? ORDER BY a.data, a.id`).all(o.id, de, ate).map(comRotulo);
  const licencas = db()
    .prepare('SELECT * FROM licencas_pastorais WHERE oficio_id = ? AND inicio <= ? AND fim >= ? ORDER BY inicio')
    .all(o.id, ate, de)
    .map((l) => ({ ...l, rotulo: TIPOS_LICENCA[l.tipo].rotulo, dias: diasLicenca(l) }));
  const nome = o.pessoa_id ? db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(o.pessoa_id)?.nome : o.nome_livre;
  res.json({
    pastor: { id: o.id, nome, presbiterio: o.presbiterio },
    de,
    ate,
    total: atos.length,
    grupos: consolidar(atos),
    atos,
    licencas,
  });
});

// ---------------- Férias e licenças ----------------
pastoral.get('/:id/licencas', (req, res) => {
  const o = pastorOu404(req.params.id);
  const lista = db().prepare('SELECT * FROM licencas_pastorais WHERE oficio_id = ? ORDER BY inicio DESC').all(o.id);
  res.json({
    lista: lista.map((l) => ({ ...l, rotulo: TIPOS_LICENCA[l.tipo]?.rotulo, base: TIPOS_LICENCA[l.tipo]?.base, dias: diasLicenca(l) })),
    ...alertasLicencas(lista, hojeISO()),
  });
});

pastoral.post('/:id/licencas', (req, res) => {
  const o = pastorOu404(req.params.id);
  const b = req.body;
  if (!TIPOS_LICENCA[b.tipo]) throw erro(400, 'Tipo inválido.');
  if (!ehDataValida(b.inicio) || !ehDataValida(b.fim)) throw erro(400, 'Informe início e fim.');
  if (b.fim < b.inicio) throw erro(400, 'O fim deve ser igual ou posterior ao início.');
  const dias = diasLicenca(b);
  const avisos = [];
  if (b.tipo === 'ausencia' && dias > 10 && !b.autorizacao?.trim()) avisos.push(`Ausência de ${dias} dias exige licença do Conselho (CI art. 39). Informe a ata de autorização.`);
  if (b.tipo === 'licenca_interesse' && dias > 366) avisos.push('A licença para interesses particulares é concedida por um ano de cada vez (CI art. 42).');
  if (avisos.length && !b.confirmar) return res.status(409).json({ erro: 'Confirme os avisos para prosseguir.', avisos });
  db().prepare('INSERT INTO licencas_pastorais (oficio_id, tipo, inicio, fim, autorizacao, observacao) VALUES (?, ?, ?, ?, ?, ?)')
    .run(o.id, b.tipo, b.inicio, b.fim, b.autorizacao?.trim() || null, b.observacao?.trim() || null);
  res.status(201).json({ ok: true });
});

pastoral.delete('/licencas/:id', (req, res) => {
  const r = db().prepare('DELETE FROM licencas_pastorais WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Registro não encontrado.');
  res.json({ ok: true });
});
