// Cadastros recebidos pelo formulário avulso: geração do formulário, importação dos arquivos
// e a fila de conferência — nada entra no banco sem a secretaria aplicar.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileDown, FolderInput, FileUp, ClipboardPaste, Inbox, Settings2, ShieldCheck, Link2, FolderOpen, CircleDashed, UserCheck, UserPlus, Trash2, CheckCircle2, Info, Cloud, Copy,
} from 'lucide-react';
import { useNuvem } from '../lib/nuvem';
import { api, ApiErro, ponte } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import type { AcaoFamiliar, CadastroDetalhe, CadastroResumo, Candidato } from '../lib/tipos';
import { dataBR } from '../lib/formato';
import { Abas, AreaTexto, Avatar, Botao, Cabecalho, Campo, Cartao, Carregando, Dialogo, Entrada, FalhaCarga, Selecao, Selo, Vazio, cx } from '../components/ui';

interface Config {
  impressao: string;
  link_envio: string | null;
  pasta: string | null;
  pendentes: number;
}
type Aba = 'pendente' | 'aplicado' | 'descartado';

const SITUACAO: Record<string, [string, string]> = {
  membro: ['Diz já ser membro', 'ouro'],
  deseja: ['Deseja ser membro', 'info'],
  frequentador: ['Frequentador', 'neutro'],
};

const dataHora = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

