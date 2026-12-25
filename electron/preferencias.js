// Preferências do aplicativo (não de uma igreja): ficam em …/Rol/preferencias.json.
// Nada aqui é dado de membro — só opções do programa.

import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const PADRAO = { atualizacaoAutomatica: true, tema: 'padrao' };

const arquivo = () => path.join(app.getPath('userData'), 'preferencias.json');

export function lerPreferencias() {
  try {
    return { ...PADRAO, ...JSON.parse(fs.readFileSync(arquivo(), 'utf8')) };
  } catch {
    return { ...PADRAO };
  }
}

export function salvarPreferencias(mudancas) {
  const novas = { ...lerPreferencias(), ...mudancas };
  try {
    fs.mkdirSync(path.dirname(arquivo()), { recursive: true });
    fs.writeFileSync(arquivo(), JSON.stringify(novas, null, 2), 'utf8');
  } catch {
    /* sem permissão: vale só nesta sessão */
  }
  return novas;
}
