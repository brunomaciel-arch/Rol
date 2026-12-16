// Tesouraria (área com senha própria): contas, categorias, lançamentos, balancete mensal,
// relatório anual, contribuições por pessoa e valores para o Relatório ao Presbitério.
// Valores em CENTAVOS (inteiros) em toda a API.

import { Router } from 'express';
import { db, erro } from '../db.js';
import { bancoArea, alterarArea } from '../areas.js';
import { GRUPOS } from '../tesouraria/esquema.js';

export const tesouraria = Router();
const T = 'tesouraria';
const banco = () => bancoArea(T);

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const FORMAS = ['dinheiro', 'pix', 'transferencia', 'cheque', 'cartao', 'boleto', 'outro'];
const MAX_CENTAVOS = 100_000_000_000; // R$ 1 bilhão

const texto = (v, max = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const inteiro = (v) => (v === null || v === undefined || v === '' ? null : Number.isInteger(Number(v)) ? Number(v) : NaN);

function dataValida(d, rotulo = 'Data') {
  if (!DATA.test(d || '') || Number.isNaN(Date.parse(`${d}T12:00:00Z`))) throw erro(400, `${rotulo} inválida.`);
  return d;
}

function ultimoDia(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

function diaAnterior(data) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

function mesFechado(b, data) {
  return !!b.prepare('SELECT 1 FROM fechamentos WHERE mes = ?').get(String(data).slice(0, 7));
}

function exigirMesAberto(b, data) {
  if (mesFechado(b, data)) {
    throw erro(423, `O mês ${data.slice(5, 7)}/${data.slice(0, 4)} está fechado. Reabra o mês para alterar lançamentos dele.`, { codigo: 'MES_FECHADO' });
  }
}

/** Saldo de cada conta ao final do dia `ate` (inclusive). */
function saldos(b, ate) {
  return b
    .prepare(
      `SELECT c.id, c.nome, c.tipo, c.ativa,
         c.saldo_inicial
         + COALESCE((SELECT SUM(valor) FROM lancamentos WHERE conta_id = c.id AND tipo = 'receita' AND data <= :ate), 0)
         - COALESCE((SELECT SUM(valor) FROM lancamentos WHERE conta_id = c.id AND tipo IN ('despesa','transferencia') AND data <= :ate), 0)
         + COALESCE((SELECT SUM(valor) FROM lancamentos WHERE conta_destino_id = c.id AND tipo = 'transferencia' AND data <= :ate), 0) AS saldo
       FROM contas c ORDER BY c.ativa DESC, c.tipo, c.nome`,
    )
    .all({ ate });
}
const soma = (linhas, campo = 'saldo') => linhas.reduce((s, l) => s + (l[campo] || 0), 0);

function nomeDaPessoa(id) {
  return db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(id)?.nome ?? null;
}

// ---------------------------------------------------------------- resumo

tesouraria.get('/resumo', (req, res) => {
  const b = banco();
  const hoje = new Date().toISOString().slice(0, 10);
  const ano = Number(req.query.ano) || Number(hoje.slice(0, 4));
  const mesAtual = hoje.slice(0, 7);
  const contas = saldos(b, '9999-12-31');
  const totais = (de, ate) =>
    b.prepare(`SELECT COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor END), 0) receitas, COALESCE(SUM(CASE WHEN tipo = 'despesa' THEN valor END), 0) despesas
               FROM lancamentos WHERE data BETWEEN ? AND ?`).get(de, ate);
  const meses = b
    .prepare(`SELECT substr(data, 6, 2) mes, COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor END), 0) receitas, COALESCE(SUM(CASE WHEN tipo = 'despesa' THEN valor END), 0) despesas
              FROM lancamentos WHERE data BETWEEN ? AND ? GROUP BY mes`)
    .all(`${ano}-01-01`, `${ano}-12-31`);
  const porMes = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, '0');
    const l = meses.find((x) => x.mes === m);
    return { mes: m, receitas: l?.receitas ?? 0, despesas: l?.despesas ?? 0 };
  });
  res.json({
    ano,
    contas,
    total: soma(contas.filter((c) => c.ativa || c.saldo)),
    mes: { mes: mesAtual, ...totais(`${mesAtual}-01`, ultimoDia(mesAtual)) },
    anoTotais: totais(`${ano}-01-01`, `${ano}-12-31`),
    porMes,
    categoriasAno: b
      .prepare(`SELECT c.id, c.nome, c.tipo, SUM(l.valor) total FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
                WHERE l.data BETWEEN ? AND ? GROUP BY c.id ORDER BY total DESC`)
      .all(`${ano}-01-01`, `${ano}-12-31`),
    naoConciliados: b.prepare("SELECT COUNT(*) n FROM lancamentos WHERE conciliado = 0 AND tipo != 'transferencia'").get().n,
    fechados: b.prepare('SELECT mes, fechado_em, observacao FROM fechamentos ORDER BY mes DESC').all(),
    total_lancamentos: b.prepare('SELECT COUNT(*) n FROM lancamentos').get().n,
  });
});

