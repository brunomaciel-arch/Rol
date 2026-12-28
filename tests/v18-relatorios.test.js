// Versão 1.8: relatórios anuais da IPB (igreja, congregações e ministro), edição de tudo, Excel e PDF.
// Os modelos da IPB não ficam no repositório: aqui se monta um modelo mínimo com as mesmas células.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gravarZip, lerZip } from '../server/ipb/zip.js';
import { MODELOS, separarDdd, separarNumero } from '../server/ipb/mapas.js';
import { Modelo, coluna, serial } from '../server/ipb/planilha.js';

process.env.ROL_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), 'rol-v18-'));
let app;
const pedir = (metodo, url, corpo, binario) => app.atender({ metodo, url, corpo, binario });
const ok = async (metodo, url, corpo, binario) => {
  const r = await pedir(metodo, url, corpo, binario);
  assert.ok(r.status < 400, `${metodo} ${url} → ${r.status} ${JSON.stringify(r.corpo)}`);
  return r.binario ? r : r.corpo;
};
const recusa = async (status, metodo, url, corpo, binario) => {
  const r = await pedir(metodo, url, corpo, binario);
  assert.equal(r.status, status, `${metodo} ${url} → ${JSON.stringify(r.corpo)}`);
  return r.corpo;
};
const ATUAL = new Date().getFullYear();
const ANO = ATUAL - 1;
const GAB = 'Pastoral#Teste';
let igreja;

