// Impressão / PDF dos relatórios anuais: as páginas do próprio modelo da IPB, desenhadas a partir da
// planilha preenchida. Sem o modelo guardado, sai uma versão simples com as mesmas respostas.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { calcularTotais, hmt, totalDoGrupo, valorTexto, type GrupoRel, type ParteRel, type RelatorioIgreja, type RelatorioMinistro, type Totais, type Valores } from '../lib/relatorioAnual';
import { Erro, Moldura } from './Imprimir';

interface Trecho { t: string; f?: string; tam?: number; cor?: string; b?: 1; i?: 1; u?: 1 }
interface Texto extends Omit<Trecho, 't'> { x: number; y: number; w: number; h: string; v: string; q: 0 | 1; r: number; emp?: 1; aj?: 1; m?: 1; t: string | Trecho[] }
interface Pagina {
  fundos: { x: number; y: number; w: number; h: number; cor: string }[];
  linhas: { x1: number; y1: number; x2: number; y2: number; e: number; cor: string; t: boolean }[];
  textos: (Texto & { alt: number })[];
  imagens: { x: number; y: number; w: number; h: number; src: string }[];
  caixas: { x: number; y: number; l: number; s: 0 | 1 }[];
}
interface Paginas { titulo: string; paginas: Pagina[] }

const FAMILIA: Record<string, string> = { 'arial narrow': "'Arial Narrow', 'Liberation Sans Narrow', Arial, 'Liberation Sans', sans-serif", calibri: "Calibri, Carlito, Arial, 'Liberation Sans', sans-serif" };
// A cor vai também numa variável: a impressão do aplicativo troca as cores de tudo, menos destas páginas.
const letra = (x: Omit<Trecho, 't'>): CSSProperties => ({
  ...({ '--cor': x.cor } as CSSProperties),
  fontFamily: FAMILIA[(x.f ?? '').toLowerCase()] ?? "Arial, 'Liberation Sans', Helvetica, sans-serif",
  fontSize: x.tam ? `${x.tam}pt` : undefined,
  color: x.cor,
  fontWeight: x.b ? 700 : 400,
  fontStyle: x.i ? 'italic' : 'normal',
  textDecoration: x.u ? 'underline' : 'none',
});

