// Estatísticas: entradas e saídas de membros por ano, Escola Dominical e atividades.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileSpreadsheet, PencilLine, Printer } from 'lucide-react';
import { api, ApiErro, salvarArquivoTexto } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import { dataBR, diaSemana, hoje } from '../lib/formato';
import { diaMes, media, paraCsv, pct, qtd, sinal, type AnoMembros, type DetalheMembros, type EstatAtividades, type EstatEbd, type Hmt, type PorForma } from '../lib/estatisticas';
import { Colunas, Legenda, Linha, Tabela } from '../components/Grafico';
import { Abas, Botao, Cabecalho, Campo, Carregando, Cartao, Dialogo, Entrada, Estatistica, FalhaCarga, Selecao, Selo, Vazio } from '../components/ui';

type Aba = 'membros' | 'ebd' | 'atividades';
const ANO = Number(hoje().slice(0, 4));
type LinhasCsv = (string | number | null | undefined)[][];

export function Estatisticas() {
  const toast = useToast();
  const [q, setQ] = useSearchParams();
  const aba = (['membros', 'ebd', 'atividades'].includes(q.get('aba') ?? '') ? q.get('aba') : 'membros') as Aba;
  const ano = Math.min(ANO, Math.max(1900, Number(q.get('ano')) || ANO));
  const mudar = (n: { aba?: Aba; ano?: number }) => setQ({ aba: n.aba ?? aba, ano: String(n.ano ?? ano) }, { replace: true });
  const [periodo, setPeriodo] = useState(10);
  const [csv, setCsv] = useState<LinhasCsv | null>(null);
  useEffect(() => setCsv(null), [aba, ano]);
  const nomes = { membros: 'Membros', ebd: 'Escola Dominical', atividades: 'Atividades' };
  const planilha = async () => {
    const r = await salvarArquivoTexto(`Estatisticas ${nomes[aba]} ${ano}.csv`, paraCsv(csv!));
    if (r) toast('ok', `Planilha salva em ${r}`);
  };
  return (
    <>
      <Cabecalho
        sobretitulo="Vida da igreja"
        titulo="Estatísticas"
        subtitulo="Quem entrou e quem saiu a cada ano, a Escola Dominical e as atividades da semana."
        acoes={
          <>
            <Botao onClick={planilha} disabled={!csv}><FileSpreadsheet className="size-4" /> Planilha (.csv)</Botao>
            <Link to={`/imprimir/estatisticas/${ano}`}><Botao><Printer className="size-4" /> Imprimir ou PDF</Botao></Link>
          </>
        }
      />
      <Abas abas={(Object.keys(nomes) as Aba[]).map((id) => ({ id, rotulo: nomes[id] }))} ativa={aba} aoMudar={(a) => mudar({ aba: a })} />
      <div className="my-5 flex flex-wrap items-end gap-4">
        <Campo rotulo="Ano" className="w-28">
          <Selecao value={ano} onChange={(e) => mudar({ ano: Number(e.target.value) })}>
            {Array.from({ length: Math.max(15, ANO - ano + 1) }, (_, i) => ANO - i).map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </Campo>
        {aba === 'membros' && (
          <Campo rotulo="Comparar" className="w-44">
            <Selecao value={periodo} onChange={(e) => setPeriodo(Number(e.target.value))}>
              <option value={5}>Últimos 5 anos</option>
              <option value={10}>Últimos 10 anos</option>
              <option value={20}>Últimos 20 anos</option>
              <option value={100}>Todos os anos</option>
            </Selecao>
          </Campo>
        )}
      </div>
      {aba === 'membros' && <Membros ano={ano} periodo={periodo} aoAno={(a) => mudar({ ano: a })} aoCsv={setCsv} />}
      {aba === 'ebd' && <EscolaDominical ano={ano} aoCsv={setCsv} />}
      {aba === 'atividades' && <AtividadesDoAno ano={ano} aoCsv={setCsv} />}
    </>
  );
}

// ---------------------------------------------------------------- membros
const formas = (xs: PorForma[]) => xs.filter((x) => x.t > 0);

function Membros({ ano, periodo, aoAno, aoCsv }: { ano: number; periodo: number; aoAno: (a: number) => void; aoCsv: (l: LinhasCsv) => void }) {
  const { dados: serie, erro, recarregar } = useDados<{ primeiro: number; anos: AnoMembros[] }>(`/estatisticas/membros?anos=${periodo}`);
  const { dados: d, recarregar: recarregarAno } = useDados<DetalheMembros>(`/estatisticas/membros/${ano}`);
  const [digitar, setDigitar] = useState(false);
  useEffect(() => {
    if (!serie) return;
    const linha = (a: AnoMembros) => [a.ano, ...a.porEntrada.map((x) => x.t), a.entradas.t, ...a.porSaida.map((x) => x.t), a.saidas.t, a.entradas.t - a.saidas.t, a.rol.comungantes, a.rol.naoComungantes, a.rol.total];
    const m = serie.anos[0];
    aoCsv([
      ['Ano', ...m.porEntrada.map((x) => `Entrada: ${x.rotulo}`), 'Total de entradas', ...m.porSaida.map((x) => `Saída: ${x.rotulo}`), 'Total de saídas', 'Saldo', 'Comungantes', 'Não comungantes', 'Rol no fim do ano'],
      ...serie.anos.map(linha),
    ]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serie]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!serie || !d) return <Carregando />;
  const { anos } = serie;
  const comRol = anos.filter((a) => a.rol.total > 0);
  const k = anos.findIndex((a) => a.ano === ano);
  const hm = (x: Hmt) => (x.t ? `${qtd(x.h, 'homem', 'homens')}, ${qtd(x.m, 'mulher', 'mulheres')}` : undefined);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Estatistica rotulo={`Entradas em ${ano}`} valor={d.entradas.t} detalhe={hm(d.entradas)} />
        <Estatistica rotulo={`Saídas em ${ano}`} valor={d.saidas.t} detalhe={hm(d.saidas)} />
        <Estatistica rotulo="Saldo do ano" valor={sinal(d.entradas.t - d.saidas.t)} />
        <Estatistica rotulo={d.emCurso ? 'Rol hoje' : `Rol em 31/12/${ano}`} valor={d.rol.total} detalhe={`${qtd(d.rol.comungantes, 'comungante')}, ${qtd(d.rol.naoComungantes, 'não comungante')}`} />
      </div>

      <Cartao titulo="Entradas e saídas por ano" subtitulo="Clique num ano para ver os detalhes." acao={<Legenda nomes={['Entradas', 'Saídas']} />}>
        <Colunas titulo="Entradas e saídas de membros por ano. Os mesmos números estão na tabela abaixo." series={['Entradas', 'Saídas']} dados={anos.map((a) => ({ rotulo: String(a.ano), valores: [a.entradas.t, a.saidas.t] }))} escolhido={k} aoEscolher={(i) => aoAno(anos[i].ano)} />
      </Cartao>

      <Cartao
        titulo="Ano a ano"
        acao={<Botao tamanho="sm" onClick={() => setDigitar(true)}><PencilLine className="size-3.5" /> Digitar totais de um ano</Botao>}
      >
        <Tabela
          colunas={['Ano', 'Entradas', 'Saídas', 'Saldo', 'Comungantes', 'Não comungantes', 'Rol no fim do ano']}
          linhas={[...anos].reverse().map((a) => ({
            chave: a.ano,
            destaque: a.ano === ano,
            aoClicar: () => aoAno(a.ano),
            celulas: [
              <span key="a">{a.ano}{a.emCurso && <span className="ml-2 text-xs font-normal text-chumbo-400">até hoje</span>}{a.digitado && <Selo className="ml-2">digitado</Selo>}</span>,
              a.entradas.t, a.saidas.t, sinal(a.entradas.t - a.saidas.t), a.rol.total ? a.rol.comungantes : '—', a.rol.total ? a.rol.naoComungantes : '—', a.rol.total || '—',
            ],
          }))}
        />
        <p className="mt-4 text-xs text-chumbo-400">
          A história anterior ao Rol pode ser digitada em totais: ela vale aqui e no Relatório ao Presbitério.
          {!!d.transcricoes && ` Em ${ano}, ${qtd(d.transcricoes, 'membro')} do rol anterior ${d.transcricoes === 1 ? 'foi transcrito e não conta' : 'foram transcritos e não contam'} como entrada.`}
          {!!d.rol.separado && ` ${qtd(d.rol.separado, 'pessoa')} no rol separado (paradeiro ignorado): fora do total, mas não conta como saída.`}
        </p>
      </Cartao>

      {comRol.length > 1 && (
        <Cartao titulo="Tamanho do rol" subtitulo="Membros no fim de cada ano, sem o rol separado.">
          <Linha titulo="Membros no rol no fim de cada ano" nome="membros" pontos={comRol.map((a) => ({ rotulo: String(a.ano), titulo: String(a.ano), valor: a.rol.total, extra: [{ nome: 'comungantes', valor: String(a.rol.comungantes) }, { nome: 'não comungantes', valor: String(a.rol.naoComungantes) }] }))} />
        </Cartao>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <PorFormaCartao titulo={`Como entraram em ${ano}`} itens={formas(d.porEntrada)} vazio="Nenhuma entrada neste ano." nota={d.passagens.t ? `Além disso, ${d.passagens.t === 1 ? '1 não comungante professou a fé. Já estava no rol, por isso não conta' : `${d.passagens.t} não comungantes professaram a fé. Já estavam no rol, por isso não contam`} como entrada nem como saída.` : undefined} />
        <PorFormaCartao titulo={`Como saíram em ${ano}`} itens={formas(d.porSaida)} vazio="Nenhuma saída neste ano." />
      </div>

      {!!d.pessoas.length && (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Cartao titulo={`Lançamentos de ${ano}`}>
            <div className="max-h-96 overflow-y-auto" tabIndex={0} role="region" aria-label={`Lançamentos de ${ano}`}>
              <Tabela
                colunas={['Nome', 'Data', 'Forma', '']}
                texto={[1, 2, 3]}
                linhas={d.pessoas.map((p, i) => ({
                  chave: i,
                  celulas: [<Link key="n" to={`/membros/${p.id}`} className="hover:text-ouro-300">{p.nome}</Link>, dataBR(p.data), p.rotulo, <Selo key="s" tom={p.sentido === 'entrada' ? 'ouro' : 'neutro'}>{{ entrada: 'entrou', saida: 'saiu', interna: 'já era do rol' }[p.sentido]}</Selo>],
                }))}
              />
            </div>
          </Cartao>
          <Cartao titulo="Por idade" subtitulo="Na data em que entraram ou saíram.">
            <Tabela colunas={['Idade', 'Entradas', 'Saídas']} linhas={d.faixas.map((f) => ({ chave: f.rotulo, celulas: [f.rotulo, f.entradas, f.saidas] }))} />
            {!!d.semIdade && <p className="mt-3 text-xs text-chumbo-400">{d.semIdade} sem data de nascimento na ficha.</p>}
          </Cartao>
        </div>
      )}
      <DigitarAno aberto={digitar} anoInicial={ano} aoFechar={() => setDigitar(false)} aoSalvar={(a) => { setDigitar(false); recarregar(); recarregarAno(); aoAno(a); }} />
    </div>
  );
}

function PorFormaCartao({ titulo, itens, vazio, nota }: { titulo: string; itens: PorForma[]; vazio: string; nota?: string }) {
  return (
    <Cartao titulo={titulo}>
      {itens.length ? <Tabela colunas={['Forma', 'Homens', 'Mulheres', 'Total']} linhas={itens.map((x) => ({ chave: x.rotulo, celulas: [x.rotulo, x.h, x.m, <b key="t" className="font-semibold text-white">{x.t}</b>] }))} /> : <p className="text-sm text-chumbo-400">{vazio}</p>}
      {nota && <p className="mt-3 text-xs text-chumbo-400">{nota}</p>}
    </Cartao>
  );
}

const CAMPOS: { titulo: string; campos: [string, string][] }[] = [
  { titulo: 'Entradas', campos: [['adm_com_profissao', 'Profissão de fé'], ['adm_com_profissao_batismo', 'Profissão de fé e batismo'], ['adm_com_transferencia', 'Transferência (comungantes)'], ['adm_com_jurisdicao', 'Jurisdição'], ['adm_com_restauracao', 'Restauração'], ['adm_nc_batismo', 'Batismo na infância'], ['adm_nc_transferencia', 'Transferência (menores)']] },
  { titulo: 'Saídas', campos: [['dem_com_transferencia', 'Transferência (comungantes)'], ['dem_com_falecimento', 'Falecimento (comungantes)'], ['dem_com_exclusao', 'Exclusão (comungantes)'], ['dem_nc_transferencia', 'Transferência (menores)'], ['dem_nc_falecimento', 'Falecimento (menores)'], ['dem_nc_exclusao', 'Exclusão (menores)']] },
  { titulo: 'Rol', campos: [['dem_nc_profissao', 'Menores que professaram a fé'], ['com_atual', 'Comungantes em 31/12'], ['nc_atual', 'Não comungantes em 31/12']] },
];
const TODOS = CAMPOS.flatMap((g) => g.campos.map((c) => c[0]));
type Par = { h: string; m: string };

/** Totais de um ano que não está (ou não está todo) no histórico. Gravados no relatório daquele ano. */
function DigitarAno({ aberto, anoInicial, aoFechar, aoSalvar }: { aberto: boolean; anoInicial: number; aoFechar: () => void; aoSalvar: (ano: number) => void }) {
  const toast = useToast();
  const [ano, setAno] = useState(String(anoInicial));
  const valido = /^\d{4}$/.test(ano) && Number(ano) >= 1900 && Number(ano) <= ANO;
  const { dados: rel } = useDados<{ valores: Record<string, Hmt>; calculados: Record<string, Hmt>; ajustados: string[]; anexos: { nome: string }[] }>(aberto && valido ? `/relatorio-anual/${ano}` : null, [aberto]);
  const [f, setF] = useState<Record<string, Par>>({});
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (aberto) setAno(String(anoInicial));
  }, [aberto, anoInicial]);
  useEffect(() => {
    if (rel) setF(Object.fromEntries(TODOS.map((k) => [k, { h: rel.valores[k]?.h ? String(rel.valores[k].h) : '', m: rel.valores[k]?.m ? String(rel.valores[k].m) : '' }])));
  }, [rel]);
  const temHistorico = !!rel && TODOS.some((k) => rel.calculados[k]?.t > 0);
  const gravar = async (limpar: boolean) => {
    setSalvando(true);
    try {
      const valores: Record<string, { h: number; m: number } | null> = {};
      for (const k of TODOS) {
        if (limpar) valores[k] = null;
        else {
          const n = { h: Number(f[k]?.h) || 0, m: Number(f[k]?.m) || 0 };
          const atual = rel!.valores[k];
          if (n.h !== (atual?.h ?? 0) || n.m !== (atual?.m ?? 0)) valores[k] = n;
        }
      }
      await api.put(`/relatorio-anual/${ano}`, { valores });
      toast('ok', limpar ? `${ano} voltou aos números do histórico.` : `Totais de ${ano} salvos.`);
      aoSalvar(Number(ano));
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const campo = (k: string, x: 'h' | 'm', rotulo: string) => <Entrada type="number" min={0} aria-label={`${rotulo}, ${x === 'h' ? 'homens' : 'mulheres'}`} className="w-20 text-right" value={f[k]?.[x] ?? ''} placeholder="0" onChange={(e) => setF({ ...f, [k]: { ...f[k], [x]: e.target.value } })} />;
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Digitar totais de um ano"
      subtitulo="Para os anos anteriores ao Rol, com os números dos relatórios antigos."
      largura="max-w-2xl"
      rodape={
        <>
          {!!rel?.ajustados.some((k) => TODOS.includes(k)) && <Botao className="mr-auto" onClick={() => gravar(true)} disabled={salvando}>Voltar ao calculado</Botao>}
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={salvando} disabled={!valido || !rel} onClick={() => gravar(false)}>Salvar {valido ? ano : ''}</Botao>
        </>
      }
    >
      <Campo rotulo="Ano" className="w-28"><Entrada type="number" min={1900} max={ANO} value={ano} onChange={(e) => setAno(e.target.value)} /></Campo>
      {temHistorico && <p className="mt-4 rounded-md border border-amber-800/60 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">{ano} já tem lançamentos no Rol. O que você mudar aqui passa a valer no lugar deles, também no Relatório ao Presbitério.</p>}
      {!!rel?.anexos.length && <p className="mt-4 text-xs text-chumbo-300">Aqui vão os totais da sede. Os de {rel.anexos.map((a) => a.nome).join(', ')} são somados a eles e se digitam em <Link to={`/relatorio-anual?ano=${ano}&parte=estatistica`} className="text-ouro-300 underline underline-offset-2 hover:text-ouro-200">Relatórios anuais</Link>.</p>}
      <div className="mt-5 space-y-5">
        {CAMPOS.map((g) => (
          <fieldset key={g.titulo}>
            <legend className="mb-2 flex w-full items-end justify-between text-xs font-medium text-chumbo-300"><span>{g.titulo}</span><span className="flex gap-2 text-chumbo-400"><span className="w-20 text-right">Homens</span><span className="w-20 text-right">Mulheres</span></span></legend>
            <div className="space-y-1.5">
              {g.campos.map(([k, r]) => (
                <div key={k} className="flex items-center justify-between gap-3 text-sm text-chumbo-200"><span>{r}</span><span className="flex gap-2">{campo(k, 'h', r)}{campo(k, 'm', r)}</span></div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Dialogo>
  );
}

// ---------------------------------------------------------------- Escola Dominical
function SemDados({ titulo, texto, para, acao }: { titulo: string; texto: string; para: string; acao: ReactNode }) {
  return <Cartao><Vazio titulo={titulo} texto={texto} acao={<Link to={para}><Botao variante="primario">{acao}</Botao></Link>} /></Cartao>;
}

function EscolaDominical({ ano, aoCsv }: { ano: number; aoCsv: (l: LinhasCsv) => void }) {
  const { dados: d, erro } = useDados<EstatEbd>(`/estatisticas/ebd/${ano}`);
  const [classe, setClasse] = useState('');
  useEffect(() => {
    if (d?.estudos.length) aoCsv([['Data', 'Classe', 'Tema', 'Texto bíblico', 'Professor', 'Presentes', 'Matriculados', 'Visitantes'], ...d.estudos.map((e) => [dataBR(e.data), e.classe, e.tema, e.texto_biblico, e.professor, e.presentes, e.chamados, e.visitantes])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!d) return <Carregando />;
  if (!d.aulas && !d.alunos) return <SemDados titulo={`Sem aulas em ${ano}`} texto="A frequência e os estudos aparecem aqui assim que a primeira chamada for feita." para="/ebd" acao="Ir para a Escola Dominical" />;
  const estudos = d.estudos.filter((e) => !classe || String(e.classe_id) === classe);
  const porAno = d.porAno.filter((a) => a.alunos || a.aulas);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Estatistica rotulo="Alunos no ano" valor={d.alunos} detalhe={qtd(d.professores, 'professor', 'professores')} />
        <Estatistica rotulo="Presentes por domingo" valor={media(d.media)} detalhe={d.visitantes ? `mais ${qtd(d.visitantes, 'visita')} no ano` : 'em média'} />
        <Estatistica rotulo="Frequência" valor={pct(d.frequencia)} detalhe="dos alunos chamados" />
        <Estatistica rotulo="Estudos dados" valor={d.aulas} detalhe={`em ${qtd(d.dias.length, 'domingo')}`} />
      </div>
      {!!d.dias.length && (
        <Cartao titulo="Presença em cada domingo" subtitulo={`Todas as classes somadas. A linha tracejada é a média do ano: ${media(d.media)}.`}>
          <Linha titulo="Alunos presentes em cada domingo" nome="presentes" media={d.media} pontos={d.dias.map((x) => ({ rotulo: diaMes(x.data), titulo: `${diaSemana(x.data)}, ${dataBR(x.data)}`, valor: x.presentes, extra: [{ nome: 'matriculados', valor: String(x.chamados) }, { nome: 'visitantes', valor: String(x.visitantes) }] }))} />
        </Cartao>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Cartao titulo="Por classe">
          <Tabela colunas={['Classe', 'Alunos', 'Aulas', 'Média', 'Frequência', 'Visitantes']} linhas={d.classes.map((c) => ({ chave: c.id, celulas: [c.nome, c.alunos, c.aulas, media(c.media), pct(c.frequencia), c.visitantes] }))} />
        </Cartao>
        <Cartao titulo="Ano a ano">
          <Tabela colunas={['Ano', 'Alunos', 'Professores', 'Média', 'Frequência', 'Estudos']} linhas={[...porAno].reverse().map((a) => ({ chave: a.ano, destaque: a.ano === ano, celulas: [a.ano, a.alunos, a.professores, media(a.media), pct(a.frequencia), a.aulas] }))} />
        </Cartao>
      </div>
      <Cartao
        titulo={`Estudos de ${ano}`}
        acao={
          <Selecao aria-label="Classe" className="w-48" value={classe} onChange={(e) => setClasse(e.target.value)}>
            <option value="">Todas as classes</option>
            {d.classes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Selecao>
        }
      >
        {estudos.length ? (
          <div className="max-h-[32rem] overflow-y-auto" tabIndex={0} role="region" aria-label={`Estudos de ${ano}`}>
            <Tabela colunas={['Tema', 'Data', 'Classe', 'Professor', 'Presentes']} texto={[1, 2, 3]} linhas={estudos.map((e) => ({ chave: e.id, celulas: [<span key="t">{e.tema}{e.texto_biblico && <span className="ml-2 text-xs text-chumbo-400">{e.texto_biblico}</span>}</span>, dataBR(e.data), e.classe, e.professor ?? '—', `${e.presentes} de ${e.chamados}`] }))} />
          </div>
        ) : <p className="text-sm text-chumbo-400">Nenhum estudo registrado.</p>}
      </Cartao>
    </div>
  );
}

// ---------------------------------------------------------------- atividades
function AtividadesDoAno({ ano, aoCsv }: { ano: number; aoCsv: (l: LinhasCsv) => void }) {
  const { dados: d, erro } = useDados<EstatAtividades>(`/estatisticas/atividades/${ano}`);
  const [sel, setSel] = useState<number | null>(null);
  const a = useMemo(() => d?.atividades.find((x) => x.id === sel) ?? d?.atividades[0], [d, sel]);
  useEffect(() => {
    if (d?.n) aoCsv([['Atividade', 'Data', 'Horário', 'Tema', 'Quantidade'], ...d.atividades.flatMap((x) => x.registros.map((r) => [x.nome, dataBR(r.data), r.hora, r.tema, r.quantidade]))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!d) return <Carregando />;
  if (!a) return <SemDados titulo={`Sem atividades em ${ano}`} texto="Registre os cultos, as reuniões e os estudos da semana para acompanhar a presença." para="/atividades" acao="Ir para Atividades" />;
  const compara = (x: { media: number | null; mediaAnterior: number | null }) => (x.mediaAnterior && x.media != null ? `${sinal(Math.round((x.media / x.mediaAnterior - 1) * 100))}%` : '—');
  return (
    <div className="space-y-6">
      <Cartao titulo={`Atividades de ${ano}`} subtitulo="Clique numa atividade para ver a presença ao longo do ano.">
        <Tabela
          colunas={['Atividade', 'Vezes', 'Média de pessoas', `Comparada a ${ano - 1}`, 'Maior', 'Menor']}
          linhas={d.atividades.map((x) => ({ chave: x.id, destaque: x.id === a.id, aoClicar: () => setSel(x.id), celulas: [x.nome, x.n, media(x.media), compara(x), x.maior, x.menor] }))}
        />
      </Cartao>
      <Cartao titulo={`${a.nome}: pessoas em cada data`} subtitulo={`A linha tracejada é a média do ano: ${media(a.media)}.`}>
        <Linha key={a.id} titulo={`Pessoas em ${a.nome}, por data`} nome="pessoas" media={a.media} pontos={a.registros.map((r) => ({ rotulo: diaMes(r.data), titulo: `${diaSemana(r.data)}, ${dataBR(r.data)}${r.hora ? `, ${r.hora}` : ''}${r.tema ? ` · ${r.tema}` : ''}`, valor: r.quantidade }))} />
        <div className="mt-6 max-h-96 overflow-y-auto" tabIndex={0} role="region" aria-label={`Registros de ${a.nome}`}>
          <Tabela colunas={['Tema', 'Data', 'Horário', 'Pessoas']} texto={[1, 2]} linhas={[...a.registros].reverse().map((r) => ({ chave: r.id, celulas: [r.tema ?? '—', dataBR(r.data), r.hora ?? '—', r.quantidade] }))} />
        </div>
      </Cartao>
    </div>
  );
}
