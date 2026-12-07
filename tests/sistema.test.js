// Pasta de dados: a pasta da versão anterior ("Secretaria IPB") é trazida para "Rol".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { migrarPastaAntiga } from '../server/caminho-dados.js';

test('migra a pasta "Secretaria IPB" para "Rol" uma única vez', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-base-'));
  const antiga = path.join(base, 'Secretaria IPB', 'dados', 'perfis');
  fs.mkdirSync(antiga, { recursive: true });
  fs.writeFileSync(path.join(antiga, 'igreja.sipb'), 'x');
  assert.equal(migrarPastaAntiga(base), true);
  assert.ok(fs.existsSync(path.join(base, 'Rol', 'dados', 'perfis', 'igreja.sipb')));
  assert.equal(migrarPastaAntiga(base), false, 'não mexe de novo quando a pasta nova já existe');
  fs.rmSync(base, { recursive: true, force: true });
});

test('sem pasta antiga, nada acontece', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-base-'));
  assert.equal(migrarPastaAntiga(base), false);
  assert.ok(!fs.existsSync(path.join(base, 'Rol')));
  fs.rmSync(base, { recursive: true, force: true });
});