// ---------------------------------------------------------------- contas

function dadosConta(body, atual = {}) {
  const c = {
    nome: texto(body.nome, 80) ?? atual.nome,
    tipo: ['caixa', 'banco', 'aplicacao'].includes(body.tipo) ? body.tipo : atual.tipo ?? 'banco',
    banco: 'banco' in body ? texto(body.banco, 80) : atual.banco ?? null,
    agencia: 'agencia' in body ? texto(body.agencia, 20) : atual.agencia ?? null,
    numero: 'numero' in body ? texto(body.numero, 30) : atual.numero ?? null,
    saldo_inicial: 'saldo_inicial' in body ? inteiro(body.saldo_inicial) ?? 0 : atual.saldo_inicial ?? 0,
    data_saldo_inicial: 'data_saldo_inicial' in body ? (body.data_saldo_inicial ? dataValida(body.data_saldo_inicial, 'Data do saldo inicial') : null) : atual.data_saldo_inicial ?? null,
    ativa: 'ativa' in body ? (body.ativa ? 1 : 0) : atual.ativa ?? 1,
  };
  if (!c.nome) throw erro(400, 'Informe o nome da conta.');
  if (!Number.isInteger(c.saldo_inicial) || Math.abs(c.saldo_inicial) > MAX_CENTAVOS) throw erro(400, 'Saldo inicial inválido.');
  return c;
}

tesouraria.get('/contas', (_req, res) => res.json(saldos(banco(), '9999-12-31').map((s) => ({ ...banco().prepare('SELECT * FROM contas WHERE id = ?').get(s.id), saldo: s.saldo }))));

tesouraria.post('/contas', (req, res) => {
  const c = dadosConta(req.body);
  const id = alterarArea(T, (b) => Number(b.prepare(`INSERT INTO contas (nome, tipo, banco, agencia, numero, saldo_inicial, data_saldo_inicial, ativa)
    VALUES (:nome, :tipo, :banco, :agencia, :numero, :saldo_inicial, :data_saldo_inicial, :ativa)`).run(c).lastInsertRowid));
  res.status(201).json({ id });
});

tesouraria.put('/contas/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(T, (b) => {
    const atual = b.prepare('SELECT * FROM contas WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Conta não encontrada.');
    const c = dadosConta(req.body, atual);
    if (c.saldo_inicial !== atual.saldo_inicial && b.prepare('SELECT 1 FROM fechamentos LIMIT 1').get()) {
      throw erro(423, 'Há meses fechados: o saldo inicial não pode mudar (mudaria balancetes já conferidos). Reabra os meses antes.', { codigo: 'MES_FECHADO' });
    }
    b.prepare(`UPDATE contas SET nome = :nome, tipo = :tipo, banco = :banco, agencia = :agencia, numero = :numero, saldo_inicial = :saldo_inicial,
               data_saldo_inicial = :data_saldo_inicial, ativa = :ativa WHERE id = :id`).run({ ...c, id });
  });
  res.json({ ok: true });
});

tesouraria.delete('/contas/:id', (req, res) => {
  const id = Number(req.params.id);
  const r = alterarArea(T, (b) => {
    if (!b.prepare('SELECT 1 FROM contas WHERE id = ?').get(id)) throw erro(404, 'Conta não encontrada.');
    const usada = b.prepare('SELECT 1 FROM lancamentos WHERE conta_id = ? OR conta_destino_id = ? LIMIT 1').get(id, id);
    if (usada) {
      b.prepare('UPDATE contas SET ativa = 0 WHERE id = ?').run(id);
      return { desativada: true };
    }
    b.prepare('DELETE FROM contas WHERE id = ?').run(id);
    return { removida: true };
  });
  res.json(r);
});

// ---------------------------------------------------------------- categorias

