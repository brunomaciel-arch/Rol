import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Upload, MapPin, Users, Trash2, ArrowRight, HardDrive, Church, Loader2, Lock, LockOpen } from 'lucide-react';
import { api, ApiErro, ehArquivoProtegido } from '../lib/api';
import { PedirSenha, SenhaGerada, type MotivoSenha } from '../components/Senha';
import { useApp, useToast } from '../lib/contexto';
import { bytes, tempoDesde } from '../lib/formato';
import { Botao, Campo, Dialogo, Entrada, Selo, cx } from '../components/ui';
import { Marca } from '../components/Marca';

interface Perfil {
  id: string;
  nome: string;
  cidade: string | null;
  uf: string | null;
  presbiterio: string | null;
  ultimoAcesso: string | null;
  comungantes: number;
  naoComungantes: number;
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

  const carregar = () =>
    api.get<Resposta>('/sistema/perfis').then((r) => {
      setDados(r);
      if (!r.perfis.length) setCriando(true);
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
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#1e1a12_0%,_#121212_55%)]">
      <div className="mx-auto max-w-5xl px-8 pt-16 pb-12">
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
                      role="button"
                      tabIndex={0}
                      onClick={() => !p.ilegivel && abrir(p)}
                      onKeyDown={(e) => e.key === 'Enter' && !p.ilegivel && abrir(p)}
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
                          <h2 className="line-clamp-2 font-display text-2xl leading-tight font-semibold text-white" title={p.nome}>{p.nome}</h2>
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-chumbo-400">
                            <MapPin className="size-3" />
                            {[p.cidade && `${p.cidade}${p.uf ? ' – ' + p.uf : ''}`, p.presbiterio].filter(Boolean).join(' · ') || 'Local não informado'}
                          </p>
                          <div className="mt-4 flex items-center gap-5 text-xs text-chumbo-400">
                            <span className="flex items-center gap-1.5"><Users className="size-3.5 text-chumbo-500" /><b className="font-display text-base font-semibold text-chumbo-200">{p.comungantes}</b> comungantes</span>
                            <span><b className="font-display text-base font-semibold text-chumbo-200">{p.naoComungantes}</b> não comungantes</span>
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-chumbo-500">
                            {p.protegido ? (
                              <><Lock className="size-3 text-ouro-600" /> Protegida por senha</>
                            ) : (
                              <><LockOpen className="size-3 text-amber-400" /> <span className="text-amber-300/90">Sem senha (versão anterior) — será protegida ao abrir</span></>
                            )}
                            <span>· {p.ilegivel ? 'Arquivo ilegível' : `Aberta ${tempoDesde(p.ultimoAcesso)}`} · {bytes(p.tamanho)}</span>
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
                        className="absolute right-3 bottom-3 rounded p-1.5 text-chumbo-600 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-carvao-700 hover:text-red-400"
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
              <HardDrive className="size-3.5 text-ouro-600" />
              Sem internet · dados cifrados, somente neste computador · <span className="font-mono">{dados.pasta}</span>
            </footer>
          </>
        )}
      </div>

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
