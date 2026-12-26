import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { LayoutDashboard, Users, ArrowLeftRight, Landmark, Cake, Vote, Settings, HardDrive, BookOpen, Repeat, Inbox, ScrollText, FileText, Network, Search, Megaphone, ClipboardList, Wallet, ChevronDown, Mail, GraduationCap, CalendarCheck, BarChart3, type LucideIcon } from 'lucide-react';
import { PaletaBusca, useAtalhoBusca } from './Busca';
import { AvisoAtualizacao } from './AvisoAtualizacao';
import { api } from '../lib/api';
import { useApp, useDados } from '../lib/contexto';
import { bytes, tempoDesde } from '../lib/formato';
import { Carregando, cx } from './ui';
import { Marca } from './Marca';
import { AvisosNuvem, IndicadorNuvem } from './StatusNuvem';
import { useNuvem } from '../lib/nuvem';

interface ItemNav {
  para: string;
  rotulo: string;
  icone: LucideIcon;
}

const PAINEL: ItemNav = { para: '/painel', rotulo: 'Painel', icone: LayoutDashboard };
const SECOES: { id: string; rotulo: string; itens: ItemNav[] }[] = [
  {
    id: 'membros',
    rotulo: 'Membros',
    itens: [
      { para: '/rol', rotulo: 'Rol de membros', icone: Users },
      { para: '/cadastros', rotulo: 'Cadastros recebidos', icone: Inbox },
      { para: '/movimentacoes', rotulo: 'Movimentações', icone: ArrowLeftRight },
      { para: '/aniversarios', rotulo: 'Aniversários e bodas', icone: Cake },
      { para: '/comunicacao', rotulo: 'Lista para comunicação', icone: Megaphone },
    ],
  },
  {
    id: 'conselho',
    rotulo: 'Conselho e secretaria',
    itens: [
      { para: '/atas', rotulo: 'Atas do Conselho', icone: ScrollText },
      { para: '/oficios', rotulo: 'Ofícios e documentos', icone: Mail },
      { para: '/governo', rotulo: 'Oficiais e governo', icone: Landmark },
      { para: '/assembleias', rotulo: 'Assembleias', icone: Vote },
      { para: '/documentos', rotulo: 'Cartas e certidões', icone: FileText },
      { para: '/relatorio-anual', rotulo: 'Relatório ao Presbitério', icone: ClipboardList },
    ],
  },
  {
    id: 'vida',
    rotulo: 'Vida da igreja',
    itens: [
      { para: '/pastoral', rotulo: 'Área pastoral', icone: BookOpen },
      { para: '/ebd', rotulo: 'Escola Dominical', icone: GraduationCap },
      { para: '/atividades', rotulo: 'Atividades', icone: CalendarCheck },
      { para: '/funcoes', rotulo: 'Funções da igreja', icone: Network },
      { para: '/estatisticas', rotulo: 'Estatísticas', icone: BarChart3 },
    ],
  },
  { id: 'financas', rotulo: 'Finanças', itens: [{ para: '/tesouraria', rotulo: 'Tesouraria', icone: Wallet }] },
];

// Seções recolhidas do menu: preferência deste computador, sem nenhum dado da igreja.
const CHAVE_MENU = 'rol.menu.recolhidas';
function lerRecolhidas(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_MENU) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

interface Status {
  tamanho: number;
  integridade: string;
  ultimoBackup: string | null;
  arquivo: string;
}

