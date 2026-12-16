import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { X, AlertTriangle, Info, OctagonAlert, Loader2 } from 'lucide-react';
import type { Alerta } from '../lib/tipos';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ---------------- Botão ----------------
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo';
export function Botao({
  variante = 'secundario',
  tamanho = 'md',
  carregando,
  className,
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: 'sm' | 'md'; carregando?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || carregando}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45',
        tamanho === 'sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm',
        variante === 'primario' && 'bg-ouro-500 text-carvao-950 hover:bg-ouro-400',
        variante === 'secundario' && 'border border-chumbo-600 bg-carvao-750 text-chumbo-200 hover:border-chumbo-500 hover:bg-carvao-700',
        variante === 'fantasma' && 'text-chumbo-300 hover:bg-carvao-700 hover:text-white',
        variante === 'perigo' && 'border border-red-900/70 bg-red-950/40 text-red-200 hover:bg-red-950/70',
        className,
      )}
    >
      {carregando && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

// ---------------- Cartão ----------------
export function Cartao({ titulo, acao, children, className, subtitulo }: { titulo?: ReactNode; subtitulo?: ReactNode; acao?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('imprimivel rounded-xl border border-carvao-700 bg-carvao-800/70', className)}>
      {(titulo || acao) && (
        <header className="flex items-start justify-between gap-3 border-b border-carvao-700 px-5 py-3.5">
          <div>
            {titulo && <h2 className="text-sm font-semibold text-white">{titulo}</h2>}
            {subtitulo && <p className="mt-0.5 text-xs text-chumbo-400">{subtitulo}</p>}
          </div>
          {acao}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

// ---------------- Selo ----------------
const TONS: Record<string, string> = {
  ok: 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300',
  alerta: 'border-amber-800/60 bg-amber-950/40 text-amber-300',
  perigo: 'border-red-900/60 bg-red-950/40 text-red-300',
  neutro: 'border-chumbo-600 bg-carvao-700/60 text-chumbo-300',
  ouro: 'border-ouro-600/50 bg-ouro-900/60 text-ouro-300',
  info: 'border-sky-900/60 bg-sky-950/40 text-sky-300',
};
export function Selo({ tom = 'neutro', children, className }: { tom?: string; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', TONS[tom] ?? TONS.neutro, className)}>{children}</span>;
}

export const TOM_SITUACAO: Record<string, string> = {
  plena_comunhao: 'ok',
  sob_processo: 'alerta',
  afastado: 'perigo',
  rol_separado: 'neutro',
  transferido: 'info',
  excluido: 'neutro',
  falecido: 'neutro',
  desligado: 'neutro',
  nao_membro: 'neutro',
};

// ---------------- Formulário ----------------
const baseCampo =
  'h-9 rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-sm text-chumbo-200 placeholder:text-chumbo-500 transition-colors hover:border-chumbo-500 focus:border-ouro-500 focus:outline-none disabled:opacity-50';

export function Campo({ rotulo, dica, erro, children, className, obrigatorio }: { rotulo: string; dica?: ReactNode; erro?: string; children: ReactNode; className?: string; obrigatorio?: boolean }) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      <span className="text-xs font-medium text-chumbo-300">
        {rotulo}
        {obrigatorio && <span className="ml-0.5 text-ouro-500">*</span>}
      </span>
      {children}
      {dica && !erro && <span className="text-[11px] leading-snug text-chumbo-400">{dica}</span>}
      {erro && <span className="text-[11px] text-red-300">{erro}</span>}
    </label>
  );
}
/** Largura total por padrão, a menos que a chamada defina uma largura própria (w-*). */
const largura = (c?: string) => (c && /(^|\s)w-/.test(c) ? '' : 'w-full');
export function Entrada(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(baseCampo, largura(p.className), p.className)} />;
}
export function Selecao({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cx(baseCampo, largura(p.className), 'cursor-pointer pr-8', p.className)}>
      {children}
    </select>
  );
}
export function AreaTexto(p: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(baseCampo, largura(p.className), 'h-auto min-h-20 py-2', p.className)} />;
}
export function Caixa({ rotulo, checked, onChange, dica }: { rotulo: string; checked: boolean; onChange: (v: boolean) => void; dica?: string }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 cursor-pointer accent-[#c5a059]" />
      <label htmlFor={id} className="cursor-pointer text-sm text-chumbo-200">
        {rotulo}
        {dica && <span className="block text-[11px] text-chumbo-400">{dica}</span>}
      </label>
    </div>
  );
}

