// Versão 1.3: sincronização com a nuvem (armazém em memória com o mesmo comportamento do Firestore).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.ROL_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-nuvem-'));
process.env.ROL_NUVEM_CONFIG = path.join(process.env.ROL_DADOS, 'nuvem-config.json');
fs.writeFileSync(process.env.ROL_NUVEM_CONFIG, JSON.stringify({ projectId: 'rol-teste', apiKey: 'chave-publica-de-teste' }));
let app;
let dbmod;
let nv;
let armazem;
let senha;
let localId;
const usuarios = {
  ana: { uid: 'uidAna0000000000000000000001', email: 'ana@exemplo.org', nome: 'Ana', verificado: true },
  bia: { uid: 'uidBia0000000000000000000002', email: 'bia@exemplo.org', nome: 'Bia', verificado: true },
};
const sessao = { atual: usuarios.ana };
const conta = {
  atual: () => sessao.atual,
  estado: () => ({ configurada: true, google: false, conta: sessao.atual, sessaoGuardada: false }),
  token: async () => 'token',
};
const { lerConfig } = await import('../server/nuvem/config.js');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = async (metodo, url, corpo) => {
  const r = await app.atender({ metodo, url, corpo });
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const pedir = (metodo, url, corpo) => app.atender({ metodo, url, corpo });
const gidAtual = () => nv.sincronia._vinculos[localId].gid;
const nuvemDe = () => armazem._igrejas.get(gidAtual());
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');

before(async () => {
  app = await import('../server/app.js');
  dbmod = await import('../server/db.js');
  const { criarArmazemMemoria } = await import('../server/nuvem/memoria.js');
  armazem = criarArmazemMemoria();
  nv = app.configurarNuvem({ conta, armazem, tempos: { espera: 60, esperaMax: 400, abrir: 1000, verificar: 3_600_000, presenca: 3_600_000, cadastros: 3_600_000 } });
  app.inicializar();
  const r = await ok('POST', '/sistema/perfis', { nome: 'IP Nuvem Teste', cidade: 'João Pessoa', uf: 'PB' });
  senha = r.senha;
  localId = r.ativo;
});

test('ligar a igreja cria a versão 1 na nuvem, já cifrada (sem dados em claro)', async () => {
  await ok('POST', '/membros', { pessoa: { nome: 'Fulano Sigiloso', genero: 'M' }, admissao: { tipo: 'profissao_fe', data: '2015-01-01' } });
  const e = await ok('POST', '/nuvem/ligar', { formulario: true });
  assert.equal(e.igreja.vinculada, true);
  assert.equal(e.igreja.papel, 'dono');
  const d = nuvemDe();
  assert.equal(d.versao, 1);
  assert.equal(d.bytes.subarray(0, 4).toString(), 'SIPB');
  assert.ok(!d.bytes.includes(Buffer.from('Fulano Sigiloso')), 'nada em claro na nuvem');
  assert.equal(d.sha256, hash(dbmod.arquivoCifradoDe(localId)));
  assert.equal((await armazem.lerFormulario(gidAtual())).aberto, true);
});

test('espera alguns segundos sem alterações e envia uma vez só (várias alterações viram um envio)', async () => {
  const antes = nuvemDe().versao;
  for (const nome of ['Pessoa Um', 'Pessoa Dois', 'Pessoa Três']) {
    await ok('POST', '/membros', { pessoa: { nome, genero: 'F' }, admissao: { tipo: 'profissao_fe', data: '2016-01-01' } });
  }
  assert.equal(nuvemDe().versao, antes, 'ainda não enviou');
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.pendente, true);
  await espera(250);
  assert.equal(nuvemDe().versao, antes + 1, 'um envio para as três alterações');
  assert.equal(nuvemDe().sha256, hash(dbmod.arquivoCifradoDe(localId)));
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.pendente, false);
});

