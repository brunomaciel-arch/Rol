// Roda os testes com o Node embutido no Electron (o mesmo que o aplicativo usa: node:sqlite completo).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import electron from 'electron';

const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
delete env.NODE_OPTIONS; // opções do Node do sistema que o Electron não aceita
const p = spawn(electron, ['--disable-warning=ExperimentalWarning', '--test', ...fs.readdirSync('tests').filter((f) => f.endsWith('.test.js')).map((f) => `tests/${f}`)], { stdio: 'inherit', env });
p.on('exit', (codigo) => process.exit(codigo ?? 1));
