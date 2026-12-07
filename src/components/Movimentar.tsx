import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import type { FichaMembro } from '../lib/tipos';
import { hoje } from '../lib/formato';
import { AreaTexto, Botao, Campo, Dialogo, Entrada, Selecao } from './ui';

const GRUPOS: { id: string; rotulo: string }[] = [
  { id: 'admissao', rotulo: 'Admissão / profissão de fé' },
  { id: 'transferencia', rotulo: 'Transferência' },
  { id: 'disciplina', rotulo: 'Disciplina' },
  { id: 'situacao', rotulo: 'Rol separado' },
  { id: 'demissao', rotulo: 'Desligamento / demissão' },
];

export function Movimentar({ ficha, aberto, aoFechar, aoSalvar }: { ficha: FichaMembro; aberto: boolean; aoFechar: () => void; aoSalvar: () => void }) {
  const { catalogo } = useApp();
  const toast = useToast();
  const [v, setV] = useState<Record<string, string>>({ tipo: '', data: hoje() });
  const [avisos, setAvisos] = useState<string[] | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto) {
      setV({ tipo: '', data: hoje() });
      setAvisos(null);
    }
  }, [aberto]);

  const def = v.tipo ? catalogo?.tipos[v.tipo] : null;
  const opcoes = useMemo(
    () =>
      GRUPOS.map((g) => ({
        ...g,
        itens: Object.entries(catalogo?.tipos ?? {})
          .filter(([k, t]) => t.grupo === g.id && ficha.permitidos[k])
          .map(([k, t]) => ({ k, t, p: ficha.permitidos[k] })),
      })).filter((g) => g.itens.length),
    [catalogo, ficha.permitidos],
  );
  const bloqueados = opcoes.flatMap((g) => g.itens.filter((i) => !i.p.permitido));

  const enviar = async (confirmar = false) => {
    setSalvando(true);
    try {
      await api.post(`/membros/${ficha.pessoa.id}/movimentacoes`, { ...v, confirmar });
      toast('ok', `${def?.rotulo} registrada.`);
      aoSalvar();
    } catch (e) {
      const err = e as ApiErro;
      if (err.status === 409 && err.avisos) setAvisos(err.avisos);
      else toast('erro', err.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Registrar movimentação"
      subtitulo={`${ficha.pessoa.nome} · o lançamento é definitivo; correções são feitas por retificação.`}
      rodape={
        avisos ? (
          <>
            <Botao variante="fantasma" onClick={() => setAvisos(null)}>Voltar</Botao>
            <Botao variante="primario" onClick={() => enviar(true)} carregando={salvando}>Confirmar mesmo assim</Botao>
          </>
        ) : (
          <>
            <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
            <Botao variante="primario" onClick={() => enviar()} carregando={salvando} disabled={!v.tipo || !v.data}>Registrar</Botao>
          </>
        )
      }
    >
      {avisos ? (
        <div className="space-y-3">
          {avisos.map((a, i) => (
            <div key={i} className="flex gap-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-400" /> {a}
            </div>
          ))}
          <p className="text-xs text-chumbo-400">Confirme apenas se o Conselho deliberou conscientemente sobre esta situação.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Movimentação" obrigatorio className="col-span-2">
            <Selecao value={v.tipo} onChange={(e) => setV({ tipo: e.target.value, data: v.data })}>
              <option value="">Selecione…</option>
              {opcoes.map((g) => (
                <optgroup key={g.id} label={g.rotulo}>
                  {g.itens.map(({ k, t, p }) => (
                    <option key={k} value={k} disabled={!p.permitido}>
                      {t.rotulo}
                      {!p.permitido ? ' — indisponível' : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Selecao>
          </Campo>

          {def && (
            <div className="col-span-2 rounded-lg border border-carvao-700 bg-carvao-900/60 px-4 py-3 text-sm">
              {def.descricao && <p className="text-chumbo-300">{def.descricao}</p>}
              <p className="mt-1 text-[11px] text-ouro-500">{def.base}</p>
            </div>
          )}

          <Campo rotulo="Data" obrigatorio dica="Data do fato ou da deliberação do Conselho">
            <Entrada type="date" max={hoje()} value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} />
          </Campo>
          <Campo rotulo="Referência em ata">
            <Entrada value={v.ata_referencia ?? ''} onChange={(e) => setV({ ...v, ata_referencia: e.target.value })} placeholder="Ata nº …" />
          </Campo>
          {def?.campos.includes('igreja_relacionada') && (
            <Campo rotulo={def.grupo === 'admissao' ? 'Igreja de origem' : 'Igreja de destino'} obrigatorio={def.obrigatorios?.includes('igreja_relacionada')} className="col-span-2">
              <Entrada value={v.igreja_relacionada ?? ''} onChange={(e) => setV({ ...v, igreja_relacionada: e.target.value })} />
            </Campo>
          )}
          {def?.campos.includes('data_documento') && (
            <Campo rotulo="Data de expedição da carta" dica="Válida por 6 meses (CI art. 21)">
              <Entrada type="date" value={v.data_documento ?? ''} onChange={(e) => setV({ ...v, data_documento: e.target.value })} />
            </Campo>
          )}
          {def?.campos.includes('data_fim') && (
            <Campo rotulo="Prazo determinado (opcional)" dica="Vazio = por tempo indeterminado (CD art. 9 b)">
              <Entrada type="date" value={v.data_fim ?? ''} onChange={(e) => setV({ ...v, data_fim: e.target.value })} />
            </Campo>
          )}
          <Campo rotulo="Observação" className="col-span-2">
            <AreaTexto rows={2} value={v.observacao ?? ''} onChange={(e) => setV({ ...v, observacao: e.target.value })} />
          </Campo>

          {bloqueados.length > 0 && !v.tipo && (
            <details className="col-span-2 text-xs text-chumbo-400">
              <summary className="cursor-pointer text-chumbo-300 select-none">Por que algumas opções estão indisponíveis?</summary>
              <ul className="mt-2 space-y-1">
                {bloqueados.map((b) => (
                  <li key={b.k}>
                    <span className="text-chumbo-300">{b.t.rotulo}:</span> {b.p.motivo}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </Dialogo>
  );
}