test('abrir e fechar a igreja, ou destravar áreas, não contam como alteração', async () => {
  const antes = nuvemDe().versao;
  await ok('POST', '/sistema/perfis/sair');
  await ok('POST', '/sistema/perfis/ativar', { id: localId, senha });
  await espera(200);
  assert.equal(nuvemDe().versao, antes);
});

test('sem internet: a alteração fica pendente e vai quando a conexão volta', async () => {
  armazem._offline(true);
  const antes = nuvemDe().versao;
  await ok('POST', '/membros', { pessoa: { nome: 'Pessoa Offline', genero: 'M' }, admissao: { tipo: 'profissao_fe', data: '2017-01-01' } });
  await espera(200);
  const e = await ok('GET', '/nuvem/estado');
  assert.equal(e.igreja.offline, true);
  assert.equal(e.igreja.pendente, true);
  armazem._offline(false);
  await ok('POST', '/nuvem/sincronizar');
  assert.equal(nuvemDe().versao, antes + 1);
});

test('conflito: outra pessoa salvou antes — nada é sobrescrito sem escolha', async () => {
  // Bia (convidada) envia uma versão a partir da mesma versão em que este computador está.
  await armazem.convidar(gidAtual(), usuarios.bia.email);
  await armazem.aceitarConvite(gidAtual(), usuarios.bia.uid, usuarios.bia.email);
  const d = nuvemDe();
  const bytesBia = dbmod.arquivoCifradoDe(localId); // mesmo conteúdo, outra cifragem: basta para simular
  await armazem.enviar({ gid: gidAtual(), base: { versao: d.versao, updateTime: d.updateTime, partes: d.partes }, bytes: bytesBia, sha256: hash(bytesBia), uid: usuarios.bia.uid, dispositivo: 'PC da Bia' });
  const versaoBia = nuvemDe().versao;
  // Aqui também houve alteração antes de saber da versão da Bia.
  await ok('POST', '/membros', { pessoa: { nome: 'Pessoa Local', genero: 'F' }, admissao: { tipo: 'profissao_fe', data: '2018-01-01' } });
  await espera(250);
  let e = await ok('GET', '/nuvem/estado');
  assert.ok(e.igreja.conflito, 'conflito avisado');
  assert.equal(e.igreja.conflito.por, 'PC da Bia');
  assert.equal(nuvemDe().versao, versaoBia, 'a versão da Bia não foi sobrescrita');
  // Escolhe manter a deste computador: a da Bia fica guardada como cópia.
  await ok('POST', '/nuvem/conflito', { manter: 'minha' });
  assert.equal(nuvemDe().versao, versaoBia + 1);
  assert.equal(nuvemDe().sha256, hash(dbmod.arquivoCifradoDe(localId)));
  assert.ok(fs.readdirSync(dbmod.DIR_BACKUPS).some((f) => f.startsWith(`${localId}__nuvem-substituida__`)));
  e = await ok('GET', '/nuvem/estado');
  assert.equal(e.igreja.conflito, null);
});

test('mudança só de acesso (convite) não vira conflito', async () => {
  await armazem.convidar(gidAtual(), 'outra@exemplo.org');
  const antes = nuvemDe().versao;
  await ok('POST', '/membros', { pessoa: { nome: 'Pessoa Depois do Convite', genero: 'M' }, admissao: { tipo: 'profissao_fe', data: '2019-01-01' } });
  await espera(250);
  assert.equal(nuvemDe().versao, antes + 1);
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.conflito, null);
});

