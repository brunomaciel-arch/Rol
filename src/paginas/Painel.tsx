import { Link } from 'react-router-dom';
import { Cake, Heart, ArrowRight, UserPlus, ShieldCheck } from 'lucide-react';
import { useApp, useDados } from '../lib/contexto';
import type { Alerta } from '../lib/tipos';
import { dataBR, dataExtenso, diaSemana, hoje } from '../lib/formato';
import { Cabecalho, Cartao, Carregando, Estatistica, FalhaCarga, ItemAlerta, Selo, Vazio, Botao } from '../components/ui';
import { AvisoProtecao } from '../components/AvisoProtecao';
import { BuscaPainel } from '../components/Busca';

interface Aniv {
  id: number;
  nome: string;
  proxima: string;
  anos: number;
  bodas?: string | null;
  rol?: string;
}
interface DadosPainel {
  totais: { comungantes: number; naoComungantes: number; plenaComunhao: number; rolSeparado: number; disciplina: number; congregacoes: number };
  alertas: Alerta[];
  semana: { nascimentos: Aniv[]; bodas: Aniv[]; ate: string };
  recentes: { id: number; tipo: string; data: string; pessoa_id: number; pessoa_nome: string }[];
}

export function Painel() {
  const { igreja, catalogo } = useApp();
  const { dados, erro, carregando } = useDados<DadosPainel>('/agenda/painel');
  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !dados) return <Carregando />;
  if (!dados) return null;
  const t = dados.totais;
  const total = t.comungantes + t.naoComungantes;
  const hj = hoje();

  return (
    <>
      <Cabecalho
        sobretitulo={dataExtenso(hj)}
        titulo={igreja?.nome ?? 'Painel'}
        subtitulo={[igreja?.presbiterio, igreja?.cidade && `${igreja.cidade}${igreja.uf ? ' – ' + igreja.uf : ''}`].filter(Boolean).join(' · ') || undefined}
        acoes={
          <Link to="/rol?novo=1">
            <Botao variante="primario"><UserPlus className="size-4" /> Receber membro</Botao>
          </Link>
        }
      />

      <AvisoProtecao />

      {total === 0 ? (
        <Cartao>
          <Vazio
            icone={<UserPlus className="size-8" />}
            titulo="O rol ainda está vazio"
            texto="Comece recebendo o primeiro membro — ou traga o rol que a igreja já tem numa planilha (Excel ou CSV). Cada recepção fica registrada no histórico com sua forma de admissão (CI art. 16–17)."
            acao={
              <div className="flex gap-2">
                <Link to="/rol/importar"><Botao>Importar de planilha</Botao></Link>
                <Link to="/rol?novo=1"><Botao variante="primario">Receber primeiro membro</Botao></Link>
              </div>
            }
          />
        </Cartao>
      ) : (
        <>
          <div className="mb-6"><BuscaPainel /></div>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Estatistica destaque rotulo="Comungantes" valor={t.comungantes} detalhe={`${t.plenaComunhao} em plena comunhão`} />
            <Estatistica rotulo="Não comungantes" valor={t.naoComungantes} detalhe="menores batizados na infância" />
            <Estatistica rotulo="Disciplina" valor={t.disciplina} detalhe="sob processo ou afastados" />
            <Estatistica rotulo="Rol separado" valor={t.rolSeparado} detalhe={t.congregacoes ? `${t.congregacoes} congregação(ões) no rol` : 'paradeiro ignorado'} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Cartao
              className="lg:col-span-3"
              titulo="Pendências do Conselho"
              subtitulo="Geradas automaticamente a partir do histórico e dos mandatos"
              acao={dados.alertas.length ? <Selo tom="alerta">{dados.alertas.length}</Selo> : undefined}
            >
              {dados.alertas.length === 0 ? (
                <div className="flex items-center gap-3 py-4 text-sm text-chumbo-300">
                  <ShieldCheck className="size-5 text-emerald-400" /> Nenhuma pendência. Rol e mandatos em ordem.
                </div>
              ) : (
                <div className="-my-2.5 max-h-[420px] divide-y divide-carvao-700 overflow-y-auto pr-1">
                  {dados.alertas.map((a, i) => (
                    <ItemAlerta key={i} a={a}>
                      {a.pessoa?.id ? (
                        <Link to={`/membros/${a.pessoa.id}`} className="font-medium text-white hover:text-ouro-300">{a.pessoa.nome}</Link>
                      ) : a.pessoa ? (
                        <span className="font-medium text-white">{a.pessoa.nome}</span>
                      ) : null}
                      {a.oficial && <Selo className="ml-2" tom="ouro">oficial</Selo>}
                    </ItemAlerta>
                  ))}
                </div>
              )}
            </Cartao>

            <Cartao className="lg:col-span-2" titulo="Próximos 7 dias" subtitulo={`até ${dataBR(dados.semana.ate)}`} acao={<Link to="/aniversarios" className="text-xs text-ouro-400 hover:text-ouro-300">Calendário</Link>}>
              {dados.semana.nascimentos.length + dados.semana.bodas.length === 0 ? (
                <p className="py-4 text-sm text-chumbo-400">Nenhum aniversário nos próximos dias.</p>
              ) : (
                <ul className="-my-1 space-y-1">
                  {[...dados.semana.nascimentos.map((n) => ({ ...n, tipo: 'nasc' as const })), ...dados.semana.bodas.map((b) => ({ ...b, tipo: 'bodas' as const }))]
                    .sort((a, b) => (a.proxima < b.proxima ? -1 : 1))
                    .map((x) => (
                      <li key={x.tipo + x.id} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-carvao-750">
                        <div className="w-11 text-center">
                          <p className="font-display text-2xl leading-none text-white">{x.proxima.slice(8, 10)}</p>
                          <p className="text-[10px] text-chumbo-500 uppercase">{x.proxima === hj ? 'hoje' : diaSemana(x.proxima)}</p>
                        </div>
                        {x.tipo === 'nasc' ? <Cake className="size-4 text-ouro-500" /> : <Heart className="size-4 text-rose-400" />}
                        <div className="min-w-0 flex-1">
                          <Link to={`/membros/${x.id}`} className="block truncate text-sm text-chumbo-200 hover:text-white">{x.nome}</Link>
                          <p className="text-[11px] text-chumbo-500">{x.tipo === 'nasc' ? `${x.anos} anos` : `${x.anos} anos de casados${x.bodas ? ` · bodas de ${x.bodas.toLowerCase()}` : ''}`}</p>
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </Cartao>
          </div>

          <Cartao className="mt-6" titulo="Últimos lançamentos" acao={<Link to="/movimentacoes" className="flex items-center gap-1 text-xs text-ouro-400 hover:text-ouro-300">Ver todos <ArrowRight className="size-3" /></Link>}>
            <div className="-my-2 divide-y divide-carvao-700">
              {dados.recentes.map((r) => (
                <div key={r.id} className="flex items-center gap-4 py-2.5 text-sm">
                  <span className="w-24 text-chumbo-500 tabular-nums">{dataBR(r.data)}</span>
                  <span className="w-64 truncate text-chumbo-300">{catalogo?.tipos[r.tipo]?.rotulo ?? r.tipo}</span>
                  <Link to={`/membros/${r.pessoa_id}`} className="truncate text-white hover:text-ouro-300">{r.pessoa_nome}</Link>
                </div>
              ))}
            </div>
          </Cartao>
        </>
      )}
    </>
  );
}
