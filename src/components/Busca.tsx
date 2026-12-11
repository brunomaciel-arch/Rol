// Busca de membros: paleta global (Ctrl+K) e campo de busca no Painel.
// Procura por nome (sem acentos, por início de palavra), telefone e e-mail, em todo o cadastro.

import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, CornerDownLeft, Users } from 'lucide-react';
import { api } from '../lib/api';
import { dataBR } from '../lib/formato';
import type { MembroResumo } from '../lib/tipos';
import { Avatar, Selo, TOM_SITUACAO, cx } from './ui';

type Achado = MembroResumo & { pontos: number };

/** Busca com atraso curto (enquanto digita). */
export function useBuscaMembros(termo: string, limite = 12) {
  const [achados, setAchados] = useState<Achado[]>([]);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const q = termo.trim();
    if (q.length < 2) {
      setAchados([]);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const t = setTimeout(() => {
      api
        .get<Achado[]>(`/membros/busca?q=${encodeURIComponent(q)}&limite=${limite}`)
        .then((r) => vivo && setAchados(r))
        .catch(() => vivo && setAchados([]))
        .finally(() => vivo && setBuscando(false));
    }, 120);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [termo, limite]);
  return { achados, buscando };
}

function Linha({ m, ativo, aoEscolher, aoPassar }: { m: Achado; ativo: boolean; aoEscolher: () => void; aoPassar?: () => void }) {
  return (
    <button
      onClick={aoEscolher}
      onMouseMove={aoPassar}
      className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors', ativo ? 'bg-carvao-700 text-white' : 'text-chumbo-200 hover:bg-carvao-750')}
    >
      <Avatar nome={m.nome} tamanho="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{m.nome}</p>
        <p className="truncate text-[11px] text-chumbo-500">
          {[m.idade != null && `${m.idade} anos`, m.rol === 'nao_comungante' ? 'não comungante' : m.rol === 'comungante' ? 'comungante' : null, m.telefone, m.dataAdmissao && `no rol desde ${dataBR(m.dataAdmissao)}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <Selo tom={TOM_SITUACAO[m.situacao] ?? 'neutro'}>{m.situacaoRotulo}</Selo>
      {ativo && <CornerDownLeft className="size-3.5 text-chumbo-500" />}
    </button>
  );
}

/** Paleta de busca global. Abre com Ctrl+K (ou ⌘K) e pelo botão da barra lateral. */
export function PaletaBusca({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const nav = useNavigate();
  const [termo, setTermo] = useState('');
  const [sel, setSel] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const { achados, buscando } = useBuscaMembros(termo, 12);
  useEffect(() => {
    if (aberta) {
      setTermo('');
      setSel(0);
      setTimeout(() => entrada.current?.focus(), 0);
    }
  }, [aberta]);
  useEffect(() => setSel(0), [achados]);
  if (!aberta) return null;
  const ir = (m: Achado) => {
    aoFechar();
    nav(`/membros/${m.id}`);
  };
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') aoFechar();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(achados.length - 1, s + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, s - 1));
    } else if (e.key === 'Enter' && achados[sel]) ir(achados[sel]);
  };
  return (
    <div className="nao-imprimir fixed inset-0 z-[60] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-chumbo-600/70 bg-carvao-800 shadow-2xl shadow-black/60" role="dialog" aria-label="Buscar membro">
        <div className="flex items-center gap-3 border-b border-carvao-700 px-4">
          <Search className="size-4 text-ouro-500" />
          <input
            ref={entrada}
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            onKeyDown={teclas}
            placeholder="Buscar membro por nome, telefone ou e-mail…"
            spellCheck={false}
            className="h-14 flex-1 bg-transparent text-base text-white placeholder:text-chumbo-500 focus:outline-none"
          />
          <kbd className="rounded border border-chumbo-600 px-1.5 text-[10px] text-chumbo-400">Esc</kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {termo.trim().length < 2 ? (
            <p className="px-3 py-6 text-center text-sm text-chumbo-500">Digite ao menos duas letras. Acentos e maiúsculas não importam.</p>
          ) : !achados.length ? (
            <p className="px-3 py-6 text-center text-sm text-chumbo-500">{buscando ? 'Buscando…' : 'Ninguém encontrado.'}</p>
          ) : (
            achados.map((m, i) => <Linha key={m.id} m={m} ativo={i === sel} aoEscolher={() => ir(m)} aoPassar={() => setSel(i)} />)
          )}
        </div>
        <div className="flex items-center gap-4 border-t border-carvao-700 px-4 py-2 text-[11px] text-chumbo-500">
          <span>↑ ↓ para escolher</span>
          <span>Enter para abrir a ficha</span>
          <span className="ml-auto">Busca em todo o cadastro (rol, ex-membros e não membros)</span>
        </div>
      </div>
    </div>
  );
}

/** Abre a paleta com Ctrl+K / ⌘K. */
export function useAtalhoBusca(abrir: () => void) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        abrir();
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [abrir]);
}

/** Campo de busca no Painel: resultados logo abaixo. */
export function BuscaPainel() {
  const nav = useNavigate();
  const [termo, setTermo] = useState('');
  const [sel, setSel] = useState(0);
  const { achados, buscando } = useBuscaMembros(termo, 8);
  useEffect(() => setSel(0), [achados]);
  return (
    <section className="rounded-xl border border-carvao-700 bg-carvao-800/70">
      <div className="flex items-center gap-3 px-5">
        <Search className="size-4 text-ouro-500" />
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(achados.length - 1, s + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
            else if (e.key === 'Enter' && achados[sel]) nav(`/membros/${achados[sel].id}`);
            else if (e.key === 'Escape') setTermo('');
          }}
          placeholder="Buscar membro por nome, telefone ou e-mail…"
          spellCheck={false}
          className="h-12 flex-1 bg-transparent text-sm text-white placeholder:text-chumbo-500 focus:outline-none"
          aria-label="Buscar membro"
        />
        <kbd className="hidden rounded border border-chumbo-600 px-1.5 text-[10px] text-chumbo-500 md:block" title="Busca em qualquer tela">Ctrl K</kbd>
      </div>
      {termo.trim().length >= 2 && (
        <div className="border-t border-carvao-700 p-2">
          {!achados.length ? (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-chumbo-500"><Users className="size-4" /> {buscando ? 'Buscando…' : 'Ninguém encontrado.'}</p>
          ) : (
            achados.map((m, i) => <Linha key={m.id} m={m} ativo={i === sel} aoEscolher={() => nav(`/membros/${m.id}`)} aoPassar={() => setSel(i)} />)
          )}
        </div>
      )}
    </section>
  );
}
