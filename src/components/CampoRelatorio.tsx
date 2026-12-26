// Um campo dos relatórios anuais: rótulo, entrada (sempre editável) e de onde veio o valor.

import { useId, useState, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { hmt, origemDe, totalDoGrupo, valorTexto, vazio, type CampoRel, type GrupoRel, type HMT, type Origem, type Respostas, type Totais, type Valor, type Valores } from '../lib/relatorioAnual';
import { AreaTexto, Entrada, Selo, cx } from './ui';

export interface Edicao {
  base: Respostas;
  valores: Valores;
  editados: Valores;
  tot?: Totais;
  ano: number;
  anterior?: Valores;
  /** Campos que este tipo de comunidade não precisa responder. */
  esperado?: (c: CampoRel) => boolean;
  mudar: (id: string, v: Valor) => void;
}

/** Ainda sem resposta (deixar em branco de propósito um campo do Rol é resposta). */
export const falta = (c: CampoRel, e: Edicao) => c.tipo !== 'total' && origemDe(c, e.base, e.editados, e.valores, e.esperado?.(c) ?? true) === 'falta';

const SELOS: Record<Exclude<Origem, 'nada' | 'ajustado'>, [string, string]> = { rol: ['ouro', 'do Rol'], anterior: ['info', ''], digitado: ['neutro', 'digitado'], falta: ['alerta', 'a preencher'] };

export function Marca({ c, e }: { c: CampoRel; e: Edicao }) {
  if (c.tipo === 'total') return <Selo>soma</Selo>;
  const o = origemDe(c, e.base, e.editados, e.valores, e.esperado?.(c) ?? true);
  if (o === 'nada') return null;
  if (o === 'ajustado') {
    return (
      <button
        type="button"
        onClick={() => e.mudar(c.id, null)}
        title={`Voltar a ${valorTexto(c, e.base.calculados) || 'vazio'}`}
        aria-label={`${c.rotulo}: ajustado. Voltar ao valor do Rol`}
        className="inline-flex items-center gap-1 rounded-full border border-chumbo-600 bg-carvao-700/60 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-chumbo-200 hover:border-chumbo-500 hover:text-white"
      >
        <RotateCcw className="size-3" aria-hidden /> ajustado
      </button>
    );
  }
  const [tom, texto] = SELOS[o];
  return <Selo tom={tom}>{o === 'anterior' ? `de ${e.ano - 1}` : texto}</Selo>;
}

/** Texto de apoio: a regra de contagem, o número do Rol que foi trocado e a resposta do ano passado. */
function Apoio({ c, e, extra }: { c: CampoRel; e: Edicao; extra?: ReactNode }) {
  const o = c.tipo === 'total' ? 'nada' : origemDe(c, e.base, e.editados, e.valores);
  const antes = (o === 'falta' || o === 'digitado') && e.anterior && !vazio(e.anterior[c.id]) && (c.linhas ?? 1) === 1 ? valorTexto(c, e.anterior) : '';
  const linhas = [c.dica, o === 'ajustado' && `O Rol encontrou ${valorTexto(c, e.base.calculados)}.`, antes && `Em ${e.ano - 1}: ${antes}.`].filter(Boolean);
  if (!linhas.length && !extra) return null;
  return (
    <span className="mt-0.5 block text-xs leading-snug font-normal text-chumbo-400">
      {linhas.join(' ')}
      {extra}
    </span>
  );
}

const reais = (v: number | null) => (v === null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
/** "1.234,5" e "1234.5" → 1234.5 */
export function lerReais(t: string): number | null {
  const s = t.replace(/[^\d.,]/g, '');
  if (!/\d/.test(s)) return null;
  const decimal = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /\.\d{1,2}$/.test(s) ? s.replace(/\.(?=.*\.)/g, '') : s.replace(/\./g, '');
  return Math.round(Number(decimal) * 100) / 100;
}
/** Valor em reais: escreve-se à vontade e ele se arruma ao sair do campo. */
function Dinheiro({ valor, aoMudar, ...p }: { valor: number | null; aoMudar: (v: number | null) => void; id: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <Entrada
      {...p}
      inputMode="decimal"
      placeholder="0,00"
      className="w-36 text-right tabular-nums"
      value={texto ?? reais(valor)}
      onFocus={(x) => { setTexto(reais(valor)); x.target.select(); }}
      onChange={(x) => { setTexto(x.target.value); aoMudar(lerReais(x.target.value)); }}
      onBlur={() => setTexto(null)}
    />
  );
}

function Controle({ c, e, id, compacto }: { c: CampoRel; e: Edicao; id: string; compacto?: boolean }) {
  const v = e.valores[c.id];
  // Apagar um campo que o Rol preenche deixa-o em branco de propósito; nos outros, volta a "a preencher".
  const semValor = c.auto || c.repete ? '' : null;
  const comum = { id, 'data-falta': falta(c, e) ? '' : undefined };
  switch (c.tipo) {
    case 'total':
      return <output id={id} className="block w-36 pr-3 text-right text-sm font-semibold text-ouro-200 tabular-nums">{valorTexto(c, e.valores, e.tot)}</output>;
    case 'numero':
      return <Entrada {...comum} type="number" min={0} className={cx('text-right tabular-nums', compacto ? 'w-16 px-2' : 'w-24')} value={typeof v === 'number' ? v : ''} onChange={(x) => e.mudar(c.id, x.target.value === '' ? semValor : Number(x.target.value))} />;
    case 'moeda':
      return <Dinheiro {...comum} valor={typeof v === 'number' ? v : null} aoMudar={(x) => e.mudar(c.id, x === null ? semValor : x)} />;
    case 'data':
      return <Entrada {...comum} type="date" className="w-40" value={typeof v === 'string' ? v : ''} onChange={(x) => e.mudar(c.id, x.target.value || semValor)} />;
    case 'simnao':
    case 'escolha': {
      const opcoes = c.tipo === 'simnao' ? { sim: 'Sim', nao: 'Não' } : c.opcoes ?? {};
      return (
        <span role="radiogroup" aria-labelledby={`${id}-r`} className="inline-flex flex-wrap gap-1">
          {Object.entries(opcoes).map(([k, r], i) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={v === k}
              id={i === 0 ? id : undefined}
              data-falta={i === 0 ? comum['data-falta'] : undefined}
              onClick={() => e.mudar(c.id, v === k ? semValor : k)}
              className={cx('h-8 rounded-md border px-3 text-sm transition-colors', v === k ? 'border-ouro-500/60 bg-ouro-900/50 text-ouro-100' : 'border-chumbo-600 text-chumbo-300 hover:border-chumbo-500 hover:text-chumbo-200')}
            >
              {r}
            </button>
          ))}
        </span>
      );
    }
    default:
      return (c.linhas ?? 1) > 1
        ? <AreaTexto {...comum} rows={c.linhas} maxLength={3000} value={typeof v === 'string' ? v : ''} onChange={(x) => e.mudar(c.id, x.target.value || semValor)} />
        : <Entrada {...comum} maxLength={c.max ?? 300} className="w-full" value={typeof v === 'string' ? v : ''} onChange={(x) => e.mudar(c.id, x.target.value || semValor)} />;
  }
}

export function LinhaCampo({ c, e, extra, compacto }: { c: CampoRel; e: Edicao; extra?: ReactNode; compacto?: boolean }) {
  const id = useId();
  const rotulo = <label id={`${id}-r`} htmlFor={id} className="block text-sm text-chumbo-200">{c.rotulo}</label>;
  // Textos longos: a entrada ocupa a largura toda, embaixo do rótulo.
  if (c.tipo === 'texto' && (c.linhas ?? 1) > 1) {
    return (
      <li className="py-3">
        <div className="mb-1.5 flex items-start justify-between gap-3">
          <div className="min-w-0">{rotulo}<Apoio c={c} e={e} extra={extra} /></div>
          <Marca c={c} e={e} />
        </div>
        <Controle c={c} e={e} id={id} />
      </li>
    );
  }
  const texto = c.tipo === 'texto';
  return (
    <li className={cx('flex items-center gap-x-3 gap-y-1.5 py-2', (!compacto || texto) && 'flex-wrap')}>
      <div className={cx(compacto ? 'min-w-0' : 'min-w-32', texto ? (compacto ? 'w-full' : 'w-44 shrink-0') : 'flex-1')}>{rotulo}<Apoio c={c} e={e} extra={extra} /></div>
      <div className={cx(texto && 'min-w-40 flex-1')}><Controle c={c} e={e} id={id} compacto={compacto} /></div>
      <span className={cx('shrink-0', compacto ? (texto ? 'hidden' : 'w-[5.2rem]') : 'w-[5.6rem]')}><Marca c={c} e={e} /></span>
    </li>
  );
}

export const ListaCampos = ({ children }: { children: ReactNode }) => <ul className="-my-2 divide-y divide-carvao-700">{children}</ul>;

export function GrupoCampos({ g, e, extra }: { g: GrupoRel; e: Edicao; extra?: (c: CampoRel) => ReactNode }) {
  return (
    <div>
      {g.titulo && <h3 className="mb-2.5 text-sm font-medium text-ouro-200">{g.titulo}</h3>}
      {g.especial === 'departamentos' ? <TabelaDepartamentos g={g} e={e} /> : g.campos.every((c) => c.tipo === 'hmt') ? <TabelaHmt g={g} e={e} /> : (
        <ListaCampos>{g.campos.map((c) => <LinhaCampo key={c.id} c={c} e={e} extra={extra?.(c)} />)}</ListaCampos>
      )}
    </div>
  );
}

const Cabeca = ({ colunas }: { colunas: string[] }) => (
  <thead>
    <tr className="text-xs text-chumbo-400">
      <th className="py-1" />
      {colunas.map((c) => <th key={c} scope="col" className="w-24 py-1 pr-3 text-right font-medium">{c}</th>)}
      <th className="w-24" />
    </tr>
  </thead>
);

/** Homens, mulheres e total. */
function TabelaHmt({ g, e }: { g: GrupoRel; e: Edicao }) {
  const muda = (c: CampoRel, k: 'h' | 'm', txt: string) => {
    const calc = hmt(e.base.calculados[c.id]);
    const novo: HMT = { ...hmt(e.valores[c.id]), [k]: Math.max(0, Math.round(Number(txt) || 0)) };
    novo.t = novo.h + novo.m + Math.max(0, calc.t - calc.h - calc.m); // quem está sem sexo na ficha
    e.mudar(c.id, novo);
  };
  const soma = (rotulo: string, x: HMT, destaque = false) => (
    <tr className={cx('border-t border-carvao-700', destaque ? 'font-semibold text-ouro-200' : 'font-medium text-chumbo-100')}>
      <th scope="row" className="py-2 pr-3 text-left font-[inherit]">{rotulo}</th>
      {[x.h, x.m, x.t].map((q, i) => <td key={i} className="py-2 pr-6 text-right tabular-nums">{q}</td>)}
      <td />
    </tr>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-chumbo-200">
        <Cabeca colunas={['Homens', 'Mulheres', 'Total']} />
        <tbody>
          {g.campos.map((c) => {
            const x = hmt(e.valores[c.id]);
            return (
              <tr key={c.id} className="border-t border-carvao-700">
                <th scope="row" className="min-w-40 py-2 pr-3 text-left font-normal">{c.rotulo}<Apoio c={c} e={e} /></th>
                {(['h', 'm'] as const).map((k) => (
                  <td key={k} className="py-2 pr-3"><Entrada type="number" min={0} aria-label={`${c.rotulo}: ${k === 'h' ? 'homens' : 'mulheres'}`} className="w-full text-right tabular-nums" value={x[k]} onChange={(ev) => muda(c, k, ev.target.value)} /></td>
                ))}
                <td className="py-2 pr-6 text-right font-medium tabular-nums">{x.t}</td>
                <td className="py-2"><Marca c={c} e={e} /></td>
              </tr>
            );
          })}
          {g.total && soma(g.total, totalDoGrupo(g, e.valores))}
          {g.especial === 'resumoRol' && e.tot && (
            <>
              {soma('Diferença dos comungantes (admissão − demissão)', e.tot.difCom)}
              {soma('Diferença dos não comungantes', e.tot.difNc)}
              {soma('Rol atual (comungantes e não comungantes)', e.tot.rolAtual, true)}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

function TabelaDepartamentos({ g, e }: { g: GrupoRel; e: Edicao }) {
  const linhas = g.campos.filter((c) => c.id.endsWith('_n'));
  const par = (c: CampoRel) => g.campos.find((x) => x.id === c.id.replace(/_n$/, '_m'))!;
  const entrada = (c: CampoRel) => {
    const v = e.valores[c.id];
    return <Entrada type="number" min={0} aria-label={c.rotulo} className="w-full text-right tabular-nums" value={typeof v === 'number' ? v : ''} onChange={(x) => e.mudar(c.id, x.target.value === '' ? '' : Number(x.target.value))} />;
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-chumbo-200">
        <Cabeca colunas={['Quantos', 'Membros']} />
        <tbody>
          {linhas.map((c) => {
            const m = par(c);
            const ajustado = [c, m].filter((x) => origemDe(x, e.base, e.editados, e.valores) === 'ajustado');
            return (
              <tr key={c.id} className="border-t border-carvao-700">
                <th scope="row" className="py-2 pr-3 text-left font-normal">{c.rotulo.split(':')[0]}</th>
                <td className="py-2 pr-3">{entrada(c)}</td>
                <td className="py-2 pr-3">{entrada(m)}</td>
                <td className="py-2">{ajustado.length ? <span onClickCapture={() => ajustado.forEach((x) => e.mudar(x.id, null))}><Marca c={ajustado[0]} e={e} /></span> : <Marca c={c} e={e} />}</td>
              </tr>
            );
          })}
          <tr className="border-t border-carvao-700 font-medium text-chumbo-100">
            <th scope="row" className="py-2 text-left font-[inherit]">Total</th>
            <td className="py-2 pr-6 text-right tabular-nums">{e.tot?.total.departamentos}</td>
            <td className="py-2 pr-6 text-right tabular-nums">{e.tot?.total.dep_membros}</td>
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

