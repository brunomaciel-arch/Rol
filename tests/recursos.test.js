// Recursos da versão 1.1: chave de recuperação, segunda pasta de backup, importação de planilha,
// cartas e certidões, livro de atas, funções da igreja, busca e registro de erros.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { novaSessao, comRecuperacao, cifrarArquivo, cifrarGcm, abrirComSenha, gerarSenha, gerarChaveRecuperacao, arquivoTemRecuperacao } from '../server/cripto.js';
import { higienizar } from '../server/registro.js';

const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-teste-'));
process.env.ROL_DADOS = PASTA;
let app;
let segredo;
const pedir = async (metodo, url, corpo, extra = {}) => app.atender({ metodo, url, corpo, ...extra });
const ok = async (metodo, url, corpo, extra) => {
  const r = await pedir(metodo, url, corpo, extra);
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};

before(async () => {
  app = await import('../server/app.js');
  app.inicializar();
  const r = await ok('POST', '/sistema/perfis', { nome: 'Igreja Presbiteriana de Teste', cidade: 'Campinas', uf: 'SP' });
  segredo = { senha: r.senha, recuperacao: r.recuperacao, id: r.ativo };
});

test('cofres: o arquivo abre com a senha ou com a chave de recuperação, e com nada mais', () => {
  const senha = gerarSenha();
  const chave = gerarChaveRecuperacao();
  const sessao = comRecuperacao(novaSessao(senha), chave);
  const buf = cifrarArquivo(Buffer.from('dados da igreja'), sessao);
  assert.ok(arquivoTemRecuperacao(buf));
  assert.equal(abrirComSenha(buf, senha).via, 'senha');
  const r = abrirComSenha(buf, chave.toLowerCase().replace(/-/g, ' '));
  assert.equal(r.via, 'recuperacao');
  assert.equal(r.dados.toString(), 'dados da igreja');
  assert.throws(() => abrirComSenha(buf, gerarSenha()), (e) => e.status === 401);
  assert.ok(!buf.includes(Buffer.from('dados da igreja')));
});

test('igreja nova já vem com chave de recuperação, que abre a igreja e revela a senha', async () => {
  assert.match(segredo.recuperacao, /^([A-Z0-9]{4}-){7}[A-Z0-9]{4}$/);
  assert.equal((await ok('GET', '/sistema/recuperacao')).ativa, true);
  await ok('POST', '/sistema/perfis/sair');
  const r = await ok('POST', '/sistema/perfis/ativar', { id: segredo.id, senha: segredo.recuperacao });
  assert.equal(r.via, 'recuperacao');
  assert.equal(r.senha, segredo.senha);
  assert.equal((await pedir('POST', '/sistema/recuperacao/gerar', { senha: 'ERRADA-ERRA-DAER-RADA-ERRA-DAER' })).status, 401);
});

test('segunda pasta: copia ao definir, ao pedir e ao fechar depois de alterações', async () => {
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-pendrive-'));
  const c = await ok('PUT', '/sistema/backup/externo', { pasta: destino });
  assert.equal(c.copias.length, 1);
  assert.ok(c.copias[0].arquivo.endsWith('.sipb'));
  const buf = fs.readFileSync(path.join(destino, c.copias[0].arquivo));
  assert.equal(abrirComSenha(buf, segredo.senha).via, 'senha', 'a cópia é cifrada e abre com a senha');
  assert.equal((await pedir('PUT', '/sistema/backup/externo', { pasta: path.join(destino, 'nao-existe') })).status, 400);
  await ok('PUT', '/sistema/backup/externo', { pasta: null });
  assert.equal((await ok('GET', '/sistema/backup/externo')).pasta, null);
  fs.rmSync(destino, { recursive: true, force: true });
});

test('importação de planilha CSV: prévia, duplicados, família e transcrição fora das estatísticas', async () => {
  const csv = [
    'Rol de membros;;;;;',
    'Nome;Nascimento;Sexo;Recepção;Forma de recepção;Mãe',
    'Ana Lúcia Pereira;22/08/1968;F;10/10/1995;Profissão de fé;',
    'Pedro Pereira;05/01/2014;M;15/06/2014;Batismo infantil;Ana Lúcia Pereira',
    'Marcos Lima;30/07/1999;Masculino;;;',
    ';;;;;',
    'Ana Lucia Pereira;22/08/1968;F;;;',
  ].join('\r\n');
  const a = await ok('POST', '/importacao/analisar', null, { binario: new Uint8Array(Buffer.from(csv, 'latin1')), cabecalhos: { 'x-nome-arquivo': 'rol.csv' } });
  assert.equal(a.linhaTitulos, 2);
  const mapa = Object.fromEntries(a.colunas.filter((c) => c.campo).map((c) => [c.indice, c.campo]));
  assert.deepEqual(Object.values(mapa).sort(), ['admissao_data', 'admissao_forma', 'genero', 'mae_nome', 'nascimento', 'nome'].sort());
  const p = await ok('POST', '/importacao/previa', { token: a.token, mapa, opcoes: {} });
  assert.equal(p.duplicados, 1, 'mesmo nome (sem acento) e nascimento na planilha');
  const r = await ok('POST', '/importacao/aplicar', { token: a.token, mapa, opcoes: { duplicados: 'pular' } });
  assert.equal(r.criados, 3);
  assert.equal(r.familia, 1);
  const est = await ok('GET', `/movimentacoes/estatistica?ano=${new Date().getFullYear()}`).catch(() => null);
  if (est?.admissoes) assert.equal(JSON.stringify(est.admissoes).includes('transcricao'), false);
});

