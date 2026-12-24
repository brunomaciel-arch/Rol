// Testes das regras de segurança (firestore.rules) e do cliente REST do Rol, contra os
// emuladores oficiais do Firebase (Authentication + Firestore).
//
// Rodar (precisa de Java):
//   npx firebase-tools emulators:exec --only auth,firestore --project demo-rol "node --test tests-nuvem/*.test.mjs"
// No GitHub, rodam sozinhos a cada envio (.github/workflows/nuvem.yml).

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJETO = 'demo-rol';
const CHAVE = 'chave-de-teste';
const AUTH = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const FIRESTORE = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
process.env.ROL_EMULADOR_AUTH = AUTH;
process.env.ROL_EMULADOR_FIRESTORE = FIRESTORE;
const arqConfig = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rol-nuvem-')), 'nuvem.json');
fs.writeFileSync(arqConfig, JSON.stringify({ projectId: PROJETO, apiKey: CHAVE }));
process.env.ROL_NUVEM_CONFIG = arqConfig;

const { criarConta } = await import('../server/nuvem/conta.js');
const { Firestore } = await import('../server/nuvem/firestore.js');
const { criarArmazem } = await import('../server/nuvem/armazem.js');
const { lerConfig } = await import('../server/nuvem/config.js');

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const arquivo = (n = 2000) => Buffer.concat([Buffer.from('SIPB'), crypto.randomBytes(n)]);
const novoGid = () => crypto.randomBytes(20).toString('hex').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);

