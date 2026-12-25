// Páginas de impressão / PDF: cartas e certidões, atas, termos e o livro de atas inteiro.
// Ficam fora do layout do aplicativo: só o papel, com uma barra de ações que não sai na impressão.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, FileDown, Loader2 } from 'lucide-react';
import { api, ApiErro, ponte } from '../lib/api';
import { useToast } from '../lib/contexto';
import { dataExtenso } from '../lib/formato';
import { classePapel, paginar } from '../lib/paginar';
import type { Ata, Documento, FormatoAta, Livro } from '../lib/tiposDocs';
import { Botao } from '../components/ui';

/** Margens próprias para o papel (o resto do aplicativo usa outras ao imprimir listas). */
function usePagina(margem: string, paisagem: boolean) {
  useEffect(() => {
    const st = document.createElement('style');
    st.textContent = `@page { size: A4 ${paisagem ? 'landscape' : 'portrait'}; margin: ${margem}; background: #fff } @media print { html, body, #root { height: auto !important; background: #fff !important } }`;
    document.head.appendChild(st);
    return () => st.remove();
  }, [margem, paisagem]);
}

/** Ajusta as linhas de hífens para um número inteiro de linhas (sem linha cortada ao meio). */
function inteirarHifens(raiz: HTMLElement) {
  // Se as assinaturas passaram para a linha seguinte, completa com hífens a linha em que o texto acabou.
  raiz.querySelectorAll<HTMLElement>('.ata-completa').forEach((el) => {
    const bloco = el.parentElement!;
    const assina = bloco.querySelector<HTMLElement>('.ata-assina');
    bloco.style.textAlign = 'left';
    el.textContent = '-'.repeat(10);
    const traco = el.getBoundingClientRect().width / 10;
    el.textContent = '';
    const fim = el.getBoundingClientRect();
    const livre = bloco.getBoundingClientRect().right - fim.right;
    if (assina && traco > 0 && assina.getBoundingClientRect().top > fim.top + 8) el.textContent = '-'.repeat(Math.max(0, Math.floor(livre / traco)));
    bloco.style.textAlign = '';
  });
  raiz.querySelectorAll<HTMLDivElement>('.ata-hifens, .ata-preenche').forEach((el) => {
    el.style.flex = '1 1 0';
    el.style.height = '';
    const lh = parseFloat(getComputedStyle(el).lineHeight) || 18;
    const h = el.clientHeight;
    el.style.flex = 'none';
    el.style.height = `${Math.max(0, Math.floor((h + 0.5) / lh) * lh)}px`;
  });
}

/** Numera as linhas de cada folha a partir de 1 (texto e hífens; as notas de rodapé não contam). */
function numerarLinhas(raiz: HTMLElement) {
  raiz.querySelectorAll('.ata-numero-linha').forEach((n) => n.remove());
  raiz.querySelectorAll<HTMLElement>('.folha-ata[data-linhas]').forEach((folha) => {
    const topo = folha.getBoundingClientRect().top;
    let n = 0;
    folha.querySelectorAll<HTMLElement>('.ata-texto, .ata-hifens').forEach((bloco) => {
      const lh = parseFloat(getComputedStyle(bloco).lineHeight);
      const inicio = bloco.getBoundingClientRect().top - topo;
      const linhas = Math.round(bloco.getBoundingClientRect().height / lh);
      for (let k = 0; k < linhas; k++) {
        const el = document.createElement('span');
        el.className = 'ata-numero-linha';
        el.setAttribute('aria-hidden', 'true');
        el.style.top = `${inicio + k * lh}px`;
        el.style.lineHeight = `${lh}px`;
        el.textContent = String(++n);
        folha.appendChild(el);
      }
    });
  });
}

