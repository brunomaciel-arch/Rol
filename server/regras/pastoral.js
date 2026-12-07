// Área pastoral — funções e atribuições do ministro segundo o Manual Presbiteriano.
// CI = Constituição · PL = Princípios de Liturgia · EST = Modelo de Estatuto – Igreja Local

import { diffDias, somarAnos, partes } from './datas.js';

/** Atribuições do ministro, agrupando os tipos de ato. */
export const ATRIBUICOES = {
  palavra: {
    rotulo: 'Ministério da Palavra',
    resumo: 'Dedicar-se especialmente à pregação da Palavra e apascentar o rebanho na doutrina cristã.',
    base: 'CI art. 30; 36 b',
  },
  sacramentos: {
    rotulo: 'Sacramentos',
    resumo: 'Administrar o batismo e a Ceia do Senhor — função privativa do ministro.',
    base: 'CI art. 31 a; PL cap. V–VII',
  },
  culto: {
    rotulo: 'Culto e atos solenes',
    resumo: 'Invocar a bênção apostólica, orientar a liturgia, celebrar casamentos e oficiar funerais.',
    base: 'CI art. 31 b–d; PL cap. III, VIII, X–XI',
  },
  assistencia: {
    rotulo: 'Assistência pastoral',
    resumo: 'Orar com o rebanho e por ele, visitar, consolar e cuidar dos necessitados, aflitos, enfermos e desviados.',
    base: 'CI art. 36 a, e, f; PL cap. IX',
  },
  formacao: {
    rotulo: 'Ensino e formação',
    resumo: 'Instruir os neófitos e dedicar atenção à infância e à mocidade.',
    base: 'CI art. 36 f',
  },
  governo: {
    rotulo: 'Governo e concílios',
    resumo: 'Orientar e superintender as atividades da igreja, exercer o governo com os presbíteros e participar dos concílios.',
    base: 'CI art. 36 d, g; 38; 59–62',
  },
  capelania: {
    rotulo: 'Capelania',
    resumo: 'Superintendência espiritual dos que forem confiados ao ministro em escolas, hospitais e corporações militares ou policiais.',
    base: 'CI art. 36 f; 37',
  },
  outros: {
    rotulo: 'Outras atividades',
    resumo: 'Evangelização e obras de interesse eclesiástico.',
    base: 'CI art. 2; 37',
  },
};

