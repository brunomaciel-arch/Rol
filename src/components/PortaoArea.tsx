import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Lock, LockKeyhole, KeyRound, ShieldCheck, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useApp, useToast } from '../lib/contexto';
import { Botao, Caixa, Campo, Carregando, Dialogo, Entrada, cx } from './ui';
import { CartaoSenha } from './Senha';

export type Area = 'tesouraria' | 'gabinete';
interface EstadoArea {
  area: Area;
  rotulo: string;
  criada: boolean;
  aberta: boolean;
  criadaEm: string | null;
  recuperacaoEm: string | null;
  fechaEmMs: number | null;
}

const NOMES: Record<Area, { nome: string; artigo: string; para: string }> = {
  tesouraria: { nome: 'tesouraria', artigo: 'a', para: 'Só quem souber esta senha vê e altera a tesouraria. Nem a senha da igreja a abre.' },
  gabinete: { nome: 'gabinete pastoral', artigo: 'o', para: 'Só quem souber esta senha lê os aconselhamentos. Nem a senha da igreja os abre — o sigilo pastoral fica preservado.' },
};

/** Força aproximada de uma senha escolhida (0–4), para orientar quem cria. */
export function forcaSenha(s: string) {
  let p = 0;
  if (s.length >= 8) p++;
  if (s.length >= 12) p++;
  if (/[a-z]/.test(s) && /[A-Z]/.test(s)) p++;
  if (/\d/.test(s) && /[^A-Za-z0-9]/.test(s)) p++;
  return Math.min(p, 4);
}

const CtxArea = createContext<{ estado: EstadoArea | null; fechar: () => void; recarregar: () => void }>({ estado: null, fechar: () => {}, recarregar: () => {} });
export const useArea = () => useContext(CtxArea);

export function useEstadoArea(area: Area) {
  const [estado, setEstado] = useState<EstadoArea | null>(null);
  const recarregar = useCallback(() => api.get<EstadoArea>(`/areas/${area}`).then(setEstado).catch(() => {}), [area]);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { estado, setEstado, recarregar };
}

/**
 * Mostra o conteúdo só com a área aberta. No primeiro acesso, cria a senha (e mostra a chave de
 * recuperação uma única vez); depois, pede a senha; "esqueci" usa a chave de recuperação.
 */
export function PortaoArea({ area, children }: { area: Area; children: ReactNode }) {
  const { estado, setEstado, recarregar } = useEstadoArea(area);
  const { igreja } = useApp();
  const toast = useToast();
  const [recuperacao, setRecuperacao] = useState<string | null>(null);

  // Se a área fechar sozinha (inatividade), qualquer pedido volta 423: confere de tempos em tempos.
  useEffect(() => {
    if (!estado?.aberta) return;
    const t = setInterval(recarregar, 60_000);
    return () => clearInterval(t);
  }, [estado?.aberta, recarregar]);

  const fechar = useCallback(() => {
    api.post<EstadoArea>(`/areas/${area}/fechar`).then(setEstado).catch(() => {});
  }, [area, setEstado]);

  if (!estado) return <Carregando />;
  if (recuperacao) {
    return (
      <MostrarRecuperacao
        area={area}
        chave={recuperacao}
        igreja={igreja?.nome ?? ''}
        aoContinuar={() => {
          setRecuperacao(null);
          toast('ok', `${estado.rotulo} pronta para uso.`);
        }}
      />
    );
  }
  if (!estado.aberta) {
    return estado.criada ? (
      <AbrirArea area={area} aoAbrir={setEstado} />
    ) : (
      <CriarArea
        area={area}
        aoCriar={(e, chave) => {
          setEstado(e);
          setRecuperacao(chave);
        }}
      />
    );
  }
  return <CtxArea.Provider value={{ estado, fechar, recarregar }}>{children}</CtxArea.Provider>;
}

function Moldura({ icone, titulo, children }: { icone: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-carvao-700 bg-carvao-800/70 p-6">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-lg border border-ouro-600/40 bg-carvao-900 text-ouro-400">{icone}</div>
        <h2 className="titulo text-2xl">{titulo}</h2>
      </div>
      {children}
    </div>
  );
}

