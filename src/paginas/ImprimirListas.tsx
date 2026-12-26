// Impressão de listas e formulários: agenda de visitas e lista de contatos.

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { useApp } from '../lib/contexto';
import { dataBR, hoje } from '../lib/formato';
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
