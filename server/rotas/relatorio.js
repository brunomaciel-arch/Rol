// Relatório anual ao Presbitério (CI art. 68): respostas, anexos de congregação, modelos em branco
// da IPB guardados neste computador, Excel preenchido e páginas para o PDF.

import { Router, raw } from 'express';
import { erro } from '../db.js';
import { acrescentarAnexo, relatorio, respostas, salvar, salvarAnexo } from '../relatorio.js';
import { estadoModelos, guardarModelo, preencher, removerModelo } from '../ipb/modelos.js';

export const relatorioAnual = Router();

export const anoValido = (a) => {
  const n = Number(a);
  const atual = new Date().getFullYear();
  if (!Number.isInteger(n) || n < 1900 || n > atual) throw erro(400, 'Ano inválido.');
  return n;
};

export function enviarPlanilha(res, nome, buffer) {
  res.setHeader('content-disposition', `attachment; filename="${encodeURIComponent(`${nome.replace(/[^\p{L}\p{N} ._-]/gu, '')}.xlsx`)}"`);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
}

relatorioAnual.get('/modelos', (_req, res) => res.json(estadoModelos()));
relatorioAnual.put('/modelos/:tipo', raw({ type: () => true, limit: '20mb' }), (req, res) => res.json(guardarModelo(req.params.tipo, req.body)));
relatorioAnual.delete('/modelos/:tipo', (req, res) => res.json(removerModelo(req.params.tipo)));

/** Um arquivo por comunidade: o da igreja ou, com `anexo`, o de uma das suas congregações. */
function comunidade(ano, anexo) {
  const r = relatorio(ano);
  const chave = typeof anexo === 'string' && anexo ? anexo : null;
  const abas = respostas(r, chave);
  const nome = chave ? r.anexos.find((a) => a.chave === chave).nome.replace(/^congregação\s+/i, '') : null;
  return {
    titulo: chave ? `Relatório da congregação ${nome} ${ano}` : `Relatório da igreja ${ano}`,
    arquivo: chave ? `Relatorio da congregacao ${nome} ${ano}` : `Relatorio da igreja ${ano}`,
    planilha: preencher('igreja', ano, abas),
  };
}

relatorioAnual.post('/planilha', (req, res) => {
  const c = comunidade(anoValido(req.body.ano), req.body.anexo);
  enviarPlanilha(res, c.arquivo, c.planilha.arquivo());
});

/** Páginas para impressão/PDF. */
relatorioAnual.get('/:ano/paginas', (req, res) => {
  const c = comunidade(anoValido(req.params.ano), req.query.congregacao);
  res.json({ titulo: c.titulo, arquivo: c.arquivo, paginas: c.planilha.paginas() });
});

relatorioAnual.get('/:ano', (req, res) => res.json(relatorio(anoValido(req.params.ano))));

relatorioAnual.put('/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  if (!req.body || typeof req.body.valores !== 'object') throw erro(400, 'Nada para salvar.');
  salvar(ano, req.body.valores);
  for (const [chave, valores] of Object.entries(req.body.anexos ?? {})) salvarAnexo(ano, chave, { valores });
  res.json(relatorio(ano));
});

relatorioAnual.post('/:ano/anexos', (req, res) => {
  const ano = anoValido(req.params.ano);
  const chave = acrescentarAnexo(ano, req.body.nome);
  res.status(201).json({ chave, relatorio: relatorio(ano) });
});

relatorioAnual.delete('/:ano/anexos/:chave', (req, res) => {
  const ano = anoValido(req.params.ano);
  salvarAnexo(ano, req.params.chave, { oculta: true });
  res.json(relatorio(ano));
});
