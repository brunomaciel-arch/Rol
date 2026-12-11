// Importação de membros a partir de planilha (Excel .xlsx ou CSV).
//
// 1. analisar: lê o arquivo, acha a linha de títulos e sugere a correspondência de cada coluna.
// 2. prévia:   aplica a correspondência, valida linha a linha e aponta erros, avisos e prováveis
//              duplicados (mesma lógica de semelhança da fila de cadastros).
// 3. aplicar:  grava, numa única transação, as pessoas e a recepção de cada uma, e liga cônjuge,
//              pai e mãe pelo nome quando a pessoa citada também está cadastrada.
//
// A recepção usa a forma real quando a planilha a informa; senão, "Transcrição do rol anterior",
// que não conta como recepção na estatística do ano.

import crypto from 'node:crypto';
import readXlsxFile from 'read-excel-file/node';
import { erro } from './db.js';
import { TIPOS } from './regras/catalogo.js';
import { derivarEstado, tiposPermitidos } from './regras/situacao.js';
import { ehDataValida, hojeISO, idade } from './regras/datas.js';
import { validarPessoa, inserirPessoa, atualizarPessoa, aplicarFamilia, candidatos, pessoasParaComparar, normalizarNome, CAMPOS_PESSOA } from './familia.js';
import { cfg } from './servicos.js';

const LIMITE_LINHAS = 5000;
const SUGERIR_DUPLICADO = 85;

// ---------------------------------------------------------------- campos de destino
export const CAMPOS_IMPORTACAO = {
  nome: { rotulo: 'Nome completo', obrigatorio: true, sinonimos: ['nome', 'nome completo', 'membro', 'nome do membro', 'nome do irmao'] },
  nascimento: { rotulo: 'Data de nascimento', data: true, sinonimos: ['nascimento', 'data de nascimento', 'data nascimento', 'dt nasc', 'data nasc', 'nasc', 'aniversario', 'dt nascimento'] },
  genero: { rotulo: 'Sexo / gênero', sinonimos: ['sexo', 'genero'] },
  estado_civil: { rotulo: 'Estado civil', sinonimos: ['estado civil', 'est civil', 'situacao conjugal'] },
  data_casamento: { rotulo: 'Data do casamento', data: true, sinonimos: ['casamento', 'data de casamento', 'data do casamento', 'dt casamento'] },
  conjuge_nome: { rotulo: 'Cônjuge (nome)', sinonimos: ['conjuge', 'nome do conjuge', 'esposo', 'esposa', 'marido', 'esposo a'] },
  pai_nome: { rotulo: 'Pai (nome)', sinonimos: ['pai', 'nome do pai', 'filiacao pai'] },
  mae_nome: { rotulo: 'Mãe (nome)', sinonimos: ['mae', 'nome da mae', 'filiacao mae'] },
  telefone: { rotulo: 'Telefone / celular', sinonimos: ['telefone', 'celular', 'fone', 'whatsapp', 'tel', 'contato', 'telefone celular', 'cel'] },
  telefone2: { rotulo: 'Outro telefone', sinonimos: ['telefone 2', 'outro telefone', 'telefone residencial', 'fixo', 'telefone fixo', 'tel 2'] },
  email: { rotulo: 'E-mail', sinonimos: ['email', 'e mail', 'correio eletronico'] },
  logradouro: { rotulo: 'Endereço (logradouro)', sinonimos: ['endereco', 'logradouro', 'rua', 'endereco residencial'] },
  numero: { rotulo: 'Número (endereço)', sinonimos: ['numero', 'num', 'nro', 'numero da casa'] },
  complemento: { rotulo: 'Complemento', sinonimos: ['complemento', 'compl'] },
  bairro: { rotulo: 'Bairro', sinonimos: ['bairro'] },
  cidade: { rotulo: 'Cidade', sinonimos: ['cidade', 'municipio'] },
  uf: { rotulo: 'UF', sinonimos: ['uf', 'estado'] },
  cep: { rotulo: 'CEP', sinonimos: ['cep'] },
  batismo_data: { rotulo: 'Data do batismo', data: true, sinonimos: ['batismo', 'data de batismo', 'data do batismo', 'batizado em', 'dt batismo'] },
  batismo_tipo: { rotulo: 'Batizado na infância/adulto', sinonimos: ['tipo de batismo', 'batismo infantil', 'batizado na infancia'] },
  batismo_igreja: { rotulo: 'Igreja do batismo', sinonimos: ['igreja do batismo', 'local do batismo'] },
  batismo_oficiante: { rotulo: 'Oficiante do batismo', sinonimos: ['oficiante', 'batizado por', 'ministro do batismo'] },
  profissao_data: { rotulo: 'Data da profissão de fé', data: true, sinonimos: ['profissao de fe', 'data da profissao de fe', 'data profissao', 'profissao', 'dt profissao de fe'] },
  situacao: { rotulo: 'Comungante / não comungante', sinonimos: ['situacao', 'comungante', 'tipo de membro', 'categoria', 'rol', 'classificacao', 'tipo', 'membro comungante'] },
  admissao_data: { rotulo: 'Data de recepção (admissão)', data: true, sinonimos: ['admissao', 'data de admissao', 'recepcao', 'data de recepcao', 'membro desde', 'data de entrada', 'entrada', 'recebido em'] },
  admissao_forma: { rotulo: 'Forma de recepção', sinonimos: ['forma de admissao', 'forma de recepcao', 'modo de recepcao', 'admitido por', 'recebido por', 'forma de entrada', 'como entrou'] },
  igreja_origem: { rotulo: 'Igreja de origem', sinonimos: ['igreja de origem', 'procedencia', 'veio de', 'igreja anterior', 'origem'] },
  congregacao: { rotulo: 'Congregação', sinonimos: ['congregacao', 'ponto de pregacao'] },
  observacoes: { rotulo: 'Observações', sinonimos: ['observacoes', 'observacao', 'obs', 'anotacoes'] },
};

