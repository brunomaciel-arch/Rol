// Funções da igreja: sociedades internas (UCP, UPA, UMP, SAF, UPH), Escola Dominical,
// departamentos, ministérios e comissões — participantes, diretorias e mandatos.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Network, Plus, Sparkles, Pencil, Trash2, UserPlus, AlertTriangle, Search, X } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import type { Grupo, GrupoDetalhe, Participacao } from '../lib/tiposDocs';
import { useBuscaMembros } from '../components/Busca';
import { Botao, Caixa, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

interface Lista {
  tipos: Record<string, { rotulo: string; funcoes: string[] }>;
  grupos: Grupo[];
}

export function Funcoes() {
  const toast = useToast();
  const { dados, erro, carregando, recarregar } = useDados<Lista>('/funcoes');
  const [sel, setSel] = useState<number | null>(null);
  const [editar, setEditar] = useState<Partial<Grupo> | null>(null);
  useEffect(() => {
    if (dados && sel == null && dados.grupos.length) setSel(dados.grupos[0].id);
  }, [dados, sel]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !dados) return <Carregando />;
  if (!dados) return null;

  const padrao = async () => {
    const r = await api.post<{ criados: number }>('/funcoes/padrao');
    toast('ok', r.criados ? `${r.criados} grupo(s) criados.` : 'Os grupos padrão já existem.');
    recarregar();
  };

  const porTipo = Object.entries(dados.tipos)
    .map(([t, d]) => ({ tipo: t, rotulo: d.rotulo, grupos: dados.grupos.filter((g) => g.tipo === t) }))
    .filter((x) => x.grupos.length);

  return (
    <>
      <Cabecalho
        sobretitulo="Vida da igreja"
        titulo="Funções da igreja"
        subtitulo="Sociedades internas, Escola Dominical, departamentos, ministérios e comissões: quem participa, quem compõe a diretoria e até quando vai cada mandato."
        acoes={
          <>
            <Botao onClick={padrao}><Sparkles className="size-4" /> Criar UCP, UPA, UMP, SAF, UPH e EBD</Botao>
            <Botao variante="primario" onClick={() => setEditar({ tipo: 'ministerio', ativo: true })}><Plus className="size-4" /> Novo grupo</Botao>
          </>
        }
      />

      {!dados.grupos.length ? (
        <Cartao>
          <Vazio
            icone={<Network className="size-8" />}
            titulo="Nenhum grupo cadastrado"
            texto="Comece pelas sociedades internas e pela Escola Dominical, ou crie ministérios (louvor, diaconia, missões…) e comissões."
            acao={<Botao variante="primario" onClick={padrao}><Sparkles className="size-4" /> Criar os grupos padrão</Botao>}
          />
        </Cartao>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          <div className="space-y-5">
            {porTipo.map((t) => (
              <div key={t.tipo}>
                <p className="rotulo-secao mb-2">{t.rotulo}</p>
                <div className="space-y-1.5">
                  {t.grupos.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setSel(g.id)}
                      className={cx('w-full rounded-lg border px-3 py-2.5 text-left transition-colors', sel === g.id ? 'border-ouro-500/60 bg-carvao-750' : 'border-carvao-700 bg-carvao-800/60 hover:border-chumbo-600', !g.ativo && 'opacity-60')}
                    >
                      <div className="flex items-center gap-2">
                        {g.sigla && <span className="font-display text-lg font-semibold text-ouro-300">{g.sigla}</span>}
                        <span className="truncate text-sm text-chumbo-200">{g.sigla ? g.nome.replace(new RegExp(`^${g.sigla}\\s*[-–]?\\s*`), '') : g.nome}</span>
                        {g.mandatosVencidos > 0 && <AlertTriangle className="ml-auto size-3.5 shrink-0 text-amber-400" />}
                      </div>
                      <p className="mt-0.5 text-[11px] text-chumbo-500">
                        {g.participantes} participante(s){g.diretoria.length ? ` · diretoria: ${g.diretoria.length}` : ''}{!g.ativo ? ' · inativo' : ''}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {sel && <DetalheGrupo key={sel} id={sel} tipos={dados.tipos} aoEditar={setEditar} aoMudar={recarregar} aoExcluir={() => { setSel(null); recarregar(); }} />}
        </div>
      )}

      <EditarGrupo g={editar} tipos={dados.tipos} aoFechar={() => setEditar(null)} aoSalvar={(id) => { setEditar(null); recarregar(); if (id) setSel(id); }} />
    </>
  );
}

function faixa(g: Pick<Grupo, 'idade_min' | 'idade_max' | 'genero'>) {
  const idade = g.idade_min != null && g.idade_max != null ? `${g.idade_min} a ${g.idade_max} anos` : g.idade_min != null ? `${g.idade_min} anos ou mais` : g.idade_max != null ? `até ${g.idade_max} anos` : null;
  return [g.genero === 'F' ? 'mulheres' : g.genero === 'M' ? 'homens' : null, idade].filter(Boolean).join(', ');
}

function DetalheGrupo({ id, tipos, aoEditar, aoMudar, aoExcluir }: { id: number; tipos: Lista['tipos']; aoEditar: (g: Partial<Grupo>) => void; aoMudar: () => void; aoExcluir: () => void }) {
  const toast = useToast();
  const { dados: g, recarregar } = useDados<GrupoDetalhe>(`/funcoes/${id}`);
  const [incluir, setIncluir] = useState(false);
  const [editarP, setEditarP] = useState<Participacao | null>(null);
  const [verAntigos, setVerAntigos] = useState(false);
  if (!g) return <Carregando />;
  const atualizar = () => {
    recarregar();
    aoMudar();
  };
  const remover = async (p: Participacao) => {
    await api.del(`/funcoes/participacoes/${p.id}`);
    toast('ok', 'Registro removido.');
    atualizar();
  };
  const encerrar = async (p: Participacao) => {
    await api.put(`/funcoes/participacoes/${p.id}`, { fim: hoje() });
    toast('ok', `${p.nome} deixou de constar como ${p.funcao.toLowerCase()} a partir de hoje.`);
    atualizar();
  };
  const excluirGrupo = async () => {
    try {
      await api.del(`/funcoes/${g.id}`);
      toast('ok', 'Grupo excluído.');
      aoExcluir();
    } catch (e) {
      const err = e as ApiErro;
      if (err.codigo === 'TEM_PARTICIPANTES') {
        await api.put(`/funcoes/${g.id}`, { ativo: false });
        toast('info', 'O grupo tem histórico de participação: foi desativado em vez de excluído.');
        atualizar();
      } else toast('erro', err.message);
    }
  };
  const ativos = g.participacoes.filter((p) => p.ativa);
  const diretoria = ativos.filter((p) => p.cargo);
  const membros = ativos.filter((p) => !p.cargo);
  const antigos = g.participacoes.filter((p) => !p.ativa);
  const linha = (p: Participacao) => (
    <li key={p.id} className="flex items-center gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-chumbo-200">
          {p.pessoa_id ? <Link to={`/membros/${p.pessoa_id}`} className="hover:text-ouro-300">{p.nome}</Link> : p.nome}
          {p.idade != null && <span className="ml-1.5 text-xs text-chumbo-500">{p.idade} anos</span>}
        </p>
        <p className="text-[11px] text-chumbo-500">
          {p.funcao}
          {p.inicio && ` · desde ${dataBR(p.inicio)}`}
          {p.fim && ` · ${p.ativa ? 'até' : 'encerrado em'} ${dataBR(p.fim)}`}
          {p.ata_referencia && ` · ${p.ata_referencia}`}
        </p>
      </div>
      {p.aviso && <Selo tom="alerta">mandato termina em breve</Selo>}
      {p.vencido && p.cargo && <Selo tom="neutro">mandato encerrado</Selo>}
      <Botao tamanho="sm" variante="fantasma" onClick={() => setEditarP(p)} aria-label="Editar"><Pencil className="size-3.5" /></Botao>
      {p.ativa && <Botao tamanho="sm" variante="fantasma" onClick={() => encerrar(p)}>Encerrar</Botao>}
      {!p.ativa && <Botao tamanho="sm" variante="fantasma" onClick={() => remover(p)} aria-label="Remover registro"><Trash2 className="size-3.5" /></Botao>}
    </li>
  );
  return (
    <div className="space-y-6">
      <Cartao
        titulo={<span className="flex items-center gap-2">{g.sigla && <span className="font-display text-xl text-ouro-300">{g.sigla}</span>} {g.nome}</span>}
        subtitulo={[tipos[g.tipo]?.rotulo, faixa(g), g.mandato_meses ? `mandatos de ${g.mandato_meses} meses` : null, !g.ativo && 'inativo'].filter(Boolean).join(' · ')}
        acao={
          <div className="flex gap-1">
            <Botao tamanho="sm" variante="fantasma" onClick={() => aoEditar(g)}><Pencil className="size-3.5" /> Editar</Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={excluirGrupo} aria-label="Excluir grupo"><Trash2 className="size-3.5" /></Botao>
          </div>
        }
      >
        {g.descricao && <p className="mb-4 text-sm text-chumbo-300">{g.descricao}</p>}
        <div className="flex flex-wrap gap-2">
          <Botao variante="primario" onClick={() => setIncluir(true)}><UserPlus className="size-4" /> Incluir pessoas</Botao>
        </div>
        {g.tipo === 'sociedade' && <p className="mt-3 text-[11px] text-chumbo-500">Faixas etárias e mandatos são sugestões editáveis: confira o Manual Unificado das Sociedades Internas e o estatuto de cada sociedade.</p>}
      </Cartao>

      <Cartao titulo={g.tipo === 'ebd' ? 'Superintendência, secretaria e professores' : 'Diretoria e cargos'} subtitulo={diretoria.length ? undefined : 'Nenhum cargo em exercício.'}>
        {diretoria.length ? <ul className="divide-y divide-carvao-700">{diretoria.map(linha)}</ul> : <p className="text-sm text-chumbo-500">Inclua pessoas com a função desejada (Presidente, Tesoureiro, Professor…).</p>}
      </Cartao>

      <Cartao titulo={g.tipo === 'ebd' ? 'Alunos' : 'Participantes'} subtitulo={`${membros.length} em atividade`}>
        {membros.length ? <ul className="divide-y divide-carvao-700">{membros.map(linha)}</ul> : <p className="text-sm text-chumbo-500">Ninguém ainda.</p>}
        {!!antigos.length && (
          <div className="mt-4">
            <button onClick={() => setVerAntigos(!verAntigos)} className="text-xs text-chumbo-400 hover:text-chumbo-200">{verAntigos ? 'Ocultar' : 'Mostrar'} histórico ({antigos.length})</button>
            {verAntigos && <ul className="mt-2 divide-y divide-carvao-700 opacity-80">{antigos.map(linha)}</ul>}
          </div>
        )}
      </Cartao>

      <Incluir aberto={incluir} g={g} aoFechar={() => setIncluir(false)} aoIncluir={() => { setIncluir(false); atualizar(); }} />
      <EditarParticipacao p={editarP} funcoes={g.funcoes} aoFechar={() => setEditarP(null)} aoSalvar={() => { setEditarP(null); atualizar(); }} />
    </div>
  );
}

function Incluir({ aberto, g, aoFechar, aoIncluir }: { aberto: boolean; g: GrupoDetalhe; aoFechar: () => void; aoIncluir: () => void }) {
  const toast = useToast();
  const [funcao, setFuncao] = useState(g.funcoes.at(-1) ?? 'Membro');
  const [inicio, setInicio] = useState(hoje());
  const [fim, setFim] = useState('');
  const [ata, setAta] = useState('');
  const [escolhidos, setEscolhidos] = useState<{ id: number; nome: string }[]>([]);
  const [termo, setTermo] = useState('');
  const [livre, setLivre] = useState('');
  const { achados } = useBuscaMembros(termo, 8);
  useEffect(() => {
    if (aberto) {
      setEscolhidos([]);
      setTermo('');
      setLivre('');
      setFim('');
      setAta('');
      setFuncao(g.funcoes.at(-1) ?? 'Membro');
    }
  }, [aberto, g.funcoes]);
  const salvar = async () => {
    try {
      const r = await api.post<{ incluidos: number }>(`/funcoes/${g.id}/participantes`, {
        pessoas: escolhidos.map((e) => e.id),
        nome_livre: escolhidos.length ? undefined : livre,
        funcao,
        inicio: inicio || null,
        fim: fim || null,
        ata_referencia: ata || null,
      });
      toast('ok', `${r.incluidos} pessoa(s) incluída(s).`);
      aoIncluir();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const alterna = (p: { id: number; nome: string }) => setEscolhidos((e) => (e.some((x) => x.id === p.id) ? e.filter((x) => x.id !== p.id) : [...e, p]));
  const ehCargo = !['Membro', 'Sócio', 'Aluno', 'Músico'].includes(funcao);
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={`Incluir em ${g.sigla ?? g.nome}`}
      largura="max-w-3xl"
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={!escolhidos.length && livre.trim().length < 3} onClick={salvar}>Incluir {escolhidos.length || (livre.trim() ? 1 : 0)}</Botao></>}
    >
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <Campo rotulo="Função">
            <Selecao value={funcao} onChange={(e) => setFuncao(e.target.value)}>
              {g.funcoes.map((f) => <option key={f}>{f}</option>)}
            </Selecao>
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Início"><Entrada type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
            <Campo rotulo="Fim" dica={ehCargo && g.mandato_meses && !fim ? `Padrão: ${g.mandato_meses} meses` : undefined}><Entrada type="date" value={fim} onChange={(e) => setFim(e.target.value)} /></Campo>
          </div>
          {ehCargo && <Campo rotulo="Referência (opcional)" dica="Ex.: eleita em assembleia da SAF de 10/12/2026; homologado pelo Conselho, ata nº 12."><Entrada value={ata} onChange={(e) => setAta(e.target.value)} /></Campo>}
          {!!escolhidos.length && (
            <div className="flex flex-wrap gap-1.5">
              {escolhidos.map((e) => (
                <span key={e.id} className="inline-flex items-center gap-1 rounded-full border border-ouro-600/40 bg-ouro-900/40 px-2 py-0.5 text-xs text-ouro-200">
                  {e.nome}
                  <button onClick={() => alterna(e)} aria-label={`Tirar ${e.nome}`}><X className="size-3" /></button>
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-chumbo-500" />
            <Entrada className="pl-9" placeholder="Buscar pessoa…" value={termo} onChange={(e) => setTermo(e.target.value)} />
          </div>
          {termo.trim().length >= 2 ? (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {achados.map((m) => <Caixa key={m.id} rotulo={m.nome} dica={[m.idade != null && `${m.idade} anos`, m.situacaoRotulo].filter(Boolean).join(' · ')} checked={escolhidos.some((x) => x.id === m.id)} onChange={() => alterna({ id: m.id, nome: m.nome })} />)}
              {!achados.length && <p className="text-xs text-chumbo-500">Ninguém encontrado.</p>}
            </div>
          ) : g.sugestoes.length ? (
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-medium text-chumbo-300">Sugestões pelo perfil do grupo ({g.sugestoes.length})</p>
                <button className="text-[11px] text-ouro-300 hover:text-ouro-200" onClick={() => setEscolhidos(g.sugestoes.map((s) => ({ id: s.id, nome: s.nome })))}>Marcar todos</button>
              </div>
              <div className="max-h-64 space-y-1 overflow-y-auto">
                {g.sugestoes.map((s) => <Caixa key={s.id} rotulo={s.nome} dica={s.idade != null ? `${s.idade} anos${s.noRol ? '' : ' · fora do rol'}` : undefined} checked={escolhidos.some((x) => x.id === s.id)} onChange={() => alterna({ id: s.id, nome: s.nome })} />)}
              </div>
            </div>
          ) : (
            <p className="text-xs text-chumbo-500">Busque pelo nome. Grupos com faixa etária ou gênero definidos mostram sugestões aqui.</p>
          )}
          {!escolhidos.length && (
            <Campo rotulo="Ou: pessoa sem cadastro" dica="Visitante, professor convidado…">
              <Entrada value={livre} onChange={(e) => setLivre(e.target.value)} />
            </Campo>
          )}
        </div>
      </div>
    </Dialogo>
  );
}

function EditarParticipacao({ p, funcoes, aoFechar, aoSalvar }: { p: Participacao | null; funcoes: string[]; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ funcao: '', inicio: '', fim: '', ata_referencia: '' });
  useEffect(() => {
    if (p) setF({ funcao: p.funcao, inicio: p.inicio ?? '', fim: p.fim ?? '', ata_referencia: p.ata_referencia ?? '' });
  }, [p]);
  const salvar = async () => {
    try {
      await api.put(`/funcoes/participacoes/${p!.id}`, { ...f, inicio: f.inicio || null, fim: f.fim || null });
      toast('ok', 'Atualizado.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo aberto={!!p} aoFechar={aoFechar} titulo={p?.nome ?? ''} rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Salvar</Botao></>}>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Função" className="col-span-2">
          <Selecao value={f.funcao} onChange={(e) => setF({ ...f, funcao: e.target.value })}>
            {[...new Set([...funcoes, f.funcao])].map((x) => <option key={x}>{x}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Início"><Entrada type="date" value={f.inicio} onChange={(e) => setF({ ...f, inicio: e.target.value })} /></Campo>
        <Campo rotulo="Fim"><Entrada type="date" value={f.fim} onChange={(e) => setF({ ...f, fim: e.target.value })} /></Campo>
        <Campo rotulo="Referência" className="col-span-2"><Entrada value={f.ata_referencia} onChange={(e) => setF({ ...f, ata_referencia: e.target.value })} /></Campo>
      </div>
    </Dialogo>
  );
}

function EditarGrupo({ g, tipos, aoFechar, aoSalvar }: { g: Partial<Grupo> | null; tipos: Lista['tipos']; aoFechar: () => void; aoSalvar: (id?: number) => void }) {
  const toast = useToast();
  const [f, setF] = useState<Partial<Grupo>>({});
  useEffect(() => {
    if (g) setF({ ...g });
  }, [g]);
  const num = (v: string) => (v === '' ? null : Number(v));
  const salvar = async () => {
    try {
      if (g?.id) {
        await api.put(`/funcoes/${g.id}`, f);
        aoSalvar(g.id);
      } else {
        const r = await api.post<{ id: number }>('/funcoes', f);
        aoSalvar(r.id);
      }
      toast('ok', 'Grupo salvo.');
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={!!g}
      aoFechar={aoFechar}
      titulo={g?.id ? 'Editar grupo' : 'Novo grupo'}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" disabled={(f.nome ?? '').trim().length < 2} onClick={salvar}>Salvar</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Tipo">
          <Selecao value={f.tipo ?? 'ministerio'} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            {Object.entries(tipos).map(([k, t]) => <option key={k} value={k}>{t.rotulo}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Sigla"><Entrada value={f.sigla ?? ''} onChange={(e) => setF({ ...f, sigla: e.target.value })} placeholder="UMP, EBD…" /></Campo>
        <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada value={f.nome ?? ''} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ministério de Louvor" /></Campo>
        <Campo rotulo="Descrição" className="col-span-2"><Entrada value={f.descricao ?? ''} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></Campo>
        <Campo rotulo="Idade mínima"><Entrada type="number" min={0} value={f.idade_min ?? ''} onChange={(e) => setF({ ...f, idade_min: num(e.target.value) })} /></Campo>
        <Campo rotulo="Idade máxima"><Entrada type="number" min={0} value={f.idade_max ?? ''} onChange={(e) => setF({ ...f, idade_max: num(e.target.value) })} /></Campo>
        <Campo rotulo="Público">
          <Selecao value={f.genero ?? ''} onChange={(e) => setF({ ...f, genero: (e.target.value || null) as Grupo['genero'] })}>
            <option value="">Todos</option>
            <option value="F">Mulheres</option>
            <option value="M">Homens</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Mandato dos cargos (meses)"><Entrada type="number" min={1} max={120} value={f.mandato_meses ?? ''} onChange={(e) => setF({ ...f, mandato_meses: num(e.target.value) })} /></Campo>
        <div className="col-span-2"><Caixa rotulo="Grupo ativo" checked={f.ativo !== false} onChange={(v) => setF({ ...f, ativo: v })} /></div>
      </div>
    </Dialogo>
  );
}