async function pessoa(email, { verificar = true } = {}) {
  const conta = criarConta({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'rol-conta-')) });
  await conta.criar(email, 'Senha#Forte123');
  if (verificar) {
    const r = await (await fetch(`http://${AUTH}/emulator/v1/projects/${PROJETO}/oobCodes`)).json();
    const cod = r.oobCodes.filter((o) => o.email === email && o.requestType === 'VERIFY_EMAIL').pop();
    const ok = await fetch(`http://${AUTH}/identitytoolkit.googleapis.com/v1/accounts:update?key=${CHAVE}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ oobCode: cod.oobCode }),
    });
    assert.ok(ok.ok, 'e-mail confirmado no emulador');
    await conta.conferirVerificacao();
  }
  const bd = new Firestore(lerConfig().urls.firestore, () => conta.token());
  return { conta, u: conta.atual(), bd, arm: criarArmazem(bd) };
}

const negado = (p) => assert.rejects(p, (e) => ['SEM_PERMISSAO', 'SEM_LOGIN'].includes(e.codigo), 'deveria ser recusado pelas regras');
const anonimo = new Firestore(lerConfig().urls.firestore, async () => null);
const armAnon = criarArmazem(anonimo);

let ana, bia, carla, dani;
const gid = novoGid();

before(async () => {
  [ana, bia, carla, dani] = await Promise.all([
    pessoa('ana@exemplo.org'),
    pessoa('bia@exemplo.org'),
    pessoa('carla@exemplo.org', { verificar: false }),
    pessoa('dani@exemplo.org'),
  ]);
});

test('conta: e-mail confirmado aparece no token; sem confirmação, não', async () => {
  assert.equal(ana.u.verificado, true);
  assert.equal(carla.u.verificado, false);
  await assert.rejects(ana.conta.entrar('ana@exemplo.org', 'senha-errada'), /incorretos/);
});

test('criar igreja: só conta confirmada, com identificador válido', async () => {
  const b = arquivo();
  await negado(carla.arm.criar({ gid: novoGid(), nome: 'IP Carla', uid: carla.u.uid, email: carla.u.email, bytes: b, sha256: sha(b), dispositivo: 'PC' }));
  await negado(ana.arm.criar({ gid: 'curto', nome: 'IP', uid: ana.u.uid, email: ana.u.email, bytes: b, sha256: sha(b), dispositivo: 'PC' }));
  // Não dá para criar já pondo outra pessoa como dona.
  await negado(ana.arm.criar({ gid: novoGid(), nome: 'IP', uid: bia.u.uid, email: ana.u.email, bytes: b, sha256: sha(b), dispositivo: 'PC' }));
  const r = await ana.arm.criar({ gid, nome: 'IP Central', uid: ana.u.uid, email: ana.u.email, bytes: b, sha256: sha(b), dispositivo: 'PC da Ana' });
  assert.equal(r.versao, 1);
  const { bytes } = await ana.arm.baixar(gid, sha);
  assert.ok(bytes.equals(b));
});

test('ninguém de fora lê a igreja nem os pedaços do arquivo', async () => {
  await negado(bia.arm.ler(gid));
  await negado(armAnon.ler(gid));
  await negado(bia.bd.ler(`igrejas/${gid}/partes/0`));
  await negado(anonimo.ler(`igrejas/${gid}/partes/0`));
  assert.equal((await bia.arm.minhasIgrejas(bia.u.uid)).length, 0);
});

test('versões: só a seguinte; pedaços com tamanho e versão certos; conflito detectado', async () => {
  const d = await ana.arm.ler(gid);
  const b2 = arquivo(1_200_000); // 2 pedaços
  const r = await ana.arm.enviar({ gid, base: d, bytes: b2, sha256: sha(b2), uid: ana.u.uid, dispositivo: 'PC da Ana' });
  assert.equal(r.versao, 2);
  assert.equal(r.partes, 2);
  assert.ok((await ana.arm.baixar(gid, sha)).bytes.equals(b2));
  // Envio a partir da versão antiga: conflito (nada sobrescrito).
  await assert.rejects(ana.arm.enviar({ gid, base: d, bytes: b2, sha256: sha(b2), uid: ana.u.uid, dispositivo: 'Outro PC' }), (e) => e.codigo === 'CONFLITO');
  const atual = await ana.arm.ler(gid);
  // Pular versão: recusado.
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { versao: atual.versao + 2, tamanho: 10, sha256: 'a'.repeat(64), partes: 1, atualizado_por: 'x', atualizado_uid: ana.u.uid }, mascara: ['versao', 'tamanho', 'sha256', 'partes', 'atualizado_por', 'atualizado_uid'], horaServidor: ['atualizado_em'] }, { atualizar: `igrejas/${gid}/partes/0`, campos: { versao: atual.versao + 2, dados: Buffer.alloc(10) } }]));
  // Pedaço grande demais: recusado.
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { versao: atual.versao + 1, tamanho: 800_000, sha256: 'a'.repeat(64), partes: 1, atualizado_por: 'x', atualizado_uid: ana.u.uid }, mascara: ['versao', 'tamanho', 'sha256', 'partes', 'atualizado_por', 'atualizado_uid'], horaServidor: ['atualizado_em'] }, { atualizar: `igrejas/${gid}/partes/0`, campos: { versao: atual.versao + 1, dados: Buffer.alloc(800_000) } }]));
  // Pedaço de outra versão: recusado.
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}/partes/0`, campos: { versao: 99, dados: Buffer.alloc(10) } }]));
  // Fingir ser outra pessoa no envio: recusado.
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { versao: atual.versao + 1, tamanho: 10, sha256: 'a'.repeat(64), partes: 1, atualizado_por: 'x', atualizado_uid: bia.u.uid }, mascara: ['versao', 'tamanho', 'sha256', 'partes', 'atualizado_por', 'atualizado_uid'], horaServidor: ['atualizado_em'] }, { atualizar: `igrejas/${gid}/partes/0`, campos: { versao: atual.versao + 1, dados: Buffer.alloc(10) } }]));
});

test('convites: só quem criou convida; a convidada vê, aceita, baixa e envia', async () => {
  await ana.arm.convidar(gid, bia.u.email);
  await negado(dani.arm.ler(gid));
  // Quem não foi convidada não consegue se pôr como membro.
  await negado(dani.arm.aceitarConvite(gid, dani.u.uid, dani.u.email));
  const convites = await bia.arm.convites(bia.u.email);
  assert.deepEqual(convites.map((c) => c.gid), [gid]);
  assert.equal(convites[0].dono_email, 'ana@exemplo.org');
  // A convidada não pode entrar como dona.
  const d = await bia.arm.ler(gid);
  await negado(bia.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { membros: { ...d.membros, [bia.u.uid]: { papel: 'dono', email: bia.u.email } }, membros_uids: [...Object.keys(d.membros), bia.u.uid], convites: [] }, mascara: ['membros', 'membros_uids', 'convites'] }]));
  await bia.arm.aceitarConvite(gid, bia.u.uid, bia.u.email);
  assert.equal((await bia.arm.minhasIgrejas(bia.u.uid))[0].membros[bia.u.uid].papel, 'editor');
  const atual = await bia.arm.ler(gid);
  const { bytes } = await bia.arm.baixar(gid, sha);
  const r = await bia.arm.enviar({ gid, base: atual, bytes, sha256: sha(bytes), uid: bia.u.uid, dispositivo: 'PC da Bia' });
  assert.equal(r.versao, atual.versao + 1);
});