export function Moldura({ titulo, nomeArquivo, children, pronto, aviso, margem = '0', paisagem = false }: { titulo: string; nomeArquivo: string; children: ReactNode; pronto: boolean; aviso?: string | null; margem?: string; paisagem?: boolean }) {
  const nav = useNavigate();
  const toast = useToast();
  usePagina(margem, paisagem);
  useEffect(() => {
    document.title = `${titulo} — Rol`;
    return () => {
      document.title = 'Rol';
    };
  }, [titulo]);
  const pdf = async () => {
    const r = await ponte().salvarPdf(nomeArquivo);
    if (r.caminho) {
      toast('ok', `PDF salvo em ${r.caminho}`);
      ponte().mostrarArquivo(r.caminho);
    }
  };
  return (
    <div className="min-h-full bg-[#3a3b3d] print:bg-white">
      <div className="nao-imprimir sticky top-0 z-10 flex items-center gap-3 border-b border-black/40 bg-carvao-850/95 px-5 py-3 backdrop-blur">
        <Botao variante="fantasma" tamanho="sm" onClick={() => nav(-1)}><ArrowLeft className="size-4" /> Voltar</Botao>
        <p className="truncate text-sm text-chumbo-300">{titulo}</p>
        <div className="ml-auto flex gap-2">
          <Botao tamanho="sm" disabled={!pronto} onClick={() => ponte().imprimir()}><Printer className="size-4" /> Imprimir</Botao>
          <Botao tamanho="sm" variante="primario" disabled={!pronto} onClick={pdf}><FileDown className="size-4" /> Salvar PDF</Botao>
        </div>
      </div>
      {aviso && <p className="nao-imprimir mx-auto mt-4 max-w-[210mm] rounded-md border border-amber-800/60 bg-amber-950/60 px-4 py-2.5 text-sm text-amber-100">{aviso}</p>}
      <div className="py-8 print:py-0">{pronto ? children : <div className="flex justify-center py-24 text-chumbo-400"><Loader2 className="size-6 animate-spin" /></div>}</div>
    </div>
  );
}

export function Erro({ texto }: { texto: string }) {
  const nav = useNavigate();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-chumbo-300">
      <p>{texto}</p>
      <Botao onClick={() => nav(-1)}><ArrowLeft className="size-4" /> Voltar</Botao>
    </div>
  );
}

// ---------------------------------------------------------------- documentos
export function ImprimirDocumento() {
  const { id } = useParams();
  const [d, setD] = useState<Documento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<Documento>(`/documentos/${id}`).then(setD).catch((e: ApiErro) => setErro(e.message));
  }, [id]);
  if (erro) return <Erro texto={erro} />;
  const numero = d ? `${d.sigla} nº ${String(d.numero).padStart(3, '0')}/${d.ano}` : '';
  return (
    <Moldura titulo={d ? `${d.rotulo} ${numero} — ${d.pessoa_nome}` : 'Documento'} nomeArquivo={d ? `${d.rotulo} ${d.sigla} ${String(d.numero).padStart(3, '0')}-${d.ano} - ${d.pessoa_nome}` : 'Documento'} pronto={!!d}>
      {d && <FolhaDocumento d={d} numero={numero} />}
    </Moldura>
  );
}

