import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiErro } from './api';
import type { Catalogo } from './tipos';

// ---------------- Dados globais (catálogo + igreja + versão de dados) ----------------
interface Igreja {
  nome: string;
  cidade: string | null;
  uf: string | null;
  presbiterio: string | null;
  sinodo: string | null;
  [k: string]: unknown;
}

interface Ctx {
  catalogo: Catalogo | null;
  igreja: Igreja | null;
  versao: number;
  recarregar: () => void;
}
const CtxApp = createContext<Ctx>({ catalogo: null, igreja: null, versao: 0, recarregar: () => {} });

export function ProvedorApp({ children }: { children: ReactNode }) {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [igreja, setIgreja] = useState<Igreja | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    api.get<Catalogo>('/sistema/catalogo').then(setCatalogo).catch(() => {});
  }, []);
  useEffect(() => {
    api.get<Igreja>('/sistema/igreja').then(setIgreja).catch(() => {});
  }, [versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return <CtxApp.Provider value={{ catalogo, igreja, versao, recarregar }}>{children}</CtxApp.Provider>;
}
export const useApp = () => useContext(CtxApp);

/** Busca dados e recarrega quando a versão global ou as dependências mudam. */
export function useDados<T>(url: string | null, deps: unknown[] = []) {
  const { versao } = useApp();
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [local, setLocal] = useState(0);

  useEffect(() => {
    if (!url) return;
    let vivo = true;
    setCarregando(true);
    api
      .get<T>(url)
      .then((d) => vivo && (setDados(d), setErro(null)))
      .catch((e: ApiErro) => vivo && setErro(e.message))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, versao, local, ...deps]);

  return { dados, erro, carregando, recarregar: () => setLocal((v) => v + 1) };
}

// ---------------- Toasts ----------------
interface Toast {
  id: number;
  tipo: 'ok' | 'erro' | 'info';
  texto: string;
}
const CtxToast = createContext<(tipo: Toast['tipo'], texto: string) => void>(() => {});

export function ProvedorToast({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const mostrar = useCallback((tipo: Toast['tipo'], texto: string) => {
    const id = ++seq.current;
    setToasts((t) => [...t, { id, tipo, texto }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tipo === 'erro' ? 6500 : 3500);
  }, []);
  return (
    <CtxToast.Provider value={mostrar}>
      {children}
      <div className="nao-imprimir pointer-events-none fixed right-5 bottom-5 z-[100] flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-2xl shadow-black/50 backdrop-blur ${
              t.tipo === 'erro'
                ? 'border-red-900/60 bg-red-950/90 text-red-100'
                : t.tipo === 'ok'
                  ? 'border-ouro-600/40 bg-carvao-750/95 text-chumbo-200'
                  : 'border-chumbo-600 bg-carvao-750/95 text-chumbo-200'
            }`}
          >
            <span className={t.tipo === 'ok' ? 'mr-2 text-ouro-400' : 'mr-2'}>{t.tipo === 'ok' ? '✓' : t.tipo === 'erro' ? '!' : '•'}</span>
            {t.texto}
          </div>
        ))}
      </div>
    </CtxToast.Provider>
  );
}
export const useToast = () => useContext(CtxToast);