test('editora não mexe no acesso dos outros, mas pode sair', async () => {
  await negado(bia.arm.convidar(gid, dani.u.email));
  const d = await bia.arm.ler(gid);
  const semAna = { ...d.membros };
  delete semAna[ana.u.uid];
  await negado(bia.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { membros: semAna, membros_uids: Object.keys(semAna) }, mascara: ['membros', 'membros_uids'] }]));
  await negado(bia.bd.gravar([{ atualizar: `igrejas/${gid}`, campos: { nome: 'Outro nome' }, mascara: ['nome'] }]));
  await negado(bia.bd.gravar([{ apagar: `igrejas/${gid}` }]));
  await bia.arm.removerMembro(gid, bia.u.uid);
  await negado(bia.arm.ler(gid));
});

test('presença: só quem tem acesso vê; cada um grava só a sua', async () => {
  await ana.arm.marcarPresenca(gid, `${ana.u.uid}_pc1`, { uid: ana.u.uid, nome: 'Ana', dispositivo: 'PC', area: 'atas' });
  const lista = await ana.arm.listarPresenca(gid);
  assert.equal(lista[0].area, 'atas');
  await negado(bia.arm.listarPresenca(gid));
  await negado(ana.arm.marcarPresenca(gid, `${bia.u.uid}_pc1`, { uid: ana.u.uid, nome: 'Ana', dispositivo: 'PC', area: 'atas' }));
  await ana.arm.removerPresenca(gid, `${ana.u.uid}_pc1`);
});

test('formulário online: público lê só nome e chave; caixa de entrada só aceita cadastro válido', async () => {
  const impressao = '0123456789abcdef';
  await negado(armAnon.publicarFormulario(gid, { nome: 'X', chave: 'AAAA', impressao, aberto: true }));
  await negado(dani.arm.publicarFormulario(gid, { nome: 'X', chave: 'AAAA', impressao, aberto: true }));
  await ana.arm.publicarFormulario(gid, { nome: 'IP Central', chave: 'MIIBIjANBgkq', impressao, aberto: true });
  assert.equal((await armAnon.lerFormulario(gid)).nome, 'IP Central');

  const envelope = (envio, extra = {}) => ({ formato: 'secretaria-ipb-cadastro', versao: 1, igreja: impressao, envio, chave: 'Q'.repeat(512), iv: 'I'.repeat(16), dados: 'D'.repeat(4000), ...extra });
  const depositar = (envio, extra) => anonimo.gravar([{ atualizar: `igrejas/${gid}/cadastros/${envio}`, campos: envelope(envio, extra), precondicao: { existe: false }, horaServidor: ['recebido_em'] }]);
  const envio = crypto.randomBytes(16).toString('hex');
  await depositar(envio);
  await assert.rejects(depositar(envio), (e) => ['CONFLITO', 'SEM_PERMISSAO'].includes(e.codigo), 'não sobrescreve');
  await negado(depositar(crypto.randomBytes(16).toString('hex'), { igreja: 'ffffffffffffffff' }));
  await negado(depositar(crypto.randomBytes(16).toString('hex'), { dados: 'D'.repeat(200_001) }));
  await negado(depositar(crypto.randomBytes(16).toString('hex'), { extra: 'x' }));
  await negado(depositar('NAO-HEX'));
  // Ninguém de fora lê o que chegou.
  await negado(anonimo.listar(`igrejas/${gid}/cadastros`));
  await negado(dani.bd.listar(`igrejas/${gid}/cadastros`));
  const recebidos = await ana.arm.listarCadastros(gid);
  assert.equal(recebidos.length, 1);
  await ana.arm.apagarCadastro(gid, recebidos[0].id);
  // Link fechado: não aceita mais.
  await ana.arm.publicarFormulario(gid, { nome: 'IP Central', chave: 'MIIBIjANBgkq', impressao, aberto: false });
  await negado(depositar(crypto.randomBytes(16).toString('hex')));
});

