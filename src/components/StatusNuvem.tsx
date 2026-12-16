import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Cloud, CloudOff, CloudUpload, AlertTriangle, Users, RefreshCw, Loader2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { AREAS_TELA, type EstadoNuvem } from '../lib/nuvem';
import { tempoDesde } from '../lib/formato';
import { Botao, Dialogo, cx } from './ui';

/** Segundos até o próximo envio (atualiza sozinho). */
function useContagem(ate: number | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!ate) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [ate]);
  return ate ? Math.max(0, Math.ceil((ate - Date.now()) / 1000)) : null;
}

/** Cartão da barra lateral: situação da sincronização da igreja aberta. */
export function IndicadorNuvem({ estado }: { estado: EstadoNuvem | null }) {
  const ig = estado?.igreja;
  const segundos = useContagem(ig?.pendente && !ig.enviando ? ig.proximoEnvio : null);
  if (!estado?.configurada || !ig) return null;
  let icone = <Cloud className="size-3.5 text-chumbo-500" aria-hidden />;
  let linha1 = 'Nuvem: não ligada';
  let linha2 = estado.conta ? 'Ligar em Configurações' : 'Entre na conta para sincronizar';
  let tom = 'text-chumbo-500';
  if (ig.outraConta) {
    linha1 = 'Nuvem: outra conta';
    linha2 = 'Ligada a outra conta da nuvem';
  } else if (ig.vinculada && !estado.conta) {
    icone = <CloudOff className="size-3.5 text-amber-400" aria-hidden />;
    linha1 = 'Nuvem: sem conta';
    linha2 = 'Entre na conta para sincronizar';
    tom = 'text-amber-300';
  } else if (ig.vinculada) {
    if (ig.conflito) {
      icone = <AlertTriangle className="size-3.5 text-amber-400" aria-hidden />;
      linha1 = 'Nuvem: escolha uma versão';
      linha2 = 'Há uma versão mais nova de outra pessoa';
      tom = 'text-amber-300';
    } else if (ig.erro) {
      icone = <AlertTriangle className="size-3.5 text-amber-400" aria-hidden />;
      linha1 = 'Nuvem: atenção';
      linha2 = ig.erro;
      tom = 'text-amber-300';
    } else if (ig.offline) {
      icone = <CloudOff className="size-3.5 text-amber-400" aria-hidden />;
      linha1 = 'Sem internet';
      linha2 = ig.pendente ? 'Envia as alterações quando voltar' : 'Sincroniza quando voltar';
      tom = 'text-amber-300';
    } else if (ig.enviando) {
      icone = <Loader2 className="size-3.5 animate-spin text-sky-300" aria-hidden />;
      linha1 = 'Enviando para a nuvem…';
      linha2 = 'Cifrado com a senha da igreja';
    } else if (ig.pendente) {
      icone = <CloudUpload className="size-3.5 text-sky-300" aria-hidden />;
      linha1 = 'Alterações a enviar';
      linha2 = segundos != null ? `Envio em ${segundos} s (espera terminar de editar)` : 'Na fila de envio';
    } else {
      icone = <Cloud className="size-3.5 text-emerald-400" aria-hidden />;
      linha1 = 'Sincronizada';
      linha2 = ig.ultimoEnvio ? `Último envio ${tempoDesde(ig.ultimoEnvio)}` : `Versão ${ig.versao}`;
      tom = 'text-chumbo-500';
    }
  }
  return (
    <NavLink
      to="/configuracoes#nuvem"
      className="mx-3 mb-2 block rounded-lg border border-carvao-700 bg-carvao-800/60 p-3 transition-colors hover:border-chumbo-600"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 text-xs text-chumbo-300">
        {icone}
        <span className="font-medium">{linha1}</span>
        {!!ig.presenca.length && (
          <span className="ml-auto flex items-center gap-1 text-[11px] text-sky-300" title={ig.presenca.map((p) => p.nome).join(', ')}>
            <Users className="size-3" aria-hidden /> {ig.presenca.length}
          </span>
        )}
      </div>
      <p className={cx('mt-1 line-clamp-2 text-[11px]', tom)}>{linha2}</p>
    </NavLink>
  );
}

