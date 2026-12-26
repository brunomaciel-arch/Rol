// Gráficos simples em SVG, com as cores do tema. Todo gráfico tem a tabela equivalente na mesma tela.

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './ui';

const CORES = ['var(--grafico-1)', 'var(--grafico-2)'];
const MARGEM = { topo: 18, base: 24, esq: 36, dir: 12 };

function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const o = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Marcas do eixo: números inteiros e redondos, de zero até o maior valor. */
function marcas(max: number) {
  const bruto = Math.max(1, max) / 4;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, [1, 2, 5, 10].map((m) => m * base).find((p) => p >= bruto) ?? bruto);
  return Array.from({ length: Math.ceil(Math.max(1, max) / passo) + 1 }, (_, i) => i * passo);
}

const numero = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function Dica({ x, w, titulo, linhas }: { x: number; w: number; titulo: string; linhas: { cor?: string; valor: string; nome: string }[] }) {
  const direita = x > w / 2;
  return (
    <div
      className="pointer-events-none absolute top-1 z-10 max-w-64 rounded-md border border-chumbo-600 bg-carvao-900 px-3 py-2 text-xs shadow-lg shadow-black/40"
      style={direita ? { right: w - x + 14 } : { left: x + 14 }}
    >
      <p className="mb-1 text-chumbo-400">{titulo}</p>
      {linhas.map((l) => (
        <p key={l.nome} className="flex items-center gap-2 whitespace-nowrap">
          {l.cor && <span className="h-0.5 w-3 shrink-0 rounded" style={{ background: l.cor }} />}
          <b className="font-semibold text-white">{l.valor}</b> <span className="text-chumbo-300">{l.nome}</span>
        </p>
      ))}
    </div>
  );
}

function Eixo({ ms, y, w }: { ms: number[]; y: (v: number) => number; w: number }) {
  return (
    <>
      {ms.map((m) => (
        <g key={m}>
          <line x1={MARGEM.esq} x2={w - MARGEM.dir} y1={y(m)} y2={y(m)} className="stroke-carvao-700" strokeWidth={1} />
          <text x={MARGEM.esq - 8} y={y(m) + 4} textAnchor="end" className="fill-chumbo-400 text-[11px] tabular-nums">{numero(m)}</text>
        </g>
      ))}
    </>
  );
}

function usePonteiro(n: number, aoEscolher?: (i: number) => void) {
  const [i, setI] = useState<number | null>(null);
  const teclas = (e: KeyboardEvent) => {
    const alvo = { ArrowRight: Math.min(n - 1, (i ?? -1) + 1), ArrowLeft: Math.max(0, (i ?? n) - 1), Home: 0, End: n - 1 }[e.key];
    if (alvo !== undefined) {
      e.preventDefault();
      setI(alvo);
    } else if ((e.key === 'Enter' || e.key === ' ') && i != null && aoEscolher) {
      e.preventDefault();
      aoEscolher(i);
    }
  };
  return { i: i != null && i < n ? i : null, setI, eventos: { tabIndex: 0, onKeyDown: teclas, onFocus: () => setI((x) => x ?? n - 1), onBlur: () => setI(null), onPointerLeave: () => setI(null) } };
}

const FOCO = 'block rounded focus-visible:outline-2 focus-visible:outline-ouro-500';

export function Legenda({ nomes }: { nomes: string[] }) {
  return (
    <div className="flex gap-4 text-xs text-chumbo-300">
      {nomes.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: CORES[i] }} />{n}</span>
      ))}
    </div>
  );
}

