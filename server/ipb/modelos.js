// Modelos em branco dos relatórios da IPB. Cada pessoa escolhe os seus uma vez; o Rol os guarda na
// pasta de dados DESTE COMPUTADOR (não no arquivo da igreja, que vai para a nuvem) e só aceita o
// arquivo em branco: um relatório já preenchido tem dados pessoais e não pode ficar ali sem cifra.

import fs from 'node:fs';
import path from 'node:path';
import { DIR_DADOS, erro } from '../db.js';
import { lerZip } from './zip.js';
import { Modelo } from './planilha.js';
import { MODELOS } from './mapas.js';

const PASTA = path.join(DIR_DADOS, 'modelos-ipb');
const caminho = (tipo) => {
  if (!MODELOS[tipo]) throw erro(404, 'Modelo desconhecido.');
  return path.join(PASTA, `${tipo}.xlsx`);
};

export function estadoModelos() {
  return Object.fromEntries(Object.entries(MODELOS).map(([t, m]) => [t, { rotulo: m.rotulo, versao: m.versao, guardado: fs.existsSync(caminho(t)) }]));
}

const PLACEHOLDER = /^(0|00\/00\/0000|selecione|\s*)$/i;

/** Confere e guarda o modelo em branco (.xlsx, ou o .zip em que a IPB o distribui). */
export function guardarModelo(tipo, buf) {
  const destino = caminho(tipo);
  const def = MODELOS[tipo];
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw erro(400, 'Escolha o arquivo do modelo (.xlsx).');
  let m;
  try {
    const z = lerZip(buf);
    if (!z.has('xl/workbook.xml')) {
      const dentro = [...z.keys()].filter((n) => /\.xlsx$/i.test(n) && !/(^|\/)(__MACOSX|\._|~\$)/.test(n));
      if (dentro.length !== 1) throw new Error();
      buf = z.get(dentro[0]);
    }
    m = new Modelo(buf);
  } catch {
    throw erro(422, 'Este arquivo não é uma planilha do Excel (.xlsx). Escolha o modelo da IPB como foi baixado.');
  }
  let reconhecido = m.folhas.length >= def.mapas.length;
  try {
    reconhecido &&= def.marcos.every(([f, cel, texto]) => String(m.folha(f).valor(cel) ?? '').trim().startsWith(texto));
  } catch {
    reconhecido = false;
  }
  if (!reconhecido) {
    const outro = Object.keys(MODELOS).find((t) => t !== tipo && MODELOS[t].marcos.every(([f, cel, texto]) => { try { return String(m.folha(f).valor(cel) ?? '').trim().startsWith(texto); } catch { return false; } }));
    throw erro(422, outro
      ? `Este é o modelo do ${MODELOS[outro].rotulo.toLowerCase()}. Aqui entra o do ${def.rotulo.toLowerCase()}.`
      : `O Rol não reconheceu este modelo. Ele preenche o ${def.rotulo.toLowerCase()} da ${def.versao}; se a IPB publicou outra versão, o Rol precisa ser atualizado para ela.`);
  }
  // Em branco: nenhuma célula de resposta escrita e nenhuma caixa marcada.
  def.mapas.forEach((mapa, i) => {
    const f = m.folha(i);
    const { celulas } = mapa(() => null, null);
    if (Object.keys(celulas).some((c) => !def.comuns.includes(c) && !PLACEHOLDER.test(String(f.valor(c) ?? ''))) || f.temMarcaOriginal()) {
      throw erro(422, 'Este arquivo já está preenchido. Escolha o modelo em branco: um relatório preenchido tem dados pessoais e o Rol não o guarda.');
    }
  });
  fs.mkdirSync(PASTA, { recursive: true });
  fs.writeFileSync(destino, buf);
  return estadoModelos();
}

export function removerModelo(tipo) {
  fs.rmSync(caminho(tipo), { force: true });
  return estadoModelos();
}

/**
 * Preenche o modelo guardado.
 * @param {string} tipo igreja | ministro
 * @param {(null | ((id: string) => unknown))[]} respostas uma função por aba (null = aba em branco)
 */
export function preencher(tipo, ano, respostas) {
  const arq = caminho(tipo);
  if (!fs.existsSync(arq)) throw erro(409, `Escolha antes o modelo em branco do ${MODELOS[tipo].rotulo.toLowerCase()}.`, { codigo: 'SEM_MODELO' });
  const def = MODELOS[tipo];
  const m = new Modelo(fs.readFileSync(arq));
  const usadas = [];
  def.mapas.forEach((mapa, i) => {
    if (!respostas[i]) return;
    const f = m.folha(i);
    const { celulas, marcas } = mapa(respostas[i], ano);
    for (const [ref, v] of Object.entries(celulas)) f.escrever(ref, v);
    for (const c of marcas) f.marcar(c);
    if (def.centralizar) f.centralizar(def.centralizar);
    if (def.encolher) f.encolher(def.encolher[i]);
    f.finalizar();
    usadas.push(i);
  });
  return { arquivo: () => m.gravar(), paginas: () => usadas.flatMap((i) => m.folha(i).paginas()) };
}