/** Avisos no topo da tela: conflito, versão nova da nuvem, quem mais está com a igreja aberta. */
export function AvisosNuvem({ estado, area, aoMudar }: { estado: EstadoNuvem | null; area: string; aoMudar: (e: EstadoNuvem) => void }) {
  const ig = estado?.igreja;
  const { recarregar } = useApp();
  const toast = useToast();
  const nav = useNavigate();
  const [escolher, setEscolher] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  if (!ig?.vinculada || !estado?.conta) return null;

  const aplicar = async (qual: 'nuvem' | 'minha' | 'atualizar') => {
    setOcupado(qual);
    try {
      if (qual === 'minha') {
        aoMudar(await api.post<EstadoNuvem>('/nuvem/conflito', { manter: 'minha' }));
        toast('ok', 'A versão deste computador foi enviada. A outra ficou guardada em dados/backups.');
      } else {
        const r = await api.post<{ precisaSenha?: boolean }>(qual === 'nuvem' ? '/nuvem/conflito' : '/nuvem/aplicar', qual === 'nuvem' ? { manter: 'nuvem' } : {});
        if (r.precisaSenha) {
          toast('info', 'A senha da igreja foi trocada em outro computador. Abra a igreja de novo com a senha nova.');
          nav('/');
          return;
        }
        toast('ok', 'Versão da nuvem carregada.');
        recarregar();
      }
      setEscolher(false);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };

  const outros = ig.presenca;
  const mesmaArea = outros.filter((p) => p.area === area);
  const quando = (em: string | null) => (em ? new Date(em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');

  return (
    <div className="nao-imprimir space-y-0">
      {ig.conflito && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-amber-800/60 bg-amber-950/40 px-8 py-2.5 text-sm text-amber-100">
          <AlertTriangle className="size-4 shrink-0 text-amber-400" aria-hidden />
          <span className="flex-1">
            Outra pessoa salvou uma versão mais nova{ig.conflito.por ? ` (em ${ig.conflito.por}` : ''}{ig.conflito.em ? `, ${quando(ig.conflito.em)})` : ig.conflito.por ? ')' : ''} enquanto este computador tinha alterações não enviadas. Nada foi sobrescrito.
          </span>
          <Botao tamanho="sm" variante="primario" onClick={() => setEscolher(true)}>Escolher a versão</Botao>
        </div>
      )}
      {!ig.conflito && ig.remotoNovo && (
        <div role="status" className="flex flex-wrap items-center gap-3 border-b border-sky-900/60 bg-sky-950/30 px-8 py-2.5 text-sm text-sky-100">
          <RefreshCw className="size-4 shrink-0 text-sky-300" aria-hidden />
          <span className="flex-1">Há uma versão mais nova na nuvem{ig.remotoNovo.por ? `, salva em ${ig.remotoNovo.por}` : ''}{ig.remotoNovo.em ? ` (${quando(ig.remotoNovo.em)})` : ''}.</span>
          <Botao tamanho="sm" carregando={ocupado === 'atualizar'} onClick={() => aplicar('atualizar')}>Atualizar agora</Botao>
        </div>
      )}
      {!!outros.length && (
        <div role="status" className={cx('flex items-center gap-3 border-b px-8 py-2 text-xs', mesmaArea.length ? 'border-amber-900/50 bg-amber-950/20 text-amber-100' : 'border-carvao-700 bg-carvao-850 text-chumbo-300')}>
          <Users className={cx('size-3.5 shrink-0', mesmaArea.length ? 'text-amber-300' : 'text-sky-300')} aria-hidden />
          {mesmaArea.length ? (
            <span>
              <b>{mesmaArea.map((p) => p.nome).join(', ')}</b> também {mesmaArea.length > 1 ? 'estão' : 'está'} em <b>{AREAS_TELA[area] ?? area}</b> agora. Combinem quem edita para não alterarem o mesmo registro ao mesmo tempo.
            </span>
          ) : (
            <span>
              Também com esta igreja aberta: {outros.map((p) => `${p.nome} (${AREAS_TELA[p.area] ?? p.area}${p.eu ? `, em ${p.dispositivo}` : ''})`).join(' · ')}
            </span>
          )}
        </div>
      )}

      <Dialogo
        aberto={escolher}
        aoFechar={() => setEscolher(false)}
        titulo="Qual versão manter?"
        subtitulo="A outra não se perde: fica guardada como cópia de segurança em dados/backups."
        rodape={<Botao variante="fantasma" onClick={() => setEscolher(false)}>Decidir depois</Botao>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <button onClick={() => aplicar('nuvem')} disabled={!!ocupado} className="rounded-lg border border-carvao-700 bg-carvao-900 p-4 text-left transition-colors hover:border-sky-700 focus-visible:border-sky-500 disabled:opacity-50">
            <p className="font-medium text-white">{ocupado === 'nuvem' ? 'Carregando…' : 'Usar a versão da nuvem'}</p>
            <p className="mt-1 text-xs text-chumbo-400">Recomendado se a outra pessoa fez mais alterações. As deste computador ficam guardadas na cópia de segurança.</p>
          </button>
          <button onClick={() => aplicar('minha')} disabled={!!ocupado} className="rounded-lg border border-carvao-700 bg-carvao-900 p-4 text-left transition-colors hover:border-ouro-600 focus-visible:border-ouro-500 disabled:opacity-50">
            <p className="font-medium text-white">{ocupado === 'minha' ? 'Enviando…' : 'Manter a deste computador'}</p>
            <p className="mt-1 text-xs text-chumbo-400">Substitui a versão da nuvem pela daqui. A da nuvem fica guardada na cópia de segurança.</p>
          </button>
        </div>
      </Dialogo>
    </div>
  );
}
