import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.ROL_DADOS = mkdtempSync(join(tmpdir(), 'rol-v14-'));
const { atender, inicializar } = await import('../server/app.js');
await inicializar?.();
const pedir = async (metodo, url, corpo) => {
  const r = await atender({ metodo, url, corpo });
  return { status: r.status, corpo: r.corpo };
};
const { semDestaques, lerFormato, FORMATO_CONCILIO, FORMATO_CLASSICO } = await import('../server/regras/formato-ata.js');
const { conferirAta } = await import('../server/regras/conferencia-ata.js');
const { horaPorExtenso, diaPorExtenso, porExtensoFem } = await import('../server/modelos.js');
const ok = async (m, u, c) => {
  const r = await pedir(m, u, c);
  assert.ok(r.status < 400, `${m} ${u} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};

test('horas e datas por extenso', () => {
  assert.equal(horaPorExtenso('20:10'), 'vinte horas e dez minutos');
  assert.equal(horaPorExtenso('21:01'), 'vinte e uma horas e um minuto');
  assert.equal(horaPorExtenso('01:00'), 'uma hora');
  assert.equal(diaPorExtenso('2025-03-10'), 'dez de março de dois mil e vinte e cinco');
  assert.equal(diaPorExtenso('2026-02-01'), 'primeiro de fevereiro de dois mil e vinte e seis');
  assert.equal(porExtensoFem(202), 'duzentas e duas');
});

test('destaques: só em volta de palavras; campos em branco e e-mails ficam intactos', () => {
  assert.equal(semDestaques('**ATA Nº 1.** _Presidente_: X; _Secretário *ad hoc*_: Y'), 'ATA Nº 1. Presidente: X; Secretário ad hoc: Y');
  assert.equal(semDestaques('por ____ e joao_da_silva@x.com, 2*3*4'), 'por ____ e joao_da_silva@x.com, 2*3*4');
  assert.deepEqual(lerFormato(null), { ...FORMATO_CLASSICO });
  assert.deepEqual(lerFormato('{"fonte":"comic","linhas":true}'), { ...FORMATO_CLASSICO, linhas: true });
});

const dados = {
  presidente: { nome: 'Rev. Carlos Mendes' },
  secretario: { nome: 'Presb. João Rocha', modo: 'ad_hoc' },
  presentes: [{ nome: 'Rev. Carlos Mendes', funcao: 'pastor' }, { nome: 'João Rocha', funcao: 'presbitero' }, { nome: 'Paulo Dias', funcao: 'presbitero', presente: false }],
  ausentes: [{ nome: 'Paulo Dias', justificativa: 'enfermo' }],
  visitantes: 'Diác. Marcos Lima.',
  oracao_inicial: 'Presb. João Rocha',
  devocional: 'com leitura do Salmo 133',
  ata_anterior: { situacao: 'aprovada', numero: 9 },
  itens: [
    { secao: 'internos', titulo: 'Reforma', texto: 'Apresentou-se o orçamento de R$ 5$&', resolucao: '1) Aprovar o orçamento;\n- Nomear comissão.', votacao: { modo: 'votos', favor: 1, abstencao: 1 } },
    { secao: 'expediente', titulo: 'Pedido do salão', origem: 'SAF', texto: '', resolucao: 'Deferir', votacao: { modo: 'unanime' } },
  ],
  oracao_final: 'Rev. Carlos Mendes',
};
let livro;
let id;

test('ata com seções: expediente, votação, resoluções enumeradas e notas', async () => {
  await ok('POST', '/sistema/perfis', { nome: 'Igreja Presbiteriana de Teste', cidade: 'Valinhos', uf: 'SP' });
  livro = (await ok('POST', '/atas/livros', { tipo: 'conselho', abertura: '2026-01-02', folhas: 50, primeira_ata: 10, formato: FORMATO_CONCILIO })).id;
  id = (await ok('POST', '/atas', { livro: 'conselho', data: '2026-02-08', hora_inicio: '19:30', hora_fim: '21:00', local: 'na sala do Conselho', dados })).id;
  const g = await ok('POST', `/atas/${id}/gerar`, {});
  assert.match(g.texto, /^\*\*ATA Nº 10 DA REUNIÃO ORDINÁRIA DO CONSELHO DA IGREJA PRESBITERIANA DE TESTE\.\*\*\[\^1\] Às dezenove horas e trinta minutos \(19h30\) do dia oito de fevereiro de dois mil e vinte e seis \(08\/02\/2026\), na sala do Conselho,\[\^2\]/);
  assert.match(g.texto, /_Secretário \*ad hoc\*_: Presb\. João Rocha\./);
  assert.match(g.texto, /_Presbítero presente_: Presb\. João Rocha\. _Ausente_: Presb\. Paulo Dias \(enfermo\)\. Registra-se a presença de Diác\. Marcos Lima\. Havendo quórum, com 2 membros/);
  assert.match(g.texto, /\*\*EXPEDIENTE:\*\* \*\*Doc\. nº 1 – Pedido do salão\*\*, oriundo da SAF:\[\^\d\] O Conselho resolve, por unanimidade: Deferir\./);
  assert.match(g.texto, /1\) \*\*REFORMA\*\*\[\^\d\]: Apresentou-se o orçamento de R\$ 5\$&\. O Conselho resolve, por 1 voto a favor e 1 abstenção: a\) Aprovar o orçamento; e b\) Nomear comissão\./);
  assert.match(g.texto, /encerra a reunião às vinte e uma horas \(21h\)/);
  assert.match(g.texto, /oração feita pelo Rev\. Carlos Mendes\. E, para constar/);
  assert.doesNotMatch(g.texto, /____|\n/);
  assert.equal(g.notas.length, [...g.texto.matchAll(/\[\^\d+\]/g)].length);
  await ok('PUT', `/atas/${id}`, { texto: g.texto, notas: g.notas });
  assert.deepEqual((await ok('POST', `/atas/${id}/conferir`, {})).avisos, [], 'o texto gerado passa na conferência');
});

test('formato: resoluções ao final; ata lavrada conserva o formato em que foi lavrada', async () => {
  await ok('PUT', `/atas/livros/${livro}/formato`, { resolucoes: 'final', destaques: false });
  const g = await ok('POST', `/atas/${id}/gerar`, {});
  assert.doesNotMatch(g.texto, /\*\*|_/);
  assert.match(g.texto, /RESOLUÇÕES:\[\^\d\] O Conselho resolve: 1\) quanto a “Reforma”, por 1 voto a favor e 1 abstenção: a\) Aprovar o orçamento; e b\) Nomear comissão; e 2\) quanto a “Pedido do salão”, por unanimidade: Deferir\./);
  await ok('PUT', `/atas/livros/${livro}/formato`, FORMATO_CONCILIO);
  const l = await ok('POST', `/atas/${id}/lavrar`, { folhas: 2 });
  assert.deepEqual(l.formato, { ...FORMATO_CONCILIO });
  await ok('PUT', `/atas/livros/${livro}/formato`, FORMATO_CLASSICO);
  assert.equal((await ok('GET', `/atas/${id}`)).formato.fonte, 'arial');
  const { db } = await import('../server/db.js');
  assert.throws(() => db().prepare("UPDATE atas SET formato = '{}' WHERE id = ?").run(id));
});

test('conferência: aponta os enganos comuns', () => {
  const base = { tipo: 'ordinaria', data: '2025-09-13', hora_inicio: '09:10', hora_fim: '10:50', notas: ['Ata nº 3 – 13/09/2025 – início às 9h10', 'Término às 21h31'] };
  const m = conferirAta({
    ...base,
    texto: 'ATA.[^1] Às nove horas e dez minutos (09h10m) do dia vinte e quatro de março de dois mil e vinte e cinco (13/09/2025), eleito com cinco (08) votos, que que Doc. nº 2 – A Doc. nº 2 – B às dez horas e cinco minutos (10h50).[^2]',
    dados: { presentes: [{ nome: 'João Rocha', funcao: 'presbitero' }], ausentes: [{ nome: 'Presb. João Rocha' }], itens: [{ titulo: 'X', resolucao: 'ok', votacao: { modo: 'votos', favor: 4 } }] },
  }).map((a) => a.mensagem).join('\n');
  for (const re of [/data por extenso/, /hora por extenso/, /“cinco”\) não confere com \(08\)/, /“que que”/, /documento com o nº 2/, /nota de encerramento/, /presente e como ausente/, /4 votos/]) assert.match(m, re);
  assert.doesNotMatch(m, /9h10/);
  const certo = conferirAta({ ...base, notas: ['13/09/2025, 9h10', '10h50'], texto: 'A.[^1] Às nove horas e dez minutos (09h10) do dia treze de setembro de dois mil e vinte e cinco. (13/09/2025), com seis (06) votos, quatrocentos reais (R$400,00), 10 (dez) dias, às dez horas e cinquenta minutos (10h50).[^2]' });
  assert.deepEqual(certo, []);
});
