// Catálogo de movimentações eclesiásticas, fundamentado no Manual Presbiteriano.
// CI = Constituição da IPB · CD = Código de Disciplina · EST = Modelo de Estatuto – Igreja Local
//
// grupo:   admissao | demissao | transferencia | disciplina | situacao | correcao
// efeito:  como o evento altera o estado derivado (ver situacao.js)
// campos:  campos extras pedidos no formulário

export const TIPOS = {
  // ---------- Admissão de membros comungantes (CI art. 16) ----------
  profissao_fe: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Profissão de fé',
    descricao: 'De quem foi batizado na infância. Para membro não comungante, encerra o rol de menores (CI art. 24 d).',
    base: 'CI art. 16 a', campos: [],
  },
  profissao_fe_batismo: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Profissão de fé e batismo',
    base: 'CI art. 16 b', campos: [],
  },
  carta_recebida: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Carta de transferência (recebida)',
    descricao: 'A carta só é válida por seis meses da expedição.',
    base: 'CI art. 16 c; art. 21', campos: ['igreja_relacionada', 'data_documento'],
    obrigatorios: ['igreja_relacionada'],
  },
  jurisdicao_pedido: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Jurisdição a pedido',
    descricao: 'De quem vem de outra comunidade evangélica; pedido por escrito, com razões (CI art. 20).',
    base: 'CI art. 16 d; art. 20', campos: ['igreja_relacionada'],
  },
  jurisdicao_ex_officio: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Jurisdição ex officio',
    descricao: 'Somente sobre membro de comunidade presbiteriana, após um ano de residência/frequência.',
    base: 'CI art. 16 e; art. 22 §2', campos: ['igreja_relacionada'],
  },
  restauracao: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Restauração',
    descricao: 'Dos que foram afastados ou excluídos dos privilégios e direitos da igreja, mediante prova de arrependimento.',
    base: 'CI art. 16 f; CD art. 134', campos: [],
  },
  designacao_presbiterio: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Designação do Presbitério',
    descricao: 'Ministro despojado por exoneração, designado a esta igreja.',
    base: 'CI art. 16 g; art. 48 §1', campos: [],
  },

  // ---------- Admissão de membros não comungantes (CI art. 17) ----------
  batismo_infancia: {
    grupo: 'admissao', rol: 'nao_comungante', rotulo: 'Batismo na infância',
    base: 'CI art. 17 a', campos: [],
  },
  transferencia_pais: {
    grupo: 'admissao', rol: 'nao_comungante', rotulo: 'Transferência dos pais/responsáveis',
    base: 'CI art. 17 b', campos: ['igreja_relacionada'],
  },
  jurisdicao_pais: {
    grupo: 'admissao', rol: 'nao_comungante', rotulo: 'Jurisdição assumida sobre os pais',
    base: 'CI art. 17 c', campos: ['igreja_relacionada'],
  },

  // ---------- Implantação do Rol ----------
  // Membros que JÁ estavam arrolados antes do sistema (livro de rol, planilha). Não é uma forma
  // de recepção da Constituição: só transcreve o registro anterior e não entra na estatística
  // de recepções do ano. Quando a forma e a data reais são conhecidas, use o tipo próprio.
  transcricao_comungante: {
    grupo: 'admissao', rol: 'comungante', rotulo: 'Transcrição do rol anterior (comungante)',
    descricao: 'Já era membro comungante antes da implantação do Rol (livro de rol ou planilha anterior). Não conta como recepção na estatística.',
    base: 'Registro anterior', campos: [], transcricao: true, estatistica: false,
  },
  transcricao_nao_comungante: {
    grupo: 'admissao', rol: 'nao_comungante', rotulo: 'Transcrição do rol anterior (não comungante)',
    descricao: 'Já era membro não comungante antes da implantação do Rol. Não conta como recepção na estatística.',
    base: 'Registro anterior', campos: [], transcricao: true, estatistica: false,
  },

  // ---------- Transferência (CI art. 18–22) ----------
  carta_expedida: {
    grupo: 'transferencia', rotulo: 'Carta de transferência expedida',
    descricao: 'O membro continua sob jurisdição desta igreja até a transferência se tornar efetiva (CI art. 22). Vedada a quem está sob processo (CI art. 23 §1).',
    base: 'CI art. 18 a; 19; 21; 22', campos: ['igreja_relacionada'], obrigatorios: ['igreja_relacionada'],
  },
  carta_devolvida: {
    grupo: 'transferencia', rotulo: 'Carta devolvida / não efetivada',
    descricao: 'A igreja de destino recusou ou a carta perdeu a validade. O membro permanece no rol.',
    base: 'CI art. 22 §1', campos: [],
  },

  // ---------- Demissão (CI art. 23 e 24) ----------
  transferencia_efetivada: {
    grupo: 'demissao', rotulo: 'Transferência efetivada',
    descricao: 'Recebida a comunicação da igreja de destino (CI art. 22 §3).',
    base: 'CI art. 23 d; 24 a', campos: ['igreja_relacionada'],
  },
  jurisdicao_outra_igreja: {
    grupo: 'demissao', rotulo: 'Jurisdição assumida por outra igreja',
    base: 'CI art. 23 e', campos: ['igreja_relacionada'],
  },
  exclusao_pedido: {
    grupo: 'demissao', rotulo: 'Exclusão a pedido',
    descricao: 'Vedada a quem está sob processo (CI art. 23 §1).',
    base: 'CI art. 23 b; art. 15', campos: [],
  },
  exclusao_ausencia: {
    grupo: 'demissao', rotulo: 'Exclusão por ausência',
    descricao: 'Paradeiro ignorado: rol separado após um ano; exclusão se não encontrado dois anos após esse prazo.',
    base: 'CI art. 23 c; §2', campos: [],
  },
  falecimento: {
    grupo: 'demissao', rotulo: 'Falecimento',
    base: 'CI art. 23 f; 24 f', campos: [],
  },
  ordenacao_ministro: {
    grupo: 'demissao', rotulo: 'Ordenação ao ministério',
    descricao: 'O nome passa ao rol do Presbitério.',
    base: 'CI art. 23 §3', campos: ['igreja_relacionada'],
  },
  maioridade: {
    grupo: 'demissao', rotulo: 'Demissão por maioridade (18 anos)',
    descricao: 'Membro não comungante que atingiu 18 anos sem profissão de fé.',
    base: 'CI art. 24 c', campos: [],
  },
  solicitacao_pais: {
    grupo: 'demissao', rotulo: 'A pedido dos pais/responsáveis',
    descricao: 'Pais que aderiram a outra comunidade religiosa, a juízo do Conselho.',
    base: 'CI art. 24 e', campos: [],
  },

  // ---------- Disciplina (CD art. 9; EST art. 48–50) ----------
  processo_instaurado: {
    grupo: 'disciplina', rotulo: 'Processo disciplinar instaurado',
    descricao: 'Enquanto durar o processo não se concede carta nem se aceita exclusão a pedido.',
    base: 'CI art. 23 §1; EST art. 49', campos: [],
  },
  afastamento_preventivo: {
    grupo: 'disciplina', rotulo: 'Afastamento preventivo',
    descricao: 'Fatos graves e notórios, a juízo do Concílio, até apuração definitiva.',
    base: 'EST art. 48 parágrafo único', campos: [],
  },
  processo_encerrado: {
    grupo: 'disciplina', rotulo: 'Processo encerrado sem pena',
    descricao: 'Absolvição ou arquivamento; desfaz afastamento preventivo.',
    base: 'CD', campos: [],
  },
  admoestacao: {
    grupo: 'disciplina', rotulo: 'Admoestação',
    descricao: 'Chamar à ordem, de modo reservado. Não retira da comunhão.',
    base: 'CD art. 9 a', campos: [],
  },
  afastamento: {
    grupo: 'disciplina', rotulo: 'Afastamento da comunhão',
    descricao: 'Impede a comunhão (e o ofício, se oficial). Membro afastado não participa da Assembleia (EST art. 50 §2).',
    base: 'CD art. 9 b', campos: ['data_fim'],
  },
  exclusao_disciplina: {
    grupo: 'demissao', rotulo: 'Exclusão por disciplina',
    descricao: 'Somente quando o faltoso se mostra incorrigível e contumaz.',
    base: 'CD art. 9 c; CI art. 23 a', campos: [], disciplinar: true,
  },
  deposicao: {
    grupo: 'disciplina', rotulo: 'Deposição de ofício',
    descricao: 'Destituição de presbítero ou diácono. Encerra o mandato em curso; só volta ao cargo se novamente eleito (CD art. 134 c).',
    base: 'CD art. 9 d', campos: [],
  },

  // ---------- Situação (CI art. 23 §2) ----------
  rol_separado: {
    grupo: 'situacao', rotulo: 'Inscrição em rol separado',
    descricao: 'Paradeiro ignorado durante um ano.',
    base: 'CI art. 23 §2', campos: [],
  },
  retorno_rol_separado: {
    grupo: 'situacao', rotulo: 'Retorno do rol separado',
    descricao: 'Membro reencontrado; volta ao rol regular.',
    base: 'CI art. 23 §2', campos: [],
  },

  // ---------- Correção ----------
  retificacao: {
    grupo: 'correcao', rotulo: 'Retificação de lançamento',
    descricao: 'Anula um lançamento anterior feito por engano, preservando-o no histórico.',
    base: '—', campos: [],
  },
};

