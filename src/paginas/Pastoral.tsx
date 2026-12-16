import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PlanoVisitacao } from './Visitacao';
import { Aconselhamentos } from './Aconselhamentos';
import {
  BookOpen, Plus, Pencil, Trash2, Printer, Phone, Mail, Landmark, CalendarDays, Plane, AlertTriangle,
  Mic, Droplets, Church, HeartHandshake, GraduationCap, Gavel, Compass, Sparkles, ShieldPlus,
} from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import type { Alerta, Mandato, Opcao, Oficio } from '../lib/tipos';
import { dataBR, dataExtenso, hoje, MESES, tempoDesde } from '../lib/formato';
import {
  Abas, AreaTexto, Avatar, Barra, Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, ItemAlerta,
  Selecao, Selo, Vazio, cx,
} from '../components/ui';
import { CamposMandato } from './Governo';

// ---------------- Tipos ----------------
interface Atribuicao { rotulo: string; resumo: string; base: string }
interface TipoAto {
  atribuicao: string;
  rotulo: string;
  base: string;
  campos: string[];
  quantidade?: string;
  subtipos?: Record<string, string>;
  subtipoRotulo?: string;
  combinavel?: string;
  combinarRotulo?: string;
}
interface CatalogoPastoral {
  atribuicoes: Record<string, Atribuicao>;
  tipos: Record<string, TipoAto>;
  licencas: Record<string, { rotulo: string; base: string }>;
}
interface Pastor extends Oficio {
  telefone: string | null;
  email: string | null;
  presbiterio: string | null;
  observacoes: string | null;
  nome_livre: string | null;
  atual: Mandato | null;
  totalAtos: number;
  atos12m: number;
  panorama: Record<string, { total: number; ultimo: string | null }>;
  emLicenca: { tipo: string; rotulo: string; inicio: string; fim: string } | null;
  feriasAno: number;
  alertas: Alerta[];
}
interface Ato {
  id: number;
  tipo: string;
  subtipo: string | null;
  combinado: number;
  rotulo: string;
  atribuicao: string;
  base: string;
  data: string;
  descricao: string | null;
  local: string | null;
  pessoa_id: number | null;
  pessoa_nome: string | null;
  pessoas: string | null;
  quantidade: number | null;
  texto_biblico: string | null;
  observacao: string | null;
  quantidadeRotulo?: string | null;
}
interface Licenca { id: number; tipo: string; rotulo: string; base: string; inicio: string; fim: string; dias: number; autorizacao: string | null; observacao: string | null }

const ICONE: Record<string, typeof BookOpen> = {
  palavra: Mic, sacramentos: Droplets, culto: Church, assistencia: HeartHandshake, formacao: GraduationCap, governo: Gavel, capelania: ShieldPlus, outros: Compass,
};
const RAPIDOS = ['culto', 'pregacao', 'santa_ceia', 'visita', 'visita_enfermo', 'aconselhamento', 'reuniao_concilio', 'capelania'];
type Aba = 'atividades' | 'relatorio' | 'licencas' | 'atribuicoes';

