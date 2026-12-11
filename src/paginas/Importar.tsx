// Importar membros de uma planilha (Excel .xlsx ou CSV): arquivo → colunas → prévia → relatório.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Upload, ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, OctagonAlert, Copy, Users } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
import { Botao, Cabecalho, Campo, Cartao, Entrada, Selecao, Selo, cx } from '../components/ui';

interface Analise {
  token: string;
  arquivo?: string;
  planilhas: string[];
  planilha: string | null;
  linhaTitulos: number;
  total: number;
  colunas: { indice: number; titulo: string; campo: string | null; exemplos: string[] }[];
  campos: { id: string; rotulo: string; obrigatorio: boolean }[];
}
interface LinhaPrevia {
  linha: number;
  nome: string;
  status: 'ok' | 'aviso' | 'duplicado' | 'erro';
  erros: string[];
  avisos: string[];
  situacao: 'comungante' | 'nao_comungante' | 'sem_vinculo';
  admissao: { tipo: string; data: string; igreja_relacionada: string | null } | null;
  duplicado: { id?: number; nome?: string; motivos?: string[]; naPlanilha?: boolean; linha?: number } | null;
  nascimento: string | null;
  tipoRotulo: string | null;
}
interface Previa {
  total: number;
  ok: number;
  avisos: number;
  duplicados: number;
  erros: number;
  porSituacao: { comungante: number; nao_comungante: number; sem_vinculo: number };
  linhas: LinhaPrevia[];
}
interface Relatorio {
  criados: number;
  completados: number;
  pulados: number;
  erros: { linha: number; nome: string; mensagem: string }[];
  familia: number;
  recebidos: { comungante: number; nao_comungante: number; sem_vinculo: number };
}
interface Opcoes {
  situacaoPadrao: 'auto' | 'comungante' | 'nao_comungante' | 'sem_vinculo';
  dataPadrao: string;
  duplicados: 'pular' | 'completar' | 'importar';
}

const TOM: Record<LinhaPrevia['status'], string> = { ok: 'ok', aviso: 'alerta', duplicado: 'info', erro: 'perigo' };
const ROTULO_STATUS: Record<LinhaPrevia['status'], string> = { ok: 'pronta', aviso: 'com aviso', duplicado: 'possível duplicado', erro: 'erro' };
const ROTULO_SIT = { comungante: 'Comungante', nao_comungante: 'Não comungante', sem_vinculo: 'Sem vínculo (só cadastro)' };

