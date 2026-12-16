// Impressão de listas e formulários: agenda de visitas, lista de contatos e relatório ao Presbitério.

import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { useApp } from '../lib/contexto';
import { dataBR, dataExtenso, hoje } from '../lib/formato';
import { calcularTotais, hmt, simNao, totalDoGrupo, valorTexto, type GrupoRel, type RelatorioAnual } from '../lib/relatorioAnual';
import { enderecoCompleto, telefoneVisivel, type ListaContatos } from './Comunicacao';
import { Erro, Moldura } from './Imprimir';

export function Cabeca({ titulo, sub }: { titulo: string; sub?: string }) {
  const { igreja } = useApp();
  return (
    <div style={{ borderBottom: '1.5px solid #000', paddingBottom: '2mm', marginBottom: '4mm', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div>
        <p style={{ fontSize: '8.5pt', margin: 0, letterSpacing: '0.04em' }}>{igreja?.nome}</p>
        <h1>{titulo}</h1>
      </div>
      {sub && <p style={{ margin: 0, fontSize: '8.5pt', textAlign: 'right' }}>{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- agenda de visitas
interface VisitaImp {
  id: number;
  pessoa_id: number;
  pessoa_nome: string;
  visitante_id: number | null;
  visitante_nome: string | null;
  motivo_rotulo: string;
  urgente: number;
  data_prevista: string | null;
  endereco: string | null;
  bairro: string | null;
  telefone: string | null;
  telefone2: string | null;
}

export function ImprimirVisitas() {
  const [q] = useSearchParams();
  const [vs, setVs] = useState<VisitaImp[] | null>(null);
  const [casas, setCasas] = useState<Map<number, string[]>>(new Map());
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    const vis = q.get('visitante');
    Promise.all([
      api.get<VisitaImp[]>(`/visitacao/visitas?status=planejada${vis ? `&visitante=${vis}` : ''}`),
      api.get<{ familias: { titular: { id: number }; membros: { id: number; nome: string }[] }[] }>('/visitacao'),
    ])
      .then(([v, p]) => {
        const m = new Map<number, string[]>();
        for (const f of p.familias) for (const x of f.membros) m.set(x.id, f.membros.map((y) => y.nome.split(' ')[0]));
        setCasas(m);
        setVs(v);
      })
      .catch((e: ApiErro) => setErro(e.message));
  }, [q]);
  const grupos = useMemo(() => {
    const g = new Map<string, VisitaImp[]>();
    for (const v of vs ?? []) {
      const k = v.visitante_nome ?? '—';
      if (!g.has(k)) g.set(k, []);
      g.get(k)!.push(v);
    }
    return [...g.entries()];
  }, [vs]);
  if (erro) return <Erro texto={erro} />;
  return (
    <Moldura titulo="Agenda de visitas" nomeArquivo={`Agenda de visitas ${hoje()}`} pronto={!!vs} margem="12mm" paisagem>
      <div className="papel-lista paisagem">
        {grupos.map(([nome, lista], i) => (
          <section key={nome} className={i ? 'quebra' : undefined}>
            <Cabeca titulo={`Agenda de visitas — ${nome}`} sub={`Impresso em ${dataBR(hoje())} · ${lista.length} visita(s)`} />
            <table>
              <thead>
                <tr>
                  <th style={{ width: '20mm' }}>Data</th>
                  <th>Família / pessoas</th>
                  <th>Endereço</th>
                  <th style={{ width: '30mm' }}>Telefone</th>
                  <th style={{ width: '32mm' }}>Motivo</th>
                  <th style={{ width: '60mm' }}>Realizada em / observações</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((v) => (
                  <tr key={v.id}>
                    <td>{dataBR(v.data_prevista) || '—'}</td>
                    <td>
                      <b>{v.pessoa_nome}</b>
                      {(casas.get(v.pessoa_id)?.length ?? 0) > 1 && <div style={{ fontSize: '8pt' }}>{casas.get(v.pessoa_id)!.join(', ')}</div>}
                    </td>
                    <td>{[v.endereco, v.bairro].filter(Boolean).join(' – ')}</td>
                    <td>{[v.telefone, v.telefone2].filter(Boolean).join(' / ')}</td>
                    <td>{v.motivo_rotulo}{v.urgente ? ' (urgente)' : ''}</td>
                    <td style={{ height: '11mm' }} />
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="rodape-form">Devolva esta folha à secretaria (ou registre no Rol) com a data de cada visita feita. Não anote aqui o conteúdo de aconselhamentos.</p>
          </section>
        ))}
        {!grupos.length && <p>Nenhuma visita agendada.</p>}
      </div>
    </Moldura>
  );
}

// ---------------------------------------------------------------- lista de contatos
export function ImprimirComunicacao() {
  const [q] = useSearchParams();
  const [d, setD] = useState<ListaContatos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<ListaContatos>(`/comunicacao?${q.toString()}`).then(setD).catch((e: ApiErro) => setErro(e.message));
  }, [q]);
  if (erro) return <Erro texto={erro} />;
  return (
    <Moldura titulo="Lista para comunicação" nomeArquivo={`Lista de contatos ${hoje()}`} pronto={!!d} margem="12mm" paisagem>
      <div className="papel-lista paisagem">
        {d && (
          <>
            <Cabeca titulo={`Lista de contatos — ${d.publico}`} sub={`${d.total} registro(s) · impresso em ${dataBR(hoje())}`} />
            <table>
              <thead>
                <tr>
                  <th style={{ width: '8mm' }} className="num">#</th>
                  <th>Nome</th>
                  <th style={{ width: '32mm' }}>Celular</th>
                  <th style={{ width: '55mm' }}>E-mail</th>
                  <th>Endereço</th>
                </tr>
              </thead>
              <tbody>
                {d.linhas.map((l, i) => (
                  <tr key={l.id}>
                    <td className="num">{i + 1}</td>
                    <td>
                      {l.nome}
                      {l.casa && l.casa.length > 1 && <div style={{ fontSize: '8pt' }}>{l.casa.filter((n) => n !== l.nome).join(', ')}</div>}
                    </td>
                    <td>{telefoneVisivel(l.whatsapp) || l.telefone2 || ''}</td>
                    <td>{l.email ?? ''}</td>
                    <td>{enderecoCompleto(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="rodape-form">Dados pessoais protegidos pela LGPD: uso exclusivo para a comunicação da igreja. Não repasse; descarte esta folha depois do uso.</p>
          </>
        )}
      </div>
    </Moldura>
  );
}

// ---------------------------------------------------------------- relatório ao Presbitério
export function ImprimirRelatorioAnual() {
  const { ano } = useParams();
  const [r, setR] = useState<RelatorioAnual | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<RelatorioAnual>(`/relatorio-anual/${ano}`).then(setR).catch((e: ApiErro) => setErro(e.message));
  }, [ano]);
  if (erro) return <Erro texto={erro} />;
  const tot = r ? calcularTotais(r.modelo, r.valores) : null;
  return (
    <Moldura titulo={`Relatório ao Presbitério ${ano}`} nomeArquivo={`Relatorio ao Presbiterio ${ano}`} pronto={!!r} margem="12mm 13mm">
      {r && tot && (
        <div className="papel-lista" style={{ fontSize: '9pt' }}>
          {r.modelo.map((p, pi) => (
            <section key={p.parte} className={pi ? 'quebra' : undefined}>
              <div style={{ textAlign: 'center', borderBottom: '1.5px solid #000', paddingBottom: '2mm', marginBottom: '3mm' }}>
                <p style={{ margin: 0, fontSize: '8.5pt', letterSpacing: '0.08em' }}>IGREJA PRESBITERIANA DO BRASIL</p>
                <h1 style={{ textTransform: 'uppercase' }}>{p.titulo}</h1>
                <p style={{ margin: 0 }}>
                  Ano: <b>{r.ano}</b> · {r.igreja.nome}
                  {r.igreja.presbiterio ? ` · Presbitério ${r.igreja.presbiterio.replace(/^Presbitério\s+/i, '')}` : ''}
                  {r.igreja.sinodo ? ` · Sínodo ${r.igreja.sinodo.replace(/^Sínodo\s+/i, '')}` : ''}
                </p>
              </div>
              {p.secoes.map((s) => (
                <div key={s.id}>
                  <h2>{s.titulo}</h2>
                  {s.especial === 'identificacao' ? (
                    <table>
                      <tbody>
                        <tr><th style={{ width: '38mm' }}>Nome</th><td colSpan={3}>{r.igreja.nome}</td></tr>
                        <tr><th>Endereço</th><td colSpan={3}>{[r.igreja.endereco, r.igreja.complemento].filter(Boolean).join(' – ')}</td></tr>
                        <tr><th>Bairro</th><td>{r.igreja.bairro}</td><th style={{ width: '25mm' }}>Cidade/UF</th><td>{[r.igreja.cidade, r.igreja.uf].filter(Boolean).join('/')}{r.igreja.cep ? ` – CEP ${r.igreja.cep}` : ''}</td></tr>
                        <tr><th>Telefone</th><td>{r.igreja.telefone}</td><th>E-mail</th><td>{r.igreja.email}</td></tr>
                        <tr><th>Data de organização</th><td>{dataBR(r.igreja.data_organizacao)}</td><th>CNPJ</th><td>{r.igreja.cnpj}</td></tr>
                        <tr><th>Site</th><td colSpan={3}>{r.igreja.site}</td></tr>
                      </tbody>
                    </table>
                  ) : (
                    (s.grupos ?? []).map((g, i) => <GrupoImpresso key={i} g={g} r={r} tot={tot} />)
                  )}
                </div>
              ))}
              <div style={{ marginTop: '10mm', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                <p style={{ margin: 0 }}>{(r.valores.local as string) || r.igreja.cidade}, {dataExtenso((r.valores.data as string) || hoje())}.</p>
                <div style={{ textAlign: 'center', width: '75mm' }}>
                  <div style={{ borderTop: '1px solid #000', marginBottom: '1mm' }} />
                  {(r.valores.sec_nome as string) || ' '}
                  <div style={{ fontSize: '8pt' }}>Secretário do Conselho</div>
                </div>
              </div>
            </section>
          ))}
          <p className="rodape-form">Modelo: Informações Cadastrais e Estatísticas de Comunidade Presbiteriana e Relatório do Conselho (CSM-IPB), em cumprimento ao art. 68 da CI/IPB. Gerado pelo Rol.</p>
        </div>
      )}
    </Moldura>
  );
}

function GrupoImpresso({ g, r, tot }: { g: GrupoRel; r: RelatorioAnual; tot: ReturnType<typeof calcularTotais> }) {
  const cs = g.campos ?? [];
  const ehHmt = cs.length > 0 && cs.every((c) => c.tipo === 'hmt');
  if (ehHmt) {
    const linha = (rot: string, x: { h: number; m: number; t: number }, forte = false) => (
      <tr key={rot} style={forte ? { fontWeight: 700 } : undefined}>
        <td>{rot}</td>
        <td className="num">{x.h}</td>
        <td className="num">{x.m}</td>
        <td className="num">{x.t}</td>
      </tr>
    );
    return (
      <>
        {g.titulo && <h3>{g.titulo}</h3>}
        <table>
          <thead>
            <tr><th /><th className="num" style={{ width: '20mm' }}>Homens</th><th className="num" style={{ width: '20mm' }}>Mulheres</th><th className="num" style={{ width: '20mm' }}>Total</th></tr>
          </thead>
          <tbody>
            {cs.map((c) => linha(c.rotulo, hmt(r.valores[c.id])))}
            {g.total && linha(g.total, totalDoGrupo(g, r.valores), true)}
            {g.especial === 'resumoRol' && (
              <>
                {linha('Diferença (admissão − demissão) — comungantes', tot.difCom, true)}
                {linha('Diferença (admissão − demissão) — não comungantes', tot.difNc, true)}
                {linha('ROL ATUAL (comungantes + não comungantes)', tot.rolAtual, true)}
              </>
            )}
          </tbody>
        </table>
      </>
    );
  }
  return (
    <>
      {g.titulo && <h3>{g.titulo}</h3>}
      <table>
        <tbody>
          {cs.map((c) => {
            const destaque = c.tipo === 'total';
            const texto = c.tipo === 'simnao' ? simNao(r.valores[c.id]) : valorTexto(c, r.valores, tot);
            return (
              <tr key={c.id} style={destaque ? { fontWeight: 700 } : undefined}>
                <td style={{ width: '62%' }}>{c.rotulo}</td>
                <td className={c.tipo === 'texto' ? undefined : 'num'} style={c.tipo === 'texto' ? { whiteSpace: 'pre-wrap' } : undefined}>
                  {texto}
                  {c.id === 'mandatos_vencer' && r.mandatosVencer.length > 0 && <div style={{ fontSize: '8pt', textAlign: 'left' }}>{r.mandatosVencer.map((m) => `${m.nome} (${dataBR(m.fim)})`).join('; ')}</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {g.especial === 'departamentos' && (
        <table style={{ marginTop: '1.5mm' }}>
          <thead><tr><th>Departamento</th><th className="num" style={{ width: '30mm' }}>Nº de membros</th></tr></thead>
          <tbody>
            {r.departamentos.map((d) => <tr key={d.id}><td>{d.nome}</td><td className="num">{d.membros}</td></tr>)}
            <tr style={{ fontWeight: 700 }}><td>Total</td><td className="num">{r.departamentos.reduce((s, d) => s + d.membros, 0)}</td></tr>
          </tbody>
        </table>
      )}
    </>
  );
}