tesouraria.get('/categorias', (_req, res) => {
  res.json({
    categorias: banco().prepare('SELECT c.*, (SELECT COUNT(*) FROM lancamentos l WHERE l.categoria_id = c.id) usos FROM categorias c ORDER BY c.tipo DESC, c.ativa DESC, c.ordem, c.nome').all(),
    grupos: GRUPOS,
  });
});

function dadosCategoria(body, atual = {}) {
  const c = {
    nome: texto(body.nome, 80) ?? atual.nome,
    tipo: ['receita', 'despesa'].includes(body.tipo) ? body.tipo : atual.tipo,
    grupo: body.grupo ?? atual.grupo,
    contribuicao: 'contribuicao' in body ? (body.contribuicao ? 1 : 0) : atual.contribuicao ?? 0,
    ativa: 'ativa' in body ? (body.ativa ? 1 : 0) : atual.ativa ?? 1,
  };
  if (!c.nome) throw erro(400, 'Informe o nome da categoria.');
  if (!c.tipo) throw erro(400, 'Informe se a categoria é de receita ou de despesa.');
  if (!GRUPOS[c.grupo] || GRUPOS[c.grupo].tipo !== c.tipo) throw erro(400, 'Escolha em que linha do Relatório ao Presbitério esta categoria entra.');
  return c;
}

tesouraria.post('/categorias', (req, res) => {
  const c = dadosCategoria(req.body);
  const id = alterarArea(T, (b) =>
    Number(b.prepare('INSERT INTO categorias (nome, tipo, grupo, contribuicao, ativa, ordem) VALUES (:nome, :tipo, :grupo, :contribuicao, :ativa, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM categorias))').run(c).lastInsertRowid),
  );
  res.status(201).json({ id });
});

tesouraria.put('/categorias/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(T, (b) => {
    const atual = b.prepare('SELECT * FROM categorias WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Categoria não encontrada.');
    const c = dadosCategoria(req.body, atual);
    if (c.tipo !== atual.tipo && b.prepare('SELECT 1 FROM lancamentos WHERE categoria_id = ? LIMIT 1').get(id)) {
      throw erro(400, 'Esta categoria já tem lançamentos: não dá para trocar receita por despesa.');
    }
    b.prepare('UPDATE categorias SET nome = :nome, tipo = :tipo, grupo = :grupo, contribuicao = :contribuicao, ativa = :ativa WHERE id = :id').run({ ...c, id });
  });
  res.json({ ok: true });
});

tesouraria.delete('/categorias/:id', (req, res) => {
  const id = Number(req.params.id);
  const r = alterarArea(T, (b) => {
    if (!b.prepare('SELECT 1 FROM categorias WHERE id = ?').get(id)) throw erro(404, 'Categoria não encontrada.');
    if (b.prepare('SELECT 1 FROM lancamentos WHERE categoria_id = ? LIMIT 1').get(id)) {
      b.prepare('UPDATE categorias SET ativa = 0 WHERE id = ?').run(id);
      return { desativada: true };
    }
    b.prepare('DELETE FROM categorias WHERE id = ?').run(id);
    return { removida: true };
  });
  res.json(r);
});

// ---------------------------------------------------------------- lançamentos

function dadosLancamento(b, body) {
  const l = {
    data: dataValida(body.data),
    tipo: body.tipo,
    valor: inteiro(body.valor),
    conta_id: inteiro(body.conta_id),
    conta_destino_id: body.tipo === 'transferencia' ? inteiro(body.conta_destino_id) : null,
    categoria_id: body.tipo === 'transferencia' ? null : inteiro(body.categoria_id),
    descricao: texto(body.descricao, 300),
    pessoa_id: body.tipo === 'receita' ? inteiro(body.pessoa_id) : null,
    pessoa_nome: body.tipo === 'receita' ? texto(body.pessoa_nome, 120) : null,
    forma: FORMAS.includes(body.forma) ? body.forma : null,
    documento: texto(body.documento, 60),
    conciliado: body.conciliado ? 1 : 0,
  };
  if (!['receita', 'despesa', 'transferencia'].includes(l.tipo)) throw erro(400, 'Tipo de lançamento inválido.');
  if (!Number.isInteger(l.valor) || l.valor <= 0 || l.valor > MAX_CENTAVOS) throw erro(400, 'Informe um valor maior que zero.');
  const conta = b.prepare('SELECT id, ativa FROM contas WHERE id = ?').get(l.conta_id);
  if (!conta) throw erro(400, 'Escolha a conta.');
  if (l.tipo === 'transferencia') {
    if (!b.prepare('SELECT 1 FROM contas WHERE id = ?').get(l.conta_destino_id)) throw erro(400, 'Escolha a conta de destino.');
    if (l.conta_destino_id === l.conta_id) throw erro(400, 'A conta de destino deve ser diferente da conta de origem.');
  } else {
    const cat = b.prepare('SELECT id, tipo FROM categorias WHERE id = ?').get(l.categoria_id);
    if (!cat) throw erro(400, 'Escolha a categoria.');
    if (cat.tipo !== l.tipo) throw erro(400, `A categoria escolhida é de ${cat.tipo}.`);
  }
  if (l.pessoa_id !== null) {
    if (Number.isNaN(l.pessoa_id)) throw erro(400, 'Contribuinte inválido.');
    const nome = nomeDaPessoa(l.pessoa_id);
    if (!nome) throw erro(400, 'Contribuinte não encontrado no rol.');
    l.pessoa_nome = nome;
  }
  return l;
}

