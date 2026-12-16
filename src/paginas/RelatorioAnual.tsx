// Relatório anual ao Presbitério (CI art. 68), no modelo da IPB: estatística e relatório do Conselho.

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileSpreadsheet, Printer, RotateCcw, Save, Database } from 'lucide-react';
import { api, ApiErro, ponte } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { dataBR, tempoDesde } from '../lib/formato';
import {
  anoSugerido, brl, calcularTotais, hmt, totalDoGrupo, valorTexto,
  type CampoRel, type GrupoRel, type HMT, type IgrejaCad, type RelatorioAnual as Rel, type SecaoRel, type Valor,
} from '../lib/relatorioAnual';
import { AreaTexto, Abas, Botao, Cabecalho, Campo, Cartao, Carregando, Entrada, FalhaCarga, Selecao, cx } from '../components/ui';

export function RelatorioAnual() {
  const nav = useNavigate();
  const toast = useToast();
  const { recarregar: recarregarApp } = useApp();
  const [ano, setAno] = useState(anoSugerido());
  const [rel, setRel] = useState<Rel | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, Valor>>({});
  const [editados, setEditados] = useState<Record<string, Valor>>({});
  const [igreja, setIgreja] = useState<Partial<IgrejaCad>>({});
  const [igrejaMudou, setIgrejaMudou] = useState(false);
  const [parte, setParte] = useState<'estatistica' | 'conselho'>('estatistica');
  const [salvando, setSalvando] = useState(false);

  const carregar = async (a = ano) => {
    try {
      const r = await api.get<Rel>(`/relatorio-anual/${a}`);
      setRel(r);
      setValores(r.valores);
      setEditados({});
      setIgreja(r.igreja);
      setIgrejaMudou(false);
      setErro(null);
    } catch (e) {
      setErro((e as ApiErro).message);
    }
  };
  useEffect(() => {
    carregar(ano);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ano]);

  const sujo = Object.keys(editados).length > 0 || igrejaMudou;
  useEffect(() => {
    if (!sujo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sujo]);

  const tot = useMemo(() => (rel ? calcularTotais(rel.modelo, valores) : null), [rel, valores]);
  if (erro) return <FalhaCarga erro={erro} />;
  if (!rel || !tot) return <Carregando />;

  const mudar = (id: string, v: Valor) => {
    setValores((x) => ({ ...x, [id]: v }));
    setEditados((x) => ({ ...x, [id]: v }));
  };
  const restaurar = (id: string) => {
    setValores((x) => ({ ...x, [id]: rel.calculados[id] }));
    setEditados((x) => ({ ...x, [id]: null }));
  };
  const salvar = async () => {
    setSalvando(true);
    try {
      if (igrejaMudou) {
        await api.put('/sistema/igreja', igreja);
        recarregarApp();
      }
      if (Object.keys(editados).length) {
        const r = await api.put<Rel>(`/relatorio-anual/${ano}`, { valores: editados });
        setRel(r);
        setValores(r.valores);
      }
      setEditados({});
      setIgrejaMudou(false);
      toast('ok', 'Relatório salvo.');
      return true;
    } catch (e) {
      toast('erro', (e as ApiErro).message);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  const imprimir = async () => {
    if (sujo && !(await salvar())) return;
    nav(`/imprimir/relatorio-anual/${ano}`);
  };
  const exportarCsv = async () => {
    const linhas = [['Parte', 'Seção', 'Item', 'Homens', 'Mulheres', 'Total / Valor']];
    const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const ig = igreja;
    for (const [k, r] of [['nome', 'Nome'], ['endereco', 'Endereço'], ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'], ['cep', 'CEP'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['data_organizacao', 'Data de organização'], ['cnpj', 'CNPJ'], ['site', 'Site']] as const)
      linhas.push(['Estatística', 'I – Identificação', r, '', '', k === 'data_organizacao' ? dataBR(ig[k] ?? null) : String(ig[k] ?? '')]);
    for (const p of rel.modelo)
      for (const s of p.secoes)
        for (const g of s.grupos ?? [])
          for (const c of g.campos ?? []) {
            const x = c.tipo === 'hmt' ? hmt(valores[c.id]) : null;
            linhas.push([p.titulo, `${s.titulo}${g.titulo ? ` / ${g.titulo}` : ''}`, c.rotulo, x ? String(x.h) : '', x ? String(x.m) : '', valorTexto(c, valores, tot)]);
          }
    const csv = '﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n');
    const r = await ponte().salvarTexto(`Relatorio ao Presbiterio ${ano}.csv`, csv);
    if (r.caminho) toast('ok', `Planilha salva em ${r.caminho}`);
  };

  const anos = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i);
  const conf = rel.conferencia;
  const difCom = tot.esperadoCom - hmt(valores.com_atual).t;
  const difNc = tot.esperadoNc - hmt(valores.nc_atual).t;
  const modelo = rel.modelo.find((p) => p.parte === parte)!;

  return (
    <>
      <Cabecalho
        sobretitulo="Constituição da IPB · art. 68"
        titulo="Relatório ao Presbitério"
        subtitulo="Informações cadastrais e estatísticas e relatório do Conselho, no modelo da IPB. Os números do rol, dos oficiais, da Escola Dominical, das reuniões e das visitas vêm do Rol; o restante é digitado."
        acoes={
          <>
            <Selecao className="w-28" value={ano} onChange={(e) => (!sujo || confirm('Há alterações não salvas. Trocar de ano mesmo assim?')) && setAno(Number(e.target.value))}>
              {anos.map((a) => <option key={a}>{a}</option>)}
            </Selecao>
            <Botao onClick={exportarCsv}><FileSpreadsheet className="size-4" /> Planilha</Botao>
            <Botao onClick={imprimir}><Printer className="size-4" /> Imprimir / PDF</Botao>
            <Botao variante="primario" disabled={!sujo} carregando={salvando} onClick={salvar}><Save className="size-4" /> Salvar</Botao>
          </>
        }
      />

      <div className="mb-6 space-y-2">
        {rel.emCurso && <Aviso>Ano em curso: as posições do rol e dos oficiais são as de hoje ({dataBR(rel.fim)}). Gere o relatório definitivo depois de 31 de dezembro.</Aviso>}
        {(difCom !== 0 || difNc !== 0) && (
          <Aviso perigo>
            A conta do rol não fecha: ano anterior + admissões − demissões dá {tot.esperadoCom} comungante(s) e {tot.esperadoNc} não comungante(s); o rol atual tem {hmt(valores.com_atual).t} e {hmt(valores.nc_atual).t}.
            {conf.transcricoes ? ` ${conf.transcricoes} pessoa(s) foram transcritas do rol anterior no ano (não contam como admissão).` : ''}
            {conf.restauracoesNoRol ? ` ${conf.restauracoesNoRol} restauração(ões) de quem já estava no rol (afastados).` : ''} Também entram ou saem da conta os membros que passaram para o rol separado ou voltaram dele.
          </Aviso>
        )}
        {(tot.moeda.rec_grande_total ?? 0) > 0 && Math.abs((tot.moeda.rec_grande_total ?? 0) - (tot.moeda.desp_grande_total ?? 0)) > 0.009 && (
          <Aviso perigo>
            Finanças: o grande total das receitas ({brl(tot.moeda.rec_grande_total)}) difere do grande total das despesas ({brl(tot.moeda.desp_grande_total)}). Confira o “Saldo para o ano seguinte” — pela conta, seria {brl(Math.round(((tot.moeda.rec_grande_total ?? 0) - (tot.moeda.desp_total ?? 0)) * 100) / 100)}.
          </Aviso>
        )}
        {rel.atualizado_em && !sujo && <p className="text-[11px] text-chumbo-500">Última alteração salva {tempoDesde(rel.atualizado_em)}.</p>}
      </div>

      <Abas<'estatistica' | 'conselho'>
        ativa={parte}
        aoMudar={setParte}
        abas={[
          { id: 'estatistica', rotulo: 'Informações cadastrais e estatísticas' },
          { id: 'conselho', rotulo: 'Relatório do Conselho' },
        ]}
      />
      <div className="mt-6 space-y-6">
        {modelo.secoes.map((s) =>
          s.especial === 'identificacao' ? (
            <Identificacao key={s.id} s={s} igreja={igreja} aoMudar={(k, v) => { setIgreja({ ...igreja, [k]: v }); setIgrejaMudou(true); }} />
          ) : (
            <Cartao
              key={s.id}
              titulo={s.titulo}
              subtitulo={s.subtitulo}
              acao={s.id === 'financas' ? (
                <Botao tamanho="sm" onClick={async () => {
                  try {
                    const r = await api.get<{ valores: Record<string, number> }>(`/tesouraria/relatorio-presbiterio?ano=${ano}`);
                    for (const [id, v] of Object.entries(r.valores)) mudar(id, v);
                    toast('ok', 'Valores da tesouraria preenchidos. Confira e salve o relatório.');
                  } catch (e) {
                    const err = e as ApiErro;
                    toast('erro', err.status === 423 ? 'Abra a Tesouraria (com a senha dela) e tente de novo.' : err.message);
                  }
                }}>Preencher com a tesouraria</Botao>
              ) : undefined}
            >
              <div className="space-y-6">
                {(s.grupos ?? []).map((g, i) => (
                  <Grupo key={i} g={g} rel={rel} valores={valores} tot={tot} editados={editados} aoMudar={mudar} aoRestaurar={restaurar} />
                ))}
              </div>
            </Cartao>
          ),
        )}
      </div>
    </>
  );
}

function Aviso({ children, perigo }: { children: React.ReactNode; perigo?: boolean }) {
  return (
    <p className={cx('flex gap-2 rounded-lg border px-4 py-2.5 text-sm', perigo ? 'border-amber-800/50 bg-amber-950/25 text-amber-100' : 'border-sky-900/50 bg-sky-950/20 text-sky-100')}>
      <AlertTriangle className={cx('mt-0.5 size-4 shrink-0', perigo ? 'text-amber-400' : 'text-sky-400')} />
      <span>{children}</span>
    </p>
  );
}

function Identificacao({ s, igreja, aoMudar }: { s: SecaoRel; igreja: Partial<IgrejaCad>; aoMudar: (k: keyof IgrejaCad, v: string) => void }) {
  const campo = (k: keyof IgrejaCad) => ({ value: igreja[k] ?? '', onChange: (e: { target: { value: string } }) => aoMudar(k, e.target.value) });
  return (
    <Cartao titulo={s.titulo} subtitulo="Estes dados ficam guardados no cadastro da igreja e valem para os próximos anos.">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
        <Campo rotulo="Nome (como no estatuto)" className="col-span-2 md:col-span-4"><Entrada {...campo('nome')} /></Campo>
        <Campo rotulo="Data de organização" className="md:col-span-2"><Entrada type="date" {...campo('data_organizacao')} /></Campo>
        <Campo rotulo="Endereço (rua e número)" className="col-span-2 md:col-span-4"><Entrada {...campo('endereco')} /></Campo>
        <Campo rotulo="Complemento" className="md:col-span-2"><Entrada {...campo('complemento')} /></Campo>
        <Campo rotulo="Bairro" className="md:col-span-2"><Entrada {...campo('bairro')} /></Campo>
        <Campo rotulo="Cidade" className="md:col-span-2"><Entrada {...campo('cidade')} /></Campo>
        <Campo rotulo="UF"><Entrada maxLength={2} {...campo('uf')} /></Campo>
        <Campo rotulo="CEP"><Entrada {...campo('cep')} /></Campo>
        <Campo rotulo="Telefone (com DDD)" className="md:col-span-2"><Entrada {...campo('telefone')} /></Campo>
        <Campo rotulo="E-mail" className="md:col-span-2" dica="Sem e-mail próprio, use o do pastor."><Entrada type="email" {...campo('email')} /></Campo>
        <Campo rotulo="CNPJ" className="md:col-span-2"><Entrada {...campo('cnpj')} /></Campo>
        <Campo rotulo="Site" className="md:col-span-3"><Entrada {...campo('site')} /></Campo>
        <Campo rotulo="Presbitério" className="md:col-span-3"><Entrada {...campo('presbiterio')} /></Campo>
      </div>
    </Cartao>
  );
}

type Tot = ReturnType<typeof calcularTotais>;

function Grupo({ g, rel, valores, tot, editados, aoMudar, aoRestaurar }: { g: GrupoRel; rel: Rel; valores: Record<string, Valor>; tot: Tot; editados: Record<string, Valor>; aoMudar: (id: string, v: Valor) => void; aoRestaurar: (id: string) => void }) {
  const ehHmt = (g.campos ?? []).every((c) => c.tipo === 'hmt');
  const ajustado = (c: CampoRel) => c.auto && (c.id in editados ? editados[c.id] !== null && JSON.stringify(editados[c.id]) !== JSON.stringify(rel.calculados[c.id]) : rel.ajustados.includes(c.id));
  return (
    <div>
      {g.titulo && <p className="mb-3 text-sm font-medium text-ouro-200">{g.titulo}</p>}
      {ehHmt ? (
        <TabelaHmt g={g} rel={rel} valores={valores} tot={tot} ajustado={ajustado} aoMudar={aoMudar} aoRestaurar={aoRestaurar} />
      ) : (
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
          {(g.campos ?? []).map((c) => (
            <CampoValor key={c.id} c={c} v={valores[c.id]} todos={valores} tot={tot} rel={rel} ajustado={!!ajustado(c)} aoMudar={(v) => aoMudar(c.id, v)} aoRestaurar={() => aoRestaurar(c.id)} />
          ))}
        </div>
      )}
      {g.especial === 'departamentos' && (
        <div className="mt-4 rounded-lg border border-carvao-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase"><th className="px-3 py-2 font-medium">Departamento</th><th className="px-3 py-2 text-right font-medium">Nº de membros</th></tr>
            </thead>
            <tbody>
              {rel.departamentos.map((d) => <tr key={d.id} className="border-b border-carvao-700/50"><td className="px-3 py-1.5">{d.nome}</td><td className="px-3 py-1.5 text-right tabular-nums">{d.membros}</td></tr>)}
              <tr className="font-medium"><td className="px-3 py-1.5">Total</td><td className="px-3 py-1.5 text-right tabular-nums">{rel.departamentos.reduce((s, d) => s + d.membros, 0)}</td></tr>
            </tbody>
          </table>
          {!rel.departamentos.length && <p className="px-3 py-3 text-xs text-chumbo-500">Cadastre os departamentos em “Funções da igreja”.</p>}
        </div>
      )}
    </div>
  );
}

function TabelaHmt({ g, rel, valores, tot, ajustado, aoMudar, aoRestaurar }: { g: GrupoRel; rel: Rel; valores: Record<string, Valor>; tot: Tot; ajustado: (c: CampoRel) => boolean | undefined; aoMudar: (id: string, v: Valor) => void; aoRestaurar: (id: string) => void }) {
  const muda = (c: CampoRel, k: 'h' | 'm', txt: string) => {
    const atual = hmt(valores[c.id]);
    const calc = hmt(rel.calculados[c.id]);
    const semGenero = Math.max(0, calc.t - calc.h - calc.m);
    const novo: HMT = { ...atual, [k]: Math.max(0, Math.round(Number(txt) || 0)) };
    novo.t = novo.h + novo.m + semGenero;
    aoMudar(c.id, novo);
  };
  const linhaTotal = (rotulo: string, x: HMT, destaque?: boolean) => (
    <tr className={cx('border-t border-carvao-700', destaque ? 'font-semibold text-ouro-200' : 'font-medium text-chumbo-100')}>
      <td className="py-1.5 pr-3">{rotulo}</td>
      <td className="py-1.5 pr-3 text-right tabular-nums">{x.h}</td>
      <td className="py-1.5 pr-3 text-right tabular-nums">{x.m}</td>
      <td className="py-1.5 text-right tabular-nums">{x.t}</td>
      <td />
    </tr>
  );
  return (
    <table className="w-full max-w-3xl text-sm">
      <thead>
        <tr className="text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
          <th className="py-1 font-medium" />
          <th className="w-24 py-1 pr-3 text-right font-medium">Homens</th>
          <th className="w-24 py-1 pr-3 text-right font-medium">Mulheres</th>
          <th className="w-20 py-1 text-right font-medium">Total</th>
          <th className="w-40" />
        </tr>
      </thead>
      <tbody>
        {(g.campos ?? []).map((c) => {
          const x = hmt(valores[c.id]);
          const aj = ajustado(c);
          return (
            <tr key={c.id} className="border-t border-carvao-700/50">
              <td className="py-1.5 pr-3">
                {c.rotulo}
                {c.dica && <span className="block text-[11px] text-chumbo-500">{c.dica}</span>}
              </td>
              <td className="py-1.5 pr-3"><Entrada type="number" min={0} className="h-8 text-right tabular-nums" value={x.h} onChange={(e) => muda(c, 'h', e.target.value)} /></td>
              <td className="py-1.5 pr-3"><Entrada type="number" min={0} className="h-8 text-right tabular-nums" value={x.m} onChange={(e) => muda(c, 'm', e.target.value)} /></td>
              <td className="py-1.5 text-right font-medium tabular-nums">{x.t}</td>
              <td className="py-1.5 pl-3 text-[11px]">
                {aj ? (
                  <button onClick={() => aoRestaurar(c.id)} className="flex items-center gap-1 text-amber-300 hover:text-amber-200" title={`Calculado do Rol: ${hmt(rel.calculados[c.id]).t}`}>
                    <RotateCcw className="size-3" /> ajustado (Rol: {hmt(rel.calculados[c.id]).t})
                  </button>
                ) : (
                  <span className="flex items-center gap-1 text-chumbo-600"><Database className="size-3" /> do Rol</span>
                )}
              </td>
            </tr>
          );
        })}
        {g.total && linhaTotal(g.total, totalDoGrupo(g, valores))}
        {g.especial === 'resumoRol' && (
          <>
            {linhaTotal('Diferença (admissão − demissão) — comungantes', tot.difCom)}
            {linhaTotal('Diferença (admissão − demissão) — não comungantes', tot.difNc)}
            {linhaTotal('ROL ATUAL (comungantes + não comungantes)', tot.rolAtual, true)}
          </>
        )}
      </tbody>
    </table>
  );
}

function CampoValor({ c, v, todos, tot, rel, ajustado, aoMudar, aoRestaurar }: { c: CampoRel; v: Valor; todos: Record<string, Valor>; tot: Tot; rel: Rel; ajustado: boolean; aoMudar: (v: Valor) => void; aoRestaurar: () => void }) {
  const marca = c.auto ? (
    ajustado ? (
      <button onClick={aoRestaurar} className="ml-2 inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"><RotateCcw className="size-3" /> ajustado · voltar ao Rol ({valorTexto(c, rel.calculados, tot) || '—'})</button>
    ) : (
      <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-chumbo-600"><Database className="size-3" /> do Rol</span>
    )
  ) : null;
  const rotulo = <>{c.rotulo}{marca}</>;
  let entrada: React.ReactNode;
  switch (c.tipo) {
    case 'numero':
      entrada = <Entrada type="number" min={0} className="w-32 text-right tabular-nums" value={typeof v === 'number' ? v : ''} onChange={(e) => aoMudar(e.target.value === '' ? 0 : Number(e.target.value))} />;
      break;
    case 'moeda':
      entrada = (
        <div className="flex items-center gap-2">
          <span className="text-xs text-chumbo-500">R$</span>
          <Entrada type="number" step="0.01" min={0} className="w-44 text-right tabular-nums" value={typeof v === 'number' ? v : ''} onChange={(e) => aoMudar(e.target.value === '' ? null : Number(e.target.value))} />
        </div>
      );
      break;
    case 'total':
      entrada = <p className="h-9 py-2 text-sm font-semibold text-ouro-200 tabular-nums">{brl(tot.moeda[c.id] ?? 0)}</p>;
      break;
    case 'simnao':
      entrada = (
        <div className="flex gap-1">
          {(['sim', 'nao'] as const).map((k) => (
            <button key={k} onClick={() => aoMudar(v === k ? null : k)} className={cx('h-8 rounded-md border px-4 text-sm', v === k ? 'border-ouro-500/60 bg-ouro-900/50 text-ouro-100' : 'border-chumbo-600 text-chumbo-400 hover:text-chumbo-200')}>
              {k === 'sim' ? 'Sim' : 'Não'}
            </button>
          ))}
        </div>
      );
      break;
    case 'data':
      entrada = <Entrada type="date" className="w-44" value={typeof v === 'string' ? v : ''} onChange={(e) => aoMudar(e.target.value)} />;
      break;
    default:
      entrada = (c.linhas ?? 1) > 1 ? <AreaTexto rows={c.linhas} value={typeof v === 'string' ? v : ''} onChange={(e) => aoMudar(e.target.value)} /> : <Entrada value={typeof v === 'string' ? v : ''} onChange={(e) => aoMudar(e.target.value)} />;
  }
  const largo = c.tipo === 'texto' && (c.linhas ?? 1) > 1;
  const dizimoSugerido = typeof todos.rec_dizimos === 'number' ? Math.round(todos.rec_dizimos * 10) / 100 : 0;
  return (
    <div className={cx('flex flex-col gap-1.5', largo && 'md:col-span-2')}>
      <span className="text-xs font-medium text-chumbo-300">{rotulo}</span>
      {entrada}
      {c.dica && <span className="text-[11px] leading-snug text-chumbo-400">{c.dica}</span>}
      {c.id === 'mandatos_vencer' && !!rel.mandatosVencer.length && (
        <ul className="space-y-0.5 text-[11px] text-chumbo-400">{rel.mandatosVencer.map((m) => <li key={m.nome}>{m.nome} — até {dataBR(m.fim)}</li>)}</ul>
      )}
      {c.id === 'desp_dizimo_sc' && dizimoSugerido > 0 && v !== dizimoSugerido && (
        <button onClick={() => aoMudar(dizimoSugerido)} className="self-start text-[11px] text-ouro-300 hover:text-ouro-200">Usar 10% de dízimos e ofertas: {brl(dizimoSugerido)}</button>
      )}
    </div>
  );
}