export const SITUACOES = {
  plena_comunhao: { rotulo: 'Em plena comunhão', tom: 'ok' },
  sob_processo: { rotulo: 'Sob processo disciplinar', tom: 'alerta' },
  afastado: { rotulo: 'Afastado da comunhão', tom: 'perigo' },
  rol_separado: { rotulo: 'Rol separado', tom: 'neutro' },
  transferido: { rotulo: 'Transferido', tom: 'neutro' },
  excluido: { rotulo: 'Excluído', tom: 'neutro' },
  falecido: { rotulo: 'Falecido', tom: 'neutro' },
  desligado: { rotulo: 'Desligado', tom: 'neutro' },
  nao_membro: { rotulo: 'Sem vínculo', tom: 'neutro' },
};

export const FUNCOES = {
  pastor_efetivo: { rotulo: 'Pastor Efetivo (eleito)', oficio: 'ministro', anosPadrao: 5, base: 'CI art. 33 §1; 34 a' },
  pastor_designado: { rotulo: 'Pastor Efetivo (designado)', oficio: 'ministro', anosPadrao: null, base: 'CI art. 34 b; EST art. 24 §2' },
  pastor_auxiliar: { rotulo: 'Pastor Auxiliar', oficio: 'ministro', anosPadrao: 1, base: 'CI art. 33 §2; 34 c' },
  pastor_evangelista: { rotulo: 'Pastor Evangelista', oficio: 'ministro', anosPadrao: null, base: 'CI art. 33 §3; 34 d' },
  presbitero: { rotulo: 'Presbítero Regente', oficio: 'presbitero', anosPadrao: 5, base: 'CI art. 50; 54' },
  diacono: { rotulo: 'Diácono', oficio: 'diacono', anosPadrao: 5, base: 'CI art. 53; 54' },
};