test('ao abrir, uma versão mais nova da nuvem entra sozinha (e a local vira cópia)', async () => {
  // Guarda os bytes atuais (versão "antiga") e cria uma versão nova na nuvem com mais um membro.
  const antigo = dbmod.arquivoCifradoDe(localId);
  const vAntiga = { ...nv.sincronia._vinculos[localId] };
  await ok('POST', '/membros', { pessoa: { nome: 'Pessoa Só da Nuvem', genero: 'F' }, admissao: { tipo: 'profissao_fe', data: '2020-01-01' } });
  await espera(250);
  const vNuvem = nuvemDe().versao;
  // Simula "este computador não recebeu a última versão": volta o arquivo e o vínculo.
  await ok('POST', '/sistema/perfis/sair');
  dbmod.gravarArquivoCifrado(localId, antigo, {});
  Object.assign(nv.sincronia._vinculos[localId], vAntiga, { pendente: false });
  await ok('POST', '/sistema/perfis/ativar', { id: localId, senha });
  const lista = await ok('GET', '/membros?busca=Nuvem');
  const nomes = (lista.membros ?? lista).map((m) => m.nome);
  assert.ok(nomes.includes('Pessoa Só da Nuvem'), 'versão da nuvem aplicada ao abrir');
  assert.equal(nv.sincronia._vinculos[localId].versao, vNuvem);
  assert.ok(fs.readdirSync(dbmod.DIR_BACKUPS).some((f) => f.startsWith(`${localId}__antes-da-nuvem__`)));
});

test('convite: outra conta aceita, baixa a igreja e só abre com a senha da igreja', async () => {
  await ok('POST', '/nuvem/pessoas/convidar', { email: 'carla@exemplo.org' });
  const p = await ok('GET', '/nuvem/pessoas');
  assert.ok(p.convites.includes('carla@exemplo.org'));
  await ok('POST', '/sistema/perfis/sair');
  usuarios.carla = { uid: 'uidCarla00000000000000000003', email: 'carla@exemplo.org', nome: 'Carla', verificado: true };
  sessao.atual = usuarios.carla;
  let l = await ok('GET', '/nuvem/igrejas');
  assert.equal(l.igrejas.length, 0);
  assert.equal(l.convites.length, 1);
  await ok('POST', `/nuvem/convites/${l.convites[0].gid}/aceitar`);
  l = await ok('GET', '/nuvem/igrejas');
  assert.equal(l.igrejas[0].papel, 'editor');
  const b = await ok('POST', `/nuvem/igrejas/${l.igrejas[0].gid}/baixar`);
  assert.notEqual(b.id, localId);
  assert.equal((await pedir('POST', '/sistema/perfis/ativar', { id: b.id, senha: 'ERRADA-ERRADA-ERRADA' })).status, 401);
  await ok('POST', '/sistema/perfis/ativar', { id: b.id, senha });
  const lista = await ok('GET', '/membros?busca=Sigiloso');
  assert.ok((lista.membros ?? lista).some((m) => m.nome === 'Fulano Sigiloso'));
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.papel, 'editor');
  await ok('POST', '/sistema/perfis/sair');
  sessao.atual = usuarios.ana;
});

