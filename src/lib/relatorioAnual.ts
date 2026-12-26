// Relatórios anuais ao Presbitério (igreja e ministro): tipos do modelo, edição e contas na tela.
// Regra: o número do Rol é o ponto de partida; o que a pessoa escreve prevalece e pode ser desfeito.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiErro } from './api';

export type TipoCampo = 'numero' | 'hmt' | 'simnao' | 'texto' | 'moeda' | 'total' | 'data' | 'escolha';
export interface CampoRel {
  id: string;
  rotulo: string;
  tipo: TipoCampo;
  auto?: boolean;
  repete?: boolean;
  opcional?: boolean;
  tipos?: string[];
  opcoes?: Record<string, string>;
  dica?: string;
  linhas?: number;
  max?: number;
  soma?: string[];
  menos?: string[];
  formato?: 'numero';
}
export interface GrupoRel {
  titulo?: string;
  campos: CampoRel[];
  total?: string;
  especial?: 'departamentos' | 'resumoRol';
}
export interface SecaoRel {
  id: string;
  titulo: string;
  subtitulo?: string;
  avaliacao?: boolean;
  tipos?: string[];
  grupos: GrupoRel[];
}
export interface ParteRel {
  parte: string;
  titulo: string;
  secoes: SecaoRel[];
}
export interface HMT {
  h: number;
  m: number;
  t: number;
}
export type Valor = number | string | HMT | null | undefined;
export type Valores = Record<string, Valor>;
/** Respostas com a origem de cada uma (relatório da igreja, anexo de congregação ou do ministro). */
export interface Respostas {
  valores: Valores;
  calculados: Valores;
  ajustados: string[];
  doAnoAnterior: string[];
}
export interface Anexo extends Respostas {
  chave: string;
  nome: string;
  doRol: boolean;
}
export type TipoComunidade = 'igreja' | 'presbiterial' | 'presbiteriana';
interface Base extends Respostas {
  ano: number;
  fim: string;
  emCurso: boolean;
  modelo: ParteRel[];
  anterior: Valores;
  atualizado_em: string | null;
}
export interface RelatorioIgreja extends Base {
  tipo: TipoComunidade;
  tipos: Record<TipoComunidade, { rotulo: string; texto: string }>;
  igreja: { nome: string };
  anexos: Anexo[];
  camposAnexo: string[];
  departamentos: { id: number; nome: string; membros: number }[];
  mandatosVencer: { nome: string; fim: string }[];
  conferencia: { transcricoes: number; restauracoesNoRol: number; dizimosJuntos: boolean };
}
export interface RelatorioMinistro extends Base {
  ministros: { id: number; nome: string; ativo: boolean }[];
  oficio: number | null;
}

export const vazioHMT = (): HMT => ({ h: 0, m: 0, t: 0 });
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
export const hmt = (v: Valor): HMT => (v && typeof v === 'object' ? { h: n(v.h), m: n(v.m), t: n(v.t) } : vazioHMT());
const somaHMT = (lista: HMT[]) => lista.reduce((s, x) => ({ h: s.h + x.h, m: s.m + x.m, t: s.t + x.t }), vazioHMT());
const dif = (a: HMT, b: HMT): HMT => ({ h: a.h - b.h, m: a.m - b.m, t: a.t - b.t });
export const vazio = (v: Valor) => v === null || v === undefined || v === '';
const centavos = (x: number) => Math.round(x * 100) / 100;

export const camposDaSecao = (s: SecaoRel) => s.grupos.flatMap((g) => g.campos);
export const campos = (modelo: ParteRel[]) => modelo.flatMap((p) => p.secoes.flatMap(camposDaSecao));

/** Ano sugerido: até março, o relatório do ano que passou. */
export const anoSugerido = () => {
  const d = new Date();
  return d.getMonth() <= 2 ? d.getFullYear() - 1 : d.getFullYear();
};

// ------------------------------------------------------------------ edição
/** Valores na tela: os guardados, com as alterações por cima (null = voltar ao do Rol). */
export function comEdicao(r: Respostas, editados: Valores): Valores {
  const v = { ...r.valores };
  for (const [id, x] of Object.entries(editados)) v[id] = x === null ? r.calculados[id] : x;
  return v;
}

export type Origem = 'rol' | 'anterior' | 'ajustado' | 'digitado' | 'falta' | 'nada';
export function origemDe(c: CampoRel, r: Respostas, editados: Valores, valores: Valores, esperado = true): Origem {
  const doRol = r.calculados[c.id];
  if (!vazio(doRol)) {
    const mudou = c.id in editados ? editados[c.id] !== null && JSON.stringify(editados[c.id]) !== JSON.stringify(doRol) : r.ajustados.includes(c.id);
    if (mudou) return 'ajustado';
    return r.doAnoAnterior.includes(c.id) ? 'anterior' : 'rol';
  }
  if (!vazio(valores[c.id])) return 'digitado';
  return c.opcional || !esperado ? 'nada' : 'falta';
}

