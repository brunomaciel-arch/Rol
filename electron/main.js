// Rol — aplicativo de desktop (Electron), offline-first e local-first.
//
// • Nenhuma porta de rede é aberta e não há endereço de navegador. A interface é carregada
//   pelo protocolo interno app:// (só existe dentro deste programa) e conversa com os dados
//   por IPC (canal interno do Electron).
// • Os dados de cada igreja ficam num arquivo cifrado que só abre com a senha da igreja.
//   Acesso a eles: somente neste computador, com a senha, ou por backup/exportação.
//
// Desenvolvimento (npm run dev): o Vite recompila a interface em dist/ a cada alteração e a
// janela recarrega sozinha; alterações em server/ ou electron/ reiniciam o aplicativo.

import { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { migrarPastaAntiga, pastaDefinida } from '../server/caminho-dados.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const ICONE = path.join(RAIZ, 'build', 'icon.png');
const DEV = !app.isPackaged && process.argv.includes('--dev');
const ORIGEM = 'app://secretaria';

app.setName('Rol'); // mesma pasta de dados em desenvolvimento e no programa instalado

// O esquema app:// precisa ser registrado antes de o aplicativo ficar pronto.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

// Uma instância só: abrir o atalho de novo traz a janela existente para a frente.
if (!app.requestSingleInstanceLock()) app.quit();

let janela = null;
let nucleo = null;

function pastaDados() {
  return pastaDefinida() || path.join(app.getPath('userData'), 'dados');
}

// ---------------------------------------------------------------- interface (app://)
function servirInterface() {
  protocol.handle('app', (pedido) => {
    const { pathname } = new URL(pedido.url);
    let arquivo = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!arquivo.startsWith(DIST)) return new Response('Proibido', { status: 403 });
    // Rotas da interface (/painel, /rol…) caem no index.html.
    if (!fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) arquivo = path.join(DIST, 'index.html');
    return net.fetch(pathToFileURL(arquivo).toString());
  });
}

// ---------------------------------------------------------------- dados (IPC)
async function iniciarNucleo() {
  // Precisa ser definido ANTES de importar o núcleo: db.js lê a variável ao carregar.
  if (!pastaDefinida()) migrarPastaAntiga(app.getPath('appData')); // "Secretaria IPB" → "Rol"
  process.env.ROL_DADOS = pastaDados();
  nucleo = await import('../server/app.js');
  nucleo.inicializar();
}

/** Só aceita mensagens da janela do próprio aplicativo. */
function deConfianca(evento) {
  return evento.senderFrame?.url?.startsWith(`${ORIGEM}/`);
}