const SELECT_LANC = `SELECT l.*, c.nome AS categoria_nome, c.grupo, co.nome AS conta_nome, cd.nome AS conta_destino_nome
  FROM lancamentos l LEFT JOIN categorias c ON c.id = l.categoria_id JOIN contas co ON co.id = l.conta_id LEFT JOIN contas cd ON cd.id = l.conta_destino_id`;

tesouraria.get('/lancamentos', (req, res) => {
  const b = banco();
  const w = [];
  const p = {};
  const q = req.query;
  if (DATA.test(q.de || '')) (w.push('l.data >= :de'), (p.de = q.de));
  if (DATA.test(q.ate || '')) (w.push('l.data <= :ate'), (p.ate = q.ate));
  if (['receita', 'despesa', 'transferencia'].includes(q.tipo)) (w.push('l.tipo = :tipo'), (p.tipo = q.tipo));
  if (Number(q.conta)) (w.push('(l.conta_id = :conta OR l.conta_destino_id = :conta)'), (p.conta = Number(q.conta)));
  if (Number(q.categoria)) (w.push('l.categoria_id = :categoria'), (p.categoria = Number(q.categoria)));
  if (Number(q.pessoa)) (w.push('l.pessoa_id = :pessoa'), (p.pessoa = Number(q.pessoa)));
  if (q.conciliado === '0' || q.conciliado === '1') (w.push('l.conciliado = :conc'), (p.conc = Number(q.conciliado)));
  if (typeof q.busca === 'string' && q.busca.trim()) {
    w.push("(l.descricao LIKE :b ESCAPE '\\' OR l.pessoa_nome LIKE :b ESCAPE '\\' OR l.documento LIKE :b ESCAPE '\\')");
    p.b = `%${q.busca.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  const onde = w.length ? `WHERE ${w.join(' AND ')}` : '';
  const limite = Math.min(Math.max(Number(q.limite) || 300, 1), 2000);
  const linhas = b.prepare(`${SELECT_LANC} ${onde} ORDER BY l.data DESC, l.id DESC LIMIT ${limite}`).all(p);
  const tot = b
    .prepare(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN l.tipo = 'receita' THEN l.valor END), 0) receitas, COALESCE(SUM(CASE WHEN l.tipo = 'despesa' THEN l.valor END), 0) despesas FROM lancamentos l ${onde}`)
    .get(p);
  const fechados = new Set(b.prepare('SELECT mes FROM fechamentos').all().map((f) => f.mes));
  res.json({ lancamentos: linhas.map((l) => ({ ...l, fechado: fechados.has(l.data.slice(0, 7)) })), total: tot.n, receitas: tot.receitas, despesas: tot.despesas, limite });
});

tesouraria.post('/lancamentos', (req, res) => {
  const id = alterarArea(T, (b) => {
    const l = dadosLancamento(b, req.body);
    exigirMesAberto(b, l.data);
    return Number(b.prepare(`INSERT INTO lancamentos (data, tipo, valor, conta_id, conta_destino_id, categoria_id, descricao, pessoa_id, pessoa_nome, forma, documento, conciliado)
      VALUES (:data, :tipo, :valor, :conta_id, :conta_destino_id, :categoria_id, :descricao, :pessoa_id, :pessoa_nome, :forma, :documento, :conciliado)`).run(l).lastInsertRowid);
  });
  res.status(201).json({ id });
});