export function Importar() {
  const toast = useToast();
  const nav = useNavigate();
  const { recarregar } = useApp();
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [mapa, setMapa] = useState<Record<number, string>>({});
  const [opcoes, setOpcoes] = useState<Opcoes>({ situacaoPadrao: 'auto', dataPadrao: hoje(), duplicados: 'pular' });
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [filtro, setFiltro] = useState<'todas' | LinhaPrevia['status']>('todas');
  const [ocupado, setOcupado] = useState(false);

  // Ao sair da página, a planilha sai da memória.
  const token = analise?.token;
  useEffect(() => () => void (token && api.post('/importacao/descartar', { token }).catch(() => {})), [token]);

  const analisar = async (f: File, planilha?: string) => {
    setOcupado(true);
    setPrevia(null);
    try {
      const cab: Record<string, string> = { 'x-nome-arquivo': encodeURIComponent(f.name) };
      if (planilha) cab['x-planilha'] = encodeURIComponent(planilha);
      const r = await api.post<Analise>('/importacao/analisar', f, cab);
      setArquivo(f);
      setAnalise(r);
      setMapa(Object.fromEntries(r.colunas.filter((c) => c.campo).map((c) => [c.indice, c.campo!])));
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };

  const verPrevia = async () => {
    setOcupado(true);
    try {
      setPrevia(await api.post<Previa>('/importacao/previa', { token: analise!.token, mapa, opcoes }));
      setFiltro('todas');
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };

  const aplicar = async () => {
    setOcupado(true);
    try {
      const r = await api.post<Relatorio>('/importacao/aplicar', { token: analise!.token, mapa, opcoes });
      setRelatorio(r);
      recarregar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };

  const usados = useMemo(() => {
    const c: Record<string, number> = {};
    Object.values(mapa).forEach((v) => v && (c[v] = (c[v] ?? 0) + 1));
    return c;
  }, [mapa]);
  const temNome = Object.values(mapa).includes('nome');
  const repetidos = Object.entries(usados).filter(([, n]) => n > 1).map(([k]) => analise?.campos.find((c) => c.id === k)?.rotulo);

  const etapa = relatorio ? 4 : previa ? 3 : analise ? 2 : 1;
  const linhas = previa?.linhas.filter((l) => filtro === 'todas' || l.status === filtro) ?? [];
  const aGravar = previa ? previa.total - previa.erros - (opcoes.duplicados === 'pular' ? previa.duplicados : previa.linhas.filter((l) => l.duplicado?.naPlanilha).length) : 0;

  return (
    <>
      <Cabecalho
        sobretitulo={<Link to="/rol" className="hover:text-chumbo-200">Rol de membros</Link>}
        titulo="Importar de planilha"
        subtitulo="Excel (.xlsx) ou CSV. Nada é gravado antes da sua confirmação."
      />

      <ol className="mb-6 flex flex-wrap gap-2 text-xs">
        {['Arquivo', 'Colunas', 'Prévia', 'Concluído'].map((r, i) => (
          <li key={r} className={cx('flex items-center gap-2 rounded-full border px-3 py-1', etapa === i + 1 ? 'border-ouro-500/60 bg-ouro-900/40 text-ouro-200' : etapa > i + 1 ? 'border-carvao-700 text-chumbo-300' : 'border-carvao-700 text-chumbo-500')}>
            <span className="tabular-nums">{i + 1}</span> {r}
          </li>
        ))}
      </ol>

      <input ref={entrada} type="file" accept=".xlsx,.csv,.txt,.tsv,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) analisar(f); }} />

      {etapa === 1 && (
        <Cartao>
          <div className="flex flex-col items-center gap-4 py-10 text-center">
            <FileSpreadsheet className="size-12 text-ouro-500" />
            <div>
              <p className="font-display text-2xl text-white">Escolha a planilha do rol</p>
              <p className="mx-auto mt-2 max-w-xl text-sm text-chumbo-400">
                Uma linha por pessoa, com os títulos das colunas na primeira linha (ou nas primeiras). O Rol reconhece colunas como Nome, Nascimento, Sexo, Telefone, E-mail, Endereço, Batismo, Profissão de fé, Data de recepção, Forma de recepção, Pai, Mãe e Cônjuge.
              </p>
            </div>
            <Botao variante="primario" onClick={() => entrada.current?.click()} carregando={ocupado}><Upload className="size-4" /> Escolher arquivo…</Botao>
            <ul className="mt-2 max-w-xl space-y-1 text-left text-xs text-chumbo-500">
              <li>• Planilhas do Excel antigo (.xls): abra no Excel e salve como .xlsx ou CSV.</li>
              <li>• Quem não tiver forma de recepção conhecida entra como <b>transcrição do rol anterior</b> — não conta como recepção nas estatísticas do ano.</li>
              <li>• Possíveis duplicados (mesmo nome e nascimento, ou muito parecidos) são mostrados antes de gravar.</li>
            </ul>
          </div>
        </Cartao>
      )}

      {etapa === 2 && analise && (
        <div className="space-y-6">
          <Cartao
            titulo={`${arquivo?.name} · ${analise.total} linha(s)`}
            subtitulo={`Títulos encontrados na linha ${analise.linhaTitulos}. Confira a que campo corresponde cada coluna; deixe “ignorar” nas que não interessam.`}
            acao={
              <div className="flex items-center gap-2">
                {analise.planilhas.length > 1 && (
                  <Selecao className="w-48" value={analise.planilha ?? ''} onChange={(e) => analisar(arquivo!, e.target.value)}>
                    {analise.planilhas.map((p) => <option key={p} value={p}>Aba: {p}</option>)}
                  </Selecao>
                )}
                <Botao tamanho="sm" variante="fantasma" onClick={() => entrada.current?.click()}>Outro arquivo</Botao>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
                    <th className="py-2 pr-4 font-medium">Coluna da planilha</th>
                    <th className="py-2 pr-4 font-medium">Exemplos</th>
                    <th className="w-72 py-2 font-medium">Campo no Rol</th>
                  </tr>
                </thead>
                <tbody>
                  {analise.colunas.map((c) => (
                    <tr key={c.indice} className="border-b border-carvao-700/60">
                      <td className="py-2 pr-4 text-chumbo-200">{c.titulo || <span className="text-chumbo-500">(sem título)</span>}</td>
                      <td className="max-w-md py-2 pr-4 text-xs text-chumbo-400"><span className="line-clamp-1">{c.exemplos.join(' · ') || '—'}</span></td>
                      <td className="py-2">
                        <Selecao
                          value={mapa[c.indice] ?? ''}
                          onChange={(e) => setMapa({ ...mapa, [c.indice]: e.target.value })}
                          className={cx(mapa[c.indice] && usados[mapa[c.indice]] > 1 && 'border-red-700')}
                        >
                          <option value="">— ignorar —</option>
                          {analise.campos.map((f) => <option key={f.id} value={f.id}>{f.rotulo}{f.obrigatorio ? ' *' : ''}</option>)}
                        </Selecao>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!temNome && <p className="mt-3 text-sm text-red-300">Indique qual coluna tem o nome completo.</p>}
            {!!repetidos.length && <p className="mt-3 text-sm text-red-300">Campo escolhido para mais de uma coluna: {repetidos.join(', ')}.</p>}
          </Cartao>

          <Cartao titulo="Como registrar">
            <div className="grid gap-5 md:grid-cols-3">
              <Campo rotulo="Situação quando a planilha não informa" dica="Automático: comungante se tiver profissão de fé, 18 anos ou mais, ou idade desconhecida; senão, não comungante.">
                <Selecao value={opcoes.situacaoPadrao} onChange={(e) => setOpcoes({ ...opcoes, situacaoPadrao: e.target.value as Opcoes['situacaoPadrao'] })}>
                  <option value="auto">Automático</option>
                  <option value="comungante">Todos comungantes</option>
                  <option value="nao_comungante">Todos não comungantes</option>
                  <option value="sem_vinculo">Só cadastro (sem entrar no rol)</option>
                </Selecao>
              </Campo>
              <Campo rotulo="Data de recepção quando não há" dica="Usada para quem não tem data de recepção nem de profissão de fé na planilha.">
                <Entrada type="date" max={hoje()} value={opcoes.dataPadrao} onChange={(e) => setOpcoes({ ...opcoes, dataPadrao: e.target.value })} />
              </Campo>
              <Campo rotulo="Possíveis duplicados (já cadastrados)">
                <Selecao value={opcoes.duplicados} onChange={(e) => setOpcoes({ ...opcoes, duplicados: e.target.value as Opcoes['duplicados'] })}>
                  <option value="pular">Pular (não importar)</option>
                  <option value="completar">Completar o cadastro existente (só campos vazios)</option>
                  <option value="importar">Importar mesmo assim</option>
                </Selecao>
              </Campo>
            </div>
          </Cartao>

          <div className="flex justify-between">
            <Botao variante="fantasma" onClick={() => { setAnalise(null); setArquivo(null); }}><ArrowLeft className="size-4" /> Voltar</Botao>
            <Botao variante="primario" disabled={!temNome || !!repetidos.length} carregando={ocupado} onClick={verPrevia}>Ver prévia <ArrowRight className="size-4" /></Botao>
          </div>
        </div>
      )}

      {etapa === 3 && previa && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {(
              [
                ['todas', 'Linhas', previa.total, 'neutro'],
                ['ok', 'Prontas', previa.ok, 'ok'],
                ['aviso', 'Com aviso', previa.avisos, 'alerta'],
                ['duplicado', 'Possíveis duplicados', previa.duplicados, 'info'],
                ['erro', 'Com erro', previa.erros, 'perigo'],
              ] as const
            ).map(([k, r, n, tom]) => (
              <button key={k} onClick={() => setFiltro(k)} className={cx('rounded-xl border px-4 py-3 text-left transition-colors', filtro === k ? 'border-ouro-500/60 bg-carvao-750' : 'border-carvao-700 bg-carvao-800/70 hover:border-chumbo-600')}>
                <p className="rotulo-secao">{r}</p>
                <p className={cx('mt-1 font-display text-3xl tabular-nums', tom === 'perigo' && n ? 'text-red-300' : tom === 'alerta' && n ? 'text-amber-300' : 'text-white')}>{n}</p>
              </button>
            ))}
          </div>

          <Cartao titulo="Prévia" subtitulo={`${previa.porSituacao.comungante} comungante(s), ${previa.porSituacao.nao_comungante} não comungante(s)${previa.porSituacao.sem_vinculo ? `, ${previa.porSituacao.sem_vinculo} só cadastro` : ''}.`}>
            <div className="max-h-[52vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-carvao-800">
                  <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
                    <th className="py-2 pr-3 font-medium">Linha</th>
                    <th className="py-2 pr-3 font-medium">Nome</th>
                    <th className="py-2 pr-3 font-medium">Nascimento</th>
                    <th className="py-2 pr-3 font-medium">Entrará como</th>
                    <th className="py-2 font-medium">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.linha} className="border-b border-carvao-700/50 align-top">
                      <td className="py-2 pr-3 text-xs text-chumbo-500 tabular-nums">{l.linha}</td>
                      <td className="py-2 pr-3">
                        <p className="text-chumbo-200">{l.nome}</p>
                        {[...l.erros.map((t) => ['e', t]), ...l.avisos.map((t) => ['a', t])].map(([k, t], i) => (
                          <p key={i} className={cx('text-[11px]', k === 'e' ? 'text-red-300' : 'text-amber-300/90')}>{t}</p>
                        ))}
                        {l.duplicado && (
                          <p className="text-[11px] text-sky-300">
                            {l.duplicado.naPlanilha ? `Repetido na planilha (linha ${l.duplicado.linha}) — será pulado` : <>Parecido com <Link to={`/membros/${l.duplicado.id}`} target="_blank" className="underline">{l.duplicado.nome}</Link>{l.duplicado.motivos?.length ? ` (${l.duplicado.motivos.join(', ')})` : ''}</>}
                          </p>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-xs text-chumbo-400">{dataBR(l.nascimento)}</td>
                      <td className="py-2 pr-3 text-xs text-chumbo-300">
                        {ROTULO_SIT[l.situacao]}
                        {l.admissao && <span className="block text-chumbo-500">{l.tipoRotulo} · {dataBR(l.admissao.data)}</span>}
                      </td>
                      <td className="py-2"><Selo tom={TOM[l.status]}>{ROTULO_STATUS[l.status]}</Selo></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!linhas.length && <p className="py-8 text-center text-sm text-chumbo-500">Nenhuma linha nesta categoria.</p>}
            </div>
          </Cartao>

          <div className="flex items-center justify-between gap-4">
            <Botao variante="fantasma" onClick={() => setPrevia(null)}><ArrowLeft className="size-4" /> Ajustar colunas</Botao>
            <div className="flex items-center gap-4">
              <p className="text-xs text-chumbo-400">
                {previa.erros ? `${previa.erros} linha(s) com erro não serão importadas. ` : ''}Uma cópia de segurança é feita automaticamente antes de gravar.
              </p>
              <Botao variante="primario" carregando={ocupado} disabled={aGravar <= 0 && opcoes.duplicados !== 'completar'} onClick={aplicar}>
                <CheckCircle2 className="size-4" /> Importar {Math.max(0, aGravar)} pessoa(s)
              </Botao>
            </div>
          </div>
        </div>
      )}

      {etapa === 4 && relatorio && (
        <Cartao>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <CheckCircle2 className="size-12 text-emerald-400" />
            <p className="font-display text-3xl text-white">Importação concluída</p>
            <div className="mt-2 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <Resumo icone={<Users className="size-4" />} rotulo="Cadastrados" valor={relatorio.criados} />
              <Resumo icone={<Copy className="size-4" />} rotulo="Completados" valor={relatorio.completados} />
              <Resumo icone={<AlertTriangle className="size-4" />} rotulo="Pulados" valor={relatorio.pulados} />
              <Resumo icone={<OctagonAlert className="size-4" />} rotulo="Com erro" valor={relatorio.erros.length} />
            </div>
            <p className="mt-2 text-sm text-chumbo-400">
              No rol: {relatorio.recebidos.comungante} comungante(s) e {relatorio.recebidos.nao_comungante} não comungante(s)
              {relatorio.recebidos.sem_vinculo ? `; ${relatorio.recebidos.sem_vinculo} só cadastro` : ''}. {relatorio.familia} vínculo(s) de família (cônjuge, pai, mãe) ligados pelo nome.
            </p>
            {!!relatorio.erros.length && (
              <details className="mt-2 w-full max-w-2xl text-left">
                <summary className="cursor-pointer text-xs text-chumbo-400">Linhas não importadas</summary>
                <ul className="mt-2 space-y-1 text-xs text-red-300">
                  {relatorio.erros.map((e) => <li key={e.linha}>Linha {e.linha} — {e.nome}: {e.mensagem}</li>)}
                </ul>
              </details>
            )}
            <div className="mt-4 flex gap-2">
              <Botao onClick={() => { setRelatorio(null); setPrevia(null); setAnalise(null); }}>Importar outra planilha</Botao>
              <Botao variante="primario" onClick={() => nav('/rol')}>Ver o rol</Botao>
            </div>
          </div>
        </Cartao>
      )}
    </>
  );
}

function Resumo({ icone, rotulo, valor }: { icone: React.ReactNode; rotulo: string; valor: number }) {
  return (
    <div className="rounded-lg border border-carvao-700 px-4 py-2">
      <p className="flex items-center gap-1.5 text-[11px] text-chumbo-500">{icone} {rotulo}</p>
      <p className="font-display text-2xl text-white tabular-nums">{valor}</p>
    </div>
  );
}
