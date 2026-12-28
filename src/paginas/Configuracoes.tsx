import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Database, Download, FileJson, HardDrive, ShieldCheck, Upload, Save, Lock, AlertTriangle, KeyRound, Eye, WifiOff, FolderOpen } from 'lucide-react';
import { api, ApiErro, ehArquivoProtegido, ponte } from '../lib/api';
import { CampoSenha } from '../components/PortaoArea';
import { CartaoSenha, PedirSenha } from '../components/Senha';
import { useApp, useDados, useToast } from '../lib/contexto';
import { bytes, tempoDesde } from '../lib/formato';
import { Botao, Cabecalho, Campo, Cartao, Dialogo, Entrada, Selo } from '../components/ui';
import { Aparencia } from '../components/Aparencia';
import { Atualizacoes, ChaveRecuperacao, RegistroErros, SegundaPasta } from '../components/Protecao';
import { Link, useLocation } from 'react-router-dom';
import { FileSpreadsheet } from 'lucide-react';
import { NuvemIgreja } from '../components/NuvemIgreja';

interface Status {
  perfil: string;
  arquivo: string;
  pastaDados: string;
  tamanho: number;
  anexos: { quantidade: number; tamanho: number; ausentes: number };
  integridade: string;
  sqlite: string;
  ultimoBackup: string | null;
  contagens: Record<string, number>;
  disco: { livre: number; total: number } | null;
  backups: { arquivo: string; tamanho: number; criado: string }[];
  cifra: string;
  areas: { area: string; rotulo: string }[];
}

const REGRAS: { k: string; rotulo: string; base: string; sufixo: string; min: number; max: number }[] = [
  { k: 'carencia_cargo_meses', rotulo: 'Carência para cargo eletivo', base: 'CI art. 13 §2 — seis meses após a recepção', sufixo: 'meses', min: 0, max: 60 },
  { k: 'carencia_oficial_meses', rotulo: 'Carência para presbítero/diácono', base: 'CI art. 13 §2; EST art. 7 §1 — um ano', sufixo: 'meses', min: 0, max: 60 },
  { k: 'mandato_oficial_anos', rotulo: 'Mandato de presbítero/diácono', base: 'CI art. 54 — cinco anos', sufixo: 'anos', min: 1, max: 5 },
  { k: 'mandato_pastor_anos', rotulo: 'Mandato do Pastor Efetivo eleito', base: 'CI art. 34 a — até cinco anos', sufixo: 'anos', min: 1, max: 5 },
  { k: 'aviso_mandato_meses', rotulo: 'Antecedência da nova eleição', base: 'CI art. 54 §1 — três meses', sufixo: 'meses', min: 0, max: 12 },
  { k: 'validade_carta_meses', rotulo: 'Validade da carta de transferência', base: 'CI art. 21 — seis meses', sufixo: 'meses', min: 1, max: 24 },
];