export function CampoSenha({ rotulo, valor, aoMudar, autoComplete, dica, autoFocus }: { rotulo: string; valor: string; aoMudar: (v: string) => void; autoComplete: string; dica?: ReactNode; autoFocus?: boolean }) {
  const [ver, setVer] = useState(false);
  return (
    <Campo rotulo={rotulo} dica={dica}>
      <div className="relative">
        <Entrada type={ver ? 'text' : 'password'} value={valor} onChange={(e) => aoMudar(e.target.value)} autoComplete={autoComplete} className="pr-10" autoFocus={autoFocus} spellCheck={false} />
        <button type="button" onClick={() => setVer((v) => !v)} className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-chumbo-500 hover:text-chumbo-200" aria-label={ver ? 'Ocultar a senha' : 'Mostrar a senha'}>
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </Campo>
  );
}

function Forca({ senha }: { senha: string }) {
  const f = forcaSenha(senha);
  const rotulos = ['muito fraca', 'fraca', 'razoável', 'boa', 'forte'];
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cx('h-1 flex-1 rounded-full', i < f ? (f >= 3 ? 'bg-emerald-500' : f === 2 ? 'bg-amber-500' : 'bg-red-500') : 'bg-carvao-700')} />
        ))}
      </div>
      <span className="w-20 text-right text-[11px] text-chumbo-400">{senha ? rotulos[f] : ''}</span>
    </div>
  );
}

function CriarArea({ area, aoCriar }: { area: Area; aoCriar: (e: EstadoArea, recuperacao: string) => void }) {
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const n = NOMES[area];
  const criar = async () => {
    if (senha !== senha2) return setErro('As senhas não conferem.');
    setOcupado(true);
    setErro(null);
    try {
      const r = await api.post<EstadoArea & { recuperacao: string }>(`/areas/${area}/criar`, { senha });
      aoCriar(r, r.recuperacao);
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Moldura icone={<KeyRound className="size-5" />} titulo={`Primeiro acesso: senha d${n.artigo} ${n.nome}`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); criar(); }}>
        <p className="text-sm text-chumbo-300">{n.para}</p>
        <CampoSenha rotulo="Crie a senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" autoFocus dica="Pelo menos 8 caracteres, diferente da senha da igreja. Maiúsculas e minúsculas contam." />
        <Forca senha={senha} />
        <CampoSenha rotulo="Repita a senha" valor={senha2} aoMudar={setSenha2} autoComplete="new-password" />
        {erro && <p role="alert" className="text-sm text-red-300">{erro}</p>}
        <p className="text-xs text-chumbo-400">Em seguida, o Rol mostra uma <b className="text-sky-200">chave de recuperação</b>, uma única vez. Com ela dá para criar uma senha nova se esta for esquecida.</p>
        <Botao type="submit" variante="primario" carregando={ocupado} disabled={senha.length < 8 || !senha2}>Criar a senha</Botao>
      </form>
    </Moldura>
  );
}

function MostrarRecuperacao({ area, chave, igreja, aoContinuar }: { area: Area; chave: string; igreja: string; aoContinuar: () => void }) {
  const [guardei, setGuardei] = useState(false);
  const n = NOMES[area];
  return (
    <Moldura icone={<ShieldCheck className="size-5" />} titulo="Guarde a chave de recuperação">
      <div className="space-y-4">
        <p className="text-sm text-chumbo-300">Se a senha d{n.artigo} {n.nome} for esquecida, esta chave permite criar uma senha nova sem perder nada. Ela aparece <b>só agora</b>.</p>
        <CartaoSenha senha={chave} igreja={igreja} tipo="recuperacao" area={n.nome} />
        <div className="flex gap-3 rounded-lg border border-amber-800/50 bg-amber-950/25 p-3.5 text-xs text-amber-100">
          <AlertTriangle className="size-4 shrink-0 text-amber-400" aria-hidden />
          <p>Guarde-a longe do computador (impressa, em envelope lacrado com o presidente do Conselho). Sem a senha e sem esta chave, ninguém — nem o suporte — consegue abrir {n.artigo} {n.nome}.</p>
        </div>
        <Caixa rotulo="Guardei a chave de recuperação em local seguro" checked={guardei} onChange={setGuardei} />
        <Botao variante="primario" disabled={!guardei} onClick={aoContinuar}>Continuar</Botao>
      </div>
    </Moldura>
  );
}

