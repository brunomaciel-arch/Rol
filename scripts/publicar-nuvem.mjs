// Publica no Firebase (projeto de config/nuvem.json) as regras de segurança do Firestore, os
// índices e a página do formulário de cadastro online.
//
//   npm run nuvem:publicar
//
// Precisa do Firebase CLI logado na conta dona do projeto (a primeira vez: npx firebase-tools login).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { lerArquivos } from '../server/nuvem/config.js';
import { gerarFormularioHospedado } from '../server/formulario/gerar.js';

const cfg = lerArquivos();
if (!cfg.projectId || !cfg.apiKey) {
  console.error('Faltam as chaves. Rode antes: npm run chaves (veja docs/FIREBASE.md, passo 7).');
  process.exit(1);
}
const destino = path.join('hosting', 'public', 'cadastro');
fs.mkdirSync(destino, { recursive: true });
fs.writeFileSync(path.join(destino, 'index.html'), gerarFormularioHospedado(cfg));
console.log(`Formulário gerado em ${destino}/index.html`);

const r = spawnSync('npx', ['--yes', 'firebase-tools@14', 'deploy', '--only', 'firestore,hosting', '--project', cfg.projectId], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
