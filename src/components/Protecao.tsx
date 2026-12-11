// Configurações: chave de recuperação, segunda pasta de backup, atualizações e registro de erros.

import { useEffect, useState } from 'react';
import { KeyRound, HardDriveDownload, FolderOpen, Copy, RefreshCw, Bug, FileText, Trash2, Save, Download, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, ApiErro, ponte } from '../lib/api';
import { useApp, useDados, useToast } from '../lib/contexto';
import { bytes, dataBR, tempoDesde } from '../lib/formato';
import { CartaoSenha, PedirSenha } from './Senha';
import { useAtualizacao } from './AvisoAtualizacao';
import type { BackupExterno } from './AvisoProtecao';
import { Botao, Caixa, Cartao, Dialogo, Selo } from './ui';

export function ChaveRecuperacao() {
  const { igreja } = useApp();
  const { dados, recarregar } = useDados<{ ativa: boolean; em: string | null }>('/sistema/recuperacao');
  const [pedir, setPedir] = useState(false);
  const [chave, setChave] = useState<string | null>(null);
  const [guardei, setGuardei] = useState(false);
  const gerar = async (senha: string) => {
    const r = await api.post<{ chave: string }>('/sistema/recuperacao/gerar', { senha });
    setPedir(false);
    setGuardei(false);
    setChave(r.chave);
    recarregar();
  };
  return (
    <Cartao
      titulo={<span className="flex items-center gap-2"><KeyRound className="size-4 text-sky-400" /> Chave de recuperação</span>}
      acao={dados && (dados.ativa ? <Selo tom="ok">ativa</Selo> : <Selo tom="alerta">não gerada</Selo>)}
    >
      <p className="text-sm text-chumbo-300">
        Uma segunda chave, guardada <b>separada da senha</b> (por exemplo, em envelope lacrado com o presidente do Conselho). Se a senha se perder, ela abre a igreja — na tela inicial, em “Esqueci a senha” — e mostra a senha.
      </p>
      {dados?.ativa && dados.em && <p className="mt-2 text-xs text-chumbo-500">Gerada em {dataBR(dados.em)}. Gerar outra invalida a anterior neste arquivo; cópias antigas continuam abrindo com a chave da época.</p>}
      <div className="mt-4">
        <Botao onClick={() => setPedir(true)}><KeyRound className="size-4" /> {dados?.ativa ? 'Gerar nova chave…' : 'Gerar chave de recuperação…'}</Botao>
      </div>
      <PedirSenha aberto={pedir} titulo="Gerar chave de recuperação" subtitulo="Confirme com a senha da igreja." acao="Gerar" aoFechar={() => setPedir(false)} aoConfirmar={gerar} />
      <Dialogo
        aberto={!!chave}
        aoFechar={() => guardei && setChave(null)}
        titulo="Chave de recuperação"
        subtitulo={igreja?.nome}
        largura="max-w-2xl"
        rodape={<Botao variante="primario" disabled={!guardei} onClick={() => setChave(null)}>Concluir</Botao>}
      >
        <div className="space-y-4">
          <p className="text-sm text-chumbo-300">Esta chave é mostrada <b>uma única vez</b>. Salve-a ou anote-a e guarde longe da senha.</p>
          {chave && <CartaoSenha senha={chave} igreja={igreja?.nome ?? ''} tipo="recuperacao" />}
          <Caixa rotulo="Guardei a chave de recuperação em local seguro" checked={guardei} onChange={setGuardei} />
        </div>
      </Dialogo>
    </Cartao>
  );
}

