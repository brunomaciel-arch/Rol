// As folhas do ofício, iguais na prévia, na impressão e no PDF.

import { useMemo } from 'react';
import { classeOficio, folhasOficio, type IgrejaTimbre, type Oficio, type Timbre } from '../lib/oficio';

export function PapelOficio({ o, igreja, timbre, marca, previa }: { o: Pick<Oficio, 'especie' | 'numero' | 'ano' | 'data' | 'assunto' | 'correspondente' | 'dados'>; igreja: IgrejaTimbre; timbre: Timbre; marca?: string; previa?: boolean }) {
  const folhas = useMemo(() => folhasOficio(o, igreja, timbre), [o, igreja, timbre]);
  return (
    <div className={`${classeOficio(timbre)}${previa ? ' of-previa' : ''}`}>
      {folhas.map((html, i) => (
        <div key={i} className="folha-oficio">
          {marca && <div className="folha-marca">{marca}</div>}
          <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ))}
    </div>
  );
}
