// Escola Dominical: chamada com o estudo do dia, aulas dadas, classes e alunos.

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, GraduationCap, Pencil, Plus, Search, Trash2, UserPlus, ArrowRightLeft, X } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, diaSemana, hoje } from '../lib/formato';
import { pct, qtd, type Falta } from '../lib/estatisticas';
import { useBuscaMembros } from '../components/Busca';
import { Confirmar } from '../components/Confirmar';
import { Abas, Botao, Cabecalho, Caixa, Campo, Carregando, Cartao, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

interface Classe {
  id: number;
  nome: string;
  idade_min: number | null;
  idade_max: number | null;
  local: string | null;
  ativa: boolean;
  alunos: number;
  professores: string[];
  aulas: number;
  frequencia: number | null;
}
interface Matricula {
  id: number;
  pessoa_id: number | null;
  nome: string;
  idade: number | null;
  papel: 'aluno' | 'professor';
  inicio: string;
  fim: string | null;
  ativa: boolean;
  chamadas: number;
  presencas: number;
}
interface Aula {
  id: number;
  classe_id: number;
  classe: string;
  data: string;
  tema: string;
  texto_biblico: string | null;
  professor: string | null;
  visitantes: number;
  observacao: string | null;
  chamados: number;
  presentes: number;
}
type Aba = 'aulas' | 'classes';

/** O domingo mais recente (hoje, se hoje for domingo). */
function ultimoDomingo() {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const faixaEtaria = (c: Pick<Classe, 'idade_min' | 'idade_max'>) =>
  c.idade_min != null && c.idade_max != null ? `${c.idade_min} a ${c.idade_max} anos` : c.idade_min != null ? `${c.idade_min} anos ou mais` : c.idade_max != null ? `até ${c.idade_max} anos` : '';

export function Ebd() {
  const { dados, erro, recarregar } = useDados<{ classes: Classe[]; faltando: Falta[] }>('/ebd');
  const [aba, setAba] = useState<Aba>('aulas');
  const [nova, setNova] = useState<Partial<Classe> | null>(null);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!dados) return <Carregando />;
  const ativas = dados.classes.filter((c) => c.ativa);
  return (
    <>
      <Cabecalho
        sobretitulo="Vida da igreja"
        titulo="Escola Dominical"
        subtitulo="Classes, alunos, chamada e o estudo de cada domingo."
        acoes={
          <>
            <Link to="/estatisticas?aba=ebd"><Botao><BarChart3 className="size-4" /> Estatísticas</Botao></Link>
            <Botao onClick={() => setNova({ ativa: true })}><Plus className="size-4" /> Nova classe</Botao>
          </>
        }
      />
      {!dados.classes.length ? (
        <Cartao>
          <Vazio
            icone={<GraduationCap className="size-8" />}
            titulo="Nenhuma classe ainda"
            texto="Crie a primeira classe (Infantil, Adolescentes, Adultos…), matricule os alunos e faça a chamada de domingo."
            acao={<Botao variante="primario" onClick={() => setNova({ ativa: true })}><Plus className="size-4" /> Criar classe</Botao>}
          />
        </Cartao>
      ) : (
        <>
          <Abas abas={[{ id: 'aulas', rotulo: 'Chamada e aulas' }, { id: 'classes', rotulo: 'Classes e alunos', n: ativas.length }]} ativa={aba} aoMudar={setAba} />
          <div className="mt-6">
            {aba === 'aulas' ? <Aulas classes={dados.classes} faltando={dados.faltando} aoMudar={recarregar} /> : <Classes classes={dados.classes} aoMudar={recarregar} aoEditar={setNova} />}
          </div>
        </>
      )}
      <EditarClasse c={nova} aoFechar={() => setNova(null)} aoSalvar={() => { setNova(null); recarregar(); }} />
    </>
  );
}

// ---------------------------------------------------------------- chamada e aulas
interface Chamada {
  aula: Aula | null;
  alunos: { id: number; nome: string; presente: boolean }[];
  professores: string[];
}
const VAZIA = { tema: '', texto_biblico: '', professor: '', visitantes: '', observacao: '' };

function Aulas({ classes, faltando, aoMudar }: { classes: Classe[]; faltando: Falta[]; aoMudar: () => void }) {
  const toast = useToast();
  const ativas = classes.filter((c) => c.ativa);
  const [classe, setClasse] = useState((ativas[0] ?? classes[0]).id);
  const [data, setData] = useState(ultimoDomingo);
  const [f, setF] = useState(VAZIA);
  const [sim, setSim] = useState<Set<number>>(new Set());
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState<Aula | null>(null);
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(data);
  const { dados: ch, recarregar } = useDados<Chamada>(dataOk ? `/ebd/chamada?classe=${classe}&data=${data}` : null);
  const ano = Number(hoje().slice(0, 4));
  const [anoLista, setAnoLista] = useState(ano);
  const [soClasse, setSoClasse] = useState(false);
  const { dados: aulas, recarregar: recarregarAulas } = useDados<Aula[]>(`/ebd/aulas?de=${anoLista}-01-01&ate=${anoLista}-12-31${soClasse ? `&classe=${classe}` : ''}`);
  const [verTodas, setVerTodas] = useState(false);

  useEffect(() => {
    if (!ch) return;
    const a = ch.aula;
    setF(a ? { tema: a.tema, texto_biblico: a.texto_biblico ?? '', professor: a.professor ?? '', visitantes: a.visitantes ? String(a.visitantes) : '', observacao: a.observacao ?? '' } : { ...VAZIA, professor: ch.professores[0] ?? '' });
    setSim(new Set(ch.alunos.filter((x) => x.presente).map((x) => x.id)));
  }, [ch]);

  const atualizar = () => {
    recarregar();
    recarregarAulas();
    aoMudar();
  };
  const salvar = async () => {
    setSalvando(true);
    try {
      const corpo = { ...f, classe_id: classe, data, visitantes: f.visitantes || 0, presentes: [...sim] };
      if (ch?.aula) await api.put(`/ebd/aulas/${ch.aula.id}`, corpo);
      else await api.post('/ebd/aulas', corpo);
      toast('ok', `Aula de ${dataBR(data)} salva: ${qtd(sim.size, 'presente')}.`);
      atualizar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const alternar = (id: number) => setSim((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const todos = !!ch?.alunos.length && ch.alunos.every((a) => sim.has(a.id));
  const visiveis = verTodas ? aulas : aulas?.slice(0, 12);

  return (
    <div className="space-y-6">
      <Cartao
        titulo={ch?.aula ? 'Aula já registrada: corrija e salve de novo' : 'Registrar aula'}
        acao={ch?.aula ? <Botao tamanho="sm" variante="fantasma" onClick={() => setExcluir(ch.aula)}><Trash2 className="size-3.5" /> Excluir aula</Botao> : undefined}
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Classe">
                <Selecao value={classe} onChange={(e) => setClasse(Number(e.target.value))}>
                  {(ativas.some((c) => c.id === classe) ? ativas : classes).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </Selecao>
              </Campo>
              <Campo rotulo="Data" dica={dataOk ? diaSemana(data) : undefined}><Entrada type="date" max={hoje()} value={data} onChange={(e) => setData(e.target.value)} /></Campo>
            </div>
            <Campo rotulo="Tema do estudo" obrigatorio><Entrada value={f.tema} maxLength={200} onChange={(e) => setF({ ...f, tema: e.target.value })} placeholder="A parábola do semeador" /></Campo>
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Texto bíblico"><Entrada value={f.texto_biblico} onChange={(e) => setF({ ...f, texto_biblico: e.target.value })} placeholder="Mt 13.1-23" /></Campo>
              <Campo rotulo="Visitantes"><Entrada type="number" min={0} value={f.visitantes} onChange={(e) => setF({ ...f, visitantes: e.target.value })} placeholder="0" /></Campo>
            </div>
            <Campo rotulo="Professor">
              <Entrada list="ebd-professores" value={f.professor} onChange={(e) => setF({ ...f, professor: e.target.value })} />
            </Campo>
            <datalist id="ebd-professores">{ch?.professores.map((p) => <option key={p} value={p} />)}</datalist>
            <Campo rotulo="Observação"><Entrada value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} /></Campo>
          </div>
          <div className="flex min-h-0 flex-col">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-chumbo-300">Chamada: {sim.size} de {ch?.alunos.length ?? 0} presentes</p>
              {!!ch?.alunos.length && <button type="button" className="text-xs text-ouro-400 hover:text-ouro-300" onClick={() => setSim(todos ? new Set() : new Set(ch.alunos.map((a) => a.id)))}>{todos ? 'Desmarcar todos' : 'Marcar todos'}</button>}
            </div>
            {ch && !ch.alunos.length ? (
              <p className="rounded-lg border border-carvao-700 px-4 py-6 text-center text-sm text-chumbo-400">Nenhum aluno matriculado nesta classe em {dataBR(data)}. Matricule em “Classes e alunos”.</p>
            ) : (
              <ul className="max-h-80 divide-y divide-carvao-700 overflow-y-auto rounded-lg border border-carvao-700">
                {ch?.alunos.map((a) => (
                  <li key={a.id}>
                    <label className={cx('flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-carvao-750', sim.has(a.id) ? 'text-white' : 'text-chumbo-300')}>
                      <input type="checkbox" className="size-4 accent-ouro-500" checked={sim.has(a.id)} onChange={() => alternar(a.id)} /> {a.nome}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex justify-end"><Botao variante="primario" carregando={salvando} disabled={!f.tema.trim() || !dataOk} onClick={salvar}>{ch?.aula ? 'Salvar alterações' : 'Salvar aula'}</Botao></div>
          </div>
        </div>
      </Cartao>

      {!!faltando.length && (
        <Cartao titulo="Faltaram às últimas aulas" subtitulo="Três ou mais ausências seguidas. Pode ser hora de uma visita ou de um telefonema.">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-chumbo-200">
            {faltando.map((x) => (
              <li key={x.id}>
                {x.pessoa_id ? <Link to={`/membros/${x.pessoa_id}`} className="hover:text-ouro-300">{x.nome}</Link> : x.nome}
                <span className="ml-1.5 text-xs text-chumbo-400">{x.classe}, {x.faltas} faltas</span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Cartao
        titulo="Aulas dadas"
        acao={
          <div className="flex items-center gap-4">
            <Caixa rotulo="Só esta classe" checked={soClasse} onChange={setSoClasse} />
            <Selecao aria-label="Ano" className="w-28" value={anoLista} onChange={(e) => { setAnoLista(Number(e.target.value)); setVerTodas(false); }}>
              {Array.from({ length: 10 }, (_, i) => ano - i).map((a) => <option key={a}>{a}</option>)}
            </Selecao>
          </div>
        }
      >
        {!aulas?.length ? <p className="text-sm text-chumbo-400">Nenhuma aula registrada em {anoLista}.</p> : (
          <>
            <ul className="-my-2 divide-y divide-carvao-700">
              {visiveis!.map((a) => (
                <li key={a.id} className="flex items-center gap-4 py-2.5 text-sm">
                  <span className="w-20 shrink-0 text-chumbo-400 tabular-nums">{dataBR(a.data)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-chumbo-200">{a.tema}{a.texto_biblico && <span className="ml-2 text-xs text-chumbo-400">{a.texto_biblico}</span>}</p>
                    <p className="truncate text-xs text-chumbo-400">{[a.classe, a.professor].filter(Boolean).join(', ')}</p>
                  </div>
                  <span className="shrink-0 text-xs text-chumbo-300 tabular-nums">{a.presentes} de {a.chamados}{a.visitantes ? ` + ${qtd(a.visitantes, 'visitante')}` : ''}</span>
                  <Botao tamanho="sm" variante="fantasma" aria-label={`Corrigir a aula de ${dataBR(a.data)}, ${a.classe}`} onClick={() => { setClasse(a.classe_id); setData(a.data); document.getElementById('conteudo')?.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil className="size-3.5" /></Botao>
                </li>
              ))}
            </ul>
            {aulas.length > 12 && <button type="button" className="mt-4 text-xs text-ouro-400 hover:text-ouro-300" onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Mostrar menos' : `Mostrar todas (${aulas.length})`}</button>}
          </>
        )}
      </Cartao>

      <Confirmar
        aberto={!!excluir}
        titulo="Excluir esta aula?"
        aoFechar={() => setExcluir(null)}
        aoConfirmar={async () => {
          await api.del(`/ebd/aulas/${excluir!.id}`);
          setExcluir(null);
          toast('ok', 'Aula excluída.');
          atualizar();
        }}
      >
        O estudo “{excluir?.tema}” e a chamada de {dataBR(excluir?.data)} saem das estatísticas.
      </Confirmar>
    </div>
  );
}

// ---------------------------------------------------------------- classes e alunos
function Classes({ classes, aoMudar, aoEditar }: { classes: Classe[]; aoMudar: () => void; aoEditar: (c: Partial<Classe>) => void }) {
  const [sel, setSel] = useState(classes[0].id);
  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-1.5">
        {classes.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={sel === c.id}
            onClick={() => setSel(c.id)}
            className={cx('w-full rounded-lg border px-3 py-2.5 text-left transition-colors', sel === c.id ? 'border-ouro-500/60 bg-carvao-750' : 'border-carvao-700 bg-carvao-800/60 hover:border-chumbo-600')}
          >
            <span className="flex items-center justify-between gap-2 text-sm text-chumbo-200">{c.nome}{!c.ativa && <Selo>inativa</Selo>}</span>
            <span className="mt-0.5 block text-xs text-chumbo-400">{qtd(c.alunos, 'aluno')}{c.frequencia != null && `, ${pct(c.frequencia)} de frequência no ano`}</span>
          </button>
        ))}
      </div>
      <DetalheClasse key={sel} id={classes.some((c) => c.id === sel) ? sel : classes[0].id} classes={classes} aoMudar={aoMudar} aoEditar={aoEditar} />
    </div>
  );
}

interface Detalhe extends Omit<Classe, 'alunos' | 'professores' | 'aulas' | 'frequencia'> {
  matriculas: Matricula[];
  sugestoes: { id: number; nome: string; idade: number | null; noRol: boolean }[];
}

function DetalheClasse({ id, classes, aoMudar, aoEditar }: { id: number; classes: Classe[]; aoMudar: () => void; aoEditar: (c: Partial<Classe>) => void }) {
  const toast = useToast();
  // A lista de classes muda quando a classe é editada: recarrega também o detalhe.
  const { dados: c, recarregar } = useDados<Detalhe>(`/ebd/classes/${id}`, [classes]);
  const [incluir, setIncluir] = useState<'aluno' | 'professor' | null>(null);
  const [mover, setMover] = useState(false);
  const [antigos, setAntigos] = useState(false);
  if (!c) return <Carregando />;
  const atualizar = () => {
    recarregar();
    aoMudar();
  };
  const agir = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast('ok', msg);
      atualizar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const encerrar = (m: Matricula) => agir(() => (m.chamadas ? api.put(`/ebd/matriculas/${m.id}`, { fim: hoje() }) : api.del(`/ebd/matriculas/${m.id}`)), `${m.nome} saiu da classe.`);
  const excluir = async () => {
    try {
      await api.del(`/ebd/classes/${c.id}`);
      toast('ok', 'Classe excluída.');
      aoMudar();
    } catch (e) {
      if ((e as ApiErro).codigo !== 'TEM_AULAS') return toast('erro', (e as ApiErro).message);
      await agir(() => api.put(`/ebd/classes/${c.id}`, { ativa: false }), 'A classe tem aulas registradas: foi desativada, e o histórico continua.');
    }
  };
  const ativos = c.matriculas.filter((m) => m.ativa || m.inicio > hoje());
  const alunos = ativos.filter((m) => m.papel === 'aluno');
  const passados = c.matriculas.filter((m) => !ativos.includes(m));
  const linha = (m: Matricula) => (
    <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <p className="truncate text-chumbo-200">
          {m.pessoa_id ? <Link to={`/membros/${m.pessoa_id}`} className="hover:text-ouro-300">{m.nome}</Link> : m.nome}
          {m.idade != null && <span className="ml-1.5 text-xs text-chumbo-400">{m.idade} anos</span>}
        </p>
        <p className="text-xs text-chumbo-400">desde {dataBR(m.inicio)}{m.fim && ` até ${dataBR(m.fim)}`}{!m.pessoa_id && ', sem cadastro'}</p>
      </div>
      {m.papel === 'aluno' && !!m.chamadas && <span className="text-xs text-chumbo-300 tabular-nums">{m.presencas} de {m.chamadas} aulas ({pct(m.presencas / m.chamadas)})</span>}
      {(m.ativa || m.inicio > hoje()) && <Botao tamanho="sm" variante="fantasma" onClick={() => encerrar(m)}>Retirar</Botao>}
    </li>
  );
  const profs = ativos.filter((m) => m.papel === 'professor');
  return (
    <div className="space-y-6">
      <Cartao
        titulo={c.nome}
        subtitulo={[faixaEtaria(c), c.local].filter(Boolean).join(', ') || undefined}
        acao={
          <div className="flex gap-1">
            <Botao tamanho="sm" variante="fantasma" onClick={() => aoEditar(c)}><Pencil className="size-3.5" /> Editar</Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={excluir} aria-label="Excluir classe"><Trash2 className="size-3.5" /></Botao>
          </div>
        }
      >
        <div className="flex flex-wrap gap-2">
          <Botao variante="primario" onClick={() => setIncluir('aluno')}><UserPlus className="size-4" /> Matricular alunos</Botao>
          <Botao onClick={() => setIncluir('professor')}><UserPlus className="size-4" /> Incluir professor</Botao>
          {!!alunos.length && classes.length > 1 && <Botao onClick={() => setMover(true)}><ArrowRightLeft className="size-4" /> Mudar de classe</Botao>}
        </div>
      </Cartao>
      <Cartao titulo="Professores">{profs.length ? <ul className="-my-2 divide-y divide-carvao-700">{profs.map(linha)}</ul> : <p className="text-sm text-chumbo-400">Nenhum professor nesta classe.</p>}</Cartao>
      <Cartao titulo="Alunos" subtitulo={alunos.length ? 'Frequência contada neste ano.' : undefined} acao={<Selo>{alunos.length}</Selo>}>
        {alunos.length ? <ul className="-my-2 divide-y divide-carvao-700">{alunos.map(linha)}</ul> : <p className="text-sm text-chumbo-400">Nenhum aluno matriculado.</p>}
        {!!passados.length && (
          <div className="mt-4">
            <button type="button" onClick={() => setAntigos(!antigos)} className="text-xs text-ouro-400 hover:text-ouro-300">{antigos ? 'Ocultar' : 'Mostrar'} quem já passou pela classe ({passados.length})</button>
            {antigos && <ul className="mt-2 divide-y divide-carvao-700">{passados.map(linha)}</ul>}
          </div>
        )}
      </Cartao>
      <Matricular papel={incluir} c={c} aoFechar={() => setIncluir(null)} aoSalvar={() => { setIncluir(null); atualizar(); }} />
      <MudarClasse aberto={mover} alunos={alunos} destinos={classes.filter((x) => x.id !== c.id && x.ativa)} aoFechar={() => setMover(false)} aoSalvar={() => { setMover(false); atualizar(); }} />
    </div>
  );
}

function Matricular({ papel, c, aoFechar, aoSalvar }: { papel: 'aluno' | 'professor' | null; c: Detalhe; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [escolhidos, setEscolhidos] = useState<{ id: number; nome: string }[]>([]);
  const [termo, setTermo] = useState('');
  const [livre, setLivre] = useState('');
  const [nasc, setNasc] = useState('');
  const [inicio, setInicio] = useState(hoje());
  const { achados } = useBuscaMembros(termo, 8);
  useEffect(() => {
    if (!papel) return;
    setEscolhidos([]);
    setTermo('');
    setLivre('');
    setNasc('');
    setInicio(hoje());
  }, [papel]);
  const alterna = (p: { id: number; nome: string }) => setEscolhidos((e) => (e.some((x) => x.id === p.id) ? e.filter((x) => x.id !== p.id) : [...e, p]));
  const sugestoes = papel === 'aluno' ? c.sugestoes : [];
  const opcoes = termo.trim().length >= 2 ? achados.map((m) => ({ id: m.id, nome: m.nome, idade: m.idade })) : sugestoes;
  const salvar = async () => {
    try {
      const r = await api.post<{ incluidos: number }>(`/ebd/classes/${c.id}/matriculas`, { papel, inicio, pessoas: escolhidos.map((e) => e.id), nome_livre: escolhidos.length ? undefined : livre, nascimento: nasc || null });
      toast('ok', r.incluidos ? papel === 'aluno' ? `${qtd(r.incluidos, 'aluno matriculado', 'alunos matriculados')}.` : `${qtd(r.incluidos, 'professor incluído', 'professores incluídos')}.` : 'Já estavam na classe.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={!!papel}
      aoFechar={aoFechar}
      titulo={papel === 'professor' ? `Professor da classe ${c.nome}` : `Matricular na classe ${c.nome}`}
      largura="max-w-2xl"
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={(!escolhidos.length && livre.trim().length < 3) || !inicio} onClick={salvar}>{papel === 'professor' ? 'Incluir' : 'Matricular'} {escolhidos.length || ''}</Botao></>}
    >
      <div className="space-y-4">
        <Campo rotulo="Na classe desde" className="w-44" dica="Para lançar chamadas antigas, use a data em que a pessoa entrou."><Entrada type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
        {!!escolhidos.length && (
          <div className="flex flex-wrap gap-1.5">
            {escolhidos.slice(0, 12).map((e) => (
              <span key={e.id} className="inline-flex items-center gap-1 rounded-full border border-ouro-600/40 bg-ouro-900/40 px-2 py-0.5 text-xs text-ouro-300">
                {e.nome}
                <button type="button" onClick={() => alterna(e)} aria-label={`Tirar ${e.nome}`}><X className="size-3" /></button>
              </span>
            ))}
            {escolhidos.length > 12 && <span className="px-1 py-0.5 text-xs text-chumbo-300">e mais {escolhidos.length - 12}</span>}
          </div>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-chumbo-500" />
          <Entrada className="pl-9" aria-label="Buscar pessoa cadastrada" placeholder="Buscar pessoa cadastrada…" value={termo} onChange={(e) => setTermo(e.target.value)} />
        </div>
        {!!opcoes.length && (
          <div>
            {termo.trim().length < 2 && (
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-chumbo-300">Sem classe e com o perfil desta ({sugestoes.length})</p>
                <button type="button" className="text-xs text-ouro-400 hover:text-ouro-300" onClick={() => setEscolhidos(sugestoes.map((s) => ({ id: s.id, nome: s.nome })))}>Marcar todos</button>
              </div>
            )}
            <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {opcoes.map((s) => <Caixa key={s.id} rotulo={s.nome} dica={s.idade != null ? `${s.idade} anos` : undefined} checked={escolhidos.some((x) => x.id === s.id)} onChange={() => alterna({ id: s.id, nome: s.nome })} />)}
            </div>
          </div>
        )}
        {termo.trim().length >= 2 && !achados.length && <p className="text-xs text-chumbo-400">Ninguém encontrado.</p>}
        {!escolhidos.length && (
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <Campo rotulo="Ou o nome de quem não tem cadastro"><Entrada value={livre} onChange={(e) => setLivre(e.target.value)} /></Campo>
            <Campo rotulo="Nascimento (opcional)"><Entrada type="date" value={nasc} onChange={(e) => setNasc(e.target.value)} /></Campo>
          </div>
        )}
      </div>
    </Dialogo>
  );
}

function MudarClasse({ aberto, alunos, destinos, aoFechar, aoSalvar }: { aberto: boolean; alunos: Matricula[]; destinos: Classe[]; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [ids, setIds] = useState<number[]>([]);
  const [destino, setDestino] = useState('');
  const [data, setData] = useState(hoje());
  useEffect(() => {
    if (aberto) {
      setIds([]);
      setDestino('');
      setData(hoje());
    }
  }, [aberto]);
  const alvo = useMemo(() => destinos.find((d) => String(d.id) === destino), [destinos, destino]);
  const salvar = async () => {
    try {
      const r = await api.post<{ movidos: number }>('/ebd/matriculas/mover', { matriculas: ids, classe_id: Number(destino), data });
      toast('ok', `${qtd(r.movidos, 'aluno')} agora em ${alvo?.nome}.`);
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Mudar alunos de classe"
      subtitulo="A frequência na classe atual continua guardada."
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={!ids.length || !destino} onClick={salvar}>Mudar {ids.length || ''}</Botao></>}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Nova classe">
            <Selecao value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="">Escolha…</option>
              {destinos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
            </Selecao>
          </Campo>
          <Campo rotulo="A partir de"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
        </div>
        <div className="grid max-h-64 gap-1.5 overflow-y-auto sm:grid-cols-2">
          {alunos.map((a) => <Caixa key={a.id} rotulo={a.nome} dica={a.idade != null ? `${a.idade} anos` : undefined} checked={ids.includes(a.id)} onChange={(v) => setIds(v ? [...ids, a.id] : ids.filter((x) => x !== a.id))} />)}
        </div>
      </div>
    </Dialogo>
  );
}

function EditarClasse({ c, aoFechar, aoSalvar }: { c: Partial<Classe> | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Partial<Classe>>({});
  useEffect(() => {
    if (c) setF({ id: c.id, nome: c.nome, idade_min: c.idade_min, idade_max: c.idade_max, local: c.local, ativa: c.ativa !== false });
  }, [c]);
  const num = (v: string) => (v === '' ? null : Number(v));
  const salvar = async () => {
    try {
      if (f.id) await api.put(`/ebd/classes/${f.id}`, f);
      else await api.post('/ebd/classes', f);
      toast('ok', 'Classe salva.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo aberto={!!c} aoFechar={aoFechar} titulo={c?.id ? 'Editar classe' : 'Nova classe'} rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={(f.nome ?? '').trim().length < 2} onClick={salvar}>Salvar</Botao></>}>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada value={f.nome ?? ''} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Adolescentes" /></Campo>
        <Campo rotulo="Idade mínima" dica="Serve só para sugerir alunos."><Entrada type="number" min={0} max={120} value={f.idade_min ?? ''} onChange={(e) => setF({ ...f, idade_min: num(e.target.value) })} /></Campo>
        <Campo rotulo="Idade máxima"><Entrada type="number" min={0} max={120} value={f.idade_max ?? ''} onChange={(e) => setF({ ...f, idade_max: num(e.target.value) })} /></Campo>
        <Campo rotulo="Sala ou local" className="col-span-2"><Entrada value={f.local ?? ''} onChange={(e) => setF({ ...f, local: e.target.value })} /></Campo>
        {!!f.id && <div className="col-span-2"><Caixa rotulo="Classe em atividade" checked={f.ativa !== false} onChange={(v) => setF({ ...f, ativa: v })} /></div>}
      </div>
    </Dialogo>
  );
}