export function Configuracoes() {
  const { igreja, recarregar } = useApp();
  const toast = useToast();
  const [f, setF] = useState<Record<string, string | number | null>>({});
  const [salvando, setSalvando] = useState(false);
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
  }, [hash]);
  useEffect(() => {
    if (igreja) setF({ ...(igreja as Record<string, string | number | null>) });
  }, [igreja]);

  const salvar = async () => {
    setSalvando(true);
    try {
      await api.put('/sistema/igreja', f);
      toast('ok', 'Configurações salvas.');
      recarregar();
    } catch (e) {
      toast('erro', (e as Error).message);
    } finally {
      setSalvando(false);
    }
  };
  const txt = (k: string) => ({ value: (f[k] as string) ?? '', onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });

  return (
    <>
      <Cabecalho sobretitulo="Soberania de dados" titulo="Configurações e backup" subtitulo="Tudo fica neste computador, cifrado. Com a nuvem ligada, vai para a sua conta só a cópia já cifrada." acoes={<Botao variante="primario" onClick={salvar} carregando={salvando}><Save className="size-4" /> Salvar</Botao>} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <NuvemIgreja />
          <Cartao titulo="Dados da igreja">
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Nome" obrigatorio className="col-span-2"><Entrada {...txt('nome')} /></Campo>
              <Campo rotulo="Cidade"><Entrada {...txt('cidade')} /></Campo>
              <Campo rotulo="UF"><Entrada maxLength={2} {...txt('uf')} /></Campo>
              <Campo rotulo="Presbitério"><Entrada {...txt('presbiterio')} /></Campo>
              <Campo rotulo="Sínodo"><Entrada {...txt('sinodo')} /></Campo>
              <Campo rotulo="Endereço" className="col-span-2"><Entrada {...txt('endereco')} /></Campo>
            </div>
          </Cartao>

          <Cartao titulo="Regras constitucionais" subtitulo="Valores padrão do Manual Presbiteriano. Altere somente se o Supremo Concílio ou o estatuto da igreja dispuserem de outra forma.">
            <div className="space-y-4">
              {REGRAS.map((r) => (
                <div key={r.k} className="flex items-center gap-4">
                  <div className="flex-1">
                    <p className="text-sm text-chumbo-200">{r.rotulo}</p>
                    <p className="text-[11px] text-chumbo-500">{r.base}</p>
                  </div>
                  <Entrada type="number" aria-label={`${r.rotulo} (${r.sufixo})`} min={r.min} max={r.max} className="w-20 text-right" value={(f[r.k] as number) ?? ''} onChange={(e) => setF({ ...f, [r.k]: e.target.value })} />
                  <span className="w-12 text-xs text-chumbo-400">{r.sufixo}</span>
                </div>
              ))}
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <p className="text-sm text-chumbo-200">Quórum da Assembleia Extraordinária</p>
                  <p className="text-[11px] text-chumbo-500">EST art. 19 §1 — 1/3 dos arrolados na sede, em 1ª convocação</p>
                </div>
                <Entrada type="number" aria-label="Quórum: numerador" min={1} max={10} className="w-14 text-right" value={(f.quorum_age_num as number) ?? ''} onChange={(e) => setF({ ...f, quorum_age_num: e.target.value })} />
                <span className="text-chumbo-500">/</span>
                <Entrada type="number" aria-label="Quórum: denominador" min={1} max={10} className="w-14 text-right" value={(f.quorum_age_den as number) ?? ''} onChange={(e) => setF({ ...f, quorum_age_den: e.target.value })} />
              </div>
            </div>
          </Cartao>

          <Cartao titulo={<span className="flex items-center gap-2"><FileSpreadsheet className="size-4 text-ouro-500" /> Importar membros de planilha</span>}>
            <p className="text-sm text-chumbo-300">Traga o rol que a igreja já tem em Excel (.xlsx) ou CSV: o Rol reconhece as colunas, mostra uma prévia com erros e possíveis duplicados e só grava o que você confirmar.</p>
            <Link to="/rol/importar" className="mt-4 inline-block"><Botao><FileSpreadsheet className="size-4" /> Importar planilha…</Botao></Link>
          </Cartao>

          <Aparencia />
          <Atualizacoes />
          <RegistroErros />
        </div>

        <Armazenamento />
      </div>
    </>
  );
}

