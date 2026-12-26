// Estatísticas do ano para imprimir ou salvar em PDF. Só números e temas: nenhum nome de membro.

import { useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { api, ApiErro } from '../lib/api';
import { dataBR, hoje } from '../lib/formato';
import { media, pct, qtd, sinal, type AnoMembros, type DetalheMembros, type EstatAtividades, type EstatEbd } from '../lib/estatisticas';
import { Erro, Moldura } from './Imprimir';
import { Cabeca } from './ImprimirListas';

function Quadro({ colunas, linhas, texto = [0] }: { colunas: string[]; linhas: ReactNode[][]; texto?: number[] }) {
  return (
    <table>
      <thead><tr>{colunas.map((c, k) => <th key={c} className={texto.includes(k) ? undefined : 'num'}>{c}</th>)}</tr></thead>
      <tbody>{linhas.map((l, i) => <tr key={i}>{l.map((c, k) => <td key={k} className={texto.includes(k) ? undefined : 'num'}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

interface Tudo {
  serie: { anos: AnoMembros[] };
  m: DetalheMembros;
  e: EstatEbd;
  a: EstatAtividades;
}

export function ImprimirEstatisticas() {
  const { ano } = useParams();
  const [d, setD] = useState<Tudo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([
      api.get<Tudo['serie']>('/estatisticas/membros?anos=10'),
      api.get<DetalheMembros>(`/estatisticas/membros/${ano}`),
      api.get<EstatEbd>(`/estatisticas/ebd/${ano}`),
      api.get<EstatAtividades>(`/estatisticas/atividades/${ano}`),
    ])
      .then(([serie, m, e, a]) => setD({ serie, m, e, a }))
      .catch((x: ApiErro) => setErro(x.message));
  }, [ano]);
  if (erro) return <Erro texto={erro} />;
  const formas = (xs: AnoMembros['porEntrada'], total: AnoMembros['entradas']) => [...xs.filter((x) => x.t).map((x) => [x.rotulo, x.h, x.m, x.t]), ['Total', total.h, total.m, total.t]];
  return (
    <Moldura titulo={`Estatísticas de ${ano}`} nomeArquivo={`Estatisticas ${ano}`} pronto={!!d} margem="14mm">
      {d && (
        <div className="papel-lista">
          <Cabeca titulo={`Estatísticas de ${ano}`} sub={`Impresso em ${dataBR(hoje())}`} />
          <h2>Membros</h2>
          <p style={{ margin: '0 0 2mm' }}>
            {d.m.emCurso ? 'Rol hoje' : `Rol em 31/12/${ano}`}: <b>{d.m.rol.total}</b> ({d.m.rol.comungantes} comungantes e {d.m.rol.naoComungantes} não comungantes). Saldo do ano: <b>{sinal(d.m.entradas.t - d.m.saidas.t)}</b>.
          </p>
          <h3>Entradas</h3>
          <Quadro colunas={['Forma', 'Homens', 'Mulheres', 'Total']} linhas={formas(d.m.porEntrada, d.m.entradas)} />
          <h3>Saídas</h3>
          <Quadro colunas={['Forma', 'Homens', 'Mulheres', 'Total']} linhas={formas(d.m.porSaida, d.m.saidas)} />
          {!!d.m.passagens.t && <p className="rodape-form">Não comungantes que professaram a fé no ano: {d.m.passagens.t}. Já estavam no rol e não contam como entrada nem como saída.</p>}
          <h3>Ano a ano</h3>
          <Quadro colunas={['Ano', 'Entradas', 'Saídas', 'Saldo', 'Rol no fim do ano']} linhas={d.serie.anos.filter((x) => x.ano <= Number(ano)).map((x) => [x.ano, x.entradas.t, x.saidas.t, sinal(x.entradas.t - x.saidas.t), x.rol.total || '—'])} />

          {!!(d.e.aulas || d.e.alunos) && (
            <>
              <h2>Escola Dominical</h2>
              <p style={{ margin: '0 0 2mm' }}>{qtd(d.e.alunos, 'aluno')} e {qtd(d.e.professores, 'professor', 'professores')} no ano. Média de {media(d.e.media)} presentes por domingo, com frequência de {pct(d.e.frequencia)} e {qtd(d.e.visitantes, 'visita')}.</p>
              <Quadro colunas={['Classe', 'Alunos', 'Aulas', 'Média', 'Frequência', 'Visitantes']} linhas={d.e.classes.map((c) => [c.nome, c.alunos, c.aulas, media(c.media), pct(c.frequencia), c.visitantes])} />
            </>
          )}

          {!!d.a.n && (
            <>
              <h2>Atividades</h2>
              <Quadro colunas={['Atividade', 'Vezes', 'Média de pessoas', 'Maior', 'Menor']} linhas={d.a.atividades.map((x) => [x.nome, x.n, media(x.media), x.maior, x.menor])} />
            </>
          )}

          {!!d.e.estudos.length && (
            <section className="quebra">
              <h2>Estudos da Escola Dominical</h2>
              <Quadro texto={[0, 1, 2, 3]} colunas={['Data', 'Classe', 'Tema', 'Texto', 'Presentes']} linhas={[...d.e.estudos].reverse().map((x) => [dataBR(x.data), x.classe, x.tema, x.texto_biblico ?? '', x.presentes])} />
            </section>
          )}
        </div>
      )}
    </Moldura>
  );
}
