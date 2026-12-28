// Relatórios anuais ao Presbitério, nos modelos da IPB: o da igreja (CI art. 68) e o do ministro.
// O do ministro fica sob a senha do gabinete pastoral.

import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDown, CheckCircle2, History, Info, OctagonAlert, Plus, Printer, Save, Trash2, TriangleAlert, Wallet } from 'lucide-react';
import { api, ApiErro, ponte } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { dataBR, tempoDesde } from '../lib/formato';
import {
  anoSugerido, brl, calcularTotais, campos, camposDaSecao, comEdicao, conferir, hmt, useRelatorio, valorTexto, vazio,
  type CampoRel, type Congregacao, type RelatorioIgreja, type RelatorioMinistro, type SecaoRel, type Valor, type Valores,
} from '../lib/relatorioAnual';
import { falta, GrupoCampos, ListaCampos, LinhaCampo, type Edicao } from '../components/CampoRelatorio';
import { Confirmar } from '../components/Confirmar';
import { BotaoExcel, CartaoModelo, useModelos } from '../components/ModeloIPB';
import { PortaoArea, PortaoCompacto, useArea } from '../components/PortaoArea';
import { Abas, Botao, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Vazio, cx } from '../components/ui';

type Aba = 'igreja' | 'ministro';
const PARTES = ['conselho', 'estatistica', 'geral'] as const;
type Parte = (typeof PARTES)[number];
const SEM_EDICAO: Valores = {};

/** Ano, aba e parte ficam no endereço: voltar da impressão cai no mesmo lugar. */
function useLugar() {
  const [q, setQ] = useSearchParams();
  const ano = Number(q.get('ano')) || anoSugerido();
  const ir = (novo: Record<string, string | number>) => setQ((x) => { for (const [k, v] of Object.entries(novo)) x.set(k, String(v)); return x; }, { replace: true });
  return { q, ano, ir };
}

export function RelatorioAnual() {
  const { q, ir } = useLugar();
  const aba: Aba = q.get('aba') === 'ministro' ? 'ministro' : 'igreja';
  const [acoes, setAcoes] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <Cabecalho
        sobretitulo="Conselho e secretaria"
        titulo="Relatórios anuais"
        subtitulo="Os modelos da IPB, preenchidos com o que o Rol já sabe. Podem ser gerados em qualquer época do ano, e todos os campos podem ser editados."
        acoes={<div ref={setAcoes} className="flex flex-wrap gap-2" />}
      />
      <Abas<Aba> abas={[{ id: 'igreja', rotulo: 'Igreja e congregações' }, { id: 'ministro', rotulo: 'Ministro' }]} ativa={aba} aoMudar={(a) => ir({ aba: a })} />
      <div className="mt-6">
        {aba === 'igreja' ? <Igreja acoes={acoes} /> : <PortaoArea area="gabinete"><Ministro acoes={acoes} /></PortaoArea>}
      </div>
    </>
  );
}

function EscolherAno({ ano, aoMudar }: { ano: number; aoMudar: (a: number) => void }) {
  const este = new Date().getFullYear();
  return (
    <Campo rotulo="Ano" className="w-28">
      <Selecao value={ano} onChange={(e) => aoMudar(Number(e.target.value))}>
        {Array.from({ length: 6 }, (_, i) => este - i).map((a) => <option key={a}>{a}</option>)}
      </Selecao>
    </Campo>
  );
}

function Situacao({ feitos, total, sujo, salvo, aoProximo, children }: { feitos: number; total: number; sujo: boolean; salvo: string | null; aoProximo: () => void; children?: ReactNode }) {
  const faltam = total - feitos;
  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-chumbo-300">
      {children}
      <p>{faltam ? <><b className="text-white">{feitos} de {total}</b> campos preenchidos.</> : <span className="flex items-center gap-2"><CheckCircle2 className="size-4 text-emerald-400" aria-hidden /> Tudo preenchido.</span>}</p>
      {faltam > 0 && <button type="button" onClick={aoProximo} className="inline-flex items-center gap-1 text-ouro-300 hover:text-ouro-200"><ArrowDown className="size-3.5" aria-hidden /> Ir ao próximo que falta</button>}
      <p className="text-xs text-chumbo-400" aria-live="polite">{sujo ? 'Há alterações por salvar.' : salvo ? `Salvo ${tempoDesde(salvo)}.` : ''}</p>
    </div>
  );
}