function PaginaIPB({ p }: { p: Pagina }) {
  const ref = useRef<HTMLDivElement>(null);
  // Texto maior que o campo: diminui a letra até caber (o formulário tem tamanho fixo).
  // Os rótulos do modelo só cedem um pouco, para compensar a diferença de fontes entre computadores.
  useLayoutEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>('[data-ajustar]').forEach((el) => {
      const caixa = el.parentElement!;
      let tam = parseFloat(el.style.fontSize);
      const minimo = tam * Number(el.dataset.ajustar);
      while (tam > minimo && (el.scrollWidth > caixa.clientWidth + 1 || el.offsetHeight > caixa.clientHeight + 1)) {
        tam -= 0.25;
        el.style.fontSize = `${tam}pt`;
      }
    });
  }, [p]);
  return (
    <div className="pagina-ipb" ref={ref}>
      <svg viewBox="0 0 595.3 841.9" aria-hidden>
        {p.fundos.map((f, i) => <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} fill={f.cor} />)}
        {p.imagens.map((f, i) => <image key={i} x={f.x} y={f.y} width={f.w} height={f.h} href={f.src} preserveAspectRatio="none" />)}
        {p.linhas.map((l, i) => <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.cor} strokeWidth={l.e} strokeLinecap="square" strokeDasharray={l.t ? '1 1.5' : undefined} />)}
        {p.caixas.map((c, i) => (
          <g key={i} stroke="#000" fill="none">
            <rect x={c.x} y={c.y} width={c.l} height={c.l} fill="#fff" strokeWidth={0.6} />
            {c.s === 1 && <path d={`M${c.x + 1.3} ${c.y + 1.3}l${c.l - 2.6} ${c.l - 2.6}m0 ${2.6 - c.l}l${2.6 - c.l} ${c.l - 2.6}`} strokeWidth={1.1} />}
          </g>
        ))}
      </svg>
      {p.textos.map((t, i) => {
        const lado = t.h === 'center' || t.h === 'centerContinuous' ? 'center' : t.h === 'right' ? 'flex-end' : 'flex-start';
        return (
          <div
            key={i}
            style={{
              position: 'absolute', left: `${t.x}pt`, top: `${t.y}pt`, width: `${t.w}pt`, height: `${t.alt}pt`, display: 'flex', boxSizing: 'border-box',
              padding: `0.4pt ${1.2 + (t.h === 'right' ? t.r : 0)}pt 0.4pt ${1.2 + (t.h === 'right' ? 0 : t.r)}pt`,
              justifyContent: lado, alignItems: t.v === 'top' ? 'flex-start' : t.v === 'center' ? 'center' : 'flex-end',
            }}
          >
            <span
              data-ajustar={t.aj || t.emp ? 0.55 : t.m || t.q ? 0.8 : undefined}
              style={{
                ...letra(t), lineHeight: t.emp ? 1.02 : 1.18, whiteSpace: t.emp ? 'pre' : t.q ? 'pre-wrap' : 'pre', maxWidth: t.q ? '100%' : undefined, overflowWrap: t.q ? 'anywhere' : undefined,
                textAlign: lado === 'center' ? 'center' : lado === 'flex-end' ? 'right' : 'left', flexShrink: 0,
              }}
            >
              {typeof t.t === 'string' ? (t.emp ? [...t.t].join('\n') : t.t) : t.t.map((k, j) => <span key={j} style={k.f ? { ...letra(k), fontSize: `${(k.tam ?? 1) / (t.tam ?? 1)}em` } : undefined}>{k.t}</span>)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Relatorio({ url, urlSimples, nome }: { url: string; urlSimples: string; nome: string }) {
  const [p, setP] = useState<Paginas | null>(null);
  const [simples, setSimples] = useState<(RelatorioIgreja | RelatorioMinistro) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<Paginas>(url).then(setP).catch((e: ApiErro) => {
      if (e.codigo !== 'SEM_MODELO') return setErro(e.message);
      api.get<RelatorioIgreja | RelatorioMinistro>(urlSimples).then(setSimples).catch((x: ApiErro) => setErro(x.message));
    });
  }, [url, urlSimples]);
  if (erro) return <Erro texto={erro} />;
  if (simples) {
    return (
      <Moldura titulo={nome} nomeArquivo={nome} pronto margem="12mm 13mm" aviso="Esta é a versão simples. Para imprimir o formulário da IPB, volte e escolha o modelo em branco.">
        <VersaoSimples r={simples} />
      </Moldura>
    );
  }
  return (
    <Moldura titulo={p?.titulo ?? nome} nomeArquivo={nome} pronto={!!p}>
      {p?.paginas.map((x, i) => <PaginaIPB key={i} p={x} />)}
    </Moldura>
  );
}

export function ImprimirRelatorioAnual() {
  const { ano } = useParams();
  return <Relatorio url={`/relatorio-anual/${ano}/paginas`} urlSimples={`/relatorio-anual/${ano}`} nome={`Relatorio da igreja ${ano}`} />;
}

export function ImprimirRelatorioMinistro() {
  const { ano } = useParams();
  const [q] = useSearchParams();
  const o = Number(q.get('oficio')) || '';
  return <Relatorio url={`/gabinete/relatorio/${ano}/paginas?oficio=${o}`} urlSimples={`/gabinete/relatorio/${ano}?oficio=${o}`} nome={`Relatorio do ministro ${ano}`} />;
}

// ---------------------------------------------------------------- versão simples (sem o modelo da IPB)
function VersaoSimples({ r }: { r: RelatorioIgreja | RelatorioMinistro }) {
  const igreja = 'anexos' in r ? r : null;
  const tot = calcularTotais(r.modelo, r.valores);
  const ordem = igreja ? ['geral', 'conselho', 'estatistica'] : ['pessoais', 'numeros', 'avaliacao'];
  const partes = ordem.map((p) => r.modelo.find((x) => x.parte === p)!).filter((p) => !(igreja?.tipo === 'presbiteriana' && p.parte === 'estatistica'));
  const blocos: { titulo: string; parte: ParteRel; valores: Valores }[] = partes.map((p) => ({ titulo: p.titulo, parte: p, valores: r.valores }));
  if (igreja?.tipo === 'igreja') {
    const c = r.modelo.find((p) => p.parte === 'conselho')!;
    const filtrada = { ...c, secoes: c.secoes.map((s) => ({ ...s, grupos: s.grupos.map((g) => ({ ...g, campos: g.campos.filter((x) => igreja.camposAnexo.includes(x.id)) })).filter((g) => g.campos.length) })) };
    for (const a of igreja.anexos) blocos.push({ titulo: `Anexo: ${a.nome}`, parte: filtrada, valores: a.valores });
  }
  return (
    <div className="papel-lista" style={{ fontSize: '9pt' }}>
      {blocos.map((b, i) => (
        <section key={i} className={i ? 'quebra' : undefined}>
          <div style={{ textAlign: 'center', borderBottom: '1.5px solid #000', paddingBottom: '2mm', marginBottom: '3mm' }}>
            <p style={{ margin: 0, fontSize: '8.5pt', letterSpacing: '0.08em' }}>IGREJA PRESBITERIANA DO BRASIL</p>
            <h1 style={{ textTransform: 'uppercase' }}>{b.titulo}</h1>
            <p style={{ margin: 0 }}>Ano: <b>{r.ano}</b> · {String((igreja ? r.valores.ident_nome : r.valores.nome) ?? '')}</p>
          </div>
          {b.parte.secoes.map((s) => <div key={s.id}><h2>{s.titulo}</h2>{s.grupos.map((g, j) => <GrupoSimples key={j} g={g} v={b.valores} tot={tot} />)}</div>)}
        </section>
      ))}
      <p style={{ marginTop: '18mm', textAlign: 'center' }}>_______________________________________________<br />{String((igreja ? r.valores.sec_nome : r.valores.assinatura) || 'Assinatura')}</p>
    </div>
  );
}

function GrupoSimples({ g, v, tot }: { g: GrupoRel; v: Valores; tot: Totais }) {
  if (g.campos.every((c) => c.tipo === 'hmt')) {
    const linha = (rot: string, x: { h: number; m: number; t: number }, forte = false) => <tr key={rot} style={forte ? { fontWeight: 700 } : undefined}><td>{rot}</td><td className="num">{x.h}</td><td className="num">{x.m}</td><td className="num">{x.t}</td></tr>;
    return (
      <>
        {g.titulo && <h3>{g.titulo}</h3>}
        <table>
          <thead><tr><th />{['Homens', 'Mulheres', 'Total'].map((x) => <th key={x} className="num" style={{ width: '20mm' }}>{x}</th>)}</tr></thead>
          <tbody>
            {g.campos.map((c) => linha(c.rotulo, hmt(v[c.id])))}
            {g.total && linha(g.total, totalDoGrupo(g, v), true)}
            {g.especial === 'resumoRol' && [linha('Diferença dos comungantes', tot.difCom, true), linha('Diferença dos não comungantes', tot.difNc, true), linha('Rol atual', tot.rolAtual, true)]}
          </tbody>
        </table>
      </>
    );
  }
  return (
    <>
      {g.titulo && <h3>{g.titulo}</h3>}
      <table>
        <tbody>
          {g.campos.map((c) => ((c.linhas ?? 1) > 1 ? (
            <tr key={c.id}><td colSpan={2} style={{ whiteSpace: 'pre-wrap' }}><b>{c.rotulo}</b>{'\n'}{valorTexto(c, v, tot)}</td></tr>
          ) : (
            <tr key={c.id} style={c.tipo === 'total' ? { fontWeight: 700 } : undefined}>
              <td style={{ width: '62%' }}>{c.rotulo}</td>
              <td className={c.tipo === 'texto' ? undefined : 'num'} style={c.tipo === 'texto' ? { whiteSpace: 'pre-wrap' } : undefined}>{valorTexto(c, v, tot)}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </>
  );
}
