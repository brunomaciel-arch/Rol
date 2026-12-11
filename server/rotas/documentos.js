// Cartas, certidões e declarações: modelos, prévia, emissão numerada e registro.

import { Router } from 'express';
import { db, transacao, erro } from '../db.js';
import { estadoDe, cfg, composicaoConselho, nomeComTitulo } from '../servicos.js';
import { TIPOS } from '../regras/catalogo.js';
import { tiposPermitidos, eventosValidos } from '../regras/situacao.js';
import { hojeISO, ehDataValida } from '../regras/datas.js';
import { TIPOS_DOCUMENTO, MODELOS_PADRAO, CAMPOS_MODELO, TIPOS_ATA, renderizar, dataBR, dataLonga, lista } from '../modelos.js';

export const documentos = Router();

// ---------------------------------------------------------------- modelos (documentos e atas)
export function modelosDe(categoria, tipo = null) {
  const proprios = db()
    .prepare(`SELECT * FROM modelos WHERE categoria = ? ${tipo ? 'AND tipo = ?' : ''} ORDER BY tipo, nome`)
    .all(...(tipo ? [categoria, tipo] : [categoria]));
  const padroes = Object.entries(MODELOS_PADRAO)
    .filter(([t, m]) => m.categoria === categoria && (!tipo || t === tipo))
    .map(([t, m]) => ({ id: `padrao:${t}`, categoria, tipo: t, nome: m.nome, corpo: m.corpo, padrao: !proprios.some((p) => p.tipo === t && p.padrao), embutido: true }));
  return [...padroes, ...proprios.map((p) => ({ ...p, padrao: !!p.padrao, embutido: false }))];
}

/** Modelo escolhido (id) ou o padrão do tipo (o da igreja marcado como padrão, senão o embutido). */
export function modeloPara(categoria, tipo, id = null) {
  const lista_ = modelosDe(categoria, tipo);
  if (id) {
    const m = lista_.find((x) => String(x.id) === String(id));
    if (!m) throw erro(404, 'Modelo não encontrado.');
    return m;
  }
  return lista_.find((m) => m.padrao) ?? lista_[0];
}

documentos.get('/modelos', (req, res) => {
  const categoria = req.query.categoria === 'ata' ? 'ata' : 'documento';
  res.json({
    modelos: modelosDe(categoria),
    tipos: categoria === 'ata' ? TIPOS_ATA : Object.fromEntries(Object.entries(TIPOS_DOCUMENTO).map(([k, v]) => [k, { rotulo: v.rotulo }])),
    campos: CAMPOS_MODELO[categoria],
  });
});

function validarModelo(b) {
  const categoria = b.categoria === 'ata' ? 'ata' : 'documento';
  const tipos = categoria === 'ata' ? TIPOS_ATA : TIPOS_DOCUMENTO;
  if (!tipos[b.tipo]) throw erro(400, 'Tipo de modelo inválido.');
  const nome = String(b.nome || '').trim();
  const corpo = String(b.corpo || '').trim();
  if (nome.length < 3) throw erro(400, 'Dê um nome ao modelo.');
  if (corpo.length < 20) throw erro(400, 'O texto do modelo está muito curto.');
  if (corpo.length > 20000) throw erro(400, 'O texto do modelo está muito longo.');
  return { categoria, tipo: b.tipo, nome, corpo, padrao: b.padrao ? 1 : 0 };
}

documentos.post('/modelos', (req, res) => {
  const m = validarModelo(req.body);
  const id = transacao((c) => {
    if (m.padrao) c.prepare('UPDATE modelos SET padrao = 0 WHERE categoria = ? AND tipo = ?').run(m.categoria, m.tipo);
    return Number(c.prepare('INSERT INTO modelos (categoria, tipo, nome, corpo, padrao) VALUES (:categoria, :tipo, :nome, :corpo, :padrao)').run(m).lastInsertRowid);
  });
  res.status(201).json({ id });
});