function AbrirArea({ area, aoAbrir }: { area: Area; aoAbrir: (e: EstadoArea) => void }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [esqueci, setEsqueci] = useState(false);
  const n = NOMES[area];
  const abrir = async () => {
    setOcupado(true);
    setErro(null);
    try {
      aoAbrir(await api.post<EstadoArea>(`/areas/${area}/abrir`, { senha }));
    } catch (e) {
      setErro((e as ApiErro).message);
      setSenha('');
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Moldura icone={<LockKeyhole className="size-5" />} titulo={`${n.nome[0].toUpperCase()}${n.nome.slice(1)} protegid${n.artigo}`}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); abrir(); }}>
        <p className="text-sm text-chumbo-300">Digite a senha d{n.artigo} {n.nome}. Ela fecha sozinha depois de 15 minutos sem uso.</p>
        <CampoSenha rotulo="Senha" valor={senha} aoMudar={setSenha} autoComplete="current-password" autoFocus />
        {erro && <p role="alert" className="text-sm text-red-300">{erro}</p>}
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => setEsqueci(true)} className="text-xs text-chumbo-400 hover:text-ouro-300">Esqueci a senha</button>
          <Botao type="submit" variante="primario" carregando={ocupado} disabled={!senha}><Lock className="size-4" /> Abrir</Botao>
        </div>
      </form>
      <Redefinir area={area} aberto={esqueci} aoFechar={() => setEsqueci(false)} aoRedefinir={aoAbrir} />
    </Moldura>
  );
}

function Redefinir({ area, aberto, aoFechar, aoRedefinir }: { area: Area; aberto: boolean; aoFechar: () => void; aoRedefinir: (e: EstadoArea) => void }) {
  const toast = useToast();
  const [chave, setChave] = useState('');
  const [senha, setSenha] = useState('');
  const [senha2, setSenha2] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const n = NOMES[area];
  const enviar = async () => {
    if (senha !== senha2) return setErro('As senhas não conferem.');
    setOcupado(true);
    setErro(null);
    try {
      const e = await api.post<EstadoArea>(`/areas/${area}/redefinir`, { recuperacao: chave, senha });
      toast('ok', 'Senha nova definida. A chave de recuperação continua valendo.');
      aoFechar();
      aoRedefinir(e);
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Criar senha nova"
      subtitulo={`Use a chave de recuperação d${n.artigo} ${n.nome}`}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" carregando={ocupado} disabled={!chave || senha.length < 8} onClick={enviar}>Definir senha nova</Botao>
        </>
      }
    >
      <div className="space-y-4">
        <Campo rotulo="Chave de recuperação" dica="32 letras e números, em grupos de 4 (com ou sem hífens)">
          <Entrada value={chave} onChange={(e) => setChave(e.target.value)} className="font-mono tracking-wider uppercase" spellCheck={false} autoComplete="off" />
        </Campo>
        <CampoSenha rotulo="Senha nova" valor={senha} aoMudar={setSenha} autoComplete="new-password" />
        <Forca senha={senha} />
        <CampoSenha rotulo="Repita a senha nova" valor={senha2} aoMudar={setSenha2} autoComplete="new-password" />
        {erro && <p role="alert" className="text-sm text-red-300">{erro}</p>}
      </div>
    </Dialogo>
  );
}

