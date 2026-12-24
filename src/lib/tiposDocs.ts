// Tipos das cartas/certidões, atas e funções da igreja.

/** Formato das atas de um livro (uniforme no livro — Regulamento de Atas, art. 6º §7º, II). */
export interface FormatoAta {
  redacao: 'corrida' | 'secoes';
  destaques: boolean;
  linhas: boolean;
  fonte: 'times' | 'arial';
  assinatura: 'bloco' | 'linha';
  resolucoes: 'assunto' | 'final';
}
export const FORMATO_CLASSICO: FormatoAta = { redacao: 'corrida', destaques: false, linhas: false, fonte: 'times', assinatura: 'bloco', resolucoes: 'assunto' };
export const FORMATO_CONCILIO: FormatoAta = { redacao: 'secoes', destaques: true, linhas: true, fonte: 'arial', assinatura: 'linha', resolucoes: 'assunto' };

export interface Livro {
  formato: FormatoAta;
  /** Atas e autos já lavrados neste livro. */
  lavradas: number;
  id: number;
  tipo: 'conselho' | 'disciplinar';
  numero: number;
  abertura: string;
  encerramento: string | null;
  folhas: number;
  presidente: string | null;
  local: string | null;
  folha_inicial: number;
  rotulo: string;
  folhasUsadas: number;
  proximaFolha: number;
  restantes: number;
  atas: number;
  rascunhos: number;
  aberto: boolean;
}

export interface MembroConselho {
  pessoa_id: number | null;
  nome: string;
  titulo?: string;
  funcao: string;
}

export interface Presenca {
  pessoa_id?: number | null;
  nome: string;
  funcao: string;
  presente?: boolean;
}

export interface ItemAta {
  /** 'expediente': documento recebido (Doc. nº …). */
  secao: 'expediente' | 'internos' | 'externos';
  /** Expediente: de quem veio o documento. */
  origem?: string;
  /** Expediente: documento recebido registrado em Ofícios e documentos. */
  documento_id?: number;
  votacao?: { modo: '' | 'unanime' | 'maioria' | 'votos'; favor?: number; contra?: number; abstencao?: number };
  titulo: string;
  /** Assunto tratado: o que foi apresentado e discutido. */
  texto: string;
  /** O que o Conselho resolveu sobre o assunto. */
  resolucao?: string;
}

export interface DadosAta {
  presidente?: { nome: string };
  secretario?: { nome: string; modo?: 'efetivo' | 'presidente_secretario' | 'ad_hoc' };
  presentes?: Presenca[];
  ausentes?: { nome: string; justificativa?: string }[];
  quorum?: boolean;
  oracao_inicial?: string;
  devocional?: string;
  /** Reunião por videoconferência: nome da plataforma. */
  plataforma?: string;
  /** Visitantes e convidados cuja presença se registra. */
  visitantes?: string;
  ata_anterior?: { situacao: 'aprovada' | 'aprovada_emendas' | 'adiada' | 'primeira'; numero?: number; observacao?: string };
  itens?: ItemAta[];
  oracao_final?: string;
  // autos
  tipo_auto?: string;
  correcao?: string;
}

export interface Ata {
  id: number;
  livro_id: number;
  tipo: 'ordinaria' | 'extraordinaria' | 'auto';
  numero: number | null;
  ata_ref_id: number | null;
  data: string;
  hora_inicio: string | null;
  hora_fim: string | null;
  local: string | null;
  dados: DadosAta;
  texto: string | null;
  notas: string[];
  status: 'rascunho' | 'lavrada';
  folha_inicial: number | null;
  folhas: number | null;
  lavrada_em: string | null;
  aprovada_em: string | null;
  formato: FormatoAta;
  livro: Livro;
  movimentacoes: { id: number; tipo: string; data: string; nome: string; rotulo: string }[];
  referencia: { id: number; numero: number; data: string } | null;
  autos: { id: number; data: string; status: string; folha_inicial: number | null }[];
}

