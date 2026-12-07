import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, Square, Award, Trash2, Scale, AlertTriangle } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import type { Mandato, Oficio, Opcao } from '../lib/tipos';
import { dataBR, hoje, mesesParaTexto } from '../lib/formato';
import { Abas, Avatar, Barra, Botao, Cabecalho, Campo, Cartao, Carregando, Caixa, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio } from '../components/ui';

type MandatoAtivo = Mandato & { oficial: { id: number; nome: string; pessoa_id: number | null; alertas: Oficio['alertas']; mesesServidos: number; emerito: boolean } };
interface Cargo { id: number; orgao: string; cargo: string; pessoa_id: number | null; nome: string; inicio: string; fim: string | null; vigente: boolean }
interface DadosGoverno {
  pastores: MandatoAtivo[];
  presbiteros: MandatoAtivo[];
  diaconos: MandatoAtivo[];
  disponibilidade: Oficio[];
  emeritos: Oficio[];
  oficios: Oficio[];
  cargos: Cargo[];
  quorum: {
    conselho: { reuniao: { pastores: number; presbiteros: number; insuficiente: boolean; base: string }; administrativo: { minimo: number; total: number; base: string }; urgencia: string | null; vagasMinimas: string };
    junta: { minimo: number; total: number; acumulaSecretario: boolean; base: string };
    administracaoCivil: { minimo: number; total: number; base: string };
  };
}
type Aba = 'conselho' | 'junta' | 'civil' | 'disponibilidade';