function registrarIpc() {
  ipcMain.handle('api', async (evento, pedido) => {
    if (!deConfianca(evento)) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    return nucleo.atender(pedido);
  });

  // Exportação: o arquivo é gerado no núcleo e gravado onde o usuário escolher.
  ipcMain.handle('exportar', async (evento, { formato, senha }) => {
    if (!deConfianca(evento)) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    const r = await nucleo.atender({ metodo: 'POST', url: '/sistema/exportar', corpo: { formato, senha } });
    if (r.status >= 400 || !r.binario) return r;
    const escolha = await dialog.showSaveDialog(janela, {
      title: 'Salvar exportação',
      defaultPath: path.join(app.getPath('documents'), r.arquivo),
      filters: formato === 'protegido' ? [{ name: 'Backup protegido do Rol', extensions: ['sipb'] }] : [],
    });
    if (escolha.canceled || !escolha.filePath) return { status: 200, corpo: { cancelado: true } };
    fs.writeFileSync(escolha.filePath, r.binario);
    return { status: 200, corpo: { caminho: escolha.filePath } };
  });

  // Salvar um texto (ex.: a senha da igreja) num arquivo escolhido pelo usuário.
  ipcMain.handle('salvar-texto', async (evento, { nome, conteudo }) => {
    if (!deConfianca(evento)) return { cancelado: true };
    const limpo = String(nome).replace(/[^\p{L}\p{N} ._-]/gu, '');
    const ext = /\.csv$/i.test(limpo) ? 'csv' : 'txt';
    const escolha = await dialog.showSaveDialog(janela, {
      title: 'Salvar',
      defaultPath: path.join(app.getPath('documents'), limpo),
      filters: [ext === 'csv' ? { name: 'Planilha (CSV)', extensions: ['csv'] } : { name: 'Texto', extensions: ['txt'] }],
    });
    if (escolha.canceled || !escolha.filePath) return { cancelado: true };
    fs.writeFileSync(escolha.filePath, String(conteudo), 'utf8');
    return { caminho: escolha.filePath };
  });

  // Arquivos gerados pelo núcleo (ex.: o formulário de cadastro), gravados onde o usuário escolher.
  const BAIXAVEIS = { '/cadastros/formulario': { titulo: 'Salvar formulário de cadastro', filtro: { name: 'Página HTML', extensions: ['html'] } } };
  ipcMain.handle('baixar', async (evento, { url, corpo }) => {
    if (!deConfianca(evento) || !BAIXAVEIS[url]) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    const r = await nucleo.atender({ metodo: 'POST', url, corpo });
    if (r.status >= 400 || !r.binario) return r;
    const escolha = await dialog.showSaveDialog(janela, {
      title: BAIXAVEIS[url].titulo,
      defaultPath: path.join(app.getPath('documents'), r.arquivo),
      filters: [BAIXAVEIS[url].filtro],
    });
    if (escolha.canceled || !escolha.filePath) return { status: 200, corpo: { cancelado: true } };
    fs.writeFileSync(escolha.filePath, r.binario);
    return { status: 200, corpo: { caminho: escolha.filePath } };
  });

  ipcMain.handle('mostrar-arquivo', (evento, caminho) => {
    if (deConfianca(evento) && typeof caminho === 'string' && fs.existsSync(caminho)) shell.showItemInFolder(caminho);
  });

  ipcMain.handle('escolher-pasta', async (evento, { titulo } = {}) => {
    if (!deConfianca(evento)) return { cancelado: true };
    const r = await dialog.showOpenDialog(janela, { title: titulo || 'Escolher pasta', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths[0] ? { cancelado: true } : { pasta: r.filePaths[0] };
  });

  // Importa todos os cadastros (.sipc) de uma pasta — por exemplo, a pasta sincronizada de uma
  // "solicitação de arquivos" do Dropbox. Os arquivos lidos vão para a subpasta "importados".
  ipcMain.handle('importar-pasta', async (evento, { pasta }) => {
    if (!deConfianca(evento)) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    if (typeof pasta !== 'string' || !fs.existsSync(pasta) || !fs.statSync(pasta).isDirectory()) {
      return { status: 404, corpo: { erro: 'Pasta não encontrada. Confira a pasta de cadastros nas configurações da fila.' } };
    }
    const destino = path.join(pasta, 'importados');
    const resumo = { novos: [], duplicados: 0, erros: [] };
    const arquivos = fs.readdirSync(pasta).filter((f) => /\.sipc$/i.test(f) || /^cadastro-.*\.txt$/i.test(f));
    for (const nome of arquivos) {
      const caminho = path.join(pasta, nome);
      let r;
      try {
        r = await nucleo.atender({ metodo: 'POST', url: '/cadastros/importar', binario: fs.readFileSync(caminho) });
      } catch (e) {
        resumo.erros.push({ arquivo: nome, erro: e.message });
        continue;
      }
      if (r.status >= 400) {
        resumo.erros.push({ arquivo: nome, erro: r.corpo?.erro ?? `Erro ${r.status}` });
        continue;
      }
      if (r.corpo?.duplicado) resumo.duplicados++;
      else resumo.novos.push(r.corpo?.nome ?? nome);
      try {
        fs.mkdirSync(destino, { recursive: true });
        fs.renameSync(caminho, path.join(destino, nome));
      } catch {
        /* sem permissão para mover: o identificador de envio evita importar de novo */
      }
    }
    return { status: 200, corpo: { ...resumo, lidos: arquivos.length } };
  });

  ipcMain.handle('abrir-pasta-dados', (evento) => {
    if (deConfianca(evento)) shell.openPath(pastaDados());
  });
}

// ---------------------------------------------------------------- janela
function criarJanela() {
  janela = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: 'Rol',
    icon: ICONE,
    backgroundColor: '#121212',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      webSecurity: true,
    },
  });
  janela.webContents.session.setSpellCheckerLanguages(['pt-BR']);
  janela.loadURL(`${ORIGEM}/`);
  janela.once('ready-to-show', () => janela.show());

  // A janela nunca sai do aplicativo; links externos (se houver) abrem no navegador padrão.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ORIGEM}/`)) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  // Nada de downloads pela janela: exportações passam pelo diálogo "Salvar" acima.
  janela.webContents.session.on('will-download', (e) => e.preventDefault());

  janela.on('closed', () => (janela = null));

  if (DEV) recarregarAoCompilar();
}