test('caixa de entrada: cadastro cifrado pelo formulário online entra na fila e sai da nuvem', async () => {
  await ok('POST', '/sistema/perfis/ativar', { id: localId, senha });
  const form = await armazem.lerFormulario(gidAtual());
  // Mesmo formato que o formulário gera no navegador (RSA-OAEP + AES-256-GCM).
  const payload = { envio: crypto.randomBytes(16).toString('hex'), enviado_em: new Date().toISOString(), titular: { nome: 'Joana Formulário', genero: 'F' }, familia: {}, consentimento: { aceito: true, em: new Date().toISOString() } };
  const aes = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', aes, iv);
  const corpo = Buffer.concat([c.update(JSON.stringify(payload)), c.final(), c.getAuthTag()]);
  const chave = crypto.publicEncrypt({ key: crypto.createPublicKey({ key: Buffer.from(form.chave, 'base64'), format: 'der', type: 'spki' }), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aes);
  armazem._cadastrar(gidAtual(), payload.envio, { formato: 'secretaria-ipb-cadastro', versao: 1, igreja: form.impressao, envio: payload.envio, chave: chave.toString('base64'), iv: iv.toString('base64'), dados: corpo.toString('base64') });
  armazem._cadastrar(gidAtual(), 'lixo0000000000000000', { formato: 'outra-coisa' });
  const r = await ok('POST', '/nuvem/cadastros/buscar');
  assert.equal(r.novos, 1);
  assert.equal(nuvemDe().cadastros.size, 0, 'caixa de entrada esvaziada (inclusive o inválido)');
  const fila = await ok('GET', '/cadastros');
  assert.ok(JSON.stringify(fila).includes('Joana Formulário'));
});

test('com o link aberto, o formulário avulso também envia direto para a caixa de entrada', async () => {
  const r = await app.atender({ metodo: 'POST', url: '/cadastros/formulario', corpo: {} });
  const html = Buffer.from(r.binario).toString('utf8');
  assert.ok(html.includes('connect-src https://firestore.googleapis.com'));
  assert.ok(html.includes(`"gid":"${gidAtual()}"`));
  assert.ok(html.includes('"projectId":"rol-teste"'));
  await ok('POST', '/nuvem/formulario', { aberto: false });
  const fechado = Buffer.from((await app.atender({ metodo: 'POST', url: '/cadastros/formulario', corpo: {} })).binario).toString('utf8');
  assert.ok(fechado.includes("connect-src 'none'"), 'link fechado: o arquivo não fala com a rede');
});

test('anexos: enviados uma vez, cifrados; outro computador baixa só ao abrir', async () => {
  const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('OFICIO-RESERVADO '.repeat(300))]);
  const doc = (await ok('POST', '/correspondencias', { sentido: 'recebido', data: '2026-02-01', assunto: 'Convocação', correspondente: 'Presbitério Exemplo', dados: {} })).id;
  const anexar = async (conteudo) => {
    const r = await app.atender({ metodo: 'POST', url: `/correspondencias/${doc}/anexos`, binario: conteudo, cabecalhos: { 'x-nome': 'Oficio.pdf' } });
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    return r.corpo.id;
  };
  const id = await anexar(PDF);
  await ok('POST', '/nuvem/sincronizar');
  const na = armazem._anexos(gidAtual());
  assert.equal(na.size, 1);
  const [[nome, a]] = [...na];
  assert.ok(!a.bytes.includes('OFICIO-RESERVADO'), 'cifrado na nuvem');
  assert.ok(nuvemDe().bytes.length < 300_000 && !nuvemDe().bytes.includes(nome), 'fora do arquivo da igreja');

  // Outra alteração: o anexo não é reenviado.
  a.marca = true;
  await ok('POST', '/membros', { pessoa: { nome: 'Outra Pessoa', genero: 'F' }, admissao: { tipo: 'profissao_fe', data: '2015-01-01' } });
  await ok('POST', '/nuvem/sincronizar');
  assert.equal(na.get(nome).marca, true);

  // "Outro computador": sem o arquivo local, baixa ao abrir — e só na primeira vez.
  const dir = path.join(process.env.ROL_DADOS, 'anexos', localId);
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal((await ok('GET', `/correspondencias/${doc}`)).anexos[0].local, false);
  const abrir = () => app.atender({ metodo: 'GET', url: `/correspondencias/anexos/${id}/arquivo` });
  armazem._offline(true);
  const semRede = await abrir();
  assert.equal(semRede.status, 503);
  assert.match(semRede.corpo.erro, /^Este arquivo ainda não foi baixado.*internet/);
  assert.equal((await pedir('POST', '/sistema/exportar', { formato: 'protegido', senha })).corpo.codigo, 'ANEXOS_AUSENTES');
  armazem._offline(false);
  const n = armazem.baixados;
  assert.ok(Buffer.from((await abrir()).binario).equals(PDF));
  assert.ok(Buffer.from((await abrir()).binario).equals(PDF));
  assert.equal(armazem.baixados, n + 1);

  // Apagado: continua na nuvem por um dia e depois sai.
  const outro = await anexar(Buffer.concat([PDF, Buffer.from('2')]));
  await ok('POST', '/nuvem/sincronizar');
  assert.equal(na.size, 2);
  await ok('DELETE', `/correspondencias/anexos/${outro}`);
  await ok('POST', '/nuvem/sincronizar');
  assert.equal(na.size, 2);
  for (const x of na.values()) x.criado_em = '2020-01-01T00:00:00Z';
  nv.sincronia._vinculos[localId].anexos.em = 0;
  await ok('POST', '/nuvem/sincronizar');
  await espera(30);
  assert.deepEqual([...na.keys()], [nome]);
});

