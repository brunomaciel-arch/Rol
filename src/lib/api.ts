// Acesso aos dados: SEMPRE pelo canal interno do Electron (IPC). Não há rede nem endereço.

export interface RespostaPonte {
  status: number;
  corpo: unknown;
}

declare global {
  interface Window {
    secretaria?: {
      api: (pedido: { metodo: string; url: string; corpo?: unknown; binario?: Uint8Array; cabecalhos?: Record<string, string> }) => Promise<RespostaPonte>;
      exportar: (formato: 'protegido' | 'json' | 'db', senha: string, semAnexosAusentes?: boolean, areas?: Record<string, string>) => Promise<RespostaPonte>;
      /** Caminho no disco de um arquivo escolhido pelo usuário. */
      caminhoDe: (f: File) => string;
      salvarTexto: (nome: string, conteudo: string) => Promise<{ caminho?: string; cancelado?: boolean }>;
      abrirPastaDados: () => Promise<void>;
      baixar: (url: string, corpo?: unknown) => Promise<RespostaPonte>;
      /** Arquivo guardado na igreja: abre no programa padrão ou salva uma cópia. */
      anexo: (id: number, acao: 'abrir' | 'salvar') => Promise<{ caminho?: string; aberto?: boolean; cancelado?: boolean; erro?: string }>;
      mostrarArquivo: (caminho: string) => Promise<void>;
      escolherPasta: (titulo?: string) => Promise<{ pasta?: string; cancelado?: boolean }>;
      importarPasta: (pasta: string) => Promise<RespostaPonte>;
      imprimir: () => Promise<{ ok?: boolean; cancelado?: boolean }>;
      salvarPdf: (nome: string) => Promise<{ caminho?: string; cancelado?: boolean }>;
      registro: (acao: 'ler' | 'abrir' | 'salvar' | 'limpar') => Promise<{ caminho?: string; texto?: string; cancelado?: boolean; erro?: string }>;
      registrarErro: (info: { origem: string; mensagem: string; pilha?: string; tela?: string }) => Promise<void>;
      atualizacao: (acao: 'estado' | 'verificar' | 'instalar' | 'pagina' | 'configurar', extra?: { automatica?: boolean }) => Promise<EstadoAtualizacao & { erro?: string }>;
      /** Tema de cores deste computador. */
      tema?: () => string;
      definirTema?: (tema: string) => Promise<void>;
      onAtualizacao: (fn: (e: EstadoAtualizacao) => void) => () => void;
      onNuvem?: (fn: (e: unknown) => void) => () => void;
    };
  }
}

export interface EstadoAtualizacao {
  modo: 'instalavel' | 'manual';
  estado: 'parado' | 'verificando' | 'disponivel' | 'baixando' | 'pronta' | 'atualizado' | 'erro';
  versaoAtual: string;
  versaoNova: string | null;
  progresso: number | null;
  erro: string | null;
  pagina: string;
  verificadoEm: string | null;
  automatica?: boolean;
}

export class ApiErro extends Error {
  status: number;
  codigo?: string;
  avisos?: string[];
  podeSubstituir?: boolean;
  constructor(status: number, mensagem: string, extra: { codigo?: string; avisos?: string[]; podeSubstituir?: boolean } = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = extra.codigo;
    this.avisos = extra.avisos;
    this.podeSubstituir = extra.podeSubstituir;
  }
}

export function ponte() {
  if (!window.secretaria) throw new ApiErro(0, 'O Rol só funciona dentro do aplicativo de desktop.');
  return window.secretaria;
}

interface CorpoErro {
  erro?: string;
  codigo?: string;
  avisos?: string[];
  podeSubstituir?: boolean;
}

