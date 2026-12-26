// Atividades semanais da igreja: data, horário, tema e quantidade de pessoas.

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, CalendarCheck, Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, diaSemana, hoje } from '../lib/formato';
import { Confirmar } from '../components/Confirmar';
import { Botao, Cabecalho, Caixa, Campo, Carregando, Cartao, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio } from '../components/ui';

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

interface Atividade {
  id: number;
  nome: string;
  categoria: string;
  dia_semana: number | null;
  hora: string | null;
  ativa: boolean;
  registros: number;
  ultimo: { data: string; quantidade: number } | null;
  falta: string | null;
}
interface Lista {
  categorias: Record<string, string>;
  atos: { id: string; rotulo: string }[];
  pastores: { id: number; nome: string }[];
  atividades: Atividade[];
}
interface Registro {
  id: number;
  atividade_id: number;
  atividade: string;
  data: string;
  hora: string | null;
  tema: string | null;
  quantidade: number;
  ato_id: number | null;
  ato: string | null;
  oficio_id: number | null;
}

const PADRAO = [
  { nome: 'Culto de domingo', categoria: 'culto', dia_semana: 0, hora: '19:00' },
  { nome: 'Reunião de oração', categoria: 'oracao', dia_semana: 3, hora: '19:30' },
  { nome: 'Estudo bíblico', categoria: 'estudo', dia_semana: 5, hora: '19:30' },
];

export function Atividades() {
  const toast = useToast();
  const { dados, erro, recarregar } = useDados<Lista>('/atividades');
  const [gerir, setGerir] = useState(false);
  const [editar, setEditar] = useState<Partial<Atividade> | null>(null);
  const [reg, setReg] = useState<Partial<Registro> | null>(null);
  const ano = Number(hoje().slice(0, 4));
  const [anoLista, setAnoLista] = useState(ano);
  const [so, setSo] = useState('');
  const { dados: registros, recarregar: recarregarReg } = useDados<Registro[]>(`/atividades/registros?de=${anoLista}-01-01&ate=${anoLista}-12-31${so ? `&atividade=${so}` : ''}`);
  const [limite, setLimite] = useState(20);
  const [excluir, setExcluir] = useState<Registro | null>(null);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!dados) return <Carregando />;
  const atualizar = () => {
    recarregar();
    recarregarReg();
  };
  const ativas = dados.atividades.filter((a) => a.ativa);
  const pendentes = ativas.filter((a) => a.falta);
  const criarPadrao = async () => {
    await api.post('/atividades', { atividades: PADRAO });
    toast('ok', 'Atividades criadas. Ajuste o dia e o horário de cada uma.');
    recarregar();
    setGerir(true);
  };

  return (
    <>
      <Cabecalho
        sobretitulo="Vida da igreja"
        titulo="Atividades"
        subtitulo="Cultos, reuniões e estudos da semana: o tema de cada um e quantas pessoas vieram."
        acoes={
          <>
            <Link to="/estatisticas?aba=atividades"><Botao><BarChart3 className="size-4" /> Estatísticas</Botao></Link>
            {!!dados.atividades.length && <Botao onClick={() => setGerir(true)}><Settings2 className="size-4" /> Dias e horários</Botao>}
          </>
        }
      />
      {!dados.atividades.length ? (
        <Cartao>
          <Vazio
            icone={<CalendarCheck className="size-8" />}
            titulo="Nenhuma atividade ainda"
            texto="Cadastre uma vez o que a igreja faz toda semana. Depois, registrar é só escolher, escrever o tema e a quantidade."
            acao={<div className="flex gap-2"><Botao onClick={() => setEditar({ ativa: true, categoria: 'culto' })}><Plus className="size-4" /> Criar uma atividade</Botao><Botao variante="primario" onClick={criarPadrao}>Começar com culto, oração e estudo</Botao></div>}
          />
        </Cartao>
      ) : (
        <div className="space-y-6">
          {!ativas.length ? <Cartao><p className="text-sm text-chumbo-400">Todas as atividades estão desativadas. Reative em “Dias e horários”.</p></Cartao> : (
            <FormRegistro key={`${reg?.id ?? ''}-${reg?.atividade_id ?? ''}-${reg?.data ?? ''}-${dados.atividades.map((a) => a.registros).join()}`} inicial={reg} lista={dados} pendentes={pendentes} aoEscolher={setReg} aoSalvar={() => { setReg(null); atualizar(); }} />
          )}
          <Cartao
            titulo="Registros"
            acao={
              <div className="flex gap-3">
                <Selecao aria-label="Atividade" className="w-52" value={so} onChange={(e) => { setSo(e.target.value); setLimite(20); }}>
                  <option value="">Todas as atividades</option>
                  {dados.atividades.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </Selecao>
                <Selecao aria-label="Ano" className="w-28" value={anoLista} onChange={(e) => { setAnoLista(Number(e.target.value)); setLimite(20); }}>
                  {Array.from({ length: 10 }, (_, i) => ano - i).map((a) => <option key={a}>{a}</option>)}
                </Selecao>
              </div>
            }
          >
            {!registros?.length ? <p className="text-sm text-chumbo-400">Nada registrado em {anoLista}.</p> : (
              <>
                <ul className="-my-2 divide-y divide-carvao-700">
                  {registros.slice(0, limite).map((r) => (
                    <li key={r.id} className="flex items-center gap-4 py-2.5 text-sm">
                      <span className="w-32 shrink-0 text-chumbo-400 tabular-nums">{diaSemana(r.data)} {dataBR(r.data)}</span>
                      <span className="w-12 shrink-0 text-chumbo-400 tabular-nums">{r.hora}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-chumbo-200">{r.tema || <span className="text-chumbo-400">Sem tema</span>}</p>
                        <p className="truncate text-xs text-chumbo-400">{r.atividade}</p>
                      </div>
                      {r.ato_id && <Selo tom="ouro">nos atos pastorais</Selo>}
                      <span className="w-24 shrink-0 text-right text-chumbo-200 tabular-nums">{r.quantidade} <span className="text-xs text-chumbo-400">pessoas</span></span>
                      <span className="flex shrink-0">
                        <Botao tamanho="sm" variante="fantasma" aria-label={`Corrigir ${r.atividade} de ${dataBR(r.data)}`} onClick={() => { setReg(r); document.getElementById('conteudo')?.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil className="size-3.5" /></Botao>
                        <Botao tamanho="sm" variante="fantasma" aria-label={`Excluir ${r.atividade} de ${dataBR(r.data)}`} onClick={() => setExcluir(r)}><Trash2 className="size-3.5" /></Botao>
                      </span>
                    </li>
                  ))}
                </ul>
                {registros.length > limite && <button type="button" className="mt-4 text-xs text-ouro-400 hover:text-ouro-300" onClick={() => setLimite(9999)}>Mostrar todos ({registros.length})</button>}
              </>
            )}
          </Cartao>
        </div>
      )}

      <Dialogo aberto={gerir && !editar} aoFechar={() => setGerir(false)} titulo="Dias e horários" subtitulo="O que a igreja faz toda semana, ou de vez em quando." rodape={<Botao variante="primario" onClick={() => setEditar({ ativa: true, categoria: 'culto' })}><Plus className="size-4" /> Nova atividade</Botao>}>
        <ul className="-my-2 divide-y divide-carvao-700">
          {dados.atividades.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="text-chumbo-200">{a.nome}</p>
                <p className="text-xs text-chumbo-400">{[a.dia_semana == null ? 'Sem dia fixo' : DIAS[a.dia_semana], a.hora].filter(Boolean).join(', ')}</p>
              </div>
              {!a.ativa && <Selo>inativa</Selo>}
              <Botao tamanho="sm" variante="fantasma" onClick={() => setEditar(a)}><Pencil className="size-3.5" /> Editar</Botao>
            </li>
          ))}
        </ul>
      </Dialogo>
      <EditarAtividade a={editar} categorias={dados.categorias} aoFechar={() => setEditar(null)} aoSalvar={() => { setEditar(null); atualizar(); }} />
      <Confirmar
        aberto={!!excluir}
        titulo="Excluir este registro?"
        aoFechar={() => setExcluir(null)}
        aoConfirmar={async () => {
          await api.del(`/atividades/registros/${excluir!.id}`);
          setExcluir(null);
          setReg(null);
          toast('ok', 'Registro excluído.');
          atualizar();
        }}
      >
        {excluir?.atividade} de {dataBR(excluir?.data)}, com {excluir?.quantidade} pessoas.{excluir?.ato_id ? ' Ele sai também dos atos pastorais.' : ''}
      </Confirmar>
    </>
  );
}

