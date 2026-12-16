// Fluxo completo: família por vínculo, cadastros em aberto, formulário cifrado e fila.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PASTA = fs.mkdtempSync(path.join(os.tmpdir(), 'sipb-teste-'));
process.env.ROL_DADOS = PASTA;
const { atender } = await import('../server/app.js');
const { criarPerfil, fecharConexao, iniciar } = await import('../server/db.js');
const { candidatos, diferencas, normalizarNome } = await import('../server/familia.js');
const { db } = await import('../server/db.js');

const chamar = async (metodo, url, corpo, binario) => {
  const r = await atender({ metodo, url, corpo, binario });
  if (r.status >= 400) throw new Error(`${metodo} ${url} → ${r.status}: ${JSON.stringify(r.corpo)}`);
  return r;
};

/** Faz exatamente o que o formulário faz no navegador (WebCrypto). */
async function cifrarComoFormulario(html, payload) {
  // Sem depender de quebra de linha (LF no Linux, CRLF no Windows).
  const achado = /(?:const|let) CFG = (\{[\s\S]*?\});/.exec(html);
  assert.ok(achado, 'configuração não encontrada no formulário gerado');
  const cfg = JSON.parse(achado[1]);
  const { subtle } = globalThis.crypto;
  const pub = await subtle.importKey('spki', Buffer.from(cfg.chave, 'base64'), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const chave = await subtle.encrypt({ name: 'RSA-OAEP' }, pub, await subtle.exportKey('raw', aes));
  const dados = await subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify(payload)));
  const b = (x) => Buffer.from(x).toString('base64');
  return Buffer.from(JSON.stringify({ formato: 'secretaria-ipb-cadastro', versao: 1, igreja: cfg.impressao, envio: payload.envio, chave: b(chave), iv: b(iv), dados: b(dados) }));
}

before(() => iniciar() || criarPerfil('Igreja Teste', { cidade: 'Campinas', uf: 'SP' }));
after(() => {
  fecharConexao();
  fs.rmSync(PASTA, { recursive: true, force: true });
});

test('semelhança de nomes e diferenças de cadastro', () => {
  assert.equal(normalizarNome('  Presb. JOSÉ  da Silva '), 'jose da silva');
  assert.deepEqual(diferencas({ nome: 'Ana', telefone: null, email: 'a@x.com' }, { nome: 'Ana', telefone: '1199', email: 'b@x.com' }).map((d) => [d.campo, d.vazio]), [
    ['telefone', true],
    ['email', false],
  ]);
});

let joao;
test('membro com família: cônjuge em aberto, filho cadastrado junto, pai existente', async () => {
  const pai = (await chamar('POST', '/membros', { pessoa: { nome: 'Antônio Pereira', genero: 'M', nascimento: '1950-01-01' }, semVinculo: true })).corpo.id;
  joao = (
    await chamar('POST', '/membros', {
      pessoa: { nome: 'João Pereira', genero: 'M', nascimento: '1980-03-10', estado_civil: 'casado', data_casamento: '2005-06-01' },
      admissao: { tipo: 'profissao_fe_batismo', data: '2010-01-10' },
      familia: {
        conjuge: { novo: { nome: 'Maria Souza Pereira' }, aberto: true },
        pai: { id: pai },
        filhos: [{ novo: { nome: 'Lucas Pereira', nascimento: '2010-04-04', genero: 'M' } }],
      },
    })
  ).corpo.id;
  const f = (await chamar('GET', `/membros/${joao}`)).corpo;
  assert.equal(f.familia.conjuge.nome, 'Maria Souza Pereira');
  assert.equal(f.familia.conjuge.cadastro_aberto, true);
  assert.equal(f.familia.pai.id, pai);
  assert.equal(f.familia.filhos.length, 1);
  // vínculos recíprocos
  const maria = (await chamar('GET', `/membros/${f.familia.conjuge.id}`)).corpo;
  assert.equal(maria.familia.conjuge.id, joao);
  assert.equal(maria.pessoa.data_casamento, '2005-06-01');
  assert.equal(maria.familia.citado_por.id, joao);
  const lucas = (await chamar('GET', `/membros/${f.familia.filhos[0].id}`)).corpo;
  assert.equal(lucas.familia.pai.id, joao);
  assert.equal(lucas.familia.mae.id, maria.pessoa.id, 'o cônjuge do titular vira o outro genitor');
  // quem não foi recebido fica em "Sem vínculo", fora do rol e do histórico
  const sem = (await chamar('GET', '/membros?escopo=sem_vinculo')).corpo.map((m) => m.nome);
  assert.ok(sem.includes('Maria Souza Pereira') && sem.includes('Lucas Pereira'));
  assert.equal((await chamar('GET', '/membros?escopo=historico')).corpo.length, 0);
});