export function FolhaDocumento({ d, numero }: { d: Pick<Documento, 'titulo' | 'corpo' | 'dados' | 'igreja' | 'cancelado_em'>; numero: string }) {
  const ig = d.igreja;
  const sub = [ig.presbiterio && `Presbitério ${ig.presbiterio.replace(/^Presbitério\s+/i, '')}`, ig.sinodo && `Sínodo ${ig.sinodo.replace(/^Sínodo\s+/i, '')}`].filter(Boolean).join(' · ');
  const local = [ig.cidade, ig.uf].filter(Boolean).join(' – ');
  const pres = d.dados.assinantes?.presidente;
  const sec = d.dados.assinantes?.secretario;
  return (
    <div className="papel-doc">
      <div className="folha-doc">
        {d.cancelado_em && <div className="folha-marca">CANCELADO</div>}
        <header style={{ textAlign: 'center', borderBottom: '1px solid #000', paddingBottom: '4mm', marginBottom: '10mm' }}>
          <p style={{ fontSize: '15pt', fontWeight: 700, letterSpacing: '0.02em', margin: 0 }}>{ig.nome}</p>
          <p style={{ fontSize: '10.5pt', margin: '1mm 0 0' }}>Igreja Presbiteriana do Brasil{sub ? ` · ${sub}` : ''}</p>
          {(ig.endereco || local) && <p style={{ fontSize: '10pt', margin: '0.5mm 0 0' }}>{[ig.endereco, local].filter(Boolean).join(' · ')}</p>}
        </header>
        <p style={{ textAlign: 'center', fontWeight: 700, fontSize: '14pt', letterSpacing: '0.06em', margin: 0 }}>{d.titulo}</p>
        <p style={{ textAlign: 'right', fontSize: '11pt', margin: '2mm 0 9mm' }}>{numero}</p>
        <div className="doc-corpo">
          {d.corpo.split(/\n\s*\n/).map((p, i) => (
            <p key={i}>{p.trim()}</p>
          ))}
        </div>
        <p style={{ textAlign: 'right', margin: '8mm 0 0' }}>
          {ig.cidade ? `${ig.cidade}, ` : ''}
          {dataExtenso(d.dados.data)}.
        </p>
        <div className="ata-assinaturas" style={{ marginTop: '24mm' }}>
          <div className="ata-assinatura"><span className="ata-linha" /><span>{pres || ' '}</span><span className="ata-cargo">Presidente do Conselho</span></div>
          <div className="ata-assinatura"><span className="ata-linha" /><span>{sec || ' '}</span><span className="ata-cargo">Secretário do Conselho</span></div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- atas
export function assinaturasDe(a: Pick<Ata, "tipo" | "dados">) {
  const sec = a.dados.secretario;
  const funcao = sec?.modo === 'presidente_secretario' ? 'Presidente-Secretário' : sec?.modo === 'ad_hoc' ? 'Secretário ad hoc' : 'Secretário';
  if (a.tipo === 'auto' || sec?.modo === 'presidente_secretario') return [{ rotulo: funcao, nome: sec?.nome }];
  return [
    { rotulo: 'Presidente', nome: a.dados.presidente?.nome },
    { rotulo: funcao, nome: sec?.nome },
  ];
}

interface Folha {
  html: string;
  formato?: FormatoAta;
  numero: number | null;
  marca?: string;
  /** Ata lavrada que hoje ocupa número de folhas diferente do registrado. */
  diverge?: string;
}

function folhasDaAta(a: Ata, inicioRascunho: number): Folha[] {
  const paginas = paginar(a.texto || '', a.notas || [], { assinaturas: assinaturasDe(a), formato: a.formato });
  const inicio = a.status === 'lavrada' && a.folha_inicial ? a.folha_inicial : inicioRascunho;
  const diverge =
    a.status === 'lavrada' && a.folhas && a.folhas !== paginas.length
      ? `${a.tipo === 'auto' ? 'O auto' : `A ata nº ${a.numero}`} foi lavrada ocupando ${a.folhas} folha(s), mas neste computador o texto ocupa ${paginas.length}. Isso acontece quando a fonte ${a.formato.fonte === 'arial' ? 'Arial' : 'Times New Roman'} não está instalada; a numeração das folhas pode não coincidir com o livro.`
      : undefined;
  return paginas.map((html, i) => ({ html, formato: a.formato, numero: inicio + i, marca: a.status === 'rascunho' ? 'RASCUNHO' : undefined, diverge }));
}

function folhaTermo(texto: string, livro: Livro): Folha {
  const presidente = livro.presidente;
  // Os termos não levam número de folha nem de linha (art. 20, parágrafo único); só a fonte acompanha o livro.
  const formato = { ...livro.formato, assinatura: 'bloco' as const, linhas: false };
  return { formato, html: paginar(texto, [], { formato, assinaturas: [{ rotulo: 'Presidente do Conselho', nome: presidente ?? '' }], hifens: false })[0], numero: null };
}

function Folhas({ folhas }: { folhas: Folha[] }) {
  const raiz = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!raiz.current) return;
    inteirarHifens(raiz.current);
    numerarLinhas(raiz.current);
  }, [folhas]);
  return (
    <div ref={raiz}>
      {folhas.map((f, i) => (
        <div key={i} className={`folha-ata ${classePapel(f.formato)}`} data-linhas={f.formato?.linhas ? '' : undefined}>
          {f.marca && <div className="folha-marca">{f.marca}</div>}
          {f.numero != null && <span className="folha-numero">{f.numero}</span>}
          <div className="folha-ata-conteudo" dangerouslySetInnerHTML={{ __html: f.html }} />
        </div>
      ))}
    </div>
  );
}

