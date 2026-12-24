import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.ROL_DADOS = mkdtempSync(join(tmpdir(), 'rol-v15-'));
const { atender, inicializar } = await import('../server/app.js');
inicializar();
const { db, perfil, imagemCifrada } = await import('../server/db.js');
const { DIR_ANEXOS, dirAnexos, limparSemUso } = await import('../server/anexos.js');
const ok = async (metodo, url, corpo) => {
  const r = await atender({ metodo, url, corpo });
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const falha = async (status, metodo, url, corpo, re = /./) => {
  const r = await atender({ metodo, url, corpo });
  assert.equal(r.status, status, JSON.stringify(r.corpo));
  assert.match(r.corpo.erro, re);
};
const anexar = (id, buf, nome = 'x.pdf') => atender({ metodo: 'POST', url: `/correspondencias/${id}/anexos`, binario: buf, cabecalhos: { 'x-nome': encodeURIComponent(nome) } });
const PDF = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('CONTEUDO-SIGILOSO '.repeat(200))]);

let ata;
let senha;
let recebido;

test('ofício a partir da ata lavrada: frase da ata, resoluções e dados do Conselho', async () => {
  const p = await ok('POST', '/sistema/perfis', { nome: 'Igreja Presbiteriana de Teste', cidade: 'Valinhos', uf: 'SP' });
  senha = p.senha;
  await ok('PUT', '/sistema/igreja', { presbiterio: 'Presbitério Exemplo' });
  recebido = (await ok('POST', '/correspondencias', { sentido: 'recebido', data: '2026-02-01', assunto: 'Pedido de histórico ministerial', correspondente: 'Presbitério Vizinho', dados: { numero_origem: '12/2026', data_documento: '2026-01-30', prazo: '2026-03-01' } })).id;
  assert.equal((await ok('GET', '/correspondencias/para-ata')).length, 1);

  await ok('POST', '/atas/livros', { tipo: 'conselho', numero: 5, abertura: '2026-01-02', folhas: 50, primeira_ata: 22 });
  ata = (await ok('POST', '/atas', {
    livro: 'conselho', data: '2026-02-08', hora_inicio: '19:30', hora_fim: '21:00', local: 'na sala do Conselho',
    dados: {
      presidente: { nome: 'Rev. Carlos Mendes' }, secretario: { nome: 'Presb. João Rocha', modo: 'efetivo' }, presentes: [], oracao_inicial: 'x', oracao_final: 'y', ata_anterior: { situacao: 'primeira' },
      itens: [
        { secao: 'expediente', titulo: 'Pedido de histórico ministerial', origem: 'Presbitério Vizinho', resolucao: 'Responder', documento_id: recebido },
        { secao: 'internos', titulo: 'Pastorado', resolucao: '1) Solicitar pastor efetivo;\n2) Comunicar ao Presbitério.' },
      ],
    },
  })).id;
  await ok('PUT', `/atas/${ata}`, { texto: 'Texto da ata para o teste. '.repeat(20), notas: [] });
  await falha(404, 'POST', '/correspondencias', { modelo: 'pastor_efetivo', ata_id: ata }, /lavrada/);
  await ok('POST', `/atas/${ata}/lavrar`, { folhas: 2 });

  const [a] = await ok('GET', '/correspondencias/atas');
  assert.equal(a.frase, 'realizada em 08/02/2026, lavrada na Ata nº 22, folhas 1 a 2 do Livro nº V de Atas do Conselho');
  assert.deepEqual(a.itens[1].resolucoes, ['Solicitar pastor efetivo', 'Comunicar ao Presbitério']);

  const { id } = await ok('POST', '/correspondencias', { modelo: 'presbiterio', ata_id: ata, resolucoes: a.itens[1].resolucoes });
  const o = await ok('GET', `/correspondencias/${id}`);
  assert.equal(o.correspondente, 'Presbitério Exemplo');
  assert.match(o.dados.introducao, /^O Conselho da Igreja Presbiteriana de Teste, em reunião realizada em 08\/02\/2026, lavrada na Ata nº 22, .* resolveu:$/);
  assert.equal(o.dados.resolucoes.length, 2);
  assert.equal(o.ata.numero, 22);
  assert.equal(o.numeroPrevisto, 1);
});