/** Em desenvolvimento, recarrega a janela quando o Vite termina de recompilar a interface. */
function recarregarAoCompilar() {
  let espera = null;
  try {
    // O Vite grava o index.html por último: recarrega uma vez por compilação, não por arquivo.
    fs.watch(DIST, (_evento, arquivo) => {
      if (arquivo !== 'index.html') return;
      clearTimeout(espera);
      espera = setTimeout(() => janela?.webContents.reloadIgnoringCache(), 400);
    });
  } catch {
    /* dist ainda não existe */
  }
}

function montarMenu() {
  const modelo = [
    {
      label: 'Arquivo',
      submenu: [
        { label: 'Abrir pasta de dados', click: () => shell.openPath(pastaDados()) },
        { type: 'separator' },
        { label: 'Imprimir…', accelerator: 'CmdOrCtrl+P', click: () => janela?.webContents.print() },
        { type: 'separator' },
        { label: 'Sair', role: 'quit' },
      ],
    },
    {
      label: 'Editar',
      submenu: [
        { label: 'Desfazer', role: 'undo' },
        { label: 'Refazer', role: 'redo' },
        { type: 'separator' },
        { label: 'Recortar', role: 'cut' },
        { label: 'Copiar', role: 'copy' },
        { label: 'Colar', role: 'paste' },
        { label: 'Selecionar tudo', role: 'selectAll' },
      ],
    },
    {
      label: 'Exibir',
      submenu: [
        { label: 'Recarregar', role: 'reload' },
        { type: 'separator' },
        { label: 'Aumentar zoom', role: 'zoomIn' },
        { label: 'Diminuir zoom', role: 'zoomOut' },
        { label: 'Zoom normal', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Tela cheia', role: 'togglefullscreen' },
        ...(DEV || !app.isPackaged ? [{ label: 'Ferramentas do desenvolvedor', role: 'toggleDevTools' }] : []),
      ],
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Sobre',
          click: () =>
            dialog.showMessageBox(janela, {
              type: 'info',
              title: 'Rol',
              message: `Rol ${app.getVersion()}`,
              detail:
                'Rol de membros, governo e área pastoral da igreja local, conforme o Manual Presbiteriano.\n\n' +
                'Funciona sem internet. Os dados de cada igreja ficam cifrados neste computador e só abrem com a senha da igreja:\n' +
                pastaDados(),
            }),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modelo));
}

app.on('second-instance', () => {
  if (janela) {
    if (janela.isMinimized()) janela.restore();
    janela.focus();
  }
});

app.whenReady().then(async () => {
  montarMenu();
  try {
    servirInterface();
    await iniciarNucleo();
    registrarIpc();
    criarJanela();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) criarJanela();
    });
  } catch (e) {
    dialog.showErrorBox('Rol', `Não foi possível iniciar.\n\n${e.message}\n\nPasta de dados: ${pastaDados()}`);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  try {
    nucleo?.fecharConexao(); // grava (cifrado) e tira a chave da memória
  } catch {
    /* encerrando de qualquer forma */
  }
});
