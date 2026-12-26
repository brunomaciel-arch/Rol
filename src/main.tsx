import { StrictMode, Suspense, lazy, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { ProvedorApp, ProvedorToast } from './lib/contexto';
import { relatarErro } from './lib/api';
import { iniciarTema } from './lib/tema';
import { Layout } from './components/Layout';
import { LimiteDeErro } from './components/Falha';
import { Inicio } from './paginas/Inicio';
import { Painel } from './paginas/Painel';
import { Carregando, Vazio } from './components/ui';

// Telas carregadas sob demanda: o aplicativo abre mais rápido e cada área só é lida quando usada.
function sobDemanda<M extends Record<string, unknown>>(carregar: () => Promise<M>, nome: keyof M) {
  return lazy(() => carregar().then((m) => ({ default: m[nome] as ComponentType })));
}
const Rol = sobDemanda(() => import('./paginas/Rol'), 'Rol');
const Cadastros = sobDemanda(() => import('./paginas/Cadastros'), 'Cadastros');
const Ficha = sobDemanda(() => import('./paginas/Ficha'), 'Ficha');
const Movimentacoes = sobDemanda(() => import('./paginas/Movimentacoes'), 'Movimentacoes');
const Governo = sobDemanda(() => import('./paginas/Governo'), 'Governo');
const Aniversarios = sobDemanda(() => import('./paginas/Aniversarios'), 'Aniversarios');
const Assembleias = sobDemanda(() => import('./paginas/Assembleias'), 'Assembleias');
const Configuracoes = sobDemanda(() => import('./paginas/Configuracoes'), 'Configuracoes');
const Pastoral = sobDemanda(() => import('./paginas/Pastoral'), 'Pastoral');
const Importar = sobDemanda(() => import('./paginas/Importar'), 'Importar');
const Documentos = sobDemanda(() => import('./paginas/Documentos'), 'Documentos');
const Atas = sobDemanda(() => import('./paginas/Atas'), 'Atas');
const EditorAta = sobDemanda(() => import('./paginas/EditorAta'), 'EditorAta');
const Funcoes = sobDemanda(() => import('./paginas/Funcoes'), 'Funcoes');
const Comunicacao = sobDemanda(() => import('./paginas/Comunicacao'), 'Comunicacao');
const RelatorioAnual = sobDemanda(() => import('./paginas/RelatorioAnual'), 'RelatorioAnual');
const Ebd = sobDemanda(() => import('./paginas/Ebd'), 'Ebd');
const Atividades = sobDemanda(() => import('./paginas/Atividades'), 'Atividades');
const Estatisticas = sobDemanda(() => import('./paginas/Estatisticas'), 'Estatisticas');
const ImprimirEstatisticas = sobDemanda(() => import('./paginas/ImprimirEstatisticas'), 'ImprimirEstatisticas');
const Tesouraria = sobDemanda(() => import('./paginas/Tesouraria'), 'Tesouraria');
const Oficios = sobDemanda(() => import('./paginas/Oficios'), 'Oficios');
const EditorOficio = sobDemanda(() => import('./paginas/EditorOficio'), 'EditorOficio');
const ImprimirOficio = sobDemanda(() => import('./paginas/ImprimirOficio'), 'ImprimirOficio');
const ImprimirDocumento = sobDemanda(() => import('./paginas/Imprimir'), 'ImprimirDocumento');
const ImprimirAta = sobDemanda(() => import('./paginas/Imprimir'), 'ImprimirAta');
const ImprimirLivro = sobDemanda(() => import('./paginas/Imprimir'), 'ImprimirLivro');
const ImprimirTermo = sobDemanda(() => import('./paginas/Imprimir'), 'ImprimirTermo');
const ImprimirVisitas = sobDemanda(() => import('./paginas/ImprimirListas'), 'ImprimirVisitas');
const ImprimirComunicacao = sobDemanda(() => import('./paginas/ImprimirListas'), 'ImprimirComunicacao');
const ImprimirRelatorioAnual = sobDemanda(() => import('./paginas/ImprimirRelatorios'), 'ImprimirRelatorioAnual');
const ImprimirRelatorioMinistro = sobDemanda(() => import('./paginas/ImprimirRelatorios'), 'ImprimirRelatorioMinistro');
const ImprimirBalancete = sobDemanda(() => import('./paginas/ImprimirTesouraria'), 'ImprimirBalancete');
const ImprimirTesourariaAnual = sobDemanda(() => import('./paginas/ImprimirTesouraria'), 'ImprimirTesourariaAnual');
const ImprimirContribuicoes = sobDemanda(() => import('./paginas/ImprimirTesouraria'), 'ImprimirContribuicoes');

// Erros não tratados da interface vão para o registro local (sem dados de membros).
window.addEventListener('error', (e) => relatarErro('Interface', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => {
  // Erros esperados da API (validação, senha incorreta…) não são falhas do programa.
  const r = e.reason as { status?: number } | undefined;
  if (r && typeof r.status === 'number' && r.status > 0 && r.status < 500) return;
  relatarErro('Interface (promessa)', e.reason);
});

iniciarTema();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteDeErro>
      <ProvedorToast>
        <ProvedorApp>
          <BrowserRouter>
            <Suspense fallback={<Carregando />}>
              <Routes>
                <Route index element={<Inicio />} />
                <Route path="imprimir">
                  <Route path="oficio/:id" element={<ImprimirOficio />} />
                  <Route path="documento/:id" element={<ImprimirDocumento />} />
                  <Route path="ata/:id" element={<ImprimirAta />} />
                  <Route path="livro/:id" element={<ImprimirLivro />} />
                  <Route path="termo/:id/:qual" element={<ImprimirTermo />} />
                  <Route path="visitas" element={<ImprimirVisitas />} />
                  <Route path="comunicacao" element={<ImprimirComunicacao />} />
                  <Route path="relatorio-anual/:ano" element={<ImprimirRelatorioAnual />} />
                  <Route path="relatorio-ministro/:ano" element={<ImprimirRelatorioMinistro />} />
                  <Route path="estatisticas/:ano" element={<ImprimirEstatisticas />} />
                  <Route path="balancete/:mes" element={<ImprimirBalancete />} />
                  <Route path="tesouraria-anual/:ano" element={<ImprimirTesourariaAnual />} />
                  <Route path="contribuicoes/:ano/:pessoa" element={<ImprimirContribuicoes />} />
                </Route>
                <Route element={<Layout />}>
                  <Route path="painel" element={<Painel />} />
                  <Route path="pastoral" element={<Pastoral />} />
                  <Route path="rol" element={<Rol />} />
                  <Route path="rol/importar" element={<Importar />} />
                  <Route path="membros/:id" element={<Ficha />} />
                  <Route path="cadastros" element={<Cadastros />} />
                  <Route path="movimentacoes" element={<Movimentacoes />} />
                  <Route path="governo" element={<Governo />} />
                  <Route path="atas" element={<Atas />} />
                  <Route path="atas/:id" element={<EditorAta />} />
                  <Route path="oficios" element={<Oficios />} />
                  <Route path="oficios/:id" element={<EditorOficio />} />
                  <Route path="documentos" element={<Documentos />} />
                  <Route path="funcoes" element={<Funcoes />} />
                  <Route path="comunicacao" element={<Comunicacao />} />
                  <Route path="relatorio-anual" element={<RelatorioAnual />} />
                  <Route path="ebd" element={<Ebd />} />
                  <Route path="atividades" element={<Atividades />} />
                  <Route path="estatisticas" element={<Estatisticas />} />
                  <Route path="tesouraria" element={<Tesouraria />} />
                  <Route path="aniversarios" element={<Aniversarios />} />
                  <Route path="assembleias" element={<Assembleias />} />
                  <Route path="configuracoes" element={<Configuracoes />} />
                  <Route path="*" element={<Vazio titulo="Página não encontrada" />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </ProvedorApp>
      </ProvedorToast>
    </LimiteDeErro>
  </StrictMode>,
);