// campos: quais campos extras o formulário mostra.
//   texto_biblico · quantidade · pessoa (membro do rol) · pessoas (texto livre) · local
export const TIPOS_ATO = {
  // Palavra
  pregacao: {
    atribuicao: 'palavra', rotulo: 'Pregação', base: 'CI art. 30; PL art. 8', campos: ['texto_biblico', 'local'],
    combinavel: 'culto', combinarRotulo: 'Também dirigi o culto (direção de culto público)',
  },
  estudo_biblico: { atribuicao: 'palavra', rotulo: 'Estudo bíblico', base: 'CI art. 36 b', campos: ['texto_biblico', 'local', 'quantidade'], quantidade: 'Presentes' },
  escola_dominical: { atribuicao: 'palavra', rotulo: 'Aula na Escola Dominical', base: 'CI art. 36 b', campos: ['texto_biblico', 'quantidade'], quantidade: 'Alunos' },

  // Sacramentos
  batismo_infantil: { atribuicao: 'sacramentos', rotulo: 'Batismo de criança', base: 'CI art. 31 a; PL art. 11', campos: ['pessoa', 'pessoas', 'quantidade'], quantidade: 'Crianças batizadas' },
  profissao_fe: { atribuicao: 'sacramentos', rotulo: 'Profissão de fé (e batismo)', base: 'CI art. 31 a; PL art. 12', campos: ['pessoa', 'pessoas', 'quantidade'], quantidade: 'Professos' },
  santa_ceia: { atribuicao: 'sacramentos', rotulo: 'Ministração da Ceia do Senhor', base: 'CI art. 31 a; PL art. 13–16', campos: ['local', 'quantidade'], quantidade: 'Participantes' },
  ceia_enfermo: { atribuicao: 'sacramentos', rotulo: 'Ceia a enfermo / em casa', base: 'CI art. 31 a; PL art. 13', campos: ['pessoa', 'pessoas', 'local'] },

  // Culto e atos solenes
  culto: {
    atribuicao: 'culto', rotulo: 'Direção de culto público', base: 'CI art. 31 b, d; PL art. 7–8', campos: ['local', 'quantidade'], quantidade: 'Presentes',
    combinavel: 'pregacao', combinarRotulo: 'Também preguei neste culto',
  },
  casamento: { atribuicao: 'culto', rotulo: 'Casamento religioso com efeito civil', base: 'CI art. 31 c; PL art. 20', campos: ['pessoas', 'local'] },
  bencao_matrimonial: { atribuicao: 'culto', rotulo: 'Bênção matrimonial', base: 'PL art. 18–19', campos: ['pessoas', 'local'] },
  funeral: { atribuicao: 'culto', rotulo: 'Ofício fúnebre', base: 'PL art. 22–23', campos: ['pessoa', 'pessoas', 'local'] },
  jejum_acao_gracas: { atribuicao: 'culto', rotulo: 'Jejum ou ações de graças', base: 'PL art. 24–25', campos: ['local'] },
  culto_domestico: { atribuicao: 'culto', rotulo: 'Culto doméstico / em lar', base: 'PL art. 10', campos: ['pessoa', 'pessoas', 'local'] },

  // Assistência pastoral
  visita: { atribuicao: 'assistencia', rotulo: 'Visita pastoral', base: 'CI art. 36 a, e', campos: ['pessoa', 'pessoas', 'local'] },
  visita_enfermo: { atribuicao: 'assistencia', rotulo: 'Visita a enfermo', base: 'CI art. 36 f; PL art. 21', campos: ['pessoa', 'pessoas', 'local'] },
  aconselhamento: { atribuicao: 'assistencia', rotulo: 'Aconselhamento pastoral', base: 'CI art. 36 e', campos: ['pessoa', 'pessoas'] },
  visita_afastado: { atribuicao: 'assistencia', rotulo: 'Visita a afastado / desviado', base: 'CI art. 36 f', campos: ['pessoa', 'pessoas', 'local'] },
  assistencia_necessitados: { atribuicao: 'assistencia', rotulo: 'Assistência a necessitados e aflitos', base: 'CI art. 36 f', campos: ['pessoa', 'pessoas'] },

  // Ensino e formação
  catecumenos: { atribuicao: 'formacao', rotulo: 'Classe de catecúmenos (neófitos)', base: 'CI art. 36 f; PL art. 12', campos: ['quantidade'], quantidade: 'Catecúmenos' },
  infancia: { atribuicao: 'formacao', rotulo: 'Trabalho com a infância', base: 'CI art. 36 f', campos: ['local', 'quantidade'], quantidade: 'Crianças' },
  mocidade: { atribuicao: 'formacao', rotulo: 'Trabalho com adolescentes e jovens', base: 'CI art. 36 f', campos: ['local', 'quantidade'], quantidade: 'Presentes' },
  formacao_oficiais: { atribuicao: 'formacao', rotulo: 'Formação de oficiais e líderes', base: 'CI art. 36 d', campos: ['quantidade'], quantidade: 'Participantes' },

  // Governo
  reuniao_concilio: {
    atribuicao: 'governo', rotulo: 'Reunião de concílio', base: 'CI art. 59–62; 36 g; 38', campos: ['subtipo', 'local'],
    subtipoRotulo: 'Concílio',
    subtipos: {
      conselho: 'Conselho da igreja',
      presbiterio: 'Presbitério',
      sinodo: 'Sínodo',
      supremo_concilio: 'Supremo Concílio',
    },
  },
  assembleia: { atribuicao: 'governo', rotulo: 'Assembleia Geral (presidência)', base: 'CI art. 10; EST art. 22', campos: ['quantidade'], quantidade: 'Presentes' },
  ordenacao_oficiais: { atribuicao: 'governo', rotulo: 'Ordenação e investidura de oficiais', base: 'PL art. 26–30', campos: ['pessoa', 'pessoas'] },
  supervisao: { atribuicao: 'governo', rotulo: 'Supervisão de departamentos e atividades', base: 'CI art. 36 d; EST art. 30 X', campos: ['local'] },

  // Capelania
  capelania: {
    atribuicao: 'capelania', rotulo: 'Capelania', base: 'CI art. 36 f; 37', campos: ['subtipo', 'local', 'pessoas', 'quantidade'], quantidade: 'Atendidos',
    subtipoRotulo: 'Modalidade',
    subtipos: {
      escolar: 'Escolar',
      hospitalar: 'Hospitalar',
      militar: 'Militar',
      policial: 'Policial',
    },
  },

  // Outros
  evangelizacao: { atribuicao: 'outros', rotulo: 'Evangelização / missões', base: 'CI art. 2', campos: ['local', 'quantidade'], quantidade: 'Alcançados' },
  outro: { atribuicao: 'outros', rotulo: 'Outra atividade', base: 'CI art. 37', campos: ['local', 'pessoas'] },
};

export const TIPOS_LICENCA = {
  ferias: { rotulo: 'Férias', base: 'CI art. 40 — um mês por ano, seguido ou parcelado' },
  ausencia: { rotulo: 'Ausência do campo', base: 'CI art. 39 — até 10 dias: comunicar ao Vice-Presidente; acima: licença do Conselho' },
  licenca_saude: { rotulo: 'Licença para tratamento de saúde', base: 'CI art. 41 — vencimentos integrais até um ano' },
  licenca_interesse: { rotulo: 'Licença para interesses particulares', base: 'CI art. 42 — um ano, renovável por mais um' },
};

/** Duração em dias, contando início e fim. */
export function diasLicenca(l) {
  return diffDias(l.inicio, l.fim) + 1;
}

