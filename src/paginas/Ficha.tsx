import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Plus, Undo2, Phone, Mail, MapPin, Droplets, Users, Landmark, CheckCircle2, XCircle, AlertTriangle, CircleDashed, FileDown, Heart, FileText, Network, GraduationCap, ScrollText } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useDados, useToast } from '../lib/contexto';
import type { Evento, FichaMembro, Familiar } from '../lib/tipos';
import { dataBR, mesesParaTexto } from '../lib/formato';
import { AreaTexto, Avatar, Barra, Botao, Campo, Cartao, Carregando, Dialogo, FalhaCarga, ItemAlerta, Selo, TOM_SITUACAO, cx } from '../components/ui';
import { FormMembro } from '../components/FormMembro';
import { Movimentar } from '../components/Movimentar';
import { EmitirDocumento } from '../components/EmitirDocumento';
import { HistoricoPastoral } from '../components/HistoricoPastoral';

const ESTADO_CIVIL: Record<string, string> = {
  solteiro: 'Solteiro(a)',
  casado: 'Casado(a)',
  uniao_estavel: 'Em união estável',
  viuvo: 'Viúvo(a)',
  divorciado: 'Divorciado(a)',
  separado: 'Separado(a)',
};

const COR_GRUPO: Record<string, string> = {
  admissao: 'bg-ouro-500 ring-ouro-500/30',
  transferencia: 'bg-sky-400 ring-sky-400/30',
  disciplina: 'bg-red-400 ring-red-400/30',
  situacao: 'bg-chumbo-400 ring-chumbo-400/30',
  demissao: 'bg-chumbo-300 ring-chumbo-300/30',
  correcao: 'bg-carvao-700 ring-chumbo-600',
};