// ---------------- Diálogo ----------------
export function Dialogo({ aberto, aoFechar, titulo, subtitulo, children, rodape, largura = 'max-w-xl' }: {
  aberto: boolean;
  aoFechar: () => void;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
  largura?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    if (!aberto) return;
    // Acessibilidade: foco vai para o diálogo, fica preso dentro dele (Tab) e volta ao fechar.
    const anterior = document.activeElement as HTMLElement | null;
    const focaveis = () =>
      [...(ref.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])].filter((e) => e.offsetParent !== null);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        fechar.current();
      } else if (e.key === 'Tab') {
        const f = focaveis();
        if (!f.length) return;
        const [primeiro, ultimo] = [f[0], f[f.length - 1]];
        if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    };
    window.addEventListener('keydown', tecla);
    const campo = ref.current?.querySelector<HTMLElement>('[autofocus], input:not([type=hidden]):not([readonly]), select, textarea');
    (campo ?? ref.current)?.focus();
    return () => {
      window.removeEventListener('keydown', tecla);
      if (anterior && document.contains(anterior)) anterior.focus();
    };
  }, [aberto]);
  if (!aberto) return null;
  return (
    <div className="nao-imprimir fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[8vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1} className={cx('w-full rounded-xl border border-chumbo-600/70 bg-carvao-800 shadow-2xl shadow-black/60 focus:outline-none', largura)}>
        <header className="flex items-start justify-between gap-4 border-b border-carvao-700 px-6 py-4">
          <div>
            <h2 id={idTitulo} className="titulo text-2xl">{titulo}</h2>
            {subtitulo && <p className="mt-1 text-xs text-chumbo-400">{subtitulo}</p>}
          </div>
          <button onClick={aoFechar} className="rounded p-1 text-chumbo-400 hover:bg-carvao-700 hover:text-white" aria-label="Fechar">
            <X className="size-4" />
          </button>
        </header>
        <div className="max-h-[68vh] overflow-y-auto px-6 py-5">{children}</div>
        {rodape && <footer className="flex justify-end gap-2 border-t border-carvao-700 px-6 py-3.5">{rodape}</footer>}
      </div>
    </div>
  );
}