// =====================================================================
export function Pastoral() {
  const [params, setParams] = useSearchParams();
  const secao = (['visitacao', 'aconselhamentos'] as const).find((s) => s === params.get('secao')) ?? 'pastores';
  const { dados: cat } = useDados<CatalogoPastoral>('/pastoral/catalogo');
  const { dados: pastores, erro, carregando, recarregar } = useDados<Pastor[]>('/pastoral');
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [aba, setAba] = useState<Aba>('atividades');
  const [formAto, setFormAto] = useState<{ ato?: Ato; tipo?: string; atribuicao?: string } | null>(null);
  const [formPastor, setFormPastor] = useState<{ pastor?: Pastor } | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (pastores?.length && !pastores.some((p) => p.id === selecionado)) setSelecionado(pastores[0].id);
  }, [pastores, selecionado]);

  if (erro) return <FalhaCarga erro={erro} />;
  if ((carregando && !pastores) || !cat) return <Carregando />;
  const pastor = pastores?.find((p) => p.id === selecionado) ?? null;
  const atualizar = () => {
    recarregar();
    setVersao((v) => v + 1);
  };

  return (
    <>
      <Cabecalho
        sobretitulo="Constituição da IPB · Arts. 30–42 · Princípios de Liturgia"
        titulo="Área pastoral"
        subtitulo="Registro do trabalho do pastor segundo suas funções e atribuições, com relatórios ao Conselho e ao Presbitério, e o plano de visitação às famílias."
        acoes={
          secao === 'pastores' && <>
            <Botao onClick={() => setFormPastor({})}><Plus className="size-4" /> Cadastrar pastor</Botao>
            {pastor && <Botao variante="primario" onClick={() => setFormAto({})}><Plus className="size-4" /> Registrar atividade</Botao>}
          </>
        }
      />

      <div className="nao-imprimir mb-6">
        <Abas<'pastores' | 'visitacao' | 'aconselhamentos'>
          ativa={secao}
          aoMudar={(s) => setParams(s === 'pastores' ? {} : { secao: s })}
          abas={[
            { id: 'pastores', rotulo: 'Pastores e atos pastorais' },
            { id: 'visitacao', rotulo: 'Plano de visitação' },
            { id: 'aconselhamentos', rotulo: 'Aconselhamentos' },
          ]}
        />
      </div>

      {secao === 'visitacao' ? (
        <PlanoVisitacao />
      ) : secao === 'aconselhamentos' ? (
        <Aconselhamentos />
      ) : !pastores?.length ? (
        <Cartao>
          <Vazio
            icone={<BookOpen className="size-8" />}
            titulo="Nenhum pastor cadastrado"
            texto="Cadastre o pastor da igreja — efetivo, designado, auxiliar ou evangelista — para começar a registrar os atos pastorais."
            acao={<Botao variante="primario" onClick={() => setFormPastor({})}>Cadastrar pastor</Botao>}
          />
        </Cartao>
      ) : pastor && (
        <>
          {pastores.length > 1 && (
            <div className="nao-imprimir mb-5 flex flex-wrap gap-2">
              {pastores.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setSelecionado(p.id)}
                  className={cx(
                    'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors',
                    p.id === selecionado ? 'border-ouro-500/60 bg-ouro-900/40 text-white' : 'border-carvao-700 text-chumbo-400 hover:border-chumbo-600 hover:text-chumbo-200',
                  )}
                >
                  {p.nome}
                  <span className="text-[11px] text-chumbo-500">{p.atual?.funcao_rotulo ?? 'sem mandato'}</span>
                </button>
              ))}
            </div>
          )}

          <CabecalhoPastor pastor={pastor} aoEditar={() => setFormPastor({ pastor })} />

          {pastor.alertas.length > 0 && (
            <div className="nao-imprimir mt-4 rounded-xl border border-amber-900/50 bg-amber-950/15 px-5 py-1.5">
              <div className="divide-y divide-amber-900/30">{pastor.alertas.map((a, i) => <ItemAlerta key={i} a={a} />)}</div>
            </div>
          )}

          <div className="mt-6">
            <Abas<Aba>
              ativa={aba}
              aoMudar={setAba}
              abas={[
                { id: 'atividades', rotulo: 'Atividades', n: pastor.totalAtos },
                { id: 'relatorio', rotulo: 'Relatório' },
                { id: 'licencas', rotulo: 'Férias e licenças' },
                { id: 'atribuicoes', rotulo: 'Atribuições' },
              ]}
            />
            <div className="mt-5">
              {aba === 'atividades' && <Atividades pastor={pastor} cat={cat} versao={versao} aoNovo={(tipo) => setFormAto({ tipo })} aoEditar={(ato) => setFormAto({ ato })} aoMudar={atualizar} />}
              {aba === 'relatorio' && <Relatorio pastor={pastor} versao={versao} />}
              {aba === 'licencas' && <Licencas pastor={pastor} cat={cat} aoMudar={atualizar} />}
              {aba === 'atribuicoes' && <Atribuicoes pastor={pastor} cat={cat} aoRegistrar={(atribuicao) => setFormAto({ atribuicao })} />}
            </div>
          </div>
        </>
      )}

      {secao === 'pastores' && pastor && (
        <FormAto
          aberto={!!formAto}
          pastorId={pastor.id}
          cat={cat}
          inicial={formAto}
          aoFechar={() => setFormAto(null)}
          aoSalvar={() => {
            setFormAto(null);
            atualizar();
          }}
        />
      )}
      <FormPastor
        aberto={!!formPastor}
        pastor={formPastor?.pastor}
        aoFechar={() => setFormPastor(null)}
        aoSalvar={() => {
          setFormPastor(null);
          atualizar();
        }}
      />
    </>
  );
}