export function Ficha() {
  const { id } = useParams();
  const nav = useNavigate();
  const { dados: f, erro, carregando, recarregar } = useDados<FichaMembro>(`/membros/${id}`);
  const [editar, setEditar] = useState(false);
  const [mover, setMover] = useState(false);
  const [retificar, setRetificar] = useState<Evento | null>(null);
  const [emitir, setEmitir] = useState(false);
  const toast = useToast();
  const alvoDoc = useMemo(() => (f ? { id: f.pessoa.id, nome: f.pessoa.nome } : null), [f]);

  const gerarFormulario = async () => {
    try {
      const caminho = await api.baixar('/cadastros/formulario', { alvo_id: Number(id) });
      if (caminho) toast('ok', 'Formulário salvo. Envie o arquivo para a pessoa (WhatsApp, e-mail…).');
    } catch (err) {
      toast('erro', (err as ApiErro).message);
    }
  };

  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !f) return <Carregando />;
  if (!f) return null;
  const { pessoa: p, estado: e } = f;
  const endereco = [p.logradouro && `${p.logradouro}${p.numero ? ', ' + p.numero : ''}`, p.complemento, p.bairro, p.cidade && `${p.cidade}${p.uf ? '/' + p.uf : ''}`, p.cep].filter(Boolean).join(' · ');

  return (
    <>
      <button onClick={() => nav(-1)} className="mb-5 flex items-center gap-1.5 text-xs text-chumbo-400 hover:text-chumbo-200">
        <ArrowLeft className="size-3.5" /> Voltar
      </button>

      {/* Cabeçalho da ficha */}
      <div className="mb-6 flex flex-wrap items-center gap-5">
        <Avatar nome={p.nome} tamanho="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="titulo text-4xl leading-tight">{p.nome}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Selo tom={TOM_SITUACAO[e.situacao]}>{e.situacaoRotulo}</Selo>
            {e.noRol && <Selo tom={e.rol === 'comungante' ? 'ouro' : 'info'}>{e.rol === 'comungante' ? 'Membro comungante' : 'Membro não comungante'}</Selo>}
            {e.afastamentoPreventivo && <Selo tom="perigo">preventivo</Selo>}
            {e.cartaExpedida && <Selo tom="info">Carta expedida → {e.cartaExpedida.destino}</Selo>}
            {f.oficios.map((o) => o.ativos.length > 0 && <Selo key={o.id} tom="ouro"><Landmark className="size-3" /> {o.ativos[0].funcao_rotulo}</Selo>)}
            {!p.civilmente_capaz && <Selo tom="alerta">Civilmente incapaz</Selo>}
            {p.congregacao && <Selo>{p.congregacao}</Selo>}
          </div>
        </div>
        <div className="flex gap-2">
          <Botao onClick={() => setEditar(true)}><Pencil className="size-4" /> Editar dados</Botao>
          <Botao onClick={() => setEmitir(true)}><FileText className="size-4" /> Carta ou certidão</Botao>
          <Botao variante="primario" onClick={() => setMover(true)}><Plus className="size-4" /> Movimentação</Botao>
        </div>
      </div>

      {p.cadastro_aberto && (
        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-ouro-600/50 bg-ouro-900/15 px-5 py-4">
          <CircleDashed className="size-5 shrink-0 text-ouro-400" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ouro-200">Cadastro em aberto</p>
            <p className="text-xs text-chumbo-400">
              {f.familia.citado_por ? <>Citado no cadastro de <Link to={`/membros/${f.familia.citado_por.id}`} className="text-ouro-300 hover:underline">{f.familia.citado_por.nome}</Link>. </> : null}
              Complete aqui ou envie o formulário personalizado para a própria pessoa preencher — o cadastro é aproveitado, sem duplicar.
            </p>
          </div>
          <div className="flex gap-2">
            <Botao tamanho="sm" onClick={gerarFormulario}><FileDown className="size-4" /> Gerar formulário para esta pessoa</Botao>
            <Botao tamanho="sm" variante="primario" onClick={() => setEditar(true)}>Completar cadastro</Botao>
          </div>
        </div>
      )}

      {e.alertas.length > 0 && (
        <div className="mb-6 rounded-xl border border-amber-900/50 bg-amber-950/15 px-5 py-1.5">
          <div className="divide-y divide-amber-900/30">{e.alertas.map((a, i) => <ItemAlerta key={i} a={a} />)}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <Cartao titulo="Situação eclesiástica">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
              <Info rotulo="Idade">{e.idade != null ? `${e.idade} anos` : '—'}</Info>
              <Info rotulo="Nascimento">{dataBR(p.nascimento)}</Info>
              <Info rotulo={e.noRol ? 'Membro desde' : 'Admissão'}>{dataBR(e.dataAdmissao)}</Info>
              <Info rotulo="Recepção como comungante" dica="Base da carência (CI art. 13 §2)">{dataBR(e.dataRecepcao)}</Info>
              {e.demissao && <Info rotulo="Desligamento">{dataBR(e.demissao.data)}</Info>}
              {e.afastadoAte && <Info rotulo="Afastamento até">{dataBR(e.afastadoAte)}</Info>}
              {e.rolSeparadoDesde && <Info rotulo="Rol separado desde">{dataBR(e.rolSeparadoDesde)}</Info>}
              {e.cartaExpedida && <Info rotulo="Carta válida até">{dataBR(e.cartaExpedida.validaAte)}</Info>}
            </dl>
            {f.elegibilidadeOficial && (
              <div className="mt-5 rounded-lg border border-carvao-700 bg-carvao-900/50 p-3.5">
                <p className="flex items-center gap-2 text-xs font-medium text-chumbo-200">
                  {f.elegibilidadeOficial.elegivel ? <CheckCircle2 className="size-4 text-emerald-400" /> : f.elegibilidadeOficial.excecaoPossivel ? <AlertTriangle className="size-4 text-amber-400" /> : <XCircle className="size-4 text-chumbo-500" />}
                  {f.elegibilidadeOficial.elegivel
                    ? 'Pode ser votado para presbítero ou diácono'
                    : f.elegibilidadeOficial.excecaoPossivel
                      ? 'Elegível ao oficialato apenas por exceção do Conselho'
                      : 'Ainda não pode ser votado para o oficialato'}
                </p>
                {f.elegibilidadeOficial.motivos.map((m, i) => <p key={i} className="mt-1.5 pl-6 text-[11px] text-chumbo-400">{m}</p>)}
                {f.elegibilidadeOficial.ressalvas.map((m, i) => <p key={'r' + i} className="mt-1.5 pl-6 text-[11px] text-amber-300/80">{m}</p>)}
              </div>
            )}
          </Cartao>

          <Cartao titulo="Dados pessoais">
            <div className="space-y-3.5 text-sm">
              <Linha icone={<Phone className="size-4" />}>{[p.telefone, p.telefone2].filter(Boolean).join(' · ') || '—'}</Linha>
              <Linha icone={<Mail className="size-4" />}>{p.email || '—'}</Linha>
              <Linha icone={<MapPin className="size-4" />}>{endereco || '—'}</Linha>
              <Linha icone={<Droplets className="size-4" />}>
                {p.batismo_tipo ? `Batizado na ${p.batismo_tipo === 'infancia' ? 'infância' : 'idade adulta'}` : 'Batismo não informado'}
                {p.batismo_data && ` em ${dataBR(p.batismo_data)}`}
                {p.batismo_igreja && <span className="text-chumbo-500"> · {p.batismo_igreja}</span>}
              </Linha>
              <Linha icone={<Users className="size-4" />}>
                <span>{ESTADO_CIVIL[p.estado_civil ?? ''] ?? 'Estado civil não informado'}</span>
                {p.data_casamento && <span className="text-chumbo-500"> · casamento em {dataBR(p.data_casamento)}</span>}
              </Linha>
              {p.observacoes && <p className="rounded-md bg-carvao-900/60 p-3 text-xs whitespace-pre-line text-chumbo-300">{p.observacoes}</p>}
            </div>
          </Cartao>

          <Cartao titulo="Família" acao={<button onClick={() => setEditar(true)} className="text-xs text-ouro-400 hover:text-ouro-300">Editar</button>}>
            <div className="space-y-2.5 text-sm">
              <ParenteLinha icone={<Heart className="size-4" />} papel="Cônjuge" pessoa={f.familia.conjuge} nome={f.familia.conjuge_nome} />
              <ParenteLinha icone={<Users className="size-4" />} papel="Pai" pessoa={f.familia.pai} nome={f.familia.pai_nome} />
              <ParenteLinha icone={<Users className="size-4" />} papel="Mãe" pessoa={f.familia.mae} nome={f.familia.mae_nome} />
              {f.familia.filhos.length > 0 ? (
                f.familia.filhos.map((c) => <ParenteLinha key={c.id} icone={<Users className="size-4" />} papel={c.genero === 'F' ? 'Filha' : c.genero === 'M' ? 'Filho' : 'Filho(a)'} pessoa={c} />)
              ) : (
                <p className="pl-7 text-xs text-chumbo-500">Nenhum filho vinculado.</p>
              )}
            </div>
          </Cartao>

          <HistoricoPastoral pessoaId={p.id} />

          {!!f.funcoesIgreja?.length && (
            <Cartao titulo={<span className="flex items-center gap-2"><Network className="size-4 text-ouro-500" /> Funções na igreja</span>} acao={<Link to="/funcoes" className="text-xs text-ouro-400">Funções</Link>}>
              <ul className="space-y-2">
                {f.funcoesIgreja.map((x) => (
                  <li key={x.id} className={cx('flex items-center justify-between gap-3 text-sm', !x.ativa && 'opacity-50')}>
                    <span className="text-chumbo-200">{x.funcao} <span className="text-chumbo-500">·</span> {x.sigla ?? x.grupo}</span>
                    <span className="text-[11px] text-chumbo-500">{x.inicio ? dataBR(x.inicio) : ''}{x.fim ? ` – ${dataBR(x.fim)}` : x.inicio ? ' – atual' : ''}</span>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          {!!f.ebd?.length && (
            <Cartao titulo={<span className="flex items-center gap-2"><GraduationCap className="size-4 text-ouro-500" /> Escola Dominical</span>} acao={<Link to="/ebd" className="text-xs text-ouro-400">Classes</Link>}>
              <ul className="space-y-2">
                {f.ebd.map((x) => (
                  <li key={x.id} className={cx('flex items-center justify-between gap-3 text-sm', x.ativa ? 'text-chumbo-200' : 'text-chumbo-400')}>
                    <span>{x.classe}{x.papel === 'professor' && ', professor(a)'}{!!x.chamadas && <span className="ml-2 text-xs text-chumbo-400">{x.presencas} de {x.chamadas} aulas</span>}</span>
                    <span className="text-[11px] text-chumbo-400">{dataBR(x.inicio)}{x.fim ? ` – ${dataBR(x.fim)}` : ' – atual'}</span>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          {!!f.documentos?.length && (
            <Cartao titulo={<span className="flex items-center gap-2"><FileText className="size-4 text-ouro-500" /> Cartas e certidões</span>}>
              <ul className="space-y-1.5">
                {f.documentos.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
                    <Link to={`/imprimir/documento/${d.id}`} className={cx('text-chumbo-200 hover:text-ouro-300', d.cancelado_em && 'line-through opacity-60')}>{d.titulo.charAt(0) + d.titulo.slice(1).toLowerCase()} nº {String(d.numero).padStart(3, '0')}/{d.ano}</Link>
                    <span className="text-[11px] text-chumbo-500">{dataBR(d.emitido_em)}</span>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}

          {f.oficios.length > 0 && (
            <Cartao titulo="Ofícios e mandatos" acao={<Link to="/governo" className="text-xs text-ouro-400">Governo</Link>}>
              {f.oficios.map((o) => (
                <div key={o.id} className="mb-4 last:mb-0">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-white capitalize">{o.oficio === 'presbitero' ? 'Presbítero' : o.oficio === 'diacono' ? 'Diácono' : 'Ministro'}</p>
                    {o.emerito && <Selo tom="ouro">Emérito</Selo>}
                  </div>
                  <p className="text-xs text-chumbo-500">Ordenado em {dataBR(o.data_ordenacao)} · {mesesParaTexto(o.mesesServidos)} de exercício</p>
                  <ul className="mt-2 space-y-1.5">
                    {o.mandatos.map((m) => (
                      <li key={m.id} className="text-xs text-chumbo-400">
                        <span className="text-chumbo-300">{dataBR(m.inicio)} – {dataBR(m.encerrado_em ?? m.fim_previsto)}</span>
                        <span className="ml-2">{m.encerrado_em ? m.motivo_encerramento : m.estado.rotulo}</span>
                        {!m.encerrado_em && m.progresso != null && <div className="mt-1"><Barra valor={m.progresso} tom={m.estado.codigo === 'renovar' ? 'alerta' : m.estado.codigo === 'vencido' ? 'perigo' : 'ouro'} /></div>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Cartao>
          )}
        </div>

        <Cartao className="lg:col-span-3" titulo="Linha do tempo eclesiástica" subtitulo="Registro imutável — retificações ficam visíveis no histórico">
          {f.eventos.length === 0 && (
            <p className="text-sm text-chumbo-400">
              Nenhuma movimentação: esta pessoa ainda não foi recebida como membro. Quando o Conselho a receber, registre a recepção em <b className="text-chumbo-200">Movimentação</b>.
            </p>
          )}
          <ol className="relative ml-2 border-l border-carvao-700">
            {[...f.eventos].reverse().map((ev) => (
              <li key={ev.id} className={cx('group relative pb-6 pl-7 last:pb-0', ev.retificado && 'opacity-45')}>
                <span className={cx('absolute top-1.5 -left-[5px] size-2.5 rounded-full ring-4', COR_GRUPO[ev.grupo] ?? COR_GRUPO.situacao)} />
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] tracking-wide text-chumbo-500 tabular-nums">{dataBR(ev.data)}</p>
                    <p className={cx('font-medium text-white', ev.retificado && 'line-through')}>{ev.rotulo}</p>
                    {ev.igreja_relacionada && <p className="text-sm text-chumbo-300">{ev.grupo === 'admissao' ? 'De: ' : 'Para: '}{ev.igreja_relacionada}</p>}
                    {ev.data_fim && <p className="text-sm text-chumbo-300">Até {dataBR(ev.data_fim)}</p>}
                    {ev.data_documento && <p className="text-xs text-chumbo-400">Carta de {dataBR(ev.data_documento)}</p>}
                    {ev.tipo === 'retificacao' && <p className="text-sm text-chumbo-300">Anula o lançamento nº {ev.retifica_id}</p>}
                    {ev.observacao && <p className="mt-0.5 text-sm text-chumbo-400 italic">{ev.observacao}</p>}
                    <p className="mt-1 text-[11px] text-chumbo-500">
                      {ev.base !== '—' && <span className="text-ouro-600">{ev.base}</span>}
                      {ev.ata_referencia && <span> · {ev.ata_referencia}</span>}
                      <span> · lançamento nº {ev.id}</span>
                    </p>
                    {ev.ata && (
                      <Link to={`/atas/${ev.ata.id}`} className="mt-1 inline-flex items-center gap-1 text-[11px] text-ouro-400 hover:text-ouro-300">
                        <ScrollText className="size-3" /> Registrada na ata nº {ev.ata.numero} do Conselho ({dataBR(ev.ata.data)}){ev.ata.status === 'rascunho' ? ' — rascunho' : ''}
                      </Link>
                    )}
                  </div>
                  {ev.tipo !== 'retificacao' && !ev.retificado && (
                    <button onClick={() => setRetificar(ev)} className="flex items-center gap-1 rounded px-2 py-1 text-[11px] text-chumbo-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-carvao-700 hover:text-chumbo-200 focus:opacity-100">
                      <Undo2 className="size-3" /> Retificar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Cartao>
      </div>

      <FormMembro aberto={editar} pessoa={p} familia={f.familia} aoFechar={() => setEditar(false)} aoSalvar={() => { setEditar(false); recarregar(); }} />
      <Movimentar ficha={f} aberto={mover} aoFechar={() => setMover(false)} aoSalvar={() => { setMover(false); recarregar(); }} />
      <Retificar evento={retificar} aoFechar={() => setRetificar(null)} aoSalvar={() => { setRetificar(null); recarregar(); }} />
      <EmitirDocumento aberto={emitir} aoFechar={() => { setEmitir(false); recarregar(); }} pessoa={alvoDoc} />
    </>
  );
}

function ParenteLinha({ icone, papel, pessoa, nome }: { icone: ReactNode; papel: string; pessoa: Familiar | null; nome?: string | null }) {
  if (!pessoa && !nome) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="text-chumbo-500">{icone}</span>
      <span className="w-14 shrink-0 text-xs text-chumbo-500">{papel}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {pessoa ? (
          <Link to={`/membros/${pessoa.id}`} className="truncate text-chumbo-200 hover:text-ouro-300">{pessoa.nome}</Link>
        ) : (
          <span className="truncate text-chumbo-400" title="Só o nome, sem cadastro">{nome}</span>
        )}
        {pessoa?.cadastro_aberto && <Selo tom="alerta"><CircleDashed className="size-3" /> em aberto</Selo>}
        {pessoa?.nascimento && <span className="text-[11px] text-chumbo-500 tabular-nums">{dataBR(pessoa.nascimento)}</span>}
      </div>
    </div>
  );
}

function Info({ rotulo, children, dica }: { rotulo: string; children: ReactNode; dica?: string }) {
  return (
    <div title={dica}>
      <dt className="text-[11px] text-chumbo-500">{rotulo}</dt>
      <dd className="mt-0.5 text-chumbo-200 tabular-nums">{children}</dd>
    </div>
  );
}

function Linha({ icone, children }: { icone: ReactNode; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-chumbo-500">{icone}</span>
      <div className="min-w-0 flex-1 text-chumbo-200">{children}</div>
    </div>
  );
}

function Retificar({ evento, aoFechar, aoSalvar }: { evento: Evento | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const toast = useToast();
  const enviar = async () => {
    setSalvando(true);
    try {
      await api.post(`/movimentacoes/${evento!.id}/retificar`, { motivo });
      toast('ok', 'Lançamento retificado.');
      setMotivo('');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Dialogo
      aberto={!!evento}
      aoFechar={aoFechar}
      titulo="Retificar lançamento"
      subtitulo={evento ? `${evento.rotulo} de ${dataBR(evento.data)} (nº ${evento.id})` : ''}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="perigo" onClick={enviar} carregando={salvando} disabled={motivo.trim().length < 5}>Retificar</Botao>
        </>
      }
    >
      <p className="mb-4 text-sm text-chumbo-300">
        O lançamento original não é apagado: ele permanece no histórico, riscado, junto com o registro da retificação e seu motivo. A situação do membro é recalculada sem ele.
      </p>
      <Campo rotulo="Motivo" obrigatorio>
        <AreaTexto value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Ex.: data lançada incorretamente; lançado na ficha errada…" />
      </Campo>
    </Dialogo>
  );
}
