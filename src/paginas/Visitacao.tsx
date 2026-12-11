// Plano de visitação (Área pastoral): prioridades, agenda, distribuição das famílias e histórico.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, Home, MapPin, Phone, Printer, Search, Shuffle, Wand2, X, CalendarClock, Settings2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, hoje, tempoDesde } from '../lib/formato';
import { useBuscaMembros } from '../components/Busca';
import { Abas, AreaTexto, Botao, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, Estatistica, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

export interface Visitante {
  id: number;
  nome: string;
  tipo: 'pastor' | 'presbitero' | 'diacono' | 'outro';
  familias: number;
  atrasadas: number;
  planejadas: number;
}
interface Familia {
  id: number;
  nome: string;
  titular: { id: number; nome: string };
  membros: { id: number; nome: string; idade: number | null; rol: string | null; situacao: string }[];
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  telefone: string | null;
  congregacao: string | null;
  ultimaVisita: { data: string; por: string | null } | null;
  diasSemVisita: number | null;
  emDia: boolean;
  motivos: string[];
  prioridade: number;
  responsavel: { id: number; nome: string; tipo: string; inativo?: boolean } | null;
  proxima: { id: number; data: string | null; visitante: string | null; motivo: string } | null;
}
interface Painel {
  ref: string;
  intervalo: number;
  motivos: Record<string, { rotulo: string }>;
  familias: Familia[];
  visitantes: Visitante[];
  resumo: { familias: number; pessoas: number; emDia: number; semVisita: number; semResponsavel: number; urgentes: number; planejadas: number; atrasadasNoPlano: number; realizadasAno: number; porOficiais: number };
}
interface Visita {
  id: number;
  pessoa_id: number;
  pessoa_nome: string;
  visitante_id: number | null;
  visitante_nome: string | null;
  visitante_tipo: string | null;
  motivo: string;
  motivo_rotulo: string;
  urgente: number;
  data_prevista: string | null;
  status: 'planejada' | 'realizada' | 'cancelada';
  realizada_em: string | null;
  ato_id: number | null;
  observacao: string | null;
  endereco: string | null;
  bairro: string | null;
  telefone: string | null;
  telefone2: string | null;
}

const ROTULO_MOTIVO: Record<string, string> = {
  nunca: 'Sem visita registrada',
  atrasada: 'Visita atrasada',
  luto: 'Luto recente',
  enfermo: 'Enfermidade',
  afastado: 'Afastado da comunhão',
  novo_membro: 'Novo membro',
  nascimento: 'Bebê na família',
  idoso: 'Idoso (80+)',
  catecumeno: 'Preparar profissão de fé',
};
const TOM_MOTIVO: Record<string, string> = { luto: 'perigo', enfermo: 'perigo', afastado: 'alerta', novo_membro: 'ouro', nascimento: 'ouro', nunca: 'info', atrasada: 'info', idoso: 'neutro', catecumeno: 'neutro' };
const TIPO_VIS: Record<string, string> = { pastor: 'Pastor', presbitero: 'Presbítero', diacono: 'Diácono', outro: 'Outro' };

type SubAba = 'prioridades' | 'agenda' | 'distribuicao' | 'historico';

export function PlanoVisitacao() {
  const { dados: p, erro, carregando, recarregar } = useDados<Painel>('/visitacao');
  const [aba, setAba] = useState<SubAba>('prioridades');
  const [nova, setNova] = useState<{ familia?: Familia; realizada?: boolean } | null>(null);
  const [gerar, setGerar] = useState(false);
  const [versao, setVersao] = useState(0);
  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !p) return <Carregando />;
  if (!p) return null;
  const mudou = () => {
    recarregar();
    setVersao((v) => v + 1);
  };
  if (!p.familias.length)
    return (
      <Cartao>
        <Vazio icone={<Home className="size-8" />} titulo="Nenhuma família no rol" texto="O plano de visitação reúne os membros do rol em famílias (cônjuges, filhos menores e quem mora no mesmo endereço)." />
      </Cartao>
    );
  const r = p.resumo;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Estatistica rotulo="Famílias" valor={r.familias} detalhe={`${r.pessoas} pessoas no rol`} />
        <Estatistica rotulo="Visitadas em dia" valor={r.emDia} detalhe={`nos últimos ${p.intervalo} meses`} />
        <Estatistica rotulo="Aguardando visita" valor={r.semVisita} detalhe={r.urgentes ? `${r.urgentes} com luto, enfermidade ou afastamento` : undefined} destaque={r.urgentes > 0} />
        <Estatistica rotulo="Agendadas" valor={r.planejadas} detalhe={r.atrasadasNoPlano ? `${r.atrasadasNoPlano} com data passada` : undefined} />
        <Estatistica rotulo={`Realizadas em ${p.ref.slice(0, 4)}`} valor={r.realizadasAno} detalhe={`${r.porOficiais} por presbíteros e diáconos`} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Abas<SubAba>
          ativa={aba}
          aoMudar={setAba}
          abas={[
            { id: 'prioridades', rotulo: 'Prioridades', n: r.semVisita },
            { id: 'agenda', rotulo: 'Agenda', n: r.planejadas },
            { id: 'distribuicao', rotulo: 'Distribuição', n: r.semResponsavel || undefined },
            { id: 'historico', rotulo: 'Histórico' },
          ]}
        />
        <div className="flex gap-2">
          <Botao onClick={() => setNova({ realizada: true })}><CheckCircle2 className="size-4" /> Registrar visita</Botao>
          <Botao onClick={() => setGerar(true)}><Wand2 className="size-4" /> Gerar plano…</Botao>
          <Botao variante="primario" onClick={() => setNova({})}><CalendarPlus className="size-4" /> Agendar visita</Botao>
        </div>
      </div>

      {aba === 'prioridades' && <Prioridades p={p} aoAgendar={(f) => setNova({ familia: f })} aoRegistrar={(f) => setNova({ familia: f, realizada: true })} aoMudar={mudou} />}
      {aba === 'agenda' && <Agenda p={p} status="planejada" versao={versao} aoMudar={mudou} />}
      {aba === 'distribuicao' && <Distribuicao p={p} aoMudar={mudou} />}
      {aba === 'historico' && <Agenda p={p} status="realizada" versao={versao} aoMudar={mudou} />}

      <NovaVisita aberto={!!nova} p={p} familia={nova?.familia} realizada={!!nova?.realizada} aoFechar={() => setNova(null)} aoSalvar={() => { setNova(null); mudou(); }} />
      <GerarPlano aberto={gerar} p={p} aoFechar={() => setGerar(false)} aoGerar={() => { setGerar(false); mudou(); setAba('agenda'); }} />
    </div>
  );
}

