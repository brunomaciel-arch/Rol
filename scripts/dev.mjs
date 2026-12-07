// npm run dev — abre o Rol como aplicativo Electron em modo de desenvolvimento.
//
// Nenhum servidor web é iniciado. O Vite apenas recompila a interface em dist/ a cada
// alteração em src/ (a janela recarrega sozinha); alterações em server/ ou electron/
// reiniciam o aplicativo. Fechar a janela encerra tudo.
//
// Argumentos extras são repassados ao Electron: npm run dev -- --no-sandbox

import { build } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let app = null;
let reiniciando = false;

// Compilação contínua da interface (sem servidor).
const observador = await build({
  root: raiz,
  configFile: path.join(raiz, 'vite.config.ts'),
  logLevel: 'warn',
  build: {
    // Só o código da interface dispara recompilação; a saída (dist/) e os dados nunca.
    watch: { include: ['src/**', 'index.html'], exclude: ['dist/**', 'node_modules/**', 'release/**', 'dados/**'] },
    emptyOutDir: false,
    minify: false,
    sourcemap: 'inline',
  },
});
await new Promise((ok) => {
  observador.on('event', (e) => {
    if (e.code === 'END') {
      console.log(app ? '  ↻ Interface recompilada (src/ alterado).' : '  ✦ Interface compilada.');
      ok();
    }
    if (e.code === 'ERROR') console.error(e.error);
  });
});


function abrirApp() {
  console.log('  ✦ Abrindo o aplicativo…');
  app = spawn(electron, ['.', '--dev', ...process.argv.slice(2)], { cwd: raiz, stdio: 'inherit' });
  app.on('exit', () => {
    if (reiniciando) {
      reiniciando = false;
      abrirApp();
      return;
    }
    encerrar(); // janela fechada pelo usuário
  });
}

let espera = null;
function aoMudar(_evento, arquivo) {
  if (!arquivo || !/\.(js|cjs|sql)$/.test(arquivo)) return;
  clearTimeout(espera);
  espera = setTimeout(() => {
    console.log(`  ↻ ${arquivo} alterado — reiniciando o aplicativo…`);
    reiniciando = true;
    app?.kill();
  }, 250);
}
for (const pasta of ['server', 'electron']) fs.watch(path.join(raiz, pasta), { recursive: true }, aoMudar);

async function encerrar() {
  await observador.close();
  process.exit(0);
}
process.on('SIGINT', () => {
  reiniciando = false;
  app?.kill();
  encerrar();
});

abrirApp();