tesouraria.put('/lancamentos/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(T, (b) => {
    const atual = b.prepare('SELECT * FROM lancamentos WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Lançamento não encontrado.');
    exigirMesAberto(b, atual.data);
    // Só marcar/desmarcar conferido com o extrato.
    if (Object.keys(req.body).length === 1 && 'conciliado' in req.body) {
      b.prepare("UPDATE lancamentos SET conciliado = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?").run(req.body.conciliado ? 1 : 0, id);
      return;
    }
    const l = dadosLancamento(b, { ...atual, ...req.body });
    exigirMesAberto(b, l.data);
    b.prepare(`UPDATE lancamentos SET data = :data, tipo = :tipo, valor = :valor, conta_id = :conta_id, conta_destino_id = :conta_destino_id, categoria_id = :categoria_id,
      descricao = :descricao, pessoa_id = :pessoa_id, pessoa_nome = :pessoa_nome, forma = :forma, documento = :documento, conciliado = :conciliado,
      atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`).run({ ...l, id });
  });
  res.json({ ok: true });
});

tesouraria.delete('/lancamentos/:id', (req, res) => {
  const id = Number(req.params.id);
  alterarArea(T, (b) => {
    const atual = b.prepare('SELECT data FROM lancamentos WHERE id = ?').get(id);
    if (!atual) throw erro(404, 'Lançamento não encontrado.');
    exigirMesAberto(b, atual.data);
    b.prepare('DELETE FROM lancamentos WHERE id = ?').run(id);
  });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- fechamento do mês

tesouraria.post('/fechamentos', (req, res) => {
  const mes = String(req.body.mes || '');
  if (!MES.test(mes)) throw erro(400, 'Mês inválido.');
  if (mes > new Date().toISOString().slice(0, 7)) throw erro(400, 'Só é possível fechar meses que já começaram.');
  alterarArea(T, (b) => {
    b.prepare('INSERT INTO fechamentos (mes, observacao) VALUES (?, ?) ON CONFLICT(mes) DO UPDATE SET observacao = excluded.observacao').run(mes, texto(req.body.observacao, 300));
  });
  res.json({ ok: true });
});

tesouraria.delete('/fechamentos/:mes', (req, res) => {
  const mes = String(req.params.mes);
  if (!MES.test(mes)) throw erro(400, 'Mês inválido.');
  alterarArea(T, (b) => b.prepare('DELETE FROM fechamentos WHERE mes = ?').run(mes));
  res.json({ ok: true });
});

// ---------------------------------------------------------------- relatórios

/** Balancete do mês: saldo anterior, receitas e despesas por categoria, saldo final. */
export function balancete(b, mes) {
  const inicio = `${mes}-01`;
  const fim = ultimoDia(mes);
  const anteriores = saldos(b, diaAnterior(inicio));
  const finais = saldos(b, fim);
  const porCategoria = (tipo) =>
    b.prepare(`SELECT c.id, c.nome, c.grupo, SUM(l.valor) total, COUNT(*) n FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
               WHERE l.tipo = ? AND l.data BETWEEN ? AND ? GROUP BY c.id ORDER BY c.ordem, c.nome`).all(tipo, inicio, fim);
  const receitas = porCategoria('receita');
  const despesas = porCategoria('despesa');
  const contas = finais
    .map((f) => ({ id: f.id, nome: f.nome, tipo: f.tipo, anterior: anteriores.find((a) => a.id === f.id)?.saldo ?? 0, final: f.saldo }))
    .filter((c) => c.anterior || c.final || b.prepare('SELECT 1 FROM contas WHERE id = ? AND ativa = 1').get(c.id));
  return {
    mes,
    inicio,
    fim,
    fechado: mesFechado(b, inicio),
    contas,
    saldoAnterior: soma(contas, 'anterior'),
    receitas,
    despesas,
    totalReceitas: soma(receitas, 'total'),
    totalDespesas: soma(despesas, 'total'),
    transferencias: b.prepare(`${SELECT_LANC} WHERE l.tipo = 'transferencia' AND l.data BETWEEN ? AND ? ORDER BY l.data`).all(inicio, fim),
    saldoFinal: soma(contas, 'final'),
  };
}

tesouraria.get('/balancete', (req, res) => {
  const mes = String(req.query.mes || new Date().toISOString().slice(0, 7));
  if (!MES.test(mes)) throw erro(400, 'Mês inválido.');
  res.json(balancete(banco(), mes));
});

/** Ano inteiro: cada categoria mês a mês, saldo inicial e final. */
tesouraria.get('/anual', (req, res) => {
  const b = banco();
  const ano = Number(req.query.ano) || new Date().getFullYear();
  const linhas = b
    .prepare(`SELECT c.id, c.nome, c.tipo, c.grupo, substr(l.data, 6, 2) mes, SUM(l.valor) total FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
              WHERE l.data BETWEEN ? AND ? GROUP BY c.id, mes ORDER BY c.tipo DESC, c.ordem, c.nome`)
    .all(`${ano}-01-01`, `${ano}-12-31`);
  const categorias = [];
  for (const l of linhas) {
    let c = categorias.find((x) => x.id === l.id);
    if (!c) categorias.push((c = { id: l.id, nome: l.nome, tipo: l.tipo, grupo: l.grupo, meses: Array(12).fill(0), total: 0 }));
    c.meses[Number(l.mes) - 1] = l.total;
    c.total += l.total;
  }
  const saldoInicial = soma(saldos(b, `${ano - 1}-12-31`));
  const saldoFinal = soma(saldos(b, `${ano}-12-31`));
  res.json({ ano, categorias, saldoInicial, saldoFinal, receitas: soma(categorias.filter((c) => c.tipo === 'receita'), 'total'), despesas: soma(categorias.filter((c) => c.tipo === 'despesa'), 'total') });
});

/** Contribuições (dízimos e ofertas) por pessoa no ano — sigiloso, só com a tesouraria aberta. */
tesouraria.get('/contribuicoes', (req, res) => {
  const b = banco();
  const ano = Number(req.query.ano) || new Date().getFullYear();
  const pessoa = Number(req.query.pessoa) || null;
  const filtro = pessoa ? 'AND l.pessoa_id = :pessoa' : '';
  const linhas = b
    .prepare(`SELECT l.pessoa_id, l.pessoa_nome, c.nome categoria, SUM(l.valor) total, COUNT(*) n FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
              WHERE l.tipo = 'receita' AND (l.pessoa_id IS NOT NULL OR l.pessoa_nome IS NOT NULL) AND l.data BETWEEN :de AND :ate ${filtro}
              GROUP BY COALESCE(l.pessoa_id, -1), COALESCE(l.pessoa_id, l.pessoa_nome), c.id ORDER BY l.pessoa_nome`)
    .all({ de: `${ano}-01-01`, ate: `${ano}-12-31`, ...(pessoa ? { pessoa } : {}) });
  const pessoas = [];
  for (const l of linhas) {
    const chave = l.pessoa_id ?? `nome:${l.pessoa_nome}`;
    let p = pessoas.find((x) => x.chave === chave);
    if (!p) pessoas.push((p = { chave, pessoa_id: l.pessoa_id, nome: l.pessoa_id ? nomeDaPessoa(l.pessoa_id) ?? l.pessoa_nome : l.pessoa_nome, categorias: [], total: 0, n: 0 }));
    p.categorias.push({ nome: l.categoria, total: l.total, n: l.n });
    p.total += l.total;
    p.n += l.n;
  }
  pessoas.sort((a, b2) => (a.nome || '').localeCompare(b2.nome || '', 'pt-BR'));
  const lancamentos = pessoa ? b.prepare(`${SELECT_LANC} WHERE l.tipo = 'receita' AND l.pessoa_id = ? AND l.data BETWEEN ? AND ? ORDER BY l.data`).all(pessoa, `${ano}-01-01`, `${ano}-12-31`) : undefined;
  res.json({ ano, pessoas, total: soma(pessoas, 'total'), ...(lancamentos ? { lancamentos } : {}) });
});

/** Valores da parte IV (Informações Financeiras) do Relatório ao Presbitério, em reais. */
export function valoresRelatorio(b, ano) {
  const totais = b
    .prepare(`SELECT c.grupo, SUM(l.valor) total FROM lancamentos l JOIN categorias c ON c.id = l.categoria_id
              WHERE l.tipo IN ('receita','despesa') AND l.data BETWEEN ? AND ? GROUP BY c.grupo`)
    .all(`${ano}-01-01`, `${ano}-12-31`);
  const reais = (c) => Math.round(c) / 100;
  const v = { saldo_anterior: reais(soma(saldos(b, `${ano - 1}-12-31`))), saldo_seguinte: reais(soma(saldos(b, `${ano}-12-31`))) };
  for (const g of Object.keys(GRUPOS)) v[g] = reais(totais.find((t) => t.grupo === g)?.total ?? 0);
  return v;
}

tesouraria.get('/relatorio-presbiterio', (req, res) => {
  const ano = Number(req.query.ano) || new Date().getFullYear() - 1;
  res.json({ ano, valores: valoresRelatorio(banco(), ano) });
});
