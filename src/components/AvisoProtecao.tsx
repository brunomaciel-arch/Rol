import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, KeyRound, HardDriveDownload, X } from 'lucide-react';
import { useDados } from '../lib/contexto';
import { tempoDesde } from '../lib/formato';
import { cx } from './ui';

export interface BackupExterno {
  pasta: string | null;
  disponivel: boolean;
  ultimo: string | null;
  dias: number | null;
  erro: string | null;
  copias: { arquivo: string; tamanho: number; criado: string }[];
}

const lembrar = (k: string) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
const guardar = (k: string) => {
  try {
    localStorage.setItem(k, '1');
  } catch {
    /* sem armazenamento: some só nesta sessão */
  }
};

/** Avisos de proteção contra perda de dados no Painel. */
export function AvisoProtecao() {
  const { dados: rec } = useDados<{ ativa: boolean; em: string | null }>('/sistema/recuperacao');
  const { dados: ext } = useDados<BackupExterno>('/sistema/backup/externo');
  const [ocultos, setOcultos] = useState<Record<string, boolean>>({});
  if (!rec || !ext) return null;
  const itens: { id: string; tom: 'alerta' | 'info'; icone: typeof KeyRound; texto: string; dispensavel?: boolean }[] = [];
  if (!rec.ativa) itens.push({ id: 'rec', tom: 'alerta', icone: KeyRound, texto: 'Esta igreja ainda não tem chave de recuperação. Sem ela, perder a senha é perder os dados.' });
  if (!ext.pasta) itens.push({ id: 'ext', tom: 'info', icone: HardDriveDownload, texto: 'Escolha uma segunda pasta (pendrive, HD externo ou pasta sincronizada) para receber cópias automáticas, protegidas pela senha.', dispensavel: true });
  else if (ext.erro || !ext.disponivel) itens.push({ id: 'exterr', tom: 'alerta', icone: ShieldAlert, texto: `A cópia na segunda pasta falhou: ${ext.erro || 'pasta indisponível (pendrive desconectado?)'}.` });
  else if (ext.dias != null && ext.dias > 7) itens.push({ id: 'extvelho', tom: 'alerta', icone: ShieldAlert, texto: `A última cópia na segunda pasta foi ${tempoDesde(ext.ultimo)}.` });
  const visiveis = itens.filter((i) => !ocultos[i.id] && !(i.dispensavel && lembrar(`rol.aviso.${i.id}`)));
  if (!visiveis.length) return null;
  return (
    <div className="mb-6 space-y-2">
      {visiveis.map((i) => (
        <div key={i.id} className={cx('flex items-center gap-3 rounded-lg border px-4 py-2.5 text-sm', i.tom === 'alerta' ? 'border-amber-800/50 bg-amber-950/25 text-amber-100' : 'border-sky-900/50 bg-sky-950/20 text-sky-100')}>
          <i.icone className={cx('size-4 shrink-0', i.tom === 'alerta' ? 'text-amber-400' : 'text-sky-400')} />
          <p className="flex-1">{i.texto}</p>
          <Link to="/configuracoes#protecao" className="text-xs whitespace-nowrap text-ouro-300 hover:text-ouro-200">Configurar</Link>
          {i.dispensavel && (
            <button
              onClick={() => {
                guardar(`rol.aviso.${i.id}`);
                setOcultos((o) => ({ ...o, [i.id]: true }));
              }}
              className="rounded p-1 text-chumbo-500 hover:text-chumbo-200"
              aria-label="Dispensar aviso"
              title="Agora não"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
