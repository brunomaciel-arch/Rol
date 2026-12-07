// npm run seed — cria a igreja de demonstração (dados fictícios) na pasta de dados do aplicativo.
// Roda com o Node embutido no Electron, o mesmo que o aplicativo usa para cifrar os dados.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const r = spawnSync(electron, [path.join(raiz, 'server', 'seed.js')], {
  cwd: raiz,
  stdio: 'inherit',
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
});
process.exit(r.status ?? 1);
