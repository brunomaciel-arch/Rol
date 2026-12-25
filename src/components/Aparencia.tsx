import { Check, Palette } from 'lucide-react';
import { TEMAS, useTema } from '../lib/tema';
import { Cartao, cx } from './ui';
import { Marca } from './Marca';

/** Escolha do tema de cores. Cada amostra usa as cores do próprio tema (data-tema no botão). */
export function Aparencia() {
  const [tema, setTema] = useTema();
  return (
    <Cartao titulo={<span className="flex items-center gap-2"><Palette className="size-4 text-ouro-500" /> Aparência</span>} subtitulo="Vale só neste computador, para todas as igrejas. Os documentos impressos não mudam.">
      <div role="radiogroup" aria-label="Tema de cores" className="space-y-2">
        {TEMAS.map((t) => (
          <label key={t.id} className={cx('flex cursor-pointer items-center gap-4 rounded-lg border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ouro-500', tema === t.id ? 'border-ouro-500/60 bg-ouro-900/25' : 'border-carvao-700 hover:border-chumbo-600')}>
            <input type="radio" name="tema" value={t.id} checked={tema === t.id} onChange={() => setTema(t.id)} className="sr-only" />
            <span data-tema={t.id} aria-hidden className="flex h-12 w-20 shrink-0 items-center gap-2 overflow-hidden rounded-md border border-carvao-700 bg-carvao-900 px-2">
              <Marca className="h-8" />
              <span className="flex-1 space-y-1.5">
                <span className="block h-1.5 rounded-full bg-ouro-500" />
                <span className="block h-1.5 rounded-full bg-chumbo-300" />
                <span className="block h-1.5 rounded-full bg-carvao-700" />
              </span>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-white">{t.nome}</span>
              <span className="block text-xs text-chumbo-400">{t.descricao}</span>
            </span>
            {tema === t.id && <Check className="size-4 text-ouro-400" aria-hidden />}
          </label>
        ))}
      </div>
    </Cartao>
  );
}
