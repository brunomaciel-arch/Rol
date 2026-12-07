// Monta o formulário avulso: um único .html, sem dependências externas, com a configuração
// (nome da igreja, chave pública, link de envio opcional) embutida.

import fs from 'node:fs';

const MODELO = new URL('./modelo.html', import.meta.url);

export function gerarFormulario(config) {
  const html = fs.readFileSync(MODELO, 'utf8');
  // JSON seguro dentro de <script>: nada de "</script>" nem "<!--".
  const json = JSON.stringify(config).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
  const titulo = String(config.igrejaNome || 'Igreja').replace(/[<>&"]/g, '');
  return html.replace('/*__CONFIG__*/null', json).replaceAll('__TITULO__', titulo);
}