const norm = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function sugerirCampo(titulo) {
  const n = norm(titulo);
  if (!n) return null;
  for (const [campo, def] of Object.entries(CAMPOS_IMPORTACAO)) if (def.sinonimos.includes(n)) return campo;
  // Títulos compostos ("Data de nascimento (dd/mm/aaaa)"): procura o sinônimo mais longo contido.
  let melhor = null;
  for (const [campo, def] of Object.entries(CAMPOS_IMPORTACAO)) {
    for (const s of def.sinonimos) {
      if (s.length >= 4 && (` ${n} `).includes(` ${s} `) && (!melhor || s.length > melhor.tam)) melhor = { campo, tam: s.length };
    }
  }
  return melhor?.campo ?? null;
}

// ---------------------------------------------------------------- leitura do arquivo
function decodificarTexto(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(buf); // CSV salvo pelo Excel em português
  }
}

export function lerCsv(texto) {
  const primeira = texto.split(/\r?\n/, 1)[0] ?? '';
  const conta = (ch) => primeira.split(ch).length - 1;
  const sep = [';', '\t', ','].sort((a, b) => conta(b) - conta(a))[0];
  const linhas = [];
  let linha = [];
  let campo = '';
  let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"' && campo === '') aspas = true;
    else if (ch === sep) {
      linha.push(campo);
      campo = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = '';
    } else campo += ch;
  }
  if (campo !== '' || linha.length) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

const vazia = (l) => !l || l.every((v) => v == null || String(v).trim() === '');

async function lerPlanilhas(buf, nomeArquivo) {
  const ehXlsx = buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b; // ZIP ("PK")
  if (ehXlsx) {
    try {
      const folhas = await readXlsxFile(buf);
      return folhas.map((f) => ({ nome: f.sheet, linhas: f.data }));
    } catch {
      throw erro(422, 'Não foi possível ler a planilha. Salve-a como .xlsx (Excel) ou .csv e tente de novo.');
    }
  }
  if (/\.xls$/i.test(nomeArquivo || '')) throw erro(422, 'Formato .xls (Excel antigo) não é lido. No Excel, use "Salvar como" → .xlsx ou .csv.');
  return [{ nome: (nomeArquivo || 'planilha').replace(/\.[^.]+$/, ''), linhas: lerCsv(decodificarTexto(buf)) }];
}

