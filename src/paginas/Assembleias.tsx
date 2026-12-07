import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer, Save, Scale, AlertTriangle, CheckCircle2, Users, Trash2 } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import { dataBR, dataExtenso, hoje } from '../lib/formato';
import { Abas, Botao, Cabecalho, Caixa, Campo, Cartao, Carregando, Entrada, Selo, Vazio, cx } from '../components/ui';

interface Pessoa { id: number; nome: string; idade: number | null; congregacao?: string | null; motivos?: string[]; observacoes?: string[]; ressalvas?: string[] }
interface Resultado {
  tipo: 'ordinaria' | 'extraordinaria';
  data: string;
  materias: string[];
  exigeCapacidadeCivil: boolean;
  votantes: Pessoa[];
  impedidos: Pessoa[];
  elegiveis: Record<string, { aptos: Pessoa[]; inaptos: Pessoa[] }>;
  quorum: { primeiraConvocacao: number; fracao?: string; texto: string; base: string; arroladosSede: number; editalAte?: string; segundaConvocacaoApos?: string };
  avisos: string[];
  maioria: number | null;
}
interface Registro { id: number; tipo: string; data: string; materias: string[]; presentes: number | null }
type Aba = 'votantes' | 'impedidos' | 'presbitero' | 'diacono' | 'cargo';