export function ImprimirAta() {
  const { id } = useParams();
  const [a, setA] = useState<Ata | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<Ata>(`/atas/${id}`).then(setA).catch((e: ApiErro) => setErro(e.message));
  }, [id]);
  const folhas = useMemo(() => (a ? folhasDaAta(a, a.livro.proximaFolha) : []), [a]);
  if (erro) return <Erro texto={erro} />;
  const nome = a ? (a.tipo === 'auto' ? `Auto - ata ${a.referencia?.numero ?? ''}` : `Ata ${a.numero}`) : 'Ata';
  return (
    <Moldura titulo={a ? `${nome} — ${dataExtenso(a.data)}${a.status === 'rascunho' ? ' (rascunho)' : ''}` : 'Ata'} nomeArquivo={a ? `${nome} - ${a.data}` : 'Ata'} pronto={!!a} aviso={folhas.find((f) => f.diverge)?.diverge}>
      <Folhas folhas={folhas} />
    </Moldura>
  );
}

export function ImprimirTermo() {
  const { id, qual } = useParams();
  const [t, setT] = useState<{ texto: string; livro: Livro } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<{ texto: string; livro: Livro }>(`/atas/livros/${id}/termo/${qual}`).then(setT).catch((e: ApiErro) => setErro(e.message));
  }, [id, qual]);
  const folhas = useMemo(() => (t ? [folhaTermo(t.texto, t.livro)] : []), [t]);
  if (erro) return <Erro texto={erro} />;
  const nome = qual === 'encerramento' ? 'Termo de encerramento' : 'Termo de abertura';
  return (
    <Moldura titulo={t ? `${nome} — ${t.livro.rotulo}` : nome} nomeArquivo={t ? `${nome} - ${t.livro.rotulo}` : nome} pronto={!!t}>
      <Folhas folhas={folhas} />
    </Moldura>
  );
}

export function ImprimirLivro() {
  const { id } = useParams();
  const [dados, setDados] = useState<{ livro: Livro; atas: Ata[]; abertura: string; encerramento: string | null } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const r = await api.get<{ livro: Livro; atas: Ata[] }>(`/atas/livros/${id}/impressao`);
      const ab = await api.get<{ texto: string }>(`/atas/livros/${id}/termo/abertura`);
      const en = r.livro.encerramento ? await api.get<{ texto: string }>(`/atas/livros/${id}/termo/encerramento`) : null;
      setDados({ ...r, abertura: ab.texto, encerramento: en?.texto ?? null });
    })().catch((e: ApiErro) => setErro(e.message));
  }, [id]);
  const folhas = useMemo(() => {
    if (!dados) return [];
    const f: Folha[] = [folhaTermo(dados.abertura, dados.livro)];
    for (const a of dados.atas) f.push(...folhasDaAta(a, a.folha_inicial ?? dados.livro.proximaFolha));
    if (dados.encerramento) f.push(folhaTermo(dados.encerramento, dados.livro));
    return f;
  }, [dados]);
  if (erro) return <Erro texto={erro} />;
  return (
    <Moldura titulo={dados ? `${dados.livro.rotulo} — ${dados.atas.length} ata(s) lavrada(s)` : 'Livro de atas'} nomeArquivo={dados ? dados.livro.rotulo : 'Livro de atas'} pronto={!!dados} aviso={folhas.find((f) => f.diverge)?.diverge}>
      <Folhas folhas={folhas} />
    </Moldura>
  );
}
