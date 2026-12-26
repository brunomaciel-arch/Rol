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

/** Excel da IPB preenchido: { ano, anexo? } (anexo = só o de uma congregação). */
relatorioAnual.post('/planilha', (req, res) => {
  const ano = anoValido(req.body.ano);
  const r = relatorio(ano);
  const anexo = typeof req.body.anexo === 'string' ? req.body.anexo : null;
  const p = preencher('igreja', ano, respostas(r, anexo));
  const nome = anexo ? `Relatorio ${ano} - Anexo ${r.anexos.find((a) => a.chave === anexo).nome}` : r.tipo === 'igreja' ? `Relatorio da igreja ${ano}` : `Relatorio da congregacao ${ano}`;
  enviarPlanilha(res, nome, p.arquivo());
});

/** Páginas para impressão/PDF, com todos os anexos na ordem do modelo. */
relatorioAnual.get('/:ano/paginas', (req, res) => {
  const ano = anoValido(req.params.ano);
  const r = relatorio(ano);
  const partes = r.tipo === 'igreja'
    ? [[(id) => r.valores[id], null, null], ...r.anexos.map((a) => respostas(r, a.chave)), [null, null, (id) => r.valores[id]]]
    : [respostas(r)];
  res.json({ titulo: r.tipo === 'igreja' ? `Relatório da igreja ${ano}` : `Relatório da congregação ${ano}`, paginas: partes.flatMap((x) => preencher('igreja', ano, x).paginas()) });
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