/** Leva ao próximo campo vazio da tela, a partir de onde se está. */
function proximoVazio() {
  const lista = [...document.querySelectorAll<HTMLElement>('[data-falta]')];
  const i = lista.indexOf(document.activeElement as HTMLElement);
  const alvo = lista[i + 1] ?? lista[0];
  alvo?.scrollIntoView({ block: 'center' });
  alvo?.focus({ preventScroll: true });
  return !!alvo;
}

/** Botões no cabeçalho da página, desenhados pela aba aberta. */
function Acoes({ alvo, children }: { alvo: HTMLDivElement | null; children: ReactNode }) {
  return alvo ? createPortal(children, alvo) : null;
}

const NIVEL = { ok: [CheckCircle2, 'text-emerald-400'], aviso: [TriangleAlert, 'text-amber-400'], erro: [OctagonAlert, 'text-red-400'] } as const;

// ------------------------------------------------------------------ igreja e congregações
function Igreja({ acoes }: { acoes: HTMLDivElement | null }) {
  const nav = useNavigate();
  const toast = useToast();
  const { recarregar: recarregarApp } = useApp();
  const { q, ano, ir } = useLugar();
  const m = useModelos();
  const r = useRelatorio<RelatorioIgreja>(`/relatorio-anual/${ano}`);
  const [tesouraria, setTesouraria] = useState(false);
  const { rel } = r;
  // A igreja ou uma das congregações: mesma tela, respostas e arquivo próprios.
  const cong = rel?.anexos.find((a) => a.chave === q.get('congregacao')) ?? null;
  const base = cong ?? rel;
  const editados = cong ? r.anexos[cong.chave] ?? SEM_EDICAO : r.editados;
  const valores = useMemo(() => (base ? comEdicao(base, editados) : {}), [base, editados]);
  const tot = useMemo(() => (rel ? calcularTotais(rel.modelo, valores) : null), [rel, valores]);
  if (r.erro) return <FalhaCarga erro={r.erro} />;
  if (!rel || !base || !tot) return <Carregando />;

  const mudar = (id: string, v: Valor) => (cong ? r.mudarAnexo(cong.chave, id, v) : r.mudar(id, v));
  const parte = PARTES.find((p) => p === q.get('parte')) ?? 'conselho';
  const secoesDe = (p: Parte) => rel.modelo.find((x) => x.parte === p)?.secoes ?? [];
  const esperado = (c: CampoRel) => !(cong && c.daIgreja);
  const contam = (p: Parte) => secoesDe(p).flatMap(camposDaSecao).filter((c) => c.tipo !== 'total' && !c.opcional && esperado(c));
  const contados = PARTES.flatMap(contam);
  const e: Edicao = { base, valores, editados, tot, ano, anterior: base.anterior, esperado, mudar };

  const salvar = async () => {
    try {
      await r.salvar();
      return true;
    } catch (x) {
      toast('erro', (x as ApiErro).message);
      return false;
    }
  };
  const irAoProximo = () => {
    if (proximoVazio()) return;
    const outra = PARTES.find((p) => p !== parte && contam(p).some((c) => falta(c, e)));
    if (!outra) return;
    ir({ parte: outra });
    setTimeout(proximoVazio, 150);
  };
  const puxarTesouraria = async () => {
    try {
      const t = await api.get<{ valores: Record<string, number> }>(`/tesouraria/relatorio-presbiterio?ano=${ano}`);
      for (const [id, v] of Object.entries(t.valores)) r.mudar(id, v);
      setTesouraria(false);
      toast('ok', 'Valores da tesouraria preenchidos. Confira e salve.');
    } catch (x) {
      if ((x as ApiErro).status === 423) setTesouraria(true);
      else toast('erro', (x as ApiErro).message);
    }
  };
  const identAjustada = cong ? [] : campos(rel.modelo).filter((c) => c.id in NO_CADASTRO && !vazio(valores[c.id]) && valores[c.id] !== rel.calculados[c.id]);
  const levarAoCadastro = async () => {
    const novo: Record<string, Valor> = {};
    for (const c of identAjustada) novo[NO_CADASTRO[c.id]] = valores[c.id];
    if ('endereco' in novo) novo.endereco = [valores.ident_logradouro, valores.ident_numero].filter((x) => !vazio(x)).join(', ');
    try {
      await api.put('/sistema/igreja', novo);
      if (await salvar()) await r.recarregar();
      recarregarApp();
      toast('ok', 'Cadastro da igreja atualizado. Vale para os próximos relatórios e documentos.');
    } catch (x) {
      toast('erro', (x as ApiErro).message);
    }
  };
  const conferencia = conferir(rel.modelo, base, valores, tot);
  const extra = (c: CampoRel): ReactNode => {
    if ((c.id === 'mandatos_presbiteros' || c.id === 'mandatos_diaconos') && base.mandatosVencer.length) {
      const nomes = base.mandatosVencer.filter((x) => x.nome.startsWith(c.id === 'mandatos_presbiteros' ? 'Presb.' : 'Diác.')).map((x) => `${x.nome} (${dataBR(x.fim)})`);
      return nomes.length ? <span>{nomes.join(', ')}.</span> : null;
    }
    if (c.id === 'desp_dizimo_sc') {
      const sugerido = Math.round(((Number(valores.rec_dizimos) || 0) + (Number(valores.rec_ofertas) || 0)) * 10) / 100;
      return sugerido > 0 && valores.desp_dizimo_sc !== sugerido ? <button type="button" onClick={() => mudar(c.id, sugerido)} className="ml-1 text-ouro-300 hover:text-ouro-200">Usar {brl(sugerido)}</button> : null;
    }
    return null;
  };

  return (
    <>
      <Acoes alvo={acoes}>
        <Botao disabled={!r.sujo} carregando={r.salvando} onClick={async () => (await salvar()) && toast('ok', 'Relatório salvo.')}><Save className="size-4" /> Salvar</Botao>
        <Botao onClick={async () => (await salvar()) && nav(`/imprimir/relatorio-anual/${ano}${cong ? `?congregacao=${encodeURIComponent(cong.chave)}` : ''}`)}><Printer className="size-4" /> Imprimir ou PDF</Botao>
        <BotaoExcel tipo="igreja" m={m} url="/relatorio-anual/planilha" corpo={{ ano, anexo: cong?.chave }} antes={salvar} rotulo={cong ? 'Excel da congregação' : 'Excel da igreja'} />
      </Acoes>

      <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
        <EscolherAno ano={ano} aoMudar={(a) => ir({ ano: a })} />
        <Situacao feitos={contados.filter((c) => !falta(c, e)).length} total={contados.length} sujo={r.sujo} salvo={rel.atualizado_em} aoProximo={irAoProximo} />
      </div>
      {rel.emCurso && <p className="mb-6 flex gap-2.5 text-sm text-chumbo-300"><Info className="mt-0.5 size-4 shrink-0 text-sky-400" aria-hidden /> O ano ainda não terminou: os números são os de hoje, {dataBR(rel.fim)}. Gere o definitivo depois de 31 de dezembro.</p>}

      <Escolher rel={rel} r={r} ano={ano} cong={cong} salvar={salvar} aoEscolher={(chave) => ir({ congregacao: chave ?? '' })} />

      <div className="mb-6">
        <Abas<Parte>
          ativa={parte}
          aoMudar={(p) => ir({ parte: p })}
          abas={PARTES.map((p) => ({ id: p, rotulo: { conselho: cong ? 'Congregação' : 'Conselho', estatistica: 'Cadastro e estatística', geral: 'Identificação e assinatura' }[p] }))}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {secoesDe(parte).map((s) => (
            <Cartao
              key={`${cong?.chave ?? ''}/${s.id}`}
              titulo={s.titulo}
              subtitulo={cong && s.id === 'identificacao' ? 'O que você escrever aqui se repete no relatório do ano que vem.' : s.subtitulo}
              acao={s.id === 'financas' && !cong ? <Botao tamanho="sm" onClick={puxarTesouraria}><Wallet className="size-3.5" /> Preencher com a tesouraria</Botao>
                : s.id === 'identificacao' && identAjustada.length ? <Botao tamanho="sm" onClick={levarAoCadastro}>Atualizar o cadastro da igreja</Botao> : undefined}
            >
              <Grupos s={s} e={e} extra={extra} />
            </Cartao>
          ))}
        </div>
        <div className="space-y-6 self-start lg:sticky lg:top-6">
          {conferencia.length > 0 && (
            <Cartao titulo="Conferência">
              <ul className="space-y-3 text-sm text-chumbo-200">
                {conferencia.map((c) => {
                  const [Icone, cor] = NIVEL[c.nivel];
                  return <li key={c.texto} className="flex gap-2.5"><Icone className={cx('mt-0.5 size-4 shrink-0', cor)} aria-hidden /> <span>{c.texto}</span></li>;
                })}
              </ul>
            </Cartao>
          )}
          <CartaoModelo tipo="igreja" m={m} />
          <button type="button" onClick={() => exportarCsv(rel, cong?.nome ?? null, valores, tot, toast)} className="text-xs text-chumbo-400 hover:text-chumbo-200">Exportar uma planilha simples (CSV)</button>
        </div>
      </div>

      <Dialogo aberto={tesouraria} aoFechar={() => setTesouraria(false)} titulo="Preencher com a tesouraria" largura="max-w-md">
        <PortaoCompacto area="tesouraria" criarEm="/tesouraria">
          <div className="space-y-4 text-sm text-chumbo-300">
            <p>A tesouraria está aberta. Os valores de {ano} entram no movimento financeiro e você ainda pode editar cada um.</p>
            <Botao variante="primario" onClick={puxarTesouraria}>Preencher</Botao>
          </div>
        </PortaoCompacto>
      </Dialogo>
    </>
  );
}