export function Layout() {
  const { igreja } = useApp();
  const { pathname } = useLocation();
  const { dados: fila } = useDados<{ pendentes: number }>('/cadastros/config', [pathname]);
  const [busca, setBusca] = useState(false);
  const [recolhidas, setRecolhidas] = useState(lerRecolhidas);
  const alternar = (id: string) => {
    const novas = recolhidas.includes(id) ? recolhidas.filter((x) => x !== id) : [...recolhidas, id];
    setRecolhidas(novas);
    try {
      localStorage.setItem(CHAVE_MENU, JSON.stringify(novas));
    } catch {
      /* sem armazenamento: vale só para esta sessão */
    }
  };
  const abrirBusca = useCallback(() => setBusca(true), []);
  useAtalhoBusca(abrirBusca);
  const { estado: nuvem, setEstado: setNuvem } = useNuvem();
  const area = pathname.split('/')[1] || 'painel';
  const vinculada = !!nuvem?.igreja?.vinculada;
  // Conta à nuvem em que área da tela esta pessoa está (para avisar quem mais está na mesma área).
  useEffect(() => {
    if (vinculada) api.post('/nuvem/presenca', { area }).catch(() => {});
  }, [area, vinculada]);
  return (
    <div className="flex h-full">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[200] focus:rounded-md focus:bg-ouro-500 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-carvao-950">
        Pular para o conteúdo
      </a>
      <aside className="nao-imprimir flex w-64 shrink-0 flex-col border-r border-carvao-700 bg-carvao-850" aria-label="Menu principal">
        <div className="px-5 pt-6 pb-5">
          <div className="flex items-center gap-3">
            <div className="relative flex size-11 items-center justify-center rounded-xl border border-ouro-600/40 bg-carvao-800 shadow-md shadow-black/30">
              <Marca className="size-7" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-[28px] leading-none font-semibold tracking-wide text-white">Rol</p>
              <p className="mt-1 text-[10px] tracking-[0.2em] text-ouro-500 uppercase">Secretaria da igreja</p>
            </div>
          </div>
        </div>
        <IgrejaAtual nome={igreja?.nome ?? '…'} local={[igreja?.cidade, igreja?.uf].filter(Boolean).join(' – ')} />
        <div className="px-3 pt-3">
          <button
            onClick={abrirBusca}
            className="flex h-9 w-full items-center gap-2.5 rounded-md border border-carvao-700 bg-carvao-900/70 px-3 text-sm text-chumbo-500 transition-colors hover:border-chumbo-600 hover:text-chumbo-300"
          >
            <Search className="size-4" aria-hidden /> Buscar membro
            <kbd className="ml-auto rounded border border-chumbo-700 px-1 text-[10px]">Ctrl K</kbd>
          </button>
        </div>
        <div className="linha-ouro mx-5 my-4 opacity-30" />
        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3" aria-label="Seções">
          <LinkNav item={PAINEL} />
          {SECOES.map((sec) => {
            // A seção da tela atual fica sempre aberta (a ficha do membro pertence ao rol).
            const atual = sec.itens.some((x) => x.para === `/${area === 'membros' ? 'rol' : area}`);
            const aberta = atual || !recolhidas.includes(sec.id);
            const pendentes = sec.id === 'membros' ? (fila?.pendentes ?? 0) : 0;
            return (
              <div key={sec.id} className="mt-2">
                <h2>
                  <button
                    type="button"
                    aria-expanded={aberta}
                    aria-controls={`menu-${sec.id}`}
                    aria-disabled={atual || undefined}
                    onClick={() => !atual && alternar(sec.id)}
                    className={cx('group flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-[11px] font-medium tracking-wider uppercase', atual ? 'cursor-default text-ouro-400' : 'text-chumbo-400 hover:text-chumbo-200')}
                  >
                    {sec.rotulo}
                    {!aberta && !!pendentes && <Pendentes n={pendentes} />}
                    {!atual && <ChevronDown aria-hidden className={cx('size-3.5 text-chumbo-500 transition-transform group-hover:text-chumbo-300', (aberta || !pendentes) && 'ml-auto', !aberta && '-rotate-90')} />}
                  </button>
                </h2>
                <div id={`menu-${sec.id}`} hidden={!aberta} className="space-y-0.5">
                  {sec.itens.map((item) => (
                    <LinkNav key={item.para} item={item} ativo={item.para === '/rol' && area === 'membros'}>
                      {item.para === '/cadastros' && !!pendentes && <Pendentes n={pendentes} />}
                    </LinkNav>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="px-3 pb-2">
          <NavLink
            to="/configuracoes"
            className={({ isActive }) =>
              cx('flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors', isActive ? 'bg-carvao-700/80 text-white' : 'text-chumbo-400 hover:bg-carvao-750 hover:text-chumbo-200')
            }
          >
            <Settings className="size-4 text-chumbo-500" /> Configurações e backup
          </NavLink>
        </div>
        <IndicadorNuvem estado={nuvem} />
        <IndicadorArmazenamento />
      </aside>
      <main id="conteudo" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
        <AvisoAtualizacao />
        <AvisosNuvem estado={nuvem} area={area} aoMudar={setNuvem} />
        <div className="mx-auto max-w-7xl px-8 py-8">
          <Suspense fallback={<Carregando />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <PaletaBusca aberta={busca} aoFechar={() => setBusca(false)} />
    </div>
  );
}

function LinkNav({ item: { para, rotulo, icone: Icone }, ativo, children }: { item: ItemNav; ativo?: boolean; children?: ReactNode }) {
  return (
    <NavLink
      to={para}
      className={({ isActive }) =>
        cx('group flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors', isActive || ativo ? 'bg-carvao-700/80 text-white' : 'text-chumbo-400 hover:bg-carvao-750 hover:text-chumbo-200')
      }
    >
      {({ isActive }) => (
        <>
          <Icone aria-hidden className={cx('size-4', isActive || ativo ? 'text-ouro-400' : 'text-chumbo-500 group-hover:text-chumbo-300')} />
          {rotulo}
          {children}
        </>
      )}
    </NavLink>
  );
}

const Pendentes = ({ n }: { n: number }) => (
  <span className="ml-auto rounded-full bg-ouro-500/20 px-1.5 text-[10px] text-ouro-300 tabular-nums" aria-label={`${n} pendentes`}>{n}</span>
);

function IndicadorArmazenamento() {
  const { dados } = useDados<Status>('/sistema/status');
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(t);
  }, []);
  const antigo = !dados?.ultimoBackup || Date.now() - new Date(dados.ultimoBackup).getTime() > 30 * 86400000;
  return (
    <NavLink to="/configuracoes" className="mx-3 mb-4 block rounded-lg border border-carvao-700 bg-carvao-800/60 p-3 transition-colors hover:border-chumbo-600" title={dados?.arquivo}>
      <div className="flex items-center gap-2 text-xs text-chumbo-300">
        <HardDrive className="size-3.5 text-ouro-500" />
        <span className="font-medium">Armazenamento local</span>
        <span className={cx('ml-auto size-1.5 rounded-full', dados?.integridade === 'ok' ? 'bg-emerald-400' : 'bg-amber-400')} />
      </div>
      <p className="mt-1.5 text-[11px] text-chumbo-400">
        {bytes(dados?.tamanho)} · cifrado · offline
      </p>
      <p className={cx('text-[11px]', antigo ? 'text-amber-400' : 'text-chumbo-500')}>Último backup exportado: {tempoDesde(dados?.ultimoBackup)}</p>
    </NavLink>
  );
}

function IgrejaAtual({ nome, local }: { nome: string; local: string }) {
  const nav = useNavigate();
  const trocar = async () => {
    try {
      await api.post('/sistema/perfis/sair');
    } finally {
      nav('/');
    }
  };
  return (
    <div className="px-3">
      <div className="rounded-md border border-carvao-700 bg-carvao-800 px-3 py-2.5">
        <p className="text-[10px] tracking-wider text-chumbo-500 uppercase">Igreja</p>
        <p className="truncate text-sm text-chumbo-200" title={nome}>{nome}</p>
        {local && <p className="truncate text-[11px] text-chumbo-500">{local}</p>}
        <button onClick={trocar} className="mt-2 flex items-center gap-1.5 text-[11px] text-ouro-400 hover:text-ouro-300">
          <Repeat className="size-3" /> Trocar de igreja
        </button>
      </div>
    </div>
  );
}
