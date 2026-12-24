// Livro de atas do Conselho: livros (termos de abertura e encerramento), atas e modelos.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, BookPlus, FilePlus2, Lock, Printer, ScrollText, BookX, Type } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import { FORMATO_CONCILIO, type AtaResumo, type ContextoAta, type DadosAta, type FormatoAta, type Livro } from '../lib/tiposDocs';
import { FormatoLivro } from '../components/FormatoLivro';
import { EditorModelos } from '../components/EditorModelos';
import { Abas, Barra, Botao, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio } from '../components/ui';

interface Livros {
  livros: Livro[];
  proximoNumero: { conselho: number; disciplinar: number };
}

const ROT_TIPO: Record<string, string> = { ordinaria: 'Ordinária', extraordinaria: 'Extraordinária', auto: 'Auto' };

export function Atas() {
  const [aba, setAba] = useState<'atas' | 'livros' | 'modelos'>('atas');
  const { dados: l, recarregar } = useDados<Livros>('/atas/livros');
  const [abrirLivro, setAbrirLivro] = useState<'conselho' | 'disciplinar' | null>(null);
  const [novaAta, setNovaAta] = useState<'conselho' | 'disciplinar' | null>(null);
  const aberto = (t: string) => l?.livros.find((x) => x.tipo === t && x.aberto);
  return (
    <>
      <Cabecalho
        sobretitulo="Conselho"
        titulo="Livro de atas"
        subtitulo="Conforme o Regulamento para Confecção de Atas dos Concílios da IPB: atas numeradas, em parágrafo único, com notas de rodapé; ata lavrada não se altera."
        acoes={
          l && (
            <>
              {aberto('disciplinar') && <Botao onClick={() => setNovaAta('disciplinar')}><FilePlus2 className="size-4" /> Ata disciplinar</Botao>}
              {aberto('conselho') ? (
                <Botao variante="primario" onClick={() => setNovaAta('conselho')}><FilePlus2 className="size-4" /> Nova ata</Botao>
              ) : (
                <Botao variante="primario" onClick={() => setAbrirLivro('conselho')}><BookPlus className="size-4" /> Abrir livro de atas</Botao>
              )}
            </>
          )
        }
      />
      <Abas abas={[{ id: 'atas', rotulo: 'Atas' }, { id: 'livros', rotulo: 'Livros', n: l?.livros.length }, { id: 'modelos', rotulo: 'Modelos de texto' }]} ativa={aba} aoMudar={setAba} />
      <div className="mt-6">
        {aba === 'atas' && <ListaAtas livros={l} aoAbrirLivro={() => setAbrirLivro('conselho')} aoNovaAta={() => setNovaAta('conselho')} />}
        {aba === 'livros' && <ListaLivros livros={l} aoAbrir={setAbrirLivro} aoMudar={recarregar} />}
        {aba === 'modelos' && <EditorModelos categoria="ata" />}
      </div>
      <AbrirLivro tipo={abrirLivro} livros={l} aoFechar={() => setAbrirLivro(null)} aoAbrir={() => { setAbrirLivro(null); recarregar(); }} />
      <NovaAta tipo={novaAta} aoFechar={() => setNovaAta(null)} />
    </>
  );
}

