// Áreas com senha própria: TESOURARIA e GABINETE PASTORAL (aconselhamentos).
//
// Cada área é um banco SQLite separado, cifrado (AES-256-GCM) com uma chave de dados própria,
// protegida por DOIS cofres: a senha escolhida por quem cuida da área e uma chave de recuperação
// gerada pelo Rol (mostrada uma única vez). O banco cifrado fica guardado dentro do arquivo da
// igreja (tabela areas_protegidas) — vai junto em backups e na nuvem, mas quem só tem a senha da
// igreja não consegue lê-lo.
//
// Enquanto a área está aberta, o banco dela fica só na memória. Ela se fecha sozinha depois de
// 15 minutos sem uso, ao fechar a igreja e ao fechar o aplicativo.

import { DatabaseSync } from 'node:sqlite';
import { db, erro, senhaAtual, aoFecharIgreja } from './db.js';
import {
  abrirComCofre, cifrarArquivo, comRecuperacao, comSenhaLivre, gerarChaveRecuperacao, novaSessaoLivre, normalizarSenhaLivre, senhasIguais,
} from './cripto.js';
import { ESQUEMA_TESOURARIA, migrarTesouraria } from './tesouraria/esquema.js';
import { ESQUEMA_GABINETE, migrarGabinete } from './gabinete/esquema.js';

export const AREAS = {
  tesouraria: { rotulo: 'Tesouraria', esquema: ESQUEMA_TESOURARIA, migrar: migrarTesouraria },
  gabinete: { rotulo: 'Gabinete pastoral', esquema: ESQUEMA_GABINETE, migrar: migrarGabinete },
};

export const INATIVIDADE_MS = 15 * 60 * 1000;
const TENTATIVAS = 5;
const ESPERA_MS = 30 * 1000;

/** area → { banco, sessao, ultimoUso } */
const abertas = new Map();
/** area → { falhas, ate } — tentativas erradas de senha */
const bloqueios = new Map();

function validarArea(area) {
  if (!AREAS[area]) throw erro(404, 'Área desconhecida.');
  return area;
}

const linha = (area) => db().prepare('SELECT area, dados, criado_em, atualizado_em, recuperacao_em FROM areas_protegidas WHERE area = ?').get(area);

/** Regras da senha de uma área (escolhida pela pessoa). */
export function validarSenhaNova(senha) {
  const s = normalizarSenhaLivre(senha);
  if (s.length < 8) throw erro(400, 'A senha precisa ter pelo menos 8 caracteres.');
  if (s.length > 128) throw erro(400, 'Senha longa demais (máximo de 128 caracteres).');
  if (!s.trim() || /^(.)\1+$/.test(s)) throw erro(400, 'Escolha uma senha menos previsível.');
  if (/^\d+$/.test(s) && s.length < 10) throw erro(400, 'Use letras também, ou pelo menos 10 números.');
  const daIgreja = senhaAtual();
  if (daIgreja && senhasIguais(s, daIgreja)) throw erro(400, 'Use uma senha diferente da senha da igreja — a ideia é que só quem cuida desta área a conheça.');
  return s;
}

function bancoDaArea(area, imagem = null) {
  const banco = new DatabaseSync(':memory:');
  if (imagem) {
    try {
      banco.deserialize(new Uint8Array(imagem));
    } catch {
      banco.close();
      throw erro(422, 'Os dados desta área estão corrompidos.');
    }
  }
  banco.exec('PRAGMA foreign_keys = ON;');
  banco.exec(AREAS[area].esquema);
  AREAS[area].migrar(banco);
  return banco;
}

function conferirEspera(area) {
  const b = bloqueios.get(area);
  if (b?.ate && b.ate > Date.now()) {
    const s = Math.ceil((b.ate - Date.now()) / 1000);
    throw erro(429, `Muitas tentativas erradas. Aguarde ${s} segundos e tente de novo.`, { codigo: 'AGUARDE' });
  }
}