/** Todas as caixas de marcar que um mapa pode usar. */
function caixasDe(mapa) {
  const s = new Set();
  for (const v of ['sim', 'nao', 'casado', 'solteiro', 'viuvo', 'divorciado', 'integral', 'parcial', 'regular', 'nao_teve', 'aquem', 'razoaveis', 'muito_bons']) for (const m of mapa(() => v, 2000).marcas) s.add(m);
  for (const n of [0, 1]) for (const m of mapa((id) => (id.startsWith('mandatos') ? n : null), 2000).marcas) s.add(m);
  return [...s];
}
function modeloFalso(tipo, { celulas = {}, marcada = false, anoLigado = false } = {}) {
  const z = new Map();
  const def = MODELOS[tipo];
  const FORM = { H55: 'SUM(H47:K54)', H56: 'SUM(H55+H45)', H69: 'SUM(H59:K68)', H70: 'H56-H69', L47: 'H47/H$55', M25: 'SUM(I25:L25)' };
  z.set('xl/workbook.xml', `<workbook xmlns:r="r"><sheets>${def.mapas.map((_, i) => `<sheet name="Aba ${i + 1}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="1"/></workbook>`);
  z.set('xl/_rels/workbook.xml.rels', `<Relationships>${def.mapas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="t" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`);
  z.set('xl/styles.xml', '<styleSheet><fonts><font><sz val="10"/><name val="Arial"/></font></fonts><fills><fill><patternFill patternType="none"/></fill></fills><borders><border><left/><right/><top style="thin"/><bottom/></border></borders><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0"><alignment horizontal="left" vertical="justify" wrapText="1" indent="2"/><protection locked="0"/></xf></cellXfs></styleSheet>');
  if (anoLigado) {
    // Como no arquivo de 2025: o ano do cadastro é uma fórmula, e o arquivo traz a lista de fórmulas.
    z.set('[Content_Types].xml', '<Types><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/calcChain.xml" ContentType="c"/><Override PartName="/xl/workbook.xml" ContentType="w"/></Types>');
    z.set('xl/_rels/workbook.xml.rels', z.get('xl/_rels/workbook.xml.rels').replace('</Relationships>', '<Relationship Id="rId9" Type="calc" Target="calcChain.xml"/></Relationships>'));
    z.set('xl/calcChain.xml', '<calcChain><c r="R3" i="3"/><c r="H55"/></calcChain>');
  }
  def.mapas.forEach((mapa, i) => {
    const caixas = caixasDe(mapa);
    const cels = new Map();
    const por = (ref, xml) => cels.set(ref, xml);
    for (const c of Object.keys(mapa(() => null, null).celulas)) por(c, `<c r="${c}" s="1"/>`);
    for (const c of ['C109', 'D111']) por(c, `<c r="${c}" s="1"/>`);
    for (const [f, c, t] of def.marcos) if (f === i) por(c, `<c r="${c}" s="0" t="inlineStr"><is><t>${t} &amp; mais</t></is></c>`);
    if (i === 2) for (const [c, f] of Object.entries(FORM)) por(c, `<c r="${c}" s="0"><f>${f}</f><v>0</v></c>`);
    if (i === 0) for (const [c, t] of Object.entries(celulas)) por(c, `<c r="${c}" s="1" t="inlineStr"><is><t>${t}</t></is></c>`);
    if (i === 2 && anoLigado) por('R3', '<c r="R3" s="1"><f>Aba2!R3</f><v>0</v></c>');
    const linhas = Map.groupBy([...cels.entries()], ([r]) => Number(/\d+/.exec(r)[0]));
    const rows = [...linhas.entries()].sort((a, b) => a[0] - b[0]).map(([l, cs]) => `<row r="${l}" ht="17" customHeight="1">${cs.sort((a, b) => coluna(/[A-Z]+/.exec(a[0])[0]) - coluna(/[A-Z]+/.exec(b[0])[0])).map(([, x]) => x).join('')}</row>`).join('');
    const ctl = caixas.map((c, k) => {
      const col = coluna(/[A-Z]+/.exec(c)[0]) - 1;
      const lin = Number(/\d+/.exec(c)[0]) - 1;
      const p = (t, x, y) => `<${t}><xdr:col>${x}</xdr:col><xdr:colOff>25400</xdr:colOff><xdr:row>${y}</xdr:row><xdr:rowOff>12700</xdr:rowOff></${t}>`;
      z.set(`xl/ctrlProps/c${i}_${k}.xml`, `<formControlPr objectType="CheckBox"${marcada && k === 0 ? ' checked="Checked"' : ''}/>`);
      return `<control shapeId="${1000 + k}" r:id="rId${k + 10}" name="x"><controlPr><anchor>${p('from', col, lin)}${p('to', col + 1, lin + 1)}</anchor></controlPr></control>`;
    });
    z.set(`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetFormatPr defaultRowHeight="17"/><cols><col min="1" max="30" width="8"/></cols><sheetData>${rows}</sheetData><sheetProtection sheet="1"/>${tipo === 'igreja' ? '<mergeCells count="4"><mergeCell ref="H25:AD25"/><mergeCell ref="R44:AD44"/><mergeCell ref="K77:N77"/><mergeCell ref="P77:S77"/></mergeCells>' : ''}<legacyDrawing r:id="rId3"/><controls>${ctl.join('')}</controls></worksheet>`);
    z.set(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, `<Relationships><Relationship Id="rId3" Type="v" Target="../drawings/v${i}.vml"/>${caixas.map((_, k) => `<Relationship Id="rId${k + 10}" Type="c" Target="../ctrlProps/c${i}_${k}.xml"/>`).join('')}</Relationships>`);
    z.set(`xl/drawings/v${i}.vml`, `<xml>${caixas.map((_, k) => `<v:shape id="_x0000_s${1000 + k}"><x:ClientData ObjectType="Checkbox"></x:ClientData></v:shape>`).join('')}</xml>`);
  });
  return gravarZip(z);
}
const abrir = (r) => new Modelo(r.binario);
const marcadas = (m, i) => m.folha(i).caixas.filter((k) => /checked="Checked"/.test(m.texto(m.folha(i).rel.get(k.rid)))).map((k) => k.cel).sort();

before(async () => {
  app = await import('../server/app.js');
  app.inicializar();
  await ok('POST', '/sistema/perfis', { nome: 'IP Teste Relatório', cidade: 'Recife', uf: 'PE' });
  await ok('PUT', '/sistema/igreja', { endereco: 'Rua do Sol, 45', telefone: '(81) 3222-1111', cep: '50000-100', sinodo: 'Sínodo Teste', presbiterio: 'Presbitério Teste', data_organizacao: '1950-05-06' });
  const membro = (pessoa, tipo, data) => ok('POST', '/membros', { pessoa, admissao: { tipo, data } });
  await membro({ nome: 'Ana Prado', nascimento: '1970-01-01', genero: 'F', congregacao: 'Congregação do Pina' }, 'transcricao_comungante', `${ANO - 1}-01-05`);
  await membro({ nome: 'Beto Prado', nascimento: '1968-01-01', genero: 'M' }, 'profissao_fe_batismo', `${ANO}-04-20`);
  await membro({ nome: 'Caio Prado', nascimento: '1990-01-01', genero: 'M' }, 'profissao_fe', `${ANO}-04-20`);
});

test('zip: lê o que grava e recusa arquivo estragado', () => {
  const z = gravarZip(new Map([['a/ção.txt', 'olá'], ['b.bin', Buffer.alloc(5000, 7)]]));
  const l = lerZip(z);
  assert.equal(l.get('a/ção.txt').toString(), 'olá');
  assert.equal(l.get('b.bin').length, 5000);
  assert.throws(() => lerZip(Buffer.alloc(300, 65)));
});

test('endereço e telefone vão separados para o formulário', () => {
  assert.deepEqual(separarNumero('Rua das Palmeiras, 100'), ['Rua das Palmeiras', '100', '']);
  assert.deepEqual(separarNumero('Rua do Sol, 45 — Sala 2'), ['Rua do Sol', '45', 'Sala 2']);
  assert.deepEqual(separarNumero('Av. 7 de Setembro'), ['Av. 7 de Setembro', '', '']);
  assert.deepEqual(separarNumero('Av. 7 de Setembro, nº 12B'), ['Av. 7 de Setembro', '12B', '']);
  assert.deepEqual(separarNumero('Rua Sem Número'), ['Rua Sem Número', '', '']);
  assert.deepEqual(separarNumero(null), ['', '', '']);
  assert.deepEqual(separarDdd('+55 (81) 98888-7777'), ['(81)', '98888-7777']);
  assert.deepEqual(separarDdd('ramal 12'), ['', 'ramal 12']);
  assert.equal(serial('2026-12-26'), 46382);
});

test('tudo o que o Rol preenche pode ser editado, apagado e desfeito', async () => {
  let r = await ok('GET', `/relatorio-anual/${ANO}`);
  assert.equal(r.valores.ident_logradouro, 'Rua do Sol');
  assert.equal(r.valores.ident_numero, '45');
  assert.equal(r.valores.congregacoes, 1);
  const autos = r.modelo.flatMap((p) => p.secoes.flatMap((s) => s.grupos.flatMap((g) => g.campos))).filter((c) => c.auto && c.tipo !== 'total');
  const outro = { numero: 77, texto: 'Escrito por mim', data: '2001-02-03', simnao: 'nao', hmt: { h: 5, m: 6, t: 11 } };
  r = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: Object.fromEntries(autos.map((c) => [c.id, outro[c.tipo]])) });
  for (const c of autos) assert.deepEqual(r.valores[c.id], outro[c.tipo], c.id);
  // Apagar = deixar em branco no relatório; null = voltar ao do Rol.
  r = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { ident_telefone: '', presbiteros: '' } });
  assert.equal(r.valores.ident_telefone, '');
  assert.equal(r.valores.presbiteros, '');
  assert.ok(r.ajustados.includes('ident_telefone'));
  r = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: Object.fromEntries(autos.map((c) => [c.id, null])) });
  assert.deepEqual(r.ajustados, []);
  assert.equal(r.valores.ident_telefone, '(81) 3222-1111');
  // O cadastro da igreja não muda por causa do relatório.
  assert.equal((await ok('GET', '/sistema/igreja')).endereco, 'Rua do Sol, 45');
});