export function Cadastros() {
  const toast = useToast();
  const { recarregar: recarregarTudo } = useApp();
  const [aba, setAba] = useState<Aba>('pendente');
  const { dados: cfg, recarregar: recarregarCfg } = useDados<Config>('/cadastros/config');
  const { dados: lista, erro, carregando, recarregar } = useDados<CadastroResumo[]>(`/cadastros?status=${aba}`);
  const [aberto, setAberto] = useState<number | null>(null);
  const [colar, setColar] = useState(false);
  const [mostrarConfig, setMostrarConfig] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);

  const atualizar = () => {
    recarregar();
    recarregarCfg();
  };

  const gerarFormulario = async () => {
    setOcupado('form');
    try {
      const caminho = await api.baixar('/cadastros/formulario', {});
      if (caminho) toast('ok', 'Formulário salvo. Envie esse arquivo aos membros (ou hospede-o como página).');
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };

  const importarArquivos = async (arquivos: FileList | File[]) => {
    let novos = 0;
    let duplicados = 0;
    const erros: string[] = [];
    for (const f of Array.from(arquivos)) {
      try {
        const r = await api.post<{ duplicado?: boolean }>('/cadastros/importar', f);
        if (r.duplicado) duplicados++;
        else novos++;
      } catch (e) {
        erros.push(`${f.name}: ${(e as ApiErro).message}`);
      }
    }
    resumirImportacao(novos, duplicados, erros);
  };

  const resumirImportacao = (novos: number, duplicados: number, erros: string[]) => {
    if (novos) toast('ok', `${novos} cadastro(s) novo(s) na fila.`);
    if (duplicados) toast('info', `${duplicados} arquivo(s) já importado(s) antes — ignorado(s).`);
    if (!novos && !duplicados && !erros.length) toast('info', 'Nenhum arquivo de cadastro encontrado.');
    for (const e of erros.slice(0, 3)) toast('erro', e);
    if (aba !== 'pendente') setAba('pendente');
    atualizar();
  };

  const importarPasta = async () => {
    let pasta = cfg?.pasta;
    if (!pasta) {
      const r = await ponte().escolherPasta('Pasta onde chegam os cadastros (.sipc)');
      if (!r.pasta) return;
      pasta = r.pasta;
      await api.put('/cadastros/config', { pasta });
    }
    setOcupado('pasta');
    try {
      const r = await api.importarPasta(pasta);
      resumirImportacao(r.novos.length, r.duplicados, r.erros.map((e) => `${e.arquivo}: ${e.erro}`));
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setOcupado(null);
    }
  };

  return (
    <>
      <Cabecalho
        sobretitulo="Cadastro pelos próprios membros"
        titulo="Cadastros recebidos"
        subtitulo="Formulário avulso, enviado como arquivo protegido. Cada cadastro é conferido aqui antes de entrar no banco — nada é registrado sozinho."
        acoes={
          <>
            <Botao onClick={() => setMostrarConfig((v) => !v)}><Settings2 className="size-4" /> Envio e recebimento</Botao>
            <Botao variante="primario" onClick={gerarFormulario} carregando={ocupado === 'form'}><FileDown className="size-4" /> Gerar formulário</Botao>
          </>
        }
      />

      {mostrarConfig && cfg && <Configuracao cfg={cfg} aoSalvar={recarregarCfg} />}

      <div className="mb-5 grid gap-3 md:grid-cols-3">
        <AcaoImportar icone={<FolderInput className="size-5" />} titulo="Importar da pasta" texto={cfg?.pasta ? cfg.pasta : 'Escolha a pasta onde os arquivos chegam (ex.: pasta do Dropbox).'} onClick={importarPasta} carregando={ocupado === 'pasta'} />
        <AcaoImportar icone={<FileUp className="size-5" />} titulo="Importar arquivos" texto="Arquivos .sipc recebidos por WhatsApp, e-mail ou pendrive." onClick={() => arquivoRef.current?.click()} />
        <AcaoImportar icone={<ClipboardPaste className="size-5" />} titulo="Colar cadastro" texto="Quando a pessoa enviou o cadastro como texto numa mensagem." onClick={() => setColar(true)} />
        <input
          ref={arquivoRef}
          type="file"
          multiple
          accept=".sipc,.txt"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) importarArquivos(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      <Abas<Aba>
        ativa={aba}
        aoMudar={setAba}
        abas={[
          { id: 'pendente', rotulo: 'Pendentes', n: cfg?.pendentes },
          { id: 'aplicado', rotulo: 'Aplicados' },
          { id: 'descartado', rotulo: 'Descartados' },
        ]}
      />

      <div className="mt-4">
        {erro ? (
          <FalhaCarga erro={erro} />
        ) : carregando && !lista ? (
          <Carregando />
        ) : !lista?.length ? (
          <Cartao>
            <Vazio
              icone={<Inbox className="size-7" />}
              titulo={aba === 'pendente' ? 'Nenhum cadastro aguardando' : 'Nada por aqui'}
              texto={aba === 'pendente' ? 'Gere o formulário, envie aos membros e importe os arquivos que eles devolverem.' : undefined}
            />
          </Cartao>
        ) : aba === 'pendente' ? (
          <Cartao className="overflow-hidden [&>div]:p-0">
            <ul className="divide-y divide-carvao-700/70">
              {lista.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setAberto(c.id)} className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-carvao-750">
                    <Avatar nome={c.nome} tamanho="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-chumbo-200">{c.nome}</p>
                      <p className="text-[11px] text-chumbo-500">
                        Recebido em {dataHora(c.recebido_em)}
                        {c.nascimento && ` · nasc. ${dataBR(c.nascimento)}`}
                        {c.familiares ? ` · ${c.familiares} familiar(es) citado(s)` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {c.alvo && <Selo tom="ouro"><CircleDashed className="size-3" /> completa: {c.alvo.nome.split(' ')[0]}</Selo>}
                      {c.provavelDuplicado && <Selo tom="alerta">já parece cadastrado</Selo>}
                      {c.situacao_declarada && <Selo tom={SITUACAO[c.situacao_declarada][1]}>{SITUACAO[c.situacao_declarada][0]}</Selo>}
                    </div>
                    <span className="text-xs text-ouro-400">Conferir →</span>
                  </button>
                </li>
              ))}
            </ul>
          </Cartao>
        ) : (
          <Resolvidos lista={lista} aoMudar={atualizar} />
        )}
      </div>

      <Revisao
        id={aberto}
        aoFechar={() => setAberto(null)}
        aoResolver={() => {
          setAberto(null);
          atualizar();
          recarregarTudo();
        }}
      />
      <Colar aberto={colar} aoFechar={() => setColar(false)} aoImportar={(f) => importarArquivos([f])} />
    </>
  );
}

