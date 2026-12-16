import { useEffect, useState } from 'react';
import { Cloud, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import type { EstadoNuvem } from '../lib/nuvem';
import { useToast } from '../lib/contexto';
import { Botao, Campo, Dialogo, Entrada, cx } from './ui';

type Modo = 'entrar' | 'criar' | 'esqueci';

/** Entrar na conta da nuvem (e-mail e senha ou Google), criar conta e recuperar a senha. */
export function DialogoConta({ aberto, aoFechar, estado, aoMudar }: { aberto: boolean; aoFechar: () => void; estado: EstadoNuvem | null; aoMudar: (e: EstadoNuvem) => void }) {
  const toast = useToast();
  const [modo, setModo] = useState<Modo>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const conta = estado?.conta;

  useEffect(() => {
    if (aberto) {
      setErro(null);
      setSenha('');
      setSenha2('');
    }
  }, [aberto, modo]);

  const executar = async (qual: string, fn: () => Promise<void>) => {
    setOcupado(qual);
    setErro(null);
    try {
      await fn();
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };

  const enviar = () =>
    executar(modo, async () => {
      if (modo === 'esqueci') {
        await api.post('/nuvem/conta/esqueci', { email });
        toast('ok', 'Se houver conta com este e-mail, chegará um link para criar uma senha nova.');
        setModo('entrar');
        return;
      }
      if (modo === 'criar' && senha !== senha2) throw new ApiErro(400, 'As senhas não conferem.');
      const e = await api.post<EstadoNuvem>(modo === 'criar' ? '/nuvem/conta/criar' : '/nuvem/conta/entrar', { email, senha });
      aoMudar(e);
      if (e.conta?.verificado) {
        toast('ok', `Conectado como ${e.conta.email}.`);
        aoFechar();
      }
    });

  const google = () =>
    executar('google', async () => {
      const e = await api.post<EstadoNuvem>('/nuvem/conta/google');
      aoMudar(e);
      toast('ok', `Conectado como ${e.conta?.email}.`);
      aoFechar();
    });

  // Conta criada/entrou, mas o e-mail ainda não foi confirmado.
  if (conta && !conta.verificado) {
    return (
      <Dialogo aberto={aberto} aoFechar={aoFechar} titulo="Confirme o seu e-mail" subtitulo={conta.email}>
        <div className="space-y-4 text-sm text-chumbo-300">
          <div className="flex gap-3">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-ouro-400" aria-hidden />
            <p>Enviamos um link para <b className="text-chumbo-100">{conta.email}</b>. Abra o e-mail, clique no link e volte aqui. A nuvem só fica disponível depois da confirmação — assim ninguém usa um e-mail que não é seu.</p>
          </div>
          {erro && <p role="alert" className="rounded-md border border-red-900/60 bg-red-950/30 px-3 py-2 text-red-200">{erro}</p>}
          <div className="flex flex-wrap gap-2">
            <Botao variante="primario" carregando={ocupado === 'conferir'} onClick={() => executar('conferir', async () => {
              const e = await api.post<EstadoNuvem>('/nuvem/conta/conferir');
              aoMudar(e);
              if (e.conta?.verificado) {
                toast('ok', 'E-mail confirmado. A nuvem está pronta.');
                aoFechar();
              } else setErro('Ainda não recebemos a confirmação. Confira a caixa de entrada (e o spam) e clique no link.');
            })}><RefreshCw className="size-4" /> Já confirmei</Botao>
            <Botao carregando={ocupado === 'reenviar'} onClick={() => executar('reenviar', async () => {
              await api.post('/nuvem/conta/verificacao');
              toast('ok', 'Link reenviado.');
            })}>Reenviar o link</Botao>
            <Botao variante="fantasma" onClick={() => api.post<EstadoNuvem>('/nuvem/conta/sair').then(aoMudar)}>Usar outra conta</Botao>
          </div>
        </div>
      </Dialogo>
    );
  }

  const titulo = { entrar: 'Entrar na conta da nuvem', criar: 'Criar conta na nuvem', esqueci: 'Esqueci a senha da conta' }[modo];
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo="A conta guarda as igrejas na nuvem. Cada igreja continua abrindo só com a senha dela."
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={ocupado === modo} onClick={enviar} disabled={!email || (modo !== 'esqueci' && !senha)}>
            {{ entrar: 'Entrar', criar: 'Criar conta', esqueci: 'Enviar link' }[modo]}
          </Botao>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        {estado?.google && modo !== 'esqueci' && (
          <>
            <Botao type="button" className="w-full" carregando={ocupado === 'google'} onClick={google}>
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" /></svg>
              Continuar com Google
            </Botao>
            {ocupado === 'google' && <p className="text-xs text-chumbo-400">Termine o login na janela do navegador que abriu e volte aqui.</p>}
            <div className="flex items-center gap-3 text-[11px] tracking-wider text-chumbo-500 uppercase"><span className="h-px flex-1 bg-carvao-700" />ou com e-mail<span className="h-px flex-1 bg-carvao-700" /></div>
          </>
        )}
        <Campo rotulo="E-mail">
          <Entrada type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Campo>
        {modo !== 'esqueci' && (
          <Campo rotulo="Senha da conta" dica={modo === 'criar' ? 'Pelo menos 8 caracteres. É diferente da senha da igreja.' : undefined}>
            <Entrada type="password" autoComplete={modo === 'criar' ? 'new-password' : 'current-password'} value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={modo === 'criar' ? 8 : undefined} />
          </Campo>
        )}
        {modo === 'criar' && (
          <Campo rotulo="Repita a senha">
            <Entrada type="password" autoComplete="new-password" value={senha2} onChange={(e) => setSenha2(e.target.value)} required />
          </Campo>
        )}
        {erro && <p role="alert" className="rounded-md border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200">{erro}</p>}
        <button type="submit" hidden />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {modo !== 'entrar' && <button type="button" className="text-ouro-400 hover:text-ouro-300" onClick={() => setModo('entrar')}>Já tenho conta</button>}
          {modo !== 'criar' && <button type="button" className="text-ouro-400 hover:text-ouro-300" onClick={() => setModo('criar')}>Criar conta</button>}
          {modo === 'entrar' && <button type="button" className="text-chumbo-400 hover:text-chumbo-200" onClick={() => setModo('esqueci')}>Esqueci a senha</button>}
        </div>
      </form>
    </Dialogo>
  );
}

/** Chip da conta (tela inicial e configurações): entrar, ou e-mail + sair. */
export function ChipConta({ estado, aoEntrar, aoMudar, className }: { estado: EstadoNuvem | null; aoEntrar: () => void; aoMudar: (e: EstadoNuvem) => void; className?: string }) {
  if (!estado?.configurada) return null;
  const c = estado.conta;
  if (!c) {
    return (
      <Botao className={className} onClick={aoEntrar}>
        <Cloud className="size-4" /> Entrar na nuvem
      </Botao>
    );
  }
  return (
    <div className={cx('flex items-center gap-2 rounded-md border border-carvao-700 bg-carvao-800/80 py-1 pr-1 pl-3 text-xs', className)}>
      <Cloud className={cx('size-4', c.verificado ? 'text-emerald-400' : 'text-amber-400')} aria-hidden />
      <span className="max-w-56 truncate text-chumbo-200" title={c.email}>{c.email}</span>
      {!c.verificado && (
        <button onClick={aoEntrar} className="rounded px-1.5 py-0.5 text-amber-300 hover:bg-carvao-700">confirmar e-mail</button>
      )}
      <button onClick={() => api.post<EstadoNuvem>('/nuvem/conta/sair').then(aoMudar)} className="rounded p-1.5 text-chumbo-400 hover:bg-carvao-700 hover:text-white" aria-label="Sair da conta da nuvem" title="Sair da conta">
        <LogOut className="size-3.5" />
      </button>
    </div>
  );
}