function FormRegistro({ inicial, lista, pendentes, aoEscolher, aoSalvar }: { inicial: Partial<Registro> | null; lista: Lista; pendentes: Atividade[]; aoEscolher: (r: Partial<Registro> | null) => void; aoSalvar: () => void }) {
  const toast = useToast();
  const ativas = lista.atividades.filter((a) => a.ativa || a.id === inicial?.atividade_id);
  const primeira = lista.atividades.find((a) => a.id === inicial?.atividade_id) ?? pendentes[0] ?? ativas[0];
  const [f, setF] = useState({
    atividade_id: primeira.id,
    data: inicial?.data ?? primeira.falta ?? hoje(),
    hora: inicial?.id ? (inicial.hora ?? '') : (primeira.hora ?? ''),
    tema: inicial?.tema ?? '',
    quantidade: inicial?.quantidade != null ? String(inicial.quantidade) : '',
    ato: inicial?.ato ?? '',
    oficio_id: String(inicial?.oficio_id ?? lista.pastores[0]?.id ?? ''),
  });
  const [salvando, setSalvando] = useState(false);
  // Ato reclassificado na Área pastoral: não é uma das opções daqui e fica como está.
  const atoProprio = !!inicial?.ato_id && !inicial.ato;
  const mudar = (id: number) => {
    const a = lista.atividades.find((x) => x.id === id)!;
    setF({ ...f, atividade_id: id, hora: a.hora ?? '', data: inicial?.id ? f.data : (a.falta ?? f.data) });
  };
  const salvar = async () => {
    setSalvando(true);
    try {
      const corpo = { ...f, ato: atoProprio ? undefined : f.ato, oficio_id: f.oficio_id || undefined };
      if (inicial?.id) await api.put(`/atividades/registros/${inicial.id}`, corpo);
      else await api.post('/atividades/registros', corpo);
      toast('ok', 'Registrado.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Cartao titulo={inicial?.id ? 'Corrigir registro' : 'Registrar atividade'} acao={inicial?.id ? <Botao tamanho="sm" variante="fantasma" onClick={() => aoEscolher(null)}>Cancelar</Botao> : undefined}>
      {!inicial?.id && !!pendentes.length && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-chumbo-400">
          Falta registrar:
          {pendentes.map((p) => (
            <button key={p.id} type="button" onClick={() => aoEscolher({ atividade_id: p.id, data: p.falta! })} className="rounded-full border border-ouro-600/50 px-2.5 py-1 text-ouro-300 hover:bg-carvao-750">{p.nome}, {dataBR(p.falta).slice(0, 5)}</button>
          ))}
        </div>
      )}
      <form className="grid gap-4 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
        <Campo rotulo="Atividade" className="sm:col-span-3">
          <Selecao value={f.atividade_id} onChange={(e) => mudar(Number(e.target.value))}>{ativas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</Selecao>
        </Campo>
        <Campo rotulo="Data" className="sm:col-span-2" obrigatorio><Entrada type="date" max={hoje()} value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></Campo>
        <Campo rotulo="Horário"><Entrada type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></Campo>
        <Campo rotulo="Tema" className="sm:col-span-5"><Entrada value={f.tema} maxLength={200} onChange={(e) => setF({ ...f, tema: e.target.value })} placeholder="O bom pastor (Sl 23)" /></Campo>
        <Campo rotulo="Quantidade" obrigatorio><Entrada type="number" min={0} value={f.quantidade} onChange={(e) => setF({ ...f, quantidade: e.target.value })} /></Campo>
        {!!lista.pastores.length && !atoProprio && (
          <>
            <Campo rotulo="Lançar também nos atos pastorais" className="sm:col-span-3" dica="Opcional. Evita digitar o mesmo culto na Área pastoral.">
              <Selecao value={f.ato} onChange={(e) => setF({ ...f, ato: e.target.value })}>
                <option value="">Não lançar</option>
                {lista.atos.map((a) => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
              </Selecao>
            </Campo>
            {f.ato && lista.pastores.length > 1 && (
              <Campo rotulo="Pastor" className="sm:col-span-3"><Selecao value={f.oficio_id} onChange={(e) => setF({ ...f, oficio_id: e.target.value })}>{lista.pastores.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</Selecao></Campo>
            )}
          </>
        )}
        <div className="flex items-end justify-end sm:col-span-6"><Botao type="submit" variante="primario" carregando={salvando} disabled={!f.data || f.quantidade === ''}>{inicial?.id ? 'Salvar alterações' : 'Registrar'}</Botao></div>
      </form>
    </Cartao>
  );
}

function EditarAtividade({ a, categorias, aoFechar, aoSalvar }: { a: Partial<Atividade> | null; categorias: Record<string, string>; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ nome: '', categoria: 'culto', dia_semana: '0', hora: '', ativa: true });
  useEffect(() => {
    if (a) setF({ nome: a.nome ?? '', categoria: a.categoria ?? 'culto', dia_semana: a.id ? String(a.dia_semana ?? '') : '0', hora: a.hora ?? '', ativa: a.ativa !== false });
  }, [a]);
  const agir = async (fn: () => Promise<unknown>, msg: string) => {
    try {
      await fn();
      toast('ok', msg);
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Dialogo
      aberto={!!a}
      aoFechar={aoFechar}
      titulo={a?.id ? 'Editar atividade' : 'Nova atividade'}
      rodape={
        <>
          {!!a?.id && !a.registros && <Botao variante="perigo" className="mr-auto" onClick={() => agir(() => api.del(`/atividades/${a.id}`), 'Atividade excluída.')}>Excluir</Botao>}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" disabled={f.nome.trim().length < 2} onClick={() => agir(() => (a?.id ? api.put(`/atividades/${a.id}`, f) : api.post('/atividades', f)), 'Atividade salva.')}>Salvar</Botao>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Culto de domingo" /></Campo>
        <Campo rotulo="Tipo" className="col-span-2"><Selecao value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{Object.entries(categorias).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</Selecao></Campo>
        <Campo rotulo="Dia da semana">
          <Selecao value={f.dia_semana} onChange={(e) => setF({ ...f, dia_semana: e.target.value })}>
            {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            <option value="">Sem dia fixo</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Horário"><Entrada type="time" value={f.hora} onChange={(e) => setF({ ...f, hora: e.target.value })} /></Campo>
        {!!a?.id && <div className="col-span-2"><Caixa rotulo="Atividade em curso" checked={f.ativa} onChange={(v) => setF({ ...f, ativa: v })} /></div>}
      </div>
    </Dialogo>
  );
}
