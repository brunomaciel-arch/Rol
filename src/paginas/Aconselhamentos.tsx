import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HeartHandshake, Plus, Lock, ShieldCheck, Trash2, X, KeyRound } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import { AreaTexto, Abas, Botao, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';
import { PortaoArea, SegurancaArea, useArea } from '../components/PortaoArea';

export interface Aconselhamento {
  id: number;
  status: 'esboco' | 'efetuado';
  data: string | null;
  tema: string | null;
  vinculo: 'membros' | 'visitante' | 'solto';
  visitante_nome: string | null;
  visitante_contato: string | null;
  conselheiro_oficio_id: number | null;
  conselheiro_nome: string | null;
  conselheiro: string | null;
  anotacoes: string | null;
  encaminhamentos: string | null;
  proximo_encontro: string | null;
  ato_id: number | null;
  pessoas: { id: number; nome: string }[];
  criado_em: string;
  atualizado_em: string | null;
}
interface Conselheiro { id: number; oficio: 'ministro' | 'presbitero'; nome: string }

/** Aba "Aconselhamentos" da área pastoral (protegida pela senha do gabinete pastoral). */
export function Aconselhamentos() {
  return (
    <PortaoArea area="gabinete">
      <Lista />
    </PortaoArea>
  );
}

function Lista() {
  const [params, setParams] = useSearchParams();
  const { fechar } = useArea();
  const [filtro, setFiltro] = useState<'todos' | 'esboco' | 'efetuado'>('todos');
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState<Partial<Aconselhamento> | null>(null);
  const [senha, setSenha] = useState(false);
  const q = new URLSearchParams();
  if (filtro !== 'todos') q.set('status', filtro);
  if (busca.trim()) q.set('busca', busca.trim());
  const { dados, erro, recarregar } = useDados<{ aconselhamentos: Aconselhamento[]; contagem: { esboco: number; efetuado: number } }>(`/gabinete/aconselhamentos?${q}`);

  // Links vindos da ficha do membro: ?id= abre a anotação; ?pessoa= começa uma nova ligada a ele.
  useEffect(() => {
    const id = Number(params.get('id'));
    const pessoa = Number(params.get('pessoa'));
    if (id) api.get<Aconselhamento>(`/gabinete/aconselhamentos/${id}`).then(setEditar).catch(() => {});
    else if (pessoa) api.get<{ id: number; nome: string }>(`/membros/${pessoa}`).then((p) => setEditar({ status: 'esboco', vinculo: 'membros', pessoas: [{ id: p.id, nome: p.nome }] })).catch(() => {});
    if (id || pessoa) {
      const n = new URLSearchParams(params);
      n.delete('id');
      n.delete('pessoa');
      setParams(n, { replace: true });
    }
  }, [params, setParams]);

  if (senha) {
    return (
      <div className="space-y-4">
        <Botao variante="fantasma" onClick={() => setSenha(false)}>← Voltar aos aconselhamentos</Botao>
        <SegurancaArea area="gabinete" />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div className="flex gap-3 rounded-lg border border-sky-900/50 bg-sky-950/20 p-3.5 text-xs text-sky-100">
        <ShieldCheck className="size-4 shrink-0 text-sky-300" aria-hidden />
        <p>Sigilo pastoral: estas anotações ficam cifradas com a senha do gabinete. Não aparecem para quem só tem a senha da igreja, nem em exportações, listas ou relatórios. O gabinete fecha sozinho após 15 minutos sem uso.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Abas<'todos' | 'esboco' | 'efetuado'>
            ativa={filtro}
            aoMudar={setFiltro}
            abas={[
              { id: 'todos', rotulo: 'Todos', n: dados ? dados.contagem.esboco + dados.contagem.efetuado : undefined },
              { id: 'esboco', rotulo: 'Esboços', n: dados?.contagem.esboco },
              { id: 'efetuado', rotulo: 'Efetuados', n: dados?.contagem.efetuado },
            ]}
          />
        </div>
        <Campo rotulo="Buscar" className="w-64"><Entrada type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Tema, nome ou anotação" /></Campo>
        <Botao variante="fantasma" onClick={() => setSenha(true)}><KeyRound className="size-4" /> Senha</Botao>
        <Botao variante="fantasma" onClick={fechar}><Lock className="size-4" /> Fechar o gabinete</Botao>
        <Botao variante="primario" onClick={() => setEditar({ status: 'esboco', vinculo: 'membros', pessoas: [] })}><Plus className="size-4" /> Novo aconselhamento</Botao>
      </div>
      {erro && <FalhaCarga erro={erro} />}
      {!dados ? (
        <Carregando />
      ) : dados.aconselhamentos.length ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {dados.aconselhamentos.map((a) => (
            <li key={a.id}>
              <button onClick={() => setEditar(a)} className="w-full rounded-xl border border-carvao-700 bg-carvao-800/70 p-4 text-left transition-colors hover:border-chumbo-600 focus-visible:border-ouro-500">
                <div className="flex items-center gap-2">
                  <Selo tom={a.status === 'efetuado' ? 'ok' : 'alerta'}>{a.status === 'efetuado' ? 'efetuado' : 'esboço'}</Selo>
                  <span className="text-xs text-chumbo-400">{a.data ? dataBR(a.data) : 'sem data'}</span>
                  {a.proximo_encontro && a.proximo_encontro >= hoje() && <span className="ml-auto text-[11px] text-sky-300">próximo encontro {dataBR(a.proximo_encontro)}</span>}
                </div>
                <p className="mt-2 font-medium text-white">{a.tema || 'Sem tema'}</p>
                <p className="mt-0.5 text-xs text-chumbo-400">
                  {a.vinculo === 'membros' ? a.pessoas.map((p) => p.nome).join(', ') || 'Nenhum membro ligado' : a.vinculo === 'visitante' ? `Visitante: ${a.visitante_nome}` : 'Anotação solta'}
                  {a.conselheiro ? ` · ${a.conselheiro}` : ''}
                </p>
                {a.anotacoes && <p className="mt-2 line-clamp-2 text-xs text-chumbo-500">{a.anotacoes}</p>}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Cartao>
          <Vazio icone={<HeartHandshake className="size-8" />} titulo="Nenhum aconselhamento" texto="Registre esboços para preparar encontros e marque como efetuado quando acontecer: aí ele entra no histórico de cada membro ligado." />
        </Cartao>
      )}
      <Editor inicial={editar} aoFechar={() => setEditar(null)} aoSalvar={recarregar} />
    </div>
  );
}

function Editor({ inicial, aoFechar, aoSalvar }: { inicial: Partial<Aconselhamento> | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const { dados: conselheiros } = useDados<Conselheiro[]>(inicial ? '/gabinete/conselheiros' : null, [inicial]);
  const [a, setA] = useState<Partial<Aconselhamento>>({});
  const [registrarAto, setRegistrarAto] = useState(true);
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState<{ id: number; nome: string }[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [apagar, setApagar] = useState(false);
  useEffect(() => {
    if (!inicial) return;
    setA({ status: 'esboco', vinculo: 'membros', pessoas: [], ...inicial });
    setRegistrarAto(inicial.id ? !!inicial.ato_id || inicial.status !== 'efetuado' : true);
    setApagar(false);
    setBusca('');
  }, [inicial]);
  useEffect(() => {
    const t = busca.trim();
    if (t.length < 2) return setAchados([]);
    const h = setTimeout(() => {
      api.get<{ id: number; nome: string }[] | { membros: { id: number; nome: string }[] }>(`/membros?busca=${encodeURIComponent(t)}`)
        .then((r) => setAchados((Array.isArray(r) ? r : r.membros).slice(0, 8)))
        .catch(() => setAchados([]));
    }, 200);
    return () => clearTimeout(h);
  }, [busca]);
  const ministro = useMemo(() => conselheiros?.find((c) => c.id === a.conselheiro_oficio_id)?.oficio === 'ministro', [conselheiros, a.conselheiro_oficio_id]);
  if (!inicial) return null;
  const set = <K extends keyof Aconselhamento>(k: K, v: Aconselhamento[K] | null) => setA((x) => ({ ...x, [k]: v }));

  const salvar = async () => {
    setOcupado(true);
    try {
      const corpo = { ...a, pessoas: (a.pessoas ?? []).map((p) => p.id), registrar_ato: registrarAto };
      if (a.id) await api.put(`/gabinete/aconselhamentos/${a.id}`, corpo);
      else await api.post('/gabinete/aconselhamentos', corpo);
      toast('ok', a.status === 'efetuado' ? 'Aconselhamento registrado no histórico.' : 'Esboço salvo.');
      aoSalvar();
      aoFechar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  const remover = async () => {
    try {
      await api.del(`/gabinete/aconselhamentos/${a.id}`);
      toast('ok', 'Aconselhamento excluído.');
      aoSalvar();
      aoFechar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };

  return (
    <Dialogo
      aberto
      aoFechar={aoFechar}
      titulo={a.id ? (a.tema || 'Aconselhamento') : 'Novo aconselhamento'}
      subtitulo="Conteúdo sigiloso — fica só no gabinete pastoral"
      largura="max-w-3xl"
      rodape={
        <>
          {a.id && (apagar ? <Botao variante="perigo" onClick={remover} className="mr-auto">Confirmar exclusão</Botao> : <Botao variante="fantasma" onClick={() => setApagar(true)} className="mr-auto"><Trash2 className="size-4" /> Excluir</Botao>)}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={ocupado} onClick={salvar}>{a.status === 'efetuado' ? 'Salvar como efetuado' : 'Salvar esboço'}</Botao>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 flex gap-1 rounded-md border border-carvao-700 bg-carvao-900 p-1" role="radiogroup" aria-label="Situação">
          {(['esboco', 'efetuado'] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={a.status === s} onClick={() => setA((x) => ({ ...x, status: s, data: s === 'efetuado' && !x.data ? hoje() : x.data }))}
              className={cx('flex-1 rounded px-3 py-1.5 text-sm transition-colors', a.status === s ? 'bg-carvao-700 text-white' : 'text-chumbo-400 hover:text-chumbo-200')}>
              {s === 'esboco' ? 'Esboço (ainda em preparo)' : 'Efetuado (já realizado)'}
            </button>
          ))}
        </div>
        <Campo rotulo="Data" obrigatorio={a.status === 'efetuado'}><Entrada type="date" value={a.data ?? ''} onChange={(e) => set('data', e.target.value || null)} max={a.status === 'efetuado' ? hoje() : undefined} /></Campo>
        <Campo rotulo="Tema (opcional)" dica="Aparece no histórico do membro (só com o gabinete aberto)."><Entrada value={a.tema ?? ''} onChange={(e) => set('tema', e.target.value)} maxLength={120} /></Campo>
        <Campo rotulo="Conselheiro">
          <Selecao value={a.conselheiro_oficio_id ?? ''} onChange={(e) => set('conselheiro_oficio_id', Number(e.target.value) || null)}>
            <option value="">Outro (digitar o nome)</option>
            {conselheiros?.map((c) => <option key={c.id} value={c.id}>{c.nome} — {c.oficio === 'ministro' ? 'ministro' : 'presbítero'}</option>)}
          </Selecao>
        </Campo>
        {!a.conselheiro_oficio_id ? (
          <Campo rotulo="Nome do conselheiro"><Entrada value={a.conselheiro_nome ?? ''} onChange={(e) => set('conselheiro_nome', e.target.value)} /></Campo>
        ) : <div />}

        <fieldset className="col-span-2">
          <legend className="mb-1.5 text-xs font-medium text-chumbo-300">Ligado a</legend>
          <div className="flex flex-wrap gap-4 text-sm text-chumbo-200">
            {(['membros', 'visitante', 'solto'] as const).map((v) => (
              <label key={v} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="vinculo" checked={a.vinculo === v} onChange={() => set('vinculo', v)} className="accent-[#c5a059]" />
                {{ membros: 'Membros do rol', visitante: 'Visitante', solto: 'Nenhum (anotação solta)' }[v]}
              </label>
            ))}
          </div>
        </fieldset>
        {a.vinculo === 'membros' && (
          <div className="col-span-2 space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {(a.pessoas ?? []).map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-chumbo-600 bg-carvao-750 py-0.5 pr-1 pl-2.5 text-xs text-chumbo-200">
                  <Link to={`/membros/${p.id}`} className="hover:text-ouro-300">{p.nome}</Link>
                  <button type="button" onClick={() => set('pessoas', (a.pessoas ?? []).filter((x) => x.id !== p.id))} className="rounded-full p-0.5 text-chumbo-500 hover:text-white" aria-label={`Tirar ${p.nome}`}><X className="size-3" /></button>
                </span>
              ))}
            </div>
            <div className="relative">
              <Entrada value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar membro para ligar (ex.: os dois cônjuges)" aria-label="Buscar membro" autoComplete="off" />
              {!!achados.length && (
                <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-chumbo-600 bg-carvao-800 shadow-xl" role="listbox">
                  {achados.filter((p) => !(a.pessoas ?? []).some((x) => x.id === p.id)).map((p) => (
                    <li key={p.id}>
                      <button type="button" role="option" aria-selected={false} className="w-full px-3 py-2 text-left text-sm text-chumbo-200 hover:bg-carvao-700" onClick={() => { set('pessoas', [...(a.pessoas ?? []), p]); setBusca(''); setAchados([]); }}>{p.nome}</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
        {a.vinculo === 'visitante' && (
          <>
            <Campo rotulo="Nome do visitante" obrigatorio><Entrada value={a.visitante_nome ?? ''} onChange={(e) => set('visitante_nome', e.target.value)} /></Campo>
            <Campo rotulo="Contato (opcional)"><Entrada value={a.visitante_contato ?? ''} onChange={(e) => set('visitante_contato', e.target.value)} /></Campo>
          </>
        )}

        <Campo rotulo="Anotações" className="col-span-2">
          <AreaTexto rows={9} value={a.anotacoes ?? ''} onChange={(e) => set('anotacoes', e.target.value)} />
        </Campo>
        <Campo rotulo="Encaminhamentos e próximos passos" className="col-span-2">
          <AreaTexto rows={3} value={a.encaminhamentos ?? ''} onChange={(e) => set('encaminhamentos', e.target.value)} />
        </Campo>
        <Campo rotulo="Próximo encontro (opcional)"><Entrada type="date" value={a.proximo_encontro ?? ''} onChange={(e) => set('proximo_encontro', e.target.value || null)} /></Campo>
        <div className="flex items-end">
          {a.status === 'efetuado' && ministro && (
            <Caixa rotulo="Contar nos atos pastorais do ministro" dica="Registra só a data — sem nome de ninguém e sem o assunto." checked={registrarAto} onChange={setRegistrarAto} />
          )}
        </div>
      </div>
    </Dialogo>
  );
}

/** Histórico de aconselhamentos de um membro (ficha) — só com o gabinete aberto. */
export function HistoricoAconselhamentos({ pessoaId }: { pessoaId: number }) {
  const { dados, erro } = useDados<{ id: number; data: string; tema: string | null; conselheiro: string | null }[]>(`/gabinete/pessoa/${pessoaId}`, [pessoaId]);
  if (erro) return <p className="text-sm text-red-300">{erro}</p>;
  if (!dados) return <Carregando />;
  return (
    <div className="space-y-3">
      {dados.length ? (
        <ul className="space-y-2">
          {dados.map((a) => (
            <li key={a.id}>
              <Link to={`/pastoral?secao=aconselhamentos&id=${a.id}`} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-carvao-750">
                <span className="text-chumbo-200">{a.tema || 'Aconselhamento'}<span className="block text-[11px] text-chumbo-500">{a.conselheiro ?? '—'}</span></span>
                <span className="text-[11px] text-chumbo-400">{dataBR(a.data)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-chumbo-400">Nenhum aconselhamento efetuado registrado.</p>
      )}
      <Link to={`/pastoral?secao=aconselhamentos&pessoa=${pessoaId}`} className="inline-flex items-center gap-1.5 text-xs text-ouro-400 hover:text-ouro-300"><Plus className="size-3.5" /> Novo aconselhamento</Link>
    </div>
  );
}