test('documento levado à ata recebe baixa ao lavrar', async () => {
  const r = await ok('GET', `/correspondencias/${recebido}`);
  assert.equal(r.status, 'resolvido');
  assert.equal(r.ata.numero, 22);
  assert.equal((await ok('GET', '/correspondencias/para-ata')).length, 0);
  await falha(409, 'DELETE', `/correspondencias/${recebido}`, {}, /ata/);
});

test('expedir: exige campos completos, numera por ano e torna definitivo', async () => {
  const { id } = await ok('POST', '/correspondencias', { modelo: 'considerandos' });
  const o = await ok('GET', `/correspondencias/${id}`);
  await falha(400, 'POST', `/correspondencias/${id}/expedir`, {}, /em branco/);
  const dados = { ...o.dados, introducao: 'O Conselho, considerando que:', considerandos: ['  Recebeu ofício  ', '', 'Compete ao Conselho'], assinantes: [{ nome: 'Presb. João Rocha', cargo: 'Secretário do Conselho' }], intruso: 'x' };
  const salvo = await ok('PUT', `/correspondencias/${id}`, { data: '2026-03-10', assunto: 'Resposta', correspondente: 'Presbitério Vizinho', especie: 'oficio', dados });
  assert.deepEqual(salvo.dados.considerandos, ['Recebeu ofício', 'Compete ao Conselho']);
  assert.equal(salvo.dados.intruso, undefined);
  const e = await ok('POST', `/correspondencias/${id}/expedir`, { numero: 7 });
  assert.equal(`${e.numero}/${e.ano}/${e.status}`, '7/2026/expedido');
  await falha(409, 'PUT', `/correspondencias/${id}`, { data: '2026-03-11', dados }, /cancele/);
  assert.throws(() => db().prepare("UPDATE correspondencias SET assunto = 'x' WHERE id = ?").run(id), /não pode ser alterado/);
  await falha(409, 'DELETE', `/correspondencias/${id}`, {}, /número/);

  const copia = (await ok('POST', '/correspondencias', { copiar: id })).id;
  await ok('PUT', `/correspondencias/${copia}`, { data: '2026-04-01', assunto: 'Outro', correspondente: 'IP Central', especie: 'oficio', dados });
  await falha(409, 'POST', `/correspondencias/${copia}/expedir`, { numero: 7 }, /já foi usado/);
  assert.equal((await ok('POST', `/correspondencias/${copia}/expedir`, {})).numero, 8);
  await ok('POST', `/correspondencias/${copia}/cancelar`, { motivo: 'Enviado com erro' });
  const terceiro = (await ok('POST', '/correspondencias', { copiar: id })).id;
  await ok('PUT', `/correspondencias/${terceiro}`, { data: '2026-05-01', assunto: 'Outro', correspondente: 'IP Central', especie: 'oficio', dados });
  assert.equal((await ok('GET', `/correspondencias/${terceiro}`)).numeroPrevisto, 9, 'número cancelado não é reutilizado');
});

test('resposta a documento recebido dá baixa nele ao expedir', async () => {
  const r = (await ok('POST', '/correspondencias', { sentido: 'recebido', data: '2026-06-01', assunto: 'Uso do templo', correspondente: 'Junta Diaconal', dados: {} })).id;
  const { id } = await ok('POST', '/correspondencias', { modelo: 'branco', resposta_a: r });
  const o = await ok('GET', `/correspondencias/${id}`);
  assert.equal(`${o.dados.tratamento} ${o.correspondente} — ${o.assunto}`, 'À Junta Diaconal — Resposta: Uso do templo');
  await ok('PUT', `/correspondencias/${id}`, { ...o, dados: { ...o.dados, introducao: 'O Conselho autoriza.', assinantes: [{ nome: 'A', cargo: 'B' }] } });
  assert.equal((await ok('GET', '/correspondencias?sentido=recebido')).pendentes, 1);
  await ok('POST', `/correspondencias/${id}/expedir`, {});
  const lista = await ok('GET', '/correspondencias?sentido=recebido&busca=templo');
  assert.equal(lista.pendentes, 0);
  assert.equal(lista.itens.length, 1);
});