const coluna = (x: number, y: number, l: number, base: number) => {
  const r = Math.min(4, l / 2, base - y);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + l - r}Q${x + l},${y} ${x + l},${y + r}V${base}Z`;
};

/** Colunas lado a lado, uma cor por série. */
export function Colunas({ titulo, dados, series, altura = 220, escolhido, aoEscolher }: {
  titulo: string;
  dados: { rotulo: string; valores: number[] }[];
  series: string[];
  altura?: number;
  escolhido?: number;
  aoEscolher?: (i: number) => void;
}) {
  const [ref, w] = useLargura();
  const { i, setI, eventos } = usePonteiro(dados.length, aoEscolher);
  const ms = marcas(Math.max(0, ...dados.flatMap((d) => d.valores)));
  const base = altura - MARGEM.base;
  const y = (v: number) => base - (v / ms.at(-1)!) * (base - MARGEM.topo);
  const faixa = (w - MARGEM.esq - MARGEM.dir) / Math.max(1, dados.length);
  const l = Math.min(24, (faixa * 0.7 - 2 * (series.length - 1)) / series.length);
  const pular = Math.ceil(38 / Math.max(1, faixa));
  const x0 = (k: number) => MARGEM.esq + faixa * k + faixa / 2;
  const grupo = l * series.length + 2 * (series.length - 1);
  return (
    <div ref={ref} className="relative">
      {w > 0 && (
        <svg width={w} height={altura} role="img" aria-label={titulo} className={cx(FOCO, aoEscolher && 'cursor-pointer')} {...eventos}>
          <Eixo ms={ms} y={y} w={w} />
          {dados.map((d, k) => (
            <g key={d.rotulo} opacity={i != null && i !== k ? 0.55 : 1}>
              {d.valores.map((v, s) => {
                const x = x0(k) - grupo / 2 + s * (l + 2);
                return (
                  <g key={series[s]}>
                    {v > 0 && <path d={coluna(x, y(v), l, base)} style={{ fill: CORES[s] }} />}
                    {v > 0 && l >= 12 && <text x={x + l / 2} y={y(v) - 5} textAnchor="middle" className="fill-chumbo-300 text-[11px]">{numero(v)}</text>}
                  </g>
                );
              })}
              {(k % pular === 0 || escolhido === k) && <text x={x0(k)} y={altura - 6} textAnchor="middle" className={cx('text-[11px]', escolhido === k ? 'fill-white font-semibold' : 'fill-chumbo-400')}>{d.rotulo}</text>}
              <rect x={MARGEM.esq + faixa * k} y={0} width={faixa} height={altura} fill="transparent" onPointerMove={() => setI(k)} onClick={() => aoEscolher?.(k)} />
            </g>
          ))}
        </svg>
      )}
      {i != null && <Dica x={x0(i)} w={w} titulo={dados[i].rotulo} linhas={series.map((nome, s) => ({ cor: CORES[s], valor: numero(dados[i].valores[s]), nome }))} />}
    </div>
  );
}

/** Linha de uma só série; a dica mostra também os detalhes de cada ponto. */
export function Linha({ titulo, pontos, nome, altura = 200, media }: {
  titulo: string;
  pontos: { rotulo: string; titulo: string; valor: number; extra?: { nome: string; valor: string }[] }[];
  nome: string;
  altura?: number;
  media?: number | null;
}) {
  const [ref, w] = useLargura();
  const id = useId();
  const { i, setI, eventos } = usePonteiro(pontos.length);
  const ms = marcas(Math.max(0, ...pontos.map((p) => p.valor)));
  const base = altura - MARGEM.base;
  const y = (v: number) => base - (v / ms.at(-1)!) * (base - MARGEM.topo);
  const ini = MARGEM.esq + 10;
  const util = w - ini - MARGEM.dir - 30;
  const x = (k: number) => (pontos.length === 1 ? ini + util / 2 : ini + (util * k) / (pontos.length - 1));
  const pular = Math.ceil(46 / Math.max(1, util / Math.max(1, pontos.length - 1)));
  const d = pontos.map((p, k) => `${k ? 'L' : 'M'}${x(k)},${y(p.valor)}`).join('');
  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setI(Math.max(0, Math.min(pontos.length - 1, Math.round(((px - ini) / Math.max(1, util)) * (pontos.length - 1)))));
  };
  const fim = pontos.length - 1;
  return (
    <div ref={ref} className="relative">
      {w > 0 && pontos.length > 0 && (
        <svg width={w} height={altura} role="img" aria-label={titulo} className={FOCO} {...eventos} onPointerMove={mover}>
          <Eixo ms={ms} y={y} w={w} />
          {media != null && <line x1={MARGEM.esq} x2={x(fim)} y1={y(media)} y2={y(media)} className="stroke-chumbo-400" strokeWidth={1.5} strokeDasharray="6 4" />}
          {pontos.length > 1 && (
            <>
              <path d={`${d}L${x(fim)},${base}L${x(0)},${base}Z`} style={{ fill: CORES[0], opacity: 0.1 }} />
              <path d={d} fill="none" style={{ stroke: CORES[0] }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </>
          )}
          {i != null && <line x1={x(i)} x2={x(i)} y1={MARGEM.topo} y2={base} className="stroke-chumbo-500" strokeWidth={1} />}
          {[...new Set([fim, ...(i != null ? [i] : [])])].map((k) => <circle key={k} cx={x(k)} cy={y(pontos[k].valor)} r={4.5} className="stroke-carvao-800" strokeWidth={2} style={{ fill: CORES[0] }} />)}
          <text x={x(fim) + 9} y={y(pontos[fim].valor) + 4} className="fill-chumbo-200 text-[11px] font-semibold">{numero(pontos[fim].valor)}</text>
          {pontos.map((p, k) => k % pular === 0 && <text key={`${id}${k}`} x={x(k)} y={altura - 6} textAnchor="middle" className="fill-chumbo-400 text-[11px]">{p.rotulo}</text>)}
        </svg>
      )}
      {i != null && pontos[i] && <Dica x={x(i)} w={w} titulo={pontos[i].titulo} linhas={[{ cor: CORES[0], valor: numero(pontos[i].valor), nome }, ...(pontos[i].extra ?? [])]} />}
    </div>
  );
}

/** Tabela simples das telas de estatística: a primeira coluna é o nome, as demais são números. */
export function Tabela({ colunas, linhas, texto = [] }: { colunas: ReactNode[]; linhas: { chave: string | number; celulas: ReactNode[]; destaque?: boolean; aoClicar?: () => void }[]; texto?: number[] }) {
  const esq = (k: number) => k === 0 || texto.includes(k);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[11px] text-chumbo-400">
            {colunas.map((c, k) => <th key={k} scope="col" className={cx('pb-2 font-medium', k > 0 && 'pl-4', esq(k) ? 'text-left' : 'text-right')}>{c}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-carvao-700 text-chumbo-200">
          {linhas.map((l) => (
            <tr key={l.chave} className={cx(l.destaque && 'font-semibold text-white')}>
              {l.celulas.map((c, k) => (
                <td key={k} className={cx('py-2 align-top', k > 0 && 'pl-4', !esq(k) && 'text-right tabular-nums')}>
                  {k === 0 && l.aoClicar ? <button type="button" onClick={l.aoClicar} className="text-left hover:text-ouro-300">{c}</button> : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
