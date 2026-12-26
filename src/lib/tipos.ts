export type Rol = 'comungante' | 'nao_comungante';
export type Nivel = 'perigo' | 'alerta' | 'info';

export interface Alerta {
  nivel: Nivel;
  codigo?: string;
  texto: string;
  base: string;
  pessoa?: { id: number | null; nome: string } | null;
  oficial?: boolean;
}

export interface TipoMov {
  grupo: 'admissao' | 'demissao' | 'transferencia' | 'disciplina' | 'situacao' | 'correcao';
  rol?: Rol;
  rotulo: string;
  descricao?: string;
  base: string;
  campos: string[];
  obrigatorios?: string[];
}

export interface Catalogo {
  tipos: Record<string, TipoMov>;
  situacoes: Record<string, { rotulo: string; tom: string }>;
  funcoes: Record<string, { rotulo: string; oficio: string; anosPadrao: number | null; base: string }>;
  cargos: Record<string, { rotulo: string; cargos: string[]; base: string }>;
  materias: Record<string, { rotulo: string; tipo: 'ordinaria' | 'extraordinaria'; civil: boolean; base: string; eleicao?: string }>;
}

export interface MembroResumo {
  id: number;
  nome: string;
  nascimento: string | null;
  genero: 'M' | 'F' | null;
  telefone: string | null;
  email: string | null;
  congregacao: string | null;
  idade: number | null;
  rol: Rol | null;
  noRol: boolean;
  situacao: string;
  situacaoRotulo: string;
  dataAdmissao: string | null;
  demissao: { tipo: string; data: string; destino?: string } | null;
  cartaExpedida: { data: string; destino: string; validaAte: string } | null;
  alertas: number;
  cadastroAberto: boolean;
  origem: string | null;
}

export interface Pessoa {
  id: number;
  nome: string;
  nascimento: string | null;
  genero: 'M' | 'F' | null;
  estado_civil: string | null;
  data_casamento: string | null;
  conjuge_id: number | null;
  conjuge_nome: string | null;
  pai_nome: string | null;
  mae_nome: string | null;
  pai_id: number | null;
  mae_id: number | null;
  cadastro_aberto: boolean;
  citado_por: number | null;
  origem: string | null;
  telefone: string | null;
  telefone2: string | null;
  email: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  batismo_data: string | null;
  batismo_tipo: 'infancia' | 'adulto' | null;
  batismo_igreja: string | null;
  batismo_oficiante: string | null;
  civilmente_capaz: number;
  nao_comunicar?: number;
  congregacao: string | null;
  observacoes: string | null;
  criado_em: string;
  atualizado_em: string | null;
}

export interface Evento {
  id: number;
  pessoa_id: number;
  tipo: string;
  data: string;
  igreja_relacionada: string | null;
  data_documento: string | null;
  data_fim: string | null;
  ata_referencia: string | null;
  observacao: string | null;
  retifica_id: number | null;
  registrado_em: string;
  rotulo: string;
  grupo: TipoMov['grupo'];
  base: string;
  retificado: boolean;
  efetivo?: boolean;
  pessoa_nome?: string;
  ata?: { id: number; numero: number | null; data: string; status: string; livro: string } | null;
}

export interface Estado {
  noRol: boolean;
  rol: Rol | null;
  situacao: string;
  situacaoRotulo: string;
  sobProcesso: boolean;
  afastado: boolean;
  afastadoAte: string | null;
  afastamentoPreventivo: boolean;
  rolSeparadoDesde: string | null;
  cartaExpedida: { data: string; destino: string; validaAte: string } | null;
  dataAdmissao: string | null;
  dataRecepcao: string | null;
  formaAdmissao: string | null;
  demissao: { tipo: string; data: string; destino?: string } | null;
  idade: number | null;
  plenaComunhao: boolean;
  alertas: Alerta[];
}

export interface Mandato {
  id: number;
  oficio_id: number;
  funcao: string;
  funcao_rotulo: string;
  data_eleicao: string | null;
  data_posse: string | null;
  inicio: string;
  fim_previsto: string | null;
  encerrado_em: string | null;
  motivo_encerramento: string | null;
  ata_referencia: string | null;
  estado: { codigo: string; rotulo: string; dias?: number };
  progresso: number | null;
}