export const CARGOS_ORGAO = {
  conselho: {
    rotulo: 'Conselho da Igreja',
    cargos: ['Presidente', 'Vice-Presidente', 'Secretário', 'Secretário Adjunto', 'Tesoureiro', 'Tesoureiro Substituto'],
    base: 'EST art. 27–28 (mandato anual)',
  },
  junta_diaconal: {
    rotulo: 'Junta Diaconal',
    cargos: ['Presidente', 'Vice-Presidente', 'Secretário', 'Tesoureiro', 'Conselheiro'],
    base: 'Regimento da Junta Diaconal art. 6–7, 30 (mandato anual)',
  },
  administracao_civil: {
    rotulo: 'Administração Civil / Mesa Administrativa',
    cargos: ['Presidente', 'Vice-Presidente', 'Secretário', 'Tesoureiro', 'Membro'],
    base: 'CI art. 8 §§1–2; EST art. 36–37',
  },
};

export const MATERIAS_ASSEMBLEIA = {
  relatorios: { rotulo: 'Relatórios e contas do ano anterior / orçamento', tipo: 'ordinaria', civil: false, base: 'EST art. 17 IV; 18' },
  secretario_atas: { rotulo: 'Eleição do secretário de atas', tipo: 'ordinaria', civil: false, eleicao: 'cargo', base: 'EST art. 18' },
  eleicao_pastor: { rotulo: 'Eleição de Pastor', tipo: 'extraordinaria', civil: false, base: 'CI art. 9 §1 a; EST art. 17 I' },
  eleicao_presbitero: { rotulo: 'Eleição de Presbíteros', tipo: 'extraordinaria', civil: false, eleicao: 'presbitero', base: 'CI art. 9 §1 a; 13; 25 §2' },
  eleicao_diacono: { rotulo: 'Eleição de Diáconos', tipo: 'extraordinaria', civil: false, eleicao: 'diacono', base: 'CI art. 9 §1 a; 13; 25 §2' },
  exoneracao: { rotulo: 'Exoneração de oficiais', tipo: 'extraordinaria', civil: false, base: 'CI art. 9 §1 b' },
  estatuto: { rotulo: 'Estatuto / pessoa jurídica', tipo: 'extraordinaria', civil: true, base: 'CI art. 9 §1 c; §2' },
  orcamentaria: { rotulo: 'Questões orçamentárias e administrativas', tipo: 'extraordinaria', civil: true, base: 'CI art. 9 §1 e; §2' },
  imoveis: { rotulo: 'Imóveis, doações e legados', tipo: 'extraordinaria', civil: true, base: 'CI art. 9 §1 f; §2' },
  emeritos: { rotulo: 'Títulos de Emérito', tipo: 'extraordinaria', civil: false, base: 'CI art. 9 §1 g; 44; 57' },
};

