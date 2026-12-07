// Pasta de dados do aplicativo — a mesma que o Electron usa em app.getPath('userData'),
// para que o aplicativo, o modo de desenvolvimento e o script de demonstração (npm run seed)
// trabalhem sempre sobre os mesmos arquivos.
//
//   Windows: %APPDATA%\Rol\dados
//   macOS:   ~/Library/Application Support/Rol/dados
//   Linux:   ~/.config/Rol/dados
//
// Versões anteriores se chamavam "Secretaria IPB": a pasta antiga é trazida automaticamente.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const NOME_APP = 'Rol';
const NOME_ANTIGO = 'Secretaria IPB';

/** Pasta definida pelo usuário (ROL_DADOS; SECRETARIA_DADOS ainda é aceita). */
export const pastaDefinida = () => process.env.ROL_DADOS || process.env.SECRETARIA_DADOS || null;

export function pastaBaseSistema() {
  const casa = os.homedir();
  if (process.platform === 'win32') return process.env.APPDATA || path.join(casa, 'AppData', 'Roaming');
  if (process.platform === 'darwin') return path.join(casa, 'Library', 'Application Support');
  return process.env.XDG_CONFIG_HOME || path.join(casa, '.config');
}

/** Move os dados da pasta antiga ("Secretaria IPB") para a nova ("Rol"), uma única vez. */
export function migrarPastaAntiga(base = pastaBaseSistema()) {
  const nova = path.join(base, NOME_APP, 'dados');
  const antiga = path.join(base, NOME_ANTIGO, 'dados');
  if (fs.existsSync(nova) || !fs.existsSync(antiga)) return false;
  fs.mkdirSync(path.dirname(nova), { recursive: true });
  try {
    fs.renameSync(antiga, nova);
  } catch {
    fs.cpSync(antiga, nova, { recursive: true }); // outro disco/permissão: copia e mantém a antiga
  }
  return true;
}

export function pastaDadosPadrao() {
  const definida = pastaDefinida();
  if (definida) return path.resolve(definida);
  migrarPastaAntiga();
  return path.join(pastaBaseSistema(), NOME_APP, 'dados');
}
