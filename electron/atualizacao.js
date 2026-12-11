// Atualização automática pelas versões publicadas no GitHub (Releases).
//
// • Instalador do Windows e AppImage do Linux: baixa a nova versão em segundo plano e instala
//   ao reiniciar (electron-updater, que confere o arquivo pelo resumo SHA-512 publicado).
// • Versão portátil do Windows (e outras formas sem instalador): só avisa que há versão nova
//   e abre a página de download.
// A verificação só consulta o GitHub: nenhum dado de igreja ou de membro sai do computador.

import { app, net } from 'electron';
import updater from 'electron-updater';

const { autoUpdater } = updater;

export const DONO = 'brunomaciel-arch';
export const REPOSITORIO = 'Rol';
const PAGINA = `https://github.com/${DONO}/${REPOSITORIO}/releases/latest`;

let enviar = () => {};
let anotarErro = () => {};
let configurado = false;

const estado = {
  modo: 'manual', // 'instalavel' | 'manual'
  estado: 'parado', // parado | verificando | disponivel | baixando | pronta | atualizado | erro
  versaoAtual: app.getVersion(),
  versaoNova: null,
  progresso: null,
  erro: null,
  pagina: PAGINA,
  verificadoEm: null,
};

function mudar(parcial) {
  Object.assign(estado, parcial);
  enviar({ ...estado });
}

export const estadoAtualizacao = () => ({ ...estado });

/** O instalador (NSIS) e o AppImage sabem se substituir; a versão portátil não. */
function podeInstalar() {
  if (!app.isPackaged) return false;
  if (process.platform === 'win32') return !process.env.PORTABLE_EXECUTABLE_DIR;
  if (process.platform === 'linux') return !!process.env.APPIMAGE;
  return false;
}

function comparar(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

function mensagemErro(e) {
  const t = String(e?.message || e || '');
  if (/404|Not Found|Unable to find latest version/i.test(t)) return 'Nenhuma versão publicada foi encontrada (o repositório do Rol precisa ser público).';
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET|net::|network|EAI_AGAIN/i.test(t)) return 'Sem conexão com a internet.';
  return 'Não foi possível verificar agora.';
}

export function configurarAtualizacao(opcoes) {
  enviar = opcoes.enviar;
  anotarErro = opcoes.anotarErro;
  estado.modo = podeInstalar() ? 'instalavel' : 'manual';
  if (!configurado && estado.modo === 'instalavel') {
    configurado = true;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = null;
    autoUpdater.on('checking-for-update', () => mudar({ estado: 'verificando', erro: null }));
    autoUpdater.on('update-not-available', () => mudar({ estado: 'atualizado', verificadoEm: new Date().toISOString() }));
    autoUpdater.on('update-available', (i) => mudar({ estado: 'baixando', versaoNova: i.version, progresso: 0, verificadoEm: new Date().toISOString() }));
    autoUpdater.on('download-progress', (p) => mudar({ estado: 'baixando', progresso: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', (i) => mudar({ estado: 'pronta', versaoNova: i.version, progresso: 100 }));
    autoUpdater.on('error', (e) => {
      anotarErro('Atualização', { message: mensagemErro(e) });
      mudar({ estado: 'erro', erro: mensagemErro(e) });
    });
  }
  // Primeira verificação alguns segundos depois de abrir, sem atrasar a inicialização.
  if (opcoes.automatica() && app.isPackaged) setTimeout(() => verificarAtualizacao(false), 8000);
}

/** Verifica se há versão nova. Devolve o estado ao final. */
export async function verificarAtualizacao(manual = false) {
  if (estado.estado === 'verificando' || estado.estado === 'baixando') return estadoAtualizacao();
  if (estado.estado === 'pronta') return estadoAtualizacao();
  if (estado.modo === 'instalavel') {
    try {
      await autoUpdater.checkForUpdates();
    } catch (e) {
      mudar({ estado: 'erro', erro: mensagemErro(e) });
    }
    return estadoAtualizacao();
  }
  // Modo manual: consulta a última versão publicada e, se houver, aponta a página de download.
  mudar({ estado: 'verificando', erro: null });
  try {
    const r = await net.fetch(`https://api.github.com/repos/${DONO}/${REPOSITORIO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Rol/${app.getVersion()}` },
    });
    if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
    const rel = await r.json();
    const versao = String(rel.tag_name || '').replace(/^v/, '');
    const agora = new Date().toISOString();
    if (versao && comparar(versao, app.getVersion()) > 0) mudar({ estado: 'disponivel', versaoNova: versao, pagina: rel.html_url || PAGINA, verificadoEm: agora });
    else mudar({ estado: 'atualizado', verificadoEm: agora });
  } catch (e) {
    if (manual) anotarErro('Atualização', { message: mensagemErro(e) });
    mudar({ estado: 'erro', erro: mensagemErro(e) });
  }
  return estadoAtualizacao();
}

/** Reinicia o aplicativo instalando a versão baixada. */
export function instalarAtualizacao() {
  if (estado.estado !== 'pronta') return { erro: 'Nenhuma atualização pronta para instalar.' };
  setImmediate(() => autoUpdater.quitAndInstall(false, true));
  return { ok: true };
}
