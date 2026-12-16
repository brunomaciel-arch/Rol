// Impressos da tesouraria: balancete do mês, movimento do ano e comprovante de contribuições.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { useApp } from '../lib/contexto';
import { dataBR, dataExtenso, hoje, MESES } from '../lib/formato';
import { reais } from '../lib/dinheiro';
import { Cabeca } from './ImprimirListas';
import { Erro, Moldura } from './Imprimir';
import { QuadroAnual, QuadroBalancete } from './Tesouraria';

function useCarga<T>(url: string) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    api.get<T>(url).then(setDados).catch((e: ApiErro) => setErro(e.status === 423 ? 'A tesouraria está fechada. Volte, abra a tesouraria com a senha e tente de novo.' : e.message));
  }, [url]);
  return { dados, erro };
}

function Assinaturas({ nomes }: { nomes: string[] }) {
  return (
    <div style={{ display: 'flex', gap: '12mm', marginTop: '16mm' }}>
      {nomes.map((n) => (
        <div key={n} style={{ flex: 1, textAlign: 'center', borderTop: '1px solid #000', paddingTop: '1.5mm', fontSize: '9pt' }}>{n}</div>
      ))}
    </div>
  );
}

export function ImprimirBalancete() {
  const { mes = '' } = useParams();
  const { dados: b, erro } = useCarga<Parameters<typeof QuadroBalancete>[0]['b']>(`/tesouraria/balancete?mes=${mes}`);
  if (erro) return <Erro texto={erro} />;
  const titulo = `Balancete de ${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
  return (
    <Moldura titulo={titulo} nomeArquivo={`Balancete ${mes}`} pronto={!!b} margem="14mm" aviso={b && !b.fechado ? 'Este mês ainda não foi fechado na tesouraria: os valores podem mudar.' : null}>
      {b && (
        <div className="papel-lista">
          <Cabeca titulo={titulo} sub={`Impresso em ${dataBR(hoje())}${b.fechado ? ' · mês fechado' : ''}`} />
          <QuadroBalancete b={b} impresso />
          <Assinaturas nomes={['Tesoureiro(a)', 'Presidente do Conselho', 'Comissão de Exame de Contas']} />
        </div>
      )}
    </Moldura>
  );
}

export function ImprimirTesourariaAnual() {
  const { ano = '' } = useParams();
  const { dados: a, erro } = useCarga<Parameters<typeof QuadroAnual>[0]['a']>(`/tesouraria/anual?ano=${ano}`);
  if (erro) return <Erro texto={erro} />;
  return (
    <Moldura titulo={`Movimento financeiro de ${ano}`} nomeArquivo={`Tesouraria ${ano}`} pronto={!!a} margem="10mm" paisagem>
      {a && (
        <div className="papel-lista paisagem" style={{ fontSize: '8pt' }}>
          <Cabeca titulo={`Movimento financeiro de ${ano}`} sub={`Saldo inicial ${reais(a.saldoInicial)} · saldo final ${reais(a.saldoFinal)} · impresso em ${dataBR(hoje())}`} />
          <QuadroAnual a={a} impresso />
          <Assinaturas nomes={['Tesoureiro(a)', 'Presidente do Conselho']} />
        </div>
      )}
    </Moldura>
  );
}

interface Contrib {
  ano: number;
  total: number;
  pessoas: { nome: string; total: number; categorias: { nome: string; total: number }[] }[];
  lancamentos?: { id: number; data: string; categoria_nome: string; valor: number; documento: string | null }[];
}

/** Comprovante anual de contribuições de uma pessoa (dízimos e ofertas identificados). */
export function ImprimirContribuicoes() {
  const { ano = '', pessoa = '' } = useParams();
  const { igreja } = useApp();
  const { dados: c, erro } = useCarga<Contrib>(`/tesouraria/contribuicoes?ano=${ano}&pessoa=${pessoa}`);
  if (erro) return <Erro texto={erro} />;
  const p = c?.pessoas[0];
  return (
    <Moldura titulo="Comprovante de contribuições" nomeArquivo={`Contribuicoes ${ano} - ${p?.nome ?? ''}`} pronto={!!c} margem="18mm">
      {c && (
        <div className="papel-lista">
          <Cabeca titulo={`Comprovante de contribuições — ${ano}`} sub={igreja?.cnpj ? `CNPJ ${String(igreja.cnpj)}` : undefined} />
          {p ? (
            <>
              <p style={{ margin: '4mm 0' }}>
                Declaramos, para os devidos fins, que <b>{p.nome}</b> contribuiu com a {igreja?.nome}, no ano de {ano}, com o total de <b>{reais(p.total)}</b>, conforme os lançamentos abaixo.
              </p>
              <table>
                <thead><tr><th style={{ width: '24mm' }}>Data</th><th>Natureza</th><th style={{ width: '30mm' }}>Documento</th><th className="num" style={{ width: '32mm' }}>Valor</th></tr></thead>
                <tbody>
                  {c.lancamentos?.map((l) => <tr key={l.id}><td>{dataBR(l.data)}</td><td>{l.categoria_nome}</td><td>{l.documento ?? ''}</td><td className="num">{reais(l.valor)}</td></tr>)}
                  <tr style={{ fontWeight: 700 }}><td colSpan={3}>Total</td><td className="num">{reais(p.total)}</td></tr>
                </tbody>
              </table>
              <p style={{ marginTop: '8mm' }}>{[igreja?.cidade, igreja?.uf].filter(Boolean).join(' – ')}{igreja?.cidade ? ', ' : ''}{dataExtenso(hoje())}.</p>
              <Assinaturas nomes={['Tesoureiro(a)', 'Presidente do Conselho']} />
            </>
          ) : (
            <p>Nenhuma contribuição identificada para esta pessoa em {ano}.</p>
          )}
        </div>
      )}
    </Moldura>
  );
}