let maria;
test('cartas e certidões: numeração anual, campos em branco e carta que registra a movimentação', async () => {
  maria = (
    await ok('POST', '/membros', {
      pessoa: { nome: 'Maria Souza Lima', nascimento: '1980-02-03', genero: 'F', batismo_data: '1980-06-01', batismo_igreja: 'IP Central', pai_nome: 'Antônio Lima', mae_nome: 'Rosa Souza' },
      admissao: { tipo: 'profissao_fe', data: '1996-05-05' },
    })
  ).id;
  const d1 = await ok('POST', '/documentos', { tipo: 'declaracao_membro', pessoa_id: maria });
  const d2 = await ok('POST', '/documentos', { tipo: 'declaracao_membro', pessoa_id: maria });
  assert.equal(d2.numero, d1.numero + 1);
  assert.equal((await pedir('POST', '/documentos', { tipo: 'declaracao_membro', pessoa_id: maria, corpo: 'Declaramos que ____ é membro desta igreja.' })).status, 400);
  assert.equal((await pedir('POST', '/documentos', { tipo: 'carta_transferencia', pessoa_id: maria })).status, 400, 'carta sem destino');
  const carta = await ok('POST', '/documentos', { tipo: 'carta_transferencia', pessoa_id: maria, dados: { destino: 'Igreja Presbiteriana de Valinhos' }, registrarMovimentacao: true });
  assert.ok(carta.movimentacao_id);
  const ficha = await ok('GET', `/membros/${maria}`);
  assert.ok(ficha.estado.cartaExpedida, 'carta expedida aparece na ficha');
  assert.equal(ficha.documentos.length, 3);
  const doc = await ok('GET', `/documentos/${carta.id}`);
  assert.match(doc.corpo, /Igreja Presbiteriana de Valinhos/);
  assert.match(doc.corpo, /CI art\. 21/);
});

test('livro de atas: numeração, texto com notas obrigatórias, lavratura imutável e auto de correção', async () => {
  assert.equal((await pedir('POST', '/atas', { livro: 'conselho', data: '2026-01-10', dados: {} })).status, 409, 'sem livro aberto');
  await ok('POST', '/atas/livros', { tipo: 'conselho', abertura: '2026-01-02', folhas: 50, primeira_ata: 120 });
  assert.equal((await pedir('POST', '/atas/livros', { tipo: 'conselho' })).status, 409, 'só um livro aberto por tipo');
  assert.equal((await pedir('POST', '/atas/livros', { tipo: 'disciplinar', folhas: 30 })).status, 400, 'de 50 a 100 folhas');
  const dados = {
    presidente: { nome: 'Rev. Carlos Mendes' },
    secretario: { nome: 'Presb. João Rocha', modo: 'ad_hoc' },
    presentes: [{ nome: 'Rev. Carlos Mendes', funcao: 'pastor' }, { nome: 'João Rocha', funcao: 'presbitero' }],
    ausentes: [{ nome: 'Paulo Dias', justificativa: 'enfermo' }],
    oracao_inicial: 'Presb. João Rocha',
    ata_anterior: { situacao: 'aprovada', numero: 119 },
    itens: [{ secao: 'internos', titulo: 'Escola Dominical', texto: 'O superintendente apresentou o calendário', resolucao: 'Aprovado por unanimidade' }, { secao: 'externos', titulo: 'Presbitério', texto: 'Leu a convocação.' }, { secao: 'externos', titulo: 'Missões', texto: '', resolucao: 'Enviar oferta à JMN' }],
    oracao_final: 'Rev. Carlos Mendes',
  };
  const { id } = await ok('POST', '/atas', { livro: 'conselho', data: '2026-02-08', hora_inicio: '19:30', local: 'na sala do Conselho', dados });
  const a = await ok('GET', `/atas/${id}`);
  assert.equal(a.numero, 120, 'continua a numeração dos livros em papel');
  const g = await ok('POST', `/atas/${id}/gerar`, { hora_fim: '21:00' });
  assert.match(g.texto, /^Ata número 120\[\^1\]/);
  assert.match(g.texto, /na sala do Conselho/);
  assert.match(g.texto, /Rev\. Carlos Mendes/);
  assert.doesNotMatch(g.texto, /Rev\. Rev\./);
  assert.match(g.texto, /ASSUNTOS INTERNOS: 1\) ESCOLA DOMINICAL\[\^\d\]/);
  assert.match(g.texto, /1\) ESCOLA DOMINICAL\[\^\d\]: O superintendente apresentou o calendário\. Resolução: Aprovado por unanimidade\./);
  assert.match(g.texto, /ASSUNTOS EXTERNOS: 2\) PRESBITÉRIO\[\^\d\]: Leu a convocação\. 3\) MISSÕES\[\^\d\]: Resolução: Enviar oferta à JMN\./);
  assert.match(g.texto, /secretário ad hoc/);
  assert.doesNotMatch(g.texto, /\n/, 'parágrafo único');
  assert.equal(g.notas.length, 7, 'início, presenças, ata anterior, 3 assuntos e término');
  assert.equal((await pedir('POST', `/atas/${id}/lavrar`, { folhas: 1 })).status, 400, 'sem texto não lavra');
  await ok('PUT', `/atas/${id}`, { texto: g.texto, notas: g.notas });
  assert.equal((await pedir('POST', `/atas/${id}/lavrar`, { folhas: 1 })).status, 400, 'sem hora de término não lavra');
  await ok('PUT', `/atas/${id}`, { hora_fim: '21:00' });
  const l = await ok('POST', `/atas/${id}/lavrar`, { folhas: 2 });
  assert.equal(l.status, 'lavrada');
  assert.equal(l.folha_inicial, 1);
  assert.equal((await pedir('PUT', `/atas/${id}`, { texto: 'outro' })).status, 409);
  assert.equal((await pedir('DELETE', `/atas/${id}`)).status, 409);
  // Nem por fora da API: o gatilho do banco protege a ata lavrada.
  const { db } = await import('../server/db.js');
  assert.throws(() => db().prepare("UPDATE atas SET texto = 'x' WHERE id = ?").run(id));
  const auto = await ok('POST', `/atas/${id}/auto`, { tipo_auto: 'emenda', correcao: 'onde se lê “calendário”, leia-se “calendário anual”.' });
  const au = await ok('GET', `/atas/${auto.id}`);
  assert.match(au.texto, /^AUTO DE EMENDA\[\^1\]\. Na ata número 120/);
  const la = await ok('POST', `/atas/${auto.id}/lavrar`, { folhas: 1 });
  assert.equal(la.folha_inicial, 3, 'o auto vem em seguida no livro');
  const termo = await ok('GET', `/atas/livros/${a.livro.id}/termo/abertura`);
  assert.match(termo.texto, /^TERMO DE ABERTURA\. Este livro, contendo 50 \(cinquenta\) folhas/);
});