/** Trocar a senha e gerar chave de recuperação nova (área aberta). */
export function SegurancaArea({ area }: { area: Area }) {
  const { estado, fechar } = useArea();
  const { igreja } = useApp();
  const toast = useToast();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [nova2, setNova2] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [chave, setChave] = useState<string | null>(null);
  const n = NOMES[area];
  const trocar = async () => {
    if (nova !== nova2) return toast('erro', 'As senhas novas não conferem.');
    setOcupado('trocar');
    try {
      await api.post(`/areas/${area}/trocar`, { atual, nova });
      toast('ok', 'Senha trocada.');
      setAtual('');
      setNova('');
      setNova2('');
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-carvao-700 bg-carvao-800/70 p-5">
        <h2 className="mb-4 text-sm font-semibold text-white">Trocar a senha d{n.artigo} {n.nome}</h2>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); trocar(); }}>
          <CampoSenha rotulo="Senha atual" valor={atual} aoMudar={setAtual} autoComplete="current-password" />
          <CampoSenha rotulo="Senha nova" valor={nova} aoMudar={setNova} autoComplete="new-password" />
          <Forca senha={nova} />
          <CampoSenha rotulo="Repita a senha nova" valor={nova2} aoMudar={setNova2} autoComplete="new-password" />
          <Botao type="submit" carregando={ocupado === 'trocar'} disabled={!atual || nova.length < 8}>Trocar a senha</Botao>
        </form>
      </section>
      <section className="space-y-4 rounded-xl border border-carvao-700 bg-carvao-800/70 p-5">
        <h2 className="text-sm font-semibold text-white">Chave de recuperação</h2>
        <p className="text-sm text-chumbo-300">Perdeu a chave, ou alguém que não devia a viu? Gere outra: a anterior deixa de valer.</p>
        {estado?.recuperacaoEm && <p className="text-xs text-chumbo-500">Chave atual gerada em {new Date(estado.recuperacaoEm).toLocaleDateString('pt-BR')}.</p>}
        {chave ? (
          <CartaoSenha senha={chave} igreja={igreja?.nome ?? ''} tipo="recuperacao" area={n.nome} />
        ) : (
          <Botao carregando={ocupado === 'chave'} onClick={async () => {
            setOcupado('chave');
            try {
              setChave((await api.post<{ recuperacao: string }>(`/areas/${area}/recuperacao`)).recuperacao);
            } catch (e) {
              toast('erro', (e as ApiErro).message);
            } finally {
              setOcupado(null);
            }
          }}><KeyRound className="size-4" /> Gerar chave nova</Botao>
        )}
        <div className="border-t border-carvao-700 pt-4">
          <Botao variante="fantasma" onClick={fechar}><Lock className="size-4" /> Fechar {n.artigo} {n.nome} agora</Botao>
        </div>
      </section>
    </div>
  );
}

/**
 * Versão compacta (dentro de um cartão): mostra o conteúdo com a área aberta; senão, um campo
 * de senha em linha. Se a área ainda não tem senha, aponta para onde criá-la.
 */
export function PortaoCompacto({ area, criarEm, children }: { area: Area; criarEm: string; children: ReactNode }) {
  const { estado, setEstado, recarregar } = useEstadoArea(area);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const n = NOMES[area];
  const fechar = useCallback(() => {
    api.post<EstadoArea>(`/areas/${area}/fechar`).then(setEstado).catch(() => {});
  }, [area, setEstado]);
  if (!estado) return <Carregando />;
  if (estado.aberta) return <CtxArea.Provider value={{ estado, fechar, recarregar }}>{children}</CtxArea.Provider>;
  if (!estado.criada) {
    return (
      <p className="text-sm text-chumbo-400">
        Protegido pela senha d{n.artigo} {n.nome}, que ainda não foi criada. <a href={criarEm} className="text-ouro-400 hover:text-ouro-300">Criar a senha</a>
      </p>
    );
  }
  const abrir = async () => {
    setOcupado(true);
    setErro(null);
    try {
      setEstado(await api.post<EstadoArea>(`/areas/${area}/abrir`, { senha }));
      setSenha('');
    } catch (e) {
      setErro((e as ApiErro).message);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); abrir(); }}>
      <p className="flex items-center gap-1.5 text-xs text-chumbo-400"><Lock className="size-3.5" aria-hidden /> Protegido pela senha d{n.artigo} {n.nome}.</p>
      <div className="flex gap-2">
        <Entrada type="password" value={senha} onChange={(e) => setSenha(e.target.value)} placeholder="Senha" aria-label={`Senha d${n.artigo} ${n.nome}`} autoComplete="current-password" />
        <Botao type="submit" tamanho="sm" carregando={ocupado} disabled={!senha} className="h-9">Abrir</Botao>
      </div>
      {erro && <p role="alert" className="text-xs text-red-300">{erro}</p>}
    </form>
  );
}
