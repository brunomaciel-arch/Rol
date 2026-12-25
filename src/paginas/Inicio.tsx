import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Upload, MapPin, Users, Trash2, ArrowRight, HardDrive, Church, Loader2, Lock, LockOpen, Cloud, CloudDownload, MailOpen } from 'lucide-react';
import { api, ApiErro, ehArquivoProtegido } from '../lib/api';
import { PedirSenha, SenhaGerada, type MotivoSenha } from '../components/Senha';
import { useApp, useToast } from '../lib/contexto';
import { bytes, tempoDesde } from '../lib/formato';
import { Botao, Campo, Dialogo, Entrada, Selo, cx } from '../components/ui';
import { Marca } from '../components/Marca';
import { ChipConta, DialogoConta } from '../components/ContaNuvem';
import { useNuvem, type EstadoNuvem } from '../lib/nuvem';

interface Perfil {
  id: string;
  nome: string;
  cidade: string | null;
  uf: string | null;
  presbiterio: string | null;
  ultimoAcesso: string | null;
  comungantes?: number;
  naoComungantes?: number;
  tamanho: number;
  ultimoUsado: boolean;
  ilegivel?: boolean;
  protegido: boolean;
}
interface Resposta {
  perfis: Perfil[];
  pasta: string;
}

const VAZIO = { nome: '', cidade: '', uf: '', presbiterio: '', sinodo: '' };