/** Linha de títulos: a primeira, entre as 10 iniciais, com mais campos reconhecidos (ou com 2+ textos). */
function acharCabecalho(linhas) {
  let melhor = { i: 0, pontos: -1 };
  for (let i = 0; i < Math.min(10, linhas.length); i++) {
    const l = linhas[i] || [];
    const textos = l.filter((v) => typeof v === 'string' && v.trim() && !/^\d/.test(v.trim())).length;
    if (textos < 2) continue;
    const pontos = l.filter((v) => sugerirCampo(v)).length * 10 + textos;
    if (pontos > melhor.pontos) melhor = { i, pontos };
  }
  return melhor.i;
}

// Sessões de importação em memória (o arquivo não é guardado em disco).
const sessoes = new Map();

export async function analisar(buf, nomeArquivo, planilhaEscolhida = null) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) throw erro(400, 'Envie um arquivo .xlsx ou .csv.');
  const planilhas = (await lerPlanilhas(buf, nomeArquivo)).filter((p) => p.linhas.some((l) => !vazia(l)));
  if (!planilhas.length) throw erro(422, 'A planilha está vazia.');
  const folha = planilhas.find((p) => p.nome === planilhaEscolhida) ?? planilhas[0];
  const iCab = acharCabecalho(folha.linhas);
  const cab = folha.linhas[iCab] || [];
  const corpo = folha.linhas.slice(iCab + 1).map((l, k) => ({ numero: iCab + 2 + k, valores: l })).filter((l) => !vazia(l.valores));
  if (corpo.length > LIMITE_LINHAS) throw erro(422, `A planilha tem ${corpo.length} linhas; o limite por importação é ${LIMITE_LINHAS}. Divida o arquivo.`);
  const largura = Math.max(cab.length, ...corpo.slice(0, 200).map((l) => l.valores.length));
  const usados = new Set();
  const colunas = Array.from({ length: largura }, (_, i) => {
    const titulo = cab[i] != null && String(cab[i]).trim() ? String(cab[i]).trim() : `Coluna ${i + 1}`;
    let campo = sugerirCampo(titulo);
    if (campo && usados.has(campo)) campo = null;
    if (campo) usados.add(campo);
    const exemplos = corpo.slice(0, 40).map((l) => l.valores[i]).filter((v) => v != null && String(v).trim() !== '').slice(0, 3).map(exibir);
    return { indice: i, titulo, campo, exemplos };
  }).filter((c) => c.exemplos.length || !/^Coluna \d+$/.test(c.titulo));

  const token = crypto.randomUUID();
  sessoes.clear(); // uma importação por vez; nada fica para trás
  sessoes.set(token, { linhas: corpo, arquivo: nomeArquivo, planilha: folha.nome });
  return {
    token,
    arquivo: nomeArquivo,
    planilhas: planilhas.map((p) => p.nome),
    planilha: folha.nome,
    linhaTitulos: iCab + 1,
    total: corpo.length,
    colunas,
    campos: Object.entries(CAMPOS_IMPORTACAO).map(([id, d]) => ({ id, rotulo: d.rotulo, obrigatorio: !!d.obrigatorio })),
  };
}

export const descartarSessao = (token) => sessoes.delete(token);

// ---------------------------------------------------------------- conversão de valores
function exibir(v) {
  if (v instanceof Date) return dataDeDate(v).split('-').reverse().join('/');
  return String(v).trim().slice(0, 60);
}

