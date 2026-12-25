// Grava config/chaves.json — as chaves que NÃO ficam no repositório (o arquivo está no .gitignore).
//
//   npm run chaves                 pergunta os valores (no seu computador)
//   npm run chaves -- --ambiente   lê ROL_FIREBASE_API_KEY e ROL_GOOGLE_CLIENT_SECRET (GitHub Actions)
//   npm run chaves -- --conferir   só confere se as variáveis existem, sem gravar
//
// Na versão publicada, as chaves vêm dos Secrets do repositório (Settings → Secrets and
// variables → Actions) e entram no pacote durante o build. Nenhum valor é mostrado na tela.

import fs from 'node:fs';
import readline from 'node:readline/promises';

const ARQUIVO = 'config/chaves.json';
const CAMPOS = [
  { nome: 'apiKey', ambiente: 'ROL_FIREBASE_API_KEY', rotulo: 'Chave de API do Firebase (começa com AIza)', forma: /^AIza[\w-]{35}$/ },
  { nome: 'googleClientSecret', ambiente: 'ROL_GOOGLE_CLIENT_SECRET', rotulo: 'Chave secreta do cliente Google (começa com GOCSPX-)', forma: /^GOCSPX-[\w-]{20,}$/ },
];

const opcao = process.argv[2];
const valores = {};
if (opcao === '--ambiente' || opcao === '--conferir') {
  for (const c of CAMPOS) valores[c.nome] = (process.env[c.ambiente] || '').trim();
} else {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  for (const c of CAMPOS) valores[c.nome] = (await rl.question(`${c.rotulo}: `)).trim();
  rl.close();
}

const ruins = CAMPOS.filter((c) => !c.forma.test(valores[c.nome]));
if (ruins.length) {
  for (const c of ruins) console.error(`${valores[c.nome] ? 'Formato inesperado' : 'Faltando'}: ${c.ambiente} — ${c.rotulo}.`);
  console.error('Veja docs/FIREBASE.md, passo 7.');
  process.exit(1);
}
if (opcao === '--conferir') {
  console.log('As duas chaves estão configuradas.');
} else {
  fs.writeFileSync(ARQUIVO, `${JSON.stringify(valores, null, 2)}\n`, { mode: 0o600 });
  console.log(`Chaves gravadas em ${ARQUIVO} (fora do Git).`);
}