test('finanças: contas do modelo novo, campos antigos aproveitados e valores inválidos recusados', async () => {
  let r = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { saldo_anterior: 100, rec_dizimos: 1000.1, rec_ofertas: 200.2, desp_sustento: 700, desp_social: 50.3, prev_rec_dizimos: 1200, seguro: 'talvez', ceia_grupos: 'abc' } });
  assert.equal(r.totais.rec_total, 1200.3);
  assert.equal(r.totais.saldo_calculado, 550);
  assert.equal(r.totais.desp_grande_total, r.totais.rec_grande_total);
  assert.equal(r.totais.prev_saldo_calculado, 1200);
  assert.equal(r.valores.seguro, undefined);
  assert.equal(r.valores.ceia_grupos, 0);
  // Relatório gravado pela 1.7.
  const { db } = await import('../server/db.js');
  db().prepare('INSERT INTO relatorios_anuais (ano, valores) VALUES (?, ?)').run(ANO - 2, JSON.stringify({ rec_dizimos: 900, textos_distribuidos: 30, reforma_construcao: 'Telhado', cap_musica: 2, cap_oficiais: 0, mandatos_vencer: 3 }));
  r = await ok('GET', `/relatorio-anual/${ANO - 2}`);
  assert.equal(r.valores.textos_outros, 30);
  assert.equal(r.valores.reforma_projeto, 'Telhado');
  assert.equal(r.valores.cap_musica, 'sim');
  assert.equal(r.valores.cap_oficiais, 'nao');
  assert.equal(r.conferencia.dizimosJuntos, true);
});

test('siglas e endereço da congregação passam para o ano seguinte', async () => {
  await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { ident_sigla_sinodo: 'STE' }, anexos: { pina: { ident_logradouro: 'Rua do Mar', ceia_grupos: 4 } } });
  let r = await ok('GET', `/relatorio-anual/${ATUAL}`);
  assert.equal(r.valores.ident_sigla_sinodo, 'STE');
  assert.deepEqual(r.doAnoAnterior, ['ident_sigla_sinodo']);
  assert.equal(r.anexos[0].valores.ident_logradouro, 'Rua do Mar');
  assert.equal(r.anexos[0].valores.ceia_grupos, undefined, 'número do ano não se repete');
});

test('congregações: do rol, acrescentadas e retiradas', async () => {
  const novo = await ok('POST', `/relatorio-anual/${ANO}/anexos`, { nome: 'Boa Vista' });
  assert.equal(novo.chave, 'boa-vista');
  assert.deepEqual(novo.relatorio.anexos.map((a) => a.nome), ['Boa Vista', 'Congregação do Pina']);
  assert.equal(novo.relatorio.valores.congregacoes, 2);
  await recusa(409, 'POST', `/relatorio-anual/${ANO}/anexos`, { nome: 'congregação da Boa Vista' });
  await recusa(400, 'POST', `/relatorio-anual/${ANO}/anexos`, { nome: '  ' });
  await recusa(404, 'DELETE', `/relatorio-anual/${ANO}/anexos/nao-existe`);
  let r = await ok('DELETE', `/relatorio-anual/${ANO}/anexos/pina`);
  assert.deepEqual(r.anexos.map((a) => a.chave), ['boa-vista']);
  r = (await ok('POST', `/relatorio-anual/${ANO}/anexos`, { nome: 'Pina' })).relatorio;
  assert.equal(r.anexos.find((a) => a.chave === 'pina').valores.ceia_grupos, 4, 'volta com o que tinha');
});

