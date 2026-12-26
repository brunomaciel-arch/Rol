// Tipos e pequenos cálculos da área de Estatísticas, da Escola Dominical e das Atividades.

export interface Hmt {
  h: number;
  m: number;
  t: number;
}
export type PorForma = Hmt & { rotulo: string };

export interface AnoMembros {
  ano: number;
  emCurso: boolean;
  digitado: boolean;
  entradas: Hmt;
  saidas: Hmt;
  porEntrada: PorForma[];
  porSaida: PorForma[];
  passagens: Hmt;
  transcricoes: number;
  rol: { comungantes: number; naoComungantes: number; total: number; separado: number };
}
export interface PessoaMov {
  id: number;
  nome: string;
  tipo: string;
  rotulo: string;
  data: string;
  idade: number | null;
  sentido: 'entrada' | 'saida' | 'interna';
}
export interface DetalheMembros extends AnoMembros {
  pessoas: PessoaMov[];
  faixas: { rotulo: string; entradas: number; saidas: number }[];
  semIdade: number;
}

export interface ResumoAulas {
  aulas: number;
  media: number | null;
  frequencia: number | null;
  visitantes: number;
}
export interface Falta {
  id: number;
  pessoa_id: number | null;
  nome: string;
  classe: string;
  faltas: number;
  ultima: string | null;
}
export interface EstatEbd extends ResumoAulas {
  ano: number;
  primeiro: number;
  alunos: number;
  professores: number;
  dias: { data: string; presentes: number; chamados: number; visitantes: number }[];
  classes: (ResumoAulas & { id: number; nome: string; alunos: number })[];
  estudos: { id: number; data: string; classe: string; classe_id: number; tema: string; texto_biblico: string | null; professor: string | null; presentes: number; chamados: number; visitantes: number }[];
  porAno: (ResumoAulas & { ano: number; alunos: number; professores: number })[];
  faltando: Falta[];
}

export interface ResumoReg {
  n: number;
  total: number;
  media: number | null;
  maior: number | null;
  menor: number | null;
}
export interface EstatAtividades extends ResumoReg {
  ano: number;
  primeiro: number;
  atividades: (ResumoReg & {
    id: number;
    nome: string;
    categoria: string;
    mediaAnterior: number | null;
    registros: { id: number; data: string; hora: string | null; tema: string | null; quantidade: number }[];
  })[];
}

export const pct = (v: number | null) => (v == null ? '—' : `${Math.round(v * 100)}%`);
export const media = (v: number | null) => (v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 }));
export const sinal = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** "1 homem", "3 homens". */
export const qtd = (n: number, um: string, varios = `${um}s`) => `${n} ${n === 1 ? um : varios}`;
export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Planilha no padrão do Excel brasileiro (ponto e vírgula, com BOM). */
export const paraCsv = (linhas: (string | number | null | undefined)[][]) =>
  '\ufeff' +
  linhas
    .map((l) =>
      l
        .map((x) => {
          const s = typeof x === 'number' ? x.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 2 }) : String(x ?? '');
          // Texto que o Excel leria como fórmula entra com apóstrofo.
          const t = typeof x !== 'number' && /^[=+\-@]/.test(s) ? `'${s}` : s;
          return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        })
        .join(';'),
    )
    .join('\r\n');