test('arquivos: tipo pelo conteúdo, limite, nome seguro; guardados à parte e cifrados', async () => {
  assert.equal((await anexar(recebido, Buffer.from('MZ executável'), 'nota.pdf')).status, 415);
  assert.equal((await anexar(recebido, Buffer.concat([PDF, Buffer.alloc(10_000_001)]))).status, 413);
  const antes = imagemCifrada().length;
  const grande = Buffer.concat([PDF, randomBytes(5_000_000)]);
  const a = await anexar(recebido, grande, '../../Ofício nº 12.exe');
  assert.equal(a.status, 201);
  assert.ok(imagemCifrada().length < antes + 50_000, 'o arquivo da igreja não cresce com o anexo');
  const r = await atender({ metodo: 'GET', url: `/correspondencias/anexos/${a.corpo.id}/arquivo` });
  assert.ok(Buffer.from(r.binario).equals(grande));
  assert.match(r.arquivo, /^[^/\\]+\.pdf$/);
  const pasta = dirAnexos(perfil());
  const [f] = readdirSync(pasta);
  assert.ok(!readFileSync(join(pasta, f)).includes('CONTEUDO-SIGILOSO'), 'cifrado no disco');
  const [x] = (await ok('GET', `/correspondencias/${recebido}`)).anexos;
  assert.deepEqual([x.tamanho, x.local, x.chave, x.arquivo], [grande.length, true, undefined, undefined]);
  // Arquivo adulterado é recusado.
  const bytes = readFileSync(join(pasta, f));
  const ruim = Buffer.from(bytes);
  ruim[100] ^= 1;
  writeFileSync(join(pasta, f), ruim);
  assert.equal((await atender({ metodo: 'GET', url: `/correspondencias/anexos/${a.corpo.id}/arquivo` })).status, 422);
  writeFileSync(join(pasta, f), bytes);
  await ok('DELETE', `/correspondencias/anexos/${a.corpo.id}`);
  await anexar(recebido, PDF, 'Convite.pdf');
});

