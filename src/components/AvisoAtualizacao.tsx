import { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import type { EstadoAtualizacao } from '../lib/api';
import { Botao } from './ui';

/** Estado da atualização automática (recebido do processo principal). */
export function useAtualizacao() {
  const [estado, setEstado] = useState<EstadoAtualizacao | null>(null);
  useEffect(() => {
    const p = window.secretaria;
    if (!p?.atualizacao) return;
    p.atualizacao('estado').then(setEstado).catch(() => {});
    return p.onAtualizacao((e) => setEstado((a) => ({ ...a, ...e })));
  }, []);
  return estado;
}

/** Faixa no topo quando há versão nova (baixando, pronta ou para baixar). */
export function AvisoAtualizacao() {
  const e = useAtualizacao();
  const [fechado, setFechado] = useState<string | null>(null);
  if (!e || !['disponivel', 'baixando', 'pronta'].includes(e.estado) || fechado === `${e.estado}${e.versaoNova}`) return null;
  const p = window.secretaria!;
  return (
    <div className="nao-imprimir flex items-center gap-3 border-b border-ouro-600/30 bg-ouro-900/50 px-8 py-2.5 text-sm text-ouro-100">
      {e.estado === 'pronta' ? <RefreshCw className="size-4 text-ouro-400" /> : <Download className="size-4 text-ouro-400" />}
      <p className="flex-1">
        {e.estado === 'pronta' && <>A versão <b>{e.versaoNova}</b> do Rol foi baixada e está pronta para instalar.</>}
        {e.estado === 'baixando' && <>Baixando a versão <b>{e.versaoNova}</b> do Rol… {e.progresso != null ? `${e.progresso}%` : ''}</>}
        {e.estado === 'disponivel' && <>Há uma versão nova do Rol: <b>{e.versaoNova}</b> (você usa a {e.versaoAtual}).</>}
      </p>
      {e.estado === 'pronta' && <Botao tamanho="sm" variante="primario" onClick={() => p.atualizacao('instalar')}>Reiniciar e atualizar</Botao>}
      {e.estado === 'disponivel' && <Botao tamanho="sm" variante="primario" onClick={() => p.atualizacao('pagina')}>Baixar</Botao>}
      <button onClick={() => setFechado(`${e.estado}${e.versaoNova}`)} className="rounded p-1 text-ouro-300/70 hover:bg-black/20 hover:text-ouro-100" aria-label="Fechar aviso">
        <X className="size-4" />
      </button>
    </div>
  );
}
