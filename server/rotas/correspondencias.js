// Ofícios e documentos do Conselho e do pastor: expedidos (rascunho → expedido, com numeração anual)
// e recebidos (com o arquivo guardado no banco cifrado). Liga-se às atas nos dois sentidos.

import { Router, raw } from 'express';
import fs from 'node:fs';
import { db, transacao, erro, perfil, arquivoProtegido } from '../db.js';
import { composicaoConselho } from '../servicos.js';
import { hojeISO, ehDataValida } from '../regras/datas.js';
import { dataBR, dataLonga } from '../modelos.js';
import { separarResolucoes } from '../regras/formato-ata.js';
import { MODELOS_OFICIO } from '../oficios/modelos.js';
import { nuvem } from '../nuvem/instancia.js';

export const correspondencias = Router();

const TEXTOS = ['emissor', 'tratamento', 'ac', 'complemento', 'versiculo', 'vocativo', 'titulo', 'introducao', 'frase_considerandos', 'frase_resolucoes', 'final', 'fecho', 'cidade', 'numero_origem', 'data_documento', 'prazo', 'observacoes', 'especie_livre'];
const LISTAS = ['fatos', 'considerandos', 'resolucoes'];
const LIMITE_ARQUIVO = 3_000_000;
const LIMITE_TOTAL = 30_000_000;
const LIMITE_NUVEM = 6_000_000; // a sincronização aceita ~6,7 MB por igreja

const json = (t) => {
  try {
    return JSON.parse(t || '{}');
  } catch {
    return {};
  }
};
const igreja = () => db().prepare('SELECT * FROM igreja WHERE id = 1').get();
const txt = (v, max = 8000) => String(v ?? '').trim().slice(0, max);

function limparDados(d = {}) {
  const r = {};
  for (const k of TEXTOS) if (txt(d[k])) r[k] = txt(d[k]);
  for (const k of LISTAS) {
    const l = (Array.isArray(d[k]) ? d[k] : []).map((x) => txt(x, 3000)).filter(Boolean).slice(0, 60);
    if (l.length) r[k] = l;
  }
  const ass = (Array.isArray(d.assinantes) ? d.assinantes : []).map((a) => ({ nome: txt(a?.nome, 160), cargo: txt(a?.cargo, 160) })).filter((a) => a.nome || a.cargo).slice(0, 12);
  if (ass.length) r.assinantes = ass;
  if (d.mostrar_numero === false) r.mostrar_numero = false;
  for (const k of ['secoes', 'considerando_extenso', 'data_final']) if (d[k] === true) r[k] = true;
  return r;
}

const COLUNAS = `c.id, c.sentido, c.especie, c.numero, c.ano, c.data, c.assunto, c.correspondente, c.status, c.dados, c.ata_id, c.resposta_a, c.expedido_em, c.motivo_cancelamento, c.criado_em`;
const anexosDe = (id) => db().prepare('SELECT id, nome, tipo, tamanho, criado_em FROM anexos WHERE correspondencia_id = ? ORDER BY id').all(id);

function obter(id) {
  const c = db().prepare(`SELECT ${COLUNAS} FROM correspondencias c WHERE c.id = ?`).get(Number(id));
  if (!c) throw erro(404, 'Documento não encontrado.');
  return c;
}

function completa(c) {
  const ligado = (id) => (id ? db().prepare('SELECT id, sentido, especie, numero, ano, assunto, correspondente FROM correspondencias WHERE id = ?').get(id) ?? null : null);
  const ig = igreja();
  return {
    ...c,
    dados: json(c.dados),
    anexos: anexosDe(c.id),
    ata: c.ata_id ? db().prepare('SELECT id, numero, data, status FROM atas WHERE id = ?').get(c.ata_id) ?? null : null,
    referencia: ligado(c.resposta_a),
    respostas: db().prepare('SELECT id, sentido, especie, numero, ano, assunto, status FROM correspondencias WHERE resposta_a = ? ORDER BY id').all(c.id),
    igreja: ig,
    timbre: json(ig.timbre),
    numeroPrevisto: c.status === 'rascunho' ? proximoNumero(c.especie, Number(c.data.slice(0, 4))) : null,
  };
}

const proximoNumero = (especie, ano) => (db().prepare("SELECT MAX(numero) n FROM correspondencias WHERE sentido = 'expedido' AND especie = ? AND ano = ?").get(especie, ano).n ?? 0) + 1;