test('modelo em branco: reconhece, recusa preenchido, trocado ou desconhecido e fica fora do arquivo da igreja', async () => {
  await recusa(409, 'POST', '/relatorio-anual/planilha', { ano: ANO });
  assert.equal((await recusa(409, 'GET', `/relatorio-anual/${ANO}/paginas`)).codigo, 'SEM_MODELO');
  igreja = modeloFalso('igreja');
  assert.match((await recusa(422, 'PUT', '/relatorio-anual/modelos/igreja', undefined, modeloFalso('igreja', { celulas: { G8: 'IP Alguém' } }))).erro, /já está preenchido/);
  assert.match((await recusa(422, 'PUT', '/relatorio-anual/modelos/igreja', undefined, modeloFalso('igreja', { marcada: true }))).erro, /já está preenchido/);
  assert.match((await recusa(422, 'PUT', '/relatorio-anual/modelos/igreja', undefined, modeloFalso('ministro'))).erro, /relatório do ministro/);
  assert.match((await recusa(422, 'PUT', '/relatorio-anual/modelos/ministro', undefined, gravarZip(new Map([['x.txt', 'a'.repeat(400)]])))).erro, /não é uma planilha/);
  await recusa(404, 'PUT', '/relatorio-anual/modelos/outro', undefined, igreja);
  assert.ok(!fs.existsSync(path.join(process.env.ROL_DADOS, 'modelos-ipb')), 'nada recusado foi guardado');
  // O .zip como a IPB distribui também serve.
  const e = await ok('PUT', '/relatorio-anual/modelos/igreja', undefined, gravarZip(new Map([['igreja.xlsx', igreja]])));
  assert.equal(e.igreja.guardado, true);
  assert.equal(e.ministro.guardado, false);
});

test('Excel da igreja: respostas nas células, caixas marcadas, totais prontos e o resto do modelo intacto', async () => {
  const longo = 'Visitação de todas as famílias do rol durante o ano. '.repeat(30);
  await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { imoveis_documentados: 'sim', cap_oficiais: 'nao', objetivos_alcancados: longo, reforma_projeto: 'Rampa <nova> & "banheiro"\u0007', adm_com_profissao: { h: 3, m: 4 } } });
  const m = abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO }));
  const [c, a, e] = [0, 1, 2].map((i) => m.folha(i));
  assert.equal(c.valor('R3'), ANO);
  assert.equal(c.valor('C9'), 'Rua do Sol');
  assert.equal(c.valor('A47'), 'Rampa <nova> & "banheiro"');
  assert.equal(c.valor('A53'), longo);
  assert.ok(c.linhas.get(53).altura > 17, 'linha aumentada para o texto caber');
  assert.deepEqual(marcadas(m, 0), ['AC41', 'I15', 'I17', 'O29']);
  assert.match(m.texto('xl/drawings/v0.vml'), /<x:Checked>1<\/x:Checked>/);
  assert.equal(a.valor('G8'), null, 'o anexo é de outro arquivo');
  assert.equal(e.valor('F8'), 'IP Teste Relatório');
  assert.equal(e.valor('I25'), 3);
  assert.equal(e.valor('M25'), 7, 'fórmula calculada');
  assert.equal(e.valor('H70'), 550);
  assert.match(m.texto('xl/workbook.xml'), /fullCalcOnLoad="1"/);
  const antes = lerZip(igreja);
  assert.deepEqual([...m.zip.keys()], [...antes.keys()]);
  assert.match(m.texto('xl/worksheets/sheet1.xml'), /<sheetProtection sheet="1"\/>/);
  assert.equal(m.texto('xl/styles.xml'), antes.get('xl/styles.xml').toString());
});