test('anexos: backup protegido leva tudo; pasta externa leva uma vez; o apagado fica 30 dias', async () => {
  const idAnexo = (await ok('GET', `/correspondencias/${recebido}`)).anexos[0].id;
  const ler = async () => Buffer.from((await atender({ metodo: 'GET', url: `/correspondencias/anexos/${idAnexo}/arquivo` })).binario ?? []);
  const pasta = dirAnexos(perfil());
  const original = perfil();
  const usado = db().prepare('SELECT arquivo FROM anexos').get().arquivo;

  // Protegido: o anexo vai dentro do arquivo e volta para a pasta da igreja importada.
  const e = await atender({ metodo: 'POST', url: '/sistema/exportar', corpo: { formato: 'protegido', senha } });
  assert.ok(!Buffer.from(e.binario).includes('CONTEUDO-SIGILOSO'));
  const externa = mkdtempSync(join(tmpdir(), 'rol-ext-'));
  await ok('PUT', '/sistema/backup/externo', { pasta: externa });
  await ok('POST', '/sistema/backup/externo/agora');
  const sub = readdirSync(externa).find((f) => f.endsWith(' - anexos'));
  assert.deepEqual(readdirSync(join(externa, sub)), [usado]);
  const copia = readdirSync(externa).find((f) => f.endsWith('.sipb'));

  // Num computador "novo" (sem a pasta de anexos), os dois caminhos recuperam o arquivo.
  for (const [bin, origem] of [[e.binario, null], [readFileSync(join(externa, copia)), join(externa, copia)]]) {
    await ok('POST', '/sistema/perfis/sair');
    renameSync(DIR_ANEXOS, `${DIR_ANEXOS}-guardado`);
    const r = await atender({ metodo: 'POST', url: '/sistema/perfis/importar', binario: bin, cabecalhos: { 'x-senha': senha, ...(origem ? { 'x-origem': encodeURIComponent(origem) } : {}) } });
    assert.equal(r.status, 201, JSON.stringify(r.corpo));
    assert.ok((await ler()).equals(PDF), origem ? 'pela pasta ao lado' : 'de dentro do arquivo');
    assert.equal(db().prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name = 'anexos_bytes'").get().n, 0);
    const nome = (await ok('GET', '/sistema/igreja')).nome;
    await ok('DELETE', `/sistema/perfis/${r.corpo.ativo}`, { confirmacao: nome });
    rmSync(DIR_ANEXOS, { recursive: true, force: true });
    renameSync(`${DIR_ANEXOS}-guardado`, DIR_ANEXOS);
  }
  await ok('POST', '/sistema/perfis/ativar', { id: original, senha });
  assert.ok((await ler()).equals(PDF));

  // Sem uso: só some depois de 30 dias.
  const velho = readdirSync(pasta).find((f) => /^[0-9a-f]{32}$/.test(f) && f !== usado);
  assert.ok(velho, 'o arquivo apagado no teste anterior ainda está lá');
  limparSemUso(db(), pasta, Date.now() + 29 * 86400_000);
  assert.ok(existsSync(join(pasta, velho)));
  limparSemUso(db(), pasta, Date.now() + 31 * 86400_000);
  assert.ok(!existsSync(join(pasta, velho)) && existsSync(join(pasta, usado)));
});

test('papel timbrado: valida o logotipo e guarda a escolha', async () => {
  await falha(400, 'PUT', '/correspondencias/timbre', { logo: 'data:image/svg+xml;base64,AAAA' }, /logotipo/);
  await falha(400, 'PUT', '/correspondencias/timbre', { logo: 'https://exemplo.org/logo.png' }, /logotipo/);
  const t = await ok('PUT', '/correspondencias/timbre', { logo: 'data:image/png;base64,iVBORw0KGgo=', modelo: 'simples', fonte: 'times', linha: 'Secretaria do Conselho' });
  assert.deepEqual((await ok('GET', '/correspondencias/timbre')).timbre, t);
});

test('exportação JSON leva documentos, arquivos e colunas novas de volta', async () => {
  const e = await atender({ metodo: 'POST', url: '/sistema/exportar', corpo: { formato: 'json', senha } });
  assert.equal(e.status, 200);
  const antes = db().prepare('SELECT COUNT(*) n FROM correspondencias').get().n;
  const formato = db().prepare('SELECT formato FROM atas WHERE id = ?').get(ata).formato;
  assert.ok(formato);
  const r = await atender({ metodo: 'POST', url: '/sistema/restaurar', binario: e.binario });
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(db().prepare('SELECT COUNT(*) n FROM correspondencias').get().n, antes);
  const an = db().prepare('SELECT id FROM anexos').get().id;
  assert.ok(Buffer.from((await atender({ metodo: 'GET', url: `/correspondencias/anexos/${an}/arquivo` })).binario).equals(PDF));
  assert.equal(db().prepare('SELECT formato FROM atas WHERE id = ?').get(ata).formato, formato);
  assert.match(db().prepare('SELECT timbre FROM igreja').get().timbre, /simples/);
});

test('requerimento em seções: guarda fatos, órgão emissor, versículo e várias assinaturas', async () => {
  const { id } = await ok('POST', '/correspondencias', { modelo: 'requerimento' });
  const o = await ok('GET', `/correspondencias/${id}`);
  assert.deepEqual([o.dados.secoes, o.dados.considerando_extenso, o.dados.data_final], [true, true, true]);
  assert.match(o.dados.frase_resolucoes, /SOLICITA/);
  const assinantes = Array.from({ length: 14 }, (_, i) => ({ nome: `Pessoa ${i + 1}`, cargo: 'Membro' }));
  await ok('PUT', `/correspondencias/${id}`, {
    ...o, assunto: 'Autorização', correspondente: 'Presbitério Exemplo',
    dados: { ...o.dados, emissor: 'Junta Diaconal', complemento: 'Secretaria Executiva', versiculo: '1 Coríntios 14.40', fatos: ['Primeiro', '  ', 'Segundo'], considerandos: ['que há motivo'], resolucoes: ['Deferir'], assinantes, invasor: 'x' },
  });
  const d = (await ok('GET', `/correspondencias/${id}`)).dados;
  assert.deepEqual(d.fatos, ['Primeiro', 'Segundo']);
  assert.deepEqual([d.emissor, d.complemento, d.versiculo], ['Junta Diaconal', 'Secretaria Executiva', '1 Coríntios 14.40']);
  assert.equal(d.assinantes.length, 12);
  assert.equal(d.invasor, undefined);
});
