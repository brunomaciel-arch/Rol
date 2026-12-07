import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { ProvedorApp, ProvedorToast } from './lib/contexto';
import { Layout } from './components/Layout';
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
import { Vazio } from './components/ui';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProvedorToast>
      <ProvedorApp>
        <BrowserRouter>
          <Routes>
            <Route index element={<Inicio />} />
            <Route element={<Layout />}>
              <Route path="painel" element={<Painel />} />
              <Route path="pastoral" element={<Pastoral />} />
              <Route path="rol" element={<Rol />} />
              <Route path="membros/:id" element={<Ficha />} />
              <Route path="cadastros" element={<Cadastros />} />
              <Route path="movimentacoes" element={<Movimentacoes />} />
              <Route path="governo" element={<Governo />} />
              <Route path="aniversarios" element={<Aniversarios />} />
              <Route path="assembleias" element={<Assembleias />} />
              <Route path="configuracoes" element={<Configuracoes />} />
              <Route path="*" element={<Vazio titulo="Página não encontrada" />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ProvedorApp>
    </ProvedorToast>
  </StrictMode>,
);
