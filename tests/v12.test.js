// Versão 1.2: plano de visitação, lista para comunicação e relatório anual ao Presbitério.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.ROL_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-v12-'));
let app;
const ok = async (metodo, url, corpo) => {
  const r = await app.atender({ metodo, url, corpo });
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const ANO = new Date().getFullYear() - 1; // ano fechado: as contas não dependem de "hoje"
const ids = {};

before(async () => {
  app = await import('../server/app.js');
  app.inicializar();
  await ok('POST', '/sistema/perfis', { nome: 'IP Teste Visitação', cidade: 'Recife', uf: 'PE' });
  const membro = async (chave, pessoa, admissao, familia) => (ids[chave] = (await ok('POST', '/membros', { pessoa, admissao, familia })).id);
  await membro('joao', { nome: 'João Pedro Lima', nascimento: '1970-01-10', genero: 'M', telefone: '(81) 98888-1111', logradouro: 'Rua A', numero: '10', bairro: 'Boa Vista' }, { tipo: 'profissao_fe', data: `${ANO - 5}-05-05` });
  await membro('maria', { nome: 'Maria Lima', nascimento: '1972-03-03', genero: 'F', email: 'maria@exemplo.org', conjuge_id: ids.joao, logradouro: 'Rua A', numero: '10', bairro: 'Boa Vista' }, { tipo: 'carta_recebida', data: `${ANO}-02-02`, igreja_relacionada: 'IP Olinda' });
  await membro('bia', { nome: 'Beatriz Lima', nascimento: `${ANO - 8}-06-01`, genero: 'F' }, { tipo: 'batismo_infancia', data: `${ANO}-04-04` }, { pai: { id: ids.joao }, mae: { id: ids.maria } });
  await membro('ana', { nome: 'Ana Souza', nascimento: '1950-09-09', genero: 'F', telefone: '81 3333-4444', nao_comunicar: 1, bairro: 'Graças' }, { tipo: 'profissao_fe', data: `${ANO - 10}-01-01` });
  await membro('rui', { nome: 'Rui Alves', nascimento: '1990-02-02', genero: 'M', telefone: '81988887777', bairro: 'Graças' }, { tipo: 'profissao_fe_batismo', data: `${ANO - 2}-02-02` });
  await ok('POST', `/membros/${ids.ana}/movimentacoes`, { tipo: 'falecimento', data: `${ANO}-10-10`, confirmar: true });
  // Presbítero em exercício (visitante)
  await ok('POST', '/governo/oficios', { oficio: 'presbitero', pessoa_id: ids.rui, mandato: { funcao: 'presbitero', inicio: `${ANO - 1}-01-01` }, confirmar: true });
});

test('famílias: cônjuges e filhos juntos; presbítero distribui e gera o plano', async () => {
  const p = await ok('GET', '/visitacao');
  const lima = p.familias.find((f) => f.membros.some((m) => m.id === ids.joao));
  assert.deepEqual(lima.membros.map((m) => m.id).sort(), [ids.joao, ids.maria, ids.bia].sort());
  assert.ok(lima.motivos.includes('nunca'));
  assert.equal(p.visitantes.length, 1);
  assert.equal((await ok('POST', '/visitacao/distribuir', { visitantes: [ids.rui] })).distribuidas, p.familias.length);
  const g = await ok('POST', '/visitacao/gerar', { de: '2030-01-07', ate: '2030-02-28', porSemana: 1 });
  assert.equal(g.criadas, p.familias.length);
  assert.equal((await ok('POST', '/visitacao/gerar', { de: '2030-01-07', ate: '2030-02-28' })).criadas, 0, 'não duplica');
  const vs = await ok('GET', '/visitacao/visitas?status=planejada');
  const v = vs.find((x) => x.pessoa_id === lima.titular.id);
  await ok('POST', `/visitacao/visitas/${v.id}/realizar`, { data: `${ANO}-11-20` });
  const depois = (await ok('GET', '/visitacao')).familias.find((f) => f.id === lima.id);
  assert.equal(depois.ultimaVisita.data, `${ANO}-11-20`);
});

test('lista para comunicação: respeita quem não quer receber, telefone para WhatsApp e uma linha por família', async () => {
  const r = await ok('GET', '/comunicacao?publico=todos');
  assert.ok(!r.linhas.some((l) => l.id === ids.ana), 'falecida e com opção de não receber');
  assert.equal(r.linhas.find((l) => l.id === ids.rui).whatsapp, '5581988887777');
  const f = await ok('GET', '/comunicacao?publico=rol&porFamilia=1');
  const lima = f.linhas.filter((l) => [ids.joao, ids.maria, ids.bia].includes(l.id));
  assert.equal(lima.length, 1);
  assert.equal(lima[0].casa.length, 3);
});

test('relatório ao Presbitério: admissões e demissões por forma, conta do rol e valores digitados', async () => {
  const r = await ok('GET', `/relatorio-anual/${ANO}`);
  const v = r.valores;
  assert.deepEqual(v.adm_com_transferencia, { h: 0, m: 1, t: 1 });
  assert.deepEqual(v.adm_nc_batismo, { h: 0, m: 1, t: 1 });
  assert.deepEqual(v.dem_com_falecimento, { h: 0, m: 1, t: 1 });
  assert.equal(v.com_anterior.t, 3);
  assert.equal(v.com_atual.t, 3);
  assert.equal(v.nc_atual.t, 1);
  assert.equal(r.conferencia.comungantes.esperado, r.conferencia.comungantes.informado);
  assert.equal(v.presbiteros, 1);
  assert.equal(v.visitas_oficiais, 1, 'visita do presbítero no ano');
  const s = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { rec_dizimos: 1000, rec_especificas: 500, saldo_anterior: 100, desp_causas_locais: 1200, saldo_seguinte: 400, presbiteros: 4, seguro: 'sim' } });
  assert.equal(s.totais.rec_grande_total, 1600);
  assert.equal(s.totais.desp_grande_total, 1600);
  assert.deepEqual(s.ajustados, ['presbiteros']);
  assert.equal(s.valores.seguro, 'sim');
  const volta = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { presbiteros: null } });
  assert.equal(volta.valores.presbiteros, 1);
  assert.equal((await app.atender({ metodo: 'GET', url: `/relatorio-anual/${new Date().getFullYear() + 1}` })).status, 400);
});
