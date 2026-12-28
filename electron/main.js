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

import { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, safeStorage, shell } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { migrarPastaAntiga, pastaDefinida } from '../server/caminho-dados.js';
import { configurarAtualizacao, estadoAtualizacao, instalarAtualizacao, verificarAtualizacao } from './atualizacao.js';
import { lerPreferencias, salvarPreferencias } from './preferencias.js';
import { TEMAS, temaValido } from './temas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(__dirname, '..');
const DIST = path.join(RAIZ, 'dist');
const ICONE = path.join(RAIZ, 'build', 'icon.png');
const DEV = !app.isPackaged && process.argv.includes('--dev');
const ORIGEM = 'app://secretaria';

app.setName('Rol'); // mesma pasta de dados em desenvolvimento e no programa instalado
app.commandLine.appendSwitch('lang', 'pt-BR'); // datas e horas no formato brasileiro em qualquer sistema

// O esquema app:// precisa ser registrado antes de o aplicativo ficar pronto.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

// Uma instância só: abrir o atalho de novo traz a janela existente para a frente.
if (!app.requestSingleInstanceLock()) app.quit();

// Anexos abertos para leitura: cópias numa pasta temporária, apagadas ao fechar a igreja, ao sair e
// na abertura seguinte (o leitor de PDF pode ainda estar segurando o arquivo).
const PREFIXO_TEMP = 'rol-doc-';
let pastaTemp = null;
function limparTemporarios(antigas = false) {
  const pastas = pastaTemp ? [pastaTemp] : [];
  if (antigas) {
    try {
      const raiz = app.getPath('temp');
      for (const n of fs.readdirSync(raiz)) if (n.startsWith(PREFIXO_TEMP)) pastas.push(path.join(raiz, n));
    } catch {
      /* sem acesso à pasta temporária */
    }
  }
  pastaTemp = null;
  for (const p of pastas) {
    try {
      fs.rmSync(p, { recursive: true, force: true });
    } catch {
      /* em uso: some na próxima abertura do Rol */
    }
  }
}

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
  // Registro de erros: fora da pasta de dados e sem nenhum dado de membro.
  try {
    nucleo.configurarRegistro(path.join(app.getPath('userData'), 'logs'), {
      versao: app.getVersion(),
      sistema: `${process.platform} ${os.release()} ${process.arch}`,
      electron: process.versions.electron,
      empacotado: app.isPackaged,
    });
  } catch {
    /* sem permissão de escrita: segue sem registro */
  }
  nucleo.inicializar();
  configurarNuvem();
}

// ---------------------------------------------------------------- nuvem (Firebase)
/** Cofre do sistema operacional para guardar a sessão da conta (nunca em texto aberto). */
function cofreDoSistema() {
  const disponivel = () => {
    try {
      if (!safeStorage.isEncryptionAvailable()) return false;
      // No Linux sem chaveiro, o Electron "cifra" com uma senha fixa: não vale como cofre.
      return process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text';
    } catch {
      return false;
    }
  };
  return {
    disponivel,
    cifrar: (buf) => safeStorage.encryptString(buf.toString('base64')),
    decifrar: (buf) => Buffer.from(safeStorage.decryptString(buf), 'base64'),
  };
}

function configurarNuvem() {
  nucleo.configurarNuvem({
    cofre: cofreDoSistema(),
    // Login com Google: só abre a página oficial do Google, no navegador do computador.
    abrirNavegador: async (url) => {
      if (!url.startsWith('https://accounts.google.com/')) throw new Error('Endereço de login inesperado.');
      await shell.openExternal(url);
    },
    aoMudar: (estado) => janela?.webContents.send('nuvem', estado),
  });
}

/** Registra um erro inesperado no rol.log (quando o núcleo já foi carregado). */
function anotarErro(origem, erro, contexto) {
  try {
    nucleo?.registrarErro(origem, erro, contexto);
  } catch {
    /* o registro nunca derruba o aplicativo */
  }
}

process.on('uncaughtException', (e) => anotarErro('Processo principal (exceção não tratada)', e));
process.on('unhandledRejection', (e) => anotarErro('Processo principal (promessa rejeitada)', e));