test('anexos: só quem tem acesso; soma conferida pelas regras; teto por igreja', async () => {
  const nome = () => crypto.randomBytes(16).toString('hex');
  const uso = async () => (await ana.bd.ler(`igrejas/${gid}/uso/anexos`))?.dados.bytes ?? 0;
  const enviar = (p, arquivo, bytes) => p.arm.enviarAnexo({ gid, arquivo, bytes, sha256: sha(bytes), uid: p.u.uid });
  const a = nome();
  const grande = crypto.randomBytes(1_700_000); // 3 pedaços
  await enviar(ana, a, grande);
  assert.ok((await ana.arm.baixarAnexo(gid, a, sha)).equals(grande));
  assert.equal(await uso(), grande.length);
  await enviar(ana, a, grande); // repetir não muda nada
  assert.equal(await uso(), grande.length);

  // Quem não tem acesso não lê, não lista e não envia.
  await negado(dani.arm.baixarAnexo(gid, a, sha));
  await negado(dani.arm.listarAnexos(gid));
  await negado(dani.bd.ler(`igrejas/${gid}/anexos/${a}/partes/0`));
  await negado(enviar(dani, nome(), crypto.randomBytes(100)));
  await negado(anonimo.ler(`igrejas/${gid}/anexos/${a}`));

  // Pedaço de anexo completo não muda; pedaço sem registro não entra; total não se altera sozinho.
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}/anexos/${a}/partes/0`, campos: { dados: Buffer.alloc(10) } }]));
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}/anexos/${nome()}/partes/0`, campos: { dados: Buffer.alloc(10) } }]));
  await negado(ana.bd.gravar([{ atualizar: `igrejas/${gid}/uso/anexos`, campos: { bytes: 0, ultimo: a } }]));
  await negado(ana.bd.gravar([{ apagar: `igrejas/${gid}/uso/anexos` }]));
  await negado(ana.bd.gravar([{ apagar: `igrejas/${gid}/anexos/${a}` }]));

  // Registro sem somar ao total, com soma errada ou grande demais: recusado.
  const registro = (arquivo, tamanho, bytes) => ana.bd.gravar([
    { atualizar: `igrejas/${gid}/anexos/${arquivo}`, campos: { tamanho, partes: Math.ceil(tamanho / 750_000), sha256: 'a'.repeat(64), completo: false, por: ana.u.uid }, precondicao: { existe: false }, horaServidor: ['criado_em'] },
    ...(bytes === null ? [] : [{ atualizar: `igrejas/${gid}/uso/anexos`, campos: { bytes, ultimo: arquivo } }]),
  ]);
  const antes = await uso();
  await negado(registro(nome(), 1000, null));
  await negado(registro(nome(), 1000, antes + 10));
  await negado(registro(nome(), 11_000_000, antes + 11_000_000));

  // Teto: reserva até perto dos 40 MB e o seguinte é recusado.
  let total = antes;
  const reservas = [];
  for (let i = 0; i < 3; i++) {
    const x = nome();
    total += 10_000_000;
    await registro(x, 10_000_000, total);
    reservas.push(x);
  }
  await negado(registro(nome(), 10_000_000, total + 10_000_000));
  for (const x of reservas) await ana.arm.apagarAnexo(gid, x);
  assert.equal(await uso(), antes);

  // Envio interrompido (registro sem pedaços) recomeça; apagar devolve o espaço.
  const b = nome();
  const pequeno = crypto.randomBytes(5000);
  await registro(b, 5000, antes + 5000);
  assert.equal(await ana.arm.baixarAnexo(gid, b, sha), null, 'incompleto não é entregue');
  await enviar(ana, b, pequeno);
  assert.ok((await ana.arm.baixarAnexo(gid, b, sha)).equals(pequeno));
  await ana.arm.apagarAnexo(gid, b);
  assert.equal(await uso(), antes);
  assert.deepEqual((await ana.arm.listarAnexos(gid)).map((x) => x.arquivo), [a]);
});

test('apagar da nuvem: só quem criou', async () => {
  await ana.arm.convidar(gid, dani.u.email);
  await dani.arm.aceitarConvite(gid, dani.u.uid, dani.u.email);
  await negado(dani.arm.apagar(gid));
  await ana.arm.apagar(gid); // com os anexos
  assert.equal(await ana.arm.ler(gid), null);
  assert.equal(await armAnon.lerFormulario(gid), null);
});
