// Editor de ata: dados estruturados (presenças, ata anterior, assuntos) → texto em parágrafo
// único com notas de rodapé → lavratura (imutável). Autos de correção, emenda ou acréscimo.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Wand2, Save, Printer, Lock, Plus, Trash2, FilePen, AlertTriangle, ListPlus, ScrollText, Inbox } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useToast } from '../lib/contexto';
import { dataBR, dataExtenso, hoje, semTitulo } from '../lib/formato';
import { contarFolhas, textoComNotas } from '../lib/paginar';
import type { Ata, ContextoAta, DadosAta, ItemAta, Presenca } from '../lib/tiposDocs';
import { assinaturasDe } from './Imprimir';
import { AreaTexto, Botao, Caixa, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, cx } from '../components/ui';

type Rascunho = Pick<Ata, 'tipo' | 'data' | 'hora_inicio' | 'hora_fim' | 'local' | 'texto' | 'notas'> & { dados: DadosAta; movimentacoes: number[] };

export function EditorAta() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [ata, setAta] = useState<Ata | null>(null);
  const [r, setR] = useState<Rascunho | null>(null);
  const [ctx, setCtx] = useState<ContextoAta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sujo, setSujo] = useState(false);
  const [textoVelho, setTextoVelho] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [lavrar, setLavrar] = useState(false);
  const [auto, setAuto] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const [ajustar, setAjustar] = useState(false);

  const carregar = async () => {
    try {
      const a = await api.get<Ata>(`/atas/${id}`);
      setAta(a);
      setR({ tipo: a.tipo, data: a.data, hora_inicio: a.hora_inicio, hora_fim: a.hora_fim, local: a.local, texto: a.texto, notas: a.notas, dados: a.dados, movimentacoes: a.movimentacoes.map((m) => m.id) });
      setSujo(false);
      if (a.tipo !== 'auto' && a.status === 'rascunho') {
        api.get<ContextoAta>(`/atas/contexto?livro=${a.livro.tipo}&data=${a.data}`).then(setCtx).catch(() => {});
      }
    } catch (e) {
      setErro((e as ApiErro).message);
    }
  };
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Aviso ao sair com alterações não salvas.
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sujo]);

  if (erro) return <FalhaCarga erro={erro} />;
  if (!ata || !r) return <Carregando />;

  const lavrada = ata.status === 'lavrada';
  const ehAuto = ata.tipo === 'auto';
  const mudar = (p: Partial<Rascunho>, afetaTexto = true) => {
    setR({ ...r, ...p });
    setSujo(true);
    if (afetaTexto && r.texto) setTextoVelho(true);
  };
  const mudarDados = (p: Partial<DadosAta>) => mudar({ dados: { ...r.dados, ...p } });

  const salvar = async (extra?: Partial<Rascunho>) => {
    const corpo = { ...r, ...extra };
    setSalvando(true);
    try {
      await api.put(`/atas/${ata.id}`, { tipo: corpo.tipo, data: corpo.data, hora_inicio: corpo.hora_inicio, hora_fim: corpo.hora_fim, local: corpo.local, dados: corpo.dados, texto: corpo.texto, notas: corpo.notas, movimentacoes: corpo.movimentacoes });
      setSujo(false);
      return true;
    } catch (e) {
      toast('erro', (e as ApiErro).message);
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const gerar = async () => {
    try {
      const g = await api.post<{ texto: string; notas: string[]; faltando: string[] }>(`/atas/${ata.id}/gerar`, { data: r.data, hora_inicio: r.hora_inicio, hora_fim: r.hora_fim, local: r.local, dados: r.dados });
      const novo = { ...r, texto: g.texto, notas: g.notas };
      setR(novo);
      setTextoVelho(false);
      if (await salvar({ texto: g.texto, notas: g.notas })) toast('ok', g.texto.includes('____') ? 'Texto gerado. Complete os campos em branco (____).' : 'Texto gerado e salvo.');
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };

  const imprimir = async () => {
    if (!lavrada && sujo && !(await salvar())) return;
    nav(`/imprimir/ata/${ata.id}`);
  };

  const titulo = ehAuto ? `Auto de ${String(r.dados.tipo_auto || 'correção').toLowerCase()} — ata nº ${ata.referencia?.numero ?? ''}` : `Ata nº ${ata.numero}`;
  return (
    <>
      <Cabecalho
        sobretitulo={<Link to="/atas" className="hover:text-chumbo-200">{ata.livro.rotulo}</Link>}
        titulo={titulo}
        subtitulo={`${ehAuto ? '' : ata.tipo === 'extraordinaria' ? 'Reunião extraordinária · ' : 'Reunião ordinária · '}${dataExtenso(ata.data)}${lavrada ? ` · lavrada, folha${(ata.folhas ?? 1) > 1 ? 's' : ''} ${ata.folha_inicial}${(ata.folhas ?? 1) > 1 ? `–${(ata.folha_inicial ?? 0) + (ata.folhas ?? 1) - 1}` : ''}` : ''}`}
        acoes={
          <>
            {lavrada ? (
              <>
                <Selo tom="ok" className="self-center"><Lock className="size-3" /> lavrada</Selo>
                {!ehAuto && ata.livro.aberto && <Botao onClick={() => setAuto(true)}><FilePen className="size-4" /> Auto de correção…</Botao>}
              </>
            ) : (
              <>
                <Botao variante="fantasma" onClick={() => setExcluir(true)}><Trash2 className="size-4" /></Botao>
                <Botao onClick={() => salvar().then((ok) => ok && toast('ok', 'Rascunho salvo.'))} carregando={salvando} disabled={!sujo}><Save className="size-4" /> Salvar</Botao>
                <Botao onClick={gerar}><Wand2 className="size-4" /> Gerar texto</Botao>
              </>
            )}
            <Botao onClick={imprimir}><Printer className="size-4" /> {lavrada ? 'Imprimir / PDF' : 'Visualizar'}</Botao>
            {!lavrada && <Botao variante="primario" onClick={() => setLavrar(true)} disabled={!r.texto}><Lock className="size-4" /> Lavrar…</Botao>}
          </>
        }
      />

      {lavrada ? (
        <AtaLavrada ata={ata} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            {ehAuto ? <FormAuto r={r} mudarDados={mudarDados} /> : <FormAta comDocumentos={ata.livro.tipo === 'conselho'} r={r} ctx={ctx} mudar={mudar} mudarDados={mudarDados} />}
          </div>
          <div className="space-y-4 xl:sticky xl:top-4 xl:self-start">
            <Cartao
              titulo="Texto da ata"
              subtitulo={ajustar ? `Parágrafo único. [^n] marca as notas de rodapé${ata.formato.destaques ? '; **negrito**, _sublinhado_ e *itálico*' : ''}.` : 'Como sairá na ata. Pode ser ajustado à mão antes de lavrar.'}
              acao={
                <div className="flex gap-2">
                  {r.texto && <Botao tamanho="sm" aria-pressed={ajustar} onClick={() => setAjustar(!ajustar)}><FilePen className="size-3.5" /> {ajustar ? 'Ver pronto' : 'Ajustar à mão'}</Botao>}
                  <Botao tamanho="sm" onClick={gerar}><Wand2 className="size-3.5" /> {r.texto ? 'Gerar de novo' : 'Gerar'}</Botao>
                </div>
              }
            >
              {textoVelho && (
                <p className="mb-3 flex gap-2 rounded-md border border-amber-800/50 bg-amber-950/25 p-2.5 text-xs text-amber-100">
                  <AlertTriangle className="size-4 shrink-0 text-amber-400" /> Os dados mudaram depois que o texto foi gerado. Gere de novo (ajustes feitos à mão no texto serão substituídos).
                </p>
              )}
              {r.texto ? (
                <>
                  {!ajustar && <p className="max-h-[60vh] overflow-y-auto text-justify font-serif text-[15px] leading-relaxed text-chumbo-200" tabIndex={0} role="region" aria-label="Texto da ata" dangerouslySetInnerHTML={{ __html: textoComNotas(r.texto, ata.formato.destaques) }} />}
                  {ajustar && <AreaTexto rows={18} aria-label="Texto da ata" value={r.texto ?? ''} onChange={(e) => mudar({ texto: e.target.value.replace(/\n+/g, ' ') }, false)} className="font-serif text-[15px] leading-relaxed" />}
                  {r.texto.includes('____') && <p className="mt-2 text-xs text-red-300">Há campos em branco (____). Complete-os antes de lavrar.</p>}
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-medium text-chumbo-300">Notas de rodapé</p>
                    <ol className="space-y-1.5">
                      {r.notas.map((n, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <span className="w-5 text-right text-xs text-ouro-400 tabular-nums">{i + 1}</span>
                          <Entrada value={n} onChange={(e) => { const nn = [...r.notas]; nn[i] = e.target.value; mudar({ notas: nn }, false); }} className="h-8 text-xs" />
                        </li>
                      ))}
                    </ol>
                  </div>
                </>
              ) : (
                <p className="rounded-lg border border-dashed border-carvao-700 p-8 text-center text-sm text-chumbo-500">Preencha os dados ao lado e clique em <b>Gerar</b>.</p>
              )}
            </Cartao>
          </div>
        </div>
      )}

      <Lavrar aberto={lavrar} ata={ata} r={r} aoFechar={() => setLavrar(false)} antes={() => (sujo ? salvar() : Promise.resolve(true))} aoLavrar={() => { setLavrar(false); carregar(); }} />
      <NovoAuto aberto={auto} ata={ata} aoFechar={() => setAuto(false)} />
      <Dialogo
        aberto={excluir}
        aoFechar={() => setExcluir(false)}
        titulo="Excluir rascunho"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setExcluir(false)}>Cancelar</Botao>
            <Botao variante="perigo" onClick={async () => {
              try {
                await api.del(`/atas/${ata.id}`);
                toast('ok', 'Rascunho excluído.');
                setSujo(false);
                nav('/atas');
              } catch (e) {
                toast('erro', (e as ApiErro).message);
              }
            }}>Excluir</Botao>
          </>
        }
      >
        <p className="text-sm text-chumbo-300">O rascunho será apagado. Só a ata de número mais alto pode ser excluída, para não deixar lacunas na numeração.</p>
      </Dialogo>
    </>
  );
}

