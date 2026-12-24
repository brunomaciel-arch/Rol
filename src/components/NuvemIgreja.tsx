import { useEffect, useState } from 'react';
import { Cloud, Copy, Paperclip, Link2, RefreshCw, Trash2, UserPlus, X, Inbox, Unplug } from 'lucide-react';
import { api, ApiErro } from '../lib/api';
import { useNuvem, type EstadoNuvem } from '../lib/nuvem';
import { useToast } from '../lib/contexto';
import { tempoDesde } from '../lib/formato';
import { tamanhoBR } from '../lib/oficio';
import { Botao, Caixa, Campo, Cartao, Dialogo, Entrada, Selo } from './ui';
import { DialogoConta } from './ContaNuvem';

interface Pessoas {
  papel: 'dono' | 'editor' | null;
  membros: { uid: string; email: string; papel: 'dono' | 'editor'; eu: boolean }[];
  convites: string[];
}

/** Configurações → Nuvem: ligar a igreja, quem tem acesso, formulário online, desligar. */
export function NuvemIgreja() {
  const toast = useToast();
  const { estado, setEstado } = useNuvem();
  const [dialogoConta, setDialogoConta] = useState(false);
  const [formulario, setFormulario] = useState(true);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [pessoas, setPessoas] = useState<Pessoas | null>(null);
  const [email, setEmail] = useState('');
  const [desligar, setDesligar] = useState<null | 'local' | 'apagar'>(null);
  const ig = estado?.igreja;
  const vinculada = !!ig?.vinculada && !!estado?.conta;

  const carregarPessoas = () => api.get<Pessoas>('/nuvem/pessoas').then(setPessoas).catch(() => setPessoas(null));
  useEffect(() => {
    if (vinculada) carregarPessoas();
  }, [vinculada]);

  const fazer = async (qual: string, fn: () => Promise<void>) => {
    setOcupado(qual);
    try {
      await fn();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };

  if (!estado) return null;
  const titulo = <span className="flex items-center gap-2"><Cloud className="size-4 text-sky-300" aria-hidden /> Nuvem</span>;

  if (!estado.configurada) {
    return (
      <Cartao titulo={titulo} className="scroll-mt-6">
        <p className="text-sm text-chumbo-400">A sincronização na nuvem não está configurada nesta instalação do Rol. Tudo continua funcionando neste computador.</p>
      </Cartao>
    );
  }

  const conta = estado.conta;
  return (
    <div id="nuvem" className="scroll-mt-6">
      <Cartao
        titulo={titulo}
        subtitulo="Use a mesma igreja em vários computadores. Tudo vai para a nuvem já cifrado: só abre com a senha da igreja."
        acao={vinculada ? <Selo tom={ig!.conflito || ig!.erro ? 'alerta' : ig!.pendente ? 'info' : 'ok'}>{ig!.conflito ? 'escolha a versão' : ig!.erro ? 'atenção' : ig!.pendente ? 'a enviar' : 'sincronizada'}</Selo> : undefined}
      >
        {!conta || !conta.verificado ? (
          <div className="space-y-3 text-sm text-chumbo-300">
            <p>{conta ? `Confirme o e-mail ${conta.email} para usar a nuvem.` : 'Entre na conta da nuvem (e-mail ou Google) para ligar esta igreja a ela.'}</p>
            <Botao variante="primario" onClick={() => setDialogoConta(true)}><Cloud className="size-4" /> {conta ? 'Confirmar e-mail' : 'Entrar na nuvem'}</Botao>
          </div>
        ) : ig?.outraConta ? (
          <p className="text-sm text-amber-200">Neste computador, esta igreja está ligada à nuvem de outra conta. Entre com aquela conta para sincronizá-la.</p>
        ) : !vinculada ? (
          <div className="space-y-4 text-sm text-chumbo-300">
            <ul className="list-disc space-y-1 pl-5 text-[13px] text-chumbo-400">
              <li>Depois de cada alteração, o Rol espera uns 18 segundos sem novas alterações e envia a versão nova.</li>
              <li>Sem internet, tudo continua funcionando; o envio acontece quando a conexão voltar.</li>
              <li>Em outro computador: entre na mesma conta, baixe a igreja e abra com a senha da igreja.</li>
              <li>Tesouraria e gabinete pastoral vão juntos, ainda protegidos pelas senhas deles.</li>
            </ul>
            <Caixa rotulo="Abrir também o link de cadastro online" dica="Membros preenchem o formulário pelo celular e o cadastro chega sozinho à fila de Cadastros recebidos." checked={formulario} onChange={setFormulario} />
            <Botao variante="primario" carregando={ocupado === 'ligar'} onClick={() => fazer('ligar', async () => {
              setEstado(await api.post<EstadoNuvem>('/nuvem/ligar', { formulario }));
              toast('ok', 'Igreja ligada à nuvem.');
            })}><Link2 className="size-4" /> Ligar esta igreja à nuvem ({conta.email})</Botao>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <div>
                <p className="text-chumbo-200">{ig!.pendente ? 'Alterações aguardando envio' : `Versão ${ig!.versao} na nuvem`}</p>
                <p className="text-[11px] text-chumbo-500">
                  {ig!.ultimoEnvio ? `Último envio ${tempoDesde(ig!.ultimoEnvio)}` : 'Sem envios deste computador ainda'}
                  {ig!.ultimaVerificacao ? ` · conferida ${tempoDesde(ig!.ultimaVerificacao)}` : ''}
                  {ig!.offline ? ' · sem internet agora' : ''}
                </p>
                {ig!.erro && <p className="mt-1 text-xs text-amber-300">{ig!.erro}</p>}
              </div>
              <Botao tamanho="sm" className="ml-auto" carregando={ocupado === 'sync'} onClick={() => fazer('sync', async () => {
                setEstado(await api.post<EstadoNuvem>('/nuvem/sincronizar'));
                toast('ok', 'Sincronizado.');
              })}><RefreshCw className="size-3.5" /> Sincronizar agora</Botao>
            </div>

            {/* Formulário online */}
            <div className="rounded-lg border border-carvao-700 bg-carvao-900/60 p-4">
              <div className="flex items-center gap-2">
                <Inbox className="size-4 text-ouro-500" aria-hidden />
                <p className="text-sm font-medium text-chumbo-200">Link de cadastro online</p>
                <Selo tom={ig!.formulario?.aberto ? 'ok' : 'neutro'} className="ml-auto">{ig!.formulario?.aberto ? 'aberto' : 'fechado'}</Selo>
              </div>
              <p className="mt-1 text-xs text-chumbo-400">Quem tem o link preenche o cadastro no celular; ele chega cifrado e entra sozinho em “Cadastros recebidos” (a secretaria confere antes de aplicar).</p>
              {ig!.formulario?.aberto && ig!.formulario.link && (
                <div className="mt-3 flex items-center gap-2">
                  <Entrada readOnly value={ig!.formulario.link} aria-label="Link do formulário de cadastro" className="font-mono text-xs" onFocus={(e) => e.target.select()} />
                  <Botao tamanho="sm" onClick={() => navigator.clipboard.writeText(ig!.formulario!.link!).then(() => toast('ok', 'Link copiado.'))}><Copy className="size-3.5" /> Copiar</Botao>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Botao tamanho="sm" carregando={ocupado === 'form'} onClick={() => fazer('form', async () => {
                  setEstado(await api.post<EstadoNuvem>('/nuvem/formulario', { aberto: !ig!.formulario?.aberto }));
                })}>{ig!.formulario?.aberto ? 'Fechar o link' : 'Abrir o link'}</Botao>
                {ig!.formulario?.aberto && (
                  <Botao tamanho="sm" variante="fantasma" carregando={ocupado === 'buscar'} onClick={() => fazer('buscar', async () => {
                    const r = await api.post<{ novos: number }>('/nuvem/cadastros/buscar');
                    toast('ok', r.novos ? `${r.novos} cadastro(s) novo(s) na fila.` : 'Nenhum cadastro novo.');
                  })}>Buscar cadastros agora</Botao>
                )}
              </div>
            </div>

            {/* Arquivos anexados */}
            {ig!.anexos && (
              <div className="rounded-lg border border-carvao-700 bg-carvao-900/60 p-4">
                <div className="flex items-center gap-2">
                  <Paperclip className="size-4 text-ouro-500" aria-hidden />
                  <p className="text-sm font-medium text-chumbo-200">Arquivos anexados</p>
                  <Selo tom={ig!.anexos.ligados ? 'ok' : 'neutro'} className="ml-auto">{ig!.anexos.enviando ? 'enviando' : ig!.anexos.ligados ? 'na nuvem' : 'só neste computador'}</Selo>
                </div>
                <p className="mt-1 text-xs text-chumbo-400">
                  {ig!.anexos.ligados
                    ? `Cada arquivo é enviado uma vez, já cifrado, e só é baixado em outro computador quando alguém o abre. Em uso: ${tamanhoBR(ig!.anexos.ocupado)} de ${tamanhoBR(ig!.anexos.limite)}.`
                    : 'Os arquivos ficam só no computador em que foram anexados. Os outros veem o registro do documento, mas não abrem o arquivo.'}
                </p>
                {ig!.anexos.ligados && ig!.anexos.semEspaco > 0 && <p className="mt-2 text-xs text-amber-300">{ig!.anexos.semEspaco === 1 ? '1 arquivo não coube na nuvem e ficou só no computador em que foi anexado.' : `${ig!.anexos.semEspaco} arquivos não couberam na nuvem e ficaram só no computador em que foram anexados.`}</p>}
                {ig!.anexos.erro && <p className="mt-2 text-xs text-amber-300">{ig!.anexos.erro}</p>}
                {ig!.papel === 'dono' && (
                  <Botao tamanho="sm" className="mt-3" carregando={ocupado === 'anexos'} onClick={() => fazer('anexos', async () => {
                    setEstado(await api.post<EstadoNuvem>('/nuvem/anexos', { ligados: !ig!.anexos!.ligados }));
                  })}>{ig!.anexos.ligados ? 'Não enviar anexos à nuvem' : 'Enviar anexos à nuvem'}</Botao>
                )}
              </div>
            )}

            {/* Quem tem acesso */}
            <div>
              <p className="mb-2 text-sm font-medium text-chumbo-200">Quem tem acesso na nuvem</p>
              <ul className="divide-y divide-carvao-700 rounded-lg border border-carvao-700">
                {pessoas?.membros.map((m) => (
                  <li key={m.uid} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-chumbo-200">{m.email}{m.eu && <span className="text-chumbo-500"> (você)</span>}</span>
                    <Selo tom={m.papel === 'dono' ? 'ouro' : 'neutro'}>{m.papel === 'dono' ? 'criou na nuvem' : 'pode editar'}</Selo>
                    {pessoas.papel === 'dono' && !m.eu && (
                      <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-red-300" aria-label={`Remover o acesso de ${m.email}`} onClick={() => fazer('rem', async () => setPessoas(await api.post<Pessoas>('/nuvem/pessoas/remover', { uid: m.uid })))}>
                        <X className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
                {pessoas?.convites.map((c) => (
                  <li key={c} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-chumbo-400">{c}</span>
                    <Selo tom="info">convite pendente</Selo>
                    {pessoas.papel === 'dono' && (
                      <button className="rounded p-1 text-chumbo-500 hover:bg-carvao-700 hover:text-red-300" aria-label={`Cancelar o convite de ${c}`} onClick={() => fazer('rem', async () => setPessoas(await api.post<Pessoas>('/nuvem/pessoas/cancelar-convite', { email: c })))}>
                        <X className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {pessoas?.papel === 'dono' && (
                <form className="mt-3 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); fazer('convidar', async () => { setPessoas(await api.post<Pessoas>('/nuvem/pessoas/convidar', { email })); setEmail(''); toast('ok', 'Convite registrado. A pessoa vê o convite ao entrar no Rol com este e-mail.'); }); }}>
                  <Campo rotulo="Convidar por e-mail" className="flex-1" dica="A pessoa também precisará da senha da igreja para abri-la.">
                    <Entrada type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="secretaria@exemplo.org" />
                  </Campo>
                  <Botao type="submit" carregando={ocupado === 'convidar'} disabled={!email}><UserPlus className="size-4" /> Convidar</Botao>
                </form>
              )}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-carvao-700 pt-4">
              <Botao tamanho="sm" variante="fantasma" onClick={() => setDesligar('local')}><Unplug className="size-3.5" /> Parar de sincronizar neste computador</Botao>
              <Botao tamanho="sm" variante="perigo" onClick={() => setDesligar('apagar')}><Trash2 className="size-3.5" /> {ig!.papel === 'dono' ? 'Apagar da nuvem' : 'Sair desta igreja na nuvem'}</Botao>
            </div>
          </div>
        )}
      </Cartao>

      <DialogoConta aberto={dialogoConta} aoFechar={() => setDialogoConta(false)} estado={estado} aoMudar={setEstado} />

      <Dialogo
        aberto={!!desligar}
        aoFechar={() => setDesligar(null)}
        titulo={desligar === 'apagar' ? (ig?.papel === 'dono' ? 'Apagar da nuvem' : 'Sair desta igreja na nuvem') : 'Parar de sincronizar'}
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setDesligar(null)}>Cancelar</Botao>
            <Botao variante={desligar === 'apagar' ? 'perigo' : 'primario'} carregando={ocupado === 'desligar'} onClick={() => fazer('desligar', async () => {
              setEstado(await api.post<EstadoNuvem>('/nuvem/desligar', { apagar: desligar === 'apagar' }));
              setDesligar(null);
              toast('ok', 'Pronto.');
            })}>Confirmar</Botao>
          </>
        }
      >
        <p className="text-sm text-chumbo-300">
          {desligar === 'apagar'
            ? ig?.papel === 'dono'
              ? 'A igreja, os arquivos anexados, o link de cadastro e a caixa de entrada são apagados da nuvem, e os outros computadores deixam de sincronizar. Os dados continuam neste computador (e nos seus backups).'
              : 'Esta conta deixa de ter acesso a esta igreja na nuvem. Os dados continuam neste computador.'
            : 'Este computador deixa de enviar e receber versões. A igreja continua na nuvem para os outros computadores.'}
        </p>
      </Dialogo>
    </div>
  );
}
