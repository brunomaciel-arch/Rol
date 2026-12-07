import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derivarEstado, tiposPermitidos, avisosLancamento } from '../server/regras/situacao.js';
import { gerarAssembleia, maioria } from '../server/regras/assembleia.js';
import { quorumConselho, fimPrevisto, estadoMandato, elegibilidadeOficial } from '../server/regras/oficiais.js';
import { idade, somarMeses } from '../server/regras/datas.js';

let seq = 1;
const ev = (tipo, data, extra = {}) => ({ id: seq++, tipo, data, ...extra });
const REF = '2026-12-06';

test('datas: idade e soma de meses', () => {
  assert.equal(idade('2008-12-06', REF), 18);
  assert.equal(idade('2008-12-07', REF), 17);
  assert.equal(somarMeses('2026-01-31', 1), '2026-02-28');
});

test('não comungante vira comungante pela profissão de fé', () => {
  const p = { nascimento: '2010-05-01', batismo_tipo: 'infancia' };
  const evs = [ev('batismo_infancia', '2010-08-01'), ev('profissao_fe', '2025-06-01')];
  const e = derivarEstado(p, evs, {}, REF);
  assert.equal(e.rol, 'comungante');
  assert.equal(e.situacao, 'plena_comunhao');
  assert.equal(e.dataAdmissao, '2010-08-01');
  assert.equal(e.dataRecepcao, '2025-06-01');
});

test('não comungante com 18 anos gera alerta de maioridade (CI art. 24 c)', () => {
  const p = { nascimento: '2007-01-01' };
  const e = derivarEstado(p, [ev('batismo_infancia', '2007-03-01')], {}, REF);
  assert.ok(e.alertas.some((a) => a.codigo === 'maioridade'));
  assert.equal(tiposPermitidos(e, p).maioridade.permitido, true);
});

test('sob processo: carta e exclusão a pedido bloqueadas (CI art. 23 §1)', () => {
  const p = { nascimento: '1980-01-01' };
  const e = derivarEstado(p, [ev('profissao_fe_batismo', '2000-01-01'), ev('processo_instaurado', '2026-10-01')], {}, REF);
  const perm = tiposPermitidos(e, p);
  assert.equal(perm.carta_expedida.permitido, false);
  assert.equal(perm.exclusao_pedido.permitido, false);
  assert.equal(e.situacao, 'sob_processo');
  assert.equal(e.plenaComunhao, true);
});

test('afastamento e restauração (CD art. 9 b; 134)', () => {
  const p = { nascimento: '1980-01-01' };
  const base = [ev('profissao_fe_batismo', '2000-01-01'), ev('afastamento', '2025-01-01', { data_fim: '2025-07-01' })];
  const e1 = derivarEstado(p, base, {}, REF);
  assert.equal(e1.situacao, 'afastado');
  assert.ok(e1.alertas.some((a) => a.codigo === 'fim_afastamento'));
  const e2 = derivarEstado(p, [...base, ev('restauracao', '2026-01-10')], {}, REF);
  assert.equal(e2.situacao, 'plena_comunhao');
});

test('retificação anula lançamento sem apagá-lo', () => {
  const p = { nascimento: '1980-01-01' };
  const a = ev('profissao_fe_batismo', '2000-01-01');
  const f = ev('falecimento', '2026-01-01');
  const e = derivarEstado(p, [a, f, ev('retificacao', '2026-01-02', { retifica_id: f.id })], {}, REF);
  assert.equal(e.noRol, true);
});

test('transferência: carta pendente mantém no rol; efetivada desliga', () => {
  const p = { nascimento: '1980-01-01' };
  const base = [ev('profissao_fe_batismo', '2000-01-01'), ev('carta_expedida', '2026-01-01', { igreja_relacionada: 'IP Central' })];
  const e1 = derivarEstado(p, base, {}, REF);
  assert.equal(e1.noRol, true);
  assert.ok(e1.alertas.some((a) => a.codigo === 'carta_vencida'));
  const e2 = derivarEstado(p, [...base, ev('transferencia_efetivada', '2026-02-01')], {}, REF);
  assert.equal(e2.situacao, 'transferido');
});

test('rol separado: exclusão por ausência só após inscrição; aviso antes de 2 anos', () => {
  const p = { nascimento: '1980-01-01' };
  const e0 = derivarEstado(p, [ev('profissao_fe_batismo', '2000-01-01')], {}, REF);
  assert.equal(tiposPermitidos(e0, p).exclusao_ausencia.permitido, false);
  const e1 = derivarEstado(p, [ev('profissao_fe_batismo', '2000-01-01'), ev('rol_separado', '2026-01-01')], {}, REF);
  assert.equal(tiposPermitidos(e1, p).exclusao_ausencia.permitido, true);
  assert.equal(avisosLancamento('exclusao_ausencia', { data: REF }, e1).length, 1);
});