// ---------------------------------------------------------------- prioridades
function Prioridades({ p, aoAgendar, aoRegistrar, aoMudar }: { p: Painel; aoAgendar: (f: Familia) => void; aoRegistrar: (f: Familia) => void; aoMudar: () => void }) {
  const [filtro, setFiltro] = useState<'pendentes' | 'urgentes' | 'sem_responsavel' | 'todas'>('pendentes');
  const [resp, setResp] = useState('');
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const lista = p.familias.filter((f) => {
    if (filtro === 'pendentes' && f.emDia && !f.motivos.some((m) => ['luto', 'enfermo', 'afastado', 'novo_membro', 'nascimento'].includes(m))) return false;
    if (filtro === 'urgentes' && !f.motivos.some((m) => ['luto', 'enfermo', 'afastado'].includes(m))) return false;
    if (filtro === 'sem_responsavel' && f.responsavel) return false;
    if (resp && String(f.responsavel?.id ?? '') !== resp) return false;
    if (termo && !`${f.nome} ${f.membros.map((m) => m.nome).join(' ')} ${f.bairro ?? ''}`.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(termo)) return false;
    return true;
  });
  return (
    <Cartao>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {(
          [
            ['pendentes', 'Precisam de visita'],
            ['urgentes', 'Urgentes'],
            ['sem_responsavel', 'Sem responsável'],
            ['todas', 'Todas'],
          ] as const
        ).map(([k, r]) => (
          <button key={k} onClick={() => setFiltro(k)} className={cx('rounded-full border px-3 py-1 text-xs', filtro === k ? 'border-ouro-500/60 bg-ouro-900/40 text-ouro-100' : 'border-carvao-700 text-chumbo-400 hover:text-chumbo-200')}>
            {r}
          </button>
        ))}
        <Selecao className="h-8 w-56 text-xs" value={resp} onChange={(e) => setResp(e.target.value)}>
          <option value="">Qualquer responsável</option>
          {p.visitantes.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </Selecao>
        <div className="relative ml-auto">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-chumbo-500" />
          <Entrada className="h-8 w-56 pl-8 text-xs" placeholder="Família, nome ou bairro" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      </div>
      {!lista.length ? (
        <p className="py-8 text-center text-sm text-chumbo-500">Nenhuma família neste filtro.</p>
      ) : (
        <ul className="divide-y divide-carvao-700">
          {lista.map((f) => (
            <li key={f.id} className="flex flex-wrap items-start gap-4 py-3">
              <div className="min-w-64 flex-1">
                <p className="text-sm font-medium text-white">
                  <Link to={`/membros/${f.titular.id}`} className="hover:text-ouro-300">{f.nome}</Link>
                  {f.membros.length > 1 && <span className="ml-2 text-xs font-normal text-chumbo-500">{f.membros.map((m) => m.nome.split(' ')[0]).join(', ')}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-chumbo-500">
                  {(f.endereco || f.bairro) && <span className="flex items-center gap-1"><MapPin className="size-3" />{[f.endereco, f.bairro].filter(Boolean).join(' – ')}</span>}
                  {f.telefone && <span className="flex items-center gap-1"><Phone className="size-3" />{f.telefone}</span>}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {f.motivos.map((m) => <Selo key={m} tom={TOM_MOTIVO[m] ?? 'neutro'}>{m === 'atrasada' ? `Sem visita há mais de ${p.intervalo} meses` : ROTULO_MOTIVO[m] ?? m}</Selo>)}
                </div>
              </div>
              <div className="w-44 text-xs text-chumbo-400">
                <p className="rotulo-secao">Última visita</p>
                <p className="mt-0.5 text-chumbo-200">{f.ultimaVisita ? dataBR(f.ultimaVisita.data) : 'nenhuma registrada'}</p>
                {f.ultimaVisita?.por && <p className="truncate text-[11px] text-chumbo-500">{f.ultimaVisita.por}</p>}
              </div>
              <div className="w-56">
                <p className="rotulo-secao mb-1">Responsável</p>
                <SeletorResponsavel f={f} p={p} aoMudar={aoMudar} />
              </div>
              <div className="flex w-48 flex-col items-end gap-1.5">
                {f.proxima ? (
                  <p className="text-right text-[11px] text-ouro-300"><CalendarClock className="mr-1 inline size-3" />Agendada {f.proxima.data ? `para ${dataBR(f.proxima.data)}` : ''}{f.proxima.visitante ? ` · ${f.proxima.visitante}` : ''}</p>
                ) : (
                  <Botao tamanho="sm" onClick={() => aoAgendar(f)}><CalendarPlus className="size-3.5" /> Agendar</Botao>
                )}
                <button onClick={() => aoRegistrar(f)} className="text-[11px] text-chumbo-400 hover:text-chumbo-200">Registrar visita feita</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

function SeletorResponsavel({ f, p, aoMudar }: { f: Familia; p: Painel; aoMudar: () => void }) {
  const toast = useToast();
  const mudar = async (v: string) => {
    try {
      await api.post('/visitacao/responsaveis', { pessoas: f.membros.map((m) => m.id), visitante_id: v || null });
      aoMudar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Selecao className={cx('h-8 text-xs', !f.responsavel && 'border-amber-800/70')} value={f.responsavel?.id ?? ''} onChange={(e) => mudar(e.target.value)}>
      <option value="">— sem responsável —</option>
      {f.responsavel?.inativo && <option value={f.responsavel.id}>{f.responsavel.nome} (fora de exercício)</option>}
      {p.visitantes.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
    </Selecao>
  );
}

// ---------------------------------------------------------------- agenda e histórico
function semanaDe(iso: string | null) {
  if (!iso) return 'Sem data';
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // segunda-feira
  return d.toISOString().slice(0, 10);
}

function Agenda({ p, status, versao, aoMudar }: { p: Painel; status: 'planejada' | 'realizada'; versao: number; aoMudar: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const [vis, setVis] = useState('');
  const url = `/visitacao/visitas?status=${status}${vis ? `&visitante=${vis}` : ''}${status === 'realizada' ? `&de=${p.ref.slice(0, 4)}-01-01` : ''}`;
  const { dados, recarregar } = useDados<Visita[]>(url, [versao, vis, status]);
  const [realizar, setRealizar] = useState<Visita | null>(null);
  const [remarcar, setRemarcar] = useState<Visita | null>(null);
  const grupos = useMemo(() => {
    const m = new Map<string, Visita[]>();
    for (const v of dados ?? []) {
      const k = status === 'planejada' ? semanaDe(v.data_prevista) : (v.realizada_em ?? '').slice(0, 7);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(v);
    }
    return [...m.entries()];
  }, [dados, status]);
  const cancelar = async (v: Visita) => {
    await api.post(`/visitacao/visitas/${v.id}/cancelar`, {});
    toast('ok', 'Visita cancelada.');
    recarregar();
    aoMudar();
  };
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const tituloGrupo = (k: string) => (status === 'planejada' ? (k === 'Sem data' ? k : `Semana de ${dataBR(k)}`) : `${meses[Number(k.slice(5, 7)) - 1]} de ${k.slice(0, 4)}`);
  return (
    <Cartao
      acao={
        <div className="flex gap-2">
          <Selecao className="h-8 w-60 text-xs" value={vis} onChange={(e) => setVis(e.target.value)}>
            <option value="">Todos os visitantes</option>
            {p.visitantes.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </Selecao>
          {status === 'planejada' && <Botao tamanho="sm" onClick={() => nav(`/imprimir/visitas?${vis ? `visitante=${vis}` : ''}`)}><Printer className="size-3.5" /> Imprimir agenda</Botao>}
        </div>
      }
      titulo={status === 'planejada' ? 'Visitas agendadas' : `Visitas realizadas em ${p.ref.slice(0, 4)}`}
      subtitulo={status === 'realizada' ? 'Inclui as registradas pelo plano. As visitas que o pastor lança direto na Área pastoral aparecem nos atos pastorais dele.' : undefined}
    >
      {!dados ? (
        <Carregando />
      ) : !dados.length ? (
        <p className="py-8 text-center text-sm text-chumbo-500">{status === 'planejada' ? 'Nenhuma visita agendada. Use “Gerar plano” para agendar as famílias que aguardam visita.' : 'Nenhuma visita registrada neste ano.'}</p>
      ) : (
        <div className="space-y-5">
          {grupos.map(([k, vs]) => (
            <div key={k}>
              <p className="rotulo-secao mb-2">{tituloGrupo(k)}</p>
              <ul className="divide-y divide-carvao-700 rounded-lg border border-carvao-700">
                {vs.map((v) => {
                  const atrasada = status === 'planejada' && v.data_prevista && v.data_prevista < p.ref;
                  return (
                    <li key={v.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                      <span className={cx('w-24 text-xs tabular-nums', atrasada ? 'text-amber-300' : 'text-chumbo-300')}>{dataBR(status === 'planejada' ? v.data_prevista : v.realizada_em) || '—'}</span>
                      <div className="min-w-56 flex-1">
                        <p className="text-sm text-chumbo-100"><Link to={`/membros/${v.pessoa_id}`} className="hover:text-ouro-300">{v.pessoa_nome}</Link>{v.urgente ? <Selo tom="perigo" className="ml-2">urgente</Selo> : null}</p>
                        <p className="text-[11px] text-chumbo-500">{[v.endereco, v.bairro, v.telefone].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className="w-52 truncate text-xs text-chumbo-300">{v.visitante_nome}<span className="block text-[11px] text-chumbo-500">{TIPO_VIS[v.visitante_tipo ?? 'outro']}</span></span>
                      <Selo>{v.motivo_rotulo}</Selo>
                      {status === 'planejada' ? (
                        <div className="flex gap-1">
                          <Botao tamanho="sm" variante="primario" onClick={() => setRealizar(v)}><CheckCircle2 className="size-3.5" /> Feita</Botao>
                          <Botao tamanho="sm" variante="fantasma" onClick={() => setRemarcar(v)}>Remarcar</Botao>
                          <Botao tamanho="sm" variante="fantasma" onClick={() => cancelar(v)} aria-label="Cancelar visita"><X className="size-3.5" /></Botao>
                        </div>
                      ) : (
                        v.observacao && <p className="basis-full pl-[6.75rem] text-[11px] text-chumbo-400">{v.observacao}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Realizar v={realizar} aoFechar={() => setRealizar(null)} aoSalvar={() => { setRealizar(null); recarregar(); aoMudar(); }} />
      <Remarcar v={remarcar} p={p} aoFechar={() => setRemarcar(null)} aoSalvar={() => { setRemarcar(null); recarregar(); aoMudar(); }} />
    </Cartao>
  );
}

function Realizar({ v, aoFechar, aoSalvar }: { v: Visita | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [data, setData] = useState(hoje());
  const [obs, setObs] = useState('');
  const [ato, setAto] = useState(true);
  useEffect(() => {
    if (v) {
      setData(v.data_prevista && v.data_prevista <= hoje() ? v.data_prevista : hoje());
      setObs('');
      setAto(true);
    }
  }, [v]);
  const salvar = async () => {
    try {
      const r = await api.post<{ ato_id: number | null }>(`/visitacao/visitas/${v!.id}/realizar`, { data, observacao: obs, registrarAto: ato });
      toast('ok', r.ato_id ? 'Visita registrada também nos atos pastorais.' : 'Visita registrada.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo aberto={!!v} aoFechar={aoFechar} titulo="Visita realizada" subtitulo={v ? `${v.pessoa_nome} · ${v.visitante_nome}` : ''} rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Registrar</Botao></>}>
      <div className="space-y-4">
        <Campo rotulo="Data da visita"><Entrada type="date" max={hoje()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        <Campo rotulo="Observação (opcional)" dica="Algo que o Conselho precise saber — pedido de oração, necessidade, retorno combinado. Não registre aqui o conteúdo de aconselhamento.">
          <AreaTexto rows={3} value={obs} onChange={(e) => setObs(e.target.value)} />
        </Campo>
        {v?.visitante_tipo === 'pastor' && <Caixa rotulo="Lançar também nos atos pastorais do pastor" checked={ato} onChange={setAto} />}
      </div>
    </Dialogo>
  );
}

function Remarcar({ v, p, aoFechar, aoSalvar }: { v: Visita | null; p: Painel; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [data, setData] = useState('');
  const [vis, setVis] = useState('');
  useEffect(() => {
    if (v) {
      setData(v.data_prevista ?? '');
      setVis(v.visitante_id ? String(v.visitante_id) : '');
    }
  }, [v]);
  const salvar = async () => {
    try {
      await api.put(`/visitacao/visitas/${v!.id}`, { data_prevista: data, ...(vis ? { visitante_id: Number(vis) } : {}) });
      toast('ok', 'Visita remarcada.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo aberto={!!v} aoFechar={aoFechar} titulo="Remarcar visita" subtitulo={v?.pessoa_nome} rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Salvar</Botao></>}>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Nova data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        <Campo rotulo="Visitante">
          <Selecao value={vis} onChange={(e) => setVis(e.target.value)}>
            {!vis && <option value="">{v?.visitante_nome}</option>}
            {p.visitantes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </Selecao>
        </Campo>
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- distribuição
function Distribuicao({ p, aoMudar }: { p: Painel; aoMudar: () => void }) {
  const toast = useToast();
  const [auto, setAuto] = useState(false);
  const [escolhidos, setEscolhidos] = useState<number[]>([]);
  const [todas, setTodas] = useState(false);
  const [intervalo, setIntervalo] = useState(String(p.intervalo));
  const [cfg, setCfg] = useState(false);
  const abrirAuto = () => {
    setEscolhidos(p.visitantes.filter((v) => v.tipo !== 'diacono').map((v) => v.id));
    setTodas(false);
    setAuto(true);
  };
  const distribuir = async () => {
    try {
      const r = await api.post<{ distribuidas: number }>('/visitacao/distribuir', { visitantes: escolhidos, todas });
      toast('ok', `${r.distribuidas} família(s) distribuída(s).`);
      setAuto(false);
      aoMudar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const salvarCfg = async () => {
    try {
      await api.put('/visitacao/config', { intervalo_meses: Number(intervalo) });
      toast('ok', 'Intervalo atualizado.');
      setCfg(false);
      aoMudar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="space-y-6">
      <Cartao
        titulo="Visitantes"
        subtitulo="Pastores, presbíteros e diáconos em exercício (CI art. 36 a; 51 c; 53). Cada família fica sob um responsável."
        acao={
          <div className="flex gap-2">
            <Botao tamanho="sm" variante="fantasma" onClick={() => setCfg(true)}><Settings2 className="size-3.5" /> Intervalo: {p.intervalo} meses</Botao>
            <Botao tamanho="sm" variante="primario" onClick={abrirAuto}><Shuffle className="size-3.5" /> Distribuir automaticamente…</Botao>
          </div>
        }
      >
        {!p.visitantes.length ? (
          <p className="text-sm text-amber-200">Nenhum oficial em exercício. Registre pastores, presbíteros e diáconos em “Oficiais e governo”.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {p.visitantes.map((v) => (
              <div key={v.id} className="rounded-lg border border-carvao-700 bg-carvao-900/40 px-4 py-3">
                <p className="truncate text-sm text-white">{v.nome}</p>
                <p className="text-[11px] text-chumbo-500">{TIPO_VIS[v.tipo]}</p>
                <p className="mt-2 text-xs text-chumbo-300">
                  <b className="text-white tabular-nums">{v.familias}</b> família(s){v.atrasadas ? <span className="text-amber-300"> · {v.atrasadas} aguardando</span> : null}
                  {v.planejadas ? <span className="text-chumbo-400"> · {v.planejadas} agendada(s)</span> : null}
                </p>
              </div>
            ))}
          </div>
        )}
      </Cartao>
      <Cartao titulo="Famílias e responsáveis" subtitulo={`${p.resumo.semResponsavel} sem responsável`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
              <th className="py-2 pr-3 font-medium">Família</th>
              <th className="py-2 pr-3 font-medium">Bairro</th>
              <th className="py-2 pr-3 font-medium">Última visita</th>
              <th className="w-64 py-2 font-medium">Responsável</th>
            </tr>
          </thead>
          <tbody>
            {[...p.familias].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((f) => (
              <tr key={f.id} className="border-b border-carvao-700/50">
                <td className="py-2 pr-3">{f.nome}<span className="block text-[11px] text-chumbo-500">{f.membros.length} pessoa(s)</span></td>
                <td className="py-2 pr-3 text-xs text-chumbo-400">{f.bairro ?? '—'}</td>
                <td className="py-2 pr-3 text-xs text-chumbo-400">{f.ultimaVisita ? tempoDesde(f.ultimaVisita.data) : 'nenhuma'}</td>
                <td className="py-2"><SeletorResponsavel f={f} p={p} aoMudar={aoMudar} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cartao>

      <Dialogo
        aberto={auto}
        aoFechar={() => setAuto(false)}
        titulo="Distribuir famílias"
        subtitulo="Mantém juntas as famílias do mesmo bairro e equilibra a quantidade entre os visitantes."
        rodape={<><Botao variante="fantasma" onClick={() => setAuto(false)}>Cancelar</Botao><Botao variante="primario" disabled={!escolhidos.length} onClick={distribuir}>Distribuir</Botao></>}
      >
        <div className="space-y-2">
          {p.visitantes.map((v) => (
            <Caixa key={v.id} rotulo={v.nome} dica={`${TIPO_VIS[v.tipo]} · hoje com ${v.familias} família(s)`} checked={escolhidos.includes(v.id)} onChange={(x) => setEscolhidos(x ? [...escolhidos, v.id] : escolhidos.filter((i) => i !== v.id))} />
          ))}
          <div className="border-t border-carvao-700 pt-3">
            <Caixa rotulo="Redistribuir todas as famílias" dica="Desmarcado, só recebem responsável as famílias que ainda não têm (ou cujo responsável saiu de exercício)." checked={todas} onChange={setTodas} />
          </div>
        </div>
      </Dialogo>
      <Dialogo aberto={cfg} aoFechar={() => setCfg(false)} titulo="Intervalo entre visitas" rodape={<><Botao variante="fantasma" onClick={() => setCfg(false)}>Cancelar</Botao><Botao variante="primario" onClick={salvarCfg}>Salvar</Botao></>}>
        <Campo rotulo="Cada família deve ser visitada ao menos a cada (meses)" dica="Famílias sem visita nesse período entram em “Precisam de visita”.">
          <Entrada type="number" min={1} max={36} value={intervalo} onChange={(e) => setIntervalo(e.target.value)} />
        </Campo>
      </Dialogo>
    </div>
  );
}

// ---------------------------------------------------------------- diálogos
function NovaVisita({ aberto, p, familia, realizada, aoFechar, aoSalvar }: { aberto: boolean; p: Painel; familia?: Familia; realizada: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [alvo, setAlvo] = useState<{ id: number; nome: string } | null>(null);
  const [termo, setTermo] = useState('');
  const [vis, setVis] = useState('');
  const [outro, setOutro] = useState('');
  const [motivo, setMotivo] = useState('rotina');
  const [data, setData] = useState(hoje());
  const [urgente, setUrgente] = useState(false);
  const [obs, setObs] = useState('');
  const [ato, setAto] = useState(true);
  const { achados } = useBuscaMembros(alvo ? '' : termo, 8);
  useEffect(() => {
    if (!aberto) return;
    setAlvo(familia ? familia.titular : null);
    setTermo('');
    setVis(familia?.responsavel && !familia.responsavel.inativo ? String(familia.responsavel.id) : '');
    setOutro('');
    const m = ['luto', 'enfermo', 'afastado', 'novo_membro', 'nascimento', 'idoso', 'catecumeno'].find((x) => familia?.motivos.includes(x));
    setMotivo(m ?? 'rotina');
    setUrgente(!!m && ['luto', 'enfermo'].includes(m));
    setData(hoje());
    setObs('');
    setAto(true);
  }, [aberto, familia]);
  const tipoVis = p.visitantes.find((v) => String(v.id) === vis)?.tipo;
  const salvar = async () => {
    try {
      await api.post('/visitacao/visitas', {
        pessoa_id: alvo?.id,
        visitante_id: vis && vis !== 'outro' ? Number(vis) : null,
        visitante_nome: vis === 'outro' ? outro : undefined,
        motivo,
        urgente,
        data_prevista: realizada ? null : data,
        realizada_em: realizada ? data : undefined,
        observacao: obs,
        registrarAto: realizada && ato,
      });
      toast('ok', realizada ? 'Visita registrada.' : 'Visita agendada.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={realizada ? 'Registrar visita realizada' : 'Agendar visita'}
      subtitulo={familia && familia.membros.length > 1 ? `${familia.nome}: ${familia.membros.map((m) => m.nome.split(' ')[0]).join(', ')}` : undefined}
      largura="max-w-2xl"
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={!alvo || !vis || (vis === 'outro' && outro.trim().length < 3)} onClick={salvar}>{realizada ? 'Registrar' : 'Agendar'}</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Quem será visitado" className="col-span-2">
          {alvo ? (
            <div className="flex h-9 items-center justify-between rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-sm">
              {alvo.nome}
              {!familia && <button onClick={() => setAlvo(null)} className="text-chumbo-500 hover:text-white" aria-label="Trocar"><X className="size-3.5" /></button>}
            </div>
          ) : (
            <div className="relative">
              <Entrada value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar pelo nome…" />
              {!!achados.length && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-chumbo-600 bg-carvao-800 p-1 shadow-xl">
                  {achados.map((m) => <button key={m.id} onClick={() => setAlvo({ id: m.id, nome: m.nome })} className="block w-full truncate rounded px-2 py-1.5 text-left text-sm hover:bg-carvao-700">{m.nome}</button>)}
                </div>
              )}
            </div>
          )}
        </Campo>
        <Campo rotulo={realizada ? 'Quem visitou' : 'Quem vai visitar'}>
          <Selecao value={vis} onChange={(e) => setVis(e.target.value)}>
            <option value="">Escolha…</option>
            {p.visitantes.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
            <option value="outro">Outra pessoa…</option>
          </Selecao>
        </Campo>
        {vis === 'outro' ? (
          <Campo rotulo="Nome de quem visita"><Entrada value={outro} onChange={(e) => setOutro(e.target.value)} /></Campo>
        ) : (
          <Campo rotulo="Motivo">
            <Selecao value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {Object.entries(p.motivos).map(([k, m]) => <option key={k} value={k}>{m.rotulo}</option>)}
            </Selecao>
          </Campo>
        )}
        {vis === 'outro' && (
          <Campo rotulo="Motivo">
            <Selecao value={motivo} onChange={(e) => setMotivo(e.target.value)}>
              {Object.entries(p.motivos).map(([k, m]) => <option key={k} value={k}>{m.rotulo}</option>)}
            </Selecao>
          </Campo>
        )}
        <Campo rotulo={realizada ? 'Data da visita' : 'Data prevista'}><Entrada type="date" max={realizada ? hoje() : undefined} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        <Campo rotulo="Observação (opcional)" className="col-span-2" dica="Sem conteúdo de aconselhamento: só o que for útil para o plano.">
          <AreaTexto rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
        </Campo>
        <div className="col-span-2 space-y-2">
          {!realizada && <Caixa rotulo="Urgente" checked={urgente} onChange={setUrgente} />}
          {realizada && tipoVis === 'pastor' && <Caixa rotulo="Lançar também nos atos pastorais do pastor" checked={ato} onChange={setAto} />}
        </div>
      </div>
    </Dialogo>
  );
}

function GerarPlano({ aberto, p, aoFechar, aoGerar }: { aberto: boolean; p: Painel; aoFechar: () => void; aoGerar: () => void }) {
  const toast = useToast();
  const proxSegunda = () => {
    const d = new Date();
    d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
    return d.toISOString().slice(0, 10);
  };
  const [de, setDe] = useState(proxSegunda());
  const [ate, setAte] = useState('');
  const [porSemana, setPorSemana] = useState('2');
  const [pendentes, setPendentes] = useState(true);
  useEffect(() => {
    if (aberto) {
      const ini = proxSegunda();
      setDe(ini);
      const f = new Date(`${ini}T12:00:00`);
      f.setDate(f.getDate() + 55);
      setAte(f.toISOString().slice(0, 10));
    }
  }, [aberto]);
  const gerar = async () => {
    try {
      const r = await api.post<{ criadas: number; semResponsavel: string[] }>('/visitacao/gerar', { de, ate, porSemana: Number(porSemana), apenasPendentes: pendentes });
      toast('ok', `${r.criadas} visita(s) agendada(s).${r.semResponsavel.length ? ` ${r.semResponsavel.length} família(s) sem responsável ficaram de fora.` : ''}`);
      aoGerar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Gerar plano de visitas"
      subtitulo="Agenda, para cada responsável, as famílias que aguardam visita — as de maior prioridade primeiro."
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={gerar}><Wand2 className="size-4" /> Gerar</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="De"><Entrada type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
        <Campo rotulo="Até"><Entrada type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
        <Campo rotulo="Visitas por semana, por visitante" className="col-span-2">
          <Selecao value={porSemana} onChange={(e) => setPorSemana(e.target.value)}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
          </Selecao>
        </Campo>
        <div className="col-span-2 space-y-2">
          <Caixa rotulo="Só famílias que aguardam visita" dica={`Sem visita nos últimos ${p.intervalo} meses, ou com luto, enfermidade, afastamento, novo membro ou bebê.`} checked={pendentes} onChange={setPendentes} />
          {p.resumo.semResponsavel > 0 && <p className="text-xs text-amber-200">{p.resumo.semResponsavel} família(s) sem responsável não entram no plano. Distribua-as primeiro na aba Distribuição.</p>}
          <p className="text-xs text-chumbo-500">Famílias que já têm visita agendada não são duplicadas.</p>
        </div>
      </div>
    </Dialogo>
  );
}

/** Visitas na ficha do membro (planejadas e realizadas). */
export function VisitasDaPessoa({ pessoaId }: { pessoaId: number }) {
  const { dados } = useDados<Visita[]>(`/visitacao/pessoa/${pessoaId}`, [pessoaId]);
  const vs = (dados ?? []).filter((v) => v.status !== 'cancelada').slice(0, 6);
  if (!vs.length) return null;
  return (
    <Cartao titulo={<span className="flex items-center gap-2"><Home className="size-4 text-ouro-500" /> Visitas</span>} acao={<Link to="/pastoral?secao=visitacao" className="text-xs text-ouro-400">Plano de visitação</Link>}>
      <ul className="space-y-2">
        {vs.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-chumbo-200">
              {v.motivo_rotulo}
              <span className="block text-[11px] text-chumbo-500">{v.visitante_nome}</span>
            </span>
            {v.status === 'realizada' ? <span className="text-[11px] text-chumbo-400">{dataBR(v.realizada_em)}</span> : <Selo tom="ouro">agendada {dataBR(v.data_prevista)}</Selo>}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