function registrarFalha(area) {
  const b = bloqueios.get(area) ?? { falhas: 0, ate: 0 };
  b.falhas += 1;
  if (b.falhas >= TENTATIVAS) {
    b.ate = Date.now() + ESPERA_MS;
    b.falhas = 0;
  }
  bloqueios.set(area, b);
}

function gravar(area) {
  const a = abertas.get(area);
  const cifrado = cifrarArquivo(Buffer.from(a.banco.serialize()), a.sessao);
  db().prepare("UPDATE areas_protegidas SET dados = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE area = ?").run(cifrado, area);
}

// ---------------------------------------------------------------- consulta

export function estadoArea(area) {
  validarArea(area);
  const l = linha(area);
  fecharSeInativa(area);
  return {
    area,
    rotulo: AREAS[area].rotulo,
    criada: !!l,
    aberta: abertas.has(area),
    criadaEm: l?.criado_em ?? null,
    recuperacaoEm: l?.recuperacao_em ?? null,
    fechaEmMs: abertas.has(area) ? Math.max(0, abertas.get(area).ultimoUso + INATIVIDADE_MS - Date.now()) : null,
  };
}

// ---------------------------------------------------------------- criar / abrir / fechar

/** Cria a área com a senha escolhida. Retorna a chave de recuperação (mostrada uma única vez). */
export function criarArea(area, senha) {
  validarArea(area);
  if (linha(area)) throw erro(409, `A ${AREAS[area].rotulo.toLowerCase()} já tem senha. Use a senha ou a chave de recuperação para abrir.`);
  const s = validarSenhaNova(senha);
  const recuperacao = gerarChaveRecuperacao();
  const sessao = comRecuperacao(novaSessaoLivre(s), recuperacao);
  const banco = bancoDaArea(area);
  db().prepare("INSERT INTO areas_protegidas (area, dados, recuperacao_em) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))")
    .run(area, cifrarArquivo(Buffer.from(banco.serialize()), sessao));
  abertas.set(area, { banco, sessao, ultimoUso: Date.now() });
  return { recuperacao };
}

/** Abre a área com a senha dela. */
export function abrirArea(area, senha) {
  validarArea(area);
  conferirEspera(area);
  const l = linha(area);
  if (!l) throw erro(404, 'Esta área ainda não tem senha. Crie a senha no primeiro acesso.', { codigo: 'AREA_NOVA' });
  let aberto;
  try {
    aberto = abrirComCofre(Buffer.from(l.dados), senha, ['senha']);
  } catch (e) {
    if (e.status === 401) registrarFalha(area);
    throw e;
  }
  bloqueios.delete(area);
  fecharArea(area);
  abertas.set(area, { banco: bancoDaArea(area, aberto.dados), sessao: aberto.sessao, ultimoUso: Date.now() });
  return { ok: true };
}

/** Conteúdo da área em tabelas, para a exportação aberta. Exige a senha dela, mesmo com a área já aberta. */
export function conteudoArea(area, senha) {
  validarArea(area);
  conferirEspera(area);
  const l = linha(area);
  if (!l) throw erro(404, `${AREAS[area].rotulo}: ainda não foi usada nesta igreja.`);
  let dados;
  try {
    ({ dados } = abrirComCofre(Buffer.from(l.dados), senha, ['senha']));
  } catch (e) {
    if (e.status !== 401) throw e;
    registrarFalha(area);
    throw erro(401, `${AREAS[area].rotulo}: senha incorreta.`, { codigo: 'SENHA_INCORRETA' });
  }
  const banco = bancoDaArea(area, dados);
  try {
    const nomes = banco.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'meta' ORDER BY name").all();
    return Object.fromEntries(nomes.map(({ name }) => [name, banco.prepare(`SELECT * FROM "${name}"`).all()]));
  } finally {
    banco.close();
  }
}