function Armazenamento() {
  const toast = useToast();
  const { recarregar, igreja } = useApp();
  const { dados: s, recarregar: recarregarStatus } = useDados<Status>('/sistema/status');
  const arquivo = useRef<HTMLInputElement>(null);
  const [exportar, setExportar] = useState<'protegido' | 'json' | 'db' | null>(null);
  const [restaurar, setRestaurar] = useState<{ arquivo: File; protegido: boolean } | null>(null);
  const [semAusentes, setSemAusentes] = useState(false);
  const [senhasAreas, setSenhasAreas] = useState<Record<string, string>>({});
  useEffect(() => {
    setSemAusentes(false);
    setSenhasAreas({});
  }, [exportar]);
  const [senhaVista, setSenhaVista] = useState<string | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);

  const atualizar = () => {
    recarregarStatus();
    recarregar();
  };

  const confirmarExportacao = async (senha: string) => {
    let caminho: string | null;
    try {
      caminho = await api.exportar(exportar!, senha, semAusentes, exportar === 'json' ? senhasAreas : undefined);
    } catch (e) {
      if ((e as ApiErro).codigo !== 'ANEXOS_AUSENTES') throw e;
      setSemAusentes(true);
      throw new Error(`${(e as ApiErro).message} Conecte-se à internet e tente mais tarde, ou confirme de novo para exportar sem ${/^1 /.test((e as ApiErro).message) ? 'ele' : 'eles'}.`);
    }
    setExportar(null);
    if (caminho) {
      toast('ok', `Exportado para ${caminho}`);
      atualizar();
    }
  };

  const backupLocal = async () => {
    const r = await api.post<{ arquivo: string }>('/sistema/backup/local');
    toast('ok', `Cópia cifrada salva em dados/backups/${r.arquivo}`);
    atualizar();
  };

  const escolherRestauracao = async (f: File) => setRestaurar({ arquivo: f, protegido: await ehArquivoProtegido(f) });

  const confirmarRestauracao = async (senha?: string) => {
    if (!restaurar) return;
    setTrabalhando(true);
    try {
      const r = await api.post<{ seguranca: string; areasMantidas: string[] }>('/sistema/restaurar', restaurar.arquivo, senha ? { 'x-senha': senha } : undefined);
      toast('ok', `Dados restaurados. Cópia do estado anterior: ${r.seguranca}`);
      if (r.areasMantidas.length) toast('info', `O arquivo não trazia ${r.areasMantidas.join(' e ')}: ficou o que já estava nesta igreja.`);
      setRestaurar(null);
      atualizar();
    } catch (e) {
      if (senha) throw e; // mostrado no diálogo de senha
      toast('erro', (e as ApiErro).message);
    } finally {
      setTrabalhando(false);
    }
  };

  const revelar = async () => {
    const r = await api.post<{ senha: string }>('/sistema/senha/revelar');
    setSenhaVista(r.senha);
  };

  const usoDisco = s?.disco ? 1 - s.disco.livre / s.disco.total : null;
  const rotuloExportacao = { protegido: 'Backup protegido (.sipb)', json: 'Dados abertos (.json)', db: 'Banco aberto (.db)' };

  return (
    <div className="space-y-6">
      <Cartao titulo={<span className="flex items-center gap-2"><KeyRound className="size-4 text-ouro-500" /> Senha da igreja</span>}>
        <p className="text-sm text-chumbo-300">
          Os dados desta igreja ficam cifrados e só abrem com a senha gerada na criação. Ela também é exigida para exportar os dados. Se alguém a esqueceu, ela pode ser revista aqui — por quem já está com a igreja aberta.
        </p>
        <div className="mt-4">
          {senhaVista ? (
            <>
              <CartaoSenha senha={senhaVista} igreja={igreja?.nome ?? ''} />
              <div className="mt-2 text-right"><Botao tamanho="sm" variante="fantasma" onClick={() => setSenhaVista(null)}>Esconder</Botao></div>
            </>
          ) : (
            <Botao onClick={revelar}><Eye className="size-4" /> Revelar senha</Botao>
          )}
        </div>
      </Cartao>

      <div id="protecao" className="space-y-6">
        <ChaveRecuperacao />
        <SegundaPasta />
      </div>

      <Cartao titulo={<span className="flex items-center gap-2"><HardDrive className="size-4 text-ouro-500" /> Armazenamento local</span>} acao={s && <Selo tom={s.integridade === 'ok' ? 'ok' : 'alerta'}><ShieldCheck className="size-3" /> integridade {s.integridade}</Selo>}>
        {s && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 rounded-lg bg-carvao-900/60 p-3">
              <Database className="mt-0.5 size-4 shrink-0 text-chumbo-500" />
              <div className="min-w-0">
                <p className="text-[11px] text-chumbo-500">Arquivo cifrado da igreja</p>
                <p className="font-mono text-xs break-all text-chumbo-300">{s.arquivo}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Dado rotulo="Tamanho" valor={bytes(s.tamanho)} />
              {s.anexos.quantidade > 0 && <Dado rotulo="Arquivos anexados" valor={`${s.anexos.quantidade} · ${bytes(s.anexos.tamanho)}${s.anexos.ausentes ? ` · ${s.anexos.ausentes} fora deste computador` : ''}`} />}
              <Dado rotulo="Pessoas" valor={s.contagens.pessoas} />
              <Dado rotulo="Lançamentos" valor={s.contagens.movimentacoes} />
            </div>
            {s.disco && (
              <div>
                <div className="mb-1 flex justify-between text-[11px] text-chumbo-500"><span>Disco</span><span>{bytes(s.disco.livre)} livres de {bytes(s.disco.total)}</span></div>
                <div className="h-1 overflow-hidden rounded-full bg-carvao-700"><div className={usoDisco! > 0.9 ? 'h-full bg-red-500' : 'h-full bg-chumbo-500'} style={{ width: `${(usoDisco ?? 0) * 100}%` }} /></div>
              </div>
            )}
            <ul className="space-y-1.5 text-xs text-chumbo-400">
              <li className="flex items-center gap-2"><Lock className="size-3.5 text-ouro-500" /> {s.cifra}</li>
              <li className="flex items-center gap-2"><WifiOff className="size-3.5 text-ouro-500" /> Sem internet e sem servidor: nenhum endereço dá acesso a estes dados</li>
            </ul>
            <Botao tamanho="sm" variante="fantasma" onClick={() => ponte().abrirPastaDados()}><FolderOpen className="size-3.5" /> Abrir pasta de dados</Botao>
          </div>
        )}
      </Cartao>

      <Cartao titulo="Backup e exportação" subtitulo={`Último backup exportado: ${tempoDesde(s?.ultimoBackup)} · cópia cifrada automática diária em dados/backups`}>
        <div className="grid grid-cols-2 gap-3">
          <Botao onClick={() => setExportar('protegido')} className="h-auto flex-col py-3"><Download className="size-5 text-ouro-400" /><span>Backup protegido</span><span className="text-[10px] font-normal text-chumbo-500">.sipb · só abre com a senha</span></Botao>
          <Botao onClick={backupLocal} className="h-auto flex-col py-3"><Save className="size-5 text-chumbo-300" /><span>Cópia local agora</span><span className="text-[10px] font-normal text-chumbo-500">cifrada, em dados/backups</span></Botao>
          <Botao onClick={() => setExportar('json')} className="h-auto flex-col py-3"><FileJson className="size-5 text-chumbo-300" /><span>Exportar dados abertos</span><span className="text-[10px] font-normal text-chumbo-500">.json · sem proteção</span></Botao>
          <Botao onClick={() => arquivo.current?.click()} className="h-auto flex-col py-3"><Upload className="size-5 text-chumbo-300" /><span>Restaurar…</span><span className="text-[10px] font-normal text-chumbo-500">de .sipb, .db ou .json</span></Botao>
        </div>
        <button onClick={() => setExportar('db')} className="mt-3 text-[11px] text-chumbo-500 underline-offset-2 hover:text-chumbo-300 hover:underline">Exportar banco SQLite aberto (.db)</button>
        <input ref={arquivo} type="file" accept=".sipb,.db,.sqlite,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolherRestauracao(f); }} />
        <p className="mt-4 text-xs text-chumbo-500">Guarde o backup protegido em mídia externa (pendrive, HD) mantida pela secretaria do Conselho. Ele só pode ser aberto com a senha desta igreja.</p>
        {!!s?.backups.length && (
          <details className="mt-4">
            <summary className="cursor-pointer text-xs text-chumbo-400">Cópias locais ({s.backups.length})</summary>
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-chumbo-500">
              {s.backups.map((b) => <li key={b.arquivo} className="flex justify-between gap-3"><span className="truncate">{b.arquivo}</span><span>{bytes(b.tamanho)}</span></li>)}
            </ul>
          </details>
        )}
      </Cartao>

      <PedirSenha
        aberto={!!exportar}
        titulo={exportar ? rotuloExportacao[exportar] : ''}
        subtitulo="Exportar todos os dados da igreja exige a senha."
        acao="Exportar…"
        perigo={exportar !== 'protegido'}
        aoFechar={() => setExportar(null)}
        aoConfirmar={confirmarExportacao}
      >
        {exportar !== 'protegido' && (
          <p className="mb-4 flex gap-2 rounded-md border border-amber-800/60 bg-amber-950/30 p-3 text-xs text-amber-100">
            <AlertTriangle className="size-4 shrink-0 text-amber-400" />
            O arquivo exportado não terá proteção: qualquer pessoa que o obtiver poderá ler os dados dos membros. Use apenas para levar os dados a outro sistema, e apague-o depois.
          </p>
        )}
        {exportar !== 'protegido' && !!s?.areas.length && (
          <div className="mb-5 space-y-3 text-sm text-chumbo-300">
            <p>{s.areas.map((a) => a.rotulo).join(' e ')} {s.areas.length > 1 ? 'vão' : 'vai'} no arquivo ainda sob a senha própria: ao restaurá-lo no Rol, tudo volta.</p>
            {exportar === 'json' && (
              <>
                <p>Para que outro sistema também possa ler, digite a senha da área. É opcional, e ela sairá sem proteção.</p>
                {s.areas.map((a) => <CampoSenha key={a.area} rotulo={`${a.rotulo} (opcional)`} valor={senhasAreas[a.area] ?? ''} aoMudar={(v) => setSenhasAreas((x) => ({ ...x, [a.area]: v }))} autoComplete="off" />)}
              </>
            )}
          </div>
        )}
      </PedirSenha>

      <PedirSenha
        aberto={!!restaurar?.protegido}
        titulo="Restaurar backup protegido"
        subtitulo={restaurar?.arquivo.name}
        acao="Substituir dados atuais"
        perigo
        permiteRecuperacao
        aoFechar={() => setRestaurar(null)}
        aoConfirmar={(senha) => confirmarRestauracao(senha)}
      >
        <p className="mb-4 text-sm text-chumbo-300">Informe a senha da igreja de onde o backup foi exportado. Os dados atuais serão substituídos (antes, uma cópia cifrada é guardada). A senha desta igreja não muda.</p>
      </PedirSenha>

      <Dialogo
        aberto={!!restaurar && !restaurar.protegido}
        aoFechar={() => setRestaurar(null)}
        titulo="Restaurar dados"
        subtitulo={restaurar ? `${restaurar.arquivo.name} · ${bytes(restaurar.arquivo.size)}` : ''}
        rodape={<><Botao variante="fantasma" onClick={() => setRestaurar(null)}>Cancelar</Botao><Botao variante="perigo" carregando={trabalhando} onClick={() => confirmarRestauracao()}>Substituir dados atuais</Botao></>}
      >
        <p className="flex gap-3 text-sm text-chumbo-300">
          <AlertTriangle className="size-5 shrink-0 text-amber-400" />
          Os dados atuais desta igreja serão substituídos pelo conteúdo do arquivo, que passa a ser protegido pela senha desta igreja. Antes disso, uma cópia cifrada do estado atual é guardada em dados/backups.
        </p>
      </Dialogo>
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div className="rounded-lg border border-carvao-700 px-3 py-2">
      <p className="text-[11px] text-chumbo-500">{rotulo}</p>
      <p className="font-display text-xl text-white tabular-nums">{valor}</p>
    </div>
  );
}
