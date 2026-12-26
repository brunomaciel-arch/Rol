// Versão 1.7: Escola Dominical (classes, chamada, estudos), atividades e estatísticas.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.ROL_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-v17-'));
let app;
let senha;
const pedir = (metodo, url, corpo) => app.atender({ metodo, url, corpo });
const ok = async (metodo, url, corpo) => {
  const r = await pedir(metodo, url, corpo);
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const recusa = async (status, metodo, url, corpo) => assert.equal((await pedir(metodo, url, corpo)).status, status, `${metodo} ${url}`);
const ATUAL = new Date().getFullYear();
const ANO = ATUAL - 1; // ano fechado
const ids = {};

before(async () => {
  app = await import('../server/app.js');
  app.inicializar();
  senha = (await ok('POST', '/sistema/perfis', { nome: 'IP Teste Estatística', cidade: 'Recife', uf: 'PE' })).senha;
  const membro = async (chave, pessoa, admissao) => (ids[chave] = (await ok('POST', '/membros', { pessoa, admissao })).id);
  await membro('davi', { nome: 'Davi Lima', nascimento: `${ANO - 15}-01-10`, genero: 'M' }, { tipo: 'batismo_infancia', data: `${ANO - 3}-05-05` });
  await membro('ester', { nome: 'Ester Alves', nascimento: '1980-03-03', genero: 'F' }, { tipo: 'carta_recebida', data: `${ANO}-02-02`, igreja_relacionada: 'IP Outra' });
  await membro('rute', { nome: 'Rute Melo', nascimento: '1950-03-03', genero: 'F' }, { tipo: 'transcricao_comungante', data: `${ANO}-01-05` });
  await membro('noe', { nome: 'Noé Dias', nascimento: `${ANO - 6}-03-03`, genero: 'M' }, { tipo: 'batismo_infancia', data: `${ANO}-04-04` });
  await ok('POST', `/membros/${ids.davi}/movimentacoes`, { tipo: 'profissao_fe', data: `${ANO}-06-06`, confirmar: true });
  await ok('POST', `/membros/${ids.rute}/movimentacoes`, { tipo: 'falecimento', data: `${ANO}-10-10`, confirmar: true });
});

test('membros: quem já era do rol e professou a fé não conta como entrada; transcrição também não', async () => {
  const { anos, primeiro } = await ok('GET', '/estatisticas/membros?anos=10');
  assert.equal(primeiro, ANO - 3);
  const x = anos.find((a) => a.ano === ANO);
  assert.deepEqual(x.entradas, { h: 1, m: 1, t: 2 });
  assert.deepEqual(x.saidas, { h: 0, m: 1, t: 1 });
  assert.equal(x.passagens.t, 1);
  assert.equal(x.transcricoes, 1);
  assert.equal(x.porEntrada.find((e) => e.rotulo === 'Profissão de fé').t, 0);
  // rol anterior + entradas + transcrições − saídas = rol atual
  const antes = anos.find((a) => a.ano === ANO - 1);
  assert.equal(antes.rol.total + x.entradas.t + x.transcricoes - x.saidas.t, x.rol.total);
  const d = await ok('GET', `/estatisticas/membros/${ANO}`);
  assert.deepEqual(d.pessoas.map((p) => p.sentido).sort(), ['entrada', 'entrada', 'interna', 'saida']);
  assert.equal(d.faixas.reduce((s, f) => s + f.entradas, 0), 2);
  await recusa(400, 'GET', `/estatisticas/membros/${ATUAL + 1}`);
});

test('membros: totais digitados de anos anteriores valem para a estatística e para o relatório ao Presbitério', async () => {
  const antigo = ANO - 6;
  await ok('PUT', `/relatorio-anual/${antigo}`, { valores: { adm_com_profissao: { h: 4, m: 6 }, dem_com_exclusao: { h: 1, m: 2 }, com_atual: { h: 20, m: 30 } } });
  const { anos, primeiro } = await ok('GET', '/estatisticas/membros?anos=10');
  assert.equal(primeiro, antigo);
  const x = anos.find((a) => a.ano === antigo);
  assert.ok(x.digitado);
  assert.equal(x.entradas.t, 10);
  assert.equal(x.saidas.t, 3);
  assert.equal(x.rol.total, 50);
  assert.equal(anos.find((a) => a.ano === ANO).digitado, false);
});

test('EBD: matrícula, chamada, estudo com tema e data, mudança de classe', async () => {
  const c1 = (await ok('POST', '/ebd/classes', { nome: 'Infantil', idade_max: 11 })).id;
  const c2 = (await ok('POST', '/ebd/classes', { nome: 'Adultos', idade_min: 18 })).id;
  assert.deepEqual((await ok('GET', `/ebd/classes/${c1}`)).sugestoes.map((s) => s.nome), ['Noé Dias']);
  await ok('POST', `/ebd/classes/${c1}/matriculas`, { pessoas: [ids.noe], inicio: `${ANO}-02-01` });
  await ok('POST', `/ebd/classes/${c1}/matriculas`, { nome_livre: 'Visitante Pequeno', nascimento: `${ANO - 7}-01-01`, inicio: `${ANO}-02-01` });
  assert.equal((await ok('POST', `/ebd/classes/${c1}/matriculas`, { pessoas: [ids.noe] })).incluidos, 0, 'não repete a matrícula');
  await recusa(409, 'POST', `/ebd/classes/${c1}/matriculas`, { nome_livre: 'visitante pequeno' });
  await ok('POST', `/ebd/classes/${c1}/matriculas`, { pessoas: [ids.ester], papel: 'professor', inicio: `${ANO}-02-01` });

  const domingo = `${ANO}-03-02`;
  const ch = await ok('GET', `/ebd/chamada?classe=${c1}&data=${domingo}`);
  assert.equal(ch.aula, null);
  assert.deepEqual(ch.alunos.map((a) => a.nome), ['Noé Dias', 'Visitante Pequeno']);
  assert.deepEqual(ch.professores, ['Ester Alves']);
  const [noe, livre] = ch.alunos.map((a) => a.id);
  const aula = { classe_id: c1, data: domingo, tema: 'A criação', texto_biblico: 'Gn 1', professor: 'Ester Alves', visitantes: 2, presentes: [noe] };
  const a1 = (await ok('POST', '/ebd/aulas', aula)).id;
  await recusa(409, 'POST', '/ebd/aulas', aula);
  await recusa(400, 'POST', '/ebd/aulas', { ...aula, data: `${ANO}-03-09`, tema: ' ' });
  await recusa(400, 'POST', '/ebd/aulas', { ...aula, data: `${ATUAL + 1}-01-05` });
  await ok('POST', '/ebd/aulas', { ...aula, data: `${ANO}-03-09`, tema: 'A queda', visitantes: 0, presentes: [noe, livre] });
  await ok('POST', '/ebd/aulas', { ...aula, data: `${ANO}-03-16`, tema: 'Noé', visitantes: 0, presentes: [] });

  // Mudança de classe: a chamada antiga continua com o aluno; a nova não o inclui.
  await ok('POST', '/ebd/matriculas/mover', { matriculas: [noe], classe_id: c2, data: `${ANO}-04-01` });
  assert.equal((await ok('GET', `/ebd/chamada?classe=${c1}&data=${domingo}`)).alunos.length, 2);
  assert.equal((await ok('GET', `/ebd/chamada?classe=${c1}&data=${ANO}-04-06`)).alunos.length, 1);
  assert.equal((await ok('GET', `/ebd/chamada?classe=${c2}&data=${ANO}-04-06`)).alunos.length, 1);
  await ok('PUT', `/ebd/aulas/${a1}`, { tema: 'A criação do mundo' });
  assert.deepEqual((await ok('GET', `/ebd/chamada?classe=${c1}&data=${domingo}`)).alunos.map((a) => a.presente), [true, false], 'corrigir o tema não mexe na chamada');
  await recusa(409, 'DELETE', `/ebd/matriculas/${noe}`);
  await recusa(409, 'DELETE', `/ebd/classes/${c1}`);

  const e = await ok('GET', `/estatisticas/ebd/${ANO}`);
  assert.equal(e.aulas, 3);
  assert.equal(e.media, 1);
  assert.equal(e.frequencia, 0.5);
  assert.equal(e.visitantes, 2);
  assert.equal(e.alunos, 2, 'quem mudou de classe conta uma vez');
  assert.equal(e.professores, 1);
  assert.deepEqual(e.estudos.map((x) => x.tema), ['Noé', 'A queda', 'A criação do mundo']);
  assert.equal((await ok('GET', '/ebd')).faltando.length, 0, 'uma falta não é alerta');
  assert.equal((await ok('GET', `/membros/${ids.noe}`)).ebd.length, 2);

  const r = await ok('GET', `/relatorio-anual/${ANO}`);
  assert.deepEqual([r.valores.escolas_dominicais, r.valores.professores_ed, r.valores.alunos_ed], [1, 1, 2]);
});

test('EBD: três faltas seguidas avisam', async () => {
  const c = (await ok('GET', '/ebd')).classes.find((x) => x.nome === 'Adultos').id;
  for (const d of ['04-06', '04-13', '04-20']) await ok('POST', '/ebd/aulas', { classe_id: c, data: `${ANO}-${d}`, tema: 'Romanos', presentes: [] });
  const f = (await ok('GET', '/ebd')).faltando;
  assert.deepEqual(f.map((x) => [x.nome, x.faltas]), [['Noé Dias', 3]]);
});

test('atividades: data, horário, tema e quantidade; o culto pode ir junto para os atos pastorais', async () => {
  const { ids: [culto, oracao] } = await ok('POST', '/atividades', { atividades: [
    { nome: 'Culto de domingo', categoria: 'culto', dia_semana: 0, hora: '19:00' },
    { nome: 'Reunião de oração', categoria: 'oracao', dia_semana: 3, hora: '19:30' },
  ] });
  assert.ok((await ok('GET', '/atividades')).atividades.every((a) => a.falta), 'a última de cada uma ainda não foi registrada');
  const reg = { atividade_id: culto, data: `${ANO}-03-02`, hora: '19:00', tema: 'O bom pastor', quantidade: 40 };
  const r1 = (await ok('POST', '/atividades/registros', reg)).id;
  await recusa(409, 'POST', '/atividades/registros', reg);
  for (const ruim of [{ quantidade: '' }, { quantidade: -1 }, { quantidade: 1.5 }, { hora: '25:00' }, { data: `${ATUAL + 1}-01-01` }]) await recusa(400, 'POST', '/atividades/registros', { ...reg, hora: '08:00', ...ruim });
  await recusa(400, 'PUT', `/atividades/registros/${r1}`, { ato: 'culto_pregacao' }); // sem pastor cadastrado
  await ok('POST', '/governo/oficios', { oficio: 'ministro', nome_livre: 'Rev. Teste', mandato: { funcao: 'pastor_efetivo', inicio: `${ANO - 1}-01-01` }, confirmar: true });
  await ok('PUT', `/atividades/registros/${r1}`, { ato: 'culto_pregacao' });
  const pastor = (await ok('GET', '/atividades')).pastores[0].id;
  const atos = () => ok('GET', `/pastoral/${pastor}/atos`);
  assert.deepEqual((await atos()).map((a) => [a.tipo, a.combinado, a.quantidade, a.descricao]), [['culto', 1, 40, 'O bom pastor']]);
  await ok('PUT', `/atividades/registros/${r1}`, { quantidade: 44 });
  assert.equal((await atos())[0].quantidade, 44, 'corrige os dois de uma vez');
  await ok('POST', '/atividades/registros', { ...reg, data: `${ANO}-03-09`, quantidade: 60, ato: 'pregacao' });
  await ok('POST', '/atividades/registros', { atividade_id: oracao, data: `${ANO}-03-05`, quantidade: 12 });

  const e = await ok('GET', `/estatisticas/atividades/${ANO}`);
  assert.equal(e.n, 3);
  const c = e.atividades.find((a) => a.nome === 'Culto de domingo');
  assert.deepEqual([c.n, c.media, c.maior, c.menor], [2, 52, 60, 44]);
  await ok('DELETE', `/atividades/registros/${r1}`);
  assert.equal((await atos()).length, 1, 'o ato ligado sai junto');
  await recusa(409, 'DELETE', `/atividades/${culto}`);
});

test('os dados novos seguem na exportação em JSON e voltam na restauração', async () => {
  const tudo = async () => [await ok('GET', '/ebd'), await ok('GET', `/estatisticas/ebd/${ANO}`), await ok('GET', `/estatisticas/atividades/${ANO}`)];
  const antes = await tudo();
  const e = await pedir('POST', '/sistema/exportar', { formato: 'json', senha });
  for (const a of await ok('GET', '/ebd/aulas')) await ok('DELETE', `/ebd/aulas/${a.id}`);
  assert.equal((await ok('GET', `/estatisticas/ebd/${ANO}`)).aulas, 0);
  assert.ok((await app.atender({ metodo: 'POST', url: '/sistema/restaurar', binario: e.binario })).status < 400);
  assert.deepEqual(await tudo(), antes);
});
