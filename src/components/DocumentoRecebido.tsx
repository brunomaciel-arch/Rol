// Documento recebido: registro, arquivo digitalizado, prazo, resposta e vínculo com a ata.

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Reply, Trash2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import { numeroDe, type DadosOficio, type Oficio } from '../lib/oficio';
import { Anexos, enviarAnexo, EscolherArquivo } from './Anexos';
import { AreaTexto, Botao, Caixa, Campo, Carregando, Dialogo, Entrada } from './ui';

export function DocumentoRecebido({ id, aoFechar }: { id: number | null; aoFechar: () => void }) {
  const toast = useToast();
  const nav = useNavigate();
  const { recarregar } = useApp();
  const [doc, setDoc] = useState<Oficio | null>(null);
  const [f, setF] = useState({ data: hoje(), assunto: '', correspondente: '', status: 'pendente', dados: {} as DadosOficio });
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState(false);
  const carregar = useCallback(async (campos: boolean) => {
    if (!id) return;
    try {
      const d = await api.get<Oficio>(`/correspondencias/${id}`);
      setDoc(d);
      if (campos) setF({ data: d.data, assunto: d.assunto, correspondente: d.correspondente, status: d.status, dados: d.dados });
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  }, [id, toast]);
  useEffect(() => {
    carregar(true);
  }, [carregar]);
  const dado = (k: 'numero_origem' | 'data_documento' | 'prazo' | 'observacoes') => ({ value: f.dados[k] ?? '', onChange: (e: { target: { value: string } }) => setF({ ...f, dados: { ...f.dados, [k]: e.target.value } }) });

  const gravar = async () => {
    if (id) return void (await api.put(`/correspondencias/${id}`, f));
    const r = await api.post<{ id: number }>('/correspondencias', { sentido: 'recebido', ...f });
    if (!arquivo) return;
    try {
      await enviarAnexo(r.id, arquivo);
    } catch (e) {
      // O registro ficou salvo: avisa só do arquivo, sem repetir o cadastro.
      toast('erro', `Documento registrado, mas o arquivo não foi guardado: ${(e as ApiErro).message}`);
    }
  };
  const executar = async (fn: () => Promise<void>) => {
    setSalvando(true);
    try {
      await fn();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const salvar = () => executar(async () => { await gravar(); toast('ok', id ? 'Documento salvo.' : 'Documento registrado.'); recarregar(); aoFechar(); });
  const responder = () => executar(async () => { await gravar(); const r = await api.post<{ id: number }>('/correspondencias', { modelo: 'branco', resposta_a: id }); nav(`/oficios/${r.id}`); });
  const excluir = () => executar(async () => { await api.del(`/correspondencias/${id}`); toast('ok', 'Registro apagado.'); recarregar(); aoFechar(); });

  return (
    <Dialogo aberto aoFechar={aoFechar} titulo={id ? 'Documento recebido' : 'Registrar documento recebido'} largura="max-w-2xl"
      rodape={
        <>
          {id && !doc?.ata && (apagar ? <Botao variante="perigo" carregando={salvando} onClick={excluir}>Apagar registro e arquivos</Botao> : <Botao variante="fantasma" onClick={() => setApagar(true)} aria-label="Apagar registro"><Trash2 className="size-4" /></Botao>)}
          {id && <Botao disabled={salvando} onClick={responder}><Reply className="size-4" /> Responder</Botao>}
          <Botao variante="primario" carregando={salvando} disabled={f.assunto.trim().length < 3 || f.correspondente.trim().length < 3} onClick={salvar}>{id ? 'Salvar' : 'Registrar'}</Botao>
        </>
      }>
      {id && !doc ? <Carregando /> : (
        <div className="grid gap-4 sm:grid-cols-6">
          <Campo rotulo="Assunto" obrigatorio className="sm:col-span-6"><Entrada value={f.assunto} onChange={(e) => setF({ ...f, assunto: e.target.value })} placeholder="Solicitação de histórico ministerial" /></Campo>
          <Campo rotulo="De quem veio" obrigatorio className="sm:col-span-4"><Entrada value={f.correspondente} onChange={(e) => setF({ ...f, correspondente: e.target.value })} placeholder="Presbitério …; Junta Diaconal; Igreja …" /></Campo>
          <Campo rotulo="Recebido em" className="sm:col-span-2"><Entrada type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
          <Campo rotulo="Nº no documento" className="sm:col-span-2"><Entrada {...dado('numero_origem')} placeholder="01/2026" /></Campo>
          <Campo rotulo="Data do documento" className="sm:col-span-2"><Entrada type="date" {...dado('data_documento')} /></Campo>
          <Campo rotulo="Responder até" className="sm:col-span-2"><Entrada type="date" {...dado('prazo')} /></Campo>
          <Campo rotulo="Observações" className="sm:col-span-6"><AreaTexto rows={3} {...dado('observacoes')} placeholder="O que pede e a quem foi encaminhado" /></Campo>
          <div className="sm:col-span-6">
            <p className="mb-2 text-xs font-medium text-chumbo-300">Arquivo</p>
            {id && doc ? (
              <Anexos id={id} anexos={doc.anexos} rotulo="Anexar arquivo" aoMudar={() => { carregar(false); recarregar(); }} />
            ) : (
              <div className="flex items-center gap-3">
                <EscolherArquivo rotulo={arquivo ? 'Trocar arquivo' : 'Escolher PDF ou imagem'} aoEscolher={setArquivo} />
                <span className="truncate text-xs text-chumbo-400">{arquivo?.name ?? 'Opcional. Até 3 MB.'}</span>
              </div>
            )}
          </div>
          {id && doc && (
            <div className="space-y-2 border-t border-carvao-700 pt-4 sm:col-span-6">
              <Caixa rotulo="Resolvido" dica="Marcado sozinho quando a ata é lavrada ou a resposta é expedida." checked={f.status === 'resolvido'} onChange={(v) => setF({ ...f, status: v ? 'resolvido' : 'pendente' })} />
              {doc.ata && <p className="text-xs text-chumbo-300">Levado à <Link className="text-ouro-300 underline" to={`/atas/${doc.ata.id}`}>ata nº {doc.ata.numero}</Link>, de {dataBR(doc.ata.data)}.</p>}
              {doc.respostas.map((r) => <p key={r.id} className="text-xs text-chumbo-300">Resposta: <Link className="text-ouro-300 underline" to={`/oficios/${r.id}`}>{numeroDe(r as never)}</Link> ({r.status})</p>)}
            </div>
          )}
        </div>
      )}
    </Dialogo>
  );
}