/** Só aceita mensagens da janela do próprio aplicativo. */
function deConfianca(evento) {
  return evento.senderFrame?.url?.startsWith(`${ORIGEM}/`);
}

function registrarIpc() {
  ipcMain.handle('api', async (evento, pedido) => {
    if (!deConfianca(evento)) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    const r = await nucleo.atender(pedido);
    if (/^\/sistema\/perfis\/(ativar|sair)/.test(String(pedido?.url)) && r.status < 400) limparTemporarios();
    return r;
  });

  // Exportação: o arquivo é gerado no núcleo e gravado onde o usuário escolher.
  ipcMain.handle('exportar', async (evento, { formato, senha, semAnexosAusentes, areas }) => {
    if (!deConfianca(evento)) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    const r = await nucleo.atender({ metodo: 'POST', url: '/sistema/exportar', corpo: { formato, senha, semAnexosAusentes: !!semAnexosAusentes, areas } });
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
    const FILTROS = { csv: { name: 'Planilha (CSV)', extensions: ['csv'] }, vcf: { name: 'Contatos (vCard)', extensions: ['vcf'] }, txt: { name: 'Texto', extensions: ['txt'] } };
    const ext = /\.(csv|vcf)$/i.exec(limpo)?.[1].toLowerCase() ?? 'txt';
    const escolha = await dialog.showSaveDialog(janela, {
      title: 'Salvar',
      defaultPath: path.join(app.getPath('documents'), limpo),
      filters: [FILTROS[ext]],
    });
    if (escolha.canceled || !escolha.filePath) return { cancelado: true };
    fs.writeFileSync(escolha.filePath, String(conteudo), 'utf8');
    return { caminho: escolha.filePath };
  });

  // Arquivos gerados pelo núcleo (ex.: o formulário de cadastro), gravados onde o usuário escolher.
  const PLANILHA = { titulo: 'Salvar planilha', filtro: { name: 'Planilha do Excel', extensions: ['xlsx'] } };
  const BAIXAVEIS = {
    '/cadastros/formulario': { titulo: 'Salvar formulário de cadastro', filtro: { name: 'Página HTML', extensions: ['html'] } },
    '/relatorio-anual/planilha': PLANILHA,
    '/gabinete/relatorio/planilha': PLANILHA,
  };
  ipcMain.handle('baixar', async (evento, { url, corpo }) => {
    if (!deConfianca(evento) || !BAIXAVEIS[url]) return { status: 403, corpo: { erro: 'Origem não permitida.' } };
    const r = await nucleo.atender({ metodo: 'POST', url, corpo });
    if (r.status >= 400 || !r.binario) return r;
    // Testes automáticos: como no PDF, grava direto numa pasta (só fora do programa instalado).
    const pastaTeste = !app.isPackaged && process.env.ROL_TESTE_PDF;
    const escolha = pastaTeste
      ? { canceled: false, filePath: path.join(pastaTeste, r.arquivo) }
      : await dialog.showSaveDialog(janela, {
          title: BAIXAVEIS[url].titulo,
          defaultPath: path.join(app.getPath('documents'), r.arquivo),
          filters: [BAIXAVEIS[url].filtro],
        });
    if (escolha.canceled || !escolha.filePath) return { status: 200, corpo: { cancelado: true } };
    fs.writeFileSync(escolha.filePath, r.binario);
    return { status: 200, corpo: { caminho: escolha.filePath } };
  });

  ipcMain.handle('anexo', async (evento, { id, acao } = {}) => {
    if (!deConfianca(evento) || !Number.isInteger(id)) return { erro: 'Pedido inválido.' };
    const r = await nucleo.atender({ metodo: 'GET', url: `/correspondencias/anexos/${id}/arquivo` });
    if (r.status >= 400 || !r.binario) return { erro: r.corpo?.erro ?? 'Arquivo não encontrado.' };
    const nome = path.basename(r.arquivo);
    if (!/\.(pdf|jpg|png)$/.test(nome)) return { erro: 'Tipo de arquivo não permitido.' };
    if (acao === 'salvar') {
      const escolha = await dialog.showSaveDialog(janela, { title: 'Salvar cópia', defaultPath: path.join(app.getPath('documents'), nome) });
      if (escolha.canceled || !escolha.filePath) return { cancelado: true };
      fs.writeFileSync(escolha.filePath, r.binario);
      return { caminho: escolha.filePath };
    }
    pastaTemp ??= fs.mkdtempSync(path.join(app.getPath('temp'), PREFIXO_TEMP));
    const destino = path.join(fs.mkdtempSync(path.join(pastaTemp, 'a')), nome);
    fs.writeFileSync(destino, r.binario, { mode: 0o600 });
    const falha = await shell.openPath(destino);
    return falha ? { erro: 'Nenhum programa abriu o arquivo. Use “Salvar cópia”.' } : { aberto: true };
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

  // ---- registro de erros
  ipcMain.handle('registrar-erro', (evento, info) => {
    if (!deConfianca(evento) || !info || typeof info !== 'object') return;
    const mensagem = String(info.mensagem ?? '').slice(0, 400);
    const pilha = String(info.pilha ?? '').slice(0, 3000);
    anotarErro(`Interface: ${String(info.origem ?? 'erro').slice(0, 80)}`, { message: mensagem, stack: pilha }, { tela: String(info.tela ?? '').replace(/\d+/g, ':id').slice(0, 120) });
  });
  ipcMain.handle('registro', async (evento, { acao } = {}) => {
    if (!deConfianca(evento)) return { erro: 'Origem não permitida.' };
    const caminho = nucleo.caminhoRegistro();
    if (acao === 'ler') return { caminho, texto: nucleo.lerRegistro(600).linhas.join('\n') };
    if (acao === 'limpar') {
      nucleo.limparRegistro();
      return { ok: true };
    }
    if (acao === 'abrir' && caminho) {
      if (fs.existsSync(caminho)) shell.showItemInFolder(caminho);
      else shell.openPath(path.dirname(caminho));
      return { ok: true };
    }
    if (acao === 'salvar' && caminho) {
      const escolha = await dialog.showSaveDialog(janela, {
        title: 'Salvar registro de erros',
        defaultPath: path.join(app.getPath('documents'), `Rol - registro de erros ${new Date().toISOString().slice(0, 10)}.txt`),
        filters: [{ name: 'Texto', extensions: ['txt'] }],
      });
      if (escolha.canceled || !escolha.filePath) return { cancelado: true };
      fs.writeFileSync(escolha.filePath, nucleo.lerRegistro(5000).linhas.join('\r\n'), 'utf8');
      return { caminho: escolha.filePath };
    }
    return { erro: 'Ação desconhecida.' };
  });

  // ---- impressão e PDF da página atual (cartas, certidões, atas, termos)
  ipcMain.handle('imprimir', (evento) => {
    if (!deConfianca(evento)) return { cancelado: true };
    return new Promise((ok) => {
      evento.sender.print({ printBackground: true }, (sucesso, motivo) => ok(sucesso ? { ok: true } : { cancelado: true, motivo }));
    });
  });
  ipcMain.handle('salvar-pdf', async (evento, { nome } = {}) => {
    if (!deConfianca(evento)) return { cancelado: true };
    const limpo = String(nome || 'Documento').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Documento';
    const arquivo = limpo.endsWith('.pdf') ? limpo : `${limpo}.pdf`;
    // Testes automáticos: ROL_TESTE_PDF=<pasta> grava direto, sem o diálogo (só fora do programa instalado).
    const pastaTeste = !app.isPackaged && process.env.ROL_TESTE_PDF;
    const escolha = pastaTeste
      ? { canceled: false, filePath: path.join(pastaTeste, arquivo) }
      : await dialog.showSaveDialog(janela, { title: 'Salvar PDF', defaultPath: path.join(app.getPath('documents'), arquivo), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (escolha.canceled || !escolha.filePath) return { cancelado: true };
    // Margens e tamanho do papel vêm do @page da própria página (A4, 3 cm).
    const pdf = await evento.sender.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: 'none' } });
    fs.writeFileSync(escolha.filePath, pdf);
    return { caminho: escolha.filePath };
  });

  // ---- tema de cores (opção do programa, não da igreja)
  ipcMain.on('tema', (evento) => {
    evento.returnValue = temaValido(lerPreferencias().tema);
  });
  ipcMain.handle('definir-tema', (evento, tema) => {
    if (!deConfianca(evento)) return;
    const t = temaValido(tema);
    salvarPreferencias({ tema: t });
    janela?.setBackgroundColor(TEMAS[t]);
  });

  // ---- atualização automática
  ipcMain.handle('atualizacao', async (evento, { acao, automatica } = {}) => {
    if (!deConfianca(evento)) return { erro: 'Origem não permitida.' };
    if (acao === 'estado') return { ...estadoAtualizacao(), automatica: lerPreferencias().atualizacaoAutomatica };
    if (acao === 'verificar') return verificarAtualizacao(true);
    if (acao === 'instalar') {
      saindo = true;
      try {
        await nucleo?.encerrarNuvem(8000); // termina o envio pendente para a nuvem
        nucleo?.encerrar(); // grava e faz o backup externo antes de reiniciar
      } catch (e) {
        anotarErro('Encerrar antes de atualizar', e);
      }
      return instalarAtualizacao();
    }
    if (acao === 'pagina') {
      shell.openExternal(estadoAtualizacao().pagina);
      return { ok: true };
    }
    if (acao === 'configurar') {
      salvarPreferencias({ atualizacaoAutomatica: !!automatica });
      return { automatica: !!automatica };
    }
    return { erro: 'Ação desconhecida.' };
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
    backgroundColor: TEMAS[temaValido(lerPreferencias().tema)],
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
  janela.webContents.on('render-process-gone', (_e, d) => anotarErro('Janela encerrada inesperadamente', { message: `${d.reason} (código ${d.exitCode})` }));
  janela.on('unresponsive', () => anotarErro('Janela sem resposta', { message: 'A interface deixou de responder.' }));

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
        { label: 'Imprimir…', accelerator: 'CmdOrCtrl+P', click: () => janela?.webContents.print({ printBackground: true }) },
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
          label: 'Procurar atualizações…',
          click: async () => {
            const e = await verificarAtualizacao(true);
            const msg = {
              atualizado: ['Você já está com a versão mais recente.', `Rol ${e.versaoAtual}`],
              disponivel: [`Há uma versão nova: ${e.versaoNova}.`, 'Use o aviso no topo da tela para baixá-la.'],
              baixando: [`Baixando a versão ${e.versaoNova}…`, 'Quando terminar, um aviso pedirá para reiniciar.'],
              pronta: [`A versão ${e.versaoNova} está pronta.`, 'Use o aviso no topo da tela para reiniciar e atualizar.'],
              erro: ['Não foi possível procurar atualizações.', e.erro || ''],
            }[e.estado];
            if (msg) dialog.showMessageBox(janela, { type: e.estado === 'erro' ? 'warning' : 'info', title: 'Atualizações', message: msg[0], detail: msg[1] });
          },
        },
        {
          label: 'Abrir registro de erros',
          click: () => {
            const c = nucleo?.caminhoRegistro();
            if (c && fs.existsSync(c)) shell.showItemInFolder(c);
            else if (c) shell.openPath(path.dirname(c));
          },
        },
        { type: 'separator' },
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
  limparTemporarios(true);
  montarMenu();
  try {
    servirInterface();
    await iniciarNucleo();
    registrarIpc();
    criarJanela();
    configurarAtualizacao({
      enviar: (estado) => janela?.webContents.send('atualizacao', estado),
      anotarErro,
      automatica: () => lerPreferencias().atualizacaoAutomatica,
    });
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) criarJanela();
    });
  } catch (e) {
    anotarErro('Falha ao iniciar', e);
    dialog.showErrorBox('Rol', `Não foi possível iniciar.\n\n${e.message}\n\nPasta de dados: ${pastaDados()}`);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Ao sair: termina o envio pendente para a nuvem (até 8 s), faz o backup externo (se houve
// alteração), grava cifrado e tira a chave da memória. Só então o aplicativo fecha.
let saindo = false;
app.on('before-quit', (e) => {
  if (saindo) return;
  e.preventDefault();
  saindo = true;
  (async () => {
    try {
      await nucleo?.encerrarNuvem(8000);
    } catch (err) {
      anotarErro('Encerramento (nuvem)', err);
    }
    try {
      nucleo?.encerrar();
    } catch (err) {
      anotarErro('Encerramento', err);
    }
    limparTemporarios();
    app.quit();
  })();
});
