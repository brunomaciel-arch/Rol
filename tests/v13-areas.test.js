// Versão 1.3: áreas com senha própria (tesouraria e gabinete pastoral).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.ROL_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-v13-'));
let app;
let senhaIgreja;
const pedir = (metodo, url, corpo) => app.atender({ metodo, url, corpo });
const ok = async (metodo, url, corpo) => {
  const r = await pedir(metodo, url, corpo);
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const falha = async (status, metodo, url, corpo) => {
  const r = await pedir(metodo, url, corpo);
  assert.equal(r.status, status, `${metodo} ${url} deveria dar ${status}, deu ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const ids = {};
const ANO = new Date().getFullYear() - 1;

before(async () => {
  app = await import('../server/app.js');
  app.inicializar();
  senhaIgreja = (await ok('POST', '/sistema/perfis', { nome: 'IP Teste Tesouraria', cidade: 'Natal', uf: 'RN' })).senha;
  ids.joao = (await ok('POST', '/membros', { pessoa: { nome: 'João Tesoureiro', genero: 'M' }, admissao: { tipo: 'profissao_fe', data: '2010-01-01' } })).id;
  ids.maria = (await ok('POST', '/membros', { pessoa: { nome: 'Maria Contribuinte', genero: 'F' }, admissao: { tipo: 'profissao_fe', data: '2011-01-01' } })).id;
  ids.pastor = (await ok('POST', '/governo/oficios', { oficio: 'ministro', nome_livre: 'Rev. Paulo', mandato: { funcao: 'pastor_efetivo', inicio: '2020-01-01' }, confirmar: true })).id;
});

test('área: primeiro acesso cria a senha, devolve a chave de recuperação e bloqueia sem a senha', async () => {
  assert.equal((await ok('GET', '/areas/tesouraria')).criada, false);
  await falha(423, 'GET', '/tesouraria/resumo');
  await falha(400, 'POST', '/areas/tesouraria/criar', { senha: 'curta' });
  await falha(400, 'POST', '/areas/tesouraria/criar', { senha: senhaIgreja });
  const c = await ok('POST', '/areas/tesouraria/criar', { senha: 'Ofertas#2025' });
  assert.match(c.recuperacao, /^([A-Z0-9]{4}-){7}[A-Z0-9]{4}$/);
  ids.recTes = c.recuperacao;
  assert.equal(c.aberta, true);
  await falha(409, 'POST', '/areas/tesouraria/criar', { senha: 'OutraSenha1' });
  await ok('POST', '/areas/tesouraria/fechar');
  await falha(423, 'GET', '/tesouraria/resumo');
  await falha(401, 'POST', '/areas/tesouraria/abrir', { senha: 'ofertas#2025' }); // diferencia maiúsculas
  await ok('POST', '/areas/tesouraria/abrir', { senha: 'Ofertas#2025' });
  assert.ok((await ok('GET', '/tesouraria/resumo')).contas.length >= 1);
});

test('tesouraria: lançamentos, saldos, transferência, balancete, fechamento e relatório', async () => {
  const contas = await ok('GET', '/tesouraria/contas');
  const caixa = contas[0].id;
  const banco = (await ok('POST', '/tesouraria/contas', { nome: 'Banco do Brasil', tipo: 'banco', saldo_inicial: 100000 })).id;
  const { categorias } = await ok('GET', '/tesouraria/categorias');
  const cat = (n) => categorias.find((c) => c.nome === n).id;
  await ok('POST', '/tesouraria/lancamentos', { data: `${ANO}-03-05`, tipo: 'receita', valor: 50000, conta_id: caixa, categoria_id: cat('Dízimos'), pessoa_id: ids.maria, forma: 'dinheiro' });
  await ok('POST', '/tesouraria/lancamentos', { data: `${ANO}-03-12`, tipo: 'receita', valor: 12345, conta_id: caixa, categoria_id: cat('Ofertas missionárias') });
  await ok('POST', '/tesouraria/lancamentos', { data: `${ANO}-03-20`, tipo: 'despesa', valor: 30000, conta_id: banco, categoria_id: cat('Côngruas e sustento pastoral') });
  await ok('POST', '/tesouraria/lancamentos', { data: `${ANO}-03-25`, tipo: 'transferencia', valor: 40000, conta_id: caixa, conta_destino_id: banco });
  await falha(400, 'POST', '/tesouraria/lancamentos', { data: `${ANO}-03-25`, tipo: 'despesa', valor: 100, conta_id: caixa, categoria_id: cat('Dízimos') });
  await falha(400, 'POST', '/tesouraria/lancamentos', { data: `${ANO}-03-25`, tipo: 'receita', valor: 0, conta_id: caixa, categoria_id: cat('Dízimos') });
  await falha(400, 'POST', '/tesouraria/lancamentos', { data: `${ANO}-03-25`, tipo: 'transferencia', valor: 10, conta_id: caixa, conta_destino_id: caixa });

  const bal = await ok('GET', `/tesouraria/balancete?mes=${ANO}-03`);
  assert.equal(bal.totalReceitas, 62345);
  assert.equal(bal.totalDespesas, 30000);
  assert.equal(bal.saldoAnterior, 100000);
  assert.equal(bal.saldoFinal, 100000 + 62345 - 30000);
  assert.equal(bal.contas.find((c) => c.id === caixa).final, 62345 - 40000);
  assert.equal(bal.contas.find((c) => c.id === banco).final, 100000 - 30000 + 40000);

  // Mês fechado trava alterações
  await ok('POST', '/tesouraria/fechamentos', { mes: `${ANO}-03` });
  await falha(423, 'POST', '/tesouraria/lancamentos', { data: `${ANO}-03-30`, tipo: 'receita', valor: 100, conta_id: caixa, categoria_id: cat('Dízimos') });
  const lista = await ok('GET', `/tesouraria/lancamentos?de=${ANO}-03-01&ate=${ANO}-03-31`);
  assert.equal(lista.total, 4);
  await falha(423, 'DELETE', `/tesouraria/lancamentos/${lista.lancamentos[0].id}`);
  await falha(423, 'PUT', `/tesouraria/contas/${banco}`, { saldo_inicial: 1 });
  await ok('DELETE', `/tesouraria/fechamentos/${ANO}-03`);

  const contrib = await ok('GET', `/tesouraria/contribuicoes?ano=${ANO}`);
  assert.equal(contrib.pessoas.length, 1);
  assert.equal(contrib.pessoas[0].nome, 'Maria Contribuinte');
  assert.equal(contrib.pessoas[0].total, 50000);

  const rel = await ok('GET', `/tesouraria/relatorio-presbiterio?ano=${ANO}`);
  assert.equal(rel.valores.rec_dizimos, 500);
  assert.equal(rel.valores.rec_missionarias, 123.45);
  assert.equal(rel.valores.desp_sustento, 300);
  assert.equal(rel.valores.saldo_anterior, 1000);
  assert.equal(rel.valores.saldo_seguinte, 1323.45);
  // Os valores servem direto para o relatório ao Presbitério
  await ok('PUT', `/relatorio-anual/${ANO}`, { valores: rel.valores });
  const r = await ok('GET', `/relatorio-anual/${ANO}`);
  assert.equal(r.valores.rec_dizimos, 500);
  assert.equal(r.totais.rec_total, 623.45);
});

test('tesouraria: esqueci a senha — a chave de recuperação define outra; dados continuam', async () => {
  await ok('POST', '/areas/tesouraria/fechar');
  await falha(401, 'POST', '/areas/tesouraria/redefinir', { recuperacao: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH', senha: 'NovaSenha#1' });
  await ok('POST', '/areas/tesouraria/redefinir', { recuperacao: ids.recTes.toLowerCase(), senha: 'NovaSenha#1' });
  await ok('POST', '/areas/tesouraria/fechar');
  await falha(401, 'POST', '/areas/tesouraria/abrir', { senha: 'Ofertas#2025' });
  await ok('POST', '/areas/tesouraria/abrir', { senha: 'NovaSenha#1' });
  assert.equal((await ok('GET', '/tesouraria/lancamentos')).total, 4);
  await ok('POST', '/areas/tesouraria/trocar', { atual: 'NovaSenha#1', nova: 'Terceira#Senha' });
  await falha(401, 'POST', '/areas/tesouraria/trocar', { atual: 'errada-errada', nova: 'Quarta#Senha' });
});

test('área: muitas tentativas erradas pedem espera', async () => {
  await ok('POST', '/areas/tesouraria/abrir', { senha: 'Terceira#Senha' }); // zera a contagem
  await ok('POST', '/areas/tesouraria/fechar');
  for (let i = 0; i < 5; i++) await falha(401, 'POST', '/areas/tesouraria/abrir', { senha: `errada-${i}-xyz` });
  await falha(429, 'POST', '/areas/tesouraria/abrir', { senha: 'Terceira#Senha' });
});

test('área sobrevive a fechar e reabrir a igreja; sem a senha da área, nada do conteúdo aparece no arquivo', async () => {
  const perfis = await ok('GET', '/sistema/perfis');
  const id = perfis.ativo;
  await ok('POST', '/sistema/perfis/sair');
  await ok('POST', '/sistema/perfis/ativar', { id, senha: senhaIgreja });
  assert.equal((await ok('GET', '/areas/tesouraria')).aberta, false, 'fecha junto com a igreja');
  await ok('POST', '/areas/tesouraria/abrir', { senha: 'Terceira#Senha' });
  const contas = await ok('GET', '/tesouraria/contas');
  const { categorias } = await ok('GET', '/tesouraria/categorias');
  await ok('POST', '/tesouraria/lancamentos', { data: `${ANO}-07-01`, tipo: 'despesa', valor: 777, conta_id: contas[0].id, categoria_id: categorias.find((c) => c.tipo === 'despesa').id, descricao: 'SEGREDO-DA-TESOURARIA' });
  // Quem tem só a senha da igreja (banco da igreja decifrado) não encontra o conteúdo da tesouraria.
  const dbmod = await import('../server/db.js');
  const imagem = dbmod.imagemAberta();
  assert.ok(!imagem.includes(Buffer.from('SEGREDO-DA-TESOURARIA')), 'conteúdo da tesouraria não aparece no banco da igreja');
  assert.ok(!imagem.includes(Buffer.from('Banco do Brasil')));
  assert.ok(!dbmod.arquivoCifradoDe(id).includes(Buffer.from('SEGREDO-DA-TESOURARIA')));
});

test('gabinete: esboço não vai para o histórico; efetuado vai, e registra ato sem nome nem conteúdo', async () => {
  await ok('POST', '/areas/gabinete/criar', { senha: 'Gabinete!2025' });
  const conselheiros = await ok('GET', '/gabinete/conselheiros');
  const pastor = conselheiros.find((c) => c.oficio === 'ministro');
  const esboco = (await ok('POST', '/gabinete/aconselhamentos', { status: 'esboco', tema: 'Luto', vinculo: 'membros', pessoas: [ids.joao], anotacoes: 'Rascunho', conselheiro_oficio_id: pastor.id })).id;
  assert.equal((await ok('GET', `/gabinete/pessoa/${ids.joao}`)).length, 0);
  await falha(400, 'PUT', `/gabinete/aconselhamentos/${esboco}`, { status: 'efetuado' }); // falta a data
  await ok('PUT', `/gabinete/aconselhamentos/${esboco}`, { status: 'efetuado', data: `${ANO}-05-05` });
  const hist = await ok('GET', `/gabinete/pessoa/${ids.joao}`);
  assert.equal(hist.length, 1);
  assert.equal(hist[0].tema, 'Luto');
  assert.equal(hist[0].conselheiro, 'Rev. Paulo');
  const a = await ok('GET', `/gabinete/aconselhamentos/${esboco}`);
  assert.ok(a.ato_id);
  // O ato pastoral conta no relatório do pastor, sem nome e sem assunto.
  const dbmod = await import('../server/db.js');
  const ato = dbmod.db().prepare('SELECT * FROM atos_pastorais WHERE id = ?').get(a.ato_id);
  assert.equal(ato.tipo, 'aconselhamento');
  assert.equal(ato.pessoa_id, null);
  assert.ok(!JSON.stringify(ato).includes('Luto') && !JSON.stringify(ato).includes('Tesoureiro'));
  assert.ok(!dbmod.imagemAberta().includes(Buffer.from('Rascunho')), 'anotações ficam só no gabinete');
  // Visitante e solto
  await ok('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: `${ANO}-06-01`, vinculo: 'visitante', visitante_nome: 'Carlos (visitante)', anotacoes: 'Conversa' });
  await falha(400, 'POST', '/gabinete/aconselhamentos', { status: 'esboco', vinculo: 'visitante' });
  await ok('POST', '/gabinete/aconselhamentos', { status: 'esboco', vinculo: 'solto', anotacoes: 'Ideia de estudo' });
  const l = await ok('GET', '/gabinete/aconselhamentos');
  assert.deepEqual(l.contagem, { esboco: 1, efetuado: 2 });
  assert.equal((await ok('GET', '/gabinete/aconselhamentos?busca=carlos')).aconselhamentos.length, 1);
  // Apagar o aconselhamento apaga o ato
  await ok('DELETE', `/gabinete/aconselhamentos/${esboco}`);
  assert.equal(dbmod.db().prepare('SELECT 1 FROM atos_pastorais WHERE id = ?').get(a.ato_id), undefined);
  await ok('POST', '/areas/gabinete/fechar');
  await falha(423, 'GET', `/gabinete/pessoa/${ids.joao}`);
});

test('histórico de visitas da ficha junta plano e atos pastorais', async () => {
  const h = await ok('GET', `/visitacao/historico/${ids.maria}`);
  assert.equal(h.visitas.length, 0);
});