export interface Oficio {
  id: number;
  pessoa_id: number | null;
  nome: string;
  oficio: 'ministro' | 'presbitero' | 'diacono';
  data_ordenacao: string | null;
  igreja_ordenacao: string | null;
  emerito_em: string | null;
  mandatos: Mandato[];
  ativos: Mandato[];
  situacao: string;
  mesesServidos: number;
  emerito: boolean;
  alertas: Alerta[];
  telefone?: string | null;
}

export interface Familiar {
  id: number;
  nome: string;
  nascimento: string | null;
  genero: 'M' | 'F' | null;
  cadastro_aberto: boolean;
}

export interface Familia {
  conjuge: Familiar | null;
  conjuge_nome: string | null;
  pai: Familiar | null;
  pai_nome: string | null;
  mae: Familiar | null;
  mae_nome: string | null;
  filhos: Familiar[];
  citado_por: Familiar | null;
}

/** Referência a um familiar ao salvar: pessoa existente, cadastro junto ou em aberto. */
export type RefFamiliar = { id: number } | { novo: Partial<Pessoa>; aberto?: boolean };

export interface FichaMembro {
  pessoa: Pessoa;
  familia: Familia;
  estado: Estado;
  elegibilidadeOficial: { elegivel: boolean; excecaoPossivel: boolean; motivos: string[]; ressalvas: string[] } | null;
  eventos: Evento[];
  permitidos: Record<string, { permitido: boolean; motivo?: string }>;
  oficios: Oficio[];
  ebd?: { id: number; classe: string; papel: 'aluno' | 'professor'; inicio: string; fim: string | null; chamadas: number; presencas: number; ativa: boolean }[];
  funcoesIgreja?: { id: number; grupo_id: number; grupo: string; sigla: string | null; tipo: string; funcao: string; inicio: string | null; fim: string | null; ativa: boolean }[];
  documentos?: { id: number; tipo: string; numero: number; ano: number; titulo: string; emitido_em: string; cancelado_em: string | null }[];
}

export interface Opcao {
  id: number;
  nome: string;
  genero: 'M' | 'F' | null;
  nascimento: string | null;
  noRol: boolean;
  rol: Rol | null;
  cadastroAberto: boolean;
  situacao: string;
}

// ---------------- Cadastros por formulário ----------------
export interface CadastroResumo {
  id: number;
  status: 'pendente' | 'aplicado' | 'descartado';
  recebido_em: string;
  enviado_em: string | null;
  resolvido_em: string | null;
  nome: string;
  nascimento: string | null;
  situacao_declarada: 'membro' | 'deseja' | 'frequentador' | null;
  alvo: { id: number; nome: string } | null;
  familiares: number | null;
  provavelDuplicado: boolean;
  resultado: { titular?: number; criados?: { id: number; nome: string; papel: string; aberto?: boolean }[]; vinculados?: { id: number; nome: string; papel: string }[]; motivo?: string | null } | null;
}

export interface Candidato {
  id: number;
  nome: string;
  nascimento: string | null;
  cadastro_aberto: boolean;
  pontos: number;
  motivos: string[];
}

export interface Diferenca {
  campo: string;
  rotulo: string;
  atual: string | null;
  novo: string;
  vazio: boolean;
}

export type AcaoFamiliar = 'novo' | 'aberto' | 'vincular' | 'ignorar';

export interface CadastroDetalhe {
  id: number;
  status: 'pendente';
  recebido_em: string;
  enviado_em: string | null;
  consentimento_em: string | null;
  situacao_declarada: string | null;
  situacao_rotulo: string | null;
  igreja_anterior: string | null;
  alvo: { id: number; nome: string; cadastro_aberto: boolean } | null;
  titular: {
    dados: Partial<Pessoa>;
    candidatos: Candidato[];
    sugestao: { acao: 'novo' | 'vincular'; id: number | null };
    comparacoes: { id: number; nome: string; cadastro_aberto: boolean; diferencas: Diferenca[]; familia: Familia }[];
  };
  familiares: {
    chave: string;
    papel: 'conjuge' | 'pai' | 'mae' | 'filho';
    rotulo: string;
    modo: 'completo' | 'aberto';
    dados: Partial<Pessoa>;
    membro: boolean;
    candidatos: Candidato[];
    sugestao: { acao: AcaoFamiliar; id: number | null };
  }[];
}