test('cada congregação tem o seu arquivo: anexo, cadastro e estatística só dela', async () => {
  const novo = (pessoa, tipo, data) => ok('POST', '/membros', { pessoa: { ...pessoa, congregacao: 'Congregação do Pina' }, admissao: { tipo, data, igreja_relacionada: 'IP Outra' } });
  await novo({ nome: 'Dora Pina', nascimento: '1985-01-01', genero: 'F' }, 'carta_recebida', `${ANO}-06-01`);
  await novo({ nome: 'Enzo Pina', nascimento: `${ANO - 2}-01-01`, genero: 'M' }, 'batismo_infancia', `${ANO}-07-01`);
  let r = await ok('GET', `/relatorio-anual/${ANO}`);
  let c = r.anexos.find((a) => a.chave === 'pina');
  assert.deepEqual(c.valores.com_anterior, { h: 0, m: 1, t: 1 });
  assert.deepEqual(c.valores.adm_com_transferencia, { h: 0, m: 1, t: 1 });
  assert.deepEqual(c.valores.adm_nc_batismo, { h: 1, m: 0, t: 1 });
  assert.deepEqual(c.valores.com_atual, { h: 0, m: 2, t: 2 });
  assert.deepEqual(r.valores.com_atual, { h: 2, m: 0, t: 2 }, 'o da igreja conta só a sede');
  assert.equal(r.valores.adm_nc_batismo.t, 0);
  assert.equal(c.valores.ident_sinodo, 'Sínodo Teste');
  // Sem membros no rol, a estatística da congregação fica por preencher (o Rol não inventa zeros).
  assert.equal(r.anexos.find((a) => a.chave === 'boa-vista').calculados.com_atual, undefined);
  r = await ok('PUT', `/relatorio-anual/${ANO}`, { valores: {}, anexos: { pina: { rec_dizimos: 321.5, dep_saf_n: 1, dep_saf_m: 8, seguro: 'sim', com_anterior: { h: 4, m: 5 }, local: 'Olinda/PE', sec_nome: 'Outra Pessoa', ident_sinodo: 'Outro Sínodo' } } });
  c = r.anexos.find((a) => a.chave === 'pina');
  assert.deepEqual(c.ajustados.sort(), ['com_anterior', 'ident_sinodo', 'local'], 'tudo dela pode ser editado');
  assert.equal(r.valores.rec_dizimos, 1000.1, 'os valores da igreja não mudam');
  assert.notEqual(r.valores.local, 'Olinda/PE');

  const x = await ok('POST', '/relatorio-anual/planilha', { ano: ANO, anexo: 'pina' });
  assert.match(x.arquivo, new RegExp(`^Relatorio da congregacao do Pina ${ANO}\\.xlsx$`));
  const m = abrir(x);
  const [conselho, anexo, cadastro] = [0, 1, 2].map((i) => m.folha(i));
  assert.equal(conselho.valor('G8'), null);
  assert.deepEqual(marcadas(m, 0), [], 'nada do Conselho neste arquivo');
  assert.equal(anexo.valor('G8'), 'Congregação do Pina');
  assert.equal(anexo.valor('K20'), 4);
  assert.equal(anexo.valor('L4'), 'Outro Sínodo');
  assert.ok(marcadas(m, 1).includes('K61'));
  assert.equal(cadastro.valor('F8'), 'Congregação do Pina');
  assert.deepEqual([cadastro.valor('H47'), cadastro.valor('Y19'), cadastro.valor('AB19'), cadastro.valor('I37'), cadastro.valor('K37')], [321.5, 1, 8, 4, 5]);
  assert.equal(cadastro.valor('I79'), 'Olinda/PE');
  assert.equal(cadastro.valor('F74'), 'Outra Pessoa');
  await recusa(404, 'POST', '/relatorio-anual/planilha', { ano: ANO, anexo: 'nao-existe' });
  const p = await ok('GET', `/relatorio-anual/${ANO}/paginas?congregacao=pina`);
  assert.equal(p.titulo, `Relatório da congregação do Pina ${ANO}`);
  assert.equal(p.paginas.length, 2);
  assert.equal((await ok('GET', `/relatorio-anual/${ANO}/paginas`)).paginas.length, 2);
  // Um tipo de comunidade gravado pela 1.8.0 não muda mais nada.
  const { db } = await import('../server/db.js');
  db().prepare("UPDATE relatorios_anuais SET valores = json_set(valores, '$.tipo_comunidade', 'presbiteriana') WHERE ano = ?").run(ANO);
  assert.equal(abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO })).folha(0).valor('G8'), 'IP Teste Relatório');
});