export interface AtaResumo {
  id: number;
  livro_id: number;
  tipo: Ata['tipo'];
  numero: number | null;
  ata_ref_id: number | null;
  ref_numero: number | null;
  data: string;
  hora_inicio: string | null;
  status: Ata['status'];
  folha_inicial: number | null;
  folhas: number | null;
  aprovada_em: string | null;
  lavrada_em: string | null;
  livro_tipo: Livro['tipo'];
  livro_numero: number;
}

export interface SugestaoMov {
  id: number;
  data: string;
  tipo: string;
  rotulo: string;
  grupo: string;
  nome: string;
  frase: string;
  jaEmAta: boolean;
}

export interface ContextoAta {
  proximoNumero: number;
  conselho: { pastores: MembroConselho[]; presbiteros: MembroConselho[]; presidente: { pessoa_id: number | null; nome: string } | null; secretario: { pessoa_id: number | null; nome: string } | null };
  ataAnterior: { id: number; numero: number; data: string; status: string } | null;
  desde: string | null;
  sugestoes: { movimentacoes: SugestaoMov[]; relatorio: string | null };
}

export interface Modelo {
  id: number | string;
  categoria: 'documento' | 'ata';
  tipo: string;
  nome: string;
  corpo: string;
  padrao: boolean;
  embutido: boolean;
}

export interface DocumentoResumo {
  id: number;
  tipo: string;
  numero: number;
  ano: number;
  pessoa_id: number;
  titulo: string;
  emitido_em: string;
  cancelado_em: string | null;
  pessoa_nome: string;
  rotulo: string;
  sigla: string;
  destino: string | null;
}

export interface Documento {
  id: number;
  tipo: string;
  numero: number;
  ano: number;
  pessoa_id: number;
  pessoa_nome: string;
  titulo: string;
  corpo: string;
  dados: { data: string; destino?: string | null; assinantes?: { presidente?: string; secretario?: string } };
  emitido_em: string;
  cancelado_em: string | null;
  motivo_cancelamento: string | null;
  movimentacao_id: number | null;
  rotulo: string;
  sigla: string;
  igreja: { nome: string; cidade: string | null; uf: string | null; presbiterio: string | null; sinodo: string | null; endereco: string | null };
}

export interface PreviaDocumento {
  tipo: string;
  titulo: string;
  rotulo: string;
  pessoa: { id: number; nome: string };
  modelo: { id: number | string; nome: string };
  corpo: string;
  faltando: string[];
  avisos: string[];
  ano: number;
  numeroPrevisto: number;
  sigla: string;
  dados: { data: string; destino: string | null; dependentes: number[]; assinantes: { presidente: string; secretario: string } };
  registraMovimentacao: string | null;
}

export interface TipoDocumento {
  rotulo: string;
  titulo: string;
  sigla: string;
  pedeDestino?: boolean;
  registraMovimentacao?: string;
  descricao?: string;
}

export interface Grupo {
  id: number;
  tipo: string;
  nome: string;
  sigla: string | null;
  descricao: string | null;
  idade_min: number | null;
  idade_max: number | null;
  genero: 'M' | 'F' | null;
  mandato_meses: number | null;
  ativo: boolean;
  participantes: number;
  diretoria: { funcao: string; nome: string; fim: string | null }[];
  mandatosVencidos: number;
}

export interface Participacao {
  id: number;
  grupo_id: number;
  pessoa_id: number | null;
  nome_livre: string | null;
  nome: string;
  funcao: string;
  inicio: string | null;
  fim: string | null;
  ata_referencia: string | null;
  observacoes: string | null;
  idade: number | null;
  ativa: boolean;
  vencido: boolean;
  aviso: boolean;
  cargo: boolean;
}

export interface GrupoDetalhe extends Omit<Grupo, 'participantes' | 'diretoria' | 'mandatosVencidos'> {
  funcoes: string[];
  participacoes: Participacao[];
  sugestoes: { id: number; nome: string; idade: number | null; noRol: boolean }[];
}

export interface FuncaoPessoa {
  id: number;
  grupo_id: number;
  grupo: string;
  sigla: string | null;
  tipo: string;
  funcao: string;
  inicio: string | null;
  fim: string | null;
  ativa: boolean;
}
