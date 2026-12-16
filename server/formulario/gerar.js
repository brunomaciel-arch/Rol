// Monta o formulário de cadastro: um único .html, sem dependências externas.
//  • gerarFormulario(config): o arquivo avulso, com a igreja embutida (nome, chave pública…).
//    Se config.nuvem vier preenchido, o formulário envia o cadastro (cifrado) direto para a
//    caixa de entrada da igreja na nuvem; sem internet, cai na entrega por arquivo.
//  • gerarFormularioHospedado({ projectId, apiKey }): a página publicada no Firebase Hosting —
//    a igreja vem do link (…/cadastro/#identificador).

import fs from 'node:fs';

const MODELO = new URL('./modelo.html', import.meta.url);
const FIRESTORE = 'https://firestore.googleapis.com';

/** JSON seguro dentro de <script>: nada de "</script>" nem "<!--". */
const jsonSeguro = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);

function montar({ config = null, hospedado = null, titulo }) {
  const html = fs.readFileSync(MODELO, 'utf8');
  const conectar = config?.nuvem || hospedado ? FIRESTORE : "'none'";
  return html
    .replace('/*__CONFIG__*/null', jsonSeguro(config))
    .replace('/*__HOSPEDADO__*/null', jsonSeguro(hospedado))
    .replace('__CONECTAR__', conectar)
    .replaceAll('__TITULO__', String(titulo || 'Igreja').replace(/[<>&"]/g, ''));
}

export function gerarFormulario(config) {
  return montar({ config, titulo: config.igrejaNome });
}

export function gerarFormularioHospedado({ projectId, apiKey }) {
  if (!/^[a-z0-9-]{4,40}$/.test(projectId || '') || !apiKey) throw new Error('Configuração do Firebase incompleta (config/nuvem.json).');
  return montar({ hospedado: { projectId, apiKey }, titulo: 'Igreja' });
}