test('quórum do Conselho (EST art. 32–33)', () => {
  const q = quorumConselho(1, 9);
  assert.equal(q.reuniao.presbiteros, 3);
  assert.equal(q.administrativo.minimo, 6);
  assert.equal(quorumConselho(1, 3).reuniao.presbiteros, 2);
});

test('mandatos: 5 anos e aviso de 3 meses (CI art. 54)', () => {
  const fim = fimPrevisto('presbitero', '2022-01-15', {});
  assert.equal(fim, '2027-01-15');
  assert.equal(estadoMandato({ inicio: '2022-01-15', fim_previsto: fim }, {}, REF).codigo, 'renovar');
  assert.equal(fimPrevisto('pastor_auxiliar', '2026-03-01'), '2027-03-01');
});

test('elegibilidade ao oficialato (CI art. 13; 25 §2)', () => {
  const homem = { genero: 'M', civilmente_capaz: 1, nascimento: '1990-01-01' };
  const e = derivarEstado(homem, [ev('profissao_fe_batismo', '2026-08-01')], {}, REF);
  const r = elegibilidadeOficial(homem, e, {}, REF);
  assert.equal(r.elegivel, false); // carência de 1 ano
  const mulher = { ...homem, genero: 'F' };
  const e2 = derivarEstado(mulher, [ev('profissao_fe_batismo', '2000-01-01')], {}, REF);
  assert.equal(elegibilidadeOficial(mulher, e2, {}, REF).elegivel, false);
});

test('assembleia: matéria civil exige maioridade; quórum de 1/3 na AGE', () => {
  const mk = (id, nascimento, eventos, extra = {}) => {
    const pessoa = { id, nome: `M${id}`, nascimento, civilmente_capaz: 1, genero: 'M', ...extra };
    return { pessoa, estado: derivarEstado(pessoa, eventos, {}, REF) };
  };
  const membros = [
    mk(1, '1980-01-01', [ev('profissao_fe_batismo', '2000-01-01')]),
    mk(2, '2010-01-01', [ev('batismo_infancia', '2010-02-01'), ev('profissao_fe', '2025-01-01')]), // 16 anos, comungante
    mk(3, '1970-01-01', [ev('profissao_fe_batismo', '2000-01-01'), ev('afastamento', '2026-01-01')]),
    mk(4, '1975-01-01', [ev('profissao_fe_batismo', '2000-01-01')], { congregacao: 'Congregação Vila Nova' }),
  ];
  const eleicao = gerarAssembleia(membros, { tipo: 'extraordinaria', materias: ['eleicao_presbitero'], data: REF });
  assert.equal(eleicao.votantes.length, 3); // menor comungante vota em eleição
  assert.equal(eleicao.quorum.arroladosSede, 3);
  assert.equal(eleicao.quorum.primeiraConvocacao, 1);
  const imoveis = gerarAssembleia(membros, { tipo: 'extraordinaria', materias: ['imoveis'], data: REF });
  assert.equal(imoveis.votantes.length, 2);
  assert.equal(maioria(41), 21);
  assert.equal(maioria(40), 21);
});

// ---------------- Área pastoral ----------------
import { alertasLicencas, consolidar, panorama, diasLicenca, rotuloAto } from '../server/regras/pastoral.js';

test('pastoral: ausência acima de 10 dias exige licença do Conselho (CI art. 39)', () => {
  const sem = alertasLicencas([{ tipo: 'ausencia', inicio: '2026-03-01', fim: '2026-03-15', autorizacao: null }], REF);
  assert.equal(sem.alertas.length, 1);
  const com = alertasLicencas([{ tipo: 'ausencia', inicio: '2026-03-01', fim: '2026-03-15', autorizacao: 'Ata 12' }], REF);
  assert.equal(com.alertas.length, 0);
  assert.equal(diasLicenca({ inicio: '2026-03-01', fim: '2026-03-10' }), 10);
});

test('pastoral: férias acima de um mês no ano e licença particular acima de 2 anos (CI art. 40; 42)', () => {
  const r = alertasLicencas([
    { tipo: 'ferias', inicio: '2026-01-01', fim: '2026-01-20' },
    { tipo: 'ferias', inicio: '2026-07-01', fim: '2026-07-20' },
  ], REF);
  assert.equal(r.feriasAno, 40);
  assert.ok(r.alertas.some((a) => a.base === 'CI art. 40'));
  const l = alertasLicencas([
    { tipo: 'licenca_interesse', inicio: '2023-01-01', fim: '2023-12-31' },
    { tipo: 'licenca_interesse', inicio: '2024-01-01', fim: '2025-06-30' },
  ], REF);
  assert.ok(l.alertas.some((a) => a.base === 'CI art. 42'));
});