const Grupos = ({ s, e, extra }: { s: SecaoRel; e: Edicao; extra?: (c: CampoRel) => ReactNode }) => (
  <div className="space-y-7">{s.grupos.map((g, i) => <GrupoCampos key={i} g={g} e={e} extra={extra} />)}</div>
);

/** Campos da identificação → cadastro da igreja. */
const NO_CADASTRO: Record<string, string> = {
  ident_nome: 'nome', ident_logradouro: 'endereco', ident_numero: 'endereco', ident_complemento: 'complemento', ident_bairro: 'bairro', ident_cidade: 'cidade', ident_uf: 'uf', ident_cep: 'cep',
  ident_telefone: 'telefone', ident_email: 'email', ident_data_organizacao: 'data_organizacao', ident_cnpj: 'cnpj', ident_site: 'site', ident_sinodo: 'sinodo', ident_presbiterio: 'presbiterio',
};

async function exportarCsv(rel: RelatorioIgreja, congregacao: string | null, valores: Valores, tot: ReturnType<typeof calcularTotais>, toast: (t: 'ok' | 'erro', m: string) => void) {
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const linhas = [['Parte', 'Seção', 'Item', 'Homens', 'Mulheres', 'Total / Valor']];
  for (const p of rel.modelo) for (const s of p.secoes) for (const g of s.grupos) for (const c of g.campos) {
    const x = c.tipo === 'hmt' ? hmt(valores[c.id]) : null;
    linhas.push([p.titulo, `${s.titulo}${g.titulo ? ` / ${g.titulo}` : ''}`, c.rotulo, x ? String(x.h) : '', x ? String(x.m) : '', valorTexto(c, valores, tot)]);
  }
  const r = await ponte().salvarTexto(`Relatorio ao Presbiterio ${rel.ano}${congregacao ? ` - ${congregacao}` : ''}.csv`, `\ufeff${linhas.map((l) => l.map(esc).join(';')).join('\r\n')}`);
  if (r.caminho) toast('ok', `Planilha salva em ${r.caminho}`);
}