export function Governo() {
  const { dados: d, erro, carregando, recarregar } = useDados<DadosGoverno>('/governo');
  const [aba, setAba] = useState<Aba>('conselho');
  const [novoOficial, setNovoOficial] = useState<string | null>(null);
  const [mandatoDe, setMandatoDe] = useState<Oficio | null>(null);
  const [encerrar, setEncerrar] = useState<Mandato | null>(null);
  const [emerito, setEmerito] = useState<Oficio | null>(null);
  const [cargoOrgao, setCargoOrgao] = useState<string | null>(null);

  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !d) return <Carregando />;
  if (!d) return null;
  const oficioPorId = new Map(d.oficios.map((o) => [o.id, o]));
  const acoes = { aoReeleger: (m: MandatoAtivo) => setMandatoDe(oficioPorId.get(m.oficio_id) ?? null), aoEncerrar: setEncerrar };

  return (
    <>
      <Cabecalho
        sobretitulo="Constituição da IPB · Capítulo IV"
        titulo="Oficiais e governo"
        subtitulo="Ofícios são perpétuos; o exercício é temporário — mandatos de cinco anos, renováveis (CI art. 25 §1; 54)."
        acoes={<Botao variante="primario" onClick={() => setNovoOficial(aba === 'junta' ? 'diacono' : 'presbitero')}><Plus className="size-4" /> Registrar oficial</Botao>}
      />
      <Abas<Aba>
        ativa={aba}
        aoMudar={setAba}
        abas={[
          { id: 'conselho', rotulo: 'Conselho', n: d.pastores.length + d.presbiteros.length },
          { id: 'junta', rotulo: 'Junta Diaconal', n: d.diaconos.length },
          { id: 'civil', rotulo: 'Administração civil' },
          { id: 'disponibilidade', rotulo: 'Disponibilidade e eméritos', n: d.disponibilidade.length },
        ]}
      />
      <div className="mt-6">
        {aba === 'conselho' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Cartao titulo="Pastores" subtitulo="Efetivo: até 5 anos, reelegível (CI art. 34 a) · Auxiliar: 1 ano (art. 34 c)">
                {d.pastores.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum pastor com mandato em exercício.</p> : <TabelaMandatos lista={d.pastores} {...acoes} mostrarFuncao />}
              </Cartao>
              <Cartao titulo="Presbíteros regentes" subtitulo="Mandato de 5 anos; nova eleição 3 meses antes do término (CI art. 54 §1)">
                {d.presbiteros.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum presbítero em exercício.</p> : <TabelaMandatos lista={d.presbiteros} {...acoes} />}
              </Cartao>
            </div>
            <div className="space-y-6">
              <Quorum
                titulo="Quórum do Conselho"
                itens={[
                  { rotulo: 'Para reunião', valor: `Pastor + ${d.quorum.conselho.reuniao.presbiteros} presbítero(s)`, base: d.quorum.conselho.reuniao.base },
                  { rotulo: 'Para deliberar matéria administrativa', valor: `${d.quorum.conselho.administrativo.minimo} de ${d.quorum.conselho.administrativo.total} membros`, base: d.quorum.conselho.administrativo.base },
                ]}
                aviso={d.quorum.conselho.reuniao.insuficiente ? 'Menos de dois presbíteros em exercício: ' + d.quorum.conselho.vagasMinimas : d.quorum.conselho.urgencia}
              />
              <Mesa titulo="Mesa do Conselho" subtitulo="Eleita anualmente (EST art. 28)" cargos={d.cargos.filter((c) => c.orgao === 'conselho')} aoAdicionar={() => setCargoOrgao('conselho')} aoRemover={recarregar} />
            </div>
          </div>
        )}

        {aba === 'junta' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Cartao className="lg:col-span-2" titulo="Diáconos em exercício" subtitulo="Mandato de 5 anos, reelegível (CI art. 54; EST art. 40)">
              {d.diaconos.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum diácono em exercício.</p> : <TabelaMandatos lista={d.diaconos} {...acoes} />}
            </Cartao>
            <div className="space-y-6">
              <Quorum
                titulo="Quórum da Junta"
                itens={[{ rotulo: 'Reunião e deliberação', valor: `${d.quorum.junta.minimo} de ${d.quorum.junta.total} diáconos`, base: d.quorum.junta.base }]}
                aviso={d.quorum.junta.acumulaSecretario ? 'Com apenas três diáconos, o Vice-Presidente acumula a Secretaria (Regimento art. 6 §1).' : null}
              />
              <Mesa titulo="Mesa Diretora" subtitulo="Mandato de um ano · Conselheiro eleito pelo Conselho" cargos={d.cargos.filter((c) => c.orgao === 'junta_diaconal')} aoAdicionar={() => setCargoOrgao('junta_diaconal')} aoRemover={recarregar} />
            </div>
          </div>
        )}

        {aba === 'civil' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Mesa
                titulo="Administração civil / Mesa Administrativa"
                subtitulo="Diretoria registrada em cartório. A administração civil compete ao Conselho, que pode incluir diáconos (CI art. 8 §1; EST art. 36–37)."
                cargos={d.cargos.filter((c) => c.orgao === 'administracao_civil')}
                aoAdicionar={() => setCargoOrgao('administracao_civil')}
                aoRemover={recarregar}
                historico
              />
            </div>
            <Quorum titulo="Quórum" itens={[{ rotulo: 'Reunião e deliberação', valor: `${d.quorum.administracaoCivil.minimo} de ${d.quorum.administracaoCivil.total} membros`, base: d.quorum.administracaoCivil.base }]} />
          </div>
        )}

        {aba === 'disponibilidade' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Cartao titulo="Oficiais em disponibilidade" subtitulo="Mandato findo sem reeleição: podem distribuir a Ceia e participar de ordenações quando convidados (CI art. 54 §2)">
              {d.disponibilidade.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum.</p> : (
                <ul className="divide-y divide-carvao-700">
                  {d.disponibilidade.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 py-3">
                      <Avatar nome={o.nome} tamanho="sm" />
                      <div className="min-w-0 flex-1">
                        <Link to={o.pessoa_id ? `/membros/${o.pessoa_id}` : '#'} className="text-sm text-chumbo-200 hover:text-ouro-300">{o.nome}</Link>
                        <p className="text-[11px] text-chumbo-500">{o.oficio === 'presbitero' ? 'Presbítero' : 'Diácono'} · {mesesParaTexto(o.mesesServidos)} de exercício{o.emerito ? ' · Emérito' : ''}</p>
                      </div>
                      <Botao tamanho="sm" onClick={() => setMandatoDe(o)}><RefreshCw className="size-3.5" /> Novo mandato</Botao>
                      {!o.emerito && o.mesesServidos >= 300 && <Botao tamanho="sm" onClick={() => setEmerito(o)}><Award className="size-3.5" /></Botao>}
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
            <Cartao titulo="Eméritos" subtitulo="Título conferido pela assembleia — presbíteros e diáconos com mais de 25 anos (CI art. 57); pastores com aprovação do Presbitério (art. 44)">
              {d.emeritos.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum título conferido.</p> : (
                <ul className="divide-y divide-carvao-700">
                  {d.emeritos.map((o) => (
                    <li key={o.id} className="flex items-center gap-3 py-3">
                      <Award className="size-4 text-ouro-400" />
                      <span className="flex-1 text-sm text-chumbo-200">{o.nome}</span>
                      <span className="text-xs text-chumbo-500">{o.oficio === 'ministro' ? 'Pastor' : o.oficio === 'presbitero' ? 'Presbítero' : 'Diácono'} Emérito · {dataBR(o.emerito_em)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs text-chumbo-500">Oficiais elegíveis ao título aparecem como pendência no Painel.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {d.oficios.filter((o) => !o.emerito && o.oficio !== 'ministro' && o.mesesServidos >= 300).map((o) => (
                  <Botao key={o.id} tamanho="sm" onClick={() => setEmerito(o)}><Award className="size-3.5" /> {o.nome.split(' ')[0]}: conferir título</Botao>
                ))}
              </div>
            </Cartao>
          </div>
        )}
      </div>

      <NovoOficial oficio={novoOficial} aoFechar={() => setNovoOficial(null)} aoSalvar={() => { setNovoOficial(null); recarregar(); }} />
      <NovoMandato oficio={mandatoDe} aoFechar={() => setMandatoDe(null)} aoSalvar={() => { setMandatoDe(null); recarregar(); }} />
      <EncerrarMandato mandato={encerrar} aoFechar={() => setEncerrar(null)} aoSalvar={() => { setEncerrar(null); recarregar(); }} />
      <ConferirEmerito oficio={emerito} aoFechar={() => setEmerito(null)} aoSalvar={() => { setEmerito(null); recarregar(); }} />
      <NovoCargo orgao={cargoOrgao} aoFechar={() => setCargoOrgao(null)} aoSalvar={() => { setCargoOrgao(null); recarregar(); }} />
    </>
  );
}

function TabelaMandatos({ lista, aoReeleger, aoEncerrar, mostrarFuncao }: { lista: MandatoAtivo[]; aoReeleger: (m: MandatoAtivo) => void; aoEncerrar: (m: Mandato) => void; mostrarFuncao?: boolean }) {
  return (
    <div className="-mx-5 -my-2">
      {lista.map((m) => {
        const tom = m.estado.codigo === 'vencido' ? 'perigo' : m.estado.codigo === 'renovar' ? 'alerta' : 'ouro';
        return (
          <div key={m.id} className="group flex items-center gap-4 px-5 py-3 hover:bg-carvao-750/60">
            <Avatar nome={m.oficial.nome} tamanho="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {m.oficial.pessoa_id ? (
                  <Link to={`/membros/${m.oficial.pessoa_id}`} className="truncate text-sm font-medium text-chumbo-200 hover:text-ouro-300">{m.oficial.nome}</Link>
                ) : (
                  <span className="truncate text-sm font-medium text-chumbo-200">{m.oficial.nome}</span>
                )}
                {mostrarFuncao && <Selo tom="ouro">{m.funcao_rotulo}</Selo>}
                {m.oficial.emerito && <Selo tom="ouro">Emérito</Selo>}
                {m.estado.codigo !== 'exercicio' && <Selo tom={tom === 'ouro' ? 'neutro' : tom}>{m.estado.rotulo}{m.estado.dias != null ? ` · ${m.estado.dias} dias` : ''}</Selo>}
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <div className="w-40">{m.progresso != null ? <Barra valor={m.progresso} tom={tom} /> : <span className="text-[11px] text-chumbo-500">prazo do Presbitério</span>}</div>
                <span className="text-[11px] text-chumbo-500 tabular-nums">{dataBR(m.inicio)} → {dataBR(m.fim_previsto)}</span>
              </div>
            </div>
            <div className="flex gap-1 opacity-60 transition-opacity group-hover:opacity-100">
              <Botao tamanho="sm" variante="fantasma" onClick={() => aoReeleger(m)} title="Reeleição / novo mandato"><RefreshCw className="size-3.5" /></Botao>
              <Botao tamanho="sm" variante="fantasma" onClick={() => aoEncerrar(m)} title="Encerrar mandato"><Square className="size-3.5" /></Botao>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Quorum({ titulo, itens, aviso }: { titulo: string; itens: { rotulo: string; valor: string; base: string }[]; aviso?: string | null }) {
  return (
    <Cartao titulo={<span className="flex items-center gap-2"><Scale className="size-4 text-ouro-500" /> {titulo}</span>}>
      <div className="space-y-4">
        {itens.map((i) => (
          <div key={i.rotulo}>
            <p className="text-[11px] text-chumbo-500">{i.rotulo}</p>
            <p className="font-display text-2xl text-white">{i.valor}</p>
            <p className="text-[11px] text-chumbo-500">{i.base}</p>
          </div>
        ))}
        {aviso && <p className="flex gap-2 rounded-md bg-amber-950/30 p-2.5 text-xs text-amber-200"><AlertTriangle className="size-3.5 shrink-0" /> {aviso}</p>}
      </div>
    </Cartao>
  );
}

function Mesa({ titulo, subtitulo, cargos, aoAdicionar, aoRemover, historico }: { titulo: string; subtitulo: string; cargos: Cargo[]; aoAdicionar: () => void; aoRemover: () => void; historico?: boolean }) {
  const toast = useToast();
  const vigentes = cargos.filter((c) => c.vigente);
  const anteriores = cargos.filter((c) => !c.vigente);
  const remover = async (c: Cargo) => {
    if (!confirm(`Remover ${c.cargo} — ${c.nome}?`)) return;
    try {
      await api.del(`/governo/cargos/${c.id}`);
      aoRemover();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };
  const Linha = ({ c }: { c: Cargo }) => (
    <li className="group flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] tracking-wide text-ouro-400">{c.cargo}</p>
        <p className="truncate text-sm text-chumbo-200">{c.pessoa_id ? <Link to={`/membros/${c.pessoa_id}`} className="hover:text-ouro-300">{c.nome}</Link> : c.nome}</p>
      </div>
      <span className="shrink-0 text-[11px] text-chumbo-500 tabular-nums">{dataBR(c.inicio)} – {dataBR(c.fim)}</span>
      <button onClick={() => remover(c)} className="text-chumbo-600 opacity-0 group-hover:opacity-100 hover:text-red-400" aria-label="Remover"><Trash2 className="size-3.5" /></button>
    </li>
  );
  return (
    <Cartao titulo={titulo} subtitulo={subtitulo} acao={<Botao tamanho="sm" onClick={aoAdicionar}><Plus className="size-3.5" /> Cargo</Botao>}>
      {vigentes.length === 0 ? <p className="text-sm text-chumbo-400">Nenhum cargo vigente registrado.</p> : <ul className="-my-2.5 divide-y divide-carvao-700">{vigentes.map((c) => <Linha key={c.id} c={c} />)}</ul>}
      {historico && anteriores.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-chumbo-400">Gestões anteriores ({anteriores.length})</summary>
          <ul className="mt-2 divide-y divide-carvao-700 opacity-70">{anteriores.map((c) => <Linha key={c.id} c={c} />)}</ul>
        </details>
      )}
    </Cartao>
  );
}

// ---------------- Diálogos ----------------
const FUNCOES_POR_OFICIO: Record<string, string[]> = {
  ministro: ['pastor_efetivo', 'pastor_designado', 'pastor_auxiliar', 'pastor_evangelista'],
  presbitero: ['presbitero'],
  diacono: ['diacono'],
};

function addAnos(iso: string, anos: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y + anos, m - 1, 1);
  const ultimo = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  return `${dt.getFullYear()}-${String(m).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

export function CamposMandato({ oficio, m, setM }: { oficio: string; m: Record<string, string>; setM: (v: Record<string, string>) => void }) {
  const { catalogo, igreja } = useApp();
  const f = m.funcao ? catalogo?.funcoes[m.funcao] : null;
  const anos = m.funcao === 'presbitero' || m.funcao === 'diacono' ? Number(igreja?.mandato_oficial_anos ?? 5) : m.funcao === 'pastor_efetivo' ? Number(igreja?.mandato_pastor_anos ?? 5) : f?.anosPadrao;
  const sugerido = m.inicio && anos ? addAnos(m.inicio, anos) : '';
  return (
    <>
      <Campo rotulo="Função" obrigatorio className="col-span-2" dica={f?.base}>
        <Selecao value={m.funcao ?? ''} onChange={(e) => setM({ ...m, funcao: e.target.value })}>
          <option value="">Selecione…</option>
          {FUNCOES_POR_OFICIO[oficio]?.map((k) => <option key={k} value={k}>{catalogo?.funcoes[k]?.rotulo}</option>)}
        </Selecao>
      </Campo>
      <Campo rotulo="Data da eleição/designação"><Entrada type="date" value={m.data_eleicao ?? ''} onChange={(e) => setM({ ...m, data_eleicao: e.target.value })} /></Campo>
      <Campo rotulo="Data da posse"><Entrada type="date" value={m.data_posse ?? ''} onChange={(e) => setM({ ...m, data_posse: e.target.value, inicio: m.inicio || e.target.value })} /></Campo>
      <Campo rotulo="Início do exercício" obrigatorio><Entrada type="date" value={m.inicio ?? ''} onChange={(e) => setM({ ...m, inicio: e.target.value })} /></Campo>
      <Campo rotulo="Fim previsto" dica={sugerido ? `Padrão: ${dataBR(sugerido)} (${anos} ano${anos === 1 ? '' : 's'})` : f && !f.anosPadrao ? 'Definido pelo Presbitério' : undefined}>
        <Entrada type="date" value={m.fim_previsto ?? ''} onChange={(e) => setM({ ...m, fim_previsto: e.target.value })} placeholder={sugerido} />
      </Campo>
      <Campo rotulo="Referência em ata" className="col-span-2"><Entrada value={m.ata_referencia ?? ''} onChange={(e) => setM({ ...m, ata_referencia: e.target.value })} /></Campo>
    </>
  );
}

function NovoOficial({ oficio: oficioInicial, aoFechar, aoSalvar }: { oficio: string | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const { dados: opcoes } = useDados<Opcao[]>(oficioInicial ? '/membros/opcoes' : null);
  const [v, setV] = useState<Record<string, string>>({});
  const [m, setM] = useState<Record<string, string>>({});
  const [comMandato, setComMandato] = useState(true);
  const [avisos, setAvisos] = useState<string[] | null>(null);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (oficioInicial) {
      setV({ oficio: oficioInicial });
      setM({ funcao: oficioInicial === 'ministro' ? '' : oficioInicial, inicio: hoje() });
      setAvisos(null);
      setComMandato(true);
    }
  }, [oficioInicial]);

  const enviar = async (confirmar = false) => {
    setSalvando(true);
    try {
      await api.post('/governo/oficios', { ...v, mandato: comMandato ? m : null, confirmar });
      toast('ok', 'Oficial registrado.');
      aoSalvar();
    } catch (e) {
      const err = e as ApiErro;
      if (err.status === 409 && err.avisos) setAvisos(err.avisos);
      else toast('erro', err.message);
    } finally {
      setSalvando(false);
    }
  };
  const homens = opcoes?.filter((o) => o.noRol && o.genero === 'M' && o.rol === 'comungante') ?? [];

  return (
    <Dialogo
      aberto={!!oficioInicial}
      aoFechar={aoFechar}
      titulo="Registrar oficial"
      subtitulo="Ordenação (perpétua) e, opcionalmente, o mandato em curso."
      largura="max-w-2xl"
      rodape={avisos ? (
        <><Botao variante="fantasma" onClick={() => setAvisos(null)}>Voltar</Botao><Botao variante="primario" carregando={salvando} onClick={() => enviar(true)}>Registrar mesmo assim</Botao></>
      ) : (
        <><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} onClick={() => enviar()}>Registrar</Botao></>
      )}
    >
      {avisos ? (
        <div className="space-y-2">
          <p className="text-sm text-chumbo-300">O Conselho deve verificar:</p>
          {avisos.map((a) => <p key={a} className="flex gap-2 rounded-md border border-amber-800/60 bg-amber-950/30 p-3 text-sm text-amber-100"><AlertTriangle className="size-4 shrink-0 text-amber-400" /> {a}</p>)}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Ofício" obrigatorio>
            <Selecao value={v.oficio} onChange={(e) => { setV({ ...v, oficio: e.target.value }); setM({ ...m, funcao: e.target.value === 'ministro' ? '' : e.target.value }); }}>
              <option value="presbitero">Presbítero regente</option>
              <option value="diacono">Diácono</option>
              <option value="ministro">Ministro (pastor)</option>
            </Selecao>
          </Campo>
          <Campo rotulo="Membro" obrigatorio={v.oficio !== 'ministro'} dica="Homens comungantes do rol (CI art. 25 §2)">
            <Selecao value={v.pessoa_id ?? ''} onChange={(e) => setV({ ...v, pessoa_id: e.target.value })}>
              <option value="">{v.oficio === 'ministro' ? '— não está no rol local —' : 'Selecione…'}</option>
              {homens.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </Selecao>
          </Campo>
          {v.oficio === 'ministro' && !v.pessoa_id && (
            <Campo rotulo="Nome do ministro" obrigatorio className="col-span-2" dica="O ministro é membro do Presbitério (CI art. 27 §2)">
              <Entrada value={v.nome_livre ?? ''} onChange={(e) => setV({ ...v, nome_livre: e.target.value })} placeholder="Rev. …" />
            </Campo>
          )}
          <Campo rotulo="Data da ordenação"><Entrada type="date" value={v.data_ordenacao ?? ''} onChange={(e) => setV({ ...v, data_ordenacao: e.target.value })} /></Campo>
          <Campo rotulo="Igreja/concílio da ordenação"><Entrada value={v.igreja_ordenacao ?? ''} onChange={(e) => setV({ ...v, igreja_ordenacao: e.target.value })} /></Campo>
          <div className="col-span-2 mt-2 border-t border-carvao-700 pt-4">
            <Caixa rotulo="Registrar mandato em exercício" checked={comMandato} onChange={setComMandato} />
          </div>
          {comMandato && <CamposMandato oficio={v.oficio} m={m} setM={setM} />}
        </div>
      )}
    </Dialogo>
  );
}

function NovoMandato({ oficio, aoFechar, aoSalvar }: { oficio: Oficio | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [m, setM] = useState<Record<string, string>>({});
  const [substituir, setSubstituir] = useState(false);
  const [podeSubstituir, setPodeSubstituir] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (oficio) {
      const atual = oficio.ativos[0];
      setM({ funcao: atual?.funcao ?? (oficio.oficio === 'ministro' ? '' : oficio.oficio), inicio: atual?.fim_previsto ?? hoje() });
      setSubstituir(!!atual);
      setPodeSubstituir(!!atual);
    }
  }, [oficio]);
  const enviar = async () => {
    setSalvando(true);
    try {
      await api.post(`/governo/oficios/${oficio!.id}/mandatos`, { ...m, substituir });
      toast('ok', 'Mandato registrado.');
      aoSalvar();
    } catch (e) {
      const err = e as ApiErro;
      if (err.podeSubstituir) setPodeSubstituir(true);
      toast('erro', err.message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Dialogo
      aberto={!!oficio}
      aoFechar={aoFechar}
      titulo="Reeleição / novo mandato"
      subtitulo={oficio?.nome}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" carregando={salvando} onClick={enviar} disabled={!m.funcao || !m.inicio}>Registrar mandato</Botao></>}
    >
      <div className="grid grid-cols-2 gap-4">
        {oficio && <CamposMandato oficio={oficio.oficio} m={m} setM={setM} />}
        {podeSubstituir && (
          <div className="col-span-2">
            <Caixa rotulo="Encerrar o mandato atual na data de início deste (reeleição)" checked={substituir} onChange={setSubstituir} />
          </div>
        )}
      </div>
    </Dialogo>
  );
}

const MOTIVOS = [
  'Término do mandato — não reeleito (CI art. 56 a)',
  'Mudança de residência que impossibilita o exercício (CI art. 56 b)',
  'Ausência sem justo motivo por seis meses (CI art. 56 d)',
  'Exoneração a pedido, ouvida a igreja (CI art. 56 e)',
  'Exoneração administrativa (CI art. 56 e)',
  'Fim da designação (pastor)',
];

function EncerrarMandato({ mandato, aoFechar, aoSalvar }: { mandato: Mandato | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [v, setV] = useState({ data: hoje(), motivo: MOTIVOS[0] });
  const [salvando, setSalvando] = useState(false);
  const enviar = async () => {
    setSalvando(true);
    try {
      await api.post(`/governo/mandatos/${mandato!.id}/encerrar`, v);
      toast('ok', 'Mandato encerrado. O oficial passa à disponibilidade.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as Error).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Dialogo aberto={!!mandato} aoFechar={aoFechar} titulo="Encerrar mandato" subtitulo="Para deposição, registre a pena na ficha do membro — o mandato é encerrado automaticamente."
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="perigo" carregando={salvando} onClick={enviar}>Encerrar</Botao></>}>
      <div className="grid gap-4">
        <Campo rotulo="Data"><Entrada type="date" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} /></Campo>
        <Campo rotulo="Motivo">
          <Selecao value={v.motivo} onChange={(e) => setV({ ...v, motivo: e.target.value })}>{MOTIVOS.map((m) => <option key={m}>{m}</option>)}</Selecao>
        </Campo>
      </div>
    </Dialogo>
  );
}

function ConferirEmerito({ oficio, aoFechar, aoSalvar }: { oficio: Oficio | null; aoFechar: () => void; aoSalvar: () => void }) {
  const toast = useToast();
  const [data, setData] = useState(hoje());
  const enviar = async () => {
    try {
      await api.post(`/governo/oficios/${oficio!.id}/emerito`, { data });
      toast('ok', 'Título de Emérito registrado.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };
  return (
    <Dialogo aberto={!!oficio} aoFechar={aoFechar} titulo="Título de Emérito" subtitulo={`${oficio?.nome} · ${oficio ? mesesParaTexto(oficio.mesesServidos) : ''} de exercício`}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={enviar}>Registrar</Botao></>}>
      <p className="mb-4 text-sm text-chumbo-300">Conferido pelo voto da assembleia (CI art. 9 §1 g; 57). Não impede o exercício do cargo, se reeleito.</p>
      <Campo rotulo="Data da assembleia"><Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} /></Campo>
    </Dialogo>
  );
}

function NovoCargo({ orgao, aoFechar, aoSalvar }: { orgao: string | null; aoFechar: () => void; aoSalvar: () => void }) {
  const { catalogo } = useApp();
  const toast = useToast();
  const { dados: opcoes } = useDados<Opcao[]>(orgao ? '/membros/opcoes' : null);
  const [v, setV] = useState<Record<string, string>>({});
  useEffect(() => {
    if (orgao) {
      const y = Number(hoje().slice(0, 4));
      setV({ orgao, cargo: catalogo?.cargos[orgao]?.cargos[0] ?? '', inicio: hoje(), fim: `${y + 1}${hoje().slice(4)}` });
    }
  }, [orgao, catalogo]);
  const enviar = async () => {
    try {
      await api.post('/governo/cargos', v);
      toast('ok', 'Cargo registrado.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };
  const def = orgao ? catalogo?.cargos[orgao] : null;
  return (
    <Dialogo aberto={!!orgao} aoFechar={aoFechar} titulo={`Cargo — ${def?.rotulo ?? ''}`} subtitulo={def?.base}
      rodape={<><Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao><Botao variante="primario" onClick={enviar}>Registrar</Botao></>}>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Cargo" obrigatorio>
          <Selecao value={v.cargo ?? ''} onChange={(e) => setV({ ...v, cargo: e.target.value })}>{def?.cargos.map((c) => <option key={c}>{c}</option>)}</Selecao>
        </Campo>
        <Campo rotulo="Membro">
          <Selecao value={v.pessoa_id ?? ''} onChange={(e) => setV({ ...v, pessoa_id: e.target.value })}>
            <option value="">— informar nome —</option>
            {opcoes?.filter((o) => o.noRol && o.rol === 'comungante').map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </Selecao>
        </Campo>
        {!v.pessoa_id && <Campo rotulo="Nome" className="col-span-2"><Entrada value={v.nome_livre ?? ''} onChange={(e) => setV({ ...v, nome_livre: e.target.value })} placeholder="Ex.: pastor que não consta do rol local" /></Campo>}
        <Campo rotulo="Início" obrigatorio><Entrada type="date" value={v.inicio ?? ''} onChange={(e) => setV({ ...v, inicio: e.target.value })} /></Campo>
        <Campo rotulo="Fim"><Entrada type="date" value={v.fim ?? ''} onChange={(e) => setV({ ...v, fim: e.target.value })} /></Campo>
      </div>
      {!opcoes && <Vazio titulo="Carregando membros…" />}
    </Dialogo>
  );
}
