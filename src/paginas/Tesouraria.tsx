import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Wallet, Plus, Pencil, Trash2, Printer, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Lock, LockOpen, Download, CheckCircle2, Circle, Landmark, ClipboardList,
} from 'lucide-react';
import { api, ApiErro, salvarArquivoTexto } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import { dataBR, hoje, MESES } from '../lib/formato';
import { deCampo, paraCampo, reais } from '../lib/dinheiro';
import { Abas, Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Dialogo, Entrada, Estatistica, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';
import { PortaoArea, SegurancaArea, useArea } from '../components/PortaoArea';

// ---------------- Tipos ----------------
interface Conta { id: number; nome: string; tipo: 'caixa' | 'banco' | 'aplicacao'; banco: string | null; agencia: string | null; numero: string | null; saldo_inicial: number; data_saldo_inicial: string | null; ativa: number; saldo: number }
interface Categoria { id: number; nome: string; tipo: 'receita' | 'despesa'; grupo: string; contribuicao: number; ativa: number; usos: number }
interface Lancamento {
  id: number; data: string; tipo: 'receita' | 'despesa' | 'transferencia'; valor: number; conta_id: number; conta_destino_id: number | null; categoria_id: number | null;
  descricao: string | null; pessoa_id: number | null; pessoa_nome: string | null; forma: string | null; documento: string | null; conciliado: number;
  categoria_nome: string | null; conta_nome: string; conta_destino_nome: string | null; fechado?: boolean;
}
interface Resumo {
  ano: number; contas: { id: number; nome: string; tipo: string; ativa: number; saldo: number }[]; total: number;
  mes: { mes: string; receitas: number; despesas: number }; anoTotais: { receitas: number; despesas: number };
  porMes: { mes: string; receitas: number; despesas: number }[]; categoriasAno: { id: number; nome: string; tipo: string; total: number }[];
  naoConciliados: number; fechados: { mes: string; fechado_em: string }[]; total_lancamentos: number;
}
type Aba = 'resumo' | 'lancamentos' | 'balancete' | 'ano' | 'contribuicoes' | 'cadastros' | 'seguranca';

const FORMAS: Record<string, string> = { dinheiro: 'Dinheiro', pix: 'Pix', transferencia: 'Transferência', cheque: 'Cheque', cartao: 'Cartão', boleto: 'Boleto', outro: 'Outro' };
const TIPOS_CONTA: Record<string, string> = { caixa: 'Caixa (dinheiro)', banco: 'Conta bancária', aplicacao: 'Aplicação' };
const mesAtual = () => hoje().slice(0, 7);
const nomeMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;

// =====================================================================
export function Tesouraria() {
  return (
    <>
      <Cabecalho sobretitulo="Área com senha própria" titulo="Tesouraria" subtitulo="Contas, dízimos e ofertas, despesas, balancete mensal e o quadro financeiro do Relatório ao Presbitério." />
      <PortaoArea area="tesouraria">
        <TesourariaAberta />
      </PortaoArea>
    </>
  );
}

function TesourariaAberta() {
  const [params, setParams] = useSearchParams();
  const aba = (params.get('aba') as Aba) || 'resumo';
  const mudar = (a: Aba) => setParams({ aba: a }, { replace: true });
  const [novo, setNovo] = useState<Partial<Lancamento> | null>(null);
  const [versao, setVersao] = useState(0);
  const { fechar } = useArea();
  const salvo = () => setVersao((v) => v + 1);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Botao variante="primario" onClick={() => setNovo({ tipo: 'receita' })}><ArrowDownLeft className="size-4" /> Receita</Botao>
        <Botao onClick={() => setNovo({ tipo: 'despesa' })}><ArrowUpRight className="size-4" /> Despesa</Botao>
        <Botao onClick={() => setNovo({ tipo: 'transferencia' })}><ArrowLeftRight className="size-4" /> Transferência</Botao>
        <Botao variante="fantasma" className="ml-auto" onClick={fechar}><Lock className="size-4" /> Fechar a tesouraria</Botao>
      </div>
      <Abas<Aba>
        ativa={aba}
        aoMudar={mudar}
        abas={[
          { id: 'resumo', rotulo: 'Resumo' },
          { id: 'lancamentos', rotulo: 'Lançamentos' },
          { id: 'balancete', rotulo: 'Balancete do mês' },
          { id: 'ano', rotulo: 'Ano' },
          { id: 'contribuicoes', rotulo: 'Contribuições' },
          { id: 'cadastros', rotulo: 'Contas e categorias' },
          { id: 'seguranca', rotulo: 'Senha' },
        ]}
      />
      <div key={versao}>
        {aba === 'resumo' && <ResumoTes aoEditar={setNovo} />}
        {aba === 'lancamentos' && <Lancamentos aoEditar={setNovo} />}
        {aba === 'balancete' && <Balancete />}
        {aba === 'ano' && <Anual />}
        {aba === 'contribuicoes' && <Contribuicoes />}
        {aba === 'cadastros' && <ContasCategorias />}
        {aba === 'seguranca' && <SegurancaArea area="tesouraria" />}
      </div>
      <DialogoLancamento inicial={novo} aoFechar={() => setNovo(null)} aoSalvar={salvo} />
    </div>
  );
}