test('sede e congregações: cada número em um só relatório, e a estatística soma todos', async () => {
  const y = ANO;
  const pina = (nome, extra = {}) => ({ nome, nascimento: '1970-01-01', genero: 'F', congregacao: 'congregação do PINA', ...extra });
  const membro = async (pessoa, data = `${y - 2}-02-02`) => (await ok('POST', '/membros', { pessoa, admissao: { tipo: 'profissao_fe_batismo', data } })).id;
  const antes = await ok('GET', `/relatorio-anual/${y}`);
  const dela = (r) => r.anexos.find((a) => a.chave === 'pina').valores;
  const [pres, saf1, saf2] = [await membro(pina('Gil Pina', { genero: 'M' })), await membro(pina('Hilda Pina')), await membro(pina('Iara Pina'))];
  const daSede = await membro({ nome: 'Joel Sede', nascimento: '1970-01-01', genero: 'M', congregacao: 'Sede' });
  const { db } = await import('../server/db.js');
  for (const id of [pres, daSede]) {
    const o = db().prepare("INSERT INTO oficios (pessoa_id, oficio) VALUES (?, 'presbitero')").run(id).lastInsertRowid;
    db().prepare("INSERT INTO mandatos (oficio_id, funcao, inicio, fim_previsto) VALUES (?, 'presbitero', ?, ?)").run(o, `${y - 4}-03-01`, `${y + 1}-03-01`);
  }
  // Uma SAF só com gente da congregação é dela; a que tem gente dos dois lugares é da igreja, inteira.
  const grupo = (nome, sigla, ids) => {
    const g = db().prepare("INSERT INTO grupos (tipo, nome, sigla) VALUES ('sociedade', ?, ?)").run(nome, sigla).lastInsertRowid;
    for (const id of ids) db().prepare('INSERT INTO grupo_participacoes (grupo_id, pessoa_id, funcao, inicio) VALUES (?, ?, ?, ?)').run(g, id, 'Membro', `${y}-01-10`);
  };
  grupo('SAF do bairro', 'SAF', [saf1, saf2]);
  grupo('UPH', 'UPH', [pres, daSede]);
  db().prepare("INSERT INTO visitas (pessoa_id, visitante_tipo, status, realizada_em) VALUES (?, 'presbitero', 'realizada', ?), (?, 'presbitero', 'realizada', ?)").run(saf1, `${y}-05-05`, daSede, `${y}-05-05`);

  let r = await ok('GET', `/relatorio-anual/${y}`);
  const c = dela(r);
  assert.equal(c.com_atual.t, dela(antes).com_atual.t + 3);
  assert.equal(r.valores.com_atual.t, antes.valores.com_atual.t + 1, '“Sede” na ficha é da sede, não uma congregação');
  assert.ok(!r.anexos.some((a) => a.chave === 'sede'));
  assert.deepEqual([r.valores.presbiteros - antes.valores.presbiteros, c.presbiteros], [1, 1]);
  assert.equal(c.mandatos_quais, 'Gil Pina');
  assert.doesNotMatch(r.valores.mandatos_quais, /Gil/);
  // (nos calculados: outro teste digitou a SAF da congregação)
  const k = r.anexos.find((a) => a.chave === 'pina').calculados;
  assert.deepEqual([r.valores.dep_saf_n, k.dep_saf_n, k.dep_saf_m, r.valores.dep_uph_n, r.valores.dep_uph_m, c.dep_uph_n], [0, 1, 2, 1, 2, undefined]);
  assert.deepEqual([r.valores.visitas_oficiais - antes.valores.visitas_oficiais, c.visitas_oficiais], [1, 1]);

  // Os dois juntos dão a igreja inteira nas estatísticas, também com um total digitado na congregação.
  await ok('PUT', `/relatorio-anual/${y}`, { valores: {}, anexos: { pina: { com_anterior: null, com_atual: null } } });
  r = await ok('GET', `/relatorio-anual/${y}`);
  const estat = async () => (await ok('GET', '/estatisticas/membros?anos=10')).anos.find((a) => a.ano === y);
  const soma = (campo) => r.valores[campo].t + r.anexos.reduce((t, a) => t + (a.valores[campo]?.t ?? 0), 0);
  let e = await estat();
  assert.equal(e.rol.comungantes, soma('com_atual'));
  assert.equal(e.rol.naoComungantes, soma('nc_atual'));
  await ok('PUT', `/relatorio-anual/${y}`, { valores: {}, anexos: { pina: { com_atual: { h: 10, m: 20 } } } });
  assert.equal((await estat()).rol.comungantes, e.rol.comungantes - dela(r).com_atual.t + 30);
  await ok('PUT', `/relatorio-anual/${y}`, { valores: {}, anexos: { pina: { com_atual: null } } });

  // Retirada do relatório, a gente dela passa a contar na igreja: ninguém some.
  const sem = await ok('DELETE', `/relatorio-anual/${y}/anexos/pina`);
  assert.equal(sem.valores.com_atual.t, r.valores.com_atual.t + dela(r).com_atual.t);
  await ok('POST', `/relatorio-anual/${y}/anexos`, { nome: 'Pina' });
  assert.equal((await ok('GET', `/relatorio-anual/${y}`)).valores.com_atual.t, r.valores.com_atual.t);

  // Congregação em que a última pessoa saiu durante o ano: o relatório dela mostra a saída, mas ela já não é contada.
  const ultimo = await membro({ nome: 'Lia Farol', nascimento: '1950-01-01', genero: 'F', congregacao: 'Farol' });
  await ok('POST', `/membros/${ultimo}/movimentacoes`, { tipo: 'falecimento', data: `${y}-08-08`, confirmar: true });
  const f = await ok('GET', `/relatorio-anual/${y}`);
  const farol = f.anexos.find((a) => a.chave === 'farol').valores;
  assert.deepEqual([farol.com_anterior.t, farol.dem_com_falecimento.t, farol.com_atual.t], [1, 1, 0]);
  assert.equal(f.valores.congregacoes, r.valores.congregacoes);
  assert.equal(f.valores.dem_com_falecimento.t, r.valores.dem_com_falecimento.t);
  // Desfaz os oficiais, para os próximos testes.
  db().prepare('DELETE FROM mandatos').run();
  db().prepare('DELETE FROM oficios').run();
});

