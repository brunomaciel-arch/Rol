// Livro de atas do Conselho — conforme o Regulamento para Confecção de Atas dos Concílios da IPB.
//
//  • livros com termo de abertura e de encerramento (art. 3º), de 50 a 100 folhas (art. 8º §1º);
//  • atas numeradas, em parágrafo único, com notas de rodapé obrigatórias (art. 6º §9º);
//  • ata LAVRADA não se altera (art. 13): erros se corrigem por auto de correção, emenda
//    ou acréscimo (art. 15), lavrado em seguida no mesmo livro;
//  • assuntos disciplinares em livro próprio (art. 12 §4º);
//  • relatório de atos pastorais e recepção de membros (art. 12 §§1º–2º) sugeridos a partir
//    das movimentações e da área pastoral.

import { Router } from 'express';
import { db, transacao, erro } from '../db.js';
import { composicaoConselho, nomeComTitulo, comTitulo } from '../servicos.js';
import { TIPOS } from '../regras/catalogo.js';
import { eventosValidos } from '../regras/situacao.js';
import { hojeISO, ehDataValida, somarMeses } from '../regras/datas.js';
import { renderizar, dataExtenso, dataLonga, horaExtenso, horaPorExtenso, diaPorExtenso, lista, dataBR } from '../modelos.js';
import { lerFormato, semDestaques, separarResolucoes } from '../regras/formato-ata.js';
import { conferirAta } from '../regras/conferencia-ata.js';
import { modeloPara } from './documentos.js';

export const atas = Router();

const ROTULO_LIVRO = { conselho: 'Livro de atas do Conselho', disciplinar: 'Livro de atas de assuntos disciplinares' };
const json = (t, padrao) => {
  try {
    return JSON.parse(t);
  } catch {
    return padrao;
  }
};

function livro(id) {
  const l = db().prepare('SELECT * FROM livros_atas WHERE id = ?').get(Number(id));
  if (!l) throw erro(404, 'Livro não encontrado.');
  return l;
}

function folhasUsadas(livroId) {
  return db().prepare("SELECT COALESCE(SUM(folhas), 0) n FROM atas WHERE livro_id = ? AND status = 'lavrada'").get(livroId).n;
}

function proximoNumeroAta(tipoLivro) {
  const r = db()
    .prepare(`SELECT MAX(a.numero) n FROM atas a JOIN livros_atas l ON l.id = a.livro_id WHERE l.tipo = ? AND a.numero IS NOT NULL`)
    .get(tipoLivro);
  const base = db().prepare("SELECT valor FROM meta WHERE chave = ?").get(`atas_proximo_${tipoLivro}`)?.valor;
  return Math.max((r.n ?? 0) + 1, Number(base) || 1);
}

function resumoLivro(l) {
  const usadas = folhasUsadas(l.id);
  const contagem = db().prepare("SELECT COUNT(*) total, SUM(status = 'rascunho') rascunhos FROM atas WHERE livro_id = ?").get(l.id);
  return {
    ...l,
    formato: lerFormato(l.formato),
    lavradas: db().prepare("SELECT COUNT(*) n FROM atas WHERE livro_id = ? AND status = 'lavrada'").get(l.id).n,
    rotulo: `${ROTULO_LIVRO[l.tipo]} nº ${l.numero}`,
    folhasUsadas: usadas,
    proximaFolha: l.folha_inicial + usadas,
    restantes: l.folhas - usadas,
    atas: contagem.total,
    rascunhos: contagem.rascunhos ?? 0,
    aberto: !l.encerramento,
  };
}

// ---------------------------------------------------------------- livros
atas.get('/livros', (_req, res) => {
  const livros = db().prepare('SELECT * FROM livros_atas ORDER BY tipo, numero DESC').all().map(resumoLivro);
  res.json({ livros, proximoNumero: { conselho: proximoNumeroAta('conselho'), disciplinar: proximoNumeroAta('disciplinar') } });
});