test('formulário personalizado → arquivo cifrado → fila → aplicar completa o cadastro em aberto', async () => {
  const maria = (await chamar('GET', `/membros/${joao}`)).corpo.familia.conjuge;
  const r = await chamar('POST', '/cadastros/formulario', { alvo_id: maria.id });
  assert.match(r.arquivo, /Maria Souza Pereira\.html$/);
  const html = r.binario.toString('utf8');
  assert.ok(!html.includes('form_chave_privada') && !html.includes('PRIVATE KEY'), 'o formulário não pode levar a chave privada');
  assert.ok(html.includes("connect-src 'none'"));

  const payload = {
    versao: 1,
    envio: 'abc123def4567890',
    enviado_em: new Date().toISOString(),
    alvo_id: maria.id,
    titular: { nome: 'Maria Souza Pereira', nascimento: '1982-08-15', genero: 'F', telefone: '(19) 99999-0000', email: 'maria@exemplo.com', estado_civil: 'casado' },
    situacao_declarada: 'deseja',
    igreja_anterior: 'IP Central',
    familia: {
      conjuge: { modo: 'completo', dados: { nome: 'João Pereira', membro: true } },
      mae: { modo: 'aberto', dados: { nome: 'Rita Souza' } },
      filhos: [{ modo: 'completo', dados: { nome: 'Lucas Pereira', nascimento: '2010-04-04', genero: 'M' } }, { modo: 'aberto', dados: { nome: 'Clara Pereira', genero: 'F' } }],
    },
    consentimento: { aceito: true, em: new Date().toISOString() },
  };
  const arquivo = await cifrarComoFormulario(html, payload);
  const imp = (await chamar('POST', '/cadastros/importar', undefined, arquivo)).corpo;
  assert.ok(imp.id);
  // o mesmo arquivo de novo não duplica
  assert.equal((await chamar('POST', '/cadastros/importar', undefined, arquivo)).corpo.duplicado, true);
  // arquivo adulterado é recusado
  const adulterado = JSON.parse(arquivo.toString());
  adulterado.dados = Buffer.from('x'.repeat(64)).toString('base64');
  assert.equal((await atender({ metodo: 'POST', url: '/cadastros/importar', binario: Buffer.from(JSON.stringify(adulterado)) })).status, 422);

  assert.equal((await chamar('GET', '/cadastros/config')).corpo.pendentes, 1);
  const det = (await chamar('GET', `/cadastros/${imp.id}`)).corpo;
  assert.equal(det.alvo.id, maria.id);
  assert.deepEqual(det.titular.sugestao, { acao: 'vincular', id: maria.id });
  const conj = det.familiares.find((f) => f.papel === 'conjuge');
  assert.deepEqual(conj.sugestao, { acao: 'vincular', id: joao }, 'reconhece o cônjuge já cadastrado');
  const lucas = det.familiares.find((f) => f.dados.nome === 'Lucas Pereira');
  assert.equal(lucas.sugestao.acao, 'vincular', 'reconhece o filho já cadastrado (nome + nascimento)');
  const clara = det.familiares.find((f) => f.dados.nome === 'Clara Pereira');
  assert.equal(clara.sugestao.acao, 'aberto');

  const comp = det.titular.comparacoes.find((c) => c.id === maria.id);
  const campos = comp.diferencas.map((d) => d.campo);
  const familiares = Object.fromEntries(det.familiares.map((f) => [f.chave, f.sugestao]));
  const res = (await chamar('POST', `/cadastros/${imp.id}/aplicar`, { titular: { acao: 'vincular', id: maria.id, campos }, familiares })).corpo;
  assert.equal(res.titular, maria.id);
  assert.deepEqual(res.criados.map((c) => c.nome).sort(), ['Clara Pereira', 'Rita Souza']);

  const m = (await chamar('GET', `/membros/${maria.id}`)).corpo;
  assert.equal(m.pessoa.cadastro_aberto, false, 'cadastro em aberto foi completado, não duplicado');
  assert.equal(m.pessoa.telefone, '(19) 99999-0000');
  assert.equal(m.familia.conjuge.id, joao);
  assert.equal(m.familia.mae.nome, 'Rita Souza');
  assert.equal(m.familia.mae.cadastro_aberto, true);
  assert.deepEqual(m.familia.filhos.map((f) => f.nome).sort(), ['Clara Pereira', 'Lucas Pereira']);
  assert.equal(db().prepare("SELECT COUNT(*) n FROM pessoas WHERE nome = 'Lucas Pereira'").get().n, 1);
  // a fila não guarda mais o conteúdo bruto
  const linha = db().prepare('SELECT dados, status FROM cadastros_pendentes WHERE id = ?').get(imp.id);
  assert.equal(linha.status, 'aplicado');
  assert.equal(linha.dados, '{}');
});

test('cadastro novo sem vínculo prévio e descarte', async () => {
  const html = (await chamar('POST', '/cadastros/formulario', {})).binario.toString('utf8');
  const novo = await cifrarComoFormulario(html, {
    envio: 'novo0000000000001',
    titular: { nome: 'Paulo Andrade', nascimento: '1990-02-02', genero: 'M' },
    situacao_declarada: 'frequentador',
    familia: { filhos: [] },
  });
  const id = (await chamar('POST', '/cadastros/importar', undefined, novo)).corpo.id;
  const det = (await chamar('GET', `/cadastros/${id}`)).corpo;
  assert.equal(det.titular.sugestao.acao, 'novo');
  const res = (await chamar('POST', `/cadastros/${id}/aplicar`, { titular: { acao: 'novo' } })).corpo;
  const p = (await chamar('GET', `/membros/${res.titular}`)).corpo;
  assert.equal(p.estado.situacao, 'nao_membro', 'entra sem vínculo: a recepção é ato do Conselho');
  assert.match(p.pessoa.observacoes, /Frequenta a igreja/);

  const outro = await cifrarComoFormulario(html, { envio: 'descarte000000001', titular: { nome: 'Teste Descarte' }, familia: {} });
  const idD = (await chamar('POST', '/cadastros/importar', undefined, outro)).corpo.id;
  await chamar('POST', `/cadastros/${idD}/descartar`, { motivo: 'teste' });
  const lista = (await chamar('GET', '/cadastros?status=descartado')).corpo;
  assert.equal(lista[0].nome, 'Teste Descarte');
  assert.equal(lista[0].resultado.motivo, 'teste');
});

test('candidatos encontram duplicados prováveis', () => {
  const c = candidatos(db(), { nome: 'Joao Pereira', nascimento: '1980-03-10' });
  assert.equal(c[0].nome, 'João Pereira');
  assert.ok(c[0].pontos >= 85);
});