// ---------------- Abas ----------------
export function Abas<T extends string>({ abas, ativa, aoMudar }: { abas: { id: T; rotulo: ReactNode; n?: number }[]; ativa: T; aoMudar: (id: T) => void }) {
  // Teclado (padrão WAI-ARIA): setas esquerda/direita, Home e End trocam de aba.
  const teclas = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = abas.findIndex((a) => a.id === ativa);
    const alvo = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[e.key];
    if (alvo === undefined) return;
    e.preventDefault();
    const j = (alvo + abas.length) % abas.length;
    aoMudar(abas[j].id);
    requestAnimationFrame(() => (e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]')[j] ?? null)?.focus());
  };
  return (
    <div className="nao-imprimir flex gap-1 overflow-x-auto overflow-y-hidden border-b border-carvao-700" role="tablist" onKeyDown={teclas}>
      {abas.map((a) => (
        <button
          key={a.id}
          role="tab"
          type="button"
          aria-selected={a.id === ativa}
          tabIndex={a.id === ativa ? 0 : -1}
          onClick={() => aoMudar(a.id)}
          className={cx(
            '-mb-px flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ouro-500',
            a.id === ativa ? 'border-ouro-500 text-white' : 'border-transparent text-chumbo-400 hover:text-chumbo-200',
          )}
        >
          {a.rotulo}
          {a.n != null && <span className={cx('rounded-full px-1.5 text-[10px] tabular-nums', a.id === ativa ? 'bg-ouro-500/20 text-ouro-300' : 'bg-carvao-700 text-chumbo-400')}>{a.n}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------------- Diversos ----------------
export function Vazio({ icone, titulo, texto, acao }: { icone?: ReactNode; titulo: string; texto?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      {icone && <div className="mb-1 text-chumbo-500">{icone}</div>}
      <p className="font-display text-xl text-chumbo-200">{titulo}</p>
      {texto && <p className="max-w-sm text-sm text-chumbo-400">{texto}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  );
}

export function Carregando() {
  return (
    <div className="flex items-center justify-center py-16 text-chumbo-400">
      <Loader2 className="size-5 animate-spin" />
    </div>
  );
}

export function FalhaCarga({ erro }: { erro: string }) {
  return <div className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{erro}</div>;
}

export function ItemAlerta({ a, children }: { a: Pick<Alerta, 'nivel' | 'texto' | 'base'>; children?: ReactNode }) {
  const Icone = a.nivel === 'perigo' ? OctagonAlert : a.nivel === 'alerta' ? AlertTriangle : Info;
  const cor = a.nivel === 'perigo' ? 'text-red-400' : a.nivel === 'alerta' ? 'text-amber-400' : 'text-sky-400';
  return (
    <div className="flex gap-3 py-2.5">
      <Icone className={cx('mt-0.5 size-4 shrink-0', cor)} />
      <div className="min-w-0 flex-1 text-sm">
        {children}
        <p className="text-chumbo-300">{a.texto}</p>
        <p className="mt-0.5 text-[11px] text-chumbo-500">{a.base}</p>
      </div>
    </div>
  );
}

export function Cabecalho({ titulo, subtitulo, acoes, sobretitulo }: { titulo: ReactNode; subtitulo?: ReactNode; acoes?: ReactNode; sobretitulo?: ReactNode }) {
  return (
    <div className="nao-imprimir mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {sobretitulo && <p className="rotulo-secao mb-1.5">{sobretitulo}</p>}
        <h1 className="titulo text-4xl leading-none">{titulo}</h1>
        {subtitulo && <p className="mt-2 text-sm text-chumbo-400">{subtitulo}</p>}
      </div>
      {acoes && <div className="nao-imprimir flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Estatistica({ rotulo, valor, detalhe, destaque }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; destaque?: boolean }) {
  return (
    <div className={cx('rounded-xl border px-5 py-4', destaque ? 'border-ouro-600/40 bg-gradient-to-br from-ouro-900/50 to-carvao-800/70' : 'border-carvao-700 bg-carvao-800/70')}>
      <p className="rotulo-secao">{rotulo}</p>
      <p className={cx('mt-2 font-display text-4xl leading-none font-semibold tabular-nums', destaque ? 'text-ouro-300' : 'text-white')}>{valor}</p>
      {detalhe && <p className="mt-1.5 text-xs text-chumbo-400">{detalhe}</p>}
    </div>
  );
}

export function Avatar({ nome, tamanho = 'md' }: { nome: string; tamanho?: 'sm' | 'md' | 'lg' }) {
  const ini = nome.replace(/^Rev\.?\s+/i, '').split(/\s+/);
  const txt = ((ini[0]?.[0] || '') + (ini.length > 1 ? ini[ini.length - 1][0] : '')).toUpperCase();
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-ouro-600/30 bg-gradient-to-br from-carvao-700 to-carvao-800 font-display font-semibold text-ouro-300',
        tamanho === 'sm' && 'size-8 text-sm',
        tamanho === 'md' && 'size-10 text-base',
        tamanho === 'lg' && 'size-16 text-2xl',
      )}
    >
      {txt}
    </span>
  );
}

export function Barra({ valor, tom = 'ouro' }: { valor: number; tom?: 'ouro' | 'alerta' | 'perigo' }) {
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-carvao-700">
      <div
        className={cx('h-full rounded-full', tom === 'ouro' && 'bg-ouro-500', tom === 'alerta' && 'bg-amber-500', tom === 'perigo' && 'bg-red-500')}
        style={{ width: `${Math.round(valor * 100)}%` }}
      />
    </div>
  );
}