/** Esqueceu a senha: a chave de recuperação abre a área e define uma senha nova. */
export function redefinirSenha(area, chaveRecuperacao, novaSenha) {
  validarArea(area);
  conferirEspera(area);
  const l = linha(area);
  if (!l) throw erro(404, 'Esta área ainda não tem senha.');
  const s = validarSenhaNova(novaSenha);
  let aberto;
  try {
    aberto = abrirComCofre(Buffer.from(l.dados), chaveRecuperacao, ['recuperacao']);
  } catch (e) {
    if (e.status === 401) registrarFalha(area);
    throw e;
  }
  bloqueios.delete(area);
  fecharArea(area);
  abertas.set(area, { banco: bancoDaArea(area, aberto.dados), sessao: comSenhaLivre(aberto.sessao, s), ultimoUso: Date.now() });
  gravar(area);
  return { ok: true };
}

/** Troca a senha (exige a senha atual). */
export function trocarSenha(area, atual, nova) {
  validarArea(area);
  conferirEspera(area);
  const l = linha(area);
  if (!l) throw erro(404, 'Esta área ainda não tem senha.');
  try {
    abrirComCofre(Buffer.from(l.dados), atual, ['senha']);
  } catch (e) {
    if (e.status === 401) registrarFalha(area);
    throw erro(401, 'A senha atual não confere.', { codigo: 'SENHA_INCORRETA' });
  }
  const s = validarSenhaNova(nova);
  const a = exigirAberta(area);
  a.sessao = comSenhaLivre(a.sessao, s);
  gravar(area);
  return { ok: true };
}

/** Gera uma chave de recuperação nova (a anterior deixa de valer). Exige a área aberta. */
export function novaRecuperacao(area) {
  const a = exigirAberta(area);
  const recuperacao = gerarChaveRecuperacao();
  a.sessao = comRecuperacao(a.sessao, recuperacao);
  gravar(area);
  db().prepare("UPDATE areas_protegidas SET recuperacao_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE area = ?").run(area);
  return { recuperacao };
}

export function fecharArea(area) {
  const a = abertas.get(area);
  if (!a) return;
  abertas.delete(area);
  try {
    a.banco.close();
  } catch {
    /* já fechado */
  }
}

export function fecharTodas() {
  for (const area of [...abertas.keys()]) fecharArea(area);
}

function fecharSeInativa(area) {
  const a = abertas.get(area);
  if (a && Date.now() - a.ultimoUso > INATIVIDADE_MS) fecharArea(area);
}

function exigirAberta(area) {
  validarArea(area);
  fecharSeInativa(area);
  const a = abertas.get(area);
  if (!a) throw erro(423, `${AREAS[area].rotulo}: digite a senha para continuar.`, { codigo: 'AREA_BLOQUEADA' });
  a.ultimoUso = Date.now();
  return a;
}

// ---------------------------------------------------------------- uso pelas rotas

/** Banco da área aberta (para leitura). */
export function bancoArea(area) {
  return exigirAberta(area).banco;
}

/**
 * Executa uma alteração na área, numa transação, e grava a área cifrada no banco da igreja.
 * (A igreja em si é gravada no disco logo depois, pelo núcleo.)
 */
export function alterarArea(area, fn) {
  const { banco } = exigirAberta(area);
  banco.exec('BEGIN');
  let r;
  try {
    r = fn(banco);
    banco.exec('COMMIT');
  } catch (e) {
    banco.exec('ROLLBACK');
    throw e;
  }
  gravar(area);
  return r;
}

// A igreja vai fechar (ou ser trocada): as áreas fecham junto e as chaves saem da memória.
aoFecharIgreja(() => {
  fecharTodas();
  bloqueios.clear();
});

// Fecha áreas esquecidas abertas, mesmo sem novos pedidos.
setInterval(() => {
  for (const area of [...abertas.keys()]) fecharSeInativa(area);
}, 60 * 1000).unref();
