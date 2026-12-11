import { Component, type ErrorInfo, type ReactNode } from 'react';
import { relatarErro } from '../lib/api';

/** Captura erros de tela: registra no rol.log (sem dados de membros) e oferece recarregar. */
export class LimiteDeErro extends Component<{ children: ReactNode }, { erro: Error | null }> {
  state = { erro: null as Error | null };

  static getDerivedStateFromError(erro: Error) {
    return { erro };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    relatarErro('Tela', { message: erro.message, stack: `${erro.stack ?? ''}\n${info.componentStack ?? ''}` });
  }

  render() {
    if (!this.state.erro) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="max-w-lg rounded-xl border border-red-900/60 bg-carvao-800 p-6 text-sm text-chumbo-300">
          <h1 className="titulo mb-2 text-2xl">Algo deu errado nesta tela</h1>
          <p>
            O erro foi anotado no <b>registro de erros</b> deste computador (menu Ajuda → Abrir registro de erros). Os dados da igreja não foram afetados: cada alteração é gravada assim que é feita.
          </p>
          <p className="mt-3 font-mono text-xs text-red-300">{this.state.erro.message}</p>
          <div className="mt-5 flex gap-2">
            <button className="h-9 rounded-md bg-ouro-500 px-4 font-medium text-carvao-950 hover:bg-ouro-400" onClick={() => window.location.assign('/painel')}>Voltar ao painel</button>
            <button className="h-9 rounded-md border border-chumbo-600 px-4 hover:bg-carvao-700" onClick={() => window.location.reload()}>Recarregar</button>
          </div>
        </div>
      </div>
    );
  }
}
