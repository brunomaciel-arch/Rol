// Rol — núcleo de dados do aplicativo.
//
// NÃO há servidor de rede: nenhuma porta é aberta e não existe endereço de navegador.
// As rotas (Express) são atendidas em memória: o processo principal do Electron recebe o
// pedido da janela por IPC e o "injeta" diretamente no roteador (light-my-request).
// Os dados de uma igreja só podem ser acessados no computador onde ela está, com a senha,
// ou levados por backup/exportação.

import express, { json } from 'express';
import inject from 'light-my-request';
import { iniciar, persistir, fecharConexao, DIR_DADOS, perfil } from './db.js';
import { membros } from './rotas/membros.js';
import { movimentacoes } from './rotas/movimentacoes.js';
import { governo } from './rotas/governo.js';
import { agenda } from './rotas/agenda.js';
import { assembleias } from './rotas/assembleias.js';
import { sistema } from './rotas/sistema.js';
import { pastoral } from './rotas/pastoral.js';
import { cadastros } from './rotas/cadastros.js';
import { importacao } from './rotas/importacao.js';
import { documentos } from './rotas/documentos.js';
import { correspondencias } from './rotas/correspondencias.js';
import { atas } from './rotas/atas.js';
import { funcoes } from './rotas/funcoes.js';
import { visitacao } from './rotas/visitacao.js';
import { comunicacao } from './rotas/comunicacao.js';
import { relatorioAnual } from './rotas/relatorio.js';
import { ebd } from './rotas/ebd.js';
import { atividades } from './rotas/atividades.js';
import { estatisticas } from './rotas/estatisticas.js';
import { areas } from './rotas/areas.js';
import { tesouraria } from './rotas/tesouraria.js';
import { gabinete } from './rotas/gabinete.js';
import { rotasNuvem } from './rotas/nuvem.js';
import { nuvem } from './nuvem/instancia.js';
import { registrarErro } from './registro.js';
import { marcarAlteracao, backupExternoAoFechar } from './protecao.js';

export { fecharConexao, DIR_DADOS, perfil };
export { configurarNuvem } from './nuvem/instancia.js';

/** Ao sair: termina o envio pendente para a nuvem (com limite de tempo) antes de fechar. */
export async function encerrarNuvem(limiteMs) {
  try {
    await nuvem().sincronia.encerrar(limiteMs);
  } catch (e) {
    registrarErro('Nuvem ao encerrar', e);
  }
}
export { configurarRegistro, registrar, registrarErro, lerRegistro, limparRegistro, caminhoRegistro } from './registro.js';

/** Ao sair do aplicativo: cópia externa (se houve alteração) e grava/fecha a igreja. */
export function encerrar() {
  try {
    backupExternoAoFechar();
  } catch (e) {
    registrarErro('Backup externo ao fechar', e);
  }
  fecharConexao();
}

let app = null;

function criarApp() {
  const a = express();
  a.disable('x-powered-by');
  a.use(json({ limit: '5mb' }));
  a.use('/api/membros', membros);
  a.use('/api/movimentacoes', movimentacoes);
  a.use('/api/governo', governo);
  a.use('/api/agenda', agenda);
  a.use('/api/assembleias', assembleias);
  a.use('/api/sistema', sistema);
  a.use('/api/pastoral', pastoral);
  a.use('/api/cadastros', cadastros);
  a.use('/api/importacao', importacao);
  a.use('/api/documentos', documentos);
  a.use('/api/atas', atas);
  a.use('/api/correspondencias', correspondencias);
  a.use('/api/funcoes', funcoes);
  a.use('/api/visitacao', visitacao);
  a.use('/api/comunicacao', comunicacao);
  a.use('/api/relatorio-anual', relatorioAnual);
  a.use('/api/ebd', ebd);
  a.use('/api/atividades', atividades);
  a.use('/api/estatisticas', estatisticas);
  a.use('/api/areas', areas);
  a.use('/api/tesouraria', tesouraria);
  a.use('/api/gabinete', gabinete);
  a.use('/api/nuvem', rotasNuvem);
  a.use((_req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));
  // eslint-disable-next-line no-unused-vars
  a.use((err, req, res, _next) => {
    const status = err.status || (err.type === 'entity.too.large' ? 413 : 500);
    // Falta de internet (503) e recusas da nuvem têm status próprio: não são erros internos.
    const interno = status >= 500 && !err.status;
    if (interno) {
      console.error(err);
      // Só o método e o caminho (sem parâmetros nem corpo): nada de dados de membros no registro.
      registrarErro('Erro interno ao atender pedido', err, { rota: `${req.method} ${req.path.replace(/\/\d+(?=\/|$)/g, '/:id')}` });
    }
    const msg = interno ? `Erro interno: ${err.message}` : err.message;
    res.status(status).json({
      erro: msg,
      ...(err.codigo ? { codigo: err.codigo } : {}),
      ...(err.avisos ? { avisos: err.avisos } : {}),
      ...(err.podeSubstituir ? { podeSubstituir: true } : {}),
    });
  });
  return a;
}