test('formulário completo: nomes dos mandatos, caixas postais, telefone da igreja e reuniões da congregação', async () => {
  const { db } = await import('../server/db.js');
  for (const [nome, funcao] of [['José Carlos de Almeida Prado', 'presbitero'], ['Davi Lima', 'diacono']]) {
    const o = db().prepare('INSERT INTO oficios (nome_livre, oficio) VALUES (?, ?)').run(nome, funcao).lastInsertRowid;
    db().prepare('INSERT INTO mandatos (oficio_id, funcao, inicio, fim_previsto) VALUES (?, ?, ?, ?)').run(o, funcao, `${ANO - 4}-03-01`, `${ANO + 1}-03-01`);
  }
  let r = await ok('GET', `/relatorio-anual/${ANO}`);
  assert.equal(r.valores.mandatos_quais, 'Davi Lima / José Carlos de Almeida Prado'.split(' / ').reverse().join(' / '));
  assert.equal(r.valores.sec_telefone_igreja, '(81) 3222-1111');
  r = await ok('PUT', `/relatorio-anual/${ANO}`, {
    valores: { ident_caixa_postal: '12', ident_caixa_postal_cep: '50001970', sec_caixa_postal: '34', sec_caixa_postal_cep: '50002-970', sec_celular: '(81) 98888-7777', sec_telefone: '(11) 3000-0000' },
    anexos: { 'boa-vista': { congregacoes: 0, reunioes_mesa: 5, reunioes_comissao_contas: 2, mandatos_quais: 'Rui Melo' } },
  });
  const m = abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO }));
  const [c, e] = [0, 2].map((i) => m.folha(i));
  const a = abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO, anexo: 'boa-vista' })).folha(1);
  assert.equal(c.valor('R44'), 'José Carlos de Almeida Prado / Davi Lima');
  assert.equal(c.valor('AB10'), '50001-970');
  assert.equal(e.valor('AB10'), '50001-970');
  assert.deepEqual([e.valor('Y76'), e.valor('AB76'), e.valor('P77'), e.valor('K77')], ['34', '50002-970', '3222-1111', '(11) 3000-0000']);
  assert.deepEqual([a.valor('U17'), a.valor('M39'), a.valor('M40'), a.valor('R44'), a.valor('M36')], [0, 5, 2, 'Rui Melo', null]);
  // Nome comprido: a letra diminui para caber, sem perder a proteção da célula.
  await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { mandatos_quais: 'Nome bem comprido de oficial '.repeat(5).trim() } });
  const longo = abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO }));
  const xf = longo.estilos.brutos[longo.folha(0).cels.get('R44').s];
  assert.match(xf, /shrinkToFit="1"/);
  assert.match(xf, /<protection locked="0"\/>/);
  assert.equal(xf.match(/applyAlignment/g).length, 1);
  await ok('PUT', `/relatorio-anual/${ANO}`, { valores: { mandatos_quais: null } });
});

test('modelo com fórmula no lugar de uma resposta (ano do cadastro, 2025): aceito em branco e gerado sem lista de fórmulas quebrada', async () => {
  await ok('PUT', '/relatorio-anual/modelos/igreja', undefined, modeloFalso('igreja', { anoLigado: true, celulas: { R3: '2025', L4: 'Sínodo de Outra Região', AC5: 'XYZ' } }));
  const m = abrir(await ok('POST', '/relatorio-anual/planilha', { ano: ANO }));
  assert.equal(m.folha(2).valor('R3'), ANO);
  assert.equal(m.folha(0).valor('R3'), ANO);
  assert.equal(m.folha(0).valor('L4'), 'Sínodo Teste', 'o que o presbitério deixou escrito dá lugar ao da igreja');
  assert.equal(m.folha(2).cels.get('R3').f, null);
  assert.ok(!m.zip.has('xl/calcChain.xml'));
  assert.doesNotMatch(m.texto('xl/_rels/workbook.xml.rels'), /calcChain/);
  assert.match(m.texto('xl/_rels/workbook.xml.rels'), /sheet3\.xml/);
  assert.doesNotMatch(m.texto('[Content_Types].xml'), /calcChain/);
  assert.match(m.texto('[Content_Types].xml'), /workbook\.xml/);
  await ok('PUT', '/relatorio-anual/modelos/igreja', undefined, igreja);
});

