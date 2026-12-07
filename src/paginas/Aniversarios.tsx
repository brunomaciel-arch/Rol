import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Cake, Heart, Printer, Copy } from 'lucide-react';
import { useApp, useDados, useToast } from '../lib/contexto';
import { MESES, DIAS_SEMANA, hoje } from '../lib/formato';
import { Botao, Cabecalho, Cartao, Carregando, FalhaCarga, Selo, cx } from '../components/ui';

interface Item {
  id: number;
  nome: string;
  dia: number;
  anos: number;
  proxima: string;
  telefone: string | null;
  rol?: string;
  bodas?: string | null;
}
interface Dados {
  mes: number;
  ano: number;
  nascimentos: Item[];
  bodas: Item[];
}

export function Aniversarios() {
  const { igreja } = useApp();
  const toast = useToast();
  const hj = hoje();
  const [ref, setRef] = useState({ mes: Number(hj.slice(5, 7)), ano: Number(hj.slice(0, 4)) });
  const { dados, erro, carregando } = useDados<Dados>(`/agenda/aniversarios?mes=${ref.mes}&ano=${ref.ano}`);
  const mover = (d: number) => setRef(({ mes, ano }) => {
    const m = mes + d;
    return m < 1 ? { mes: 12, ano: ano - 1 } : m > 12 ? { mes: 1, ano: ano + 1 } : { mes: m, ano };
  });

  const primeiroDia = new Date(ref.ano, ref.mes - 1, 1).getDay();
  const diasNoMes = new Date(ref.ano, ref.mes, 0).getDate();
  const celulas = [...Array(primeiroDia).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)];
  const ehHoje = (d: number) => hj === `${ref.ano}-${String(ref.mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const copiarBoletim = () => {
    if (!dados) return;
    const linhas = [
      `Aniversariantes de ${MESES[ref.mes - 1].toLowerCase()}`,
      ...dados.nascimentos.map((n) => `${String(n.dia).padStart(2, '0')} — ${n.nome}`),
      '',
      'Aniversários de casamento',
      ...dados.bodas.map((b) => `${String(b.dia).padStart(2, '0')} — ${b.nome} (${b.anos} anos${b.bodas ? `, bodas de ${b.bodas.toLowerCase()}` : ''})`),
    ];
    navigator.clipboard.writeText(linhas.join('\n')).then(() => toast('ok', 'Lista copiada para o boletim.'));
  };

  return (
    <>
      <Cabecalho
        sobretitulo="Cuidado pastoral"
        titulo="Aniversários e bodas"
        subtitulo="Nascimentos de membros comungantes e não comungantes, e aniversários de casamento."
        acoes={
          <>
            <Botao onClick={copiarBoletim} disabled={!dados}><Copy className="size-4" /> Copiar para boletim</Botao>
            <Botao onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Botao>
          </>
        }
      />
      <div className="so-impressao mb-4"><h1 className="text-xl font-semibold">{igreja?.nome} — {MESES[ref.mes - 1]} de {ref.ano}</h1></div>

      <div className="nao-imprimir mb-5 flex items-center gap-3">
        <Botao variante="fantasma" onClick={() => mover(-1)} aria-label="Mês anterior"><ChevronLeft className="size-4" /></Botao>
        <h2 className="titulo w-56 text-center text-3xl">{MESES[ref.mes - 1]} <span className="text-chumbo-500">{ref.ano}</span></h2>
        <Botao variante="fantasma" onClick={() => mover(1)} aria-label="Próximo mês"><ChevronRight className="size-4" /></Botao>
        <Botao tamanho="sm" onClick={() => setRef({ mes: Number(hj.slice(5, 7)), ano: Number(hj.slice(0, 4)) })}>Hoje</Botao>
      </div>

      {erro ? <FalhaCarga erro={erro} /> : carregando && !dados ? <Carregando /> : dados && (
        <div className="grid gap-6 xl:grid-cols-5 print:block">
          <Cartao className="nao-imprimir xl:col-span-3 [&>div]:p-3">
            <div className="grid grid-cols-7 gap-1.5">
              {DIAS_SEMANA.map((d) => <div key={d} className="pb-1 text-center text-[10px] tracking-wider text-chumbo-500 uppercase">{d}</div>)}
              {celulas.map((d, i) => {
                if (!d) return <div key={`v${i}`} />;
                const n = dados.nascimentos.filter((x) => x.dia === d);
                const b = dados.bodas.filter((x) => x.dia === d);
                return (
                  <div key={d} className={cx('min-h-24 rounded-lg border p-1.5', ehHoje(d) ? 'border-ouro-500/70 bg-ouro-900/30' : n.length || b.length ? 'border-carvao-700 bg-carvao-750/60' : 'border-carvao-700/50')}>
                    <p className={cx('mb-1 text-right font-display text-lg leading-none', ehHoje(d) ? 'text-ouro-300' : 'text-chumbo-500')}>{d}</p>
                    {n.map((x) => (
                      <Link key={'n' + x.id} to={`/membros/${x.id}`} className="mb-0.5 flex items-center gap-1 truncate rounded bg-carvao-900/60 px-1 py-0.5 text-[10.5px] text-chumbo-200 hover:text-ouro-300" title={`${x.nome} — ${x.anos} anos`}>
                        <Cake className="size-2.5 shrink-0 text-ouro-500" /> {x.nome.split(' ')[0]}
                      </Link>
                    ))}
                    {b.map((x) => (
                      <Link key={'b' + x.id} to={`/membros/${x.id}`} className="mb-0.5 flex items-center gap-1 truncate rounded bg-rose-950/40 px-1 py-0.5 text-[10.5px] text-rose-200 hover:text-white" title={`${x.nome} — ${x.anos} anos`}>
                        <Heart className="size-2.5 shrink-0" /> {x.nome.split(' ')[0]}
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>
          </Cartao>

          <div className="space-y-6 xl:col-span-2">
            <Cartao titulo={<span className="flex items-center gap-2"><Cake className="size-4 text-ouro-500" /> Aniversariantes ({dados.nascimentos.length})</span>}>
              {dados.nascimentos.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum neste mês.</p> : (
                <ul className="-my-1.5 divide-y divide-carvao-700/70">
                  {dados.nascimentos.map((n) => (
                    <li key={n.id} className="flex items-center gap-3 py-2">
                      <span className="w-7 font-display text-xl text-white tabular-nums">{String(n.dia).padStart(2, '0')}</span>
                      <Link to={`/membros/${n.id}`} className="min-w-0 flex-1 truncate text-sm text-chumbo-200 hover:text-ouro-300">{n.nome}</Link>
                      {n.rol === 'nao_comungante' && <Selo tom="info">não com.</Selo>}
                      <span className="text-xs text-chumbo-500 tabular-nums">{n.anos} anos</span>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
            <Cartao titulo={<span className="flex items-center gap-2"><Heart className="size-4 text-rose-400" /> Bodas ({dados.bodas.length})</span>}>
              {dados.bodas.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum neste mês.</p> : (
                <ul className="-my-1.5 divide-y divide-carvao-700/70">
                  {dados.bodas.map((b) => (
                    <li key={b.id} className="flex items-center gap-3 py-2">
                      <span className="w-7 font-display text-xl text-white tabular-nums">{String(b.dia).padStart(2, '0')}</span>
                      <div className="min-w-0 flex-1">
                        <Link to={`/membros/${b.id}`} className="block truncate text-sm text-chumbo-200 hover:text-ouro-300">{b.nome}</Link>
                        <p className="text-[11px] text-chumbo-500">{b.anos} anos{b.bodas ? ` · bodas de ${b.bodas.toLowerCase()}` : ''}</p>
                      </div>
                      {[25, 50, 60, 75].includes(b.anos) && <Selo tom="ouro">jubileu</Selo>}
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </div>
        </div>
      )}
    </>
  );
}