// ------------------------------------------------------------------ de quem é o relatório
function Escolher({ rel, r, ano, cong, salvar, aoEscolher }: { rel: RelatorioIgreja; r: ReturnType<typeof useRelatorio<RelatorioIgreja>>; ano: number; cong: Congregacao | null; salvar: () => Promise<boolean>; aoEscolher: (chave: string | null) => void }) {
  const toast = useToast();
  const [nova, setNova] = useState<string | null>(null);
  const [retirar, setRetirar] = useState(false);
  const acrescentar = async () => {
    try {
      if (!(await salvar())) return;
      const x = await api.post<{ chave: string; relatorio: RelatorioIgreja }>(`/relatorio-anual/${ano}/anexos`, { nome: nova });
      r.setRel(x.relatorio);
      aoEscolher(x.chave);
      setNova(null);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const remover = async () => {
    setRetirar(false);
    if (!cong || !(await salvar())) return;
    try {
      r.setRel(await api.del<RelatorioIgreja>(`/relatorio-anual/${ano}/anexos/${cong.chave}`));
      aoEscolher(null);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const noRol = (v: Valores) => (vazio(v.com_atual) && vazio(v.nc_atual) ? '' : `, ${hmt(v.com_atual).t + hmt(v.nc_atual).t} no rol`);
  const opcoes = [
    { chave: null as string | null, nome: rel.igreja.nome, texto: `Igreja${rel.anexos.length ? ' (sede)' : ''}${noRol(rel.valores)}` },
    ...rel.anexos.map((a) => ({ chave: a.chave as string | null, nome: a.nome, texto: `Congregação${noRol(a.valores)}` })),
  ];
  return (
    <Cartao
      titulo="Este relatório é de"
      subtitulo="Cada um tem o seu arquivo e conta só o que é seu: os membros da congregação não entram nos números da igreja."
      className="mb-6"
      acao={
        <div className="flex gap-1">
          {cong && <Botao variante="fantasma" tamanho="sm" onClick={() => setRetirar(true)} aria-label={`Retirar ${cong.nome} do relatório`}><Trash2 className="size-3.5" /> Retirar</Botao>}
          <Botao tamanho="sm" onClick={() => setNova('')}><Plus className="size-3.5" /> Acrescentar congregação</Botao>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="De quem é o relatório">
        {opcoes.map((o) => {
          const ativa = o.chave === (cong?.chave ?? null);
          return (
            <label key={o.chave ?? ''} className={cx('flex cursor-pointer gap-3 rounded-lg border px-4 py-3', ativa ? 'border-ouro-500/60 bg-carvao-750' : 'border-carvao-700 hover:border-chumbo-600')}>
              <input type="radio" name="comunidade" checked={ativa} onChange={() => aoEscolher(o.chave)} className="mt-0.5 size-4 shrink-0 accent-ouro-500" />
              <span className="min-w-0"><span className="block text-sm break-words text-chumbo-200">{o.nome}</span><span className="mt-0.5 block text-xs text-chumbo-400">{o.texto}</span></span>
            </label>
          );
        })}
      </div>
      <Dialogo aberto={nova !== null} aoFechar={() => setNova(null)} titulo="Acrescentar congregação" largura="max-w-md" rodape={<><Botao variante="fantasma" onClick={() => setNova(null)}>Cancelar</Botao><Botao variante="primario" disabled={!nova?.trim()} onClick={acrescentar}>Acrescentar</Botao></>}>
        <Campo rotulo="Nome da congregação" dica="As que estão nas fichas dos membros já aparecem sozinhas.">
          <Entrada autoFocus value={nova ?? ''} onChange={(e) => setNova(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && nova?.trim() && acrescentar()} />
        </Campo>
      </Dialogo>
      <Confirmar aberto={retirar} titulo="Retirar a congregação" acao="Retirar" aoFechar={() => setRetirar(false)} aoConfirmar={remover}>
        <p>{cong?.nome} sai dos relatórios de {ano}, e os membros dela passam a contar no da igreja. As fichas não mudam, e você pode acrescentá-la de novo.</p>
      </Confirmar>
    </Cartao>
  );
}

// ------------------------------------------------------------------ ministro
function Ministro({ acoes }: { acoes: HTMLDivElement | null }) {
  const nav = useNavigate();
  const toast = useToast();
  const { fechar } = useArea();
  const { q, ano, ir } = useLugar();
  const m = useModelos();
  const oficio = Number(q.get('oficio')) || null;
  const [corpo, setCorpo] = useState<{ oficio: number | null }>({ oficio });
  const r = useRelatorio<RelatorioMinistro>(`/gabinete/relatorio/${ano}${oficio ? `?oficio=${oficio}` : ''}`, corpo, true);
  const { rel, valores } = r;
  if (rel?.oficio && corpo.oficio !== rel.oficio) setCorpo({ oficio: rel.oficio });
  if (r.erro) return <FalhaCarga erro={r.erro} />;
  if (!rel) return <Carregando />;
  if (!rel.oficio) return <Cartao><Vazio titulo="Nenhum ministro cadastrado" texto="O relatório é preenchido com os dados e os atos do pastor." acao={<Link to="/governo"><Botao>Cadastrar em Oficiais e governo</Botao></Link>} /></Cartao>;

  const numeros = rel.modelo.find((p) => p.parte === 'numeros')!;
  const avaliacao = rel.modelo.find((p) => p.parte === 'avaliacao')!.secoes;
  const abas = [...avaliacao.map((s) => ({ id: s.id, rotulo: s.titulo.replace(/ (pastoral|espiritual)$/, '') })), { id: 'dados', rotulo: 'Meus dados' }];
  const secao = abas.find((a) => a.id === q.get('secao'))?.id ?? abas[0].id;
  const s = avaliacao.find((x) => x.id === secao);
  const lista = campos(rel.modelo).filter((c) => !c.opcional);
  const e: Edicao = { base: rel, valores, editados: r.editados, ano, anterior: rel.anterior, mudar: r.mudar };
  const salvar = async () => {
    try {
      await r.salvar();
      return true;
    } catch (x) {
      toast('erro', (x as ApiErro).message);
      return false;
    }
  };
  const irAoProximo = () => {
    if (proximoVazio()) return;
    const alvo = avaliacao.find((x) => x.id !== secao && x.grupos.some((g) => g.campos.some((c) => falta(c, e))))?.id ?? 'dados';
    ir({ secao: alvo });
    setTimeout(proximoVazio, 150);
  };
  const plano = s?.avaliacao ? [['Para a igreja', rel.anterior[`${s.id}_plano_igreja`]], ['Para a sua preparação', rel.anterior[`${s.id}_plano_pessoal`]]].filter(([, v]) => !vazio(v as Valor)) : [];

  return (
    <>
      <Acoes alvo={acoes}>
        <Botao disabled={!r.sujo} carregando={r.salvando} onClick={async () => (await salvar()) && toast('ok', 'Relatório salvo.')}><Save className="size-4" /> Salvar</Botao>
        <Botao onClick={async () => (await salvar()) && nav(`/imprimir/relatorio-ministro/${ano}?oficio=${rel.oficio}`)}><Printer className="size-4" /> Imprimir ou PDF</Botao>
        <BotaoExcel tipo="ministro" m={m} url="/gabinete/relatorio/planilha" corpo={{ ano, oficio: rel.oficio }} antes={salvar} />
      </Acoes>
      <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-3">
        <EscolherAno ano={ano} aoMudar={(a) => ir({ ano: a })} />
        {rel.ministros.length > 1 && (
          <Campo rotulo="Ministro" className="w-64">
            <Selecao value={rel.oficio} onChange={(x) => ir({ oficio: x.target.value })}>{rel.ministros.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</Selecao>
          </Campo>
        )}
        <Situacao feitos={lista.filter((c) => !falta(c, e)).length} total={lista.length} sujo={r.sujo} salvo={rel.atualizado_em} aoProximo={irAoProximo} />
        <button type="button" onClick={async () => (await salvar()) && fechar()} className="ml-auto h-9 text-sm text-chumbo-400 hover:text-chumbo-200">Fechar o gabinete</button>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {numeros.secoes.map((x) => <Cartao key={x.id} titulo={x.titulo}><ListaCampos>{x.grupos[0].campos.map((c) => <LinhaCampo key={c.id} c={c} e={e} compacto />)}</ListaCampos></Cartao>)}
      </div>

      <div className="mt-8 mb-6"><Abas abas={abas} ativa={secao} aoMudar={(x) => ir({ secao: x })} /></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {(s ? [s] : rel.modelo.find((p) => p.parte === 'pessoais')!.secoes).map((x) => <Cartao key={x.id} titulo={x.titulo} subtitulo={x.subtitulo}><Grupos s={x} e={e} /></Cartao>)}
        </div>
        <div className="space-y-6 self-start lg:sticky lg:top-6">
          {s?.avaliacao && (
            <Cartao titulo={<span className="flex items-center gap-2"><History className="size-4 text-ouro-500" aria-hidden /> O que você planejou em {ano - 1}</span>}>
              {plano.length ? (
                <div className="space-y-4 text-sm text-chumbo-200">
                  {plano.map(([rotulo, v]) => <div key={String(rotulo)}><p className="mb-1 text-xs text-chumbo-400">{String(rotulo)}</p><p className="whitespace-pre-wrap">{String(v)}</p></div>)}
                  <p className="border-t border-carvao-700 pt-4 text-xs text-chumbo-400">Só para consulta: não entra no relatório deste ano.</p>
                </div>
              ) : <p className="text-sm text-chumbo-400">Sem planejamento registrado em {ano - 1}. O que você escrever agora aparecerá aqui no relatório de {ano + 1}.</p>}
            </Cartao>
          )}
          <CartaoModelo tipo="ministro" m={m} />
        </div>
      </div>
    </>
  );
}
