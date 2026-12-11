// Relatório anual ao Presbitério (CI art. 68): estatística e relatório do Conselho no modelo da IPB.

import { Router } from 'express';
import { erro } from '../db.js';
import { relatorio, salvar } from '../relatorio.js';

export const relatorioAnual = Router();

const anoValido = (a) => {
  const n = Number(a);
  const atual = new Date().getFullYear();
  if (!Number.isInteger(n) || n < 1900 || n > atual) throw erro(400, 'Ano inválido.');
  return n;
};

relatorioAnual.get('/:ano', (req, res) => res.json(relatorio(anoValido(req.params.ano))));

relatorioAnual.put('/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  if (!req.body || typeof req.body.valores !== 'object') throw erro(400, 'Nada para salvar.');
  salvar(ano, req.body.valores);
  res.json(relatorio(ano));
});