// ---------------- Cabeçalho do pastor ----------------
function CabecalhoPastor({ pastor, aoEditar }: { pastor: Pastor; aoEditar: () => void }) {
  const m = pastor.atual;
  const tom = m?.estado.codigo === 'vencido' ? 'perigo' : m?.estado.codigo === 'renovar' ? 'alerta' : 'ouro';
  return (
    <section className="imprimivel nao-imprimir rounded-xl border border-ouro-600/30 bg-gradient-to-br from-ouro-900/30 via-carvao-800/80 to-carvao-800/70 p-6">
      <div className="flex flex-wrap items-start gap-5">
        <Avatar nome={pastor.nome} tamanho="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="titulo text-3xl">{pastor.nome}</h2>
            {pastor.emLicenca ? (
              <Selo tom="info"><Plane className="size-3" /> {pastor.emLicenca.rotulo} até {dataBR(pastor.emLicenca.fim)}</Selo>
            ) : m ? (
              <Selo tom="ok">Em exercício</Selo>
            ) : (
              <Selo>Sem mandato nesta igreja</Selo>
            )}
            {pastor.emerito && <Selo tom="ouro">Pastor Emérito</Selo>}
          </div>
          <p className="mt-1 text-sm text-ouro-300">{m ? m.funcao_rotulo : 'Ministro do Evangelho'}</p>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-chumbo-400">
            {pastor.data_ordenacao && <span>Ordenado em {dataBR(pastor.data_ordenacao)}{pastor.igreja_ordenacao ? ` · ${pastor.igreja_ordenacao}` : ''}</span>}
            {pastor.presbiterio && <span className="flex items-center gap-1.5"><Landmark className="size-3" /> {pastor.presbiterio}</span>}
            {pastor.telefone && <span className="flex items-center gap-1.5"><Phone className="size-3" /> {pastor.telefone}</span>}
            {pastor.email && <span className="flex items-center gap-1.5"><Mail className="size-3" /> {pastor.email}</span>}
            {pastor.pessoa_id && <Link to={`/membros/${pastor.pessoa_id}`} className="text-ouro-400 hover:text-ouro-300">Ficha de membro</Link>}
          </div>
          {m && (
            <div className="mt-4 max-w-md">
              <div className="mb-1.5 flex justify-between text-[11px] text-chumbo-500">
                <span>Mandato {dataBR(m.inicio)} → {m.fim_previsto ? dataBR(m.fim_previsto) : 'prazo do Presbitério'}</span>
                {m.estado.codigo !== 'exercicio' && <span className={tom === 'perigo' ? 'text-red-300' : 'text-amber-300'}>{m.estado.rotulo}</span>}
              </div>
              {m.progresso != null && <Barra valor={m.progresso} tom={tom} />}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-3">
          <Botao tamanho="sm" variante="fantasma" onClick={aoEditar}><Pencil className="size-3.5" /> Editar</Botao>
          <div className="grid grid-cols-2 gap-3 text-right">
            <div>
              <p className="font-display text-3xl leading-none font-semibold text-white">{pastor.atos12m}</p>
              <p className="mt-1 text-[11px] text-chumbo-500">atividades em 12 meses</p>
            </div>
            <div>
              <p className="font-display text-3xl leading-none font-semibold text-white">{pastor.feriasAno}<span className="text-base text-chumbo-500">/30</span></p>
              <p className="mt-1 text-[11px] text-chumbo-500">dias de férias no ano</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------- Atividades ----------------
function Atividades({ pastor, cat, versao, aoNovo, aoEditar, aoMudar }: {
  pastor: Pastor;
  cat: CatalogoPastoral;
  versao: number;
  aoNovo: (tipo: string) => void;
  aoEditar: (ato: Ato) => void;
  aoMudar: () => void;
}) {
  const toast = useToast();
  const ano = Number(hoje().slice(0, 4));
  const [de, setDe] = useState(`${ano}-01-01`);
  const [ate, setAte] = useState(hoje());
  const [atribuicao, setAtribuicao] = useState('');
  const { dados, carregando } = useDados<Ato[]>(`/pastoral/${pastor.id}/atos?de=${de}&ate=${ate}&atribuicao=${atribuicao}`, [versao]);

  const porMes = useMemo(() => {
    const g = new Map<string, Ato[]>();
    for (const a of dados ?? []) {
      const k = a.data.slice(0, 7);
      if (!g.has(k)) g.set(k, []);
      g.get(k)!.push(a);
    }
    return [...g.entries()];
  }, [dados]);

  const excluir = async (a: Ato) => {
    if (!confirm(`Excluir o registro “${a.rotulo}” de ${dataBR(a.data)}?`)) return;
    try {
      await api.del(`/pastoral/atos/${a.id}`);
      aoMudar();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        <span className="self-center text-xs text-chumbo-500">Registro rápido:</span>
        {RAPIDOS.map((t) => {
          const Icone = ICONE[cat.tipos[t].atribuicao];
          return (
            <button key={t} onClick={() => aoNovo(t)} className="flex items-center gap-1.5 rounded-full border border-carvao-700 bg-carvao-800 px-3 py-1.5 text-xs text-chumbo-300 transition-colors hover:border-ouro-600/50 hover:text-white">
              <Icone className="size-3.5 text-ouro-500" /> {cat.tipos[t].rotulo}
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Campo rotulo="De"><Entrada type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
        <Campo rotulo="Até"><Entrada type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
        <Campo rotulo="Atribuição" className="w-64">
          <Selecao value={atribuicao} onChange={(e) => setAtribuicao(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(cat.atribuicoes).map(([k, a]) => <option key={k} value={k}>{a.rotulo}</option>)}
          </Selecao>
        </Campo>
        <p className="pb-2 text-xs text-chumbo-500">{dados?.length ?? 0} registro(s) no período</p>
      </div>

      {carregando && !dados ? <Carregando /> : !dados?.length ? (
        <Cartao><Vazio icone={<CalendarDays className="size-7" />} titulo="Nenhuma atividade no período" texto="Use o registro rápido acima ou o botão “Registrar atividade”." /></Cartao>
      ) : (
        <div className="space-y-6">
          {porMes.map(([mes, atos]) => (
            <section key={mes}>
              <h3 className="mb-2 flex items-center gap-3 font-display text-xl text-ouro-300">
                {MESES[Number(mes.slice(5, 7)) - 1]} {mes.slice(0, 4)}
                <span className="font-sans text-[11px] text-chumbo-500">{atos.length} registro(s)</span>
                <span className="h-px flex-1 bg-carvao-700" />
              </h3>
              <div className="divide-y divide-carvao-700/70 rounded-xl border border-carvao-700 bg-carvao-800/70">
                {atos.map((a) => {
                  const Icone = a.combinado ? Church : ICONE[a.atribuicao] ?? Sparkles;
                  const t = cat.tipos[a.tipo];
                  const unidade = a.combinado ? 'presentes' : (t?.quantidade ?? 'pessoas').toLowerCase();
                  return (
                    <div key={a.id} className="group flex items-start gap-4 px-5 py-3">
                      <div className="w-12 shrink-0 text-center">
                        <p className="font-display text-2xl leading-none text-white">{a.data.slice(8, 10)}</p>
                      </div>
                      <Icone className="mt-1 size-4 shrink-0 text-ouro-500" />
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-medium text-chumbo-200">
                          {a.rotulo}
                          {a.quantidade != null && <span className="ml-2 text-xs font-normal text-chumbo-400">· {a.quantidade} {unidade}</span>}
                        </p>
                        <p className="text-xs text-chumbo-400">
                          {[
                            a.texto_biblico,
                            a.pessoa_nome,
                            a.pessoas,
                            a.local,
                            a.descricao,
                          ].filter(Boolean).join(' · ')}
                        </p>
                        {a.observacao && <p className="mt-0.5 text-xs text-chumbo-500 italic">{a.observacao}</p>}
                      </div>
                      <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <Botao tamanho="sm" variante="fantasma" onClick={() => aoEditar(a)} aria-label="Editar"><Pencil className="size-3.5" /></Botao>
                        <Botao tamanho="sm" variante="fantasma" onClick={() => excluir(a)} aria-label="Excluir"><Trash2 className="size-3.5" /></Botao>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------- Relatório ----------------
interface DadosRelatorio {
  pastor: { nome: string; presbiterio: string | null };
  de: string;
  ate: string;
  total: number;
  grupos: { atribuicao: string; rotulo: string; base: string; itens: { tipo: string; rotulo: string; quantidadeRotulo: string | null; vezes: number; quantidade: number; combinados: number }[] }[];
  atos: Ato[];
  licencas: Licenca[];
}

function periodos() {
  const h = hoje();
  const ano = Number(h.slice(0, 4));
  const mes = Number(h.slice(5, 7));
  const pad = (n: number) => String(n).padStart(2, '0');
  const ultimoDia = (y: number, m: number) => new Date(y, m, 0).getDate();
  const tri = Math.floor((mes - 1) / 3);
  const triAntIni = tri === 0 ? [ano - 1, 10] : [ano, tri * 3 - 2];
  const mesAnt = mes === 1 ? [ano - 1, 12] : [ano, mes - 1];
  return {
    mes: { rotulo: 'Este mês', de: `${ano}-${pad(mes)}-01`, ate: h },
    mes_anterior: { rotulo: 'Mês anterior', de: `${mesAnt[0]}-${pad(mesAnt[1])}-01`, ate: `${mesAnt[0]}-${pad(mesAnt[1])}-${ultimoDia(mesAnt[0], mesAnt[1])}` },
    trimestre_anterior: { rotulo: 'Trimestre anterior', de: `${triAntIni[0]}-${pad(triAntIni[1])}-01`, ate: `${triAntIni[0]}-${pad(triAntIni[1] + 2)}-${ultimoDia(triAntIni[0], triAntIni[1] + 2)}` },
    ano: { rotulo: 'Este ano', de: `${ano}-01-01`, ate: h },
    ano_anterior: { rotulo: 'Ano anterior', de: `${ano - 1}-01-01`, ate: `${ano - 1}-12-31` },
  };
}

function Relatorio({ pastor, versao }: { pastor: Pastor; versao: number }) {
  const { igreja } = useApp();
  const P = periodos();
  const [chave, setChave] = useState<keyof typeof P | 'personalizado'>('mes_anterior');
  const [custom, setCustom] = useState({ de: P.ano.de, ate: P.ano.ate });
  const [destino, setDestino] = useState<'conselho' | 'presbiterio'>('conselho');
  const [detalhado, setDetalhado] = useState(true);
  const periodo = chave === 'personalizado' ? custom : P[chave];
  const { dados, carregando } = useDados<DadosRelatorio>(`/pastoral/${pastor.id}/relatorio?de=${periodo.de}&ate=${periodo.ate}`, [versao]);

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr] print:block">
      <div className="nao-imprimir space-y-5">
        <Cartao titulo="Período">
          <div className="space-y-1.5">
            {(Object.keys(P) as (keyof typeof P)[]).map((k) => (
              <button key={k} onClick={() => setChave(k)} className={cx('block w-full rounded-md px-3 py-1.5 text-left text-sm', chave === k ? 'bg-carvao-700 text-white' : 'text-chumbo-400 hover:bg-carvao-750')}>{P[k].rotulo}</button>
            ))}
            <button onClick={() => setChave('personalizado')} className={cx('block w-full rounded-md px-3 py-1.5 text-left text-sm', chave === 'personalizado' ? 'bg-carvao-700 text-white' : 'text-chumbo-400 hover:bg-carvao-750')}>Personalizado</button>
            {chave === 'personalizado' && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Entrada type="date" value={custom.de} onChange={(e) => setCustom({ ...custom, de: e.target.value })} />
                <Entrada type="date" value={custom.ate} onChange={(e) => setCustom({ ...custom, ate: e.target.value })} />
              </div>
            )}
          </div>
        </Cartao>
        <Cartao titulo="Destinatário">
          <div className="space-y-3">
            <Caixa rotulo="Ao Conselho" dica="Relatório periódico dos atos pastorais, para registro (CI art. 36 parágrafo único)" checked={destino === 'conselho'} onChange={() => setDestino('conselho')} />
            <Caixa rotulo="Ao Presbitério" dica="Relatório anual dos atos do ministro (CI art. 38)" checked={destino === 'presbiterio'} onChange={() => setDestino('presbiterio')} />
            <div className="border-t border-carvao-700 pt-3">
              <Caixa rotulo="Incluir lista detalhada" checked={detalhado} onChange={setDetalhado} />
            </div>
          </div>
        </Cartao>
        <Botao variante="primario" className="w-full" onClick={() => window.print()}><Printer className="size-4" /> Imprimir relatório</Botao>
      </div>

      {carregando && !dados ? <Carregando /> : dados && (
        <article className="imprimivel rounded-xl border border-carvao-700 bg-carvao-800/70 p-8">
          <header className="mb-6 border-b border-carvao-700 pb-5 text-center">
            <p className="rotulo-secao">{igreja?.nome}</p>
            <h2 className="titulo mt-2 text-3xl">Relatório de atos pastorais</h2>
            <p className="mt-1 text-sm text-chumbo-300">
              {destino === 'conselho' ? 'Ao Conselho da Igreja — CI art. 36, parágrafo único' : `Ao ${dados.pastor.presbiterio || igreja?.presbiterio || 'Presbitério'} — CI art. 38`}
            </p>
            <p className="mt-3 text-sm text-chumbo-400">
              {dados.pastor.nome} · {dataBR(dados.de)} a {dataBR(dados.ate)}
            </p>
          </header>

          {dados.total === 0 ? (
            <p className="py-8 text-center text-sm text-chumbo-400">Nenhuma atividade registrada no período.</p>
          ) : (
            <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 print:grid-cols-2">
              {dados.grupos.map((g) => (
                <section key={g.atribuicao} className="break-inside-avoid">
                  <h3 className="mb-2 border-b border-carvao-700 pb-1.5 font-display text-lg text-ouro-300">{g.rotulo}</h3>
                  <table className="w-full text-sm">
                    <tbody>
                      {g.itens.map((i) => (
                        <tr key={i.tipo}>
                          <td className="py-1 text-chumbo-300">
                            {i.rotulo}
                            {i.combinados > 0 && <span className="ml-1.5 text-[10px] text-chumbo-500">({i.combinados} no mesmo culto)</span>}
                          </td>
                          <td className="py-1 text-right text-chumbo-200 tabular-nums">{i.vezes}×</td>
                          <td className="w-28 py-1 text-right text-[11px] text-chumbo-500 tabular-nums">{i.quantidadeRotulo && i.quantidade ? `${i.quantidade} ${i.quantidadeRotulo.toLowerCase()}` : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-1 text-[10px] text-chumbo-500">{g.base}</p>
                </section>
              ))}
            </div>
          )}

          {dados.licencas.length > 0 && (
            <section className="mt-8 break-inside-avoid">
              <h3 className="mb-2 border-b border-carvao-700 pb-1.5 font-display text-lg text-ouro-300">Férias e licenças no período</h3>
              {dados.licencas.map((l) => (
                <p key={l.id} className="py-0.5 text-sm text-chumbo-300">{l.rotulo}: {dataBR(l.inicio)} a {dataBR(l.fim)} ({l.dias} dias){l.autorizacao ? ` — ${l.autorizacao}` : ''}</p>
              ))}
            </section>
          )}

          {detalhado && dados.total > 0 && (
            <section className="mt-8">
              <h3 className="mb-2 border-b border-carvao-700 pb-1.5 font-display text-lg text-ouro-300">Registro detalhado</h3>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-carvao-700/60">
                  {dados.atos.map((a) => (
                    <tr key={a.id} className="break-inside-avoid">
                      <td className="w-24 py-1.5 pr-3 align-top whitespace-nowrap text-chumbo-500 tabular-nums">{dataBR(a.data)}</td>
                      <td className="w-60 py-1.5 pr-3 align-top text-chumbo-200">{a.rotulo}</td>
                      <td className="py-1.5 align-top text-chumbo-400">
                        {[a.texto_biblico, a.pessoa_nome, a.pessoas, a.local, a.descricao, a.quantidade != null ? `${a.quantidade} ${a.combinado ? 'presentes' : (a.quantidadeRotulo ?? 'pessoas').toLowerCase()}` : null].filter(Boolean).join(' · ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <footer className="mt-14 grid grid-cols-2 gap-10 text-center text-xs text-chumbo-400">
            <div><div className="mb-1.5 border-t border-chumbo-600" />{dados.pastor.nome}</div>
            <div><div className="mb-1.5 border-t border-chumbo-600" />{destino === 'conselho' ? 'Secretário do Conselho — registrado em ata' : 'Data'}</div>
          </footer>
          <p className="mt-6 text-center text-[10px] text-chumbo-500">Emitido em {dataExtenso(hoje())} · {dados.total} atividade(s)</p>
        </article>
      )}
    </div>
  );
}

// ---------------- Férias e licenças ----------------
function Licencas({ pastor, cat, aoMudar }: { pastor: Pastor; cat: CatalogoPastoral; aoMudar: () => void }) {
  const toast = useToast();
  const { dados, recarregar } = useDados<{ lista: Licenca[]; alertas: Alerta[]; feriasAno: number }>(`/pastoral/${pastor.id}/licencas`);
  const [novo, setNovo] = useState(false);
  const [v, setV] = useState<Record<string, string>>({});
  const [avisos, setAvisos] = useState<string[] | null>(null);

  const abrir = () => {
    setV({ tipo: 'ferias', inicio: hoje(), fim: hoje() });
    setAvisos(null);
    setNovo(true);
  };
  const salvar = async (confirmar = false) => {
    try {
      await api.post(`/pastoral/${pastor.id}/licencas`, { ...v, confirmar });
      toast('ok', 'Registrado.');
      setNovo(false);
      recarregar();
      aoMudar();
    } catch (e) {
      const err = e as ApiErro;
      if (err.status === 409 && err.avisos) setAvisos(err.avisos);
      else toast('erro', err.message);
    }
  };
  const excluir = async (l: Licenca) => {
    if (!confirm(`Excluir ${l.rotulo.toLowerCase()} de ${dataBR(l.inicio)}?`)) return;
    await api.del(`/pastoral/licencas/${l.id}`);
    recarregar();
    aoMudar();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Cartao titulo="Registros" acao={<Botao tamanho="sm" onClick={abrir}><Plus className="size-3.5" /> Registrar</Botao>}>
          {!dados?.lista.length ? <p className="text-sm text-chumbo-400">Nenhuma férias ou licença registrada.</p> : (
            <ul className="-my-2 divide-y divide-carvao-700">
              {dados.lista.map((l) => (
                <li key={l.id} className="group flex items-center gap-4 py-3">
                  <Plane className="size-4 shrink-0 text-ouro-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-chumbo-200">{l.rotulo} <span className="text-chumbo-500">· {l.dias} dia(s)</span></p>
                    <p className="text-xs text-chumbo-400">{dataBR(l.inicio)} a {dataBR(l.fim)}{l.autorizacao ? ` · ${l.autorizacao}` : ''}</p>
                  </div>
                  <button onClick={() => excluir(l)} className="text-chumbo-600 opacity-0 group-hover:opacity-100 hover:text-red-400" aria-label="Excluir"><Trash2 className="size-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        {!!dados?.alertas.length && <Cartao titulo="Atenção"><div className="-my-2.5 divide-y divide-carvao-700">{dados.alertas.map((a, i) => <ItemAlerta key={i} a={a} />)}</div></Cartao>}
      </div>
      <div className="space-y-6">
        <Cartao titulo={`Férias de ${hoje().slice(0, 4)}`}>
          <p className="font-display text-4xl text-white">{dados?.feriasAno ?? 0}<span className="text-lg text-chumbo-500"> / 30 dias</span></p>
          <div className="mt-3"><Barra valor={Math.min(1, (dados?.feriasAno ?? 0) / 30)} tom={(dados?.feriasAno ?? 0) > 31 ? 'alerta' : 'ouro'} /></div>
          <p className="mt-2 text-[11px] text-chumbo-500">Um mês por ano, seguido ou parceladamente, com os vencimentos (CI art. 40).</p>
        </Cartao>
        <Cartao titulo="O que diz a Constituição">
          <ul className="space-y-3 text-xs">
            {Object.entries(cat.licencas).map(([k, l]) => (
              <li key={k}><p className="text-chumbo-200">{l.rotulo}</p><p className="text-chumbo-500">{l.base}</p></li>
            ))}
          </ul>
        </Cartao>
      </div>

      <Dialogo
        aberto={novo}
        aoFechar={() => setNovo(false)}
        titulo="Férias, ausência ou licença"
        rodape={avisos ? (
          <><Botao variante="fantasma" onClick={() => setAvisos(null)}>Voltar</Botao><Botao variante="primario" onClick={() => salvar(true)}>Registrar mesmo assim</Botao></>
        ) : (
          <><Botao variante="fantasma" onClick={() => setNovo(false)}>Cancelar</Botao><Botao variante="primario" onClick={() => salvar()}>Registrar</Botao></>
        )}
      >
        {avisos ? (
          <div className="space-y-2">{avisos.map((a) => <p key={a} className="flex gap-2 rounded-md border border-amber-800/60 bg-amber-950/30 p-3 text-sm text-amber-100"><AlertTriangle className="size-4 shrink-0 text-amber-400" /> {a}</p>)}</div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <Campo rotulo="Tipo" className="col-span-2" dica={cat.licencas[v.tipo]?.base}>
              <Selecao value={v.tipo} onChange={(e) => setV({ ...v, tipo: e.target.value })}>
                {Object.entries(cat.licencas).map(([k, l]) => <option key={k} value={k}>{l.rotulo}</option>)}
              </Selecao>
            </Campo>
            <Campo rotulo="Início" obrigatorio><Entrada type="date" value={v.inicio ?? ''} onChange={(e) => setV({ ...v, inicio: e.target.value })} /></Campo>
            <Campo rotulo="Fim" obrigatorio><Entrada type="date" value={v.fim ?? ''} onChange={(e) => setV({ ...v, fim: e.target.value })} /></Campo>
            <Campo rotulo="Autorização / comunicação" className="col-span-2" dica="Ex.: ata do Conselho, comunicado ao Vice-Presidente, decisão do Presbitério">
              <Entrada value={v.autorizacao ?? ''} onChange={(e) => setV({ ...v, autorizacao: e.target.value })} />
            </Campo>
            <Campo rotulo="Observação" className="col-span-2"><AreaTexto rows={2} value={v.observacao ?? ''} onChange={(e) => setV({ ...v, observacao: e.target.value })} /></Campo>
          </div>
        )}
      </Dialogo>
    </div>
  );
}

// ---------------- Atribuições ----------------
function Atribuicoes({ pastor, cat, aoRegistrar }: { pastor: Pastor; cat: CatalogoPastoral; aoRegistrar: (atribuicao: string) => void }) {
  return (
    <>
      <p className="mb-5 max-w-3xl text-sm text-chumbo-400">
        Panorama dos últimos 12 meses por atribuição do ministro. Funções privativas: administrar os sacramentos, invocar a bênção apostólica, celebrar o casamento religioso com efeito civil e orientar a liturgia (CI art. 31).
      </p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Object.entries(cat.atribuicoes).map(([k, a]) => {
          const Icone = ICONE[k] ?? Sparkles;
          const p = pastor.panorama[k];
          const tipos = Object.values(cat.tipos).filter((t) => t.atribuicao === k);
          return (
            <section key={k} className="flex flex-col rounded-xl border border-carvao-700 bg-carvao-800/70 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 items-center justify-center rounded-lg border border-ouro-600/30 bg-ouro-900/30"><Icone className="size-4 text-ouro-400" /></div>
                  <h3 className="font-medium text-white">{a.rotulo}</h3>
                </div>
                <p className="font-display text-3xl leading-none text-white">{p?.total ?? 0}</p>
              </div>
              <p className="mt-3 text-sm text-chumbo-300">{a.resumo}</p>
              <p className="mt-1 text-[11px] text-ouro-600">{a.base}</p>
              <p className="mt-3 text-[11px] text-chumbo-500">{tipos.map((t) => t.rotulo).join(' · ')}</p>
              <div className="mt-auto flex items-center justify-between pt-4">
                <span className="text-[11px] text-chumbo-500">{p?.ultimo ? `Último registro ${tempoDesde(p.ultimo + 'T12:00:00')}` : 'Sem registros em 12 meses'}</span>
                <Botao tamanho="sm" variante="fantasma" onClick={() => aoRegistrar(k)}><Plus className="size-3.5" /> Registrar</Botao>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

// ---------------- Formulário de ato ----------------
function FormAto({ aberto, pastorId, cat, inicial, aoFechar, aoSalvar }: {
  aberto: boolean;
  pastorId: number;
  cat: CatalogoPastoral;
  inicial: { ato?: Ato; tipo?: string; atribuicao?: string } | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const toast = useToast();
  const { dados: opcoes } = useDados<Opcao[]>(aberto ? '/membros/opcoes' : null);
  const [v, setV] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [continuar, setContinuar] = useState(false);

  useEffect(() => {
    if (!aberto || !inicial) return;
    if (inicial.ato) {
      const a = inicial.ato;
      setV({
        tipo: a.tipo, subtipo: a.subtipo ?? '', combinado: a.combinado ? '1' : '', data: a.data, descricao: a.descricao ?? '', local: a.local ?? '', pessoa_id: a.pessoa_id ? String(a.pessoa_id) : '',
        pessoas: a.pessoas ?? '', quantidade: a.quantidade != null ? String(a.quantidade) : '', texto_biblico: a.texto_biblico ?? '', observacao: a.observacao ?? '',
      });
    } else {
      const primeiro = inicial.atribuicao ? Object.keys(cat.tipos).find((k) => cat.tipos[k].atribuicao === inicial.atribuicao) : undefined;
      setV({ tipo: inicial.tipo ?? primeiro ?? '', data: hoje() });
    }
  }, [aberto, inicial, cat]);

  const t = v.tipo ? cat.tipos[v.tipo] : null;
  const combinado = !!t?.combinavel && v.combinado === '1';
  const par = combinado && t?.combinavel ? cat.tipos[t.combinavel] : null;
  // Com a união pregação + culto, o formulário reúne os campos dos dois registros.
  const tem = (c: string) => !!t?.campos.includes(c) || !!par?.campos.includes(c);
  const rotuloQtd = combinado ? 'Presentes' : t?.quantidade ?? 'Quantidade';
  const campo = (k: string) => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });

  const salvar = async () => {
    setSalvando(true);
    try {
      if (inicial?.ato) await api.put(`/pastoral/atos/${inicial.ato.id}`, v);
      else await api.post(`/pastoral/${pastorId}/atos`, v);
      toast('ok', combinado ? 'Pregação e direção de culto registradas.' : 'Atividade registrada.');
      if (continuar && !inicial?.ato) setV({ tipo: v.tipo, data: v.data, combinado: v.combinado ?? '' });
      else aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial?.ato ? 'Editar atividade' : 'Registrar atividade pastoral'}
      subtitulo="Registro do trabalho do ministro, para relatório ao Conselho (CI art. 36 parágrafo único)."
      largura="max-w-2xl"
      rodape={
        <>
          {!inicial?.ato && <div className="mr-auto"><Caixa rotulo="Registrar outra em seguida" checked={continuar} onChange={setContinuar} /></div>}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} carregando={salvando} disabled={!v.tipo || !v.data || (!!t?.subtipos && !v.subtipo)}>Salvar</Botao>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Atividade" obrigatorio className="col-span-2" dica={t?.base}>
          <Selecao value={v.tipo ?? ''} onChange={(e) => setV({ ...v, tipo: e.target.value, subtipo: '', combinado: '' })}>
            <option value="">Selecione…</option>
            {Object.entries(cat.atribuicoes).map(([ak, a]) => (
              <optgroup key={ak} label={a.rotulo}>
                {Object.entries(cat.tipos).filter(([, ti]) => ti.atribuicao === ak).map(([k, ti]) => <option key={k} value={k}>{ti.rotulo}</option>)}
              </optgroup>
            ))}
          </Selecao>
        </Campo>
        {t?.combinavel && (
          <div className="col-span-2 rounded-lg border border-ouro-600/30 bg-ouro-900/20 px-4 py-3">
            <Caixa
              rotulo={t.combinarRotulo ?? 'Unir registros'}
              dica="Um só registro que conta como Pregação e como Direção de culto público no relatório."
              checked={combinado}
              onChange={(x) => setV({ ...v, combinado: x ? '1' : '' })}
            />
          </div>
        )}
        {t?.subtipos && (
          <Campo rotulo={t.subtipoRotulo ?? 'Tipo'} obrigatorio className="col-span-2">
            <Selecao {...campo('subtipo')}>
              <option value="">Selecione…</option>
              {Object.entries(t.subtipos).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
            </Selecao>
          </Campo>
        )}
        <Campo rotulo="Data" obrigatorio><Entrada type="date" max={hoje()} {...campo('data')} /></Campo>
        {tem('quantidade') ? (
          <Campo rotulo={rotuloQtd}><Entrada type="number" min={0} {...campo('quantidade')} /></Campo>
        ) : <div />}
        {tem('texto_biblico') && <Campo rotulo="Texto bíblico" className="col-span-2"><Entrada {...campo('texto_biblico')} placeholder="Ex.: Romanos 8.28-39" /></Campo>}
        {tem('pessoa') && (
          <Campo rotulo="Membro (opcional)" dica="Vincula o registro à ficha do membro">
            <Selecao {...campo('pessoa_id')}>
              <option value="">—</option>
              {opcoes?.filter((o) => o.noRol).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </Selecao>
          </Campo>
        )}
        {(tem('pessoas') || tem('pessoa')) && <Campo rotulo="Pessoas envolvidas" className={tem('pessoa') ? '' : 'col-span-2'}><Entrada {...campo('pessoas')} placeholder="Nomes, família…" /></Campo>}
        {tem('local') && <Campo rotulo="Local / ocasião" className="col-span-2"><Entrada {...campo('local')} placeholder="Templo, residência, hospital, congregação…" /></Campo>}
        <Campo rotulo="Tema / descrição" className="col-span-2"><Entrada {...campo('descricao')} /></Campo>
        <Campo rotulo="Observação" className="col-span-2" dica="Evite registrar aqui o conteúdo de conversas reservadas.">
          <AreaTexto rows={2} {...campo('observacao')} />
        </Campo>
      </div>
    </Dialogo>
  );
}

// ---------------- Formulário do pastor ----------------
function FormPastor({ aberto, pastor, aoFechar, aoSalvar }: { aberto: boolean; pastor?: Pastor; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const { dados: opcoes } = useDados<Opcao[]>(aberto ? '/membros/opcoes' : null);
  const [v, setV] = useState<Record<string, string>>({});
  const [m, setM] = useState<Record<string, string>>({});
  const [comMandato, setComMandato] = useState(true);
  const edicao = !!pastor;

  useEffect(() => {
    if (!aberto) return;
    if (pastor) {
      setV({
        nome_livre: pastor.nome_livre ?? '', data_ordenacao: pastor.data_ordenacao ?? '', igreja_ordenacao: pastor.igreja_ordenacao ?? '',
        presbiterio: pastor.presbiterio ?? '', telefone: pastor.telefone ?? '', email: pastor.email ?? '', observacoes: pastor.observacoes ?? '',
      });
    } else {
      setV({});
      setM({ funcao: 'pastor_efetivo', inicio: hoje() });
      setComMandato(true);
    }
  }, [aberto, pastor]);

  const campo = (k: string) => ({ value: v[k] ?? '', onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });

  const salvar = async () => {
    try {
      if (edicao) await api.put(`/pastoral/pastores/${pastor!.id}`, v);
      else await api.post('/governo/oficios', { ...v, oficio: 'ministro', mandato: comMandato ? m : null, confirmar: true });
      toast('ok', edicao ? 'Dados do pastor atualizados.' : 'Pastor cadastrado.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };

  const homens = opcoes?.filter((o) => o.noRol && o.genero === 'M') ?? [];

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      largura="max-w-2xl"
      titulo={edicao ? 'Dados do pastor' : 'Cadastrar pastor'}
      subtitulo="O ministro é membro do Presbitério; para fins civis, é considerado membro da igreja de que é pastor (CI art. 27 §2)."
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>{edicao ? 'Salvar' : 'Cadastrar'}</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        {!edicao && (
          <Campo rotulo="Membro do rol (se constar)" className="col-span-2">
            <Selecao {...campo('pessoa_id')}>
              <option value="">— não consta do rol local —</option>
              {homens.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </Selecao>
          </Campo>
        )}
        {(!v.pessoa_id && (!edicao || !pastor?.pessoa_id)) && (
          <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada {...campo('nome_livre')} placeholder="Rev. …" /></Campo>
        )}
        <Campo rotulo="Data da ordenação"><Entrada type="date" {...campo('data_ordenacao')} /></Campo>
        <Campo rotulo="Ordenado por / em"><Entrada {...campo('igreja_ordenacao')} placeholder="Presbitério de …" /></Campo>
        <Campo rotulo="Presbitério de jurisdição" className="col-span-2"><Entrada {...campo('presbiterio')} /></Campo>
        <Campo rotulo="Telefone"><Entrada {...campo('telefone')} /></Campo>
        <Campo rotulo="E-mail"><Entrada type="email" {...campo('email')} /></Campo>
        {edicao && <Campo rotulo="Observações" className="col-span-2"><AreaTexto rows={2} {...campo('observacoes')} /></Campo>}
        {!edicao && (
          <>
            <div className="col-span-2 mt-2 border-t border-carvao-700 pt-4">
              <Caixa rotulo="Registrar o mandato nesta igreja" dica="Efetivo eleito: até 5 anos (CI art. 34 a) · Auxiliar: 1 ano (art. 34 c) · Designado/Evangelista: prazo do Presbitério" checked={comMandato} onChange={setComMandato} />
            </div>
            {comMandato && <CamposMandato oficio="ministro" m={m} setM={setM} />}
          </>
        )}
        {edicao && <p className="col-span-2 text-xs text-chumbo-500">Mandatos, reeleições e encerramentos são registrados em <Link to="/governo" className="text-ouro-400">Oficiais e governo</Link>.</p>}
      </div>
    </Dialogo>
  );
}

// Exportado para a ficha do membro.
export function CuidadoPastoral({ pessoaId }: { pessoaId: number }) {
  const { dados } = useDados<(Ato & { pastor_nome: string })[]>(`/pastoral/membro/${pessoaId}`);
  if (!dados?.length) return null;
  return (
    <Cartao titulo="Cuidado pastoral" subtitulo="Atividades do pastor vinculadas a este membro" acao={<Link to="/pastoral" className="text-xs text-ouro-400">Área pastoral</Link>}>
      <ul className="-my-1.5 space-y-2">
        {dados.slice(0, 8).map((a) => (
          <li key={a.id} className="text-sm">
            <span className="text-chumbo-500 tabular-nums">{dataBR(a.data)}</span> <span className="text-chumbo-200">{a.rotulo}</span>
            <span className="block text-[11px] text-chumbo-500">{a.pastor_nome}</span>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