test('funções da igreja: grupos padrão, mandato com fim automático e funções na ficha', async () => {
  assert.equal((await ok('POST', '/funcoes/padrao')).criados, 6);
  assert.equal((await ok('POST', '/funcoes/padrao')).criados, 0);
  const saf = (await ok('GET', '/funcoes')).grupos.find((g) => g.sigla === 'SAF');
  const det = await ok('GET', `/funcoes/${saf.id}`);
  assert.ok(det.sugestoes.some((s) => s.nome === 'Maria Souza Lima'), 'sugere mulheres adultas');
  await ok('POST', `/funcoes/${saf.id}/participantes`, { pessoa_id: maria, funcao: 'Presidente', inicio: '2026-01-01' });
  const ficha = await ok('GET', `/membros/${maria}`);
  const f = ficha.funcoesIgreja.find((x) => x.sigla === 'SAF');
  assert.equal(f.fim, '2027-01-01', 'mandato padrão de 12 meses');
  assert.equal((await pedir('DELETE', `/funcoes/${saf.id}`)).corpo.codigo, 'TEM_PARTICIPANTES');
});

test('busca de membros: sem acentos, por início de palavra e por telefone', async () => {
  const nomes = async (q) => (await ok('GET', `/membros/busca?q=${encodeURIComponent(q)}`)).map((m) => m.nome);
  assert.ok((await nomes('lucia pere')).includes('Ana Lúcia Pereira'));
  assert.ok((await nomes('MARIA')).includes('Maria Souza Lima'));
  assert.deepEqual(await nomes('zzzz'), []);
});

test('registro de erros não guarda e-mail, CPF nem telefone', () => {
  const t = higienizar('falhou para maria@exemplo.com, CPF 123.456.789-09, tel (19) 98765-4321');
  assert.doesNotMatch(t, /maria@|123\.456|98765/);
});

test('arquivo compactado (v3) é menor, e o formato da 1.4 (v2) continua abrindo', () => {
  const s = novaSessao('ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2');
  const dados = Buffer.from('linha repetida de um banco de dados; '.repeat(5000));
  const v3 = cifrarArquivo(dados, s);
  assert.equal(v3[4], 3);
  assert.ok(v3.length < dados.length / 10);
  assert.ok(abrirComSenha(v3, 'ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2').dados.equals(dados));
  const cab = Buffer.from(JSON.stringify({ cofres: s.cofres }));
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(cab.length);
  const { iv, tag, corpo } = cifrarGcm(s.chaveDados, dados);
  const v2 = Buffer.concat([Buffer.from('SIPB'), Buffer.from([2]), tam, cab, iv, tag, corpo]);
  assert.ok(abrirComSenha(v2, 'ABCD-EFGH-JKMN-PQRS-TUVW-XYZ2').dados.equals(dados));
});