function dataDeDate(d) {
  // O leitor entrega datas do Excel à meia-noite UTC.
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function converterData(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : dataDeDate(v);
  if (typeof v === 'number') {
    // Número de série do Excel (dias desde 1899-12-30).
    if (v > 1000 && v < 80000) return dataDeDate(new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000));
    return undefined;
  }
  const t = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return montar(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(t);
  if (m) {
    let ano = +m[3];
    if (m[3].length === 2) ano += ano > Number(hojeISO().slice(2, 4)) ? 1900 : 2000;
    return montar(ano, +m[2], +m[1]);
  }
  if (/^\d{5}$/.test(t)) return converterData(Number(t));
  return undefined;
}

function montar(a, m, d) {
  const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return ehDataValida(iso) ? iso : undefined;
}

function converterGenero(v) {
  const n = norm(v);
  if (/^(m|masc|masculino|h|homem)$/.test(n)) return 'M';
  if (/^(f|fem|feminino|mulher)$/.test(n)) return 'F';
  return n ? undefined : null;
}

function converterEstadoCivil(v) {
  const n = norm(v);
  if (!n) return null;
  if (n.startsWith('solteir')) return 'solteiro';
  if (n.startsWith('casad')) return 'casado';
  if (n.startsWith('viuv')) return 'viuvo';
  if (n.startsWith('divorc')) return 'divorciado';
  if (n.startsWith('separad') || n.startsWith('desquit')) return 'separado';
  if (n.includes('uniao') || n.includes('amasiad') || n.includes('companheir')) return 'uniao_estavel';
  return undefined;
}

function converterSituacao(v) {
  const n = norm(v);
  if (!n) return null;
  if (/^(nao comungante|nao|n|nc|menor|nao professo|crianca|batizado na infancia)$/.test(n) || n.startsWith('nao comung')) return 'nao_comungante';
  if (/^(comungante|sim|s|c|professo|adulto|membro|membro comungante)$/.test(n) || n.startsWith('comung')) return 'comungante';
  if (/(sem vinculo|frequentador|visitante|congregado|simpatizante|interessado)/.test(n)) return 'sem_vinculo';
  return undefined;
}

function converterBatismoTipo(v) {
  const n = norm(v);
  if (!n) return null;
  if (['sim', 's', 'crianca'].includes(n) || n.includes('infan')) return 'infancia';
  if (['nao', 'n'].includes(n) || n.includes('adult')) return 'adulto';
  return undefined;
}

/** Forma de recepção escrita na planilha → tipo de movimentação. */
export function converterForma(v) {
  const n = norm(v);
  if (!n) return null;
  if (n.includes('restaura')) return 'restauracao';
  if (n.includes('ex officio') || n.includes('ex oficio')) return 'jurisdicao_ex_officio';
  if (n.includes('jurisdi') && (n.includes('pais') || n.includes('responsav'))) return 'jurisdicao_pais';
  if (n.includes('jurisdi')) return 'jurisdicao_pedido';
  if ((n.includes('transfer') || n.includes('carta')) && (n.includes('pais') || n.includes('responsav'))) return 'transferencia_pais';
  if (n.includes('carta') || n.includes('transfer')) return 'carta_recebida';
  if (n.includes('profiss') && n.includes('batism')) return 'profissao_fe_batismo';
  if (n.includes('profiss')) return 'profissao_fe';
  if (n.includes('batism') && (n.includes('infan') || n.includes('crianca') || n.includes('infantil'))) return 'batismo_infancia';
  if (n.includes('designa')) return 'designacao_presbiterio';
  return undefined;
}

// ---------------------------------------------------------------- validação das linhas
/**
 * opcoes = {
 *   situacaoPadrao: 'auto' | 'comungante' | 'nao_comungante' | 'sem_vinculo',
 *   dataPadrao: 'AAAA-MM-DD'   // recepção quando a planilha não informa
 *   duplicados: 'pular' | 'completar' | 'importar'
 * }
 */
function prepararLinhas(c, token, mapa, opcoes = {}) {
  const sessao = sessoes.get(token);
  if (!sessao) throw erro(410, 'A planilha não está mais carregada. Selecione o arquivo de novo.');
  const colunaDe = {};
  for (const [indice, campo] of Object.entries(mapa || {})) {
    if (!campo) continue;
    if (!CAMPOS_IMPORTACAO[campo]) throw erro(400, `Campo desconhecido: ${campo}.`);
    if (campo in colunaDe) throw erro(400, `O campo “${CAMPOS_IMPORTACAO[campo].rotulo}” foi escolhido para duas colunas.`);
    colunaDe[campo] = Number(indice);
  }
  if (!('nome' in colunaDe)) throw erro(400, 'Indique qual coluna tem o nome.');
  const dataPadrao = opcoes.dataPadrao || hojeISO();
  if (!ehDataValida(dataPadrao) || dataPadrao > hojeISO()) throw erro(400, 'Data de recepção padrão inválida.');
  const situacaoPadrao = ['auto', 'comungante', 'nao_comungante', 'sem_vinculo'].includes(opcoes.situacaoPadrao) ? opcoes.situacaoPadrao : 'auto';
  const configuracao = cfg();
  const existentes = pessoasParaComparar(c);
  const vistos = new Map();

  return sessao.linhas.map(({ numero, valores }) => {
    const bruto = (campo) => (campo in colunaDe ? valores[colunaDe[campo]] : undefined);
    const texto = (campo) => {
      const v = bruto(campo);
      if (v == null) return null;
      if (v instanceof Date) return exibir(v);
      return String(v).trim() || null;
    };
    const erros = [];
    const avisos = [];
    const p = {};
    p.nome = texto('nome')?.replace(/\s+/g, ' ');
    for (const campo of ['telefone', 'telefone2', 'email', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'cep', 'batismo_igreja', 'batismo_oficiante', 'congregacao', 'observacoes', 'pai_nome', 'mae_nome', 'conjuge_nome']) {
      const v = texto(campo);
      if (v) p[campo] = campo === 'email' ? v.toLowerCase() : v;
    }
    const uf = texto('uf');
    if (uf) {
      if (/^[A-Za-z]{2}$/.test(uf)) p.uf = uf.toUpperCase();
      else avisos.push(`UF “${uf}” ignorada`);
    }
    for (const campo of ['nascimento', 'data_casamento', 'batismo_data']) {
      const v = bruto(campo);
      const d = converterData(v);
      if (d === undefined) avisos.push(`${CAMPOS_IMPORTACAO[campo].rotulo} “${exibir(v)}” não reconhecida`);
      else if (d && d > hojeISO()) avisos.push(`${CAMPOS_IMPORTACAO[campo].rotulo} no futuro, ignorada`);
      else if (d) p[campo] = d;
    }
    const g = converterGenero(bruto('genero'));
    if (g === undefined) avisos.push(`Sexo “${exibir(bruto('genero'))}” não reconhecido`);
    else if (g) p.genero = g;
    const ec = converterEstadoCivil(bruto('estado_civil'));
    if (ec === undefined) avisos.push(`Estado civil “${exibir(bruto('estado_civil'))}” não reconhecido`);
    else if (ec) p.estado_civil = ec;
    const bt = converterBatismoTipo(bruto('batismo_tipo'));
    if (bt) p.batismo_tipo = bt;
    if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) {
      avisos.push(`E-mail “${p.email}” inválido, ignorado`);
      delete p.email;
    }

    if (!p.nome || p.nome.length < 3) erros.push('Sem nome');

    // ---- situação no rol
    let situacao = converterSituacao(bruto('situacao'));
    if (situacao === undefined) {
      avisos.push(`Situação “${exibir(bruto('situacao'))}” não reconhecida: usada a regra padrão`);
      situacao = null;
    }
    let profissao = converterData(bruto('profissao_data')) || null;
    if (profissao && profissao > hojeISO()) {
      avisos.push('Data da profissão de fé no futuro, ignorada');
      profissao = null;
    }
    const anos = p.nascimento ? idade(p.nascimento) : null;
    if (!situacao) {
      if (situacaoPadrao !== 'auto') situacao = situacaoPadrao;
      else if (profissao || anos == null || anos >= 18) situacao = 'comungante';
      else situacao = 'nao_comungante';
    }

    // ---- recepção
    let admissao = null;
    if (situacao !== 'sem_vinculo' && !erros.length) {
      const forma = converterForma(bruto('admissao_forma'));
      if (forma === undefined) avisos.push(`Forma de recepção “${exibir(bruto('admissao_forma'))}” não reconhecida`);
      let tipo = forma && TIPOS[forma]?.rol === situacao ? forma : null;
      if (forma && !tipo) avisos.push(`Forma “${TIPOS[forma].rotulo}” não combina com ${situacao === 'comungante' ? 'comungante' : 'não comungante'}: registrada como transcrição`);
      let data = converterData(bruto('admissao_data')) || null;
      if (data && data > hojeISO()) {
        avisos.push('Data de recepção no futuro: usada a data padrão');
        data = null;
      }
      if (!data && (tipo === 'profissao_fe' || tipo === 'profissao_fe_batismo')) data = profissao;
      if (!data && tipo === 'batismo_infancia') data = p.batismo_data ?? null;
      if (!data) data = situacao === 'comungante' ? profissao : null;
      if (!data) data = dataPadrao;
      if (p.nascimento && data < p.nascimento) {
        avisos.push('Recepção anterior ao nascimento: usada a data padrão');
        data = dataPadrao < p.nascimento ? p.nascimento : dataPadrao;
      }
      if (!tipo) tipo = situacao === 'comungante' ? 'transcricao_comungante' : 'transcricao_nao_comungante';
      const igreja = texto('igreja_origem');
      if (TIPOS[tipo].obrigatorios?.includes('igreja_relacionada') && !igreja) {
        avisos.push('Carta/jurisdição sem igreja de origem: registrada como transcrição');
        tipo = situacao === 'comungante' ? 'transcricao_comungante' : 'transcricao_nao_comungante';
      }
      const estadoVazio = derivarEstado(p, [], configuracao);
      const perm = tiposPermitidos(estadoVazio, p)[tipo];
      if (!perm?.permitido) {
        const alternativo = situacao === 'comungante' ? 'transcricao_comungante' : 'transcricao_nao_comungante';
        avisos.push(`${TIPOS[tipo].rotulo}: ${perm?.motivo ?? 'não permitida'} — registrada como transcrição`);
        tipo = alternativo;
      }
      if (tipo === 'transcricao_nao_comungante' && anos != null && anos >= 18) avisos.push('Maior de 18 no rol de não comungantes: o Rol vai apontar a pendência de maioridade (CI art. 24 c)');
      admissao = { tipo, data, igreja_relacionada: igreja && TIPOS[tipo].campos?.includes('igreja_relacionada') ? igreja : null };
    }

    // ---- duplicados (no banco e na própria planilha)
    let duplicado = null;
    if (!erros.length) {
      const chave = `${normalizarNome(p.nome)}|${p.nascimento ?? ''}`;
      if (vistos.has(chave)) duplicado = { naPlanilha: true, linha: vistos.get(chave) };
      else {
        vistos.set(chave, numero);
        const cand = candidatos(c, p, 1, existentes)[0];
        if (cand && cand.pontos >= SUGERIR_DUPLICADO) duplicado = { id: cand.id, nome: cand.nome, motivos: cand.motivos };
      }
    }

    // Validação final com as mesmas regras do cadastro manual.
    let pessoa = null;
    if (!erros.length) {
      try {
        const { conjuge_nome: _c, ...resto } = p;
        pessoa = validarPessoa(resto);
      } catch (e) {
        erros.push(e.message);
      }
    }
    const status = erros.length ? 'erro' : duplicado ? 'duplicado' : avisos.length ? 'aviso' : 'ok';
    return { linha: numero, nome: p.nome || '(sem nome)', status, erros, avisos, situacao, admissao, duplicado, pessoa, familia: { conjuge: p.conjuge_nome, pai: p.pai_nome, mae: p.mae_nome } };
  });
}