/** Carrega, edita e salva um relatório. `automatico`: salva sozinho enquanto se escreve (gabinete fecha por inatividade). */
export function useRelatorio<T extends Base>(url: string, corpo: Record<string, unknown> = {}, automatico = false) {
  const [rel, setRel] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editados, setEditados] = useState<Valores>({});
  const [anexos, setAnexos] = useState<Record<string, Valores>>({});
  const [salvando, setSalvando] = useState(false);
  const atual = useRef({ url, corpo, editados, anexos });
  atual.current = { url, corpo, editados, anexos };
  const [base] = url.split('?');
  // O que acompanha cada endereço ao salvar (o ministro escolhido só se conhece depois de carregar).
  const corpos = useRef<Record<string, Record<string, unknown>>>({});
  corpos.current[url] = corpo;

  const recarregar = useCallback(async () => {
    try {
      setRel(await api.get<T>(url));
      setErro(null);
    } catch (e) {
      setErro((e as ApiErro).message);
    }
  }, [url]);
  useEffect(() => {
    setRel(null);
    setEditados({});
    setAnexos({});
    recarregar();
  }, [recarregar]);

  const sujo = Object.keys(editados).length > 0 || Object.keys(anexos).length > 0;
  const salvar = useCallback(async () => {
    const { corpo: extra, editados: e, anexos: a } = atual.current;
    if (!Object.keys(e).length && !Object.keys(a).length) return;
    setSalvando(true);
    try {
      const r = await api.put<T>(base, { ...extra, valores: e, ...(Object.keys(a).length ? { anexos: a } : {}) });
      setRel(r);
      // Só sai da lista o que foi enviado: o que se escreveu enquanto salvava continua pendente.
      const restante = (agora: Valores, enviado: Valores = {}) => Object.fromEntries(Object.entries(agora).filter(([k, v]) => !(k in enviado) || enviado[k] !== v));
      setEditados((x) => restante(x, e));
      setAnexos((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, restante(v, a[k])] as const).filter(([, v]) => Object.keys(v).length)));
    } finally {
      setSalvando(false);
    }
  }, [base]);

  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sujo]);
  useEffect(() => {
    if (!automatico || !sujo) return;
    const t = setTimeout(() => salvar().catch(() => {}), 15_000);
    return () => clearTimeout(t);
  }, [automatico, sujo, salvar]);
  // Trocou de ano, de aba ou de tela com algo por salvar: salva em vez de perder.
  useEffect(() => {
    const deCada = corpos.current;
    return () => {
      const { editados: e, anexos: a } = atual.current;
      if (Object.keys(e).length || Object.keys(a).length) api.put(url.split('?')[0], { ...deCada[url], valores: e, ...(Object.keys(a).length ? { anexos: a } : {}) }).catch(() => {});
    };
  }, [url]);

  const valores = useMemo(() => (rel ? comEdicao(rel, editados) : {}), [rel, editados]);
  return {
    rel, setRel, erro, valores, editados, anexos, sujo, salvando, salvar, recarregar,
    mudar: useCallback((id: string, v: Valor) => setEditados((x) => ({ ...x, [id]: v })), []),
    mudarAnexo: useCallback((chave: string, id: string, v: Valor) => setAnexos((x) => ({ ...x, [chave]: { ...x[chave], [id]: v } })), []),
  };
}

// ------------------------------------------------------------------ contas
/** Totais calculados na tela (acompanham o que se digita). */
export function calcularTotais(modelo: ParteRel[], v: Valores) {
  const t: Record<string, number> = {};
  const lista = campos(modelo);
  const soma = (ids: string[] = []) => ids.reduce((s, k) => s + n(t[k] ?? v[k]), 0);
  for (const c of lista) if (c.tipo === 'total') t[c.id] = centavos(soma(c.soma) - soma(c.menos));
  const porPrefixo = (p: string) => somaHMT(lista.filter((c) => c.tipo === 'hmt' && c.id.startsWith(p)).map((c) => hmt(v[c.id])));
  const admCom = porPrefixo('adm_com_');
  const admNc = porPrefixo('adm_nc_');
  const demCom = porPrefixo('dem_com_');
  const demNc = porPrefixo('dem_nc_');
  return {
    total: t,
    admCom, admNc, demCom, demNc,
    difCom: dif(admCom, demCom),
    difNc: dif(admNc, demNc),
    rolAtual: somaHMT([hmt(v.com_atual), hmt(v.nc_atual)]),
    esperadoCom: hmt(v.com_anterior).t + admCom.t - demCom.t,
    esperadoNc: hmt(v.nc_anterior).t + admNc.t - demNc.t,
  };
}
export type Totais = ReturnType<typeof calcularTotais>;

/** Total do grupo do rol (admissões/demissões). */
export const totalDoGrupo = (g: GrupoRel, v: Valores) => somaHMT(g.campos.filter((c) => c.tipo === 'hmt').map((c) => hmt(v[c.id])));

