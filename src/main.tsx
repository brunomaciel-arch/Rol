import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { ProvedorApp, ProvedorToast } from './lib/contexto';
import { relatarErro } from './lib/api';
import { Layout } from './components/Layout';
import { LimiteDeErro } from './components/Falha';
import { Painel } from './paginas/Painel';
import { Rol } from './paginas/Rol';
import { Cadastros } from './paginas/Cadastros';
import { Ficha } from './paginas/Ficha';
import { Movimentacoes } from './paginas/Movimentacoes';
import { Governo } from './paginas/Governo';
import { Aniversarios } from './paginas/Aniversarios';
import { Assembleias } from './paginas/Assembleias';
import { Configuracoes } from './paginas/Configuracoes';
import { Inicio } from './paginas/Inicio';
import { Pastoral } from './paginas/Pastoral';
import { Importar } from './paginas/Importar';
import { Documentos } from './paginas/Documentos';
import { Atas } from './paginas/Atas';
import { EditorAta } from './paginas/EditorAta';
import { Funcoes } from './paginas/Funcoes';
import { ImprimirAta, ImprimirDocumento, ImprimirLivro, ImprimirTermo } from './paginas/Imprimir';
import { ImprimirComunicacao, ImprimirRelatorioAnual, ImprimirVisitas } from './paginas/ImprimirListas';
import { Comunicacao } from './paginas/Comunicacao';
import { RelatorioAnual } from './paginas/RelatorioAnual';
import { Vazio } from './components/ui';

// Erros não tratados da interface vão para o registro local (sem dados de membros).
window.addEventListener('error', (e) => relatarErro('Interface', e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => {
  // Erros esperados da API (validação, senha incorreta…) não são falhas do programa.
  const r = e.reason as { status?: number } | undefined;
  if (r && typeof r.status === 'number' && r.status > 0 && r.status < 500) return;
  relatarErro('Interface (promessa)', e.reason);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteDeErro>
      <ProvedorToast>
        <ProvedorApp>
          <BrowserRouter>
            <Routes>
              <Route index element={<Inicio />} />
              <Route path="imprimir">
                <Route path="documento/:id" element={<ImprimirDocumento />} />
                <Route path="ata/:id" element={<ImprimirAta />} />
                <Route path="livro/:id" element={<ImprimirLivro />} />
                <Route path="termo/:id/:qual" element={<ImprimirTermo />} />
                <Route path="visitas" element={<ImprimirVisitas />} />
                <Route path="comunicacao" element={<ImprimirComunicacao />} />
                <Route path="relatorio-anual/:ano" element={<ImprimirRelatorioAnual />} />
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
                <Route path="documentos" element={<Documentos />} />
                <Route path="funcoes" element={<Funcoes />} />
                <Route path="comunicacao" element={<Comunicacao />} />
                <Route path="relatorio-anual" element={<RelatorioAnual />} />
                <Route path="aniversarios" element={<Aniversarios />} />
                <Route path="assembleias" element={<Assembleias />} />
                <Route path="configuracoes" element={<Configuracoes />} />
                <Route path="*" element={<Vazio titulo="Página não encontrada" />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </ProvedorApp>
      </ProvedorToast>
    </LimiteDeErro>
  </StrictMode>,
);