/** Tela inicial: escolher, criar, importar ou remover a igreja. */
export function Inicio() {
  const nav = useNavigate();
  const toast = useToast();
  const { recarregar } = useApp();
  const [dados, setDados] = useState<Resposta | null>(null);
  const [criando, setCriando] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [remover, setRemover] = useState<Perfil | null>(null);
  const [pedirSenha, setPedirSenha] = useState<Perfil | null>(null);
  const [arquivoProtegido, setArquivoProtegido] = useState<File | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<{ senha: string; recuperacao?: string | null; nome: string; motivo: MotivoSenha } | null>(null);
  const [confirmacao, setConfirmacao] = useState('');
  const arquivo = useRef<HTMLInputElement>(null);
  const { estado: nuvem, setEstado: setNuvem } = useNuvem();
  const [dialogoConta, setDialogoConta] = useState(false);
  const [locais, setLocais] = useState<Record<string, { minha: boolean; pendente: boolean; removida: boolean }>>({});
  const contaPronta = !!nuvem?.conta?.verificado;

  const carregar = () =>
    api.get<Resposta>('/sistema/perfis').then((r) => {
      setDados(r);
      if (!r.perfis.length && !contaPronta) setCriando(true);
      api.get<typeof locais>('/nuvem/locais').then(setLocais).catch(() => setLocais({}));
    });

  useEffect(() => {
    // Ao chegar à tela inicial, nenhuma igreja fica aberta.
    api.post('/sistema/perfis/sair').finally(carregar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entrar = () => {
    recarregar();
    nav('/painel');
  };

  const abrir = async (p: Perfil) => {
    if (p.protegido) {
      setPedirSenha(p);
      return;
    }
    // Igreja de versão anterior, sem senha: é protegida agora, e a senha nova é mostrada.
    setAbrindo(p.id);
    try {
      const r = await api.post<{ senhaNova: string; recuperacaoNova?: string }>('/sistema/perfis/ativar', { id: p.id });
      setSenhaGerada({ senha: r.senhaNova, recuperacao: r.recuperacaoNova, nome: p.nome, motivo: 'protegida' });
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setAbrindo(null);
    }
  };

  const abrirComSenha = async (senha: string) => {
    const r = await api.post<{ via?: string; senha?: string }>('/sistema/perfis/ativar', { id: pedirSenha!.id, senha });
    const nome = pedirSenha!.nome;
    setPedirSenha(null);
    // Aberta pela chave de recuperação: mostra a senha antes de entrar.
    if (r.via === 'recuperacao' && r.senha) setSenhaGerada({ senha: r.senha, nome, motivo: 'recuperada' });
    else entrar();
  };

  const criar = async () => {
    try {
      const r = await api.post<{ senha: string; recuperacao?: string; nome: string }>('/sistema/perfis', form);
      setSenhaGerada({ senha: r.senha, recuperacao: r.recuperacao, nome: r.nome, motivo: 'criada' });
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };

  const importar = async (f: File) => {
    if (await ehArquivoProtegido(f)) {
      setArquivoProtegido(f);
      return;
    }
    setAbrindo('importando');
    try {
      const r = await api.post<{ nome: string; senha: string; recuperacao?: string }>('/sistema/perfis/importar', f);
      setSenhaGerada({ senha: r.senha, recuperacao: r.recuperacao, nome: r.nome, motivo: 'importada' });
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setAbrindo(null);
    }
  };

  const importarProtegido = async (senha: string) => {
    const r = await api.post<{ nome: string; via?: string; senha?: string }>('/sistema/perfis/importar', arquivoProtegido!, { 'x-senha': senha });
    setArquivoProtegido(null);
    if (r.via === 'recuperacao' && r.senha) {
      setSenhaGerada({ senha: r.senha, nome: r.nome, motivo: 'recuperada' });
      return;
    }
    toast('ok', `“${r.nome}” importada. A senha continua a mesma do backup.`);
    entrar();
  };

  const confirmarRemocao = async () => {
    if (!remover) return;
    try {
      const j = await api.del<{ arquivo: string }>(`/sistema/perfis/${remover.id}`, { confirmacao });
      toast('ok', `Igreja removida. O arquivo foi guardado em dados/backups/${j.arquivo}.`);
      setRemover(null);
      setConfirmacao('');
      carregar();
    } catch (e) {
      toast('erro', (e as Error).message);
    }
  };

  const set = (k: keyof typeof VAZIO) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_var(--brilho)_0%,_var(--color-carvao-900)_55%)]">
      <div className="mx-auto max-w-5xl px-8 pt-16 pb-12">
        <div className="-mt-8 mb-6 flex min-h-9 justify-end">
          <ChipConta estado={nuvem} aoEntrar={() => setDialogoConta(true)} aoMudar={(e) => { setNuvem(e); carregar(); }} />
        </div>
        {/* Marca */}
        <header className="mb-12 flex flex-col items-center text-center">
          <div className="mb-6 flex size-24 items-center justify-center rounded-3xl border border-ouro-600/40 bg-carvao-800 shadow-xl shadow-black/50">
            <Marca className="size-16" />
          </div>
          <h1 className="titulo text-6xl tracking-wide">Rol</h1>
          <p className="mt-3 text-sm text-chumbo-400">Secretaria da igreja local · rol de membros, governo e área pastoral, conforme o Manual Presbiteriano</p>
          <div className="linha-ouro mt-6 w-64 opacity-40" />
        </header>

        {!dados ? (
          <div className="flex justify-center py-16 text-chumbo-400"><Loader2 className="size-5 animate-spin" /></div>
        ) : (
          <>
            {dados.perfis.length > 0 && (
              <section>
                <div className="mb-4 flex items-end justify-between">
                  <div>
                    <p className="rotulo-secao">Escolha a igreja</p>
                    <p className="mt-1 text-xs text-chumbo-500">Cada igreja é guardada num arquivo independente.</p>
                  </div>
                  <div className="flex gap-2">
                    <Botao onClick={() => arquivo.current?.click()} carregando={abrindo === 'importando'}><Upload className="size-4" /> Importar backup</Botao>
                    <Botao variante="primario" onClick={() => setCriando(true)}><Plus className="size-4" /> Nova igreja</Botao>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {dados.perfis.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => !p.ilegivel && abrir(p)}
                      className={cx(
                        'group relative cursor-pointer rounded-xl border bg-carvao-800/70 p-5 text-left transition-all',
                        p.ultimoUsado ? 'border-ouro-600/40' : 'border-carvao-700',
                        'hover:-translate-y-0.5 hover:border-ouro-500/60 hover:bg-carvao-750 hover:shadow-xl hover:shadow-black/40',
                        p.ilegivel && 'cursor-not-allowed opacity-50',
                      )}
                    >
                      <div className="flex items-start gap-4">
                        <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-carvao-700 bg-carvao-900 text-ouro-500">
                          {abrindo === p.id ? <Loader2 className="size-5 animate-spin" /> : <Church className="size-5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          {p.ultimoUsado && <Selo tom="ouro" className="mb-1.5">última usada</Selo>}
                          <h2 className="line-clamp-2 font-display text-2xl leading-tight font-semibold text-white" title={p.nome}>
                            <button type="button" disabled={p.ilegivel} onClick={(e) => { e.stopPropagation(); abrir(p); }} className="text-left focus:outline-none focus-visible:underline focus-visible:decoration-ouro-500 after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ouro-500/70">
                              {p.nome}
                            </button>
                          </h2>
                          {locais[p.id] && !locais[p.id].removida && (
                            <Selo tom={locais[p.id].minha ? 'info' : 'neutro'} className="mt-1.5">
                              <Cloud className="size-3" aria-hidden /> {locais[p.id].minha ? (locais[p.id].pendente ? 'na nuvem · alterações a enviar' : 'na nuvem') : 'ligada a outra conta'}
                            </Selo>
                          )}
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-chumbo-400">
                            <MapPin className="size-3" />
                            {[p.cidade && `${p.cidade}${p.uf ? ' – ' + p.uf : ''}`, p.presbiterio].filter(Boolean).join(' · ') || 'Local não informado'}
                          </p>
                          <div className="mt-4 flex items-center gap-5 text-xs text-chumbo-400">
                            <span className="flex items-center gap-1.5"><Users className="size-3.5 text-chumbo-500" /><b className="font-display text-base font-semibold text-chumbo-200">{p.comungantes ?? '—'}</b> comungantes</span>
                            <span><b className="font-display text-base font-semibold text-chumbo-200">{p.naoComungantes ?? '—'}</b> não comungantes</span>
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-chumbo-500">
                            {p.protegido ? (
                              <><Lock className="size-3 text-ouro-600" /> Protegida por senha</>
                            ) : (
                              <><LockOpen className="size-3 text-amber-400" /> <span className="text-amber-300/90">Sem senha (versão anterior) — será protegida ao abrir</span></>
                            )}
                            <span>· {p.ilegivel ? 'Arquivo ilegível' : p.ultimoAcesso ? `Aberta ${tempoDesde(p.ultimoAcesso)}` : 'Ainda não aberta neste computador'} · {bytes(p.tamanho)}</span>
                          </p>
                        </div>
                        <ArrowRight className="mt-2 size-4 text-chumbo-600 transition-colors group-hover:text-ouro-400" />
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRemover(p);
                          setConfirmacao('');
                        }}
                        className="absolute right-3 bottom-3 z-10 rounded p-1.5 text-chumbo-500 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-carvao-700 hover:text-red-400"
                        title="Remover igreja"
                        aria-label={`Remover ${p.nome}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {contaPronta && <NaNuvem aoBaixar={(id, nome) => { carregar(); setPedirSenha({ id, nome, protegido: true } as Perfil); }} />}

            {/* Criação */}
            {criando && (
              <section className={cx('mx-auto rounded-xl border border-carvao-700 bg-carvao-800/80 p-6', dados.perfis.length ? 'mt-8' : 'max-w-xl')}>
                <h2 className="titulo text-2xl">{dados.perfis.length ? 'Nova igreja' : 'Comece cadastrando a sua igreja'}</h2>
                <p className="mt-1 mb-5 text-xs text-chumbo-400">Ao criar, o aplicativo gera a senha da igreja — mostrada uma única vez. Os demais dados podem ser completados depois.</p>
                <div className="grid grid-cols-2 gap-4">
                  <Campo rotulo="Nome da igreja" obrigatorio className="col-span-2">
                    <Entrada value={form.nome} onChange={set('nome')} placeholder="Igreja Presbiteriana de …" onKeyDown={(e) => e.key === 'Enter' && form.nome.trim().length >= 3 && criar()} />
                  </Campo>
                  <Campo rotulo="Cidade"><Entrada value={form.cidade} onChange={set('cidade')} /></Campo>
                  <Campo rotulo="UF"><Entrada value={form.uf} onChange={set('uf')} maxLength={2} /></Campo>
                  <Campo rotulo="Presbitério"><Entrada value={form.presbiterio} onChange={set('presbiterio')} /></Campo>
                  <Campo rotulo="Sínodo"><Entrada value={form.sinodo} onChange={set('sinodo')} /></Campo>
                </div>
                <div className="mt-6 flex items-center justify-between gap-3">
                  {dados.perfis.length === 0 ? (
                    <button onClick={() => arquivo.current?.click()} className="flex items-center gap-1.5 text-xs text-chumbo-400 hover:text-ouro-300">
                      <Upload className="size-3.5" /> Já tenho um backup (.sipb, .db ou .json)
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex gap-2">
                    {dados.perfis.length > 0 && <Botao variante="fantasma" onClick={() => setCriando(false)}>Cancelar</Botao>}
                    <Botao variante="primario" onClick={criar} disabled={form.nome.trim().length < 3}>Criar e abrir</Botao>
                  </div>
                </div>
              </section>
            )}

            <footer className="mt-14 flex items-center justify-center gap-2 text-[11px] text-chumbo-500">
              <HardDrive className="size-3.5 text-ouro-600" aria-hidden />
              {contaPronta ? 'Funciona sem internet · dados cifrados neste computador e, cifrados, na sua nuvem' : 'Sem internet · dados cifrados, somente neste computador'} · <span className="font-mono">{dados.pasta}</span>
            </footer>
          </>
        )}
      </div>

      <DialogoConta aberto={dialogoConta} aoFechar={() => setDialogoConta(false)} estado={nuvem} aoMudar={(e: EstadoNuvem) => { setNuvem(e); carregar(); }} />

      <input ref={arquivo} type="file" accept=".sipb,.db,.sqlite,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importar(f); }} />

      <PedirSenha
        aberto={!!pedirSenha}
        titulo="Abrir igreja"
        subtitulo={pedirSenha?.nome}
        acao="Abrir"
        permiteRecuperacao
        aoFechar={() => setPedirSenha(null)}
        aoConfirmar={abrirComSenha}
      />

      <PedirSenha
        aberto={!!arquivoProtegido}
        titulo="Importar backup protegido"
        subtitulo={arquivoProtegido?.name}
        acao="Importar"
        permiteRecuperacao
        aoFechar={() => setArquivoProtegido(null)}
        aoConfirmar={importarProtegido}
      >
        <p className="mb-4 text-sm text-chumbo-300">Informe a senha da igreja de onde o backup foi exportado. Ela continuará valendo para a igreja importada.</p>
      </PedirSenha>

      <SenhaGerada
        senha={senhaGerada?.senha ?? null}
        recuperacao={senhaGerada?.recuperacao}
        igreja={senhaGerada?.nome ?? ''}
        motivo={senhaGerada?.motivo ?? 'criada'}
        aoContinuar={() => {
          setSenhaGerada(null);
          entrar();
        }}
      />

      <Dialogo
        aberto={!!remover}
        aoFechar={() => setRemover(null)}
        titulo="Remover igreja"
        subtitulo={remover?.nome}
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setRemover(null)}>Cancelar</Botao>
            <Botao variante="perigo" onClick={confirmarRemocao} disabled={confirmacao.trim() !== remover?.nome}>Remover do aplicativo</Botao>
          </>
        }
      >
        <p className="mb-4 text-sm text-chumbo-300">
          A igreja deixa de aparecer na lista. O arquivo (cifrado) não é apagado: é movido para <span className="font-mono text-xs">dados/backups</span> e pode ser importado de volta com a senha da igreja.
        </p>
        <Campo rotulo="Para confirmar, digite o nome da igreja">
          <Entrada value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} placeholder={remover?.nome} />
        </Campo>
      </Dialogo>
    </div>
  );
}

interface IgrejaNuvem {
  gid: string;
  nome: string;
  papel: 'dono' | 'editor' | null;
  versao: number;
  tamanho: number;
  atualizado_em: string | null;
  atualizado_por: string | null;
  local: string | null;
}

/** Igrejas da conta que ainda não estão neste computador, e convites recebidos. */
function NaNuvem({ aoBaixar }: { aoBaixar: (id: string, nome: string) => void }) {
  const toast = useToast();
  const [dados, setDados] = useState<{ igrejas: IgrejaNuvem[]; convites: { gid: string; nome: string; dono_email: string | null }[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const carregar = () => api.get<typeof dados>('/nuvem/igrejas').then((d) => { setDados(d); setErro(null); }).catch((e: ApiErro) => setErro(e.message));
  useEffect(() => {
    carregar();
  }, []);
  const fazer = async (gid: string, fn: () => Promise<void>) => {
    setOcupado(gid);
    try {
      await fn();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };
  if (erro) return <p className="mt-8 text-center text-xs text-amber-300">{erro}</p>;
  const fora = dados?.igrejas.filter((i) => !i.local) ?? [];
  if (!dados || (!fora.length && !dados.convites.length)) return null;
  return (
    <section className="mt-10" aria-labelledby="titulo-nuvem">
      <p id="titulo-nuvem" className="rotulo-secao mb-1">Na sua nuvem</p>
      <p className="mb-4 text-xs text-chumbo-500">Igrejas da sua conta que ainda não estão neste computador. Depois de baixar, abra com a senha da igreja.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {dados.convites.map((c) => (
          <div key={c.gid} className="flex items-center gap-3 rounded-xl border border-sky-900/60 bg-sky-950/20 p-4">
            <MailOpen className="size-5 shrink-0 text-sky-300" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-semibold text-white">{c.nome}</p>
              <p className="text-xs text-chumbo-400">Convite{c.dono_email ? ` de ${c.dono_email}` : ''}</p>
            </div>
            <Botao tamanho="sm" variante="fantasma" disabled={!!ocupado} onClick={() => fazer(c.gid, async () => { await api.post(`/nuvem/convites/${c.gid}/recusar`); await carregar(); })}>Recusar</Botao>
            <Botao tamanho="sm" variante="primario" carregando={ocupado === c.gid} onClick={() => fazer(c.gid, async () => { await api.post(`/nuvem/convites/${c.gid}/aceitar`); toast('ok', `Convite aceito: ${c.nome}.`); await carregar(); })}>Aceitar</Botao>
          </div>
        ))}
        {fora.map((i) => (
          <div key={i.gid} className="flex items-center gap-3 rounded-xl border border-carvao-700 bg-carvao-800/70 p-4">
            <Cloud className="size-5 shrink-0 text-sky-300" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-semibold text-white">{i.nome}</p>
              <p className="text-xs text-chumbo-400">{bytes(i.tamanho)} · atualizada {tempoDesde(i.atualizado_em)}{i.atualizado_por ? ` em ${i.atualizado_por}` : ''}</p>
            </div>
            <Botao tamanho="sm" carregando={ocupado === i.gid} onClick={() => fazer(i.gid, async () => {
              const r = await api.post<{ id: string; nome: string }>(`/nuvem/igrejas/${i.gid}/baixar`);
              toast('ok', `“${r.nome}” baixada. Digite a senha da igreja para abrir.`);
              await carregar();
              aoBaixar(r.id, r.nome);
            })}><CloudDownload className="size-4" /> Baixar</Botao>
          </div>
        ))}
      </div>
    </section>
  );
}