atas.post('/livros', (req, res) => {
  const tipo = req.body.tipo === 'disciplinar' ? 'disciplinar' : 'conselho';
  if (db().prepare('SELECT 1 FROM livros_atas WHERE tipo = ? AND encerramento IS NULL').get(tipo)) {
    throw erro(409, 'Já existe um livro aberto deste tipo. Encerre-o antes de abrir outro (art. 4º: troca de livro por justa razão, consignada em ata).');
  }
  const abertura = req.body.abertura || hojeISO();
  if (!ehDataValida(abertura)) throw erro(400, 'Data de abertura inválida.');
  const folhas = Number(req.body.folhas) || 100;
  if (folhas < 50 || folhas > 100) throw erro(400, 'O livro deve ter de 50 a 100 folhas (Regulamento de Atas, art. 8º §1º).');
  const anterior = db().prepare('SELECT MAX(numero) n FROM livros_atas WHERE tipo = ?').get(tipo).n ?? 0;
  const numero = Number(req.body.numero) || anterior + 1;
  if (numero <= anterior) throw erro(400, `O número do livro deve ser maior que ${anterior}.`);
  const presidente = String(req.body.presidente || composicaoConselho(abertura).presidente?.nome || '').trim() || null;
  const r = transacao((c) => {
    // Continuação de livros físicos: a próxima ata pode começar de um número informado.
    if (Number(req.body.primeira_ata) > 0) {
      c.prepare('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(`atas_proximo_${tipo}`, String(Number(req.body.primeira_ata)));
    }
    return Number(
      c.prepare('INSERT INTO livros_atas (tipo, numero, abertura, folhas, presidente, local, formato) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(tipo, numero, abertura, folhas, presidente, String(req.body.local || '').trim() || null, JSON.stringify(lerFormato(req.body.formato))).lastInsertRowid,
    );
  });
  res.status(201).json({ id: r });
});

/** Formato das próximas atas do livro. As lavradas conservam o seu. */
atas.put('/livros/:id/formato', (req, res) => {
  const l = livro(req.params.id);
  if (l.encerramento) throw erro(409, 'Livro já encerrado.');
  const formato = lerFormato({ ...lerFormato(l.formato), ...req.body });
  db().prepare('UPDATE livros_atas SET formato = ? WHERE id = ?').run(JSON.stringify(formato), l.id);
  res.json(formato);
});

atas.post('/livros/:id/encerrar', (req, res) => {
  const l = livro(req.params.id);
  if (l.encerramento) throw erro(409, 'Livro já encerrado.');
  if (db().prepare("SELECT 1 FROM atas WHERE livro_id = ? AND status = 'rascunho'").get(l.id)) throw erro(409, 'Há atas em rascunho neste livro: lavre-as ou exclua-as antes de encerrar.');
  const data = req.body.data || hojeISO();
  if (!ehDataValida(data)) throw erro(400, 'Data inválida.');
  const presidente = String(req.body.presidente || composicaoConselho(data).presidente?.nome || l.presidente || '').trim() || null;
  db().prepare('UPDATE livros_atas SET encerramento = ?, presidente = COALESCE(?, presidente) WHERE id = ?').run(data, presidente, l.id);
  res.json({ ok: true });
});

/** Termo de abertura ou de encerramento, com o modelo (padrão ou da igreja). */
atas.get('/livros/:id/termo/:qual', (req, res) => {
  const l = livro(req.params.id);
  const qual = req.params.qual === 'encerramento' ? 'termo_encerramento' : 'termo_abertura';
  const ig = db().prepare('SELECT nome, cidade FROM igreja WHERE id = 1').get();
  const data = qual === 'termo_encerramento' ? l.encerramento : l.abertura;
  const { texto } = renderizar(modeloPara('ata', qual).corpo, {
    folhas: `${l.folhas} (${porExtensoSimples(l.folhas)})`,
    igreja: ig.nome,
    livro_tipo_frase: l.tipo === 'disciplinar' ? ', para assuntos disciplinares' : '',
    livro_numero: String(l.numero),
    presidente: l.presidente || '____',
    cidade: ig.cidade || '____',
    data: data ? dataLonga(data) : '____',
  });
  res.json({ texto, livro: resumoLivro(l), igreja: ig });
});

function porExtensoSimples(n) {
  return { 50: 'cinquenta', 60: 'sessenta', 70: 'setenta', 80: 'oitenta', 90: 'noventa', 100: 'cem' }[n] ?? String(n);
}

// ---------------------------------------------------------------- contexto e sugestões
function frasesMovimentacao(m) {
  const nome = m.nome;
  const ig = m.igreja_relacionada;
  switch (m.tipo) {
    case 'profissao_fe':
      return `Examinou quanto à fé, ao conhecimento do evangelho e à prática da vida cristã e recebeu por profissão de fé ${nome}, batizad${m.genero === 'F' ? 'a' : 'o'} na infância (CI art. 16 a)`;
    case 'profissao_fe_batismo':
      return `Examinou quanto à fé, ao conhecimento do evangelho e à prática da vida cristã e recebeu por profissão de fé e batismo ${nome} (CI art. 16 b)`;
    case 'carta_recebida':
      return `Recebeu por carta de transferência${ig ? ` da ${ig}` : ''} ${nome} (CI art. 16 c)`;
    case 'jurisdicao_pedido':
      return `Recebeu por jurisdição a pedido ${nome}${ig ? `, procedente da ${ig}` : ''} (CI art. 16 d)`;
    case 'jurisdicao_ex_officio':
      return `Assumiu jurisdição ex officio sobre ${nome}${ig ? `, procedente da ${ig}` : ''} (CI art. 16 e)`;
    case 'restauracao':
      return `Restaurou à plena comunhão ${nome} (CI art. 16 f; CD art. 134)`;
    case 'batismo_infancia':
      return `Arrolou como membro não comungante, pelo batismo na infância, ${nome} (CI art. 17 a)`;
    case 'transferencia_pais':
      return `Arrolou como membro não comungante, por transferência dos pais, ${nome} (CI art. 17 b)`;
    case 'carta_expedida':
      return `Concedeu carta de transferência a ${nome}${ig ? ` para a ${ig}` : ''} (CI art. 18–22)`;
    case 'falecimento':
      return `Registrou o falecimento de ${nome}`;
    default:
      return `${TIPOS[m.tipo]?.rotulo ?? m.tipo}: ${nome}`;
  }
}

function sugestoes(tipoLivro, desde, ate) {
  const todos = db().prepare('SELECT * FROM movimentacoes ORDER BY data, id').all();
  const validos = new Set(eventosValidos(todos).map((e) => e.id));
  const ligadas = new Set(db().prepare('SELECT movimentacao_id FROM ata_movimentacoes').all().map((r) => r.movimentacao_id));
  const movs = db()
    .prepare(`SELECT m.*, p.nome, p.genero FROM movimentacoes m JOIN pessoas p ON p.id = m.pessoa_id
              WHERE m.data > ? AND m.data <= ? AND m.tipo != 'retificacao' ORDER BY m.data, m.id`)
    .all(desde || '0000-00-00', ate)
    .filter((m) => validos.has(m.id) && !TIPOS[m.tipo]?.transcricao)
    .filter((m) => (tipoLivro === 'disciplinar') === (TIPOS[m.tipo]?.grupo === 'disciplina'))
    .map((m) => ({ id: m.id, data: m.data, tipo: m.tipo, rotulo: TIPOS[m.tipo]?.rotulo, grupo: TIPOS[m.tipo]?.grupo, nome: m.nome, frase: frasesMovimentacao(m), jaEmAta: ligadas.has(m.id) }));

  // Relatório de atos pastorais (Regulamento de Atas, art. 12 §2º).
  let relatorio = null;
  if (tipoLivro === 'conselho') {
    const atos = db()
      .prepare(`SELECT a.tipo, a.data, a.local, a.quantidade, a.pessoas, COALESCE(p.nome, o.nome_livre) AS ministro
                FROM atos_pastorais a JOIN oficios o ON o.id = a.oficio_id LEFT JOIN pessoas p ON p.id = o.pessoa_id
                WHERE a.data > ? AND a.data <= ? ORDER BY a.data`)
      .all(desde || '0000-00-00', ate);
    if (atos.length) {
      const ceias = atos.filter((a) => a.tipo === 'santa_ceia');
      const conta = (t) => atos.filter((a) => a.tipo === t).length;
      const partes = [];
      if (ceias.length) {
        partes.push(`a Santa Ceia do Senhor foi celebrada ${ceias.length} ${ceias.length === 1 ? 'vez' : 'vezes'}: ${ceias.map((c) => `em ${dataBR(c.data)}${c.local ? `, ${c.local}` : ''}, pelo ${comTitulo('Rev.', c.ministro)}`).join('; ')}`);
      }
      const extras = [
        ['batismo_infantil', 'batismo de criança', 'batismos de crianças'],
        ['profissao_fe', 'profissão de fé', 'profissões de fé'],
        ['casamento', 'casamento religioso com efeito civil', 'casamentos religiosos com efeito civil'],
        ['bencao_matrimonial', 'bênção matrimonial', 'bênçãos matrimoniais'],
        ['funeral', 'ofício fúnebre', 'ofícios fúnebres'],
        ['visita', 'visita pastoral', 'visitas pastorais'],
        ['visita_enfermo', 'visita a enfermo', 'visitas a enfermos'],
      ]
        .map(([t, s, p]) => (conta(t) ? `${conta(t)} ${conta(t) === 1 ? s : p}` : null))
        .filter(Boolean);
      if (extras.length) partes.push(`${extras.length === 1 && extras[0].startsWith('1 ') ? 'registrou-se' : 'registraram-se'} ${lista(extras)}`);
      relatorio = partes.length ? `O pastor apresentou o relatório dos atos pastorais do período (CI art. 36, parágrafo único), informando que ${partes.join('; ')}.` : null;
    }
  }
  return { movimentacoes: movs, relatorio };
}

atas.get('/contexto', (req, res) => {
  const tipoLivro = req.query.livro === 'disciplinar' ? 'disciplinar' : 'conselho';
  const data = ehDataValida(req.query.data) ? req.query.data : hojeISO();
  const anterior = db()
    .prepare(`SELECT a.id, a.numero, a.data, a.status FROM atas a JOIN livros_atas l ON l.id = a.livro_id
              WHERE l.tipo = ? AND a.tipo != 'auto' AND a.status = 'lavrada' ORDER BY a.numero DESC LIMIT 1`)
    .get(tipoLivro);
  const comp = composicaoConselho(data);
  // Sem ata anterior no Rol (livros anteriores em papel), sugere só os últimos seis meses.
  const desde = anterior?.data ?? somarMeses(data, -6);
  res.json({
    proximoNumero: proximoNumeroAta(tipoLivro),
    conselho: comp,
    ataAnterior: anterior ?? null,
    desde,
    sugestoes: sugestoes(tipoLivro, desde, data),
  });
});

// ---------------------------------------------------------------- atas
function ata(id) {
  const a = db().prepare('SELECT * FROM atas WHERE id = ?').get(Number(id));
  if (!a) throw erro(404, 'Ata não encontrada.');
  return a;
}

function completa(a) {
  const l = livro(a.livro_id);
  const movs = db()
    .prepare(`SELECT m.id, m.tipo, m.data, p.nome FROM ata_movimentacoes am JOIN movimentacoes m ON m.id = am.movimentacao_id JOIN pessoas p ON p.id = m.pessoa_id WHERE am.ata_id = ? ORDER BY m.data`)
    .all(a.id)
    .map((m) => ({ ...m, rotulo: TIPOS[m.tipo]?.rotulo }));
  const ref = a.ata_ref_id ? db().prepare('SELECT id, numero, data FROM atas WHERE id = ?').get(a.ata_ref_id) : null;
  const autos = db().prepare("SELECT id, data, status, folha_inicial FROM atas WHERE ata_ref_id = ? ORDER BY id").all(a.id);
  return { ...a, formato: lerFormato(a.status === 'lavrada' ? a.formato : l.formato), dados: json(a.dados, {}), notas: json(a.notas, []), livro: resumoLivro(l), movimentacoes: movs, referencia: ref, autos };
}

atas.get('/', (req, res) => {
  const where = [];
  const p = {};
  if (req.query.livro) { where.push('a.livro_id = :livro'); p.livro = Number(req.query.livro); }
  const linhas = db()
    .prepare(`SELECT a.id, a.livro_id, a.tipo, a.numero, a.ata_ref_id, a.data, a.hora_inicio, a.status, a.folha_inicial, a.folhas, a.aprovada_em, a.lavrada_em, l.tipo AS livro_tipo, l.numero AS livro_numero,
                     r.numero AS ref_numero
              FROM atas a JOIN livros_atas l ON l.id = a.livro_id LEFT JOIN atas r ON r.id = a.ata_ref_id
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.data DESC, a.id DESC LIMIT 1000`)
    .all(p);
  res.json(linhas);
});

atas.get('/:id', (req, res) => res.json(completa(ata(req.params.id))));

function livroAberto(tipo) {
  const l = db().prepare('SELECT * FROM livros_atas WHERE tipo = ? AND encerramento IS NULL').get(tipo);
  if (!l) throw erro(409, `Abra um ${ROTULO_LIVRO[tipo].toLowerCase()} antes de registrar atas.`);
  return l;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
function validarCampos(b, parcial = false) {
  const r = {};
  if (!parcial || 'data' in b) {
    if (!ehDataValida(b.data)) throw erro(400, 'Informe a data da reunião.');
    if (b.data > hojeISO()) throw erro(400, 'A data da reunião não pode estar no futuro.');
    r.data = b.data;
  }
  for (const h of ['hora_inicio', 'hora_fim']) {
    if (h in b) {
      if (b[h] && !HORA.test(b[h])) throw erro(400, 'Hora inválida (use HH:MM).');
      r[h] = b[h] || null;
    }
  }
  if ('local' in b) r.local = String(b.local || '').trim() || null;
  if ('dados' in b) r.dados = JSON.stringify(b.dados ?? {});
  if ('texto' in b) r.texto = String(b.texto ?? '');
  if ('notas' in b) r.notas = JSON.stringify(Array.isArray(b.notas) ? b.notas.map(String) : []);
  return r;
}

atas.post('/', (req, res) => {
  const tipoLivro = req.body.livro === 'disciplinar' ? 'disciplinar' : 'conselho';
  const l = livroAberto(tipoLivro);
  const tipo = req.body.tipo === 'extraordinaria' ? 'extraordinaria' : 'ordinaria';
  const campos = validarCampos({ ...req.body, dados: req.body.dados ?? {} });
  const id = transacao((c) => {
    const numero = proximoNumeroAta(tipoLivro);
    if (c.prepare("SELECT 1 FROM atas a JOIN livros_atas l ON l.id = a.livro_id WHERE l.tipo = ? AND a.numero = ?").get(tipoLivro, numero)) throw erro(409, 'Número de ata já usado.');
    const novo = Number(
      c.prepare(`INSERT INTO atas (livro_id, tipo, numero, data, hora_inicio, hora_fim, local, dados) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(l.id, tipo, numero, campos.data, campos.hora_inicio ?? null, campos.hora_fim ?? null, campos.local ?? null, campos.dados).lastInsertRowid,
    );
    ligarMovimentacoes(c, novo, req.body.movimentacoes);
    return novo;
  });
  res.status(201).json({ id });
});

function ligarMovimentacoes(c, ataId, ids) {
  if (!Array.isArray(ids)) return;
  c.prepare('DELETE FROM ata_movimentacoes WHERE ata_id = ?').run(ataId);
  const ins = c.prepare('INSERT OR IGNORE INTO ata_movimentacoes (ata_id, movimentacao_id) VALUES (?, ?)');
  for (const m of ids) if (c.prepare('SELECT 1 FROM movimentacoes WHERE id = ?').get(Number(m))) ins.run(ataId, Number(m));
}

atas.put('/:id', (req, res) => {
  const a = ata(req.params.id);
  if (a.status === 'lavrada') throw erro(409, 'Ata lavrada não pode ser alterada: registre um auto de correção, emenda ou acréscimo (Regulamento de Atas, art. 15).');
  const campos = validarCampos(req.body, true);
  if ('tipo' in req.body && a.tipo !== 'auto') campos.tipo = req.body.tipo === 'extraordinaria' ? 'extraordinaria' : 'ordinaria';
  transacao((c) => {
    const cols = Object.keys(campos);
    if (cols.length) c.prepare(`UPDATE atas SET ${cols.map((k) => `${k} = :${k}`).join(', ')}, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`).run({ ...campos, id: a.id });
    ligarMovimentacoes(c, a.id, req.body.movimentacoes);
  });
  res.json({ ok: true });
});

atas.delete('/:id', (req, res) => {
  const a = ata(req.params.id);
  if (a.status === 'lavrada') throw erro(409, 'Ata lavrada não pode ser excluída.');
  if (a.numero != null) {
    const l = livro(a.livro_id);
    const maior = db().prepare('SELECT MAX(a.numero) n FROM atas a JOIN livros_atas l ON l.id = a.livro_id WHERE l.tipo = ?').get(l.tipo).n;
    if (a.numero !== maior) throw erro(409, 'Só a ata de número mais alto pode ser excluída (para não deixar lacunas na numeração).');
  }
  db().prepare('DELETE FROM atas WHERE id = ?').run(a.id);
  res.json({ ok: true });
});

// ---------------------------------------------------------------- texto
const ROTULO_ATA_ANTERIOR = {
  aprovada: (n) => `Foi lida e aprovada a ata número ${n}, da reunião anterior.`,
  aprovada_emendas: (n, t) => `Foi lida e aprovada, com emendas, a ata número ${n}, da reunião anterior${t ? `: ${t}` : ''}.`,
  adiada: (n, t) => `A leitura e aprovação da ata número ${n}, da reunião anterior, foi adiada${t ? `, ${t}` : ''}.`,
  primeira: () => 'Por ser a primeira reunião registrada neste livro, não houve ata anterior a ser lida.',
};

function nomesPresentes(d) {
  const pres = (d.presentes || []).filter((p) => p.presente !== false);
  const pastores = pres.filter((p) => p.funcao === 'pastor').map((p) => comTitulo('Rev.', p.nome));
  const presb = pres.filter((p) => p.funcao === 'presbitero').map((p) => p.nome);
  const outros = pres.filter((p) => !['pastor', 'presbitero'].includes(p.funcao)).map((p) => p.nome);
  const partes = [];
  if (pastores.length) partes.push(`${pastores.length > 1 ? 'os pastores' : 'o pastor'} ${lista(pastores)}`);
  if (presb.length) partes.push(`${presb.length > 1 ? 'os presbíteros' : 'o presbítero'} ${lista(presb)}`);
  if (outros.length) partes.push(lista(outros));
  return lista(partes) || '____';
}

/** “na sala do Conselho”, “no templo”… — respeita o que o secretário escreveu. */
function fraseLocal(local) {
  const t = String(local || '').trim();
  if (!t) return 'no templo da igreja';
  if (/^(n[oa]s?|em|à|ao|aos|às|na\s|no\s)\b/i.test(t)) return t;
  const fem = /^(sala|igreja|casa|capela|congrega[çc][ãa]o|resid[êe]ncia|sede|secretaria|chácara|escola)\b/i.test(t);
  return `${fem ? 'na' : 'no'} ${t}`;
}

/** Várias linhas na caixa de resoluções viram uma enumeração: "a) …; b) …; e c) …". */
function enumerar(texto, marca = (k) => `${String.fromCharCode(97 + k)})`) {
  const linhas = separarResolucoes(texto);
  if (linhas.length < 2 || linhas.length > 26) return linhas.join(' ');
  return linhas.map((l, k) => `${k === linhas.length - 1 ? 'e ' : ''}${marca(k)} ${l}`).join('; ');
}

const MASC = /^(rev|presb|pb|pr|diác|diac|sr|irmão|presbitério|conselho|sínodo|supremo|departamento|ministério|tesoureiro|secretário)(?![\p{L}])/iu;
const FEM = /^(irmã|sra|srta|profa|sociedade|junta|igreja|congregação|comissão|secretaria|tesouraria|união|escola|diretoria|mesa|saf|ump|upa|ucp|uph|ip)(?![\p{L}])/iu;
/** "pelo Rev. …", "pela irmã …", "por Fulano". */
const porQuem = (n) => (!n ? 'por ____' : `${MASC.test(n) ? 'pelo' : FEM.test(n) ? 'pela' : 'por'} ${n}`);
/** "oriundo da Junta Diaconal", "do Presbitério", "de Fulano" — respeita a preposição digitada. */
const deQuem = (n) => (/^d[aeo]s?\s/i.test(n) ? n : `${MASC.test(n) ? 'do' : FEM.test(n) ? 'da' : 'de'} ${n}`);

/** "por unanimidade", "por maioria", "por 4 votos a favor, 1 contra e 1 abstenção". */
function fraseVotacao(v) {
  if (v?.modo === 'unanime') return 'por unanimidade';
  if (v?.modo === 'maioria') return 'por maioria';
  if (v?.modo !== 'votos') return '';
  const [f, c, a] = [v.favor, v.contra, v.abstencao].map((n) => Math.max(0, Number(n) || 0));
  return `por ${lista([`${f} ${f === 1 ? 'voto' : 'votos'} a favor`, c && `${c} contra`, a && `${a} ${a === 1 ? 'abstenção' : 'abstenções'}`])}`;
}

/** Presenças em itens, para a redação com seções. */
function presencasSecoes(d) {
  const pres = (d.presentes || []).filter((p) => p.presente !== false);
  const de = (f) => pres.filter((p) => p.funcao === f);
  const grupo = (l, um, varios, nome) => l.length && `_${l.length > 1 ? varios : um}_: ${l.map(nome).join('; ')}`;
  const ausentes = (d.ausentes || []).filter((x) => x.nome);
  const tituloDe = (nome) => ((d.presentes || []).some((p) => p.funcao === 'presbitero' && p.nome === nome) ? comTitulo('Presb.', nome) : nome);
  return (
    [
      grupo(de('pastor'), 'Pastor presente', 'Pastores presentes', (p) => comTitulo('Rev.', p.nome)),
      grupo(de('presbitero'), 'Presbítero presente', 'Presbíteros presentes', (p) => comTitulo('Presb.', p.nome)),
      grupo(pres.filter((p) => !['pastor', 'presbitero'].includes(p.funcao)), 'Presente', 'Presentes', (p) => p.nome),
      grupo(ausentes, 'Ausente', 'Ausentes', (x) => `${tituloDe(x.nome)}${x.justificativa ? ` (${x.justificativa})` : ''}`),
    ]
      .filter(Boolean)
      .join('. ') || '____'
  ) + '.';
}

/** Gera o texto da ata a partir dos dados estruturados e do modelo. */
export function gerarTexto(a, dados, modeloId = null) {
  const d = dados ?? json(a.dados, {});
  const ig = db().prepare('SELECT nome, cidade FROM igreja WHERE id = 1').get();
  const f = lerFormato(livro(a.livro_id).formato);
  const acabar = (x) => (f.destaques ? x : { ...x, texto: semDestaques(x.texto) });
  if (a.tipo === 'auto') {
    const ref = a.ata_ref_id ? db().prepare('SELECT numero, data FROM atas WHERE id = ?').get(a.ata_ref_id) : null;
    const corpo = modeloPara('ata', 'auto_correcao', modeloId).corpo;
    const notasMap = { inicio: `Auto de ${String(d.tipo_auto || 'correção').toLowerCase()} da ata nº ${ref?.numero ?? '__'} – ${dataBR(a.data)}` };
    const comNota = corpo.includes('{{^inicio}}') ? corpo : corpo.replace(/^([^.]*)\./, '$1{{^inicio}}.');
    return acabar(renderizar(comNota.includes('{{^inicio}}') ? comNota : `{{^inicio}}${comNota}`, {
      tipo_auto: String(d.tipo_auto || 'CORREÇÃO').toUpperCase(),
      numero_ref: String(ref?.numero ?? '____'),
      data_ref: ref ? dataLonga(ref.data) : '____',
      correcao: d.correcao || '____',
      secretario: d.secretario?.nome || '____',
      secretario_funcao: funcaoSecretario(d),
      igreja: ig.nome,
    }, notasMap));
  }
  const numero = a.numero;
  const ausentes = (d.ausentes || []).filter((x) => x.nome);
  const ausentesFrase = ausentes.length
    ? `; ${ausentes.length > 1 ? 'ausentes' : 'ausente'} ${lista(ausentes.map((x) => `${x.nome}${x.justificativa ? ` (${x.justificativa})` : ''}`))}`
    : '';
  const anteriorSit = d.ata_anterior?.situacao || 'aprovada';
  const anteriorNum = d.ata_anterior?.numero ?? (numero ? numero - 1 : '__');
  const ataAnteriorFrase = (ROTULO_ATA_ANTERIOR[anteriorSit] || ROTULO_ATA_ANTERIOR.aprovada)(anteriorNum, d.ata_anterior?.observacao);

  // Itens: ASSUNTOS INTERNOS / EXTERNOS (art. 18), cada um com sua nota de rodapé.
  const notasMap = {
    inicio: `Ata nº ${numero} – ${dataBR(a.data)} – início às ${horaExtenso(a.hora_inicio)}`,
    presencas: 'Membros presentes e ausentes',
    ata_anterior: 'Leitura e aprovação da ata anterior',
    local: d.plataforma?.trim() ? 'Reunião por videoconferência' : `Local: ${String(a.local || 'templo da igreja').trim().replace(/^(n[oa]s?|em)\s+/i, '')}`,
    encerramento: `Ata nº ${numero} – ${dataBR(a.data)} – término às ${horaExtenso(a.hora_fim)}`,
  };
  const itens = (d.itens || []).filter((i) => (i.titulo || '').trim() || (i.texto || '').trim() || (i.resolucao || '').trim());
  // Cada assunto: o que foi tratado e, em seguida, o que o Conselho resolveu (Regulamento de Atas, art. 10, VIII).
  const secoes = f.redacao === 'secoes';
  const aoFinal = f.resolucoes === 'final';
  const forte = (t) => `**${t}**`;
  const frase = (t) => String(t || '').trim().replace(/\s*\n+\s*/g, ' ').replace(/[.;:,]?$/, '.');
  const corpoItem = (i) => {
    const tratado = (i.texto || '').trim();
    const resolucao = enumerar(i.resolucao);
    const voto = fraseVotacao(i.votacao);
    // "O Conselho resolve:" só combina com verbo no infinitivo (Aprovar…, Nomear…).
    const infinitivo = /^(?:a\) )?\p{L}+[aeiô]r(?:-\p{L}+)?(?!\p{L})/iu.test(resolucao);
    const rotulo = secoes && infinitivo ? `O Conselho resolve${voto ? `, ${voto}` : ''}:` : `Resolução${voto ? ` (${voto})` : ''}:`;
    return [tratado && frase(tratado), !aoFinal && resolucao && `${rotulo} ${frase(resolucao)}`].filter(Boolean).join(' ') || (aoFinal && resolucao ? 'Assunto apresentado e discutido.' : '____.');
  };
  let k = 0;
  let nDoc = 0;
  const secao = (s, titulo) => {
    const lst = itens.filter((i) => (i.secao || 'internos') === s);
    if (!lst.length) return '';
    const cabeca = titulo ? `${forte(`${titulo}:`)} ` : '';
    return cabeca + lst
      .map((i) => {
        k++;
        const nome = (i.titulo || 'Assunto').trim();
        if (s === 'expediente') {
          nDoc++;
          notasMap[`item${k}`] = `Doc. nº ${nDoc} – ${nome}`;
          const origem = (i.origem || '').trim();
          return `${forte(`Doc. nº ${nDoc} – ${nome}`)}${origem ? `, oriundo ${deQuem(origem)}` : ''}:{{^item${k}}} ${corpoItem(i)}`;
        }
        notasMap[`item${k}`] = nome;
        return `${k - nDoc}) ${forte((i.titulo || '').trim().toUpperCase())}{{^item${k}}}: ${corpoItem(i)}`;
      })
      .join(' ');
  };
  // Resoluções reunidas ao final: cada uma diz a que assunto se refere.
  const resolvidos = aoFinal ? itens.filter((i) => (i.resolucao || '').trim()) : [];
  if (resolvidos.length) notasMap.resolucoes = 'Resoluções';
  const semPonto = (t) => t.replace(/[.;:,]+$/, '');
  const resolucoes = resolvidos.length
    ? `${forte('RESOLUÇÕES:')}{{^resolucoes}} O Conselho resolve: ${resolvidos
        .map((i, n) => `${n === resolvidos.length - 1 && n ? 'e ' : ''}${n + 1}) quanto a “${(i.titulo || 'assunto').trim()}”${fraseVotacao(i.votacao) ? `, ${fraseVotacao(i.votacao)}` : ''}: ${semPonto(enumerar(i.resolucao))}`)
        .join('; ')}.`
    : '';
  const itensTexto = [secao('expediente', 'EXPEDIENTE'), secao('internos', 'ASSUNTOS INTERNOS'), secao('externos', 'ASSUNTOS EXTERNOS'), resolucoes].filter(Boolean).join(' ');
  // Função no replace: o texto digitado pode conter "$&" e semelhantes.
  const corpo = modeloPara('ata', secoes ? 'ata_conselho_secoes' : 'ata_conselho', modeloId).corpo.replace('{{itens}}', () => itensTexto || 'Não houve outros assuntos.');

  const presentes = (d.presentes || []).filter((p) => p.presente !== false);
  const nPastores = presentes.filter((p) => p.funcao === 'pastor').length;
  const nPresb = presentes.filter((p) => p.funcao === 'presbitero').length;
  const vars = {
    numero: String(numero),
    tipo_reuniao: a.tipo === 'extraordinaria' ? 'extraordinária' : 'ordinária',
    tipo_reuniao_adv: a.tipo === 'extraordinaria' ? 'extraordinariamente' : 'ordinariamente',
    igreja: ig.nome,
    cidade: ig.cidade || '____',
    data: dataBR(a.data),
    data_extenso: dataExtenso(a.data),
    hora_inicio: horaExtenso(a.hora_inicio),
    hora_fim: horaExtenso(a.hora_fim),
    local_frase: d.plataforma?.trim() ? `por videoconferência, na plataforma ${d.plataforma.trim()}` : fraseLocal(a.local),
    presidente: d.presidente?.nome || '____',
    presentes: nomesPresentes(d),
    ausentes_frase: ausentesFrase + (d.visitantes?.trim() ? `. Registra-se também a presença de ${semPonto(d.visitantes.trim())}` : ''),
    igreja_maiusculas: ig.nome.toUpperCase(),
    tipo_reuniao_maiusculas: a.tipo === 'extraordinaria' ? 'EXTRAORDINÁRIA' : 'ORDINÁRIA',
    as_hora_inicio: a.hora_inicio ? `${Number(a.hora_inicio.slice(0, 2)) < 2 ? 'À' : 'Às'} ${horaPorExtenso(a.hora_inicio)} (${horaExtenso(a.hora_inicio)})` : 'Às ____',
    hora_fim_extenso: a.hora_fim ? `${horaPorExtenso(a.hora_fim)} (${horaExtenso(a.hora_fim)})` : '____',
    dia_extenso: diaPorExtenso(a.data),
    secretario_cargo: { presidente_secretario: 'Presidente-Secretário', ad_hoc: 'Secretário *ad hoc*' }[d.secretario?.modo] ?? 'Secretário',
    presencas_secoes: presencasSecoes(d) + (d.visitantes?.trim() ? ` Registra-se a presença de ${semPonto(d.visitantes.trim())}.` : ''),
    quorum_secoes: d.quorum === false ? 'O presidente declara aberta a reunião.' : `Havendo quórum, com ${nPastores + nPresb} ${nPastores + nPresb === 1 ? 'membro' : 'membros'} do Conselho (EST art. 32), o presidente declara aberta a reunião.`,
    devocional_secoes: `${d.devocional?.trim() ? `Procede-se ao exercício devocional, ${semPonto(d.devocional.trim())}, e à oração inicial` : 'Procede-se à oração inicial'}, feita ${porQuem(d.oracao_inicial)}.`,
    oracao_final_por: porQuem(d.oracao_final),
    quorum_frase: d.quorum === false ? '' : `Verificada a existência de quórum, com ${nPastores + nPresb} ${nPastores + nPresb === 1 ? 'membro' : 'membros'} do Conselho presentes (EST art. 32),`,
    oracao_inicial: d.oracao_inicial || '____',
    devocional_frase: d.devocional ? `, ${d.devocional.trim().replace(/\.$/, '')}` : '',
    ata_anterior_frase: ataAnteriorFrase,
    oracao_final: d.oracao_final || '____',
    secretario: d.secretario?.nome || '____',
    secretario_funcao: funcaoSecretario(d),
  };
  // "Verificada a existência de quórum, …, o presidente abriu" — ajusta a frase seguinte.
  const r = renderizar(corpo.replace('{{quorum_frase}} O presidente abriu', '{{quorum_frase}} o presidente abriu'), vars, notasMap);
  if (d.quorum === false) r.texto = r.texto.replace(/\s+o presidente abriu/, ' O presidente abriu');
  return acabar(r);
}

function funcaoSecretario(d) {
  return { presidente_secretario: 'Presidente-Secretário', ad_hoc: 'secretário ad hoc' }[d.secretario?.modo] ?? 'secretário';
}

atas.post('/:id/gerar', (req, res) => {
  const a = ata(req.params.id);
  if (a.status === 'lavrada') throw erro(409, 'Ata lavrada não pode ser alterada.');
  const base = { ...a, ...validarCampos({ ...a, ...req.body, dados: req.body.dados ?? json(a.dados, {}) }, true) };
  res.json(gerarTexto(base, req.body.dados ?? json(a.dados, {}), req.body.modelo_id));
});

/** Conferência antes de lavrar (extenso × algarismos, notas, presenças, votos). Só avisa. */
atas.post('/:id/conferir', (req, res) => {
  const a = ata(req.params.id);
  const b = req.body ?? {};
  res.json({
    avisos: conferirAta({
      tipo: a.tipo,
      texto: b.texto ?? a.texto,
      notas: Array.isArray(b.notas) ? b.notas.map(String) : json(a.notas, []),
      dados: b.dados ?? json(a.dados, {}),
      data: b.data ?? a.data,
      hora_inicio: b.hora_inicio ?? a.hora_inicio,
      hora_fim: b.hora_fim ?? a.hora_fim,
    }),
  });
});

/**
 * Lavra a ata: fixa o texto, ocupa folhas no livro e a torna imutável.
 * corpo: { folhas } — quantas páginas a ata ocupa (medido pela impressão).
 */
atas.post('/:id/lavrar', (req, res) => {
  const a = ata(req.params.id);
  if (a.status === 'lavrada') throw erro(409, 'Ata já lavrada.');
  if ((a.texto || '').trim().length < 40) throw erro(400, 'Gere ou escreva o texto da ata antes de lavrá-la.');
  if (a.texto.includes('____')) throw erro(400, 'Há campos em branco (____) no texto. Complete-os antes de lavrar.');
  if (a.tipo !== 'auto' && !a.hora_fim) throw erro(400, 'Informe a hora de encerramento.');
  const l = livro(a.livro_id);
  if (l.encerramento) throw erro(409, 'O livro desta ata está encerrado.');
  const folhas = Math.max(1, Math.min(20, Number(req.body.folhas) || 1));
  const usadas = folhasUsadas(l.id);
  if (usadas + folhas > l.folhas) throw erro(409, `O livro tem ${l.folhas - usadas} folha(s) livre(s) e esta ata ocupa ${folhas}. Encerre o livro e abra outro (art. 8º §2º: a última ata deve caber inteira no livro).`);
  transacao((c) => {
    c.prepare(`UPDATE atas SET status = 'lavrada', lavrada_em = strftime('%Y-%m-%dT%H:%M:%SZ','now'), folha_inicial = ?, folhas = ?, formato = ? WHERE id = ?`)
      .run(l.folha_inicial + usadas, folhas, JSON.stringify(lerFormato(l.formato)), a.id);
    const d = json(a.dados, {});
    // Documentos recebidos levados a esta ata: dá-se baixa neles, com o vínculo.
    for (const i of a.tipo === 'auto' ? [] : d.itens ?? []) {
      if (i.documento_id) c.prepare("UPDATE correspondencias SET ata_id = ?, status = 'resolvido' WHERE id = ? AND sentido = 'recebido' AND ata_id IS NULL").run(a.id, Number(i.documento_id));
    }
    // A ata anterior foi lida e aprovada nesta reunião.
    if (a.tipo !== 'auto' && ['aprovada', 'aprovada_emendas'].includes(d.ata_anterior?.situacao)) {
      c.prepare(`UPDATE atas SET aprovada_em = ? WHERE id = (
                   SELECT a2.id FROM atas a2 JOIN livros_atas l2 ON l2.id = a2.livro_id
                   WHERE l2.tipo = ? AND a2.tipo != 'auto' AND a2.status = 'lavrada' AND a2.numero < ? ORDER BY a2.numero DESC LIMIT 1)`)
        .run(a.data, l.tipo, a.numero);
    }
  });
  res.json(completa(ata(a.id)));
});

/** Auto de correção, emenda ou acréscimo (art. 15), lavrado em seguida no livro aberto. */
atas.post('/:id/auto', (req, res) => {
  const ref = ata(req.params.id);
  if (ref.status !== 'lavrada') throw erro(409, 'Rascunho pode ser corrigido diretamente; o auto é para ata lavrada.');
  if (ref.tipo === 'auto') throw erro(400, 'Escolha a ata (não o auto) a ser corrigida.');
  const l = livroAberto(livro(ref.livro_id).tipo);
  const tipoAuto = ['CORREÇÃO', 'EMENDA', 'ACRÉSCIMO'].includes(String(req.body.tipo_auto).toUpperCase()) ? String(req.body.tipo_auto).toUpperCase() : 'CORREÇÃO';
  const correcao = String(req.body.correcao || '').trim();
  if (correcao.length < 10) throw erro(400, 'Descreva a correção, emenda ou acréscimo.');
  const data = req.body.data && ehDataValida(req.body.data) ? req.body.data : hojeISO();
  const sec = req.body.secretario ?? json(ref.dados, {}).secretario ?? {};
  const dados = { tipo_auto: tipoAuto, correcao, secretario: sec };
  const id = Number(
    db().prepare(`INSERT INTO atas (livro_id, tipo, ata_ref_id, data, dados) VALUES (?, 'auto', ?, ?, ?)`).run(l.id, ref.id, data, JSON.stringify(dados)).lastInsertRowid,
  );
  const a = ata(id);
  const { texto, notas } = gerarTexto(a, dados);
  db().prepare('UPDATE atas SET texto = ?, notas = ? WHERE id = ?').run(texto, JSON.stringify(notas), id);
  res.status(201).json({ id });
});

/** Livro inteiro para impressão: termo de abertura, atas e autos lavrados (e encerramento). */
atas.get('/livros/:id/impressao', (req, res) => {
  const l = livro(req.params.id);
  const lavradas = db().prepare("SELECT * FROM atas WHERE livro_id = ? AND status = 'lavrada' ORDER BY folha_inicial, id").all(l.id).map(completa);
  const ig = db().prepare('SELECT nome, cidade FROM igreja WHERE id = 1').get();
  res.json({ livro: resumoLivro(l), atas: lavradas, igreja: ig });
});

export { nomeComTitulo };
