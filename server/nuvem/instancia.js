// A nuvem deste processo: conta + sincronização. O Electron configura com o cofre do sistema
// (para guardar a sessão cifrada) e com o navegador (para o login com Google); os testes
// configuram com um armazém em memória.

import path from 'node:path';
import { DIR_DADOS } from '../db.js';
import { lerConfig } from './config.js';
import { criarConta } from './conta.js';
import { Firestore } from './firestore.js';
import { criarArmazem } from './armazem.js';
import { criarSincronia } from './sincronia.js';

let atual = null;

/**
 * @param {{ cofre?: { disponivel(): boolean, cifrar(b: Buffer): Buffer, decifrar(b: Buffer): Buffer },
 *           abrirNavegador?: (url: string) => Promise<void>, aoMudar?: (estado: object) => void,
 *           conta?: object, armazem?: object, tempos?: object }} o
 */
export function configurarNuvem(o = {}) {
  atual?.sincronia.desativar();
  const dir = path.join(DIR_DADOS, 'nuvem');
  const conta = o.conta ?? criarConta({ dir, cofre: o.cofre ?? null, abrirNavegador: o.abrirNavegador ?? null });
  const armazem = o.armazem ?? criarArmazem(new Firestore(lerConfig().urls.firestore, () => conta.token()));
  const sincronia = criarSincronia({ conta, armazem, dir, aoMudar: o.aoMudar, tempos: o.tempos });
  atual = { conta, armazem, sincronia, estado: () => sincronia.estado() };
  return atual;
}

export function nuvem() {
  if (!atual) configurarNuvem();
  return atual;
}

export const nuvemAtiva = () => atual;