function ListaAtas({ livros, aoAbrirLivro, aoNovaAta }: { livros: Livros | null; aoAbrirLivro: () => void; aoNovaAta: () => void }) {
  const nav = useNavigate();
  const { dados, erro, carregando } = useDados<AtaResumo[]>('/atas');
  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !dados) return <Carregando />;
  if (!livros?.livros.length)
    return (
      <Cartao>
        <Vazio
          icone={<BookOpen className="size-8" />}
          titulo="Nenhum livro de atas"
          texto="Abra o livro digital do Conselho (50 a 100 folhas). Se a igreja já tem livros em papel, informe o número do livro e da próxima ata para continuar a numeração."
          acao={<Botao variante="primario" onClick={aoAbrirLivro}>Abrir livro de atas</Botao>}
        />
      </Cartao>
    );
  if (!dados?.length)
    return (
      <Cartao>
        <Vazio icone={<ScrollText className="size-8" />} titulo="Nenhuma ata ainda" texto="Registre a próxima reunião do Conselho. O Rol sugere as presenças, a ata anterior e as movimentações e atos pastorais do período." acao={<Botao variante="primario" onClick={aoNovaAta}>Nova ata</Botao>} />
      </Cartao>
    );
  return (
    <Cartao>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
            <th className="py-2 pr-3 font-medium">Ata</th>
            <th className="py-2 pr-3 font-medium">Reunião</th>
            <th className="py-2 pr-3 font-medium">Data</th>
            <th className="py-2 pr-3 font-medium">Folhas</th>
            <th className="py-2 font-medium">Situação</th>
          </tr>
        </thead>
        <tbody>
          {dados.map((a) => (
            <tr key={a.id} onClick={() => nav(`/atas/${a.id}`)} className="cursor-pointer border-b border-carvao-700/50 hover:bg-carvao-750/60">
              <td className="py-2.5 pr-3 font-medium text-white">
                {a.tipo === 'auto' ? <span className="text-chumbo-300">Auto (ata {a.ref_numero})</span> : <>Nº {a.numero}</>}
                {a.livro_tipo === 'disciplinar' && <Selo className="ml-2">disciplinar</Selo>}
              </td>
              <td className="py-2.5 pr-3 text-chumbo-300">{ROT_TIPO[a.tipo]}</td>
              <td className="py-2.5 pr-3 text-chumbo-300">{dataBR(a.data)}{a.hora_inicio ? ` · ${a.hora_inicio}` : ''}</td>
              <td className="py-2.5 pr-3 text-xs text-chumbo-400 tabular-nums">{a.folha_inicial ? (a.folhas && a.folhas > 1 ? `${a.folha_inicial}–${a.folha_inicial + a.folhas - 1}` : a.folha_inicial) : '—'}</td>
              <td className="py-2.5">
                {a.status === 'lavrada' ? <Selo tom="ok"><Lock className="size-3" /> lavrada</Selo> : <Selo tom="alerta">rascunho</Selo>}
                {a.aprovada_em && <Selo className="ml-1.5" tom="ouro">aprovada em {dataBR(a.aprovada_em)}</Selo>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cartao>
  );
}

function ListaLivros({ livros, aoAbrir, aoMudar }: { livros: Livros | null; aoAbrir: (t: 'conselho' | 'disciplinar') => void; aoMudar: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const [encerrar, setEncerrar] = useState<Livro | null>(null);
  const [data, setData] = useState(hoje());
  const [formatar, setFormatar] = useState<Livro | null>(null);
  if (!livros) return <Carregando />;
  const confirmar = async () => {
    try {
      await api.post(`/atas/livros/${encerrar!.id}/encerrar`, { data });
      toast('ok', 'Livro encerrado. Imprima o termo de encerramento.');
      setEncerrar(null);
      aoMudar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {!livros.livros.some((l) => l.tipo === 'conselho' && l.aberto) && <Botao onClick={() => aoAbrir('conselho')}><BookPlus className="size-4" /> Abrir livro do Conselho</Botao>}
        {!livros.livros.some((l) => l.tipo === 'disciplinar' && l.aberto) && <Botao onClick={() => aoAbrir('disciplinar')}><BookPlus className="size-4" /> Abrir livro de assuntos disciplinares</Botao>}
      </div>
      <p className="text-xs text-chumbo-500">Assuntos disciplinares são registrados em livro próprio (Regulamento de Atas, art. 12 §4º).</p>
      <div className="grid gap-4 md:grid-cols-2">
        {livros.livros.map((l) => (
          <Cartao key={l.id} titulo={l.rotulo} subtitulo={`Aberto em ${dataBR(l.abertura)}${l.encerramento ? ` · encerrado em ${dataBR(l.encerramento)}` : ''}`} acao={l.aberto ? <Selo tom="ok">em uso</Selo> : <Selo>encerrado</Selo>}>
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-xs text-chumbo-400"><span>{l.folhasUsadas} de {l.folhas} folhas usadas</span><span>{l.atas} registro(s){l.rascunhos ? ` · ${l.rascunhos} rascunho(s)` : ''}</span></div>
                <Barra valor={l.folhasUsadas / l.folhas} tom={l.restantes < 5 ? 'alerta' : 'ouro'} />
                {l.aberto && l.restantes < 5 && <p className="mt-1 text-xs text-amber-300">Restam {l.restantes} folha(s): a última ata deve caber inteira no livro (art. 8º §2º).</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Botao tamanho="sm" onClick={() => nav(`/imprimir/termo/${l.id}/abertura`)}><Printer className="size-3.5" /> Termo de abertura</Botao>
                {l.encerramento && <Botao tamanho="sm" onClick={() => nav(`/imprimir/termo/${l.id}/encerramento`)}><Printer className="size-3.5" /> Termo de encerramento</Botao>}
                <Botao tamanho="sm" onClick={() => nav(`/imprimir/livro/${l.id}`)}><BookOpen className="size-3.5" /> Livro completo</Botao>
                {l.aberto && <Botao tamanho="sm" onClick={() => setFormatar(l)}><Type className="size-3.5" /> Formato das atas</Botao>}
                {l.aberto && <Botao tamanho="sm" variante="fantasma" onClick={() => { setData(hoje()); setEncerrar(l); }}><BookX className="size-3.5" /> Encerrar…</Botao>}
              </div>
            </div>
          </Cartao>
        ))}
      </div>
      <Dialogo
        aberto={!!encerrar}
        aoFechar={() => setEncerrar(null)}
        titulo="Encerrar livro"
        subtitulo={encerrar?.rotulo}
        rodape={<><Botao variante="fantasma" onClick={() => setEncerrar(null)}>Cancelar</Botao><Botao variante="primario" onClick={confirmar}>Encerrar livro</Botao></>}
      >
        <p className="mb-4 text-sm text-chumbo-300">Depois de encerrado, nenhuma ata entra neste livro; a próxima vai para um livro novo, que continua a numeração das atas. Imprima e assine o termo de encerramento (art. 3º §2º).</p>
        <Campo rotulo="Data do encerramento"><Entrada type="date" max={hoje()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
      </Dialogo>
      {formatar && <DialogoFormato livro={formatar} aoFechar={() => setFormatar(null)} aoSalvar={() => { setFormatar(null); aoMudar(); }} />}
    </div>
  );
}

function DialogoFormato({ livro, aoFechar, aoSalvar }: { livro: Livro; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<FormatoAta>(livro.formato);
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    setSalvando(true);
    try {
      await api.put(`/atas/livros/${livro.id}/formato`, f);
      toast('ok', 'Formato salvo. Nos rascunhos, gere o texto de novo para aplicar a redação.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Dialogo
      aberto
      aoFechar={aoFechar}
      titulo="Formato das atas"
      subtitulo={livro.rotulo}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} onClick={salvar}>Salvar formato</Botao></>}
    >
      {livro.lavradas > 0 && (
        <p className="mb-4 rounded-md border border-amber-800/50 bg-amber-950/25 p-2.5 text-xs text-amber-100">
          Este livro já tem {livro.lavradas} registro(s) lavrado(s), que não mudam. O Regulamento pede formatação uniforme em todo o livro (art. 6º §7º, II): o melhor momento para trocar o formato é ao abrir o próximo livro.
        </p>
      )}
      <FormatoLivro valor={f} aoMudar={setF} />
    </Dialogo>
  );
}

function AbrirLivro({ tipo, livros, aoFechar, aoAbrir }: { tipo: 'conselho' | 'disciplinar' | null; livros: Livros | null; aoFechar: () => void; aoAbrir: () => void }) {
  const toast = useToast();
  const anteriores = livros?.livros.filter((l) => l.tipo === tipo) ?? [];
  const [f, setF] = useState({ numero: '', abertura: hoje(), folhas: '100', primeira_ata: '', local: '' });
  const [salvando, setSalvando] = useState(false);
  const [formato, setFormato] = useState<FormatoAta>(FORMATO_CONCILIO);
  const abrir = async () => {
    setSalvando(true);
    try {
      await api.post('/atas/livros', { tipo, ...f, formato, numero: f.numero || undefined, primeira_ata: f.primeira_ata || undefined });
      toast('ok', 'Livro aberto. Imprima e assine o termo de abertura.');
      setF({ numero: '', abertura: hoje(), folhas: '100', primeira_ata: '', local: '' });
      aoAbrir();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const proximo = (anteriores.reduce((m, l) => Math.max(m, l.numero), 0) || 0) + 1;
  return (
    <Dialogo
      aberto={!!tipo}
      aoFechar={aoFechar}
      titulo={tipo === 'disciplinar' ? 'Abrir livro de assuntos disciplinares' : 'Abrir livro de atas do Conselho'}
      subtitulo="Termo de abertura conforme o art. 3º §1º do Regulamento de Atas"
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} onClick={abrir}>Abrir livro</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Número do livro" dica={anteriores.length ? undefined : 'Se a igreja já tem livros em papel, continue a numeração deles.'}>
          <Entrada type="number" min={proximo} placeholder={String(proximo)} value={f.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} />
        </Campo>
        <Campo rotulo="Folhas" dica="De 50 a 100 (art. 8º §1º).">
          <Selecao value={f.folhas} onChange={(e) => setF({ ...f, folhas: e.target.value })}>
            {[50, 60, 70, 80, 90, 100].map((n) => <option key={n}>{n}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Data de abertura"><Entrada type="date" max={hoje()} value={f.abertura} onChange={(e) => setF({ ...f, abertura: e.target.value })} /></Campo>
        {!anteriores.length && (
          <Campo rotulo="Número da próxima ata" dica="Só para continuar a numeração de livros em papel.">
            <Entrada type="number" min={1} placeholder={String(livros?.proximoNumero[tipo ?? 'conselho'] ?? 1)} value={f.primeira_ata} onChange={(e) => setF({ ...f, primeira_ata: e.target.value })} />
          </Campo>
        )}
        <Campo rotulo="Local habitual das reuniões" className="col-span-2"><Entrada value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} placeholder="na sala do Conselho, no templo da igreja…" /></Campo>
      </div>
      <p className="mt-6 mb-3 text-sm font-medium text-chumbo-200">Formato das atas</p>
      <FormatoLivro valor={formato} aoMudar={setFormato} />
    </Dialogo>
  );
}

function NovaAta({ tipo, aoFechar }: { tipo: 'conselho' | 'disciplinar' | null; aoFechar: () => void }) {
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ tipo: 'ordinaria', data: hoje(), hora_inicio: '19:30', local: '' });
  const [criando, setCriando] = useState(false);
  const criar = async () => {
    setCriando(true);
    try {
      const ctx = await api.get<ContextoAta>(`/atas/contexto?livro=${tipo}&data=${f.data}`);
      const c = ctx.conselho;
      const presentes = [...c.pastores, ...c.presbiteros].map((m) => ({ pessoa_id: m.pessoa_id, nome: m.nome, funcao: m.funcao, presente: true }));
      const dados: DadosAta = {
        presidente: c.presidente ? { nome: c.presidente.nome } : undefined,
        secretario: c.secretario ? { nome: c.secretario.nome, modo: 'efetivo' } : undefined,
        presentes,
        ausentes: [],
        ata_anterior: ctx.ataAnterior ? { situacao: 'aprovada', numero: ctx.ataAnterior.numero } : { situacao: 'primeira' },
        itens: [],
      };
      const livro = (await api.get<Livros>('/atas/livros')).livros.find((l) => l.tipo === tipo && l.aberto);
      const r = await api.post<{ id: number }>('/atas', { livro: tipo, tipo: f.tipo, data: f.data, hora_inicio: f.hora_inicio, local: f.local || livro?.local || undefined, dados });
      aoFechar();
      nav(`/atas/${r.id}`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setCriando(false);
    }
  };
  return (
    <Dialogo
      aberto={!!tipo}
      aoFechar={aoFechar}
      titulo={tipo === 'disciplinar' ? 'Nova ata (assuntos disciplinares)' : 'Nova ata do Conselho'}
      subtitulo="O número é atribuído em sequência no livro aberto."
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={criando} onClick={criar}>Criar rascunho</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Reunião">
          <Selecao value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            <option value="ordinaria">Ordinária</option>
            <option value="extraordinaria">Extraordinária</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Data"><Entrada type="date" max={hoje()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        <Campo rotulo="Hora de início"><Entrada type="time" value={f.hora_inicio} onChange={(e) => setF({ ...f, hora_inicio: e.target.value })} /></Campo>
        <Campo rotulo="Local"><Entrada value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} placeholder="na sala do Conselho" /></Campo>
      </div>
    </Dialogo>
  );
}