test('pastoral: relatório consolida por atribuição e soma quantidades', () => {
  const atos = [
    { tipo: 'pregacao', data: '2026-11-01' },
    { tipo: 'pregacao', data: '2026-11-08' },
    { tipo: 'santa_ceia', data: '2026-11-01', quantidade: 60 },
    { tipo: 'visita_enfermo', data: '2026-11-03' },
  ];
  const g = consolidar(atos);
  assert.deepEqual(g.map((x) => x.atribuicao), ['palavra', 'sacramentos', 'assistencia']);
  assert.equal(g[0].itens[0].vezes, 2);
  assert.equal(g[1].itens[0].quantidade, 60);
  assert.equal(panorama(atos).palavra.ultimo, '2026-11-08');
});

test('pastoral: pregação unida à direção do culto conta nas duas atribuições', () => {
  const atos = [
    { tipo: 'culto', combinado: 1, data: '2026-11-01', quantidade: 80 },
    { tipo: 'pregacao', combinado: 0, data: '2026-11-04' },
  ];
  const g = consolidar(atos);
  const pregacao = g.find((x) => x.atribuicao === 'palavra').itens[0];
  const culto = g.find((x) => x.atribuicao === 'culto').itens[0];
  assert.equal(pregacao.vezes, 2);
  assert.equal(pregacao.combinados, 1);
  assert.equal(culto.vezes, 1);
  assert.equal(culto.quantidade, 80); // presentes contados uma vez, no culto
  assert.equal(panorama(atos).palavra.total, 2);
  assert.equal(rotuloAto(atos[0]), 'Pregação e direção de culto');
});

test('pastoral: reunião de concílio (CI art. 60) e capelania separadas por modalidade', () => {
  const g = consolidar([
    { tipo: 'reuniao_concilio', subtipo: 'presbiterio', data: '2026-03-01' },
    { tipo: 'reuniao_concilio', subtipo: 'conselho', data: '2026-03-02' },
    { tipo: 'reuniao_concilio', subtipo: 'conselho', data: '2026-03-09' },
    { tipo: 'capelania', subtipo: 'militar', data: '2026-03-03', quantidade: 40 },
  ]);
  const gov = g.find((x) => x.atribuicao === 'governo').itens;
  assert.deepEqual(gov.map((i) => [i.subtipo, i.vezes]), [['conselho', 2], ['presbiterio', 1]]);
  const cap = g.find((x) => x.atribuicao === 'capelania').itens[0];
  assert.equal(cap.rotulo, 'Capelania — Militar');
  assert.equal(cap.quantidade, 40);
});

// ---------------- Proteção por senha ----------------
import { gerarSenha, normalizarSenha, derivarChave, novoSal, cifrar, abrirComSenha, ehArquivoProtegido, senhasIguais } from '../server/cripto.js';

test('senha: aleatória, única e no formato XXXX-XXXX-XXXX-XXXX-XXXX-XXXX sem caracteres ambíguos', () => {
  const senhas = new Set(Array.from({ length: 200 }, gerarSenha));
  assert.equal(senhas.size, 200);
  for (const s of senhas) assert.match(s, /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){5}$/);
  assert.equal(normalizarSenha('abcd-efgh ijkm'), 'ABCDEFGHIJKM');
  assert.ok(senhasIguais('ab12-cd34', 'AB12CD34'));
});

test('cifra: arquivo .sipb só abre com a senha certa e não expõe o conteúdo', () => {
  const senha = gerarSenha();
  const sal = novoSal();
  const conteudo = Buffer.from('SQLite format 3\0 … Maria da Silva, rua tal, 123');
  const arq = cifrar(conteudo, derivarChave(senha, sal), sal);
  assert.ok(ehArquivoProtegido(arq));
  assert.equal(arq.includes(Buffer.from('Maria')), false);
  assert.deepEqual(abrirComSenha(arq, senha.toLowerCase()).dados, conteudo);
  assert.throws(() => abrirComSenha(arq, gerarSenha()), /Senha incorreta/);
  const adulterado = Buffer.from(arq);
  adulterado[adulterado.length - 1] ^= 1;
  assert.throws(() => abrirComSenha(adulterado, senha), /Senha incorreta/);
});