/** Alertas sobre férias e licenças (CI art. 39–42). */
export function alertasLicencas(licencas, ref) {
  const alertas = [];
  const ano = partes(ref).y;

  for (const l of licencas) {
    const dias = diasLicenca(l);
    if (l.tipo === 'ausencia' && dias > 10 && !l.autorizacao) {
      alertas.push({ nivel: 'alerta', texto: `Ausência de ${dias} dias a partir de ${l.inicio.split('-').reverse().join('/')} sem registro de licença do Conselho.`, base: 'CI art. 39' });
    }
  }

  // Férias: um mês por ano civil, seguido ou parceladamente.
  const feriasAno = licencas
    .filter((l) => l.tipo === 'ferias' && partes(l.inicio).y === ano)
    .reduce((a, l) => a + diasLicenca(l), 0);
  if (feriasAno > 31) {
    alertas.push({ nivel: 'info', texto: `${feriasAno} dias de férias registrados em ${ano}, acima de um mês.`, base: 'CI art. 40' });
  }

  // Licença para interesses particulares: máximo de dois anos (1 + 1 renovação).
  const interesse = licencas.filter((l) => l.tipo === 'licenca_interesse').sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  if (interesse.length) {
    const inicio = interesse[0].inicio;
    const ultimoFim = interesse[interesse.length - 1].fim;
    if (ultimoFim > somarAnos(inicio, 2)) {
      alertas.push({ nivel: 'perigo', texto: 'Licença para interesses particulares superior a dois anos: o ministro que não voltar à atividade é despojado sem censura.', base: 'CI art. 42' });
    }
  }

  const saude = licencas.filter((l) => l.tipo === 'licenca_saude').reduce((a, l) => a + diasLicenca(l), 0);
  if (saude > 365) {
    alertas.push({ nivel: 'info', texto: 'Licença de saúde acima de um ano: vencimentos podem ser reduzidos a juízo do Conselho (Pastor Efetivo) ou do Presbitério.', base: 'CI art. 41' });
  }

  return { alertas, feriasAno };
}

/** Rótulo de um ato, considerando concílio/modalidade e a união pregação + culto. */
export function rotuloAto(a) {
  const t = TIPOS_ATO[a.tipo];
  if (!t) return a.tipo;
  if (a.combinado && t.combinavel) return 'Pregação e direção de culto';
  if (t.subtipos?.[a.subtipo]) return `${t.rotulo} — ${t.subtipos[a.subtipo]}`;
  return t.rotulo;
}

/**
 * Desdobra um registro nos tipos que ele representa para fins de contagem:
 * um culto com pregação conta como "Pregação" e como "Direção de culto público".
 */
export function desdobrar(a) {
  const t = TIPOS_ATO[a.tipo];
  if (!t) return [];
  const base = { ...a };
  if (a.combinado && t.combinavel) {
    const culto = { ...base, tipo: 'culto' };
    const pregacao = { ...base, tipo: 'pregacao', quantidade: null }; // presentes contam uma vez, no culto
    return [pregacao, culto];
  }
  return [base];
}

/** Panorama: quantos atos por atribuição e quando foi o último. */
export function panorama(atos) {
  const r = Object.fromEntries(Object.keys(ATRIBUICOES).map((k) => [k, { total: 0, ultimo: null }]));
  for (const a of atos.flatMap(desdobrar)) {
    const at = TIPOS_ATO[a.tipo]?.atribuicao;
    if (!at) continue;
    r[at].total++;
    if (!r[at].ultimo || a.data > r[at].ultimo) r[at].ultimo = a.data;
  }
  return r;
}

/** Relatório consolidado por tipo (e concílio/modalidade) — CI art. 36 parágrafo único; art. 38. */
export function consolidar(atos) {
  const linhas = new Map();
  for (const a of atos.flatMap(desdobrar)) {
    const t = TIPOS_ATO[a.tipo];
    const chave = t.subtipos ? `${a.tipo}:${a.subtipo ?? ''}` : a.tipo;
    if (!linhas.has(chave)) {
      linhas.set(chave, {
        tipo: a.tipo,
        subtipo: t.subtipos ? a.subtipo ?? null : null,
        rotulo: t.subtipos?.[a.subtipo] ? `${t.rotulo} — ${t.subtipos[a.subtipo]}` : t.rotulo,
        quantidadeRotulo: t.quantidade || null,
        vezes: 0,
        quantidade: 0,
        combinados: 0,
      });
    }
    const l = linhas.get(chave);
    l.vezes++;
    l.quantidade += a.quantidade || 0;
    if (a.combinado) l.combinados++;
  }
  const ordemTipos = Object.keys(TIPOS_ATO);
  const ordemSub = (l) => (l.subtipo ? Object.keys(TIPOS_ATO[l.tipo].subtipos).indexOf(l.subtipo) : 0);
  return Object.entries(ATRIBUICOES)
    .map(([id, at]) => ({
      atribuicao: id,
      rotulo: at.rotulo,
      base: at.base,
      itens: [...linhas.values()]
        .filter((l) => TIPOS_ATO[l.tipo].atribuicao === id)
        .sort((x, y) => ordemTipos.indexOf(x.tipo) - ordemTipos.indexOf(y.tipo) || ordemSub(x) - ordemSub(y)),
    }))
    .filter((g) => g.itens.length);
}
