// Arquivos guardados junto do documento (recebido digitalizado ou versão assinada).

import { useRef, useState } from 'react';
import { Download, Eye, FileText, Image as Imagem, Paperclip, Trash2 } from 'lucide-react';
import { api, ApiErro, ponte } from '../lib/api';
import { useToast } from '../lib/contexto';
import { reduzirImagem } from '../lib/imagem';
import { tamanhoBR, type Anexo } from '../lib/oficio';
import { Botao } from './ui';

export async function enviarAnexo(id: number, original: File) {
  const f = await reduzirImagem(original);
  await api.post(`/correspondencias/${id}/anexos`, f, { 'x-nome': encodeURIComponent(f.name) });
}

export function EscolherArquivo({ rotulo, aoEscolher, ocupado }: { rotulo: string; aoEscolher: (f: File) => void; ocupado?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Botao tamanho="sm" carregando={ocupado} onClick={() => ref.current?.click()}><Paperclip className="size-3.5" /> {rotulo}</Botao>
      <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" tabIndex={-1} aria-hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) aoEscolher(f);
      }} />
    </>
  );
}

export function Anexos({ id, anexos, rotulo, aoMudar }: { id: number; anexos: Anexo[]; rotulo: string; aoMudar: () => void }) {
  const toast = useToast();
  const [ocupado, setOcupado] = useState(false);
  const [remover, setRemover] = useState<number | null>(null);
  const tentar = async (fn: () => Promise<unknown>) => {
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  const usar = (a: Anexo, acao: 'abrir' | 'salvar') =>
    tentar(async () => {
      const r = await ponte().anexo(a.id, acao);
      if (r.erro) throw new Error(r.erro);
      if (r.caminho) toast('ok', `Arquivo salvo em ${r.caminho}`);
      if (!a.local) aoMudar();
    });
  return (
    <div className="space-y-2">
      {anexos.map((a) => {
        const Icone = a.tipo === 'pdf' ? FileText : Imagem;
        return (
          <div key={a.id} className="flex items-center gap-2 rounded-md border border-carvao-700 bg-carvao-900/40 px-3 py-2">
            <Icone aria-hidden className="size-4 shrink-0 text-ouro-400" />
            <span className="min-w-0 flex-1 truncate text-sm text-chumbo-200" title={a.nome}>{a.nome} <span className="text-xs text-chumbo-400">{tamanhoBR(a.tamanho)}{!a.local && ' · ainda não está neste computador'}</span></span>
            {remover === a.id ? (
              <>
                <Botao tamanho="sm" variante="perigo" onClick={() => tentar(async () => { await api.del(`/correspondencias/anexos/${a.id}`); setRemover(null); aoMudar(); })}>Apagar arquivo</Botao>
                <Botao tamanho="sm" variante="fantasma" onClick={() => setRemover(null)}>Manter</Botao>
              </>
            ) : (
              <>
                <Botao tamanho="sm" variante="fantasma" disabled={ocupado} onClick={() => usar(a, 'abrir')}><Eye className="size-3.5" /> Abrir</Botao>
                <Botao tamanho="sm" variante="fantasma" disabled={ocupado} aria-label={`Salvar cópia de ${a.nome}`} onClick={() => usar(a, 'salvar')}><Download className="size-3.5" /></Botao>
                <Botao tamanho="sm" variante="fantasma" disabled={ocupado} aria-label={`Apagar ${a.nome}`} onClick={() => setRemover(a.id)}><Trash2 className="size-3.5" /></Botao>
              </>
            )}
          </div>
        );
      })}
      <EscolherArquivo rotulo={rotulo} ocupado={ocupado} aoEscolher={(f) => tentar(async () => { await enviarAnexo(id, f); aoMudar(); })} />
      <p className="text-[11px] text-chumbo-400">PDF, JPG ou PNG de até 10 MB. Fotos grandes são reduzidas; PDFs ficam intactos. O arquivo fica cifrado.</p>
    </div>
  );
}