// ---------------------------------------------------------------- formulário da ata
function FormAta({ r, ctx, mudar, mudarDados, comDocumentos }: { comDocumentos: boolean; r: Rascunho; ctx: ContextoAta | null; mudar: (p: Partial<Rascunho>) => void; mudarDados: (p: Partial<DadosAta>) => void }) {
  const d = r.dados;
  const presentes = d.presentes ?? [];
  const nomesPresentes = presentes.filter((p) => p.presente !== false).map((p) => (p.funcao === 'pastor' ? `Rev. ${semTitulo(p.nome)}` : p.funcao === 'presbitero' ? `Presb. ${semTitulo(p.nome)}` : p.nome));
  const itens = d.itens ?? [];
  const setItens = (it: ItemAta[]) => mudarDados({ itens: it });

  const marcarPresenca = (i: number, presente: boolean) => {
    const ps = presentes.map((p, j) => (j === i ? { ...p, presente } : p));
    const ausentes = ps.filter((p) => p.presente === false).map((p) => ({ nome: p.funcao === 'pastor' ? `Rev. ${semTitulo(p.nome)}` : p.nome, justificativa: d.ausentes?.find((a) => a.nome.endsWith(p.nome))?.justificativa ?? '' }));
    mudarDados({ presentes: ps, ausentes });
  };
  const [outro, setOutro] = useState('');

  return (
    <>
      <Cartao titulo="Reunião">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Campo rotulo="Tipo">
            <Selecao value={r.tipo} onChange={(e) => mudar({ tipo: e.target.value as Rascunho['tipo'] })}>
              <option value="ordinaria">Ordinária</option>
              <option value="extraordinaria">Extraordinária</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Data"><Entrada type="date" max={hoje()} value={r.data} onChange={(e) => mudar({ data: e.target.value })} /></Campo>
          <Campo rotulo="Início"><Entrada type="time" value={r.hora_inicio ?? ''} onChange={(e) => mudar({ hora_inicio: e.target.value })} /></Campo>
          <Campo rotulo="Término" obrigatorio><Entrada type="time" value={r.hora_fim ?? ''} onChange={(e) => mudar({ hora_fim: e.target.value })} /></Campo>
          <Campo rotulo="Local" className="col-span-2 md:col-span-4" dica="Ex.: na sala do Conselho; no templo da igreja; na residência do Presb. …">
            <Entrada value={r.local ?? ''} disabled={d.plataforma != null} onChange={(e) => mudar({ local: e.target.value })} placeholder="no templo da igreja" />
          </Campo>
          <div className="col-span-2 flex flex-wrap items-center gap-3 md:col-span-4">
            <Caixa rotulo="Reunião por videoconferência" checked={d.plataforma != null} onChange={(v) => mudarDados({ plataforma: v ? 'Google Meet' : undefined })} />
            {d.plataforma != null && <Entrada className="h-8 w-56 text-xs" aria-label="Plataforma" value={d.plataforma} onChange={(e) => mudarDados({ plataforma: e.target.value })} />}
          </div>
        </div>
      </Cartao>

      <Cartao titulo="Mesa e presenças" subtitulo="Membros do Conselho na data da reunião (pastores e presbíteros em exercício).">
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Presidente"><Entrada list="nomes-conselho" value={d.presidente?.nome ?? ''} onChange={(e) => mudarDados({ presidente: { nome: e.target.value } })} /></Campo>
          <Campo rotulo="Secretário"><Entrada list="nomes-conselho" value={d.secretario?.nome ?? ''} onChange={(e) => mudarDados({ secretario: { ...d.secretario, nome: e.target.value } })} /></Campo>
          <Campo rotulo="O secretário atua como" className="col-span-2" dica="Na ausência do secretário efetivo, quem lavra a ata assina como “secretário ad hoc”; se o presidente acumular, “Presidente-Secretário” (art. 16).">
            <Selecao value={d.secretario?.modo ?? 'efetivo'} onChange={(e) => mudarDados({ secretario: { nome: d.secretario?.nome ?? '', modo: e.target.value as 'efetivo' } })}>
              <option value="efetivo">Secretário efetivo</option>
              <option value="ad_hoc">Secretário ad hoc</option>
              <option value="presidente_secretario">Presidente-Secretário</option>
            </Selecao>
          </Campo>
        </div>
        <datalist id="nomes-conselho">{nomesPresentes.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="mt-4 space-y-2">
          {presentes.map((p: Presenca, i) => (
            <div key={i} className="flex items-center gap-3">
              <Caixa rotulo={`${p.funcao === 'pastor' ? 'Rev. ' : p.funcao === 'presbitero' ? 'Presb. ' : ''}${semTitulo(p.nome)}`} checked={p.presente !== false} onChange={(v) => marcarPresenca(i, v)} />
              {p.presente === false && (
                <Entrada
                  className="h-8 flex-1 text-xs"
                  placeholder="Justificativa da ausência (opcional)"
                  value={d.ausentes?.find((a) => a.nome.endsWith(p.nome))?.justificativa ?? ''}
                  onChange={(e) => mudarDados({ ausentes: (d.ausentes ?? []).map((a) => (a.nome.endsWith(p.nome) ? { ...a, justificativa: e.target.value } : a)) })}
                />
              )}
              {!p.pessoa_id && <button onClick={() => mudarDados({ presentes: presentes.filter((_, j) => j !== i) })} className="text-chumbo-500 hover:text-red-400" aria-label="Remover"><Trash2 className="size-3.5" /></button>}
            </div>
          ))}
          {!presentes.length && <p className="text-xs text-amber-300">Nenhum membro do Conselho em exercício nesta data. Registre os oficiais em “Oficiais e governo” ou acrescente os nomes abaixo.</p>}
          <div className="flex gap-2 pt-1">
            <Entrada className="h-8 text-xs" placeholder="Acrescentar presbítero (nome)" value={outro} onChange={(e) => setOutro(e.target.value)} />
            <Botao tamanho="sm" disabled={outro.trim().length < 3} onClick={() => { mudarDados({ presentes: [...presentes, { nome: outro.trim(), funcao: 'presbitero', presente: true }] }); setOutro(''); }}><Plus className="size-3.5" /> Acrescentar</Botao>
          </div>
        </div>
        <Campo rotulo="Visitantes e convidados (opcional)" className="mt-4" dica="Quem não é do Conselho e teve a presença registrada.">
          <Entrada value={d.visitantes ?? ''} onChange={(e) => mudarDados({ visitantes: e.target.value })} placeholder="Diác. … (presidente da Junta Diaconal) e o irmão …" />
        </Campo>
        <div className="mt-4">
          <Caixa rotulo="Registrar a verificação de quórum (EST art. 32)" checked={d.quorum !== false} onChange={(v) => mudarDados({ quorum: v })} />
        </div>
      </Cartao>

      <Cartao titulo="Abertura e ata anterior">
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Oração inicial por"><Entrada list="nomes-conselho" value={d.oracao_inicial ?? ''} onChange={(e) => mudarDados({ oracao_inicial: e.target.value })} /></Campo>
          <Campo rotulo="Devocional (opcional)"><Entrada value={d.devocional ?? ''} onChange={(e) => mudarDados({ devocional: e.target.value })} placeholder="com leitura bíblica de Salmo 133" /></Campo>
          <Campo rotulo="Ata anterior">
            <Selecao value={d.ata_anterior?.situacao ?? 'aprovada'} onChange={(e) => mudarDados({ ata_anterior: { ...d.ata_anterior, situacao: e.target.value as 'aprovada' } })}>
              <option value="aprovada">Lida e aprovada</option>
              <option value="aprovada_emendas">Aprovada com emendas</option>
              <option value="adiada">Leitura adiada</option>
              <option value="primeira">Não há (primeira do livro)</option>
            </Selecao>
          </Campo>
          {d.ata_anterior?.situacao !== 'primeira' && (
            <Campo rotulo="Número da ata anterior">
              <Entrada type="number" value={d.ata_anterior?.numero ?? ''} onChange={(e) => mudarDados({ ata_anterior: { situacao: d.ata_anterior?.situacao ?? 'aprovada', ...d.ata_anterior, numero: Number(e.target.value) || undefined } })} />
            </Campo>
          )}
          {(d.ata_anterior?.situacao === 'aprovada_emendas' || d.ata_anterior?.situacao === 'adiada') && (
            <Campo rotulo={d.ata_anterior.situacao === 'adiada' ? 'Motivo' : 'Emendas'} className="col-span-2">
              <Entrada value={d.ata_anterior.observacao ?? ''} onChange={(e) => mudarDados({ ata_anterior: { ...d.ata_anterior!, observacao: e.target.value } })} />
            </Campo>
          )}
        </div>
      </Cartao>

      <Cartao titulo="Assuntos" subtitulo="Cada um ganha sua nota de rodapé. Documentos recebidos vão para o EXPEDIENTE (Doc. nº 1, 2…); os demais, para ASSUNTOS INTERNOS ou EXTERNOS (art. 18).">
        <div className="space-y-3">
          {itens.map((it, i) => (
            <div key={i} className="rounded-lg border border-carvao-700 bg-carvao-900/40 p-3">
              <div className="flex items-center gap-2">
                <span className="w-6 text-right font-display text-lg text-ouro-400 tabular-nums">{i + 1})</span>
                <Selecao className="h-8 w-32 text-xs" value={it.secao} onChange={(e) => setItens(itens.map((x, j) => (j === i ? { ...x, secao: e.target.value as ItemAta['secao'] } : x)))}>
                  <option value="expediente">Documento</option>
                  <option value="internos">Interno</option>
                  <option value="externos">Externo</option>
                </Selecao>
                <Entrada className="h-8 flex-1 text-sm" placeholder={it.secao === 'expediente' ? 'Documento (ex.: Pedido de uso do salão social)' : 'Título (ex.: Movimentação de membros)'} value={it.titulo} onChange={(e) => setItens(itens.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))} />
                <button disabled={i === 0} onClick={() => { const n = [...itens]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setItens(n); }} className="p-1 text-chumbo-500 hover:text-white disabled:opacity-30" aria-label="Subir"><ArrowUp className="size-3.5" /></button>
                <button disabled={i === itens.length - 1} onClick={() => { const n = [...itens]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; setItens(n); }} className="p-1 text-chumbo-500 hover:text-white disabled:opacity-30" aria-label="Descer"><ArrowDown className="size-3.5" /></button>
                <button onClick={() => setItens(itens.filter((_, j) => j !== i))} className="p-1 text-chumbo-500 hover:text-red-400" aria-label="Remover assunto"><Trash2 className="size-3.5" /></button>
              </div>
              <div className="mt-3 grid gap-3">
                {it.secao === 'expediente' && <Entrada className="h-8 text-sm" aria-label="Oriundo de" placeholder="Oriundo de (ex.: Junta Diaconal; Presbitério; Fulano de Tal)" value={it.origem ?? ''} onChange={(e) => setItens(itens.map((x, j) => (j === i ? { ...x, origem: e.target.value } : x)))} />}
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium tracking-wide text-chumbo-400 uppercase">Assunto tratado</span>
                  <AreaTexto rows={3} className="text-sm" placeholder="O que foi apresentado e discutido (ex.: O presidente apresentou o pedido da UMP para…)" value={it.texto} onChange={(e) => setItens(itens.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium tracking-wide text-ouro-300/80 uppercase">Resolução(ões)</span>
                  <AreaTexto rows={3} className="border-ouro-700/40 text-sm" placeholder="O que o Conselho decidiu. Uma resolução por linha: o Rol enumera a), b), c)…" value={it.resolucao ?? ''} onChange={(e) => setItens(itens.map((x, j) => (j === i ? { ...x, resolucao: e.target.value } : x)))} />
                </label>
                <Votacao valor={it.votacao} aoMudar={(votacao) => setItens(itens.map((x, j) => (j === i ? { ...x, votacao } : x)))} />
              </div>
              {!it.texto.trim() && !(it.resolucao ?? '').trim() && <p className="mt-1.5 text-[11px] text-amber-300">Preencha o assunto tratado, a resolução ou os dois.</p>}
            </div>
          ))}
          <Botao tamanho="sm" onClick={() => setItens([...itens, { secao: 'internos', titulo: '', texto: '', resolucao: '' }])}><Plus className="size-3.5" /> Assunto</Botao>
        </div>
        {comDocumentos && <DocumentosParaAta r={r} mudar={mudar} />}
        {ctx && <Sugestoes ctx={ctx} r={r} mudar={mudar} />}
      </Cartao>

      <Cartao titulo="Encerramento">
        <Campo rotulo="Oração final por"><Entrada list="nomes-conselho" value={d.oracao_final ?? ''} onChange={(e) => mudarDados({ oracao_final: e.target.value })} /></Campo>
      </Cartao>
    </>
  );
}

/** Como a resolução foi aprovada (opcional). */
function Votacao({ valor, aoMudar }: { valor: ItemAta['votacao']; aoMudar: (v: ItemAta['votacao']) => void }) {
  const campo = (k: 'favor' | 'contra' | 'abstencao', rotulo: string) => (
    <label className="flex items-center gap-1.5 text-xs text-chumbo-400">
      {rotulo}
      <Entrada type="number" min={0} className="h-8 w-16 text-xs" value={valor?.[k] ?? ''} onChange={(e) => aoMudar({ ...valor!, [k]: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })} />
    </label>
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Selecao className="h-8 w-52 text-xs" aria-label="Votação" value={valor?.modo ?? ''} onChange={(e) => aoMudar(e.target.value ? { ...valor, modo: e.target.value as 'unanime' } : undefined)}>
        <option value="">Votação: não registrar</option>
        <option value="unanime">Por unanimidade</option>
        <option value="maioria">Por maioria</option>
        <option value="votos">Com número de votos</option>
      </Selecao>
      {valor?.modo === 'votos' && <>{campo('favor', 'A favor')}{campo('contra', 'Contra')}{campo('abstencao', 'Abstenções')}</>}
    </div>
  );
}

/** Movimentações e atos pastorais do período, para entrar na ata com um clique. */
/** Documentos recebidos pendentes: entram no expediente e recebem baixa quando a ata é lavrada. */
function DocumentosParaAta({ r, mudar }: { r: Rascunho; mudar: (p: Partial<Rascunho>) => void }) {
  const [docs, setDocs] = useState<{ id: number; data: string; assunto: string; correspondente: string }[]>([]);
  useEffect(() => {
    api.get<typeof docs>('/correspondencias/para-ata').then(setDocs).catch(() => {});
  }, []);
  const itens = r.dados.itens ?? [];
  const faltam = docs.filter((d) => !itens.some((i) => i.documento_id === d.id));
  if (!faltam.length) return null;
  return (
    <div className="mt-5 rounded-lg border border-ouro-600/25 bg-ouro-900/15 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-medium text-ouro-200"><Inbox className="size-4" /> Documentos recebidos ainda não levados à ata</p>
      <ul className="space-y-2">
        {faltam.map((d) => (
          <li key={d.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 text-sm text-chumbo-200">{d.assunto}<span className="block text-xs text-chumbo-400">{d.correspondente} · {dataBR(d.data)}</span></span>
            <Botao tamanho="sm" onClick={() => mudar({ dados: { ...r.dados, itens: [...itens, { secao: 'expediente', titulo: d.assunto, origem: d.correspondente, texto: '', resolucao: '', documento_id: d.id }] } })}><Plus className="size-3.5" /> Incluir</Botao>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sugestoes({ ctx, r, mudar }: { ctx: ContextoAta; r: Rascunho; mudar: (p: Partial<Rascunho>) => void }) {
  const movs = ctx.sugestoes.movimentacoes;
  const [sel, setSel] = useState<number[]>(() => movs.filter((m) => !m.jaEmAta || r.movimentacoes.includes(m.id)).map((m) => m.id));
  const rel = ctx.sugestoes.relatorio;
  const jaTemRelatorio = (r.dados.itens ?? []).some((i) => i.titulo.toLowerCase().includes('atos pastorais'));
  if (!movs.length && !rel) return <p className="mt-4 text-xs text-chumbo-500">Sem movimentações nem atos pastorais registrados desde {ctx.desde ? dataBR(ctx.desde) : 'o início'}.</p>;
  const inserirMovs = () => {
    const escolhidas = movs.filter((m) => sel.includes(m.id));
    const texto = escolhidas.map((m) => m.frase).join('; ');
    const itens = [...(r.dados.itens ?? [])];
    const idx = itens.findIndex((i) => i.titulo.toLowerCase().startsWith('movimentação de membros'));
    const item: ItemAta = { secao: 'internos', titulo: 'Movimentação de membros', texto: 'Foram apresentadas as movimentações de membros do período', resolucao: texto };
    if (idx >= 0) itens[idx] = item;
    else itens.unshift(item);
    mudar({ dados: { ...r.dados, itens }, movimentacoes: [...new Set([...r.movimentacoes, ...escolhidas.map((m) => m.id)])] });
  };
  return (
    <div className="mt-5 rounded-lg border border-ouro-600/25 bg-ouro-900/15 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-medium text-ouro-200"><ListPlus className="size-4" /> Sugestões do período {ctx.desde ? `(desde ${dataBR(ctx.desde)})` : ''}</p>
      {!!movs.length && (
        <>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {movs.map((m) => (
              <Caixa key={m.id} rotulo={m.frase} dica={`${dataBR(m.data)}${m.jaEmAta ? ' · já citada em outra ata' : ''}`} checked={sel.includes(m.id)} onChange={(v) => setSel(v ? [...sel, m.id] : sel.filter((x) => x !== m.id))} />
            ))}
          </div>
          <Botao tamanho="sm" className="mt-3" disabled={!sel.length} onClick={inserirMovs}>Inserir {sel.length} movimentação(ões) como assunto</Botao>
        </>
      )}
      {rel && (
        <div className={cx(movs.length > 0 && 'mt-4 border-t border-ouro-600/20 pt-4')}>
          <p className="text-xs text-chumbo-300">{rel}</p>
          <Botao tamanho="sm" className="mt-2" disabled={jaTemRelatorio} onClick={() => mudar({ dados: { ...r.dados, itens: [...(r.dados.itens ?? []), { secao: 'internos', titulo: 'Relatório de atos pastorais', texto: rel, resolucao: 'O relatório foi recebido e registrado' }] } })}>
            {jaTemRelatorio ? 'Relatório já inserido' : 'Inserir relatório pastoral'}
          </Botao>
        </div>
      )}
    </div>
  );
}

function FormAuto({ r, mudarDados }: { r: Rascunho; mudarDados: (p: Partial<DadosAta>) => void }) {
  const d = r.dados;
  return (
    <Cartao titulo="Auto" subtitulo="Lavrado em seguida no livro, corrige a ata sem rasurá-la (Regulamento de Atas, art. 15).">
      <div className="space-y-4">
        <Campo rotulo="Tipo">
          <Selecao value={d.tipo_auto ?? 'CORREÇÃO'} onChange={(e) => mudarDados({ tipo_auto: e.target.value })}>
            <option value="CORREÇÃO">Correção</option>
            <option value="EMENDA">Emenda</option>
            <option value="ACRÉSCIMO">Acréscimo</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Texto da correção" dica="Ex.: onde se lê “…”, leia-se “…”.">
          <AreaTexto rows={5} value={d.correcao ?? ''} onChange={(e) => mudarDados({ correcao: e.target.value })} />
        </Campo>
        <Campo rotulo="Secretário"><Entrada value={d.secretario?.nome ?? ''} onChange={(e) => mudarDados({ secretario: { ...d.secretario, nome: e.target.value } })} /></Campo>
      </div>
    </Cartao>
  );
}

// ---------------------------------------------------------------- ata lavrada
function AtaLavrada({ ata }: { ata: Ata }) {
  const html = useMemo(() => textoComNotas(ata.texto ?? '', ata.formato.destaques), [ata]);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <Cartao titulo="Texto lavrado" subtitulo={`Lavrada em ${dataBR(ata.lavrada_em)}${ata.aprovada_em ? ` · aprovada na reunião de ${dataBR(ata.aprovada_em)}` : ''}`}>
        <p className="text-justify font-serif text-[15px] leading-relaxed text-chumbo-200" dangerouslySetInnerHTML={{ __html: html }} />
        <ol className="mt-5 space-y-1 border-t border-carvao-700 pt-3 text-xs text-chumbo-400">
          {ata.notas.map((n, i) => <li key={i}><sup className="text-ouro-400">{i + 1}</sup> {n}</li>)}
        </ol>
      </Cartao>
      <div className="space-y-4">
        {ata.referencia && (
          <Cartao titulo="Corrige">
            <Link to={`/atas/${ata.referencia.id}`} className="text-sm text-ouro-300 hover:text-ouro-200">Ata nº {ata.referencia.numero}, de {dataBR(ata.referencia.data)}</Link>
          </Cartao>
        )}
        {!!ata.autos.length && (
          <Cartao titulo="Autos desta ata">
            <ul className="space-y-1 text-sm">
              {ata.autos.map((a) => <li key={a.id}><Link to={`/atas/${a.id}`} className="text-ouro-300 hover:text-ouro-200">Auto de {dataBR(a.data)}</Link> <Selo className="ml-1">{a.status}</Selo></li>)}
            </ul>
          </Cartao>
        )}
        {!!ata.movimentacoes.length && (
          <Cartao titulo="Movimentações registradas nesta ata">
            <ul className="space-y-1 text-sm">
              {ata.movimentacoes.map((m) => <li key={m.id} className="text-chumbo-300">{m.rotulo}: {m.nome} <span className="text-xs text-chumbo-500">({dataBR(m.data)})</span></li>)}
            </ul>
          </Cartao>
        )}
        <Cartao>
          <p className="flex gap-2 text-xs text-chumbo-400"><ScrollText className="size-4 shrink-0 text-ouro-500" /> Ata lavrada não pode ser rasurada nem alterada (art. 13). Para corrigir, lavre um auto de correção, emenda ou acréscimo.</p>
        </Cartao>
      </div>
    </div>
  );
}

function Lavrar({ aberto, ata, r, aoFechar, antes, aoLavrar }: { aberto: boolean; ata: Ata; r: Rascunho; aoFechar: () => void; antes: () => Promise<boolean>; aoLavrar: () => void }) {
  const toast = useToast();
  const [lavrando, setLavrando] = useState(false);
  const folhas = useMemo(() => (aberto && r.texto ? contarFolhas(r.texto, r.notas, { assinaturas: assinaturasDe({ ...ata, dados: r.dados }), formato: ata.formato }) : 0), [aberto, r, ata]);
  const [avisos, setAvisos] = useState<{ mensagem: string; trecho: string | null }[] | null>(null);
  useEffect(() => {
    if (!aberto) return;
    setAvisos(null);
    api.post<{ avisos: { mensagem: string; trecho: string | null }[] }>(`/atas/${ata.id}/conferir`, { texto: r.texto, notas: r.notas, dados: r.dados, data: r.data, hora_inicio: r.hora_inicio, hora_fim: r.hora_fim }).then((x) => setAvisos(x.avisos)).catch(() => setAvisos([]));
  }, [aberto, ata.id, r]);
  const inicio = ata.livro.proximaFolha;
  const problemas = [
    !r.texto && 'Gere o texto da ata.',
    r.texto?.includes('____') && 'Há campos em branco (____) no texto.',
    ata.tipo !== 'auto' && !r.hora_fim && 'Informe a hora de término.',
    folhas > ata.livro.restantes && `O livro tem ${ata.livro.restantes} folha(s) livre(s): encerre-o e abra outro.`,
  ].filter(Boolean) as string[];
  const confirmar = async () => {
    setLavrando(true);
    try {
      if (!(await antes())) return;
      await api.post(`/atas/${ata.id}/lavrar`, { folhas });
      toast('ok', 'Ata lavrada. Imprima, assine e guarde a folha no livro.');
      aoLavrar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setLavrando(false);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Lavrar ata"
      subtitulo={ata.livro.rotulo}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={lavrando} disabled={!!problemas.length} onClick={confirmar}><Lock className="size-4" /> Lavrar</Botao></>}
    >
      {problemas.length ? (
        <ul className="space-y-1 text-sm text-amber-200">{problemas.map((p) => <li key={p} className="flex gap-2"><AlertTriangle className="size-4 shrink-0 text-amber-400" /> {p}</li>)}</ul>
      ) : (
        <div className="space-y-3 text-sm text-chumbo-300">
          <p>
            A ata ocupará <b className="text-white">{folhas} folha{folhas > 1 ? 's' : ''}</b> do livro ({folhas > 1 ? `folhas ${inicio} a ${inicio + folhas - 1}` : `folha ${inicio}`}), em A4, {ata.formato.fonte === 'arial' ? 'Arial' : 'Times'} 12, margens de 3 cm, com as linhas que sobrarem depois da assinatura preenchidas com hífens.
          </p>
          <div aria-live="polite">
            {!avisos && <p className="text-xs text-chumbo-400">Conferindo o texto…</p>}
            {avisos?.length === 0 && <p className="text-xs text-emerald-300">Conferência: horas, datas, números por extenso, notas, presenças e votos sem divergências.</p>}
            {!!avisos?.length && (
              <div className="rounded-md border border-ouro-600/40 bg-ouro-900/15 p-3">
                <p className="mb-2 text-xs font-medium text-ouro-200">Confira antes de lavrar ({avisos.length})</p>
                <ul className="max-h-52 space-y-2 overflow-y-auto text-xs text-chumbo-200">
                  {avisos.map((a, i) => <li key={i}>{a.mensagem}{a.trecho && <span className="mt-0.5 block text-chumbo-400">“…{a.trecho}…”</span>}</li>)}
                </ul>
              </div>
            )}
          </div>
          <p className="flex gap-2 rounded-md border border-amber-800/50 bg-amber-950/25 p-3 text-xs text-amber-100">
            <AlertTriangle className="size-4 shrink-0 text-amber-400" />
            Depois de lavrada, a ata não pode mais ser alterada nem excluída (art. 13). Correções, só por auto de correção, emenda ou acréscimo (art. 15).
          </p>
          {ata.tipo !== 'auto' && ['aprovada', 'aprovada_emendas'].includes(r.dados.ata_anterior?.situacao ?? '') && <p className="text-xs text-chumbo-400">A ata nº {r.dados.ata_anterior?.numero} ficará registrada como aprovada nesta reunião.</p>}
        </div>
      )}
    </Dialogo>
  );
}

function NovoAuto({ aberto, ata, aoFechar }: { aberto: boolean; ata: Ata; aoFechar: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ tipo_auto: 'CORREÇÃO', correcao: '', data: hoje() });
  const criar = async () => {
    try {
      const r = await api.post<{ id: number }>(`/atas/${ata.id}/auto`, f);
      aoFechar();
      setF({ tipo_auto: 'CORREÇÃO', correcao: '', data: hoje() });
      nav(`/atas/${r.id}`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Auto de correção, emenda ou acréscimo"
      subtitulo={`Ata nº ${ata.numero}, de ${dataBR(ata.data)} — art. 15 do Regulamento de Atas`}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={f.correcao.trim().length < 10} onClick={criar}>Criar rascunho do auto</Botao></>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Tipo">
            <Selecao value={f.tipo_auto} onChange={(e) => setF({ ...f, tipo_auto: e.target.value })}>
              <option value="CORREÇÃO">Correção</option>
              <option value="EMENDA">Emenda</option>
              <option value="ACRÉSCIMO">Acréscimo</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Data"><Entrada type="date" max={hoje()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Correção" dica="Ex.: onde se lê “sala do Conselho”, leia-se “templo”.">
          <AreaTexto rows={4} value={f.correcao} onChange={(e) => setF({ ...f, correcao: e.target.value })} />
        </Campo>
      </div>
    </Dialogo>
  );
}