export function Assembleias() {
  const { catalogo, igreja } = useApp();
  const toast = useToast();
  const [tipo, setTipo] = useState<'ordinaria' | 'extraordinaria'>('extraordinaria');
  const [data, setData] = useState(hoje());
  const [materias, setMaterias] = useState<string[]>(['eleicao_presbitero']);
  const [presentes, setPresentes] = useState('');
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>('votantes');
  const { dados: registros, recarregar } = useDados<Registro[]>('/assembleias');

  useEffect(() => {
    if (!materias.length) {
      setRes(null);
      return;
    }
    const t = setTimeout(() => {
      api.post<Resultado>('/assembleias/gerar', { tipo, data, materias, presentes: presentes || undefined })
        .then((r) => { setRes(r); setErro(null); })
        .catch((e: ApiErro) => setErro(e.message));
    }, 150);
    return () => clearTimeout(t);
  }, [tipo, data, materias, presentes]);

  const alternar = (m: string) => setMaterias((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
  const mudarTipo = (t: 'ordinaria' | 'extraordinaria') => {
    setTipo(t);
    setMaterias(t === 'ordinaria' ? ['relatorios', 'secretario_atas'] : ['eleicao_presbitero']);
    setAba('votantes');
  };
  const salvar = async () => {
    try {
      await api.post('/assembleias', { tipo, data, materias, presentes: presentes || undefined });
      toast('ok', 'Registro da assembleia salvo com a lista gerada.');
      recarregar();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };
  const remover = async (id: number) => {
    if (!confirm('Excluir este registro de assembleia?')) return;
    await api.del(`/assembleias/${id}`);
    recarregar();
  };

  const materiasDoTipo = Object.entries(catalogo?.materias ?? {});
  const atingiuQuorum = res && presentes ? Number(presentes) >= res.quorum.primeiraConvocacao : null;
  const abas: { id: Aba; rotulo: string; n?: number }[] = res
    ? [
        { id: 'votantes', rotulo: 'Votantes', n: res.votantes.length },
        { id: 'impedidos', rotulo: 'Não aptos', n: res.impedidos.length },
        ...(res.elegiveis.presbitero ? [{ id: 'presbitero' as Aba, rotulo: 'Elegíveis: presbítero', n: res.elegiveis.presbitero.aptos.length }] : []),
        ...(res.elegiveis.diacono ? [{ id: 'diacono' as Aba, rotulo: 'Elegíveis: diácono', n: res.elegiveis.diacono.aptos.length }] : []),
        ...(res.elegiveis.cargo ? [{ id: 'cargo' as Aba, rotulo: 'Elegíveis: secretário de atas', n: res.elegiveis.cargo.aptos.length }] : []),
      ]
    : [];
  const abaValida = abas.some((a) => a.id === aba) ? aba : 'votantes';

  return (
    <>
      <Cabecalho
        sobretitulo="Constituição da IPB · Art. 9 e 13 · Estatuto art. 16–22"
        titulo="Assembleias"
        subtitulo="Listas de votantes e de elegíveis, com quórum e maioria calculados conforme a pauta."
        acoes={
          <>
            <Botao onClick={() => window.print()} disabled={!res}><Printer className="size-4" /> Imprimir lista</Botao>
            <Botao variante="primario" onClick={salvar} disabled={!res}><Save className="size-4" /> Salvar registro</Botao>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr] print:block">
        <div className="nao-imprimir space-y-6">
          <Cartao titulo="Convocação">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-carvao-900 p-1">
                {(['ordinaria', 'extraordinaria'] as const).map((t) => (
                  <button key={t} onClick={() => mudarTipo(t)} className={cx('rounded-md py-1.5 text-sm transition-colors', tipo === t ? 'bg-carvao-700 text-white' : 'text-chumbo-400 hover:text-chumbo-200')}>
                    {t === 'ordinaria' ? 'Ordinária' : 'Extraordinária'}
                  </button>
                ))}
              </div>
              <Campo rotulo="Data da assembleia" dica="Idades e carências são apuradas nesta data"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
              <div>
                <p className="mb-2 text-xs font-medium text-chumbo-300">Pauta</p>
                <div className="space-y-2.5">
                  {materiasDoTipo.filter(([, m]) => m.tipo === tipo).map(([k, m]) => (
                    <Caixa key={k} rotulo={m.rotulo} checked={materias.includes(k)} onChange={() => alternar(k)} dica={`${m.base}${m.civil ? ' · exige capacidade civil' : ''}`} />
                  ))}
                </div>
              </div>
              <Campo rotulo="Membros presentes" dica="Para conferir quórum e calcular a maioria">
                <Entrada type="number" min={0} value={presentes} onChange={(e) => setPresentes(e.target.value)} placeholder="0" />
              </Campo>
            </div>
          </Cartao>

          <Cartao titulo="Registros salvos">
            {!registros?.length ? <p className="text-sm text-chumbo-400">Nenhuma assembleia registrada.</p> : (
              <ul className="-my-2 divide-y divide-carvao-700">
                {registros.map((r) => (
                  <li key={r.id} className="group flex items-center gap-2 py-2 text-sm">
                    <span className="text-chumbo-400 tabular-nums">{dataBR(r.data)}</span>
                    <span className="flex-1 text-chumbo-200">{r.tipo === 'ordinaria' ? 'AGO' : 'AGE'}</span>
                    <span className="text-[11px] text-chumbo-500">{r.presentes ? `${r.presentes} presentes` : ''}</span>
                    <button onClick={() => remover(r.id)} className="text-chumbo-600 opacity-0 group-hover:opacity-100 hover:text-red-400"><Trash2 className="size-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>

        <div className="min-w-0 space-y-6">
          {erro && <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">{erro}</p>}
          {!materias.length ? (
            <Cartao><Vazio icone={<Scale className="size-7" />} titulo="Escolha a pauta" texto="As regras de participação dependem das matérias a deliberar." /></Cartao>
          ) : !res ? <Carregando /> : (
            <>
              <div className="so-impressao mb-2">
                <h1 className="text-xl font-semibold">{igreja?.nome}</h1>
                <p>Assembleia Geral {res.tipo === 'ordinaria' ? 'Ordinária' : 'Extraordinária'} — {dataExtenso(res.data)}</p>
                <p>Pauta: {res.materias.map((m) => catalogo?.materias[m]?.rotulo).join('; ')}</p>
              </div>

              <div className="nao-imprimir grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-ouro-600/40 bg-gradient-to-br from-ouro-900/50 to-carvao-800/70 px-5 py-4">
                  <p className="rotulo-secao">Quórum — 1ª convocação</p>
                  <p className="mt-2 font-display text-4xl leading-none font-semibold text-ouro-300">{res.tipo === 'ordinaria' ? 'Livre' : res.quorum.primeiraConvocacao}</p>
                  <p className="mt-1.5 text-xs text-chumbo-400">
                    {res.tipo === 'ordinaria' ? 'qualquer número de presentes' : `${res.quorum.fracao} de ${res.quorum.arroladosSede} comungantes arrolados na sede`}
                  </p>
                  {atingiuQuorum != null && res.tipo === 'extraordinaria' && (
                    <p className={cx('mt-2 flex items-center gap-1.5 text-xs', atingiuQuorum ? 'text-emerald-300' : 'text-amber-300')}>
                      {atingiuQuorum ? <CheckCircle2 className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                      {atingiuQuorum ? 'Quórum atingido' : 'Sem quórum: 2ª convocação, com qualquer número, após 7 dias'}
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-carvao-700 bg-carvao-800/70 px-5 py-4">
                  <p className="rotulo-secao">Maioria para deliberar</p>
                  <p className="mt-2 font-display text-4xl leading-none font-semibold text-white">{res.maioria ?? '—'}</p>
                  <p className="mt-1.5 text-xs text-chumbo-400">{res.maioria ? `votos de ${presentes} presentes (mais de 50%)` : 'informe os presentes'} · EST art. 21</p>
                </div>
                <div className="rounded-xl border border-carvao-700 bg-carvao-800/70 px-5 py-4">
                  <p className="rotulo-secao">Prazos</p>
                  {res.tipo === 'extraordinaria' ? (
                    <div className="mt-2 space-y-1 text-sm text-chumbo-300">
                      <p>Edital até <span className="text-white">{dataBR(res.quorum.editalAte)}</span></p>
                      <p>2ª convocação a partir de <span className="text-white">{dataBR(res.quorum.segundaConvocacaoApos)}</span></p>
                      <p className="text-[11px] text-chumbo-500">{res.quorum.base}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-chumbo-300">Ao menos uma vez por ano, sempre em 1ª convocação. <span className="block text-[11px] text-chumbo-500">{res.quorum.base}</span></p>
                  )}
                </div>
              </div>

              <div className="nao-imprimir space-y-2">
                {res.avisos.map((a) => (
                  <p key={a} className="flex gap-2.5 rounded-lg border border-carvao-700 bg-carvao-800/50 px-4 py-2.5 text-xs text-chumbo-300">
                    <AlertTriangle className="mt-px size-3.5 shrink-0 text-ouro-500" /> {a}
                  </p>
                ))}
              </div>

              <Abas abas={abas} ativa={abaValida} aoMudar={setAba} />
              {abaValida === 'votantes' && <ListaPresenca lista={res.votantes} civil={res.exigeCapacidadeCivil} />}
              {abaValida === 'impedidos' && <ListaMotivos lista={res.impedidos} vazio="Todos os comungantes do rol estão aptos para esta pauta." />}
              {(abaValida === 'presbitero' || abaValida === 'diacono' || abaValida === 'cargo') && res.elegiveis[abaValida] && (
                <Elegiveis grupo={res.elegiveis[abaValida]} />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function ListaPresenca({ lista, civil }: { lista: Pessoa[]; civil: boolean }) {
  if (!lista.length) return <Cartao><Vazio icone={<Users className="size-7" />} titulo="Nenhum votante apto" /></Cartao>;
  return (
    <Cartao className="[&>div]:p-0" titulo={`Lista de presença — ${lista.length} membros aptos a votar`} subtitulo={civil ? 'Somente maiores de 18 anos e civilmente capazes (CI art. 9 §2)' : 'Membros comungantes em plena comunhão (CI art. 9; EST art. 16)'}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
            <th className="w-12 px-5 py-2.5 font-medium">Nº</th>
            <th className="px-3 py-2.5 font-medium">Nome</th>
            <th className="w-16 px-3 py-2.5 font-medium">Idade</th>
            <th className="w-64 px-3 py-2.5 font-medium">Assinatura</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-carvao-700/70">
          {lista.map((p, i) => (
            <tr key={p.id} className="break-inside-avoid">
              <td className="px-5 py-2.5 text-chumbo-500 tabular-nums">{i + 1}</td>
              <td className="px-3 py-2.5">
                <Link to={`/membros/${p.id}`} className="text-chumbo-200 hover:text-ouro-300">{p.nome}</Link>
                {p.congregacao && <span className="ml-2 text-[11px] text-chumbo-500">{p.congregacao}</span>}
                {p.observacoes?.map((o) => <Selo key={o} tom="info" className="nao-imprimir ml-2">{o}</Selo>)}
              </td>
              <td className="px-3 py-2.5 text-chumbo-400 tabular-nums">{p.idade ?? '—'}</td>
              <td className="px-3 py-2.5"><div className="h-5 border-b border-dashed border-chumbo-600" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Cartao>
  );
}

function ListaMotivos({ lista, vazio }: { lista: Pessoa[]; vazio: string }) {
  if (!lista.length) return <Cartao><p className="text-sm text-chumbo-400">{vazio}</p></Cartao>;
  return (
    <Cartao className="[&>div]:py-2">
      <ul className="divide-y divide-carvao-700">
        {lista.map((p) => (
          <li key={p.id} className="py-3">
            <Link to={`/membros/${p.id}`} className="text-sm font-medium text-chumbo-200 hover:text-ouro-300">{p.nome}</Link>
            {p.idade != null && <span className="ml-2 text-xs text-chumbo-500">{p.idade} anos</span>}
            {p.motivos?.map((m) => <p key={m} className="mt-0.5 text-xs text-chumbo-400">{m}</p>)}
            {p.ressalvas?.map((m) => <p key={m} className="mt-0.5 text-xs text-amber-300/90">{m}</p>)}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

function Elegiveis({ grupo }: { grupo: { aptos: Pessoa[]; inaptos: Pessoa[] } }) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <div>
        <p className="mb-2 flex items-center gap-2 text-xs font-medium text-emerald-300"><CheckCircle2 className="size-3.5" /> Podem ser votados ({grupo.aptos.length})</p>
        <ListaMotivos lista={grupo.aptos} vazio="Nenhum membro preenche os requisitos." />
      </div>
      {grupo.inaptos.length > 0 && (
        <div className="nao-imprimir">
          <p className="mb-2 text-xs font-medium text-chumbo-400">Não preenchem os requisitos ({grupo.inaptos.length})</p>
          <ListaMotivos lista={grupo.inaptos} vazio="" />
        </div>
      )}
    </div>
  );
}
