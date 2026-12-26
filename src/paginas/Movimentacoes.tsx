import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { useApp, useDados } from '../lib/contexto';
import type { Evento } from '../lib/tipos';
import { dataBR, hoje } from '../lib/formato';
import { Abas, Botao, Cabecalho, Cartao, Carregando, Campo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

const TOM_GRUPO: Record<string, string> = { admissao: 'ouro', transferencia: 'info', disciplina: 'perigo', situacao: 'neutro', demissao: 'neutro', correcao: 'neutro' };
const ROTULO_GRUPO: Record<string, string> = { admissao: 'Admissão', transferencia: 'Transferência', disciplina: 'Disciplina', situacao: 'Situação', demissao: 'Demissão', correcao: 'Retificação' };

interface Estat {
  ano: number;
  porTipo: { tipo: string; rotulo: string; grupo: string; n: number }[];
  rol: { inicio: { comungantes: number; naoComungantes: number }; fim: { comungantes: number; naoComungantes: number } };
}

export function Movimentacoes() {
  const [aba, setAba] = useState<'lancamentos' | 'estatistica'>('lancamentos');
  return (
    <>
      <Cabecalho
        sobretitulo="Histórico preservado"
        titulo="Movimentações"
        subtitulo="Admissões, transferências, disciplina e demissões — cada lançamento é permanente e auditável."
        acoes={<Botao onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Botao>}
      />
      <Abas abas={[{ id: 'lancamentos', rotulo: 'Lançamentos' }, { id: 'estatistica', rotulo: 'Estatística anual' }]} ativa={aba} aoMudar={setAba} />
      <div className="mt-5">{aba === 'lancamentos' ? <Lancamentos /> : <EstatisticaAnual />}</div>
    </>
  );
}

function Lancamentos() {
  const ano = hoje().slice(0, 4);
  const [de, setDe] = useState(`${ano}-01-01`);
  const [ate, setAte] = useState(hoje());
  const [grupo, setGrupo] = useState('');
  const { dados, erro, carregando } = useDados<Evento[]>(`/movimentacoes?de=${de}&ate=${ate}&grupo=${grupo}`);

  return (
    <>
      <div className="nao-imprimir mb-4 flex flex-wrap items-end gap-3">
        <Campo rotulo="De"><Entrada type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
        <Campo rotulo="Até"><Entrada type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
        <Campo rotulo="Tipo" className="w-56">
          <Selecao value={grupo} onChange={(e) => setGrupo(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(ROTULO_GRUPO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </Selecao>
        </Campo>
      </div>
      <div className="so-impressao mb-4"><h1 className="text-xl font-semibold">Movimentações de {dataBR(de)} a {dataBR(ate)}</h1></div>
      {erro ? <FalhaCarga erro={erro} /> : carregando && !dados ? <Carregando /> : (
        <Cartao className="[&>div]:p-0">
          {!dados?.length ? (
            <Vazio titulo="Nenhuma movimentação no período" />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-carvao-700 text-left text-[11px] tracking-wider text-chumbo-500 uppercase">
                  <th className="px-5 py-3 font-medium">Data</th>
                  <th className="px-3 py-3 font-medium">Membro</th>
                  <th className="px-3 py-3 font-medium">Movimentação</th>
                  <th className="px-3 py-3 font-medium">Detalhe</th>
                  <th className="px-3 py-3 font-medium">Nº</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-carvao-700/70">
                {dados.map((m) => (
                  <tr key={m.id} className={cx(m.retificado && 'opacity-45')}>
                    <td className="px-5 py-2.5 text-chumbo-400 tabular-nums">{dataBR(m.data)}</td>
                    <td className="px-3 py-2.5"><Link to={`/membros/${m.pessoa_id}`} className="text-chumbo-200 hover:text-ouro-300">{m.pessoa_nome}</Link></td>
                    <td className="px-3 py-2.5">
                      <Selo tom={TOM_GRUPO[m.grupo]}>{ROTULO_GRUPO[m.grupo]}</Selo>
                      <span className={cx('ml-2 text-chumbo-200', m.retificado && 'line-through')}>{m.rotulo}</span>
                    </td>
                    <td className="max-w-xs truncate px-3 py-2.5 text-xs text-chumbo-400">
                      {m.tipo === 'retificacao' ? `Anula nº ${m.retifica_id}: ${m.observacao}` : [m.igreja_relacionada, m.ata_referencia].filter(Boolean).join(' · ') || m.base}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-chumbo-500 tabular-nums">{m.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Cartao>
      )}
    </>
  );
}

function EstatisticaAnual() {
  const { igreja } = useApp();
  const anoAtual = Number(hoje().slice(0, 4));
  const [ano, setAno] = useState(anoAtual);
  const { dados, erro, carregando } = useDados<Estat>(`/movimentacoes/estatisticas?ano=${ano}`);
  if (erro) return <FalhaCarga erro={erro} />;
  if (carregando && !dados) return <Carregando />;
  if (!dados) return null;
  const grupos = ['admissao', 'transferencia', 'disciplina', 'situacao', 'demissao'];
  const soma = (g: string) => dados.porTipo.filter((t) => t.grupo === g).reduce((a, t) => a + t.n, 0);

  return (
    <>
      <div className="nao-imprimir mb-4 flex items-end gap-3">
        <Campo rotulo="Ano" className="w-32">
          <Selecao value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => anoAtual - i).map((a) => <option key={a}>{a}</option>)}
          </Selecao>
        </Campo>
        <p className="pb-2 text-xs text-chumbo-400">Base para o relatório anual do Conselho à Assembleia (EST art. 30 XIV) e para a estatística do Presbitério. Para comparar os anos, veja <Link to="/estatisticas" className="text-ouro-400 hover:text-ouro-300">Estatísticas</Link>.</p>
      </div>
      <div className="so-impressao mb-4"><h1 className="text-xl font-semibold">{igreja?.nome} — Estatística de {ano}</h1></div>
      <div className="grid gap-6 md:grid-cols-3 print:grid-cols-3">
        <Cartao titulo="Rol de membros">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] text-chumbo-500 uppercase"><th className="pb-2 font-medium" /><th className="pb-2 text-right font-medium">31/12/{ano - 1}</th><th className="pb-2 text-right font-medium">31/12/{ano}</th></tr></thead>
            <tbody className="text-chumbo-200 tabular-nums">
              <tr><td className="py-1.5">Comungantes</td><td className="text-right">{dados.rol.inicio.comungantes}</td><td className="text-right font-semibold text-ouro-300">{dados.rol.fim.comungantes}</td></tr>
              <tr><td className="py-1.5">Não comungantes</td><td className="text-right">{dados.rol.inicio.naoComungantes}</td><td className="text-right font-semibold text-ouro-300">{dados.rol.fim.naoComungantes}</td></tr>
              <tr className="border-t border-carvao-700"><td className="pt-2">Total</td><td className="pt-2 text-right">{dados.rol.inicio.comungantes + dados.rol.inicio.naoComungantes}</td><td className="pt-2 text-right font-semibold text-white">{dados.rol.fim.comungantes + dados.rol.fim.naoComungantes}</td></tr>
            </tbody>
          </table>
        </Cartao>
        <Cartao className="md:col-span-2" titulo={`Movimentações em ${ano}`}>
          {dados.porTipo.length === 0 ? <p className="text-sm text-chumbo-400">Sem movimentações neste ano.</p> : (
            <div className="grid gap-5 sm:grid-cols-2">
              {grupos.filter((g) => soma(g)).map((g) => (
                <div key={g}>
                  <p className="mb-2 flex items-center justify-between border-b border-carvao-700 pb-1.5 text-xs font-medium text-chumbo-300">
                    {ROTULO_GRUPO[g]} <span className="font-display text-lg text-ouro-300">{soma(g)}</span>
                  </p>
                  {dados.porTipo.filter((t) => t.grupo === g).map((t) => (
                    <p key={t.tipo} className="flex justify-between py-0.5 text-sm text-chumbo-300"><span>{t.rotulo}</span><span className="tabular-nums">{t.n}</span></p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Cartao>
      </div>
    </>
  );
}
