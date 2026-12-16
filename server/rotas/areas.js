// Senha das áreas protegidas (tesouraria e gabinete pastoral): criar no primeiro acesso, abrir,
// fechar, trocar e recuperar.

import { Router } from 'express';
import { estadoArea, criarArea, abrirArea, fecharArea, redefinirSenha, trocarSenha, novaRecuperacao } from '../areas.js';

export const areas = Router();

const texto = (v) => (typeof v === 'string' ? v : '');

areas.get('/:area', (req, res) => res.json(estadoArea(req.params.area)));

/** Primeiro acesso: define a senha. A chave de recuperação volta UMA vez. */
areas.post('/:area/criar', (req, res) => {
  const { recuperacao } = criarArea(req.params.area, texto(req.body.senha));
  res.status(201).json({ ...estadoArea(req.params.area), recuperacao });
});

areas.post('/:area/abrir', (req, res) => {
  abrirArea(req.params.area, texto(req.body.senha));
  res.json(estadoArea(req.params.area));
});

areas.post('/:area/fechar', (req, res) => {
  fecharArea(req.params.area);
  res.json(estadoArea(req.params.area));
});

/** Esqueci a senha: chave de recuperação + senha nova. */
areas.post('/:area/redefinir', (req, res) => {
  redefinirSenha(req.params.area, texto(req.body.recuperacao), texto(req.body.senha));
  res.json(estadoArea(req.params.area));
});

areas.post('/:area/trocar', (req, res) => {
  trocarSenha(req.params.area, texto(req.body.atual), texto(req.body.nova));
  res.json(estadoArea(req.params.area));
});

areas.post('/:area/recuperacao', (req, res) => {
  const { recuperacao } = novaRecuperacao(req.params.area);
  res.json({ ...estadoArea(req.params.area), recuperacao });
});