export function SegundaPasta() {
  const toast = useToast();
  const { dados: c, recarregar } = useDados<BackupExterno>('/sistema/backup/externo');
  const [trabalhando, setTrabalhando] = useState(false);
  const fazer = async (f: () => Promise<unknown>, ok: string) => {
    setTrabalhando(true);
    try {
      await f();
      toast('ok', ok);
    } catch (e) {
      toast('erro', (e as ApiErro).message);
    } finally {
      setTrabalhando(false);
      recarregar();
    }
  };
  const escolher = async () => {
    const r = await ponte().escolherPasta('Pasta para as cópias de segurança (pendrive, HD externo, pasta sincronizada)');
    if (r.pasta) fazer(() => api.put('/sistema/backup/externo', { pasta: r.pasta }), 'Pasta definida e primeira cópia feita.');
  };
  return (
    <Cartao
      titulo={<span className="flex items-center gap-2"><HardDriveDownload className="size-4 text-ouro-500" /> Segunda pasta de backup</span>}
      acao={c?.pasta ? (c.erro || !c.disponivel ? <Selo tom="alerta">com problema</Selo> : <Selo tom="ok">ativa</Selo>) : <Selo>desligada</Selo>}
    >
      <p className="text-sm text-chumbo-300">
        Além das cópias em <span className="font-mono text-xs">dados/backups</span>, o Rol copia a igreja para outra pasta — num <b>pendrive</b>, <b>HD externo</b> ou numa pasta sincronizada (OneDrive, Google Drive, Dropbox). A cópia é o arquivo cifrado: só abre com a senha ou a chave de recuperação.
      </p>
      <ul className="mt-3 space-y-1 text-xs text-chumbo-400">
        <li>• Ao abrir a igreja (se a última cópia tiver mais de 20 horas) e ao fechá-la ou sair do programa, quando houve alterações.</li>
        <li>• Mantém as 10 cópias mais recentes; as mais antigas são apagadas.</li>
      </ul>
      {c?.pasta && (
        <div className="mt-4 space-y-2 rounded-lg bg-carvao-900/60 p-3 text-sm">
          <p className="font-mono text-xs break-all text-chumbo-300">{c.pasta}</p>
          <p className="text-xs text-chumbo-400">Última cópia: {tempoDesde(c.ultimo)}{c.copias.length ? ` · ${c.copias.length} cópia(s) na pasta` : ''}</p>
          {(c.erro || !c.disponivel) && (
            <p className="flex gap-2 text-xs text-amber-200"><AlertTriangle className="size-3.5 shrink-0 text-amber-400" /> {c.erro || 'Pasta indisponível — o pendrive ou HD está conectado?'}</p>
          )}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Botao onClick={escolher} carregando={trabalhando}><FolderOpen className="size-4" /> {c?.pasta ? 'Trocar pasta…' : 'Escolher pasta…'}</Botao>
        {c?.pasta && (
          <>
            <Botao onClick={() => fazer(() => api.post('/sistema/backup/externo/agora'), 'Cópia feita na segunda pasta.')} disabled={trabalhando}><Copy className="size-4" /> Copiar agora</Botao>
            {!!c.copias.length && <Botao variante="fantasma" onClick={() => ponte().mostrarArquivo(`${c.pasta}/${c.copias[0].arquivo}`)}>Mostrar</Botao>}
            <Botao variante="fantasma" onClick={() => fazer(() => api.put('/sistema/backup/externo', { pasta: null }), 'Segunda pasta desligada.')}>Desligar</Botao>
          </>
        )}
      </div>
      {!!c?.copias.length && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-chumbo-400">Cópias na pasta ({c.copias.length})</summary>
          <ul className="mt-2 space-y-1 font-mono text-[11px] text-chumbo-500">
            {c.copias.map((b) => <li key={b.arquivo} className="flex justify-between gap-3"><span className="truncate">{b.arquivo}</span><span>{bytes(b.tamanho)}</span></li>)}
          </ul>
        </details>
      )}
    </Cartao>
  );
}

export function Atualizacoes() {
  const e = useAtualizacao();
  const [auto, setAuto] = useState<boolean | null>(null);
  useEffect(() => {
    if (e?.automatica != null && auto == null) setAuto(e.automatica);
  }, [e, auto]);
  const p = window.secretaria;
  if (!p?.atualizacao || !e) return null;
  const mudarAuto = async (v: boolean) => {
    setAuto(v);
    await p.atualizacao('configurar', { automatica: v });
  };
  const estado: Record<string, string> = {
    parado: 'Ainda não verificado nesta sessão.',
    verificando: 'Verificando…',
    atualizado: `Você está com a versão mais recente${e.verificadoEm ? ` (verificado ${tempoDesde(e.verificadoEm)})` : ''}.`,
    disponivel: `Versão ${e.versaoNova} disponível.`,
    baixando: `Baixando a versão ${e.versaoNova}… ${e.progresso ?? 0}%`,
    pronta: `Versão ${e.versaoNova} pronta para instalar.`,
    erro: e.erro || 'Não foi possível verificar.',
  };
  return (
    <Cartao titulo={<span className="flex items-center gap-2"><RefreshCw className="size-4 text-ouro-500" /> Atualizações</span>} acao={<Selo>versão {e.versaoAtual}</Selo>}>
      <p className="text-sm text-chumbo-300">
        {e.modo === 'instalavel'
          ? 'O Rol procura versões novas publicadas pelo desenvolvedor, baixa em segundo plano e instala ao reiniciar.'
          : 'Nesta forma de instalação (versão portátil ou sem instalador), o Rol avisa quando houver versão nova e abre a página para baixá-la.'}{' '}
        A verificação só consulta a página de versões do Rol no GitHub: <b>nenhum dado da igreja sai do computador</b>.
      </p>
      <p className={`mt-3 flex items-center gap-2 text-sm ${e.estado === 'erro' ? 'text-amber-200' : 'text-chumbo-200'}`}>
        {e.estado === 'atualizado' ? <CheckCircle2 className="size-4 text-emerald-400" /> : e.estado === 'erro' ? <AlertTriangle className="size-4 text-amber-400" /> : null}
        {estado[e.estado]}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Botao onClick={() => p.atualizacao('verificar')} carregando={e.estado === 'verificando'}><RefreshCw className="size-4" /> Procurar agora</Botao>
        {e.estado === 'pronta' && <Botao variante="primario" onClick={() => p.atualizacao('instalar')}>Reiniciar e atualizar</Botao>}
        {e.estado === 'disponivel' && <Botao variante="primario" onClick={() => p.atualizacao('pagina')}><Download className="size-4" /> Baixar</Botao>}
      </div>
      <div className="mt-4">
        <Caixa rotulo="Procurar atualizações ao abrir o programa" checked={!!auto} onChange={mudarAuto} dica="Desligado, o Rol só procura quando você pedir." />
      </div>
    </Cartao>
  );
}

export function RegistroErros() {
  const toast = useToast();
  const [texto, setTexto] = useState<string | null>(null);
  const [caminho, setCaminho] = useState<string | null>(null);
  const p = window.secretaria;
  if (!p?.registro) return null;
  const ver = async () => {
    const r = await p.registro('ler');
    setCaminho(r.caminho ?? null);
    setTexto(r.texto || '(vazio)');
  };
  const salvar = async () => {
    const r = await p.registro('salvar');
    if (r.caminho) toast('ok', `Registro salvo em ${r.caminho}`);
  };
  const limpar = async () => {
    await p.registro('limpar');
    setTexto(null);
    toast('ok', 'Registro de erros limpo.');
  };
  return (
    <Cartao titulo={<span className="flex items-center gap-2"><Bug className="size-4 text-ouro-500" /> Registro de erros</span>}>
      <p className="text-sm text-chumbo-300">
        Quando algo dá errado, o Rol anota no arquivo <span className="font-mono text-xs">rol.log</span> deste computador: versão, sistema, a mensagem técnica e a tela ou rota em que ocorreu. <b>Não contém dados de membros</b> — nomes, endereços, telefones e e-mails não são gravados. Pode ser enviado ao suporte para diagnóstico.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Botao onClick={ver}><FileText className="size-4" /> Ver</Botao>
        <Botao onClick={salvar}><Save className="size-4" /> Salvar cópia…</Botao>
        <Botao variante="fantasma" onClick={() => p.registro('abrir')}><FolderOpen className="size-4" /> Abrir pasta</Botao>
        <Botao variante="fantasma" onClick={limpar}><Trash2 className="size-4" /> Limpar</Botao>
      </div>
      <Dialogo aberto={texto != null} aoFechar={() => setTexto(null)} titulo="Registro de erros" subtitulo={caminho ?? undefined} largura="max-w-4xl">
        <pre className="max-h-[60vh] overflow-auto rounded-md bg-carvao-950 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-chumbo-300">{texto}</pre>
      </Dialogo>
    </Cartao>
  );
}