function AcaoImportar({ icone, titulo, texto, onClick, carregando }: { icone: ReactNode; titulo: string; texto: string; onClick: () => void; carregando?: boolean }) {
  return (
    <button onClick={onClick} disabled={carregando} className="group flex items-start gap-3 rounded-xl border border-carvao-700 bg-carvao-800 p-4 text-left transition-colors hover:border-ouro-600/50 disabled:opacity-60">
      <span className="rounded-lg border border-carvao-700 bg-carvao-900 p-2 text-ouro-400 group-hover:border-ouro-600/40">{icone}</span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-chumbo-200">{carregando ? 'Importando…' : titulo}</span>
        <span className="mt-0.5 block truncate text-[11px] text-chumbo-500" title={texto}>{texto}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- configuração
function Configuracao({ cfg, aoSalvar }: { cfg: Config; aoSalvar: () => void }) {
  const toast = useToast();
  const [link, setLink] = useState(cfg.link_envio ?? '');
  const salvar = async (corpo: Record<string, string | null>) => {
    try {
      await api.put('/cadastros/config', corpo);
      toast('ok', 'Configuração salva.');
      aoSalvar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  const escolherPasta = async () => {
    const r = await ponte().escolherPasta('Pasta onde chegam os cadastros (.sipc)');
    if (r.pasta) salvar({ pasta: r.pasta });
  };

  return (
    <div className="mb-6 grid gap-5 lg:grid-cols-2">
      <LinkOnline />
      <Cartao titulo="Como os cadastros chegam" subtitulo="O aplicativo continua offline: só o formulário (sem dados de ninguém) circula.">
        <ol className="space-y-3 text-sm text-chumbo-300">
          <Passo n={1}><b className="text-chumbo-200">Gere o formulário</b> e envie o arquivo .html aos membros (WhatsApp, e-mail) — ou publique-o como página estática e mande só o link.</Passo>
          <Passo n={2}>A pessoa preenche no celular ou computador. O formulário <b className="text-chumbo-200">cifra os dados no próprio aparelho</b> e gera um arquivo .sipc.</Passo>
          <Passo n={3}>Ela devolve o arquivo: pelo WhatsApp/e-mail, ou pelo <b className="text-chumbo-200">link de envio</b> abaixo, que deposita o arquivo direto na sua pasta da nuvem.</Passo>
          <Passo n={4}>Aqui você importa, confere, vincula a quem já está cadastrado e aplica.</Passo>
        </ol>
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-carvao-700 bg-carvao-900/60 px-3 py-2.5 text-xs text-chumbo-400">
          <ShieldCheck className="size-4 shrink-0 text-emerald-400" />
          <span>Só este aplicativo, com esta igreja aberta, consegue ler os arquivos. Código da igreja: <span className="font-mono text-chumbo-200">{cfg.impressao}</span></span>
        </div>
      </Cartao>

      <Cartao titulo="Envio direto para a nuvem" subtitulo="Opcional: o formulário mostra um botão que abre esta página de envio.">
        <Campo rotulo="Link de envio (https://…)" dica="Ex.: link de uma “Solicitação de arquivos” do Dropbox — quem envia não precisa de conta. Vale para os próximos formulários gerados.">
          <div className="flex gap-2">
            <Entrada value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.dropbox.com/request/…" />
            <Botao onClick={() => salvar({ link_envio: link.trim() || null })} disabled={link.trim() === (cfg.link_envio ?? '')}><Link2 className="size-4" /> Salvar</Botao>
          </div>
        </Campo>
        <div className="mt-4">
          <Campo rotulo="Pasta de cadastros neste computador" dica="A pasta sincronizada onde os arquivos chegam. “Importar da pasta” lê os .sipc e os move para a subpasta “importados”.">
            <div className="flex gap-2">
              <Entrada value={cfg.pasta ?? ''} readOnly placeholder="Nenhuma pasta escolhida" />
              <Botao onClick={escolherPasta}><FolderOpen className="size-4" /> Escolher</Botao>
              {cfg.pasta && <Botao variante="fantasma" onClick={() => salvar({ pasta: null })}>Limpar</Botao>}
            </div>
          </Campo>
        </div>
      </Cartao>
    </div>
  );
}

function Passo({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-ouro-600/60 text-[11px] text-ouro-300">{n}</span>
      <span>{children}</span>
    </li>
  );
}

// ---------------------------------------------------------------- colar
function Colar({ aberto, aoFechar, aoImportar }: { aberto: boolean; aoFechar: () => void; aoImportar: (f: File) => void }) {
  const [texto, setTexto] = useState('');
  useEffect(() => {
    if (aberto) setTexto('');
  }, [aberto]);
  const valido = /"formato"\s*:\s*"secretaria-ipb-cadastro"/.test(texto);
  return (
    <Dialogo
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Colar cadastro"
      subtitulo="Cole o texto que a pessoa copiou no formulário (“Copiar como texto”)."
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>Cancelar</Botao>
          <Botao variante="primario" disabled={!valido} onClick={() => { aoImportar(new File([texto.trim()], 'colado.sipc')); aoFechar(); }}>Importar</Botao>
        </>
      }
    >
      <AreaTexto value={texto} onChange={(e) => setTexto(e.target.value)} rows={8} className="font-mono text-[11px]" placeholder='{"formato":"secretaria-ipb-cadastro", …}' />
      {texto && !valido && <p className="mt-2 text-xs text-amber-300">Isto não parece um cadastro do Rol.</p>}
    </Dialogo>
  );
}

// ---------------------------------------------------------------- resolvidos
function Resolvidos({ lista, aoMudar }: { lista: CadastroResumo[]; aoMudar: () => void }) {
  const toast = useToast();
  const apagar = async (id: number) => {
    try {
      await api.del(`/cadastros/${id}`);
      aoMudar();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    }
  };
  return (
    <Cartao className="overflow-hidden [&>div]:p-0">
      <ul className="divide-y divide-carvao-700/70">
        {lista.map((c) => (
          <li key={c.id} className="group flex items-center gap-4 px-5 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-chumbo-200">
                {c.resultado?.titular ? <Link to={`/membros/${c.resultado.titular}`} className="hover:text-ouro-300">{c.nome}</Link> : c.nome}
              </p>
              <p className="text-[11px] text-chumbo-500">
                {c.status === 'aplicado' ? 'Aplicado' : 'Descartado'} em {dataHora(c.resolvido_em)}
                {c.resultado?.motivo && ` · ${c.resultado.motivo}`}
              </p>
              {c.resultado?.criados && c.resultado.criados.length > 0 && (
                <p className="mt-1 text-[11px] text-chumbo-400">
                  Criados:{' '}
                  {c.resultado.criados.map((p, i) => (
                    <span key={p.id}>
                      {i > 0 && ', '}
                      <Link to={`/membros/${p.id}`} className="text-chumbo-300 hover:text-ouro-300">{p.nome}</Link>
                      {p.aberto && <span className="text-ouro-500/80"> (em aberto)</span>}
                    </span>
                  ))}
                </p>
              )}
            </div>
            <button onClick={() => apagar(c.id)} className="rounded p-1.5 text-chumbo-500 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-carvao-700 hover:text-red-300" title="Apagar este registro da fila">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}

// ---------------------------------------------------------------- revisão de um cadastro
const ROTULO_CAMPO: Record<string, string> = {
  nome: 'Nome', nascimento: 'Nascimento', genero: 'Gênero', estado_civil: 'Estado civil', data_casamento: 'Casamento',
  telefone: 'Telefone', telefone2: 'Telefone 2', email: 'E-mail', logradouro: 'Logradouro', numero: 'Número', complemento: 'Complemento',
  bairro: 'Bairro', cidade: 'Cidade', uf: 'UF', cep: 'CEP', batismo_data: 'Batismo', batismo_tipo: 'Batizado na', batismo_igreja: 'Igreja do batismo',
  batismo_oficiante: 'Oficiante', congregacao: 'Congregação', observacoes: 'Observações',
};
const VALOR: Record<string, Record<string, string>> = {
  genero: { M: 'Masculino', F: 'Feminino' },
  batismo_tipo: { infancia: 'Infância', adulto: 'Idade adulta' },
  estado_civil: { solteiro: 'Solteiro(a)', casado: 'Casado(a)', uniao_estavel: 'União estável', viuvo: 'Viúvo(a)', divorciado: 'Divorciado(a)', separado: 'Separado(a)' },
};
const mostrar = (campo: string, v: unknown) => {
  if (v == null || v === '') return '—';
  if (VALOR[campo]) return VALOR[campo][String(v)] ?? String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return dataBR(String(v));
  return String(v);
};

function Revisao({ id, aoFechar, aoResolver }: { id: number | null; aoFechar: () => void; aoResolver: () => void }) {
  const toast = useToast();
  const nav = useNavigate();
  const { dados: d, erro } = useDados<CadastroDetalhe>(id ? `/cadastros/${id}` : null, [id]);
  const [titular, setTitular] = useState<{ acao: 'novo' | 'vincular'; id: number | null }>({ acao: 'novo', id: null });
  const [campos, setCampos] = useState<Set<string>>(new Set());
  const [familia, setFamilia] = useState<Record<string, { acao: AcaoFamiliar; id: number | null }>>({});
  const [descartando, setDescartando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const atual = d && d.id === id ? d : null;

  const comparacao = atual?.titular.comparacoes.find((c) => c.id === titular.id) ?? null;

  // Sugestões iniciais vindas do servidor.
  useEffect(() => {
    if (!atual) return;
    setTitular(atual.titular.sugestao);
    setFamilia(Object.fromEntries(atual.familiares.map((f) => [f.chave, f.sugestao])));
    setDescartando(false);
    setMotivo('');
  }, [atual]);

  // Campos a atualizar: por padrão, os que estão vazios no cadastro existente (ou todos, se ele está em aberto).
  useEffect(() => {
    if (!comparacao) return setCampos(new Set());
    setCampos(new Set(comparacao.diferencas.filter((x) => x.vazio || comparacao.cadastro_aberto).map((x) => x.campo)));
  }, [comparacao]);

  const candidatosTitular = useMemo(() => {
    if (!atual) return [] as Candidato[];
    const l = [...atual.titular.candidatos];
    if (atual.alvo && !l.some((c) => c.id === atual.alvo!.id)) l.unshift({ id: atual.alvo.id, nome: atual.alvo.nome, nascimento: null, cadastro_aberto: atual.alvo.cadastro_aberto, pontos: 100, motivos: ['formulário personalizado'] });
    return l;
  }, [atual]);

  const aplicar = async () => {
    setSalvando(true);
    try {
      const r = await api.post<{ titular: number; criados: unknown[] }>(`/cadastros/${id}/aplicar`, {
        titular: { ...titular, campos: [...campos] },
        familiares: familia,
      });
      toast('ok', `Cadastro aplicado${r.criados.length ? ` · ${r.criados.length} pessoa(s) criada(s)` : ''}.`);
      aoResolver();
      nav(`/membros/${r.titular}`);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };
  const descartar = async () => {
    setSalvando(true);
    try {
      await api.post(`/cadastros/${id}/descartar`, { motivo });
      toast('ok', 'Cadastro descartado.');
      aoResolver();
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialogo
      aberto={id != null}
      aoFechar={aoFechar}
      largura="max-w-4xl"
      titulo={atual ? atual.titular.dados.nome : 'Cadastro'}
      subtitulo={atual ? `Recebido em ${dataHora(atual.recebido_em)}${atual.consentimento_em ? ` · consentimento (LGPD) em ${dataHora(atual.consentimento_em)}` : ''}` : ''}
      rodape={
        atual &&
        (descartando ? (
          <>
            <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (opcional)" className="mr-auto max-w-sm" />
            <Botao variante="fantasma" onClick={() => setDescartando(false)}>Voltar</Botao>
            <Botao variante="perigo" onClick={descartar} carregando={salvando}>Descartar cadastro</Botao>
          </>
        ) : (
          <>
            <Botao variante="fantasma" className="mr-auto" onClick={() => setDescartando(true)}><Trash2 className="size-4" /> Descartar</Botao>
            <Botao variante="fantasma" onClick={aoFechar}>Depois</Botao>
            <Botao variante="primario" onClick={aplicar} carregando={salvando} disabled={titular.acao === 'vincular' && !titular.id}>
              <CheckCircle2 className="size-4" /> Aplicar cadastro
            </Botao>
          </>
        ))
      }
    >
      {erro ? (
        <FalhaCarga erro={erro} />
      ) : !atual ? (
        <Carregando />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {atual.situacao_rotulo && <Selo tom="info">{atual.situacao_rotulo}</Selo>}
            {atual.igreja_anterior && <Selo>Igreja anterior: {atual.igreja_anterior}</Selo>}
            {atual.alvo && <Selo tom="ouro"><CircleDashed className="size-3" /> Formulário personalizado de {atual.alvo.nome}</Selo>}
          </div>

          {/* ---------------- titular */}
          <section>
            <TituloSecao>Titular</TituloSecao>
            <div className="grid gap-4 md:grid-cols-5">
              <div className="rounded-lg border border-carvao-700 bg-carvao-900/50 p-3 md:col-span-2">
                <p className="mb-2 text-[11px] tracking-wider text-chumbo-500 uppercase">Recebido</p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                  {Object.entries(atual.titular.dados).map(([k, v]) => (
                    <FragmentoDado key={k} rotulo={ROTULO_CAMPO[k] ?? k} valor={mostrar(k, v)} />
                  ))}
                </dl>
              </div>
              <div className="space-y-2 md:col-span-3">
                <OpcaoDecisao
                  ativo={titular.acao === 'novo'}
                  onClick={() => setTitular({ acao: 'novo', id: null })}
                  icone={<UserPlus className="size-4" />}
                  titulo="Pessoa nova"
                  texto="Cria o cadastro como “Sem vínculo”. A recepção como membro é registrada depois, na ficha, conforme a decisão do Conselho."
                />
                {candidatosTitular.map((c) => (
                  <OpcaoDecisao
                    key={c.id}
                    ativo={titular.acao === 'vincular' && titular.id === c.id}
                    onClick={() => setTitular({ acao: 'vincular', id: c.id })}
                    icone={<UserCheck className="size-4" />}
                    titulo={<>Atualizar <Link to={`/membros/${c.id}`} target="_blank" className="text-ouro-300 hover:underline" onClick={(e) => e.stopPropagation()}>{c.nome}</Link>{c.cadastro_aberto && <Selo tom="alerta" className="ml-2"><CircleDashed className="size-3" /> em aberto</Selo>}</>}
                    texto={c.motivos.join(' · ')}
                  />
                ))}
                {candidatosTitular.length === 0 && <p className="px-1 text-xs text-chumbo-500">Nenhum cadastro parecido encontrado.</p>}
              </div>
            </div>

            {titular.acao === 'vincular' && comparacao && (
              <div className="mt-4 rounded-lg border border-carvao-700">
                <p className="border-b border-carvao-700 px-4 py-2 text-xs text-chumbo-400">
                  {comparacao.diferencas.length ? 'Marque o que deve ser atualizado na ficha existente:' : 'Os dados recebidos já são iguais aos da ficha.'}
                </p>
                {comparacao.diferencas.length > 0 && (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-[10px] tracking-wider text-chumbo-500 uppercase">
                        <th className="w-8 px-4 py-2" />
                        <th className="px-2 py-2 font-medium">Campo</th>
                        <th className="px-2 py-2 font-medium">Na ficha</th>
                        <th className="px-2 py-2 font-medium">Recebido</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-carvao-700/60">
                      {comparacao.diferencas.map((x) => (
                        <tr key={x.campo} className="cursor-pointer hover:bg-carvao-750" onClick={() => setCampos((s) => { const n = new Set(s); if (n.has(x.campo)) n.delete(x.campo); else n.add(x.campo); return n; })}>
                          <td className="px-4 py-1.5"><input type="checkbox" readOnly checked={campos.has(x.campo)} className="accent-ouro-500" /></td>
                          <td className="px-2 py-1.5 text-chumbo-400">{x.rotulo}</td>
                          <td className={cx('px-2 py-1.5', x.vazio ? 'text-chumbo-500 italic' : 'text-chumbo-300', campos.has(x.campo) && !x.vazio && 'line-through opacity-60')}>{x.vazio ? 'vazio' : mostrar(x.campo, x.atual)}</td>
                          <td className={cx('px-2 py-1.5', campos.has(x.campo) ? 'text-ouro-200' : 'text-chumbo-400')}>{mostrar(x.campo, x.novo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </section>

          {/* ---------------- familiares */}
          {atual.familiares.length > 0 && (
            <section>
              <TituloSecao>Família citada</TituloSecao>
              <div className="space-y-2">
                {atual.familiares.map((f) => {
                  const e = familia[f.chave] ?? f.sugestao;
                  const valor = e.acao === 'vincular' ? `v${e.id}` : e.acao;
                  return (
                    <div key={f.chave} className={cx('flex flex-wrap items-center gap-3 rounded-lg border p-3', e.acao === 'ignorar' ? 'border-carvao-700 opacity-60' : e.acao === 'aberto' ? 'border-dashed border-ouro-600/40' : 'border-carvao-700')}>
                      <span className="w-16 shrink-0 text-xs text-chumbo-500">{f.rotulo}</span>
                      <div className="min-w-48 flex-1">
                        <p className="text-sm text-chumbo-200">{f.dados.nome}</p>
                        <p className="text-[11px] text-chumbo-500">
                          {f.modo === 'aberto' ? 'Deixado em aberto' : 'Cadastrado junto'}
                          {f.dados.nascimento && ` · nasc. ${dataBR(f.dados.nascimento)}`}
                          {f.dados.telefone && ` · ${f.dados.telefone}`}
                          {f.membro && ' · diz ser membro'}
                        </p>
                      </div>
                      <Selecao
                        className="w-80"
                        value={valor}
                        onChange={(ev) => {
                          const v = ev.target.value;
                          setFamilia((x) => ({ ...x, [f.chave]: v.startsWith('v') ? { acao: 'vincular', id: Number(v.slice(1)) } : { acao: v as AcaoFamiliar, id: null } }));
                        }}
                      >
                        {f.candidatos.length > 0 && (
                          <optgroup label="Vincular a quem já está cadastrado">
                            {f.candidatos.map((c) => (
                              <option key={c.id} value={`v${c.id}`}>{c.nome}{c.cadastro_aberto ? ' (em aberto)' : ''} — {c.motivos.join(', ')}</option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Criar">
                          <option value="novo">Cadastrar junto (pessoa nova)</option>
                          <option value="aberto">Deixar em aberto (só o nome)</option>
                        </optgroup>
                        <option value="ignorar">Não registrar</option>
                      </Selecao>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-chumbo-500">
                <Info className="mt-px size-3 shrink-0" /> Ao vincular, só os campos vazios do familiar são completados. Os vínculos (cônjuge, pais, filhos) são gravados nos dois sentidos; nenhum vínculo existente é removido.
              </p>
            </section>
          )}

          {atual.titular.dados.observacoes && (
            <section>
              <TituloSecao>Observações de quem preencheu</TituloSecao>
              <p className="rounded-md bg-carvao-900/60 p-3 text-xs whitespace-pre-line text-chumbo-300">{atual.titular.dados.observacoes}</p>
            </section>
          )}
        </div>
      )}
    </Dialogo>
  );
}

function TituloSecao({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-3 flex items-center gap-3">
      <span className="font-display text-lg text-ouro-300">{children}</span>
      <span className="h-px flex-1 bg-carvao-700" />
    </h3>
  );
}

function FragmentoDado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <>
      <dt className="text-chumbo-500">{rotulo}</dt>
      <dd className="truncate text-chumbo-200" title={valor}>{valor}</dd>
    </>
  );
}

function OpcaoDecisao({ ativo, onClick, icone, titulo, texto }: { ativo: boolean; onClick: () => void; icone: ReactNode; titulo: ReactNode; texto: string }) {
  return (
    <div
      role="radio"
      aria-checked={ativo}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick()}
      className={cx('flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors', ativo ? 'border-ouro-500/60 bg-ouro-900/25' : 'border-carvao-700 hover:border-chumbo-600')}
    >
      <span className={cx('mt-0.5', ativo ? 'text-ouro-400' : 'text-chumbo-500')}>{icone}</span>
      <div className="min-w-0">
        <p className={cx('text-sm font-medium', ativo ? 'text-ouro-200' : 'text-chumbo-200')}>{titulo}</p>
        <p className="mt-0.5 text-[11px] text-chumbo-500">{texto}</p>
      </div>
    </div>
  );
}

/** Com a igreja na nuvem: link de cadastro online, cujos envios chegam sozinhos à fila. */
function LinkOnline() {
  const toast = useToast();
  const { estado } = useNuvem();
  const ig = estado?.igreja;
  if (!estado?.configurada) return null;
  const f = ig?.vinculada ? ig.formulario : null;
  return (
    <Cartao className="lg:col-span-2" titulo={<span className="flex items-center gap-2"><Cloud className="size-4 text-sky-300" aria-hidden /> Link de cadastro online</span>}>
      {f?.aberto && f.link ? (
        <div className="space-y-3">
          <p className="text-sm text-chumbo-300">Envie este link aos membros. O cadastro é cifrado no celular de quem preenche e <b className="text-chumbo-200">chega sozinho</b> a esta fila — sem arquivo para baixar ou repassar.</p>
          <div className="flex gap-2">
            <Entrada readOnly value={f.link} aria-label="Link de cadastro online" className="font-mono text-xs" onFocus={(e) => e.target.select()} />
            <Botao onClick={() => navigator.clipboard.writeText(f.link!).then(() => toast('ok', 'Link copiado.'))}><Copy className="size-4" /> Copiar</Botao>
          </div>
        </div>
      ) : (
        <p className="text-sm text-chumbo-400">
          {ig?.vinculada ? 'O link de cadastro online está fechado.' : 'Com a igreja ligada à nuvem, você ganha um link de cadastro cujos envios chegam sozinhos a esta fila.'}{' '}
          <Link to="/configuracoes#nuvem" className="text-ouro-400 hover:text-ouro-300">{ig?.vinculada ? 'Abrir o link' : 'Ligar à nuvem'}</Link>
        </p>
      )}
    </Cartao>
  );
}
