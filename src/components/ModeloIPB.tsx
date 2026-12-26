// Modelo em branco da IPB: escolhido uma vez, guardado neste computador e preenchido pelo Rol.

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, FolderOpen } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useToast } from '../lib/contexto';
import { Botao, Cartao, Dialogo } from './ui';

export type TipoModelo = 'igreja' | 'ministro';
type Estado = Record<TipoModelo, { rotulo: string; versao: string; guardado: boolean }>;
const ONDE = 'https://prip.com.br/documentos-publicos/';

export function useModelos() {
  const [modelos, setModelos] = useState<Estado | null>(null);
  useEffect(() => {
    api.get<Estado>('/relatorio-anual/modelos').then(setModelos).catch(() => {});
  }, []);
  const guardar = useCallback(async (tipo: TipoModelo, f: File) => setModelos(await api.put<Estado>(`/relatorio-anual/modelos/${tipo}`, f)), []);
  return { modelos, guardar };
}
type Modelos = ReturnType<typeof useModelos>;

function EscolherModelo({ tipo, m, rotulo, primario, aoGuardar }: { tipo: TipoModelo; m: Modelos; rotulo: string; primario?: boolean; aoGuardar?: () => void }) {
  const toast = useToast();
  const ref = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const escolher = async (f?: File) => {
    if (!f) return;
    setOcupado(true);
    setErro(null);
    try {
      await m.guardar(tipo, f);
      toast('ok', 'Modelo guardado neste computador.');
      aoGuardar?.();
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setOcupado(false);
      if (ref.current) ref.current.value = '';
    }
  };
  return (
    <div>
      <input ref={ref} type="file" accept=".xlsx,.zip" className="hidden" aria-label={rotulo} data-modelo={tipo} onChange={(e) => escolher(e.target.files?.[0])} />
      <Botao variante={primario ? 'primario' : 'secundario'} tamanho={primario ? 'md' : 'sm'} carregando={ocupado} onClick={() => ref.current?.click()}><FolderOpen className="size-4" /> {rotulo}</Botao>
      {erro && <p role="alert" className="mt-2 text-sm text-red-300">{erro}</p>}
    </div>
  );
}

const Explicacao = ({ versao }: { versao: string }) => (
  <p className="text-sm text-chumbo-300">
    O Rol preenche o formulário da própria IPB ({versao}). Baixe o arquivo em branco <a href={ONDE} target="_blank" rel="noreferrer" className="text-ouro-300 underline underline-offset-2 hover:text-ouro-200">nesta página</a> e escolha-o aqui uma única vez. Pode ser o .zip, como foi baixado.
  </p>
);

export function CartaoModelo({ tipo, m }: { tipo: TipoModelo; m: Modelos }) {
  const e = m.modelos?.[tipo];
  if (!e) return null;
  return (
    <Cartao titulo="Modelo da IPB" subtitulo={e.versao}>
      {e.guardado ? (
        <div className="space-y-4">
          <p className="flex gap-2.5 text-sm text-chumbo-300"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden /> Guardado neste computador. Serve para todas as igrejas e todos os anos.</p>
          <EscolherModelo tipo={tipo} m={m} rotulo="Trocar o modelo" />
        </div>
      ) : (
        <div className="space-y-4">
          <Explicacao versao={e.versao} />
          <EscolherModelo tipo={tipo} m={m} rotulo="Escolher o modelo em branco" />
        </div>
      )}
    </Cartao>
  );
}

export function DialogoModelo({ tipo, m, aberto, aoFechar, aoGuardar }: { tipo: TipoModelo; m: Modelos; aberto: boolean; aoFechar: () => void; aoGuardar: () => void }) {
  const e = m.modelos?.[tipo];
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Falta o modelo em branco" largura="max-w-md">
      <div className="space-y-5">
        {e && <Explicacao versao={e.versao} />}
        <EscolherModelo tipo={tipo} m={m} rotulo="Escolher o modelo" primario aoGuardar={aoGuardar} />
      </div>
    </Dialogo>
  );
}

/** Botão do Excel: salva antes; sem o modelo, pede-o e continua. */
export function BotaoExcel({ tipo, m, url, corpo, antes, rotulo = 'Excel da IPB preenchido', secundario }: { tipo: TipoModelo; m: Modelos; url: string; corpo: Record<string, unknown>; antes: () => Promise<boolean>; rotulo?: string; secundario?: boolean }) {
  const toast = useToast();
  const [pedir, setPedir] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const gerar = async () => {
    setOcupado(true);
    try {
      if (!(await antes())) return;
      const caminho = await api.baixar(url, corpo);
      if (caminho) toast('ok', `Planilha salva em ${caminho}`);
    } catch (e) {
      if ((e as ApiErro).codigo === 'SEM_MODELO') setPedir(true);
      else toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <>
      <Botao variante={secundario ? 'secundario' : 'primario'} tamanho={secundario ? 'sm' : 'md'} carregando={ocupado} onClick={() => (m.modelos?.[tipo].guardado === false ? setPedir(true) : gerar())}><FileSpreadsheet className="size-4" /> {rotulo}</Botao>
      <DialogoModelo tipo={tipo} m={m} aberto={pedir} aoFechar={() => setPedir(false)} aoGuardar={() => { setPedir(false); gerar(); }} />
    </>
  );
}
