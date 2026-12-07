// Ponte segura entre a interface e o processo principal.
// A janela não tem acesso ao Node nem ao disco: só a estas funções.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('secretaria', {
  /** Pedido aos dados: { metodo, url, corpo?, binario?, cabecalhos? } → { status, corpo } */
  api: (pedido) => ipcRenderer.invoke('api', pedido),
  /** Exporta todos os dados da igreja aberta (exige a senha) para um arquivo escolhido. */
  exportar: (formato, senha) => ipcRenderer.invoke('exportar', { formato, senha }),
  /** Salva um texto num arquivo escolhido pelo usuário (ex.: a senha da igreja). */
  salvarTexto: (nome, conteudo) => ipcRenderer.invoke('salvar-texto', { nome, conteudo }),
  abrirPastaDados: () => ipcRenderer.invoke('abrir-pasta-dados'),
  /** Gera um arquivo no núcleo (ex.: formulário de cadastro) e o salva onde o usuário escolher. */
  baixar: (url, corpo) => ipcRenderer.invoke('baixar', { url, corpo }),
  mostrarArquivo: (caminho) => ipcRenderer.invoke('mostrar-arquivo', caminho),
  escolherPasta: (titulo) => ipcRenderer.invoke('escolher-pasta', { titulo }),
  /** Importa os cadastros (.sipc) de uma pasta para a fila. */
  importarPasta: (pasta) => ipcRenderer.invoke('importar-pasta', { pasta }),
});
