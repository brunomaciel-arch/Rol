// Ponte segura entre a interface e o processo principal.
// A janela não tem acesso ao Node nem ao disco: só a estas funções.

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('secretaria', {
  /** Pedido aos dados: { metodo, url, corpo?, binario?, cabecalhos? } → { status, corpo } */
  api: (pedido) => ipcRenderer.invoke('api', pedido),
  /** Exporta todos os dados da igreja aberta (exige a senha) para um arquivo escolhido. */
  exportar: (formato, senha, semAnexosAusentes, areas) => ipcRenderer.invoke('exportar', { formato, senha, semAnexosAusentes: !!semAnexosAusentes, areas }),
  /** Caminho no disco de um arquivo que o usuário escolheu. */
  caminhoDe: (f) => {
    try {
      return webUtils.getPathForFile(f);
    } catch {
      return '';
    }
  },
  /** Salva um texto num arquivo escolhido pelo usuário (ex.: a senha da igreja). */
  salvarTexto: (nome, conteudo) => ipcRenderer.invoke('salvar-texto', { nome, conteudo }),
  abrirPastaDados: () => ipcRenderer.invoke('abrir-pasta-dados'),
  /** Gera um arquivo no núcleo (ex.: formulário de cadastro) e o salva onde o usuário escolher. */
  baixar: (url, corpo) => ipcRenderer.invoke('baixar', { url, corpo }),
  /** Arquivo anexado a um documento: 'abrir' (cópia temporária) ou 'salvar'. */
  anexo: (id, acao) => ipcRenderer.invoke('anexo', { id, acao }),
  mostrarArquivo: (caminho) => ipcRenderer.invoke('mostrar-arquivo', caminho),
  escolherPasta: (titulo) => ipcRenderer.invoke('escolher-pasta', { titulo }),
  /** Importa os cadastros (.sipc) de uma pasta para a fila. */
  importarPasta: (pasta) => ipcRenderer.invoke('importar-pasta', { pasta }),
  /** Imprime a página atual (cartas, certidões, atas). */
  imprimir: () => ipcRenderer.invoke('imprimir'),
  /** Salva a página atual como PDF, no tamanho definido pela própria página (A4). */
  salvarPdf: (nome) => ipcRenderer.invoke('salvar-pdf', { nome }),
  /** Registro de erros local: 'ler' | 'abrir' | 'salvar' | 'limpar'. */
  registro: (acao) => ipcRenderer.invoke('registro', { acao }),
  registrarErro: (info) => ipcRenderer.invoke('registrar-erro', info),
  /** Atualização: 'estado' | 'verificar' | 'instalar' | 'pagina' | 'configurar'. */
  atualizacao: (acao, extra) => ipcRenderer.invoke('atualizacao', { acao, ...(extra || {}) }),
  /** Tema de cores deste computador (lido antes de desenhar a tela, por isso síncrono). */
  tema: () => ipcRenderer.sendSync('tema'),
  definirTema: (tema) => ipcRenderer.invoke('definir-tema', tema),
  /** Mudanças no estado da nuvem (sincronização, conflito, quem mais está com a igreja aberta). */
  onNuvem: (fn) => {
    const ouvir = (_e, estado) => fn(estado);
    ipcRenderer.on('nuvem', ouvir);
    return () => ipcRenderer.removeListener('nuvem', ouvir);
  },
  onAtualizacao: (fn) => {
    const ouvir = (_e, estado) => fn(estado);
    ipcRenderer.on('atualizacao', ouvir);
    return () => ipcRenderer.removeListener('atualizacao', ouvir);
  },
});