export function previa(c, token, mapa, opcoes) {
  const linhas = prepararLinhas(c, token, mapa, opcoes);
  const conta = (s) => linhas.filter((l) => l.status === s).length;
  return {
    total: linhas.length,
    ok: conta('ok'),
    avisos: conta('aviso'),
    duplicados: conta('duplicado'),
    erros: conta('erro'),
    porSituacao: {
      comungante: linhas.filter((l) => l.status !== 'erro' && l.situacao === 'comungante').length,
      nao_comungante: linhas.filter((l) => l.status !== 'erro' && l.situacao === 'nao_comungante').length,
      sem_vinculo: linhas.filter((l) => l.status !== 'erro' && l.situacao === 'sem_vinculo').length,
    },
    linhas: linhas.map(({ pessoa, familia: _f, ...l }) => ({ ...l, nascimento: pessoa?.nascimento ?? null, tipoRotulo: l.admissao ? TIPOS[l.admissao.tipo].rotulo : null })),
  };
}

const ROTULO_ORIGEM = 'importacao';

/** Grava a importação. Retorna o relatório. */
export function aplicar(c, token, mapa, opcoes = {}) {
  const linhas = prepararLinhas(c, token, mapa, opcoes);
  const duplicados = ['pular', 'completar', 'importar'].includes(opcoes.duplicados) ? opcoes.duplicados : 'pular';
  const nomeArquivo = sessoes.get(token)?.arquivo ?? 'planilha';
  const relatorio = { criados: 0, completados: 0, pulados: 0, erros: [], familia: 0, recebidos: { comungante: 0, nao_comungante: 0, sem_vinculo: 0 } };
  const importados = []; // { id, linha }

  for (const l of linhas) {
    if (l.status === 'erro') {
      relatorio.erros.push({ linha: l.linha, nome: l.nome, mensagem: l.erros.join('; ') });
      continue;
    }
    if (l.duplicado) {
      if (l.duplicado.naPlanilha || duplicados === 'pular') {
        relatorio.pulados++;
        continue;
      }
      if (duplicados === 'completar') {
        const atual = c.prepare('SELECT * FROM pessoas WHERE id = ?').get(l.duplicado.id);
        const vazios = Object.fromEntries(Object.entries(l.pessoa).filter(([k, v]) => k !== 'nome' && CAMPOS_PESSOA.includes(k) && v != null && (atual[k] == null || atual[k] === '')));
        atualizarPessoa(c, l.duplicado.id, vazios);
        relatorio.completados++;
        importados.push({ id: l.duplicado.id, l });
        continue;
      }
    }
    const nota = `Importado da planilha “${nomeArquivo}” (linha ${l.linha}) em ${new Date().toLocaleDateString('pt-BR')}.`;
    const id = inserirPessoa(c, { ...l.pessoa, observacoes: [l.pessoa.observacoes, nota].filter(Boolean).join('\n') }, { origem: ROTULO_ORIGEM });
    if (l.admissao) {
      c.prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, igreja_relacionada, observacao) VALUES (?, ?, ?, ?, ?)`)
        .run(id, l.admissao.tipo, l.admissao.data, l.admissao.igreja_relacionada, 'Importação de planilha');
    }
    relatorio.criados++;
    relatorio.recebidos[l.situacao]++;
    importados.push({ id, l });
  }

  // Família: liga pelo nome quando a pessoa citada está cadastrada (de preferência na mesma planilha).
  const porNome = new Map();
  for (const p of c.prepare('SELECT id, nome FROM pessoas').all()) {
    const n = normalizarNome(p.nome);
    porNome.set(n, porNome.has(n) ? null : p.id); // nome repetido = ambíguo, não liga
  }
  const daPlanilha = new Map(importados.map(({ id, l }) => [normalizarNome(l.nome), id]));
  const acharId = (nome) => {
    const n = normalizarNome(nome);
    return n ? daPlanilha.get(n) ?? porNome.get(n) ?? null : null;
  };
  for (const { id, l } of importados) {
    const fam = {};
    const conj = acharId(l.familia.conjuge);
    if (conj && conj !== id) fam.conjuge = { id: conj };
    else if (l.familia.conjuge) c.prepare('UPDATE pessoas SET conjuge_nome = COALESCE(conjuge_nome, ?) WHERE id = ?').run(l.familia.conjuge, id);
    for (const lado of ['pai', 'mae']) {
      const pid = acharId(l.familia[lado]);
      if (pid && pid !== id) fam[lado] = { id: pid };
    }
    if (Object.keys(fam).length) {
      aplicarFamilia(c, id, fam);
      relatorio.familia += Object.keys(fam).length;
    }
  }
  sessoes.delete(token);
  return relatorio;
}