documentos.put('/modelos/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db().prepare('SELECT 1 FROM modelos WHERE id = ?').get(id)) throw erro(404, 'Modelo não encontrado (os modelos padrão não são editados: duplique-os).');
  const m = validarModelo(req.body);
  transacao((c) => {
    if (m.padrao) c.prepare('UPDATE modelos SET padrao = 0 WHERE categoria = ? AND tipo = ?').run(m.categoria, m.tipo);
    c.prepare(`UPDATE modelos SET tipo = :tipo, nome = :nome, corpo = :corpo, padrao = :padrao, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`).run({ ...m, id });
  });
  res.json({ ok: true });
});

documentos.delete('/modelos/:id', (req, res) => {
  db().prepare('DELETE FROM modelos WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ---------------------------------------------------------------- dados para preencher
function admissaoAtual(eventos) {
  const validos = eventosValidos(eventos).filter((e) => TIPOS[e.tipo]?.grupo === 'admissao');
  return validos[validos.length - 1] ?? null;
}

const FORMA = {
  transcricao_comungante: 'registro no rol desta igreja',
  transcricao_nao_comungante: 'registro no rol desta igreja',
};

export function varsPessoa(pessoaId) {
  const d = estadoDe(pessoaId);
  if (!d) throw erro(404, 'Membro não encontrado.');
  const { pessoa: p, eventos, estado } = d;
  const fem = p.genero === 'F';
  const masc = p.genero === 'M';
  const adm = admissaoAtual(eventos);
  const prof = eventosValidos(eventos).filter((e) => e.tipo === 'profissao_fe' || e.tipo === 'profissao_fe_batismo').pop();
  const pais = [p.pai_nome, p.mae_nome].filter(Boolean);
  return {
    pessoa: p,
    estado,
    vars: {
      nome: p.nome,
      tratamento: fem ? 'a irmã' : masc ? 'o irmão' : 'o(a) irmão(ã)',
      o_a: fem ? 'a' : masc ? 'o' : 'o(a)',
      o_a_pron: fem ? 'a' : masc ? 'o' : 'o(a)',
      nascimento: p.nascimento ? dataBR(p.nascimento) : '____',
      filiacao_frase: pais.length ? `, ${fem ? 'filha' : masc ? 'filho' : 'filho(a)'} de ${pais.join(' e de ')}` : '',
      tipo_membro: estado.rol === 'nao_comungante' ? 'não comungante' : 'comungante',
      situacao_frase: estado.afastado ? 'atualmente afastad' + (fem ? 'a' : 'o') + ' da comunhão' : 'em plena comunhão',
      data_admissao: adm ? dataBR(adm.data) : '____',
      forma_admissao: adm ? FORMA[adm.tipo] ?? TIPOS[adm.tipo]?.rotulo.toLowerCase().replace(/ \(recebida\)$/, '') : '____',
      batismo_data: p.batismo_data ? dataBR(p.batismo_data) : '____',
      batismo_local: p.batismo_igreja ? `na ${p.batismo_igreja}` : 'nesta igreja',
      batismo_oficiante_frase: p.batismo_oficiante ? `, oficiado pelo ${p.batismo_oficiante}` : '',
      data_profissao: prof ? dataBR(prof.data) : '____',
      profissao_batismo_frase: prof?.tipo === 'profissao_fe_batismo' ? `, ocasião em que também foi batizad${fem ? 'a' : masc ? 'o' : 'o(a)'}` : '',
    },
  };
}

function varsIgreja(dataEmissao) {
  const ig = db().prepare('SELECT * FROM igreja WHERE id = 1').get();
  return {
    igreja: ig.nome,
    cidade: ig.cidade || '____',
    data: dataBR(dataEmissao),
    data_longa: dataLonga(dataEmissao),
    validade_meses: String(cfg().validade_carta_meses ?? 6),
  };
}

export function assinantesPadrao(ref = hojeISO()) {
  const { presidente, secretario } = composicaoConselho(ref);
  return { presidente: presidente?.nome ?? '', secretario: secretario?.nome ?? '' };
}

function dependentes(ids) {
  const nomes = (ids || []).map((id) => db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(Number(id))?.nome).filter(Boolean);
  return nomes.length ? ` Acompanha${nomes.length > 1 ? 'm' : ''} esta carta, como membro${nomes.length > 1 ? 's' : ''} não comungante${nomes.length > 1 ? 's' : ''}, ${nomes.length > 1 ? 'seus filhos menores' : 'seu filho menor'} ${lista(nomes)} (CI art. 17 b).` : '';
}

function proximoNumero(tipo, ano) {
  return (db().prepare('SELECT MAX(numero) n FROM documentos WHERE tipo = ? AND ano = ?').get(tipo, ano).n ?? 0) + 1;
}

/** Monta o documento (sem gravar). */
function montar(b) {
  const tipo = b.tipo;
  const def = TIPOS_DOCUMENTO[tipo];
  if (!def) throw erro(400, 'Tipo de documento inválido.');
  const pessoaId = Number(b.pessoa_id);
  if (!pessoaId) throw erro(400, 'Escolha a pessoa.');
  const dataEmissao = b.dados?.data && ehDataValida(b.dados.data) ? b.dados.data : hojeISO();
  const { pessoa, estado, vars } = varsPessoa(pessoaId);
  const avisos = [];
  if (def.pedeDestino && !String(b.dados?.destino || '').trim()) avisos.push('Informe a igreja de destino.');
  if (tipo === 'carta_transferencia' || tipo === 'carta_recomendacao' || tipo === 'declaracao_membro') {
    if (!estado.noRol) avisos.push('Esta pessoa não está no rol de membros.');
  }
  if (tipo === 'carta_transferencia') {
    const perm = tiposPermitidos(estado, pessoa)['carta_expedida'];
    if (!perm?.permitido) avisos.push(perm?.motivo ?? 'Carta de transferência não permitida.');
  }
  if (tipo === 'certidao_batismo' && !pessoa.batismo_data) avisos.push('Data do batismo não informada na ficha.');
  if (tipo === 'certidao_profissao' && vars.data_profissao === '____') avisos.push('Não há profissão de fé registrada nas movimentações desta pessoa.');
  const modelo = modeloPara('documento', tipo, b.modelo_id);
  const todas = {
    ...vars,
    ...varsIgreja(dataEmissao),
    destino: String(b.dados?.destino || '').trim() || '____',
    dependentes_frase: tipo === 'carta_transferencia' ? dependentes(b.dados?.dependentes) : '',
  };
  const { texto, faltando } = renderizar(modelo.corpo, todas);
  const ano = Number(dataEmissao.slice(0, 4));
  return {
    tipo,
    titulo: def.titulo,
    rotulo: def.rotulo,
    pessoa: { id: pessoa.id, nome: pessoa.nome },
    modelo: { id: modelo.id, nome: modelo.nome },
    corpo: texto,
    faltando,
    avisos,
    ano,
    numeroPrevisto: proximoNumero(tipo, ano),
    sigla: def.sigla,
    dados: { data: dataEmissao, destino: b.dados?.destino ?? null, dependentes: b.dados?.dependentes ?? [], assinantes: { ...assinantesPadrao(dataEmissao), ...(b.dados?.assinantes || {}) } },
    registraMovimentacao: def.registraMovimentacao ?? null,
  };
}

documentos.get('/tipos', (_req, res) => res.json(TIPOS_DOCUMENTO));

documentos.post('/previa', (req, res) => res.json(montar(req.body)));

documentos.get('/', (req, res) => {
  const where = [];
  const p = {};
  if (req.query.pessoa) { where.push('d.pessoa_id = :pessoa'); p.pessoa = Number(req.query.pessoa); }
  if (req.query.tipo) { where.push('d.tipo = :tipo'); p.tipo = String(req.query.tipo); }
  if (req.query.ano) { where.push('d.ano = :ano'); p.ano = Number(req.query.ano); }
  const linhas = db()
    .prepare(`SELECT d.id, d.tipo, d.numero, d.ano, d.pessoa_id, d.titulo, d.emitido_em, d.cancelado_em, d.dados, p.nome AS pessoa_nome
              FROM documentos d LEFT JOIN pessoas p ON p.id = d.pessoa_id
              ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.emitido_em DESC, d.id DESC LIMIT 500`)
    .all(p);
  res.json(linhas.map((d) => ({ ...d, rotulo: TIPOS_DOCUMENTO[d.tipo]?.rotulo ?? d.tipo, sigla: TIPOS_DOCUMENTO[d.tipo]?.sigla, destino: JSON.parse(d.dados || '{}').destino ?? null, dados: undefined })));
});

/** Emite: grava com número anual. Carta de transferência pode registrar a movimentação junto. */
documentos.post('/', (req, res) => {
  const base = montar(req.body);
  const corpo = String(req.body.corpo ?? base.corpo).trim();
  if (corpo.length < 20) throw erro(400, 'O texto do documento está vazio.');
  if (corpo.includes('____')) throw erro(400, 'Há campos em branco (____) no texto. Complete-os antes de emitir.');
  if (TIPOS_DOCUMENTO[base.tipo].pedeDestino && (!base.dados.destino || !String(base.dados.destino).trim())) throw erro(400, 'Informe a igreja de destino.');
  const registrar = base.registraMovimentacao && req.body.registrarMovimentacao;
  if (registrar) {
    const { estado, pessoa } = varsPessoa(base.pessoa.id);
    const perm = tiposPermitidos(estado, pessoa)[base.registraMovimentacao];
    if (!perm?.permitido) throw erro(422, perm?.motivo ?? 'Movimentação não permitida.');
  }
  const r = transacao((c) => {
    const numero = proximoNumero(base.tipo, base.ano);
    let movId = null;
    if (registrar) {
      movId = Number(
        c.prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, igreja_relacionada, data_documento, observacao) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(base.pessoa.id, base.registraMovimentacao, base.dados.data, String(base.dados.destino).trim(), base.dados.data, `${base.rotulo} nº ${String(numero).padStart(3, '0')}/${base.ano}`).lastInsertRowid,
      );
    }
    // Filhos menores que acompanham a carta (CI art. 17 b): a mesma movimentação para cada um.
    const dependentes = [];
    if (registrar) {
      for (const dep of base.dados.dependentes || []) {
        const d = varsPessoa(Number(dep));
        const perm = tiposPermitidos(d.estado, d.pessoa)[base.registraMovimentacao];
        if (!perm?.permitido) continue;
        c.prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, igreja_relacionada, data_documento, observacao) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(d.pessoa.id, base.registraMovimentacao, base.dados.data, String(base.dados.destino).trim(), base.dados.data, `Acompanha a ${base.rotulo.toLowerCase()} nº ${String(numero).padStart(3, '0')}/${base.ano} de ${base.pessoa.nome}`);
        dependentes.push(d.pessoa.nome);
      }
    }
    const id = Number(
      c.prepare(`INSERT INTO documentos (tipo, numero, ano, pessoa_id, titulo, corpo, dados, movimentacao_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(base.tipo, numero, base.ano, base.pessoa.id, base.titulo, corpo, JSON.stringify(base.dados), movId).lastInsertRowid,
    );
    return { id, numero, movimentacao_id: movId, dependentes };
  });
  res.status(201).json(r);
});

documentos.get('/:id', (req, res) => {
  const d = db().prepare('SELECT d.*, p.nome AS pessoa_nome FROM documentos d LEFT JOIN pessoas p ON p.id = d.pessoa_id WHERE d.id = ?').get(Number(req.params.id));
  if (!d) throw erro(404, 'Documento não encontrado.');
  const ig = db().prepare('SELECT nome, cidade, uf, presbiterio, sinodo, endereco FROM igreja WHERE id = 1').get();
  res.json({ ...d, dados: JSON.parse(d.dados || '{}'), rotulo: TIPOS_DOCUMENTO[d.tipo]?.rotulo, sigla: TIPOS_DOCUMENTO[d.tipo]?.sigla, igreja: ig });
});

documentos.post('/:id/cancelar', (req, res) => {
  const motivo = String(req.body.motivo || '').trim();
  if (motivo.length < 5) throw erro(400, 'Informe o motivo do cancelamento.');
  const r = db().prepare(`UPDATE documentos SET cancelado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now'), motivo_cancelamento = ? WHERE id = ? AND cancelado_em IS NULL`).run(motivo, Number(req.params.id));
  if (!r.changes) throw erro(404, 'Documento não encontrado ou já cancelado.');
  res.json({ ok: true });
});

export { nomeComTitulo };