const BODAS = {
  1: 'Papel', 2: 'Algodão', 3: 'Couro', 4: 'Flores e frutas', 5: 'Madeira', 6: 'Açúcar',
  7: 'Lã', 8: 'Barro', 9: 'Cerâmica', 10: 'Estanho', 11: 'Aço', 12: 'Seda', 13: 'Renda',
  14: 'Marfim', 15: 'Cristal', 16: 'Safira', 17: 'Rosa', 18: 'Turquesa', 19: 'Cretone',
  20: 'Porcelana', 21: 'Zircão', 22: 'Louça', 23: 'Palha', 24: 'Opala', 25: 'Prata',
  26: 'Alexandrita', 27: 'Crisopázio', 28: 'Hematita', 29: 'Erva', 30: 'Pérola',
  31: 'Nácar', 32: 'Pinho', 33: 'Crizo', 34: 'Oliveira', 35: 'Coral', 36: 'Cedro',
  37: 'Aventurina', 38: 'Carvalho', 39: 'Mármore', 40: 'Esmeralda', 45: 'Rubi',
  50: 'Ouro', 55: 'Ametista', 60: 'Diamante', 65: 'Platina', 70: 'Vinho', 75: 'Brilhante',
};
export function nomeBodas(anos) {
  return BODAS[anos] ?? null;
}
