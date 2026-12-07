import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Download, KeyRound, ShieldCheck, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { ponte, ApiErro } from '../lib/api';
import { useToast } from '../lib/contexto';
import { dataExtenso, hoje } from '../lib/formato';
import { Botao, Caixa, Dialogo, cx } from './ui';

/** Exibe a senha da igreja em grupos, com copiar e salvar em arquivo. */
export function CartaoSenha({ senha, igreja, oculta = false }: { senha: string; igreja: string; oculta?: boolean }) {
  const toast = useToast();
  const [ver, setVer] = useState(!oculta);
  const copiar = () => navigator.clipboard.writeText(senha).then(() => toast('ok', 'Senha copiada.'));
  const salvar = async () => {
    const texto =
      `Rol — senha de acesso\r\n\r\nIgreja: ${igreja}\r\nSenha:  ${senha}\r\n\r\n` +
      `Registrada em ${dataExtenso(hoje())}.\r\nSem esta senha não é possível abrir os dados desta igreja.\r\n` +
      `Guarde este arquivo em local seguro (pendrive, cofre, envelope lacrado com o Conselho).\r\n`;
    const r = await ponte().salvarTexto(`Senha - ${igreja}.txt`, texto);
    if (r.caminho) toast('ok', `Senha salva em ${r.caminho}`);
  };
  return (
    <div className="rounded-xl border border-ouro-600/40 bg-carvao-900 p-5">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {senha.split('-').map((g, i) => (
          <span key={i} className={cx('rounded-md border border-carvao-700 bg-carvao-800 px-2 py-1 font-mono text-lg tracking-[0.14em] text-ouro-300', !ver && 'blur-sm select-none')}>
            {g}
          </span>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {oculta && <Botao tamanho="sm" variante="fantasma" onClick={() => setVer((v) => !v)}>{ver ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {ver ? 'Ocultar' : 'Mostrar'}</Botao>}
        <Botao tamanho="sm" onClick={copiar}><Copy className="size-3.5" /> Copiar</Botao>
        <Botao tamanho="sm" onClick={salvar}><Download className="size-3.5" /> Salvar em arquivo…</Botao>
      </div>
    </div>
  );
}

/** Mostra a senha recém-gerada. Só deixa continuar depois de confirmar que foi guardada. */
export function SenhaGerada({ senha, igreja, motivo, aoContinuar }: { senha: string | null; igreja: string; motivo: 'criada' | 'protegida' | 'importada'; aoContinuar: () => void }) {
  const [guardei, setGuardei] = useState(false);
  useEffect(() => setGuardei(false), [senha]);
  const titulo = { criada: 'Igreja criada', protegida: 'Igreja protegida com senha', importada: 'Igreja importada' }[motivo];
  return (
    <Dialogo
      aberto={!!senha}
      aoFechar={() => guardei && aoContinuar()}
      titulo={titulo}
      subtitulo={igreja}
      largura="max-w-2xl"
      rodape={<Botao variante="primario" disabled={!guardei} onClick={aoContinuar}>Continuar</Botao>}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 text-sm text-chumbo-300">
          <KeyRound className="mt-0.5 size-5 shrink-0 text-ouro-400" />
          <p>
            {motivo === 'protegida'
              ? 'Esta igreja vinha de uma versão anterior, sem senha. Os dados e as cópias de backup dela agora estão cifrados e só abrem com a senha abaixo.'
              : 'Esta é a senha da igreja, gerada ao acaso e única. Ela é exigida para abrir os dados e para exportá-los.'}
          </p>
        </div>
        {senha && <CartaoSenha senha={senha} igreja={igreja} />}
        <div className="flex gap-3 rounded-lg border border-amber-800/50 bg-amber-950/25 p-3.5 text-xs text-amber-100">
          <AlertTriangle className="size-4 shrink-0 text-amber-400" />
          <p>
            Anote ou salve a senha agora. Sem ela <b>não há como abrir os dados</b> desta igreja — nem pelo suporte, nem por backup. Com a igreja aberta, ela pode ser revista em <b>Configurações → Senha da igreja</b>.
          </p>
        </div>
        <Caixa rotulo="Guardei a senha em local seguro" checked={guardei} onChange={setGuardei} />
      </div>
    </Dialogo>
  );
}

/** Pede uma senha (abrir igreja, exportar, importar/restaurar arquivo protegido). */
export function PedirSenha({
  aberto,
  titulo,
  subtitulo,
  acao = 'Confirmar',
  perigo,
  children,
  aoFechar,
  aoConfirmar,
}: {
  aberto: boolean;
  titulo: string;
  subtitulo?: ReactNode;
  acao?: string;
  perigo?: boolean;
  children?: ReactNode;
  aoFechar: () => void;
  aoConfirmar: (senha: string) => Promise<void>;
}) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  useEffect(() => {
    if (aberto) {
      setSenha('');
      setErro(null);
    }
  }, [aberto]);

  const confirmar = async () => {
    setTrabalhando(true);
    setErro(null);
    try {
      await aoConfirmar(senha);
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setTrabalhando(false);
    }
  };

  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={subtitulo}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante={perigo ? 'perigo' : 'primario'} onClick={confirmar} carregando={trabalhando} disabled={senha.replace(/[^A-Za-z0-9]/g, '').length < 8}>
            {acao}
          </Botao>
        </>
      }
    >
      {children}
      <label className="block">
        <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-chumbo-300"><ShieldCheck className="size-3.5 text-ouro-500" /> Senha da igreja</span>
        <input
          value={senha}
          onChange={(e) => setSenha(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && confirmar()}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
          spellCheck={false}
          autoComplete="off"
          className="h-11 w-full rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-center font-mono text-lg tracking-[0.12em] text-ouro-200 placeholder:text-chumbo-600 focus:border-ouro-500 focus:outline-none"
        />
      </label>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <p className="mt-3 text-[11px] text-chumbo-500">Hífens, espaços e letras minúsculas são aceitos.</p>
    </Dialogo>
  );
}
