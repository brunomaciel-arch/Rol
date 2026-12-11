// Rotas da importação de membros por planilha (ver ../importacao.js).
import { Router, raw } from 'express';
import { db, transacao } from '../db.js';
import { analisar, previa, aplicar, descartarSessao } from '../importacao.js';

export const importacao = Router();

importacao.post('/analisar', raw({ type: () => true, limit: '30mb' }), async (req, res) => {
  const nome = decodeURIComponent(req.get('x-nome-arquivo') || 'planilha');
  const planilha = req.get('x-planilha') ? decodeURIComponent(req.get('x-planilha')) : null;
  db(); // exige igreja aberta
  res.json(await analisar(req.body, nome, planilha));
});

importacao.post('/previa', (req, res) => {
  res.json(previa(db(), req.body.token, req.body.mapa, req.body.opcoes));
});

importacao.post('/aplicar', (req, res) => {
  const relatorio = transacao((c) => aplicar(c, req.body.token, req.body.mapa, req.body.opcoes));
  res.json(relatorio);
});

importacao.post('/descartar', (req, res) => {
  descartarSessao(req.body.token);
  res.json({ ok: true });
});