export interface Conferencia {
  nivel: 'ok' | 'aviso' | 'erro';
  texto: string;
}
/** O que conferir antes de entregar. */
export function conferir(rel: RelatorioIgreja, v: Valores, tot: Totais): Conferencia[] {
  if (rel.tipo === 'presbiteriana') return [];
  const r: Conferencia[] = [];
  const pl = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
  for (const [nome, ant, atual, esperado, adm, dem] of [
    ['Comungantes', hmt(v.com_anterior).t, hmt(v.com_atual).t, tot.esperadoCom, tot.admCom.t, tot.demCom.t],
    ['Não comungantes', hmt(v.nc_anterior).t, hmt(v.nc_atual).t, tot.esperadoNc, tot.admNc.t, tot.demNc.t],
  ] as const) {
    const conta = `${ant} + ${pl(adm, 'entrada', 'entradas')} − ${pl(dem, 'saída', 'saídas')} = ${esperado}`;
    if (esperado < 0) r.push({ nivel: 'erro', texto: `${nome}: a conta fica negativa (${conta}). Confira o total do ano anterior.` });
    else if (esperado === atual) r.push({ nivel: 'ok', texto: `${nome}: ${conta}.` });
    else r.push({ nivel: 'erro', texto: `${nome}: ${conta}, mas o rol atual tem ${atual}. O modelo da IPB mostrará ${esperado}.` });
  }
  if (r.some((x) => x.nivel === 'erro') && (rel.conferencia.transcricoes || rel.conferencia.restauracoesNoRol)) {
    r.push({
      nivel: 'aviso',
      texto: [
        rel.conferencia.transcricoes && `${pl(rel.conferencia.transcricoes, 'pessoa foi transcrita', 'pessoas foram transcritas')} do rol anterior neste ano e não ${rel.conferencia.transcricoes === 1 ? 'conta' : 'contam'} como admissão: some ao ano anterior.`,
        rel.conferencia.restauracoesNoRol && `${pl(rel.conferencia.restauracoesNoRol, 'restauração', 'restaurações')} de quem já estava no rol.`,
      ].filter(Boolean).join(' '),
    });
  }
  const semSexo = campos(rel.modelo).filter((c) => c.tipo === 'hmt').reduce((s, c) => Math.max(s, hmt(v[c.id]).t - hmt(v[c.id]).h - hmt(v[c.id]).m), 0);
  if (semSexo > 0) r.push({ nivel: 'aviso', texto: `Há ${pl(semSexo, 'pessoa', 'pessoas')} sem sexo informado na ficha. O modelo da IPB só soma homens e mulheres.` });

  const { rec_total: rec = 0, desp_total: desp = 0, saldo_calculado: saldo = 0 } = tot.total;
  if (rec || desp) {
    if (saldo < 0) r.push({ nivel: 'erro', texto: `As despesas passam das receitas com o saldo anterior: faltam ${brl(-saldo)}.` });
    else if (typeof v.saldo_seguinte === 'number' && Math.abs(v.saldo_seguinte - saldo) > 0.009) r.push({ nivel: 'erro', texto: `Finanças: pela conta sobram ${brl(saldo)}, mas nas contas há ${brl(v.saldo_seguinte)}.` });
    else r.push({ nivel: 'ok', texto: `Receitas e despesas fecham em ${brl(tot.total.rec_grande_total)}.` });
    const dizimo = centavos((n(v.rec_dizimos) + n(v.rec_ofertas)) / 10);
    const enviado = n(v.desp_dizimo_sc);
    if (dizimo > 0) {
      if (Math.abs(enviado - dizimo) < 0.02) r.push({ nivel: 'ok', texto: 'Dízimo ao Supremo Concílio: 10% de dízimos e ofertas.' });
      else r.push({ nivel: 'aviso', texto: `Dízimo ao Supremo Concílio: ${brl(enviado)}. 10% de dízimos e ofertas são ${brl(dizimo)}.` });
    }
  }
  if (rel.conferencia.dizimosJuntos && vazio(v.rec_ofertas)) r.push({ nivel: 'aviso', texto: '“Dízimos” foi preenchido quando dízimos e ofertas eram uma linha só. Se for o caso, separe as ofertas.' });
  return r;
}

// ------------------------------------------------------------------ textos
export const brl = (x: Valor) => (typeof x === 'number' ? x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'R$ 0,00');
export const simNao = (x: Valor) => (x === 'sim' ? 'Sim' : x === 'nao' ? 'Não' : '');

/** Valor como texto, para a impressão, o CSV e o "no Rol: …". */
export function valorTexto(c: CampoRel, v: Valores, tot?: Totais): string {
  if (c.tipo === 'total') return c.formato === 'numero' ? String(tot?.total[c.id] ?? 0) : brl(tot?.total[c.id] ?? 0);
  const x = v[c.id];
  if (c.tipo === 'hmt') return String(hmt(x).t);
  if (vazio(x)) return '';
  if (c.tipo === 'moeda') return brl(x);
  if (c.tipo === 'simnao') return simNao(x);
  if (c.tipo === 'escolha') return c.opcoes?.[String(x)] ?? '';
  if (c.tipo === 'data') return String(x).split('-').reverse().join('/');
  return String(x);
}