function assinante(papel, comp, nomeIgreja) {
  if (papel === 'presidente') return { nome: comp.presidente?.nome ?? '', cargo: 'Presidente do Conselho' };
  if (papel === 'pastor') return { nome: comp.pastores[0] ? `Rev. ${comp.pastores[0].nome}` : (comp.presidente?.nome ?? ''), cargo: `Pastor da ${nomeIgreja}` };
  return { nome: comp.secretario?.nome ?? '', cargo: 'Secretário do Conselho' };
}

const romano = (n) => {
  let r = '';
  for (const [v, s] of [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { r += s; n -= v; }
  return r;
};

/** "realizada em 09/12/2026, lavrada na Ata nº 22, folha 56 do Livro nº V de Atas do Conselho" */
function fraseAta(a) {
  const f = a.folha_inicial ? (a.folhas > 1 ? `, folhas ${a.folha_inicial} a ${a.folha_inicial + a.folhas - 1}` : `, folha ${a.folha_inicial}`) : '';
  return `realizada em ${dataBR(a.data)}, lavrada na Ata nº ${a.numero}${f} do Livro nº ${romano(a.livro)} de Atas do Conselho`;
}

// ---------------------------------------------------------------- apoio à criação
correspondencias.get('/modelos', (_req, res) => {
  const comp = composicaoConselho();
  const ig = igreja();
  res.json({
    modelos: Object.entries(MODELOS_OFICIO).map(([id, m]) => ({ id, rotulo: m.rotulo, descricao: m.descricao, especie: m.especie, pedeAta: !!m.pedeAta })),
    assinantes: ['secretario', 'presidente', 'pastor'].map((p) => assinante(p, comp, ig.nome)),
  });
});

/** Atas lavradas do Conselho e o que nelas foi resolvido. As disciplinares ficam de fora, pelo sigilo. */
correspondencias.get('/atas', (_req, res) => {
  const linhas = db()
    .prepare(`SELECT a.id, a.numero, a.data, a.folha_inicial, a.folhas, a.dados, l.numero AS livro FROM atas a JOIN livros_atas l ON l.id = a.livro_id
              WHERE l.tipo = 'conselho' AND a.tipo != 'auto' AND a.status = 'lavrada' ORDER BY a.numero DESC LIMIT 60`)
    .all();
  res.json(
    linhas.map((a) => ({
      id: a.id,
      numero: a.numero,
      data: a.data,
      frase: fraseAta(a),
      itens: (json(a.dados).itens ?? []).map((i) => ({ titulo: i.titulo || 'Assunto', resolucoes: separarResolucoes(i.resolucao) })).filter((i) => i.resolucoes.length),
    })),
  );
});

/** Documentos recebidos que ainda não foram levados a uma ata lavrada. */
correspondencias.get('/para-ata', (_req, res) => {
  res.json(
    db()
      .prepare("SELECT id, data, assunto, correspondente FROM correspondencias WHERE sentido = 'recebido' AND status = 'pendente' AND ata_id IS NULL ORDER BY data, id")
      .all(),
  );
});

// ---------------------------------------------------------------- lista
correspondencias.get('/', (req, res) => {
  const where = ['c.sentido = :sentido'];
  const p = { sentido: req.query.sentido === 'recebido' ? 'recebido' : 'expedido' };
  if (/^\d{4}$/.test(req.query.ano || '')) {
    where.push("substr(c.data, 1, 4) = :ano");
    p.ano = req.query.ano;
  }
  if (['rascunho', 'expedido', 'cancelado', 'pendente', 'resolvido'].includes(req.query.status)) {
    where.push('c.status = :status');
    p.status = req.query.status;
  }
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const busca = norm(req.query.busca).trim();
  const linhas = db()
    .prepare(`SELECT ${COLUNAS}, a.numero AS ata_numero, a.status AS ata_status, (SELECT COUNT(*) FROM anexos x WHERE x.correspondencia_id = c.id) AS anexos
              FROM correspondencias c LEFT JOIN atas a ON a.id = c.ata_id WHERE ${where.join(' AND ')} ORDER BY c.data DESC, c.id DESC LIMIT 1000`)
    .all(p)
    .map(({ dados, ...c }) => ({ ...c, prazo: json(dados).prazo ?? null }));
  res.json({
    itens: busca ? linhas.filter((c) => norm(`${c.assunto} ${c.correspondente} ${c.numero ?? ''}`).includes(busca)) : linhas,
    pendentes: db().prepare("SELECT COUNT(*) n FROM correspondencias WHERE sentido = 'recebido' AND status = 'pendente'").get().n,
    rascunhos: db().prepare("SELECT COUNT(*) n FROM correspondencias WHERE status = 'rascunho'").get().n,
  });
});

// ---------------------------------------------------------------- papel timbrado
correspondencias.get('/timbre', (_req, res) => {
  const ig = igreja();
  res.json({ igreja: ig, timbre: json(ig.timbre) });
});
correspondencias.put('/timbre', (req, res) => {
  const b = req.body ?? {};
  const logo = b.logo ? String(b.logo) : null;
  if (logo && (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(logo) || logo.length > 400_000)) throw erro(400, 'Imagem do logotipo inválida ou grande demais.');
  const t = {
    logo,
    modelo: b.modelo === 'simples' ? 'simples' : 'completo',
    fonte: b.fonte === 'times' ? 'times' : 'arial',
    linha: txt(b.linha, 160),
    organizada: b.organizada !== false,
  };
  db().prepare('UPDATE igreja SET timbre = ? WHERE id = 1').run(JSON.stringify(t));
  res.json(t);
});

// ---------------------------------------------------------------- expedidos
correspondencias.post('/', (req, res) => {
  const b = req.body ?? {};
  if (b.sentido === 'recebido') return res.status(201).json(criarRecebido(b));
  const ig = igreja();
  const comp = composicaoConselho();
  const data = hojeISO();
  let especie;
  let dados;
  let assunto;
  let correspondente = '';
  let resposta = null;
  let ataId = null;

  if (b.copiar) {
    const o = obter(b.copiar);
    if (o.sentido !== 'expedido') throw erro(400, 'Só documentos expedidos podem ser copiados.');
    ({ especie, assunto, correspondente } = o);
    ataId = o.ata_id;
    resposta = o.resposta_a;
    dados = json(o.dados);
  } else {
    const m = MODELOS_OFICIO[b.modelo] ?? MODELOS_OFICIO.branco;
    const ata = b.ata_id
      ? db().prepare(`SELECT a.*, l.numero AS livro FROM atas a JOIN livros_atas l ON l.id = a.livro_id WHERE a.id = ? AND a.status = 'lavrada' AND a.tipo != 'auto' AND l.tipo = 'conselho'`).get(Number(b.ata_id))
      : null;
    if (b.ata_id && !ata) throw erro(404, 'Ata lavrada não encontrada.');
    const vars = { igreja: ig.nome, igreja_maiusculas: ig.nome.toUpperCase(), ata: ata ? fraseAta(ata) : 'realizada em ____, lavrada na Ata nº ____', ano_seguinte: String(Number(data.slice(0, 4)) + 1) };
    const preencher = (t) => (typeof t === 'string' ? t.replace(/\{\{(\w+)\}\}/g, (_x, k) => vars[k] ?? '____') : t);
    const { assunto: assuntoModelo = '', ...resto } = m.dados;
    dados = Object.fromEntries(Object.entries(resto).map(([k, v]) => [k, Array.isArray(v) ? v.map(preencher) : preencher(v)]));
    especie = m.especie;
    assunto = assuntoModelo;
    dados.assinantes = m.assinantes.map((p) => assinante(p, comp, ig.nome));
    if (m.destino === 'presbiterio') {
      dados.tratamento = 'Ao';
      correspondente = ig.presbiterio ? `Presbitério ${ig.presbiterio.replace(/^Presbitério\s+/i, '')}` : '';
      dados.ac = 'Secretaria Executiva';
    }
    if (ata) {
      ataId = ata.id;
      if (Array.isArray(b.resolucoes) && b.resolucoes.length) dados.resolucoes = b.resolucoes;
    }
    if (b.resposta_a) {
      const r = obter(b.resposta_a);
      if (r.sentido !== 'recebido') throw erro(400, 'Responda a um documento recebido.');
      const rd = json(r.dados);
      resposta = r.id;
      correspondente = r.correspondente;
      dados.tratamento = /^(igreja|junta|sociedade|secretaria|comissão|congregação)/i.test(r.correspondente) ? 'À' : 'Ao';
      delete dados.ac;
      assunto = `Resposta: ${r.assunto}`;
      dados.introducao = `Em resposta ao documento${rd.numero_origem ? ` nº ${rd.numero_origem}` : ''}${rd.data_documento ? `, de ${dataLonga(rd.data_documento)}` : ''}, sobre “${r.assunto}”, ____.`;
    }
  }
  dados.cidade ??= ig.cidade ?? '';
  const id = Number(
    db()
      .prepare(`INSERT INTO correspondencias (sentido, especie, data, assunto, correspondente, status, dados, ata_id, resposta_a) VALUES ('expedido', ?, ?, ?, ?, 'rascunho', ?, ?, ?)`)
      .run(especie, data, assunto, correspondente, JSON.stringify(limparDados(dados)), ataId, resposta).lastInsertRowid,
  );
  res.status(201).json({ id });
});

function camposRecebido(b) {
  const data = ehDataValida(b.data) ? b.data : hojeISO();
  const assunto = txt(b.assunto, 600);
  const origem = txt(b.correspondente, 300);
  if (assunto.length < 3) throw erro(400, 'Informe o assunto do documento.');
  if (origem.length < 3) throw erro(400, 'Informe de quem veio o documento.');
  const dados = limparDados(b.dados);
  for (const k of ['prazo', 'data_documento']) if (dados[k] && !ehDataValida(dados[k])) throw erro(400, 'Data inválida.');
  return { data, assunto, origem, dados: JSON.stringify(dados) };
}
function criarRecebido(b) {
  const r = camposRecebido(b);
  const id = db().prepare(`INSERT INTO correspondencias (sentido, especie, data, assunto, correspondente, status, dados) VALUES ('recebido', 'outro', ?, ?, ?, 'pendente', ?)`).run(r.data, r.assunto, r.origem, r.dados).lastInsertRowid;
  return { id: Number(id) };
}

correspondencias.put('/:id', (req, res) => {
  const c = obter(req.params.id);
  const b = req.body ?? {};
  if (c.sentido === 'recebido') {
    const r = camposRecebido(b);
    db().prepare(`UPDATE correspondencias SET data = ?, assunto = ?, correspondente = ?, dados = ?, status = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`)
      .run(r.data, r.assunto, r.origem, r.dados, b.status === 'resolvido' ? 'resolvido' : 'pendente', c.id);
  } else {
    if (c.status !== 'rascunho') throw erro(409, 'Documento expedido não pode ser alterado: cancele-o ou faça uma cópia.');
    if (!ehDataValida(b.data)) throw erro(400, 'Data inválida.');
    db().prepare(`UPDATE correspondencias SET data = ?, assunto = ?, correspondente = ?, dados = ?, especie = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`)
      .run(b.data, txt(b.assunto, 600), txt(b.correspondente, 300), JSON.stringify(limparDados(b.dados)), b.especie === 'comunicado' ? 'comunicado' : 'oficio', c.id);
  }
  res.json(completa(obter(c.id)));
});

/** Expede: confere o que falta, dá o número e torna o documento definitivo. */
correspondencias.post('/:id/expedir', (req, res) => {
  const c = obter(req.params.id);
  if (c.sentido !== 'expedido' || c.status !== 'rascunho') throw erro(409, 'Este documento já foi expedido.');
  const d = json(c.dados);
  const conteudo = [c.assunto, c.correspondente, ...Object.values(d).flat().map((x) => (typeof x === 'string' ? x : `${x?.nome ?? ''} ${x?.cargo ?? ''}`))].join('\n');
  if (conteudo.includes('____')) throw erro(400, 'Há campos em branco (____). Complete-os antes de expedir.');
  if (!c.assunto) throw erro(400, 'Informe o assunto.');
  if (c.especie !== 'comunicado' && !c.correspondente) throw erro(400, 'Informe o destinatário.');
  if (![d.introducao, d.final, ...(d.fatos ?? []), ...(d.considerandos ?? []), ...(d.resolucoes ?? [])].some(Boolean)) throw erro(400, 'O documento está sem texto.');
  if (!d.assinantes?.some((a) => a.nome)) throw erro(400, 'Informe quem assina.');
  const ano = Number(c.data.slice(0, 4));
  const numero = req.body?.numero ? Number(req.body.numero) : proximoNumero(c.especie, ano);
  if (!Number.isInteger(numero) || numero < 1 || numero > 9999) throw erro(400, 'Número inválido.');
  if (db().prepare("SELECT 1 FROM correspondencias WHERE sentido = 'expedido' AND especie = ? AND ano = ? AND numero = ?").get(c.especie, ano, numero)) throw erro(409, `O número ${numero}/${ano} já foi usado.`);
  transacao((x) => {
    x.prepare(`UPDATE correspondencias SET status = 'expedido', numero = ?, ano = ?, expedido_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?`).run(numero, ano, c.id);
    if (c.resposta_a) x.prepare("UPDATE correspondencias SET status = 'resolvido' WHERE id = ? AND sentido = 'recebido'").run(c.resposta_a);
  });
  res.json(completa(obter(c.id)));
});

correspondencias.post('/:id/cancelar', (req, res) => {
  const c = obter(req.params.id);
  const motivo = txt(req.body?.motivo, 500);
  if (c.status !== 'expedido') throw erro(409, 'Só um documento expedido pode ser cancelado.');
  if (motivo.length < 5) throw erro(400, 'Informe o motivo do cancelamento.');
  db().prepare("UPDATE correspondencias SET status = 'cancelado', motivo_cancelamento = ? WHERE id = ?").run(motivo, c.id);
  res.json({ ok: true });
});

correspondencias.delete('/:id', (req, res) => {
  const c = obter(req.params.id);
  if (c.sentido === 'expedido' && c.status !== 'rascunho') throw erro(409, 'Documento expedido não se apaga: cancele-o. O número continua reservado.');
  if (c.sentido === 'recebido' && c.ata_id) throw erro(409, 'Este documento foi levado a uma ata e não pode ser apagado.');
  db().prepare('DELETE FROM correspondencias WHERE id = ?').run(c.id);
  compactar();
  res.json({ ok: true });
});

// ---------------------------------------------------------------- arquivos
/** Devolve o espaço de arquivos apagados (o arquivo da igreja é gravado e sincronizado inteiro). */
function compactar() {
  try {
    db().exec('VACUUM');
  } catch {
    /* sem compactar, o espaço é reaproveitado pelos próximos arquivos */
  }
}

/** Tipo pelo conteúdo, nunca pela extensão. */
function tipoDe(b) {
  if (b.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return null;
}
const mb = (n) => `${(n / 1e6).toFixed(1).replace('.', ',')} MB`;

function naNuvem() {
  try {
    return !!nuvem().estado().igreja?.vinculada;
  } catch {
    return false;
  }
}

correspondencias.post('/:id/anexos', raw({ type: () => true, limit: '40mb' }), (req, res) => {
  const c = obter(req.params.id);
  const b = req.body;
  if (c.status === 'rascunho') throw erro(409, 'Expeça o documento antes de guardar a versão assinada.');
  if (!Buffer.isBuffer(b) || !b.length) throw erro(400, 'Arquivo vazio.');
  const tipo = tipoDe(b);
  if (!tipo) throw erro(415, 'Use um arquivo PDF, JPG ou PNG.');
  if (b.length > LIMITE_ARQUIVO) throw erro(413, `O arquivo tem ${mb(b.length)}; o limite é ${mb(LIMITE_ARQUIVO)}. Digitalize com qualidade menor ou em preto e branco.`);
  const usado = db().prepare('SELECT COALESCE(SUM(tamanho), 0) n FROM anexos').get().n;
  if (usado + b.length > LIMITE_TOTAL) throw erro(413, `Os arquivos guardados chegariam a ${mb(usado + b.length)} (limite: ${mb(LIMITE_TOTAL)}). Remova arquivos antigos; o registro do documento continua.`);
  const arquivo = arquivoProtegido(perfil());
  const atual = fs.existsSync(arquivo) ? fs.statSync(arquivo).size : 0;
  if (naNuvem() && atual + b.length > LIMITE_NUVEM) throw erro(413, `Com este arquivo, a igreja passaria do tamanho que a nuvem sincroniza (${mb(LIMITE_NUVEM)}). Remova arquivos antigos; o registro do documento continua.`);
  let nome = '';
  try {
    nome = decodeURIComponent(req.get('x-nome') || '');
  } catch {
    /* nome ilegível: usa o padrão */
  }
  nome = nome.replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/[^\p{L}\p{N} ._()-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+/, '').trim().slice(0, 120) || 'Documento';
  const id = Number(db().prepare('INSERT INTO anexos (correspondencia_id, nome, tipo, tamanho, conteudo) VALUES (?, ?, ?, ?, ?)').run(c.id, `${nome}.${tipo}`, tipo, b.length, b).lastInsertRowid);
  res.status(201).json({ id });
});

correspondencias.get('/anexos/:id/arquivo', (req, res) => {
  const a = db().prepare('SELECT nome, conteudo FROM anexos WHERE id = ?').get(Number(req.params.id));
  if (!a) throw erro(404, 'Arquivo não encontrado.');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(a.nome)}"`);
  res.type('application/octet-stream').send(Buffer.from(a.conteudo));
});

correspondencias.delete('/anexos/:id', (req, res) => {
  if (!db().prepare('DELETE FROM anexos WHERE id = ?').run(Number(req.params.id)).changes) throw erro(404, 'Arquivo não encontrado.');
  compactar();
  res.json({ ok: true });
});

correspondencias.get('/:id', (req, res) => res.json(completa(obter(req.params.id))));