test('ministro: sob a senha do gabinete, com os números da Área pastoral', async () => {
  await recusa(423, 'GET', `/gabinete/relatorio/${ANO}`);
  await recusa(423, 'POST', '/gabinete/relatorio/planilha', { ano: ANO });
  await ok('POST', '/areas/gabinete/criar', { senha: GAB });
  assert.equal((await ok('GET', `/gabinete/relatorio/${ANO}`)).oficio, null);
  await ok('POST', '/governo/oficios', { nome_livre: 'Elias Nunes', oficio: 'ministro' });
  const { db } = await import('../server/db.js');
  const id = db().prepare("SELECT id FROM oficios WHERE oficio = 'ministro'").get().id;
  const ato = (tipo, data, extra = {}) => ok('POST', `/pastoral/${id}/atos`, { tipo, data, ...extra });
  await ato('culto', `${ANO}-02-02`, { combinado: true });
  await ato('pregacao', `${ANO}-02-09`);
  await ato('santa_ceia', `${ANO}-03-02`);
  await ato('ceia_enfermo', `${ANO}-03-03`);
  await ato('profissao_fe', `${ANO}-04-20`, { quantidade: 2 });
  await ato('visita', `${ANO}-05-01`);
  await ok('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: `${ANO}-05-02`, vinculo: 'solto', conselheiro_oficio_id: id, registrar_ato: false });
  await ok('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: `${ANO}-05-03`, vinculo: 'solto', conselheiro_oficio_id: id });
  let r = await ok('GET', `/gabinete/relatorio/${ANO}`);
  const v = r.valores;
  assert.equal(v.pregacoes, 2);
  assert.equal(v.santas_ceias, 2);
  assert.equal(v.profissoes_fe, 1);
  assert.equal(v.profissoes_batismos, 1, 'um dos dois foi batizado no mesmo dia');
  assert.equal(v.visitas_lares, 1);
  assert.equal(v.aconselhamentos, 2);
  assert.equal(v.nome, 'Rev. Elias Nunes');
  assert.equal(v.sigla_sinodo, 'STE');
  assert.equal(v.ferias, undefined, 'sem registro de férias o Rol não conclui nada');

  await recusa(400, 'PUT', `/gabinete/relatorio/${ANO}`, { valores: {} });
  r = await ok('PUT', `/gabinete/relatorio/${ANO}`, { oficio: id, valores: { pregacoes: 90, estado_civil: 'casado', dedicacao: 'integral', lid_resultado: 'razoaveis', lid_plano_igreja: 'Curso de oficiais' } });
  assert.equal(r.valores.pregacoes, 90);
  assert.deepEqual(r.ajustados, ['pregacoes']);
  const seguinte = await ok('GET', `/gabinete/relatorio/${ATUAL}`);
  assert.equal(seguinte.valores.estado_civil, 'casado', 'dados pessoais se repetem');
  assert.equal(seguinte.valores.lid_plano_igreja, undefined);
  assert.equal(seguinte.anterior.lid_plano_igreja, 'Curso de oficiais', 'o plano do ano anterior fica para consulta');

  await ok('PUT', '/relatorio-anual/modelos/ministro', undefined, modeloFalso('ministro'));
  const m = abrir(await ok('POST', '/gabinete/relatorio/planilha', { ano: ANO, oficio: id }));
  assert.equal(m.folha(0).valor('B65'), 90);
  assert.deepEqual(marcadas(m, 0), ['B7', 'C12', 'D34']);
  const st = m.estilos.xfs;
  for (const c of ['C108', 'C109', 'F108', 'D110', 'D111']) assert.equal(st[m.folha(0).cels.get(c).s].v, 'center', `${c} no meio da altura`);
  assert.equal(st[m.folha(0).cels.get('A30').s].v, 'justify', 'os outros campos não mudam');
  assert.equal((await ok('GET', `/gabinete/relatorio/${ANO}/paginas?oficio=${id}`)).paginas.length, 1);

  // Nada do que é do ministro fica no banco da igreja nem na exportação comum.
  await ok('POST', '/areas/gabinete/fechar');
  await recusa(423, 'GET', `/gabinete/relatorio/${ANO}`);
  await recusa(423, 'GET', `/gabinete/relatorio/${ANO}/paginas`);
  assert.ok(!Buffer.from(db().serialize()).includes('Curso de oficiais'));
  await ok('POST', '/areas/gabinete/abrir', { senha: GAB });
  assert.equal((await ok('GET', `/gabinete/relatorio/${ANO}`)).valores.pregacoes, 90);
});

test('gerar planilha não regrava o arquivo da igreja', async () => {
  const arq = fs.readdirSync(path.join(process.env.ROL_DADOS, 'perfis')).map((f) => path.join(process.env.ROL_DADOS, 'perfis', f)).find((f) => f.endsWith('.sipb'));
  const antes = fs.readFileSync(arq);
  await ok('POST', '/relatorio-anual/planilha', { ano: ANO });
  await ok('POST', '/gabinete/relatorio/planilha', { ano: ANO });
  assert.ok(antes.equals(fs.readFileSync(arq)));
  assert.ok(!antes.includes('Curso de oficiais'));
});

test('tesouraria: categorias prontas passam para as linhas novas; as da igreja ficam como estão', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { ESQUEMA_TESOURARIA, migrarTesouraria } = await import('../server/tesouraria/esquema.js');
  const b = new DatabaseSync(':memory:');
  b.exec(ESQUEMA_TESOURARIA);
  b.exec(`INSERT INTO meta VALUES ('versao', '1');
    INSERT INTO categorias (nome, tipo, grupo) VALUES ('Dízimos','receita','rec_dizimos'), ('Ofertas dos cultos','receita','rec_dizimos'), ('Ofertas missionárias','receita','rec_especificas'),
      ('Cantina','receita','rec_especificas'), ('Outras despesas','despesa','desp_patrimonio'), ('Assistência social (diaconia)','despesa','desp_causas_locais')`);
  migrarTesouraria(b);
  const g = Object.fromEntries(b.prepare('SELECT nome, grupo FROM categorias').all().map((c) => [c.nome, c.grupo]));
  assert.deepEqual(g, { Dízimos: 'rec_dizimos', 'Ofertas dos cultos': 'rec_ofertas', 'Ofertas missionárias': 'rec_missionarias', Cantina: 'rec_especificas', 'Outras despesas': 'desp_patrimonio', 'Assistência social (diaconia)': 'desp_social' });
  b.exec("UPDATE categorias SET grupo = 'rec_dizimos' WHERE nome = 'Ofertas dos cultos'");
  migrarTesouraria(b);
  assert.equal(b.prepare("SELECT grupo FROM categorias WHERE nome = 'Ofertas dos cultos'").get().grupo, 'rec_dizimos', 'a troca é feita uma vez só');
});
