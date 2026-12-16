import { useEffect, useState, type ReactNode } from 'react';
import { Copy, Download, KeyRound, ShieldCheck, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { ponte, ApiErro } from '../lib/api';
import { useToast } from '../lib/contexto';
import { dataExtenso, hoje } from '../lib/formato';
import { Botao, Caixa, Dialogo, cx } from './ui';

/** Exibe a senha (ou a chave de recuperação) em grupos, com copiar e salvar em arquivo. */
export function CartaoSenha({ senha, igreja, oculta = false, tipo = 'senha', area }: { senha: string; igreja: string; oculta?: boolean; tipo?: 'senha' | 'recuperacao'; area?: string }) {
  const toast = useToast();
  const [ver, setVer] = useState(!oculta);
  const rec = tipo === 'recuperacao';
  const copiar = () => navigator.clipboard.writeText(senha).then(() => toast('ok', rec ? 'Chave de recuperação copiada.' : 'Senha copiada.'));
  const salvar = async () => {
    const texto = area
      ? `Rol — chave de recuperação da ${area}\r\n\r\nIgreja: ${igreja}\r\nChave:  ${senha}\r\n\r\n` +
        `Registrada em ${dataExtenso(hoje())}.\r\nSe a senha da ${area} for esquecida, esta chave permite criar uma senha nova sem perder nada.\r\n` +
        `Guarde-a em local seguro, longe do computador (por exemplo, em envelope lacrado com o presidente do Conselho).\r\n`
      : rec
      ? `Rol — chave de recuperação\r\n\r\nIgreja: ${igreja}\r\nChave:  ${senha}\r\n\r\n` +
        `Registrada em ${dataExtenso(hoje())}.\r\nSe a senha da igreja for perdida, esta chave abre os dados e mostra a senha.\r\n` +
        `Guarde-a SEPARADA da senha (por exemplo, em envelope lacrado com o presidente do Conselho).\r\n`
      : `Rol — senha de acesso\r\n\r\nIgreja: ${igreja}\r\nSenha:  ${senha}\r\n\r\n` +
        `Registrada em ${dataExtenso(hoje())}.\r\nSem esta senha não é possível abrir os dados desta igreja.\r\n` +
        `Guarde este arquivo em local seguro (pendrive, cofre, envelope lacrado com o Conselho).\r\n`;
    const r = await ponte().salvarTexto(`${rec ? 'Chave de recuperacao' : 'Senha'}${area ? ` da ${area}` : ''} - ${igreja}.txt`, texto);
    if (r.caminho) toast('ok', `${rec ? 'Chave salva' : 'Senha salva'} em ${r.caminho}`);
  };
  return (
    <div className={cx('rounded-xl border bg-carvao-900 p-5', rec ? 'border-sky-800/50' : 'border-ouro-600/40')}>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {senha.split('-').map((g, i) => (
          <span key={i} className={cx('rounded-md border border-carvao-700 bg-carvao-800 px-2 py-1 font-mono tracking-[0.14em]', rec ? 'text-base text-sky-200' : 'text-lg text-ouro-300', !ver && 'blur-sm select-none')}>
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
export type MotivoSenha = 'criada' | 'protegida' | 'importada' | 'recuperada';
export function SenhaGerada({ senha, recuperacao, igreja, motivo, aoContinuar }: { senha: string | null; recuperacao?: string | null; igreja: string; motivo: MotivoSenha; aoContinuar: () => void }) {
  const [guardei, setGuardei] = useState(false);
  useEffect(() => setGuardei(false), [senha]);
  const titulo = { criada: 'Igreja criada', protegida: 'Igreja protegida com senha', importada: 'Igreja importada', recuperada: 'Aberta com a chave de recuperação' }[motivo];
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
              : motivo === 'recuperada'
                ? 'A chave de recuperação abriu os dados. Esta é a senha da igreja, que continua a mesma — anote-a para os próximos acessos.'
                : 'Esta é a senha da igreja, gerada ao acaso e única. Ela é exigida para abrir os dados e para exportá-los.'}
          </p>
        </div>
        {senha && <CartaoSenha senha={senha} igreja={igreja} />}
        {recuperacao && (
          <div className="space-y-2">
            <p className="text-sm text-chumbo-300">
              <b className="text-sky-200">Chave de recuperação</b> — se a senha for perdida, esta chave abre os dados e mostra a senha. Guarde-a <b>separada</b> da senha (por exemplo, com o presidente do Conselho).
            </p>
            <CartaoSenha senha={recuperacao} igreja={igreja} tipo="recuperacao" />
          </div>
        )}
        <div className="flex gap-3 rounded-lg border border-amber-800/50 bg-amber-950/25 p-3.5 text-xs text-amber-100">
          <AlertTriangle className="size-4 shrink-0 text-amber-400" />
          <p>
            Anote ou salve a senha agora. Sem ela <b>não há como abrir os dados</b> desta igreja — nem pelo suporte, nem por backup. Com a igreja aberta, ela pode ser revista em <b>Configurações → Senha da igreja</b>.
          </p>
        </div>
        <Caixa rotulo={recuperacao ? 'Guardei a senha e a chave de recuperação em locais seguros' : 'Guardei a senha em local seguro'} checked={guardei} onChange={setGuardei} />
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
  permiteRecuperacao,
}: {
  aberto: boolean;
  titulo: string;
  subtitulo?: ReactNode;
  acao?: string;
  perigo?: boolean;
  children?: ReactNode;
  aoFechar: () => void;
  aoConfirmar: (senha: string) => Promise<void>;
  /** Mostra a opção “Esqueci a senha” (aceita a chave de recuperação no lugar da senha). */
  permiteRecuperacao?: boolean;
}) {
  const [senha, setSenha] = useState('');
  const [modoRec, setModoRec] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  useEffect(() => {
    if (aberto) {
      setSenha('');
      setErro(null);
      setModoRec(false);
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
        <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-chumbo-300">
          <ShieldCheck className={cx('size-3.5', modoRec ? 'text-sky-400' : 'text-ouro-500')} /> {modoRec ? 'Chave de recuperação' : 'Senha da igreja'}
        </span>
        <input
          value={senha}
          onChange={(e) => setSenha(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && confirmar()}
          placeholder={modoRec ? 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX' : 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX'}
          spellCheck={false}
          autoComplete="off"
          className={cx(
            'h-11 w-full rounded-md border border-chumbo-600 bg-carvao-900 px-3 text-center font-mono tracking-[0.12em] placeholder:text-chumbo-600 focus:outline-none',
            modoRec ? 'text-base text-sky-200 focus:border-sky-500' : 'text-lg text-ouro-200 focus:border-ouro-500',
          )}
        />
      </label>
      {erro && <p className="mt-2 text-sm text-red-300">{erro}</p>}
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-[11px] text-chumbo-500">Hífens, espaços e letras minúsculas são aceitos.</p>
        {permiteRecuperacao && (
          <button type="button" onClick={() => { setModoRec((v) => !v); setSenha(''); setErro(null); }} className="text-[11px] whitespace-nowrap text-sky-300 hover:text-sky-200">
            {modoRec ? 'Usar a senha' : 'Esqueci a senha'}
          </button>
        )}
      </div>
      {modoRec && <p className="mt-2 text-[11px] text-chumbo-400">A chave de recuperação foi mostrada ao criar a igreja (ou gerada em Configurações). Ela abre os dados e mostra a senha.</p>}
    </Dialogo>
  );
}