function tratar<T>(r: RespostaPonte): T {
  const corpo = r.corpo as CorpoErro;
  // Nenhuma igreja aberta (app recém-iniciado ou igreja fechada): volta à tela inicial.
  if (r.status === 409 && corpo?.codigo === 'SEM_PERFIL' && window.location.pathname !== '/') {
    window.location.assign('/');
  }
  if (r.status >= 400) {
    throw new ApiErro(r.status, corpo?.erro || `Erro ${r.status}`, { codigo: corpo?.codigo, avisos: corpo?.avisos, podeSubstituir: corpo?.podeSubstituir });
  }
  return r.corpo as T;
}

async function req<T>(metodo: string, url: string, corpo?: unknown, cabecalhos?: Record<string, string>): Promise<T> {
  const p = ponte();
  let binario: Uint8Array | undefined;
  if (corpo instanceof File && /^\/sistema\/(restaurar|perfis\/importar)$/.test(url)) {
    // Os anexos de um backup externo ficam numa pasta ao lado do arquivo.
    const caminho = p.caminhoDe(corpo);
    if (caminho) cabecalhos = { ...cabecalhos, 'x-origem': encodeURIComponent(caminho) };
  }
  if (corpo instanceof Blob) {
    binario = new Uint8Array(await corpo.arrayBuffer());
    corpo = undefined;
  }
  return tratar<T>(await p.api({ metodo, url, corpo, binario, cabecalhos }));
}

export const api = {
  get: <T>(url: string) => req<T>('GET', url),
  post: <T>(url: string, corpo?: unknown, cabecalhos?: Record<string, string>) => req<T>('POST', url, corpo ?? {}, cabecalhos),
  put: <T>(url: string, corpo?: unknown) => req<T>('PUT', url, corpo ?? {}),
  del: <T>(url: string, corpo?: unknown) => req<T>('DELETE', url, corpo ?? {}),
  /** Exporta todos os dados (exige a senha). Retorna o caminho salvo, ou null se cancelado. */
  exportar: async (formato: 'protegido' | 'json' | 'db', senha: string, semAnexosAusentes = false, areas?: Record<string, string>) => {
    const r = tratar<{ caminho?: string; cancelado?: boolean }>(await ponte().exportar(formato, senha, semAnexosAusentes, areas));
    return r.cancelado ? null : r.caminho ?? null;
  },
  /** Gera um arquivo no núcleo e o salva onde o usuário escolher. Retorna o caminho, ou null se cancelado. */
  baixar: async (url: string, corpo?: unknown) => {
    const r = tratar<{ caminho?: string; cancelado?: boolean }>(await ponte().baixar(url, corpo ?? {}));
    return r.cancelado ? null : r.caminho ?? null;
  },
  /** Importa os cadastros (.sipc) de uma pasta para a fila. */
  importarPasta: async (pasta: string) =>
    tratar<{ novos: string[]; duplicados: number; erros: { arquivo: string; erro: string }[]; lidos: number }>(await ponte().importarPasta(pasta)),
};

/** Salva um texto num arquivo escolhido pelo usuário (.txt ou .csv, pelo nome). */
export async function salvarArquivoTexto(nome: string, conteudo: string) {
  const r = await ponte().salvarTexto(nome, conteudo);
  return r.cancelado ? null : r.caminho ?? null;
}

/** Arquivos .sipb começam com a assinatura "SIPB" e exigem a senha daquele arquivo. */
export async function ehArquivoProtegido(f: File) {
  const cab = new Uint8Array(await f.slice(0, 4).arrayBuffer());
  return String.fromCharCode(...cab) === 'SIPB';
}

/** Registra um erro da interface no registro local (sem dados de membros). */
export function relatarErro(origem: string, erro: unknown) {
  try {
    const e = erro as { message?: string; stack?: string };
    window.secretaria?.registrarErro({
      origem,
      mensagem: String(e?.message ?? erro ?? ''),
      pilha: String(e?.stack ?? ''),
      tela: window.location.pathname,
    });
  } catch {
    /* nunca falha por causa do registro */
  }
}

/** Lê um arquivo escolhido pelo usuário (para enviar ao núcleo). */
export const lerArquivo = async (f: File) => new Uint8Array(await f.arrayBuffer());
