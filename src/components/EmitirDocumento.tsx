// Emissão de cartas, certidões e declarações: escolher tipo e pessoa, conferir o texto e emitir.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileText, Search, X } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { hoje } from '../lib/formato';
import type { FichaMembro } from '../lib/tipos';
import type { Modelo, PreviaDocumento, TipoDocumento } from '../lib/tiposDocs';
import { useBuscaMembros } from './Busca';
import { AreaTexto, Botao, Caixa, Campo, Dialogo, Entrada, Selecao, Selo } from './ui';

export function EmitirDocumento({ aberto, aoFechar, pessoa, tipoInicial }: { aberto: boolean; aoFechar: () => void; pessoa?: { id: number; nome: string } | null; tipoInicial?: string }) {
  const nav = useNavigate();
  const toast = useToast();
  const { recarregar } = useApp();
  const [tipos, setTipos] = useState<Record<string, TipoDocumento>>({});
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [tipo, setTipo] = useState(tipoInicial ?? 'declaracao_membro');
  const [alvo, setAlvo] = useState<{ id: number; nome: string } | null>(pessoa ?? null);
  const [termo, setTermo] = useState('');
  const [modeloId, setModeloId] = useState<string>('');
  const [data, setData] = useState(hoje());
  const [destino, setDestino] = useState('');
  const [assinantes, setAssinantes] = useState({ presidente: '', secretario: '' });
  const [filhos, setFilhos] = useState<{ id: number; nome: string; nascimento: string | null }[]>([]);
  const [dependentes, setDependentes] = useState<number[]>([]);
  const [registrar, setRegistrar] = useState(true);
  const [previa, setPrevia] = useState<PreviaDocumento | null>(null);
  const [texto, setTexto] = useState('');
  const [editado, setEditado] = useState(false);
  const [emitindo, setEmitindo] = useState(false);
  const { achados } = useBuscaMembros(alvo ? '' : termo, 8);

  useEffect(() => {
    if (!aberto) return;
    api.get<Record<string, TipoDocumento>>('/documentos/tipos').then(setTipos).catch(() => {});
    api.get<{ modelos: Modelo[] }>('/documentos/modelos?categoria=documento').then((r) => setModelos(r.modelos)).catch(() => {});
    setAlvo(pessoa ?? null);
    setTipo(tipoInicial ?? 'declaracao_membro');
    setTermo('');
    setData(hoje());
    setDestino('');
    setDependentes([]);
    setRegistrar(true);
    setEditado(false);
    setPrevia(null);
    setAssinantes({ presidente: '', secretario: '' });
  }, [aberto, pessoa, tipoInicial]);

  // Filhos menores (para acompanhar a carta de transferência).
  useEffect(() => {
    if (!alvo || tipo !== 'carta_transferencia') return setFilhos([]);
    api
      .get<FichaMembro>(`/membros/${alvo.id}`)
      .then((f) => setFilhos(f.familia.filhos.filter((x) => !x.nascimento || Date.now() - new Date(x.nascimento).getTime() < 18 * 365.25 * 86400000)))
      .catch(() => setFilhos([]));
  }, [alvo, tipo]);

  // Prévia (refeita quando muda algo que entra no texto).
  useEffect(() => {
    if (!aberto || !alvo) return setPrevia(null);
    const t = setTimeout(() => {
      api
        .post<PreviaDocumento>('/documentos/previa', { tipo, pessoa_id: alvo.id, modelo_id: modeloId || undefined, dados: { data, destino, dependentes, assinantes: { ...(assinantes.presidente ? { presidente: assinantes.presidente } : {}), ...(assinantes.secretario ? { secretario: assinantes.secretario } : {}) } } })
        .then((p) => {
          setPrevia(p);
          if (!editado) setTexto(p.corpo);
          setAssinantes((a) => ({ presidente: a.presidente || p.dados.assinantes.presidente, secretario: a.secretario || p.dados.assinantes.secretario }));
        })
        .catch((e: ApiErro) => toast('erro', e.message));
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, alvo, tipo, modeloId, data, destino, dependentes]);

  const def = tipos[tipo];
  const modelosDoTipo = modelos.filter((m) => m.tipo === tipo);
  const emitir = async () => {
    if (!alvo || !previa) return;
    setEmitindo(true);
    try {
      const r = await api.post<{ id: number; numero: number; movimentacao_id: number | null; dependentes: string[] }>('/documentos', {
        tipo,
        pessoa_id: alvo.id,
        modelo_id: modeloId || undefined,
        corpo: texto,
        dados: { data, destino, dependentes, assinantes },
        registrarMovimentacao: registrar,
      });
      toast('ok', `Emitido: ${def?.rotulo ?? 'documento'} nº ${String(r.numero).padStart(3, '0')}/${previa.ano}${r.movimentacao_id ? ' — carta registrada nas movimentações' : ''}${r.dependentes?.length ? ` (com ${r.dependentes.join(', ')})` : ''}.`);
      recarregar();
      aoFechar();
      nav(`/imprimir/documento/${r.id}`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setEmitindo(false);
    }
  };

  const brancos = texto.includes('____');
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Emitir carta ou certidão"
      subtitulo={previa ? `Será o nº ${String(previa.numeroPrevisto).padStart(3, '0')}/${previa.ano} (${previa.sigla})` : 'Numeração anual por tipo de documento'}
      largura="max-w-5xl"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={emitindo} disabled={!previa || brancos || (def?.pedeDestino && !destino.trim())} onClick={emitir}>
            <FileText className="size-4" /> Emitir e imprimir
          </Botao>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <div className="space-y-4">
          <Campo rotulo="Documento">
            <Selecao value={tipo} onChange={(e) => { setTipo(e.target.value); setModeloId(''); setEditado(false); }}>
              {Object.entries(tipos).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="Pessoa">
            {alvo ? (
              <div className="flex h-9 items-center justify-between rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-sm">
                <span className="truncate">{alvo.nome}</span>
                {!pessoa && <button onClick={() => { setAlvo(null); setEditado(false); }} className="text-chumbo-500 hover:text-white" aria-label="Trocar pessoa"><X className="size-3.5" /></button>}
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-chumbo-500" />
                <Entrada className="pl-9" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar pelo nome…" />
                {!!achados.length && (
                  <div className="absolute z-10 mt-1 w-full rounded-md border border-chumbo-600 bg-carvao-800 p-1 shadow-xl">
                    {achados.map((m) => (
                      <button key={m.id} onClick={() => { setAlvo({ id: m.id, nome: m.nome }); setEditado(false); }} className="block w-full truncate rounded px-2 py-1.5 text-left text-sm hover:bg-carvao-700">
                        {m.nome} <span className="text-[11px] text-chumbo-500">· {m.situacaoRotulo}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Campo>
          {modelosDoTipo.length > 1 && (
            <Campo rotulo="Modelo">
              <Selecao value={modeloId} onChange={(e) => { setModeloId(e.target.value); setEditado(false); }}>
                <option value="">Padrão</option>
                {modelosDoTipo.map((m) => <option key={m.id} value={String(m.id)}>{m.nome}</option>)}
              </Selecao>
            </Campo>
          )}
          <Campo rotulo="Data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
          {def?.pedeDestino && (
            <Campo rotulo="Igreja de destino" obrigatorio>
              <Entrada value={destino} onChange={(e) => setDestino(e.target.value)} placeholder="Igreja Presbiteriana de …" />
            </Campo>
          )}
          {tipo === 'carta_transferencia' && !!filhos.length && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-chumbo-300">Filhos menores que acompanham a carta</p>
              {filhos.map((f) => (
                <Caixa key={f.id} rotulo={f.nome} checked={dependentes.includes(f.id)} onChange={(v) => setDependentes(v ? [...dependentes, f.id] : dependentes.filter((x) => x !== f.id))} />
              ))}
            </div>
          )}
          {def?.registraMovimentacao && (
            <Caixa
              rotulo="Registrar a carta expedida nas movimentações"
              dica="A pessoa continua no rol até a igreja de destino confirmar o recebimento (CI art. 18–22)."
              checked={registrar}
              onChange={setRegistrar}
            />
          )}
          <Campo rotulo="Presidente do Conselho"><Entrada value={assinantes.presidente} onChange={(e) => setAssinantes({ ...assinantes, presidente: e.target.value })} /></Campo>
          <Campo rotulo="Secretário do Conselho"><Entrada value={assinantes.secretario} onChange={(e) => setAssinantes({ ...assinantes, secretario: e.target.value })} /></Campo>
        </div>

        <div className="space-y-3">
          {!alvo ? (
            <p className="rounded-lg border border-dashed border-carvao-700 p-10 text-center text-sm text-chumbo-500">Escolha a pessoa para ver o texto.</p>
          ) : (
            <>
              {!!previa?.avisos.length && (
                <div className="space-y-1 rounded-lg border border-amber-800/50 bg-amber-950/25 p-3 text-xs text-amber-100">
                  {previa.avisos.map((a) => <p key={a} className="flex gap-2"><AlertTriangle className="size-3.5 shrink-0 text-amber-400" /> {a}</p>)}
                </div>
              )}
              <div className="flex items-center justify-between">
                <p className="text-xs text-chumbo-400">Texto do documento — pode ser ajustado antes de emitir.</p>
                {editado && <button onClick={() => { setEditado(false); previa && setTexto(previa.corpo); }} className="text-[11px] text-ouro-300 hover:text-ouro-200">Voltar ao texto do modelo</button>}
              </div>
              <AreaTexto rows={18} value={texto} onChange={(e) => { setTexto(e.target.value); setEditado(true); }} className="font-serif text-[15px] leading-relaxed" />
              {brancos && <p className="text-xs text-red-300">Há campos em branco (____): complete a ficha da pessoa ou o texto antes de emitir.</p>}
              {previa && <p className="text-[11px] text-chumbo-500">Modelo: {previa.modelo.nome} <Selo className="ml-1">{previa.sigla} {String(previa.numeroPrevisto).padStart(3, '0')}/{previa.ano}</Selo></p>}
            </>
          )}
        </div>
      </div>
    </Dialogo>
  );
}
