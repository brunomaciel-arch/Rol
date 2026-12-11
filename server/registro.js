// Registro de erros local (rol.log), para diagnóstico sem expor dados.
//
// Fica na pasta do aplicativo (…/Rol/logs), nunca dentro da pasta de dados das igrejas.
// O que é registrado: versão, sistema, erros inesperados (mensagem e pilha), a rota que falhou
// SEM parâmetros nem corpo do pedido. Nenhum nome, endereço ou dado de membro é gravado aqui.
// Rotação: rol.log até 1 MB; depois vira rol.1.log … rol.3.log (as mais antigas são apagadas).

import fs from 'node:fs';
import path from 'node:path';

const LIMITE = 1024 * 1024;
const COPIAS = 3;
let arquivo = null;

export function configurarRegistro(pasta, inicio = {}) {
  fs.mkdirSync(pasta, { recursive: true });
  arquivo = path.join(pasta, 'rol.log');
  registrar('info', 'Aplicativo iniciado', inicio);
}

export const caminhoRegistro = () => arquivo;

function girar() {
  try {
    if (fs.statSync(arquivo).size < LIMITE) return;
  } catch {
    return;
  }
  for (let i = COPIAS; i >= 1; i--) {
    const de = i === 1 ? arquivo : arquivo.replace(/\.log$/, `.${i - 1}.log`);
    const para = arquivo.replace(/\.log$/, `.${i}.log`);
    try {
      if (fs.existsSync(de)) fs.renameSync(de, para);
    } catch {
      /* arquivo em uso: tenta na próxima vez */
    }
  }
}

/** Tira dos textos qualquer coisa com cara de dado pessoal (e-mail, telefone, CPF). */
export function higienizar(texto) {
  return String(texto ?? '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[e-mail]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]')
    .replace(/\(?\b\d{2}\)?\s?9?\d{4}-?\d{4}\b/g, '[telefone]');
}

function formatar(detalhes) {
  if (detalhes == null) return '';
  if (detalhes instanceof Error) return `\n    ${higienizar(detalhes.stack || detalhes.message).replace(/\n/g, '\n    ')}`;
  if (typeof detalhes === 'object') {
    const linhas = Object.entries(detalhes)
      .filter(([, v]) => v != null && v !== '')
      .map(([k, v]) => `${k}: ${higienizar(v instanceof Error ? v.stack || v.message : typeof v === 'object' ? JSON.stringify(v) : v)}`);
    return linhas.length ? `\n    ${linhas.join('\n    ').replace(/\n(?! {4})/g, '\n    ')}` : '';
  }
  return `\n    ${higienizar(detalhes)}`;
}

export function registrar(nivel, mensagem, detalhes) {
  if (!arquivo) return;
  try {
    girar();
    fs.appendFileSync(arquivo, `${new Date().toISOString()} [${nivel.toUpperCase()}] ${higienizar(mensagem)}${formatar(detalhes)}\n`);
  } catch {
    /* sem disco ou sem permissão: o registro nunca pode derrubar o aplicativo */
  }
}

export const registrarErro = (origem, erro, contexto = {}) => registrar('erro', origem, { ...contexto, erro });

/** Últimas linhas do registro (para a tela de Configurações). */
export function lerRegistro(maxLinhas = 400) {
  if (!arquivo || !fs.existsSync(arquivo)) return { caminho: arquivo, tamanho: 0, linhas: [] };
  const texto = fs.readFileSync(arquivo, 'utf8');
  const linhas = texto.split('\n').filter(Boolean);
  return { caminho: arquivo, tamanho: Buffer.byteLength(texto), linhas: linhas.slice(-maxLinhas) };
}

export function limparRegistro() {
  if (!arquivo) return;
  for (let i = 0; i <= COPIAS; i++) fs.rmSync(i === 0 ? arquivo : arquivo.replace(/\.log$/, `.${i}.log`), { force: true });
  registrar('info', 'Registro limpo pelo usuário');
}
