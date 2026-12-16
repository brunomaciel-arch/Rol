import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartHandshake } from 'lucide-react';
import { useDados } from '../lib/contexto';
import { dataBR } from '../lib/formato';
import { Abas, Cartao, Carregando, Selo } from './ui';
import { PortaoCompacto } from './PortaoArea';
import { HistoricoAconselhamentos } from '../paginas/Aconselhamentos';

interface Visita { origem: 'plano' | 'ato'; id: number; data: string | null; realizada: boolean; rotulo: string; quem: string | null; observacao: string | null }
interface Ato { id: number; data: string; rotulo: string; tipo: string; pastor_nome: string }
const TIPOS_VISITA = ['visita', 'visita_enfermo', 'visita_afastado', 'culto_domestico', 'assistencia_necessitados'];

/** Ficha do membro: visitas, atos pastorais e aconselhamentos (estes, só com o gabinete aberto). */
export function HistoricoPastoral({ pessoaId }: { pessoaId: number }) {
  const [aba, setAba] = useState<'visitas' | 'atos' | 'aconselhamentos'>('visitas');
  const { dados: hv } = useDados<{ visitas: Visita[]; realizadas: number; agendadas: number }>(`/visitacao/historico/${pessoaId}`, [pessoaId]);
  const { dados: atos } = useDados<Ato[]>(`/pastoral/membro/${pessoaId}`, [pessoaId]);
  const outros = (atos ?? []).filter((a) => !TIPOS_VISITA.includes(a.tipo) && a.tipo !== 'aconselhamento');
  const [todas, setTodas] = useState(false);
  const visitas = hv?.visitas ?? [];
  return (
    <Cartao
      titulo={<span className="flex items-center gap-2"><HeartHandshake className="size-4 text-ouro-500" aria-hidden /> Cuidado pastoral</span>}
      acao={<Link to="/pastoral?secao=visitacao" className="text-xs text-ouro-400">Área pastoral</Link>}
    >
      <div className="-mx-5 -mt-5 mb-4">
        <Abas
          ativa={aba}
          aoMudar={setAba}
          abas={[
            { id: 'visitas', rotulo: 'Visitas', n: hv?.realizadas },
            { id: 'atos', rotulo: 'Atos pastorais', n: outros.length },
            { id: 'aconselhamentos', rotulo: 'Aconselhamentos' },
          ]}
        />
      </div>
      {aba === 'visitas' &&
        (!hv ? <Carregando /> : visitas.length ? (
          <>
            <ul className="space-y-2">
              {(todas ? visitas : visitas.slice(0, 6)).map((v) => (
                <li key={`${v.origem}-${v.id}`} className="flex items-start justify-between gap-3 text-sm">
                  <span className="text-chumbo-200">
                    {v.rotulo}
                    <span className="block text-[11px] text-chumbo-500">{[v.quem, v.observacao].filter(Boolean).join(' · ')}</span>
                  </span>
                  {v.realizada ? <span className="shrink-0 text-[11px] text-chumbo-400 tabular-nums">{dataBR(v.data)}</span> : <Selo tom="ouro">agendada {dataBR(v.data)}</Selo>}
                </li>
              ))}
            </ul>
            {visitas.length > 6 && <button onClick={() => setTodas((t) => !t)} className="mt-3 text-xs text-ouro-400 hover:text-ouro-300">{todas ? 'Mostrar menos' : `Ver todas (${visitas.length})`}</button>}
          </>
        ) : <p className="text-sm text-chumbo-400">Nenhuma visita registrada.</p>)}
      {aba === 'atos' &&
        (outros.length ? (
          <ul className="space-y-2">
            {outros.slice(0, 12).map((a) => (
              <li key={a.id} className="text-sm">
                <span className="text-chumbo-500 tabular-nums">{dataBR(a.data)}</span> <span className="text-chumbo-200">{a.rotulo}</span>
                <span className="block text-[11px] text-chumbo-500">{a.pastor_nome}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-chumbo-400">Nenhum outro ato pastoral ligado a este membro.</p>)}
      {aba === 'aconselhamentos' && (
        <PortaoCompacto area="gabinete" criarEm="/pastoral?secao=aconselhamentos">
          <HistoricoAconselhamentos pessoaId={pessoaId} />
        </PortaoCompacto>
      )}
    </Cartao>
  );
}
