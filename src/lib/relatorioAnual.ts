// Relatório anual ao Presbitério: tipos do modelo (vindo do núcleo) e cálculos na tela.

export type TipoCampo = 'numero' | 'hmt' | 'simnao' | 'texto' | 'moeda' | 'total' | 'data';
export interface CampoRel {
  id: string;
  rotulo: string;
  tipo: TipoCampo;
  auto?: boolean;
  dica?: string;
  linhas?: number;
  soma?: string[];
}
export interface GrupoRel {
  titulo?: string;
  campos?: CampoRel[];
  total?: string;
  especial?: 'departamentos' | 'resumoRol';
}
export interface SecaoRel {
  id: string;
  titulo: string;
  subtitulo?: string;
  grupos?: GrupoRel[];
  especial?: 'identificacao';
}
export interface ParteRel {
  parte: 'estatistica' | 'conselho';
  titulo: string;
  secoes: SecaoRel[];
}
export interface HMT {
  h: number;
  m: number;
  t: number;
}
export type Valor = number | string | HMT | null | undefined;
export interface IgrejaCad {
  nome: string;
  endereco: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  telefone: string | null;
  email: string | null;
  data_organizacao: string | null;
  cnpj: string | null;
  site: string | null;
  presbiterio: string | null;
  sinodo: string | null;
}
export interface RelatorioAnual {
  ano: number;
  inicio: string;
  fim: string;
  fimAnterior: string;
  emCurso: boolean;
  modelo: ParteRel[];
  igreja: IgrejaCad;
  valores: Record<string, Valor>;
  calculados: Record<string, Valor>;
  ajustados: string[];
  departamentos: { id: number; nome: string; membros: number }[];
  mandatosVencer: { nome: string; fim: string }[];
  conferencia: { comungantes: { esperado: number; informado: number }; naoComungantes: { esperado: number; informado: number }; transcricoes: number; restauracoesNoRol: number };
  atualizado_em: string | null;
}

export const vazioHMT = (): HMT => ({ h: 0, m: 0, t: 0 });
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
export const hmt = (v: Valor): HMT => (v && typeof v === 'object' ? { h: n(v.h), m: n(v.m), t: n(v.t) } : vazioHMT());
const somaHMT = (lista: HMT[]) => lista.reduce((s, x) => ({ h: s.h + x.h, m: s.m + x.m, t: s.t + x.t }), vazioHMT());
const dif = (a: HMT, b: HMT): HMT => ({ h: a.h - b.h, m: a.m - b.m, t: a.t - b.t });

export function campos(modelo: ParteRel[]) {
  return modelo.flatMap((p) => p.secoes.flatMap((s) => (s.grupos ?? []).flatMap((g) => g.campos ?? [])));
}

/** Totais calculados na tela (acompanham o que se digita). */
export function calcularTotais(modelo: ParteRel[], v: Record<string, Valor>) {
  const t: Record<string, number> = {};
  for (const c of campos(modelo)) if (c.tipo === 'total') t[c.id] = (c.soma ?? []).reduce((s, k) => s + n(t[k] ?? v[k]), 0);
  const porPrefixo = (p: string) => somaHMT(campos(modelo).filter((c) => c.tipo === 'hmt' && c.id.startsWith(p)).map((c) => hmt(v[c.id])));
  const admCom = porPrefixo('adm_com_');
  const admNc = porPrefixo('adm_nc_');
  const demCom = porPrefixo('dem_com_');
  const demNc = porPrefixo('dem_nc_');
  return {
    moeda: t,
    admCom,
    admNc,
    demCom,
    demNc,
    difCom: dif(admCom, demCom),
    difNc: dif(admNc, demNc),
    rolAtual: somaHMT([hmt(v.com_atual), hmt(v.nc_atual)]),
    esperadoCom: hmt(v.com_anterior).t + admCom.t - demCom.t,
    esperadoNc: hmt(v.nc_anterior).t + admNc.t - demNc.t,
  };
}

/** Total do grupo do rol (admissões/demissões) pelo prefixo dos seus campos. */
export function totalDoGrupo(g: GrupoRel, v: Record<string, Valor>) {
  return somaHMT((g.campos ?? []).filter((c) => c.tipo === 'hmt').map((c) => hmt(v[c.id])));
}

export const brl = (x: Valor) => (typeof x === 'number' ? x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ 0,00');
export const simNao = (x: Valor) => (x === 'sim' ? 'Sim' : x === 'nao' ? 'Não' : x === 'parcial' ? 'Parcial' : '—');

/** Ano sugerido: até março, o relatório do ano que passou. */
export const anoSugerido = () => {
  const d = new Date();
  return d.getMonth() <= 2 ? d.getFullYear() - 1 : d.getFullYear();
};

/** Valor como texto, para a impressão e o CSV. */
export function valorTexto(c: CampoRel, v: Record<string, Valor>, tot: ReturnType<typeof calcularTotais>) {
  if (c.tipo === 'total') return brl(tot.moeda[c.id] ?? 0);
  const x = v[c.id];
  if (c.tipo === 'moeda') return brl(x ?? 0);
  if (c.tipo === 'simnao') return simNao(x);
  if (c.tipo === 'hmt') return String(hmt(x).t);
  if (c.tipo === 'data' && typeof x === 'string') return x.split('-').reverse().join('/');
  return x == null || x === '' ? (c.tipo === 'numero' ? '0' : '') : String(x);
}
