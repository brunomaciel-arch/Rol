// Temas de cor: nomes aceitos e contraste do texto (WCAG AA) em cada um.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEMAS, temaValido } from '../electron/temas.js';

const css = fs.readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const coresDe = (t) => {
  const bloco = new RegExp(`\\[data-tema='${t}'\\] \\{([^}]+)\\}`).exec(css)?.[1] ?? '';
  return Object.fromEntries([...bloco.matchAll(/--(?:color-)?([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
};
const luz = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('temas: só os nomes conhecidos valem; o fundo da janela é o do tema', () => {
  assert.deepEqual(Object.keys(TEMAS), ['padrao', 'verde', 'azul']);
  for (const x of [undefined, null, '', 'rosa', 'toString', '__proto__', {}]) assert.equal(temaValido(x), 'padrao');
  for (const t of Object.keys(TEMAS)) assert.equal(coresDe(t)['carvao-900'], TEMAS[t]);
});

test('temas: as mesmas cores em todos e texto com contraste de 4,5:1 ou mais', () => {
  const nomes = Object.keys(coresDe('padrao'));
  for (const t of Object.keys(TEMAS)) {
    const c = coresDe(t);
    for (const n of nomes) assert.ok(c[n], `${t}: falta ${n}`);
    for (const texto of ['chumbo-500', 'chumbo-400', 'chumbo-300', 'chumbo-200', 'ouro-300', 'ouro-400', 'ouro-500'])
      for (const fundo of ['carvao-900', 'carvao-850', 'carvao-800', 'carvao-750']) assert.ok(contraste(c[texto], c[fundo]) >= 4.5, `${t}: ${texto} sobre ${fundo}`);
    assert.ok(contraste(c['carvao-950'], c['ouro-500']) >= 4.5, `${t}: texto do botão`);
  }
});
