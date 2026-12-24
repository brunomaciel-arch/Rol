// Editor do ofício: as partes do documento à esquerda, a folha pronta à direita.

import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Ban, Copy, FileDown, Lock, Plus, Printer, Save, Trash2, X } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR } from '../lib/formato';
import { ESPECIE, numeroDe, type Assinante, type DadosOficio, type Oficio } from '../lib/oficio';
import { Anexos } from '../components/Anexos';
import { PapelOficio } from '../components/PapelOficio';
import { AreaTexto, Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selo } from '../components/ui';

type Rascunho = Pick<Oficio, 'especie' | 'data' | 'assunto' | 'correspondente' | 'dados'>;
const LISTAS = ['fatos', 'considerandos', 'resolucoes'] as const;
const naTela = (o: Oficio): Rascunho => ({ especie: o.especie, data: o.data, assunto: o.assunto, correspondente: o.correspondente, dados: o.dados });
/** Enquanto se digita, a lista guarda linhas em branco; na folha e ao gravar elas saem. */
const limpar = (r: Rascunho): Rascunho => ({ ...r, dados: { ...r.dados, ...Object.fromEntries(LISTAS.map((k) => [k, (r.dados[k] ?? []).map((x) => x.trim()).filter(Boolean)])) } });

export function EditorOficio() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [o, setO] = useState<Oficio | null>(null);
  const [r, setR] = useState<Rascunho | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sujo, setSujo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [dialogo, setDialogo] = useState<'expedir' | 'cancelar' | 'excluir' | null>(null);
  const [numero, setNumero] = useState('');
  const [motivo, setMotivo] = useState('');
  const { dados: apoio } = useDados<{ assinantes: Assinante[] }>('/correspondencias/modelos');
  const previa = useDeferredValue(r);

  const receber = (x: Oficio) => {
    setO(x);
    setR(naTela(x));
    setSujo(false);
  };
  useEffect(() => {
    setO(null);
    api.get<Oficio>(`/correspondencias/${id}`).then((x) => (x.sentido === 'expedido' ? receber(x) : setErro('Este é um documento recebido.'))).catch((e: ApiErro) => setErro(e.message));
  }, [id]);
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sujo]);

  if (erro) return <FalhaCarga erro={erro} />;
  if (!o || !r || !previa) return <Carregando />;

  const rascunho = o.status === 'rascunho';
  const comunicado = r.especie === 'comunicado';
  const d = r.dados;
  const mudar = (p: Partial<Rascunho>) => { setR({ ...r, ...p }); setSujo(true); };
  const mudarDados = (p: Partial<DadosOficio>) => mudar({ dados: { ...d, ...p } });
  const texto = (k: 'emissor' | 'tratamento' | 'ac' | 'complemento' | 'vocativo' | 'titulo' | 'introducao' | 'frase_considerandos' | 'frase_resolucoes' | 'final' | 'fecho' | 'cidade' | 'versiculo') => ({ value: d[k] ?? '', onChange: (e: { target: { value: string } }) => mudarDados({ [k]: e.target.value }) });
  const linhas = (k: (typeof LISTAS)[number]) => ({ value: (d[k] ?? []).join('\n'), onChange: (e: { target: { value: string } }) => mudarDados({ [k]: e.target.value === '' ? [] : e.target.value.split('\n') }) });
  const assinantes = d.assinantes ?? [];
  const setAss = (l: Assinante[]) => mudarDados({ assinantes: l });

  const tentar = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
      return true;
    } catch (e) {
      toast('erro', (e as ApiErro).message);
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const gravar = async () => receber(await api.put<Oficio>(`/correspondencias/${o.id}`, limpar(r)));
  const salvar = () => tentar(async () => { await gravar(); toast('ok', 'Rascunho salvo.'); });
  const verPdf = async () => { if (!sujo || (await tentar(gravar))) nav(`/imprimir/oficio/${o.id}`); };
  const abrirExpedir = () => tentar(async () => {
    const x = await api.put<Oficio>(`/correspondencias/${o.id}`, limpar(r));
    receber(x);
    setNumero(String(x.numeroPrevisto ?? ''));
    setDialogo('expedir');
  });
  const expedir = () => tentar(async () => {
    receber(await api.post<Oficio>(`/correspondencias/${o.id}/expedir`, { numero: numero ? Number(numero) : undefined }));
    setDialogo(null);
    toast('ok', 'Documento expedido. Salve o PDF para enviar.');
    nav(`/imprimir/oficio/${o.id}`);
  });
  const copiar = () => tentar(async () => { const x = await api.post<{ id: number }>('/correspondencias', { copiar: o.id }); nav(`/oficios/${x.id}`); });
  const cancelar = () => tentar(async () => {
    await api.post(`/correspondencias/${o.id}/cancelar`, { motivo });
    setDialogo(null);
    receber(await api.get<Oficio>(`/correspondencias/${o.id}`));
    toast('ok', 'Documento cancelado. O número continua reservado.');
  });
  const excluir = () => tentar(async () => { await api.del(`/correspondencias/${o.id}`); toast('ok', 'Rascunho apagado.'); nav('/oficios'); });
  const recarregarAnexos = () => api.get<Oficio>(`/correspondencias/${o.id}`).then(setO).catch(() => {});

  return (
    <>
      <Cabecalho
        sobretitulo="Ofícios e documentos"
        titulo={rascunho ? r.assunto || 'Documento sem assunto' : numeroDe(o)}
        subtitulo={<>{rascunho ? `Rascunho de ${ESPECIE[r.especie].toLowerCase()}` : `${o.assunto} · ${dataBR(o.data)}`}{o.ata && <> · <Link className="text-ouro-300 underline" to={`/atas/${o.ata.id}`}>Ata nº {o.ata.numero}</Link></>}{o.referencia && <> · em resposta a “{o.referencia.assunto}”</>}</>}
        acoes={
          rascunho ? (
            <>
              <Botao variante="fantasma" aria-label="Apagar rascunho" onClick={() => setDialogo('excluir')}><Trash2 className="size-4" /></Botao>
              <Botao disabled={!sujo} carregando={ocupado && !dialogo} onClick={salvar}><Save className="size-4" /> Salvar</Botao>
              <Botao disabled={ocupado} onClick={verPdf}><Printer className="size-4" /> Prévia</Botao>
              <Botao variante="primario" disabled={ocupado} onClick={abrirExpedir}><Lock className="size-4" /> Expedir…</Botao>
            </>
          ) : (
            <>
              {o.status === 'expedido' && <Botao variante="fantasma" onClick={() => setDialogo('cancelar')}><Ban className="size-4" /> Cancelar documento</Botao>}
              <Botao disabled={ocupado} onClick={copiar}><Copy className="size-4" /> Usar como base</Botao>
              <Botao variante="primario" onClick={verPdf}><FileDown className="size-4" /> Imprimir / PDF</Botao>
            </>
          )
        }
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_32rem]">
        <div className="space-y-6">
          {!rascunho && (
            <Cartao titulo="Situação" acao={<Selo tom={o.status === 'expedido' ? 'ok' : 'perigo'}>{o.status}</Selo>}>
              {o.status === 'cancelado' ? <p className="text-sm text-chumbo-300">Motivo: {o.motivo_cancelamento}</p> : (
                <>
                  <p className="mb-4 text-sm text-chumbo-300">O documento expedido não muda mais. Depois de assinar o PDF à mão ou pelo gov.br, guarde aqui a versão assinada.</p>
                  <Anexos id={o.id} anexos={o.anexos} rotulo="Anexar versão assinada" aoMudar={recarregarAnexos} />
                </>
              )}
            </Cartao>
          )}
          {rascunho && (
            <>
              <Cartao titulo={comunicado ? 'Título e data' : 'Destinatário e assunto'}>
                <div className="grid gap-4 sm:grid-cols-6">
                  {comunicado ? (
                    <Campo rotulo="Título" className="sm:col-span-6"><Entrada {...texto('titulo')} /></Campo>
                  ) : (
                    <>
                      <Campo rotulo="Tratamento" className="sm:col-span-2"><Entrada {...texto('tratamento')} placeholder="Ao / À / Ao Reverendíssimo" /></Campo>
                      <Campo rotulo="Destinatário" obrigatorio className="sm:col-span-4"><Entrada value={r.correspondente} onChange={(e) => mudar({ correspondente: e.target.value })} placeholder="Presbitério …" /></Campo>
                      <Campo rotulo="Aos cuidados de (A/C)" className="sm:col-span-3"><Entrada {...texto('ac')} placeholder="Rev. … – Secretário Executivo" /></Campo>
                      <Campo rotulo="Função ou encaminhamento" className="sm:col-span-3"><Entrada {...texto('complemento')} placeholder="Secretário Presbiterial de UPHs" /></Campo>
                    </>
                  )}
                  <Campo rotulo="Assunto" obrigatorio className="sm:col-span-6"><AreaTexto rows={2} value={r.assunto} onChange={(e) => mudar({ assunto: e.target.value.replace(/\n/g, ' ') })} /></Campo>
                  <Campo rotulo="Cidade" className="sm:col-span-3"><Entrada {...texto('cidade')} /></Campo>
                  <Campo rotulo="Data" className="sm:col-span-3"><Entrada type="date" value={r.data} onChange={(e) => e.target.value && mudar({ data: e.target.value })} /></Campo>
                  <Campo rotulo="Órgão emissor, se não for o Conselho" className="sm:col-span-6"><Entrada {...texto('emissor')} placeholder="Junta Diaconal; Sociedade Auxiliadora Feminina…" /></Campo>
                </div>
              </Cartao>
              <Cartao titulo="Texto" subtitulo="As partes vazias não aparecem. Use **negrito** e *itálico*.">
                <div className="space-y-4">
                  {!comunicado && <Campo rotulo="Saudação"><Entrada {...texto('vocativo')} placeholder="Colendo Concílio,  /  Prezados irmãos," /></Campo>}
                  <Campo rotulo="Introdução"><AreaTexto rows={4} {...texto('introducao')} /></Campo>
                  {(d.secoes || !!d.fatos?.length) && <Campo rotulo="Fatos" dica="Um por linha. O Rol numera e pontua."><AreaTexto rows={5} {...linhas('fatos')} /></Campo>}
                  {(comunicado || !!d.frase_considerandos) && <Campo rotulo="Frase antes das razões"><Entrada {...texto('frase_considerandos')} /></Campo>}
                  <Campo rotulo={comunicado ? 'Razões' : 'Considerandos'} dica="Um por linha."><AreaTexto rows={5} {...linhas('considerandos')} /></Campo>
                  {(!!d.considerandos?.length || !!d.frase_resolucoes || d.secoes) && <Campo rotulo="Frase antes das resoluções ou pedidos"><Entrada {...texto('frase_resolucoes')} placeholder="O Conselho resolveu:" /></Campo>}
                  <Campo rotulo={d.secoes ? 'Pedidos' : 'Resoluções'} dica="Uma por linha. O Rol numera e pontua."><AreaTexto rows={5} {...linhas('resolucoes')} /></Campo>
                  <Campo rotulo="Texto final"><AreaTexto rows={3} {...texto('final')} /></Campo>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Campo rotulo="Fecho"><Entrada {...texto('fecho')} placeholder="Atenciosamente," /></Campo>
                    <Campo rotulo="Versículo ou lema (opcional)"><Entrada {...texto('versiculo')} /></Campo>
                  </div>
                  <div className="grid gap-2 border-t border-carvao-700 pt-4 sm:grid-cols-2">
                    {!comunicado && <Caixa rotulo="Dividir em Fatos, Fundamentação e Pedido" checked={!!d.secoes} onChange={(v) => mudarDados({ secoes: v })} />}
                    <Caixa rotulo="Começar cada considerando por CONSIDERANDO" checked={!!d.considerando_extenso} onChange={(v) => mudarDados({ considerando_extenso: v })} />
                    {!comunicado && <Caixa rotulo="Pôr a data no fim, junto das assinaturas" checked={!!d.data_final} onChange={(v) => mudarDados({ data_final: v })} />}
                    <Caixa rotulo="Mostrar o número no documento" checked={d.mostrar_numero !== false} onChange={(v) => mudarDados({ mostrar_numero: v })} />
                  </div>
                </div>
              </Cartao>
              <Cartao titulo="Quem assina">
                <div className="space-y-3">
                  {assinantes.map((a, i) => (
                    <div key={i} className="flex gap-2">
                      <Entrada aria-label={`Nome do ${i + 1}º assinante`} placeholder="Nome" value={a.nome} onChange={(e) => setAss(assinantes.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
                      <Entrada aria-label={`Cargo do ${i + 1}º assinante`} placeholder="Cargo" value={a.cargo} onChange={(e) => setAss(assinantes.map((x, j) => (j === i ? { ...x, cargo: e.target.value } : x)))} />
                      <Botao variante="fantasma" aria-label={`Remover ${i + 1}º assinante`} onClick={() => setAss(assinantes.filter((_, j) => j !== i))}><X className="size-4" /></Botao>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    {apoio?.assinantes.filter((a) => a.nome && !assinantes.some((x) => x.cargo === a.cargo)).map((a) => <Botao key={a.cargo} tamanho="sm" onClick={() => setAss([...assinantes, a])}><Plus className="size-3.5" /> {a.cargo}</Botao>)}
                    <Botao tamanho="sm" disabled={assinantes.length >= 12} onClick={() => setAss([...assinantes, { nome: '', cargo: '' }])}><Plus className="size-3.5" /> Outra pessoa</Botao>
                  </div>
                </div>
              </Cartao>
            </>
          )}
        </div>
        <div className="max-h-[calc(100vh-4rem)] overflow-auto rounded-xl border border-carvao-700 bg-[#3a3b3d] p-4 xl:sticky xl:top-6" role="region" aria-label="Prévia do documento" tabIndex={0}>
          <PreviaFolha o={o} r={previa} />
        </div>
      </div>

      <Dialogo aberto={dialogo === 'expedir'} aoFechar={() => setDialogo(null)} titulo="Expedir documento" rodape={<><Botao variante="fantasma" onClick={() => setDialogo(null)}>Voltar</Botao><Botao variante="primario" carregando={ocupado} onClick={expedir}>Expedir</Botao></>}>
        <Campo rotulo={`Número do ${ESPECIE[r.especie].toLowerCase()} em ${r.data.slice(0, 4)}`} dica="Mude só se a numeração começou fora do Rol."><Entrada type="number" min={1} className="w-32" value={numero} onChange={(e) => setNumero(e.target.value)} /></Campo>
        <p className="mt-4 text-sm text-chumbo-300">Depois de expedido, o texto não pode mais ser alterado. Se houver erro, cancele e use este documento como base de outro.</p>
      </Dialogo>
      <Dialogo aberto={dialogo === 'cancelar'} aoFechar={() => setDialogo(null)} titulo="Cancelar documento" rodape={<><Botao variante="fantasma" onClick={() => setDialogo(null)}>Voltar</Botao><Botao variante="perigo" carregando={ocupado} disabled={motivo.trim().length < 5} onClick={cancelar}>Cancelar documento</Botao></>}>
        <Campo rotulo="Motivo" dica="O documento continua na lista, marcado como cancelado, e o número não volta a ser usado."><Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Substituído pelo ofício nº …" /></Campo>
      </Dialogo>
      <Dialogo aberto={dialogo === 'excluir'} aoFechar={() => setDialogo(null)} titulo="Apagar rascunho" rodape={<><Botao variante="fantasma" onClick={() => setDialogo(null)}>Voltar</Botao><Botao variante="perigo" carregando={ocupado} onClick={excluir}>Apagar</Botao></>}>
        <p className="text-sm text-chumbo-300">O rascunho será apagado. Isso não pode ser desfeito.</p>
      </Dialogo>
    </>
  );
}

function PreviaFolha({ o, r }: { o: Oficio; r: Rascunho }) {
  const [folha, setFolha] = useState(() => ({ ...o, ...limpar(r) }));
  // A folha é remontada quando a digitação dá uma pausa: medir a cada tecla deixaria o texto pesado.
  useEffect(() => {
    const t = setTimeout(() => setFolha({ ...o, ...limpar(r) }), 250);
    return () => clearTimeout(t);
  }, [o, r]);
  return <PapelOficio o={folha} igreja={o.igreja} timbre={o.timbre} previa marca={o.status === 'cancelado' ? 'CANCELADO' : undefined} />;
}
