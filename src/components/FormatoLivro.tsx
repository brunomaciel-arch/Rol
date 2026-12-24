// Formato das atas de um livro: dois modelos prontos e os ajustes de cada um.

import { FORMATO_CLASSICO, FORMATO_CONCILIO, type FormatoAta } from '../lib/tiposDocs';
import { Caixa, Campo, Selecao, cx } from './ui';

const igual = (a: FormatoAta, b: FormatoAta) => (Object.keys(b) as (keyof FormatoAta)[]).every((k) => a[k] === b[k]);

export function FormatoLivro({ valor, aoMudar }: { valor: FormatoAta; aoMudar: (f: FormatoAta) => void }) {
  const mudar = (p: Partial<FormatoAta>) => aoMudar({ ...valor, ...p });
  const prontos = [
    { f: FORMATO_CONCILIO, nome: 'Seções em destaque', texto: 'Subtítulos em negrito, linhas numeradas, assinatura na linha do texto e hífens até o fim da folha, como nas atas de Presbitério.' },
    { f: FORMATO_CLASSICO, nome: 'Texto corrido', texto: 'Sem destaques, em Times, com as assinaturas do presidente e do secretário abaixo do texto.' },
  ];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="Modelos de formato">
        {prontos.map((p) => {
          const ativo = igual(valor, p.f);
          return (
            <button key={p.nome} type="button" aria-pressed={ativo} onClick={() => aoMudar(p.f)} className={cx('rounded-lg border p-3 text-left transition-colors', ativo ? 'border-ouro-500 bg-ouro-900/20' : 'border-carvao-700 bg-carvao-900/40 hover:border-chumbo-600')}>
              <span className="block text-sm font-medium text-white">{p.nome}</span>
              <span className="mt-1 block text-xs text-chumbo-400">{p.texto}</span>
            </button>
          );
        })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Redação">
          <Selecao value={valor.redacao} onChange={(e) => mudar({ redacao: e.target.value as FormatoAta['redacao'] })}>
            <option value="secoes">Dividida em seções</option>
            <option value="corrida">Texto corrido</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Resoluções">
          <Selecao value={valor.resolucoes} onChange={(e) => mudar({ resolucoes: e.target.value as FormatoAta['resolucoes'] })}>
            <option value="assunto">Junto de cada assunto</option>
            <option value="final">Reunidas ao final</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Fonte">
          <Selecao value={valor.fonte} onChange={(e) => mudar({ fonte: e.target.value as FormatoAta['fonte'] })}>
            <option value="arial">Arial 12</option>
            <option value="times">Times New Roman 12</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Assinaturas">
          <Selecao value={valor.assinatura} onChange={(e) => mudar({ assinatura: e.target.value as FormatoAta['assinatura'] })}>
            <option value="linha">Na linha do texto</option>
            <option value="bloco">Abaixo do texto</option>
          </Selecao>
        </Campo>
      </div>
      <div className="space-y-2">
        <Caixa rotulo="Subtítulos em negrito e cargos sublinhados" checked={valor.destaques} onChange={(v) => mudar({ destaques: v })} />
        <Caixa rotulo="Numerar as linhas de cada folha" checked={valor.linhas} onChange={(v) => mudar({ linhas: v })} />
      </div>
    </div>
  );
}