// ---------------- Resumo ----------------
function ResumoTes({ aoEditar }: { aoEditar: (l: Lancamento) => void }) {
  const { dados: r, erro } = useDados<Resumo>('/tesouraria/resumo');
  const { dados: ultimos } = useDados<{ lancamentos: Lancamento[] }>('/tesouraria/lancamentos?limite=8');
  if (erro) return <FalhaCarga erro={erro} />;
  if (!r) return <Carregando />;
  const maior = Math.max(1, ...r.porMes.flatMap((m) => [m.receitas, m.despesas]));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Estatistica rotulo="Saldo total" valor={<span className="text-3xl">{reais(r.total)}</span>} destaque detalhe={`${r.contas.filter((c) => c.ativa).length} conta(s)`} />
        <Estatistica rotulo={`Receitas · ${MESES[Number(r.mes.mes.slice(5)) - 1]}`} valor={<span className="text-3xl">{reais(r.mes.receitas)}</span>} />
        <Estatistica rotulo={`Despesas · ${MESES[Number(r.mes.mes.slice(5)) - 1]}`} valor={<span className="text-3xl">{reais(r.mes.despesas)}</span>} />
        <Estatistica rotulo={`Resultado de ${r.ano}`} valor={<span className={cx('text-3xl', r.anoTotais.receitas - r.anoTotais.despesas < 0 && 'text-red-300')}>{reais(r.anoTotais.receitas - r.anoTotais.despesas)}</span>} detalhe={r.naoConciliados ? `${r.naoConciliados} lançamento(s) a conferir com o extrato` : 'Tudo conferido com o extrato'} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Cartao titulo={`Receitas e despesas em ${r.ano}`} className="lg:col-span-2">
          <div className="flex h-44 items-end gap-2" role="img" aria-label={`Gráfico de receitas e despesas por mês em ${r.ano}`}>
            {r.porMes.map((m) => (
              <div key={m.mes} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-36 w-full items-end justify-center gap-0.5">
                  <div className="w-1/2 max-w-3 rounded-t bg-emerald-500/80" style={{ height: `${(m.receitas / maior) * 100}%` }} title={`Receitas: ${reais(m.receitas)}`} />
                  <div className="w-1/2 max-w-3 rounded-t bg-red-400/70" style={{ height: `${(m.despesas / maior) * 100}%` }} title={`Despesas: ${reais(m.despesas)}`} />
                </div>
                <span className="text-[10px] text-chumbo-500">{MESES[Number(m.mes) - 1].slice(0, 3)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-[11px] text-chumbo-400">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-emerald-500" /> Receitas {reais(r.anoTotais.receitas)}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-red-400" /> Despesas {reais(r.anoTotais.despesas)}</span>
          </div>
          <table className="sr-only">
            <caption>Receitas e despesas por mês</caption>
            <thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th></tr></thead>
            <tbody>{r.porMes.map((m) => <tr key={m.mes}><td>{MESES[Number(m.mes) - 1]}</td><td>{reais(m.receitas)}</td><td>{reais(m.despesas)}</td></tr>)}</tbody>
          </table>
        </Cartao>
        <Cartao titulo="Saldos por conta">
          <ul className="space-y-2.5">
            {r.contas.filter((c) => c.ativa || c.saldo).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-chumbo-200">{c.nome}</span>
                <span className={cx('whitespace-nowrap tabular-nums', c.saldo < 0 ? 'text-red-300' : 'text-chumbo-100')}>{reais(c.saldo)}</span>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
      <Cartao titulo="Últimos lançamentos" acao={<Link to="?aba=lancamentos" className="text-xs text-ouro-400">Ver todos</Link>}>
        {ultimos?.lancamentos.length ? <TabelaLancamentos linhas={ultimos.lancamentos} aoEditar={aoEditar} compacta /> : <Vazio icone={<Wallet className="size-7" />} titulo="Nenhum lançamento ainda" texto="Comece registrando o saldo de cada conta em “Contas e categorias” e depois as receitas e despesas." />}
      </Cartao>
    </div>
  );
}

// ---------------- Lançamentos ----------------
function TabelaLancamentos({ linhas, aoEditar, aoMudar, compacta }: { linhas: Lancamento[]; aoEditar: (l: Lancamento) => void; aoMudar?: () => void; compacta?: boolean }) {
  const toast = useToast();
  const conferir = async (l: Lancamento) => {
    try {
      await api.put(`/tesouraria/lancamentos/${l.id}`, { conciliado: !l.conciliado });
      aoMudar?.();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
            <th scope="col" className="py-2 pr-3 font-medium">Data</th>
            <th scope="col" className="py-2 pr-3 font-medium">Descrição</th>
            <th scope="col" className="py-2 pr-3 font-medium">Categoria</th>
            {!compacta && <th scope="col" className="py-2 pr-3 font-medium">Conta</th>}
            <th scope="col" className="py-2 pr-3 text-right font-medium">Valor</th>
            {!compacta && <th scope="col" className="py-2 pr-1 text-center font-medium">Conferido</th>}
            <th scope="col"><span className="sr-only">Ações</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-carvao-700/70">
          {linhas.map((l) => (
            <tr key={l.id} className="hover:bg-carvao-750/50">
              <td className="py-2 pr-3 whitespace-nowrap text-chumbo-400 tabular-nums">{dataBR(l.data)}</td>
              <td className="max-w-72 py-2 pr-3">
                <span className="block truncate text-chumbo-200">{l.tipo === 'transferencia' ? `Transferência para ${l.conta_destino_nome}` : l.descricao || l.pessoa_nome || '—'}</span>
                {l.tipo === 'receita' && l.pessoa_nome && l.descricao && <span className="block truncate text-[11px] text-chumbo-500">{l.pessoa_nome}</span>}
                {l.documento && <span className="block text-[11px] text-chumbo-500">Doc. {l.documento}</span>}
              </td>
              <td className="py-2 pr-3 text-chumbo-400">{l.categoria_nome ?? '—'}</td>
              {!compacta && <td className="py-2 pr-3 text-chumbo-400">{l.conta_nome}{l.forma ? <span className="block text-[11px] text-chumbo-500">{FORMAS[l.forma]}</span> : null}</td>}
              <td className={cx('py-2 pr-3 text-right whitespace-nowrap tabular-nums', l.tipo === 'receita' ? 'text-emerald-300' : l.tipo === 'despesa' ? 'text-red-300' : 'text-chumbo-300')}>
                {l.tipo === 'receita' ? '+' : l.tipo === 'despesa' ? '−' : ''} {reais(l.valor)}
              </td>
              {!compacta && (
                <td className="py-2 pr-1 text-center">
                  {l.tipo !== 'transferencia' && (
                    <button onClick={() => conferir(l)} disabled={l.fechado} className="rounded p-1 text-chumbo-500 hover:text-emerald-300 disabled:opacity-40" aria-label={l.conciliado ? 'Desmarcar conferido' : 'Marcar como conferido com o extrato'} aria-pressed={!!l.conciliado}>
                      {l.conciliado ? <CheckCircle2 className="size-4 text-emerald-400" /> : <Circle className="size-4" />}
                    </button>
                  )}
                </td>
              )}
              <td className="py-2 text-right whitespace-nowrap">
                {l.fechado ? (
                  <span title="Mês fechado"><Lock className="ml-auto size-3.5 text-chumbo-600" aria-label="Mês fechado" /></span>
                ) : (
                  <button onClick={() => aoEditar(l)} className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-white" aria-label={`Editar lançamento de ${dataBR(l.data)}`}>
                    <Pencil className="size-3.5" />
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Lancamentos({ aoEditar }: { aoEditar: (l: Lancamento) => void }) {
  const [mes, setMes] = useState(mesAtual());
  const [tipo, setTipo] = useState('');
  const [conta, setConta] = useState('');
  const [categoria, setCategoria] = useState('');
  const [busca, setBusca] = useState('');
  const [conferido, setConferido] = useState('');
  const { dados: contas } = useDados<Conta[]>('/tesouraria/contas');
  const { dados: cats } = useDados<{ categorias: Categoria[] }>('/tesouraria/categorias');
  const q = new URLSearchParams();
  if (mes) {
    q.set('de', `${mes}-01`);
    q.set('ate', `${mes}-31`);
  }
  if (tipo) q.set('tipo', tipo);
  if (conta) q.set('conta', conta);
  if (categoria) q.set('categoria', categoria);
  if (busca.trim()) q.set('busca', busca.trim());
  if (conferido) q.set('conciliado', conferido);
  q.set('limite', '2000');
  const { dados, erro, recarregar } = useDados<{ lancamentos: Lancamento[]; total: number; receitas: number; despesas: number; limite: number }>(`/tesouraria/lancamentos?${q}`);

  const exportar = async () => {
    if (!dados) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const linhas = [
      ['Data', 'Tipo', 'Valor', 'Conta', 'Conta destino', 'Categoria', 'Descrição', 'Contribuinte', 'Forma', 'Documento', 'Conferido'].map(esc).join(';'),
      ...dados.lancamentos.map((l) =>
        [dataBR(l.data), l.tipo, paraCampo(l.valor), l.conta_nome, l.conta_destino_nome, l.categoria_nome, l.descricao, l.pessoa_nome, l.forma ? FORMAS[l.forma] : '', l.documento, l.conciliado ? 'sim' : 'não'].map(esc).join(';'),
      ),
    ];
    await salvarArquivoTexto(`Tesouraria - lancamentos ${mes || 'todos'}.csv`, `﻿${linhas.join('\r\n')}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Mês" className="w-44"><Entrada type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></Campo>
        <Campo rotulo="Tipo" className="w-40">
          <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option><option value="receita">Receitas</option><option value="despesa">Despesas</option><option value="transferencia">Transferências</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Conta" className="w-48">
          <Selecao value={conta} onChange={(e) => setConta(e.target.value)}>
            <option value="">Todas</option>
            {contas?.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Categoria" className="w-56">
          <Selecao value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas</option>
            {cats?.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </Campo>
        <Campo rotulo="Conferência" className="w-40">
          <Selecao value={conferido} onChange={(e) => setConferido(e.target.value)}>
            <option value="">Todos</option><option value="0">A conferir</option><option value="1">Conferidos</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Buscar" className="min-w-48 flex-1"><Entrada type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Descrição, contribuinte ou documento" /></Campo>
        <Botao variante="fantasma" onClick={exportar} disabled={!dados?.lancamentos.length}><Download className="size-4" /> Planilha (CSV)</Botao>
      </div>
      {erro && <FalhaCarga erro={erro} />}
      {!dados ? <Carregando /> : (
        <Cartao titulo={`${dados.total} lançamento(s)${mes ? ` em ${nomeMes(mes)}` : ''}`} acao={<span className="text-xs text-chumbo-400">Receitas <b className="text-emerald-300">{reais(dados.receitas)}</b> · Despesas <b className="text-red-300">{reais(dados.despesas)}</b></span>}>
          {dados.lancamentos.length ? <TabelaLancamentos linhas={dados.lancamentos} aoEditar={aoEditar} aoMudar={recarregar} /> : <Vazio titulo="Nada encontrado" texto="Mude os filtros ou registre um lançamento." />}
        </Cartao>
      )}
    </div>
  );
}

// ---------------- Diálogo de lançamento ----------------
interface PessoaBusca { id: number; nome: string }

function DialogoLancamento({ inicial, aoFechar, aoSalvar }: { inicial: Partial<Lancamento> | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const { dados: contas } = useDados<Conta[]>(inicial ? '/tesouraria/contas' : null, [inicial]);
  const { dados: cats } = useDados<{ categorias: Categoria[] }>(inicial ? '/tesouraria/categorias' : null, [inicial]);
  const [f, setF] = useState<Partial<Lancamento>>({});
  const [valor, setValor] = useState('');
  const [buscaPessoa, setBuscaPessoa] = useState('');
  const [achados, setAchados] = useState<PessoaBusca[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [apagar, setApagar] = useState(false);

  useEffect(() => {
    if (!inicial) return;
    setF({ data: hoje(), forma: inicial.tipo === 'despesa' ? 'pix' : 'dinheiro', conciliado: 0, ...inicial });
    setValor(inicial.valor ? paraCampo(inicial.valor) : '');
    setBuscaPessoa('');
    setApagar(false);
  }, [inicial]);
  useEffect(() => {
    if (!f.conta_id && contas?.length) setF((x) => ({ ...x, conta_id: contas.find((c) => c.ativa)?.id }));
  }, [contas, f.conta_id]);
  useEffect(() => {
    const t = buscaPessoa.trim();
    if (t.length < 2) return setAchados([]);
    const h = setTimeout(() => {
      api.get<PessoaBusca[] | { membros: PessoaBusca[] }>(`/membros?busca=${encodeURIComponent(t)}`)
        .then((r) => setAchados((Array.isArray(r) ? r : r.membros).slice(0, 8)))
        .catch(() => setAchados([]));
    }, 200);
    return () => clearTimeout(h);
  }, [buscaPessoa]);

  if (!inicial) return null;
  const tipo = f.tipo ?? 'receita';
  const categorias = (cats?.categorias ?? []).filter((c) => c.tipo === tipo && (c.ativa || c.id === f.categoria_id));
  const cat = categorias.find((c) => c.id === f.categoria_id);
  const set = <K extends keyof Lancamento>(k: K, v: Lancamento[K] | null | undefined) => setF((x) => ({ ...x, [k]: v }));

  const salvar = async () => {
    const centavos = deCampo(valor);
    if (!centavos || centavos <= 0) return toast('erro', 'Informe um valor maior que zero.');
    setOcupado(true);
    try {
      const corpo = { ...f, tipo, valor: centavos };
      if (f.id) await api.put(`/tesouraria/lancamentos/${f.id}`, corpo);
      else await api.post('/tesouraria/lancamentos', corpo);
      toast('ok', f.id ? 'Lançamento atualizado.' : 'Lançamento registrado.');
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
      await api.del(`/tesouraria/lancamentos/${f.id}`);
      toast('ok', 'Lançamento excluído.');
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
      titulo={f.id ? 'Editar lançamento' : { receita: 'Nova receita', despesa: 'Nova despesa', transferencia: 'Transferência entre contas' }[tipo]}
      largura="max-w-2xl"
      rodape={
        <>
          {f.id && (apagar ? <Botao variante="perigo" onClick={remover} className="mr-auto">Confirmar exclusão</Botao> : <Botao variante="fantasma" onClick={() => setApagar(true)} className="mr-auto"><Trash2 className="size-4" /> Excluir</Botao>)}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={ocupado} onClick={salvar}>Salvar</Botao>
        </>
      }
    >
      <form className="grid grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        {!f.id && (
          <div className="col-span-2 flex gap-1 rounded-md border border-carvao-700 bg-carvao-900 p-1" role="radiogroup" aria-label="Tipo de lançamento">
            {(['receita', 'despesa', 'transferencia'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setF((x) => ({ ...x, tipo: t, categoria_id: null }))}
                className={cx('flex-1 rounded px-3 py-1.5 text-sm transition-colors', tipo === t ? 'bg-carvao-700 text-white' : 'text-chumbo-400 hover:text-chumbo-200')}>
                {{ receita: 'Receita', despesa: 'Despesa', transferencia: 'Transferência' }[t]}
              </button>
            ))}
          </div>
        )}
        <Campo rotulo="Data" obrigatorio><Entrada type="date" value={f.data ?? ''} onChange={(e) => set('data', e.target.value)} /></Campo>
        <Campo rotulo="Valor (R$)" obrigatorio><Entrada inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" className="text-right tabular-nums" autoFocus /></Campo>
        <Campo rotulo={tipo === 'transferencia' ? 'Sai da conta' : tipo === 'receita' ? 'Entra na conta' : 'Sai da conta'} obrigatorio>
          <Selecao value={f.conta_id ?? ''} onChange={(e) => set('conta_id', Number(e.target.value))}>
            {contas?.filter((c) => c.ativa || c.id === f.conta_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        </Campo>
        {tipo === 'transferencia' ? (
          <Campo rotulo="Entra na conta" obrigatorio>
            <Selecao value={f.conta_destino_id ?? ''} onChange={(e) => set('conta_destino_id', Number(e.target.value) || null)}>
              <option value="">Escolha…</option>
              {contas?.filter((c) => (c.ativa || c.id === f.conta_destino_id) && c.id !== f.conta_id).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Selecao>
          </Campo>
        ) : (
          <Campo rotulo="Categoria" obrigatorio>
            <Selecao value={f.categoria_id ?? ''} onChange={(e) => set('categoria_id', Number(e.target.value) || null)}>
              <option value="">Escolha…</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Selecao>
          </Campo>
        )}
        {tipo === 'receita' && (
          <div className="col-span-2">
            <Campo rotulo={cat?.contribuicao ? 'Contribuinte' : 'Contribuinte (opcional)'} dica="Busque no rol; se não for do rol, digite o nome. Fica só na tesouraria.">
              {f.pessoa_id ? (
                <div className="flex h-9 items-center justify-between rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-sm text-chumbo-200">
                  {f.pessoa_nome}
                  <button type="button" className="text-xs text-ouro-400" onClick={() => setF((x) => ({ ...x, pessoa_id: null, pessoa_nome: null }))}>trocar</button>
                </div>
              ) : (
                <div className="relative">
                  <Entrada value={buscaPessoa || f.pessoa_nome || ''} onChange={(e) => { setBuscaPessoa(e.target.value); set('pessoa_nome', e.target.value || null); }} placeholder="Nome do contribuinte" autoComplete="off" />
                  {!!achados.length && (
                    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-chumbo-600 bg-carvao-800 shadow-xl" role="listbox">
                      {achados.map((p) => (
                        <li key={p.id}>
                          <button type="button" role="option" aria-selected={false} className="w-full px-3 py-2 text-left text-sm text-chumbo-200 hover:bg-carvao-700" onClick={() => { setF((x) => ({ ...x, pessoa_id: p.id, pessoa_nome: p.nome })); setBuscaPessoa(''); setAchados([]); }}>
                            {p.nome}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </Campo>
          </div>
        )}
        {tipo !== 'transferencia' && (
          <Campo rotulo="Forma">
            <Selecao value={f.forma ?? ''} onChange={(e) => set('forma', e.target.value || null)}>
              <option value="">—</option>
              {Object.entries(FORMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Selecao>
          </Campo>
        )}
        <Campo rotulo="Documento" dica="Recibo, nota fiscal, comprovante"><Entrada value={f.documento ?? ''} onChange={(e) => set('documento', e.target.value)} /></Campo>
        <Campo rotulo="Descrição" className="col-span-2"><Entrada value={f.descricao ?? ''} onChange={(e) => set('descricao', e.target.value)} placeholder={tipo === 'despesa' ? 'Ex.: Conta de energia de março' : 'Ex.: Ofertas do culto de domingo'} /></Campo>
        {tipo !== 'transferencia' && <div className="col-span-2"><Caixa rotulo="Conferido com o extrato bancário" checked={!!f.conciliado} onChange={(v) => set('conciliado', v ? 1 : 0)} /></div>}
        <button type="submit" hidden />
      </form>
    </Dialogo>
  );
}

// ---------------- Balancete ----------------
interface BalanceteDados {
  mes: string; fechado: boolean; contas: { id: number; nome: string; anterior: number; final: number }[]; saldoAnterior: number; saldoFinal: number;
  receitas: { id: number; nome: string; total: number; n: number }[]; despesas: { id: number; nome: string; total: number; n: number }[];
  totalReceitas: number; totalDespesas: number; transferencias: Lancamento[];
}

function Balancete() {
  const toast = useToast();
  const [mes, setMes] = useState(mesAtual());
  const { dados: b, erro, recarregar } = useDados<BalanceteDados>(`/tesouraria/balancete?mes=${mes}`);
  const alternar = async () => {
    try {
      if (b?.fechado) await api.del(`/tesouraria/fechamentos/${mes}`);
      else await api.post('/tesouraria/fechamentos', { mes });
      toast('ok', b?.fechado ? 'Mês reaberto para alterações.' : 'Mês fechado: os lançamentos dele ficam travados.');
      recarregar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Mês" className="w-44"><Entrada type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></Campo>
        {b && <Selo tom={b.fechado ? 'ok' : 'neutro'} className="mb-2">{b.fechado ? 'mês fechado' : 'mês aberto'}</Selo>}
        <div className="ml-auto flex gap-2">
          <Botao onClick={alternar}>{b?.fechado ? <><LockOpen className="size-4" /> Reabrir o mês</> : <><Lock className="size-4" /> Fechar o mês</>}</Botao>
          <Link to={`/imprimir/balancete/${mes}`}><Botao variante="primario"><Printer className="size-4" /> Imprimir / PDF</Botao></Link>
        </div>
      </div>
      {erro && <FalhaCarga erro={erro} />}
      {!b ? <Carregando /> : <QuadroBalancete b={b} />}
    </div>
  );
}

export function QuadroBalancete({ b, impresso }: { b: BalanceteDados; impresso?: boolean }) {
  const linha = impresso ? '' : 'border-b border-carvao-700/70';
  const celula = impresso ? '' : 'py-1.5';
  const Tabela = ({ titulo, itens, total }: { titulo: string; itens: { id: number; nome: string; total: number }[]; total: number }) => (
    <table className={impresso ? '' : 'w-full text-sm'}>
      <caption className={impresso ? 'sr-only' : 'mb-2 text-left text-xs font-semibold tracking-wider text-chumbo-400 uppercase'}>{titulo}</caption>
      <tbody>
        {itens.map((i) => <tr key={i.id} className={linha}><td className={celula}>{i.nome}</td><td className={cx(celula, 'num text-right tabular-nums')}>{reais(i.total)}</td></tr>)}
        {!itens.length && <tr><td className={cx(celula, 'text-chumbo-500')} colSpan={2}>Nenhum lançamento.</td></tr>}
        <tr className="font-semibold"><td className={celula}>Total</td><td className={cx(celula, 'num text-right tabular-nums')}>{reais(total)}</td></tr>
      </tbody>
    </table>
  );
  if (impresso) {
    return (
      <>
        <h2>Receitas</h2><Tabela titulo="Receitas" itens={b.receitas} total={b.totalReceitas} />
        <h2>Despesas</h2><Tabela titulo="Despesas" itens={b.despesas} total={b.totalDespesas} />
        <h2>Saldos</h2>
        <table>
          <thead><tr><th>Conta</th><th className="num">Saldo anterior</th><th className="num">Saldo final</th></tr></thead>
          <tbody>
            {b.contas.map((c) => <tr key={c.id}><td>{c.nome}</td><td className="num">{reais(c.anterior)}</td><td className="num">{reais(c.final)}</td></tr>)}
            <tr style={{ fontWeight: 700 }}><td>Total</td><td className="num">{reais(b.saldoAnterior)}</td><td className="num">{reais(b.saldoFinal)}</td></tr>
          </tbody>
        </table>
        <h2>Resumo</h2>
        <table>
          <tbody>
            <tr><td>Saldo anterior</td><td className="num">{reais(b.saldoAnterior)}</td></tr>
            <tr><td>(+) Receitas do mês</td><td className="num">{reais(b.totalReceitas)}</td></tr>
            <tr><td>(−) Despesas do mês</td><td className="num">{reais(b.totalDespesas)}</td></tr>
            <tr style={{ fontWeight: 700 }}><td>Saldo para o mês seguinte</td><td className="num">{reais(b.saldoFinal)}</td></tr>
          </tbody>
        </table>
      </>
    );
  }
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Cartao titulo="Receitas"><Tabela titulo="Receitas por categoria" itens={b.receitas} total={b.totalReceitas} /></Cartao>
      <Cartao titulo="Despesas"><Tabela titulo="Despesas por categoria" itens={b.despesas} total={b.totalDespesas} /></Cartao>
      <Cartao titulo="Saldos">
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-chumbo-400">Saldo anterior</dt><dd className="tabular-nums">{reais(b.saldoAnterior)}</dd></div>
          <div className="flex justify-between"><dt className="text-chumbo-400">(+) Receitas</dt><dd className="text-emerald-300 tabular-nums">{reais(b.totalReceitas)}</dd></div>
          <div className="flex justify-between"><dt className="text-chumbo-400">(−) Despesas</dt><dd className="text-red-300 tabular-nums">{reais(b.totalDespesas)}</dd></div>
          <div className="flex justify-between border-t border-carvao-700 pt-1.5 font-semibold"><dt>Saldo final</dt><dd className="tabular-nums">{reais(b.saldoFinal)}</dd></div>
        </dl>
        <ul className="mt-4 space-y-1 border-t border-carvao-700 pt-3 text-xs">
          {b.contas.map((c) => <li key={c.id} className="flex justify-between text-chumbo-400"><span>{c.nome}</span><span className="tabular-nums">{reais(c.final)}</span></li>)}
        </ul>
      </Cartao>
    </div>
  );
}

// ---------------- Ano ----------------
interface AnualDados { ano: number; categorias: { id: number; nome: string; tipo: string; grupo: string; meses: number[]; total: number }[]; saldoInicial: number; saldoFinal: number; receitas: number; despesas: number }

function Anual() {
  const toast = useToast();
  const { recarregar: recarregarApp } = useApp();
  const [ano, setAno] = useState(new Date().getFullYear());
  const { dados: a, erro } = useDados<AnualDados>(`/tesouraria/anual?ano=${ano}`);
  const [confirmar, setConfirmar] = useState(false);
  const usarNoRelatorio = async () => {
    try {
      const { valores } = await api.get<{ valores: Record<string, number> }>(`/tesouraria/relatorio-presbiterio?ano=${ano}`);
      await api.put(`/relatorio-anual/${ano}`, { valores });
      setConfirmar(false);
      recarregarApp();
      toast('ok', `Movimento financeiro do relatório ao Presbitério de ${ano} preenchido com a tesouraria.`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Ano" className="w-28"><Entrada type="number" value={ano} onChange={(e) => setAno(Number(e.target.value) || ano)} /></Campo>
        <div className="ml-auto flex gap-2">
          <Botao onClick={() => setConfirmar(true)}><ClipboardList className="size-4" /> Usar no Relatório ao Presbitério</Botao>
          <Link to={`/imprimir/tesouraria-anual/${ano}`}><Botao variante="primario"><Printer className="size-4" /> Imprimir / PDF</Botao></Link>
        </div>
      </div>
      {erro && <FalhaCarga erro={erro} />}
      {!a ? <Carregando /> : (
        <Cartao titulo={`Movimento de ${a.ano}`} subtitulo={`Saldo inicial ${reais(a.saldoInicial)} · receitas ${reais(a.receitas)} · despesas ${reais(a.despesas)} · saldo final ${reais(a.saldoFinal)}`}>
          <QuadroAnual a={a} />
        </Cartao>
      )}
      <Dialogo aberto={confirmar} aoFechar={() => setConfirmar(false)} titulo="Preencher o relatório" subtitulo={`Relatório anual da igreja, ${ano}: movimento financeiro`}
        rodape={<><Botao variante="fantasma" onClick={() => setConfirmar(false)}>Cancelar</Botao><Botao variante="primario" onClick={usarNoRelatorio}>Preencher</Botao></>}>
        <p className="text-sm text-chumbo-300">As receitas, as despesas e os saldos do relatório serão substituídos pelos totais da tesouraria em {ano}, somados pela linha do relatório escolhida em cada categoria. Os demais campos do relatório não mudam.</p>
      </Dialogo>
    </div>
  );
}

export function QuadroAnual({ a, impresso }: { a: AnualDados; impresso?: boolean }) {
  const bloco = (tipo: 'receita' | 'despesa') => {
    const cats = a.categorias.filter((c) => c.tipo === tipo);
    const porMes = Array.from({ length: 12 }, (_, i) => cats.reduce((s, c) => s + c.meses[i], 0));
    return (
      <>
        <tr className={impresso ? '' : 'bg-carvao-900/60'}><th colSpan={14} scope="colgroup" className={impresso ? '' : 'py-1.5 text-left text-xs tracking-wider text-chumbo-400 uppercase'}>{tipo === 'receita' ? 'Receitas' : 'Despesas'}</th></tr>
        {cats.map((c) => (
          <tr key={c.id} className={impresso ? '' : 'border-b border-carvao-700/60'}>
            <th scope="row" className={impresso ? '' : 'py-1 pr-2 text-left font-normal text-chumbo-300'}>{c.nome}</th>
            {c.meses.map((v, i) => <td key={i} className={cx('num text-right tabular-nums', !impresso && 'px-1 text-chumbo-400')}>{v ? (v / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : ''}</td>)}
            <td className={cx('num text-right font-semibold tabular-nums', !impresso && 'pl-2')}>{reais(c.total)}</td>
          </tr>
        ))}
        <tr className="font-semibold">
          <th scope="row" className={impresso ? '' : 'py-1 text-left'}>Total</th>
          {porMes.map((v, i) => <td key={i} className={cx('num text-right tabular-nums', !impresso && 'px-1')}>{v ? (v / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : ''}</td>)}
          <td className="num text-right tabular-nums">{reais(cats.reduce((s, c) => s + c.total, 0))}</td>
        </tr>
      </>
    );
  };
  return (
    <div className={impresso ? '' : 'overflow-x-auto'}>
      <table className={impresso ? '' : 'w-full text-xs'}>
        <thead>
          <tr className={impresso ? '' : 'text-chumbo-500'}>
            <th scope="col" className={impresso ? '' : 'text-left font-medium'}>Categoria (R$)</th>
            {MESES.map((m) => <th key={m} scope="col" className={cx('num', !impresso && 'px-1 text-right font-medium')}>{m.slice(0, 3)}</th>)}
            <th scope="col" className={cx('num', !impresso && 'pl-2 text-right font-medium')}>Ano</th>
          </tr>
        </thead>
        <tbody>
          {bloco('receita')}
          {bloco('despesa')}
        </tbody>
      </table>
    </div>
  );
}

// ---------------- Contribuições ----------------
interface ContribDados { ano: number; total: number; pessoas: { chave: string; pessoa_id: number | null; nome: string; total: number; n: number; categorias: { nome: string; total: number; n: number }[] }[] }

function Contribuicoes() {
  const [ano, setAno] = useState(new Date().getFullYear());
  const [busca, setBusca] = useState('');
  const { dados: c, erro } = useDados<ContribDados>(`/tesouraria/contribuicoes?ano=${ano}`);
  const lista = useMemo(() => (c?.pessoas ?? []).filter((p) => !busca || p.nome?.toLowerCase().includes(busca.toLowerCase())), [c, busca]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-chumbo-400">Dízimos e ofertas com contribuinte identificado. Informação sigilosa: só aparece com a tesouraria aberta.</p>
      <div className="flex flex-wrap items-end gap-3">
        <Campo rotulo="Ano" className="w-28"><Entrada type="number" value={ano} onChange={(e) => setAno(Number(e.target.value) || ano)} /></Campo>
        <Campo rotulo="Buscar" className="w-72"><Entrada type="search" value={busca} onChange={(e) => setBusca(e.target.value)} /></Campo>
      </div>
      {erro && <FalhaCarga erro={erro} />}
      {!c ? <Carregando /> : (
        <Cartao titulo={`${c.pessoas.length} contribuinte(s) em ${c.ano}`} acao={<span className="text-xs text-chumbo-400">Total {reais(c.total)}</span>}>
          {lista.length ? (
            <ul className="divide-y divide-carvao-700">
              {lista.map((p) => (
                <li key={p.chave} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-chumbo-200">{p.nome}{!p.pessoa_id && <span className="text-xs text-chumbo-500"> (fora do rol)</span>}</p>
                    <p className="text-[11px] text-chumbo-500">{p.categorias.map((x) => `${x.nome}: ${reais(x.total)}`).join(' · ')}</p>
                  </div>
                  <span className="tabular-nums text-chumbo-100">{reais(p.total)}</span>
                  {p.pessoa_id && <Link to={`/imprimir/contribuicoes/${c.ano}/${p.pessoa_id}`} className="rounded p-1.5 text-chumbo-500 hover:bg-carvao-700 hover:text-white" aria-label={`Comprovante de contribuições de ${p.nome}`} title="Comprovante de contribuições"><Printer className="size-4" /></Link>}
                </li>
              ))}
            </ul>
          ) : <Vazio titulo="Nenhuma contribuição identificada" texto="Ao lançar dízimos e ofertas, informe o contribuinte para que apareçam aqui." />}
        </Cartao>
      )}
    </div>
  );
}

// ---------------- Contas e categorias ----------------
const GRUPOS_ROTULO: Record<string, string> = {
  rec_dizimos: 'Dízimos', rec_ofertas: 'Ofertas', rec_missionarias: 'Ofertas missionárias', rec_especificas: 'Ofertas específicas', rec_financeiras: 'Receitas financeiras',
  rec_emprestimos: 'Empréstimos IPB / JPEF', rec_parcerias: 'Parcerias', rec_outras: 'Outras receitas',
  desp_patrimonio: 'Patrimônio', desp_causas_locais: 'Causas locais', desp_evangelismo: 'Evangelismo local', desp_missoes: 'Missões', desp_social: 'Ação social', desp_sustento: 'Sustento pastoral',
  desp_verba_presbiterial: 'Verba presbiterial', desp_dizimo_sc: 'Dízimo ao Supremo Concílio', desp_emprestimos: 'Empréstimos IPB / JPEF', desp_outras: 'Outras despesas',
};

function ContasCategorias() {
  const toast = useToast();
  const { dados: contas, recarregar: rc } = useDados<Conta[]>('/tesouraria/contas');
  const { dados: cats, recarregar: rcat } = useDados<{ categorias: Categoria[] }>('/tesouraria/categorias');
  const [conta, setConta] = useState<Partial<Conta> | null>(null);
  const [saldo, setSaldo] = useState('');
  const [categoria, setCategoria] = useState<Partial<Categoria> | null>(null);
  const salvarConta = async () => {
    try {
      const corpo = { ...conta, saldo_inicial: deCampo(saldo) ?? 0 };
      if (conta?.id) await api.put(`/tesouraria/contas/${conta.id}`, corpo);
      else await api.post('/tesouraria/contas', corpo);
      setConta(null);
      rc();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const removerConta = async (c: Conta) => {
    try {
      const r = await api.del<{ desativada?: boolean }>(`/tesouraria/contas/${c.id}`);
      toast('ok', r.desativada ? 'A conta tem lançamentos: foi desativada (o histórico continua).' : 'Conta removida.');
      rc();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const salvarCategoria = async () => {
    try {
      if (categoria?.id) await api.put(`/tesouraria/categorias/${categoria.id}`, categoria);
      else await api.post('/tesouraria/categorias', categoria);
      setCategoria(null);
      rcat();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const removerCategoria = async (c: Categoria) => {
    try {
      const r = await api.del<{ desativada?: boolean }>(`/tesouraria/categorias/${c.id}`);
      toast('ok', r.desativada ? 'A categoria tem lançamentos: foi desativada.' : 'Categoria removida.');
      rcat();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Cartao titulo={<span className="flex items-center gap-2"><Landmark className="size-4 text-ouro-500" aria-hidden /> Contas</span>} acao={<Botao tamanho="sm" onClick={() => { setConta({ tipo: 'banco', ativa: 1 }); setSaldo(''); }}><Plus className="size-3.5" /> Conta</Botao>}>
        <ul className="divide-y divide-carvao-700">
          {contas?.map((c) => (
            <li key={c.id} className={cx('flex items-center gap-3 py-2.5 text-sm', !c.ativa && 'opacity-50')}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-chumbo-200">{c.nome}{!c.ativa && ' (desativada)'}</p>
                <p className="text-[11px] text-chumbo-500">{TIPOS_CONTA[c.tipo]}{c.banco ? ` · ${c.banco}` : ''}{c.agencia ? ` ag. ${c.agencia}` : ''}{c.numero ? ` c/c ${c.numero}` : ''} · saldo inicial {reais(c.saldo_inicial)}</p>
              </div>
              <span className="whitespace-nowrap tabular-nums">{reais(c.saldo)}</span>
              <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-white" aria-label={`Editar a conta ${c.nome}`} onClick={() => { setConta(c); setSaldo(paraCampo(c.saldo_inicial)); }}><Pencil className="size-3.5" /></button>
              {!!c.ativa && <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-red-300" aria-label={`Remover a conta ${c.nome}`} onClick={() => removerConta(c)}><Trash2 className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
      </Cartao>
      <Cartao titulo="Categorias" subtitulo="Cada categoria entra numa linha do movimento financeiro do relatório ao Presbitério." acao={<Botao tamanho="sm" onClick={() => setCategoria({ tipo: 'receita', grupo: 'rec_dizimos', contribuicao: 0, ativa: 1 })}><Plus className="size-3.5" /> Categoria</Botao>}>
        {(['receita', 'despesa'] as const).map((t) => (
          <div key={t} className="mb-4">
            <p className="rotulo-secao mb-1.5">{t === 'receita' ? 'Receitas' : 'Despesas'}</p>
            <ul className="divide-y divide-carvao-700/70">
              {cats?.categorias.filter((c) => c.tipo === t).map((c) => (
                <li key={c.id} className={cx('flex items-center gap-2 py-1.5 text-sm', !c.ativa && 'opacity-50')}>
                  <span className="min-w-0 flex-1 truncate text-chumbo-200">{c.nome}</span>
                  <span className="hidden text-[11px] text-chumbo-500 sm:inline">{GRUPOS_ROTULO[c.grupo]}</span>
                  <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-white" aria-label={`Editar a categoria ${c.nome}`} onClick={() => setCategoria(c)}><Pencil className="size-3.5" /></button>
                  {!!c.ativa && <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-red-300" aria-label={`Remover a categoria ${c.nome}`} onClick={() => removerCategoria(c)}><Trash2 className="size-3.5" /></button>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Cartao>

      <Dialogo aberto={!!conta} aoFechar={() => setConta(null)} titulo={conta?.id ? 'Editar conta' : 'Nova conta'}
        rodape={<><Botao variante="fantasma" onClick={() => setConta(null)}>Cancelar</Botao><Botao variante="primario" onClick={salvarConta}>Salvar</Botao></>}>
        {conta && (
          <div className="grid grid-cols-2 gap-4">
            <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada value={conta.nome ?? ''} onChange={(e) => setConta({ ...conta, nome: e.target.value })} placeholder="Ex.: Banco do Brasil — conta corrente" /></Campo>
            <Campo rotulo="Tipo"><Selecao value={conta.tipo} onChange={(e) => setConta({ ...conta, tipo: e.target.value as Conta['tipo'] })}>{Object.entries(TIPOS_CONTA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Selecao></Campo>
            <Campo rotulo="Banco"><Entrada value={conta.banco ?? ''} onChange={(e) => setConta({ ...conta, banco: e.target.value })} /></Campo>
            <Campo rotulo="Agência"><Entrada value={conta.agencia ?? ''} onChange={(e) => setConta({ ...conta, agencia: e.target.value })} /></Campo>
            <Campo rotulo="Número da conta"><Entrada value={conta.numero ?? ''} onChange={(e) => setConta({ ...conta, numero: e.target.value })} /></Campo>
            <Campo rotulo="Saldo inicial (R$)" dica="Saldo antes do primeiro lançamento registrado no Rol."><Entrada inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} className="text-right" /></Campo>
            <Campo rotulo="Data do saldo inicial"><Entrada type="date" value={conta.data_saldo_inicial ?? ''} onChange={(e) => setConta({ ...conta, data_saldo_inicial: e.target.value })} /></Campo>
            {conta.id && <div className="col-span-2"><Caixa rotulo="Conta ativa" checked={!!conta.ativa} onChange={(v) => setConta({ ...conta, ativa: v ? 1 : 0 })} /></div>}
          </div>
        )}
      </Dialogo>

      <Dialogo aberto={!!categoria} aoFechar={() => setCategoria(null)} titulo={categoria?.id ? 'Editar categoria' : 'Nova categoria'}
        rodape={<><Botao variante="fantasma" onClick={() => setCategoria(null)}>Cancelar</Botao><Botao variante="primario" onClick={salvarCategoria}>Salvar</Botao></>}>
        {categoria && (
          <div className="grid grid-cols-2 gap-4">
            <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada value={categoria.nome ?? ''} onChange={(e) => setCategoria({ ...categoria, nome: e.target.value })} /></Campo>
            <Campo rotulo="Tipo">
              <Selecao value={categoria.tipo} disabled={!!categoria.usos} onChange={(e) => { const tipo = e.target.value as Categoria['tipo']; setCategoria({ ...categoria, tipo, grupo: tipo === 'receita' ? 'rec_dizimos' : 'desp_causas_locais' }); }}>
                <option value="receita">Receita</option><option value="despesa">Despesa</option>
              </Selecao>
            </Campo>
            <Campo rotulo="Linha no Relatório ao Presbitério">
              <Selecao value={categoria.grupo} onChange={(e) => setCategoria({ ...categoria, grupo: e.target.value })}>
                {Object.entries(GRUPOS_ROTULO).filter(([k]) => k.startsWith(categoria.tipo === 'receita' ? 'rec_' : 'desp_')).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Selecao>
            </Campo>
            {categoria.tipo === 'receita' && <div className="col-span-2"><Caixa rotulo="Contribuição pessoal (pede o contribuinte)" dica="Dízimos e ofertas de pessoas: aparecem em Contribuições e no comprovante anual." checked={!!categoria.contribuicao} onChange={(v) => setCategoria({ ...categoria, contribuicao: v ? 1 : 0 })} /></div>}
            {categoria.id && <div className="col-span-2"><Caixa rotulo="Categoria ativa" checked={!!categoria.ativa} onChange={(v) => setCategoria({ ...categoria, ativa: v ? 1 : 0 })} /></div>}
          </div>
        )}
      </Dialogo>
    </div>
  );
}