export function inicializar() {
  iniciar(); // só prepara as pastas: a igreja é escolhida (e destravada) na tela inicial
  app = criarApp();
}

/**
 * Atende um pedido da interface, em memória.
 * @param {{ metodo: string, url: string, corpo?: unknown, binario?: Uint8Array, cabecalhos?: Record<string,string> }} p
 * @returns {Promise<{ status: number, corpo: unknown, binario?: Buffer, arquivo?: string }>}
 */
export async function atender({ metodo = 'GET', url, corpo, binario, cabecalhos = {} }) {
  if (!app) inicializar();
  if (typeof url !== 'string' || !url.startsWith('/')) return { status: 400, corpo: { erro: 'Pedido inválido.' } };
  const opcoes = { method: metodo, url: `/api${url}`, headers: { ...cabecalhos } };
  if (binario) {
    opcoes.payload = Buffer.from(binario);
    opcoes.headers['content-type'] = 'application/octet-stream';
  } else if (corpo !== undefined && metodo !== 'GET') {
    opcoes.payload = corpo;
  }
  const r = await inject(app, opcoes);

  // Toda alteração bem-sucedida é gravada, cifrada, no arquivo da igreja.
  // (Pedidos que não mudam o banco — nuvem, destravar/fechar áreas, gerar planilhas — não regravam o arquivo.)
  const semGravar = /^\/(nuvem\/|areas\/[^/]+\/(abrir|fechar)$|relatorio-anual\/(planilha$|modelos\/)|gabinete\/relatorio\/planilha$)/.test(url);
  if (metodo !== 'GET' && r.statusCode < 400 && !semGravar) {
    try {
      persistir();
      marcarAlteracao();
    } catch (e) {
      console.error('Falha ao gravar:', e);
      registrarErro('Falha ao gravar a igreja', e);
      return { status: 500, corpo: { erro: `Os dados foram alterados mas não puderam ser gravados: ${e.message}` } };
    }
  }

  // Alteração gravada: a nuvem envia depois de alguns segundos sem novas alterações.
  if (metodo !== 'GET' && r.statusCode < 400 && !/\/planilha$|^\/relatorio-anual\/modelos\//.test(url)) {
    try {
      nuvem().sincronia.alterado(perfil(), url);
    } catch (e) {
      registrarErro('Nuvem: marcar alteração', e);
    }
  }

  // Igreja aberta: confere a nuvem (versão mais nova de outro computador, presença, cadastros).
  if (url === '/sistema/perfis/ativar' && r.statusCode < 400 && perfil()) {
    try {
      await nuvem().sincronia.aoAbrir(perfil());
    } catch (e) {
      registrarErro('Nuvem ao abrir a igreja', e);
    }
  }

  const disposicao = r.headers['content-disposition'];
  if (disposicao) {
    let arquivo = /filename="([^"]+)"/.exec(disposicao)?.[1] ?? 'arquivo';
    try {
      arquivo = decodeURIComponent(arquivo);
    } catch {
      /* nome já legível */
    }
    return { status: r.statusCode, corpo: null, binario: r.rawPayload, arquivo };
  }
  let dados = null;
  if (r.payload) {
    try {
      dados = JSON.parse(r.payload);
    } catch {
      dados = r.payload;
    }
  }
  return { status: r.statusCode, corpo: dados };
}