test('anexos: o que passa do teto fica só no computador; dá para não enviar nenhum', async () => {
  const cfg = lerConfig();
  const teto = cfg.anexosBytes;
  const doc = (await ok('GET', '/correspondencias?sentido=recebido')).itens[0].id;
  cfg.anexosBytes = 8000;
  const r = await app.atender({ metodo: 'POST', url: `/correspondencias/${doc}/anexos`, binario: Buffer.concat([Buffer.from('%PDF-1.7\n'), crypto.randomBytes(6000)]), cabecalhos: { 'x-nome': 'b.pdf' } });
  assert.equal(r.status, 201, 'anexar funciona mesmo sem espaço na nuvem');
  let e = await ok('POST', '/nuvem/sincronizar');
  await espera(30);
  e = await ok('GET', '/nuvem/estado');
  assert.equal(e.igreja.anexos.semEspaco, 1);
  assert.equal(e.igreja.anexos.erro, null);
  assert.equal(armazem._anexos(gidAtual()).size, 1);
  cfg.anexosBytes = teto;
  await ok('POST', '/nuvem/sincronizar');
  await espera(30);
  assert.equal(armazem._anexos(gidAtual()).size, 2, 'com espaço, o que ficou de fora é enviado');

  // Desligar: baixa o que falta aqui e tira os anexos da nuvem.
  const dir = path.join(process.env.ROL_DADOS, 'anexos', localId);
  fs.rmSync(dir, { recursive: true, force: true });
  await ok('POST', '/nuvem/anexos', { ligados: false });
  assert.equal(fs.readdirSync(dir).filter((f) => /^[0-9a-f]{32}$/.test(f)).length, 2);
  await ok('POST', '/nuvem/sincronizar');
  await espera(30);
  assert.equal(armazem._anexos(gidAtual()).size, 0);
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.anexos.ligados, false);
});

test('desligar e apagar da nuvem (quem criou)', async () => {
  const gid = gidAtual();
  await ok('POST', '/nuvem/desligar', { apagar: true });
  assert.equal(armazem._igrejas.has(gid), false);
  assert.equal((await ok('GET', '/nuvem/estado')).igreja.vinculada, false);
});

test('chaves da nuvem: ficam fora do repositório e se juntam à configuração', async () => {
  const { lerArquivos } = await import('../server/nuvem/config.js');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-cfg-'));
  const antes = process.env.ROL_NUVEM_CONFIG;
  delete process.env.ROL_NUVEM_CONFIG;
  try {
    fs.writeFileSync(path.join(pasta, 'nuvem.json'), JSON.stringify({ projectId: 'rol-x' }));
    assert.equal(lerArquivos(pasta).apiKey, undefined, 'sem chaves.json, a nuvem fica desligada');
    fs.writeFileSync(path.join(pasta, 'chaves.json'), JSON.stringify({ apiKey: 'a', googleClientSecret: 'b' }));
    assert.deepEqual(lerArquivos(pasta), { projectId: 'rol-x', apiKey: 'a', googleClientSecret: 'b' });
  } finally {
    if (antes !== undefined) process.env.ROL_NUVEM_CONFIG = antes;
  }
  const publico = fs.readFileSync(new URL('../config/nuvem.json', import.meta.url), 'utf8');
  assert.doesNotMatch(publico, /AIza|GOCSPX|apiKey|Secret/);
});
