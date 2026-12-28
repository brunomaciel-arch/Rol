// Camada de banco: SQLite embutido no Electron (node:sqlite), sem dependências nativas.
//
// Cada igreja é um arquivo .sipb em dados/perfis/, com o banco inteiro cifrado (ver cripto.js).
// Ao abrir a igreja com a senha, o banco é decifrado SOMENTE para a memória; toda alteração
// é gravada de volta, cifrada, por persistir(). Nenhum dado de membro fica em claro no disco.
//
// Ao lado de cada .sipb há um <id>.json com o que a tela inicial precisa mostrar (nome,
// cidade, presbitério, quantidade de membros) — nenhum dado pessoal.
//
// Os arquivos anexados aos documentos ficam em dados/anexos/<id>/, cada um cifrado (ver anexos.js).
//
// Arquivos .db de versões anteriores (sem senha) aparecem na lista e são protegidos ao abrir.

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { derivarEstado } from './regras/situacao.js';
import { pastaDadosPadrao } from './caminho-dados.js';
import { DIR_ANEXOS, dirAnexos, absorverAnexos, recuperarAnexos, imagemComAnexos, limparSemUso } from './anexos.js';
import {
  gerarSenha, formatarSenha, cifrarArquivo, abrirComSenha, senhasIguais, ehArquivoProtegido, gerarParChavesFormulario,
  novaSessao, comRecuperacao, temRecuperacao, gerarChaveRecuperacao, abrirComChaveDados,
} from './cripto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(__dirname, '..');
export const DIR_DADOS = pastaDadosPadrao();
export const DIR_PERFIS = path.join(DIR_DADOS, 'perfis');
export const DIR_BACKUPS = path.join(DIR_DADOS, 'backups');
const ARQ_ULTIMO = path.join(DIR_DADOS, 'perfil-ativo.txt');
const SCHEMA = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
export const VERSAO_ESQUEMA = 9;
export const EXT = '.sipb';

let conexao = null;
let perfilAtivo = null;
let sessao = null; // { chaveDados, cofres } — chave do banco aberto; nunca vai para o disco em claro

// Quem precisa saber que a igreja vai ser fechada ou trocada (áreas com senha própria, nuvem).
const ouvintesFechar = [];
export const aoFecharIgreja = (fn) => ouvintesFechar.push(fn);
function avisarFechamento() {
  for (const fn of ouvintesFechar) {
    try {
      fn(perfilAtivo);
    } catch {
      /* um ouvinte nunca impede o fechamento */
    }
  }
}

export function iniciar() {
  for (const d of [DIR_DADOS, DIR_PERFIS, DIR_BACKUPS]) fs.mkdirSync(d, { recursive: true });
}

export function slugify(nome) {
  return (
    nome
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'igreja'
  );
}

function validarId(id) {
  if (!/^[a-z0-9-]+$/.test(id || '')) throw erro(400, 'Identificador de igreja inválido.');
  return id;
}
export const arquivoProtegido = (id) => path.join(DIR_PERFIS, `${validarId(id)}${EXT}`);
const arquivoInfo = (id) => path.join(DIR_PERFIS, `${validarId(id)}.json`);
const arquivoLegado = (id) => path.join(DIR_PERFIS, `${validarId(id)}.db`);

export function idLivre(nome) {
  const base = slugify(nome);
  let id = base;
  let n = 2;
  const ocupado = (x) => [EXT, '.db'].some((e) => fs.existsSync(path.join(DIR_PERFIS, x + e)));
  while (ocupado(id)) id = `${base}-${n++}`;
  return id;
}

export function carimbo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

// ---------------------------------------------------------------- esquema
export function migrar(c) {
  const colunas = (tabela) => new Set(c.prepare(`PRAGMA table_info(${tabela})`).all().map((x) => x.name));
  const oficios = colunas('oficios');
  for (const [col, tipo] of [['telefone', 'TEXT'], ['email', 'TEXT'], ['presbiterio', 'TEXT']]) {
    if (!oficios.has(col)) c.exec(`ALTER TABLE oficios ADD COLUMN ${col} ${tipo}`);
  }
  // v3: concílio/modalidade e união pregação + culto nos atos pastorais
  const atos = colunas('atos_pastorais');
  if (!atos.has('subtipo')) c.exec('ALTER TABLE atos_pastorais ADD COLUMN subtipo TEXT');
  if (!atos.has('combinado')) c.exec('ALTER TABLE atos_pastorais ADD COLUMN combinado INTEGER NOT NULL DEFAULT 0');
  c.exec(`UPDATE atos_pastorais SET tipo = 'reuniao_concilio', subtipo = 'conselho' WHERE tipo = 'reuniao_conselho';
          UPDATE atos_pastorais SET tipo = 'reuniao_concilio', subtipo = 'presbiterio' WHERE tipo = 'reuniao_presbiterio';`);
  // v4: família por vínculo (pai_id/mae_id), cadastros em aberto e chaves do formulário
  const pessoas = colunas('pessoas');
  for (const [col, def] of [
    ['pai_id', 'INTEGER REFERENCES pessoas(id) ON DELETE SET NULL'],
    ['mae_id', 'INTEGER REFERENCES pessoas(id) ON DELETE SET NULL'],
    ['cadastro_aberto', 'INTEGER NOT NULL DEFAULT 0'],
    ['citado_por', 'INTEGER REFERENCES pessoas(id) ON DELETE SET NULL'],
    ['origem', 'TEXT'],
  ]) {
    if (!pessoas.has(col)) c.exec(`ALTER TABLE pessoas ADD COLUMN ${col} ${def}`);
  }
  if (!pessoas.has('pai_id')) {
    // Liga a filiação digitada como texto às pessoas já cadastradas com o mesmo nome.
    c.exec(`UPDATE pessoas SET pai_id = (SELECT q.id FROM pessoas q WHERE q.nome = pessoas.pai_nome AND q.id != pessoas.id LIMIT 1) WHERE pai_nome IS NOT NULL AND pai_id IS NULL;
            UPDATE pessoas SET mae_id = (SELECT q.id FROM pessoas q WHERE q.nome = pessoas.mae_nome AND q.id != pessoas.id LIMIT 1) WHERE mae_nome IS NOT NULL AND mae_id IS NULL;`);
  }
  // v1.2: quem não quer receber comunicados; dados cadastrais da igreja para o relatório ao Presbitério.
  if (!colunas('pessoas').has('nao_comunicar')) c.exec('ALTER TABLE pessoas ADD COLUMN nao_comunicar INTEGER NOT NULL DEFAULT 0');
  const igreja = colunas('igreja');
  for (const col of ['complemento', 'bairro', 'cep', 'telefone', 'email', 'cnpj', 'site', 'data_organizacao']) {
    if (!igreja.has(col)) c.exec(`ALTER TABLE igreja ADD COLUMN ${col} TEXT`);
  }
  // v1.5: papel timbrado dos ofícios (JSON: logotipo, modelo, fonte).
  if (!igreja.has('timbre')) c.exec('ALTER TABLE igreja ADD COLUMN timbre TEXT');
  // v1.4: formato das atas, por livro (a ata lavrada guarda o seu).
  if (!colunas('livros_atas').has('formato')) c.exec('ALTER TABLE livros_atas ADD COLUMN formato TEXT');
  if (!colunas('atas').has('formato')) c.exec('ALTER TABLE atas ADD COLUMN formato TEXT');
  c.exec(`CREATE TRIGGER IF NOT EXISTS trg_ata_formato_imutavel BEFORE UPDATE OF formato ON atas WHEN OLD.status = 'lavrada'
          BEGIN SELECT RAISE(ABORT, 'Ata lavrada não pode ser alterada: registre um auto de correção, emenda ou acréscimo.'); END;`);
  // v1.8: anexos de congregação do relatório ao Presbitério.
  if (!colunas('relatorios_anuais').has('anexos')) c.exec("ALTER TABLE relatorios_anuais ADD COLUMN anexos TEXT NOT NULL DEFAULT '{}'");
  // Índices da família (a ficha busca filhos por pai_id/mae_id).
  c.exec(`CREATE INDEX IF NOT EXISTS ix_pessoas_pai ON pessoas(pai_id);
          CREATE INDEX IF NOT EXISTS ix_pessoas_mae ON pessoas(mae_id);
          CREATE INDEX IF NOT EXISTS ix_pessoas_conjuge ON pessoas(conjuge_id);`);
  if (!c.prepare("SELECT 1 FROM meta WHERE chave = 'form_chave_privada'").get()) {
    const par = gerarParChavesFormulario();
    definirMeta(c, 'form_chave_publica', par.publica);
    definirMeta(c, 'form_chave_privada', par.privada);
    definirMeta(c, 'form_impressao', par.impressao);
  }
  definirMeta(c, 'versao_esquema', String(VERSAO_ESQUEMA));
}

function definirMeta(c, k, v) {
  c.prepare('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(k, v);
}

/** Banco em memória a partir da imagem SQLite (ou vazio), com esquema e migrações aplicados. */
function bancoEmMemoria(imagem = null) {
  const c = new DatabaseSync(':memory:');
  if (imagem) {
    // Imagens de arquivos em modo WAL (versões anteriores) trazem os bytes 18–19 do cabeçalho = 2,
    // que um banco em memória não aceita: passam a indicar o modo de diário tradicional (1).
    const img = Buffer.from(imagem);
    if (img.length > 20 && img[18] === 2 && img[19] === 2) {
      img[18] = 1;
      img[19] = 1;
    }
    try {
      c.deserialize(new Uint8Array(img));
    } catch {
      c.close();
      throw erro(422, 'O conteúdo não é um banco válido do Rol.');
    }
    const tabelas = new Set(c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
    if (!['pessoas', 'movimentacoes', 'igreja'].every((t) => tabelas.has(t))) {
      c.close();
      throw erro(422, 'O conteúdo não é um banco válido do Rol.');
    }
  }
  c.exec('PRAGMA foreign_keys = ON;');
  c.exec(SCHEMA);
  migrar(c);
  return c;
}

/** Lê a senha guardada dentro de uma imagem (aberta pela chave de recuperação). */
export function senhaDaImagem(imagem) {
  const t = bancoEmMemoria(imagem);
  try {
    return t.prepare("SELECT valor FROM meta WHERE chave = 'senha'").get()?.valor ?? null;
  } finally {
    t.close();
  }
}

/** Imagem SQLite de um arquivo .db sem proteção (versões anteriores / exportação aberta). */
export function imagemDeArquivoDb(arquivo) {
  const t = new DatabaseSync(arquivo, { readOnly: true });
  try {
    return Buffer.from(t.serialize());
  } finally {
    t.close();
  }
}

// ---------------------------------------------------------------- informações públicas
function resumoDe(c) {
  const ig = c.prepare('SELECT nome, cidade, uf, presbiterio FROM igreja WHERE id = 1').get() || {};
  const eventos = new Map();
  for (const ev of c.prepare('SELECT * FROM movimentacoes').all()) {
    if (!eventos.has(ev.pessoa_id)) eventos.set(ev.pessoa_id, []);
    eventos.get(ev.pessoa_id).push(ev);
  }
  let comungantes = 0;
  let naoComungantes = 0;
  for (const p of c.prepare('SELECT * FROM pessoas').all()) {
    const e = derivarEstado(p, eventos.get(p.id) || []);
    if (e.noRol && e.rol === 'comungante') comungantes++;
    else if (e.noRol) naoComungantes++;
  }
  const ultimoAcesso = c.prepare("SELECT valor FROM meta WHERE chave = 'ultimo_acesso'").get()?.valor ?? null;
  return { nome: ig.nome, cidade: ig.cidade, uf: ig.uf, presbiterio: ig.presbiterio, comungantes, naoComungantes, ultimoAcesso };
}

function lerInfo(id) {
  try {
    return JSON.parse(fs.readFileSync(arquivoInfo(id), 'utf8'));
  } catch {
    return { nome: id };
  }
}

const tamanhoDe = (arq) => (fs.existsSync(arq) ? fs.statSync(arq).size : 0);

export function listarPerfis() {
  let ultimo = null;
  try {
    ultimo = fs.readFileSync(ARQ_ULTIMO, 'utf8').trim();
  } catch {
    /* primeiro uso */
  }
  const ids = new Map();
  for (const f of fs.readdirSync(DIR_PERFIS)) {
    if (f.endsWith(EXT)) ids.set(f.slice(0, -EXT.length), 'protegido');
    else if (f.endsWith('.db') && !ids.has(f.slice(0, -3))) ids.set(f.slice(0, -3), 'legado');
  }
  return [...ids.entries()]
    .map(([id, tipo]) => {
      if (tipo === 'protegido') {
        return { id, ...lerInfo(id), protegido: true, tamanho: tamanhoDe(arquivoProtegido(id)), ativo: id === perfilAtivo, ultimoUsado: id === ultimo };
      }
      // Versão anterior, sem senha: lê o resumo direto do arquivo.
      let info = { nome: id };
      let ilegivel = false;
      try {
        const t = bancoEmMemoria(imagemDeArquivoDb(arquivoLegado(id)));
        info = resumoDe(t);
        t.close();
      } catch {
        ilegivel = true;
      }
      return { id, ...info, protegido: false, ilegivel, tamanho: tamanhoDe(arquivoLegado(id)), ativo: id === perfilAtivo, ultimoUsado: id === ultimo };
    })
    .sort((a, b) => (b.ultimoAcesso || '').localeCompare(a.ultimoAcesso || '') || (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
}

// ---------------------------------------------------------------- abrir / gravar
/** Grava a igreja aberta, cifrada, de forma atômica (arquivo temporário + renomear). */
export function persistir() {
  if (!conexao) return;
  gravarAtomico(arquivoProtegido(perfilAtivo), cifrarArquivo(Buffer.from(conexao.serialize()), sessao));
  fs.writeFileSync(arquivoInfo(perfilAtivo), JSON.stringify(resumoDe(conexao), null, 2));
}

function gravarAtomico(destino, buf) {
  const tmp = `${destino}.tmp`;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, destino);
}

/** Bytes cifrados da igreja como estão no disco (o que a nuvem guarda). */
export function arquivoCifradoDe(id) {
  const arq = arquivoProtegido(id);
  return fs.existsSync(arq) ? fs.readFileSync(arq) : null;
}

/**
 * Grava uma igreja recebida já cifrada (ex.: baixada da nuvem) sem abri-la.
 * O resumo da tela inicial fica só com o nome até a igreja ser aberta com a senha.
 */
export function gravarArquivoCifrado(id, buf, resumo = {}) {
  if (!ehArquivoProtegido(buf)) throw erro(422, 'O arquivo recebido não é uma igreja protegida do Rol.');
  if (perfilAtivo === id) throw erro(409, 'Feche a igreja antes de substituir o arquivo.');
  gravarAtomico(arquivoProtegido(id), buf);
  const anterior = fs.existsSync(arquivoInfo(id)) ? lerInfo(id) : {};
  fs.writeFileSync(arquivoInfo(id), JSON.stringify({ ...anterior, ...resumo }, null, 2));
}

/**
 * Troca o conteúdo da igreja ABERTA por uma versão cifrada recebida (ex.: da nuvem).
 * Funciona sem pedir a senha quando o arquivo usa a mesma chave de dados (o caso normal);
 * retorna false se a chave mudou (ex.: a senha foi trocada em outro computador) — aí é
 * preciso fechar a igreja e abri-la de novo com a senha.
 */
export function aplicarArquivoCifrado(buf) {
  db();
  const aberto = abrirComChaveDados(buf, sessao.chaveDados);
  if (!aberto) return false;
  const nova = bancoEmMemoria(aberto.dados);
  avisarFechamento();
  conexao.close();
  conexao = nova;
  sessao = aberto.sessao;
  gravarAtomico(arquivoProtegido(perfilAtivo), buf);
  fs.writeFileSync(arquivoInfo(perfilAtivo), JSON.stringify(resumoDe(conexao), null, 2));
  return true;
}

/** Anexos: tira do banco os que vieram na importação, procura os que faltam e apaga os sem uso. */
function arrumarAnexos(id, c, pastaOrigem = null) {
  absorverAnexos(c, id);
  try {
    recuperarAnexos(c, id, pastaOrigem);
    limparSemUso(c, dirAnexos(id));
  } catch {
    /* os anexos nunca impedem a igreja de abrir */
  }
}

function assumir(id, c, novaSes, pastaOrigem = null) {
  fecharConexao();
  arrumarAnexos(id, c, pastaOrigem);
  conexao = c;
  perfilAtivo = id;
  sessao = novaSes;
  definirMeta(conexao, 'ultimo_acesso', new Date().toISOString());
  persistir();
  fs.writeFileSync(ARQ_ULTIMO, id);
  return id;
}

/**
 * Abre uma igreja protegida com a senha ou com a chave de recuperação.
 * Retorna { id, via } — via 'recuperacao' indica que a senha foi esquecida (a tela a revela).
 */
export function abrirPerfil(id, segredo) {
  const arq = arquivoProtegido(id);
  if (!fs.existsSync(arq)) throw erro(404, 'Igreja não encontrada.');
  const { dados, sessao: ses, via } = abrirComSenha(fs.readFileSync(arq), segredo);
  assumir(id, bancoEmMemoria(dados), ses);
  return { id, via };
}

/** Cria uma igreja (vazia ou a partir de uma imagem SQLite) com senha nova. Retorna { id, senha }. */
export function criarPerfil(nome, dados = {}, imagem = null, senhaExistente = null, sessaoExistente = null, pastaOrigem = null) {
  const c = bancoEmMemoria(imagem);
  if (!imagem) {
    c.prepare('UPDATE igreja SET nome = :nome, cidade = :cidade, uf = :uf, presbiterio = :presbiterio, sinodo = :sinodo WHERE id = 1').run({
      nome,
      cidade: dados.cidade || null,
      uf: dados.uf || null,
      presbiterio: dados.presbiterio || null,
      sinodo: dados.sinodo || null,
    });
  }
  const nomeFinal = c.prepare('SELECT nome FROM igreja WHERE id = 1').get()?.nome || nome || 'Igreja';
  const senha = senhaExistente ? formatarSenha(senhaExistente) : gerarSenha();
  definirMeta(c, 'senha', senha);
  const id = idLivre(nomeFinal);
  // Arquivo protegido importado: mantém os cofres (senha e chave de recuperação) do arquivo.
  if (sessaoExistente) {
    assumir(id, c, sessaoExistente, pastaOrigem);
    return { id, senha, recuperacao: null, nome: nomeFinal };
  }
  const recuperacao = gerarChaveRecuperacao();
  definirMeta(c, 'recuperacao_em', new Date().toISOString());
  assumir(id, c, comRecuperacao(novaSessao(senha), recuperacao), pastaOrigem);
  return { id, senha, recuperacao, nome: nomeFinal };
}

/**
 * Protege uma igreja de versão anterior (arquivo .db sem senha): gera a senha, cifra o banco
 * e as cópias de backup antigas dessa igreja, e apaga as versões sem proteção.
 */
export function protegerLegado(id) {
  const arq = arquivoLegado(id);
  if (!fs.existsSync(arq)) throw erro(404, 'Igreja não encontrada.');
  const c = bancoEmMemoria(imagemDeArquivoDb(arq));
  const senha = gerarSenha();
  definirMeta(c, 'senha', senha);
  const recuperacao = gerarChaveRecuperacao();
  definirMeta(c, 'recuperacao_em', new Date().toISOString());
  assumir(id, c, comRecuperacao(novaSessao(senha), recuperacao));
  // Cópias de backup antigas, sem proteção, passam a ser cifradas com a mesma senha.
  for (const f of fs.readdirSync(DIR_BACKUPS)) {
    if (!f.startsWith(`${id}__`) || !f.endsWith('.db')) continue;
    const origem = path.join(DIR_BACKUPS, f);
    try {
      fs.writeFileSync(origem.replace(/\.db$/, EXT), cifrarArquivo(imagemDeArquivoDb(origem), sessao));
    } catch {
      /* cópia ilegível: removida abaixo do mesmo jeito para não deixar dados em claro */
    }
    for (const suf of ['', '-wal', '-shm']) fs.rmSync(origem + suf, { force: true });
  }
  for (const suf of ['', '-wal', '-shm']) fs.rmSync(arq + suf, { force: true });
  return { senha, recuperacao };
}

/** Substitui o conteúdo da igreja aberta por outra imagem, mantendo a senha atual. */
export function substituirConteudo(imagem, pastaOrigem = null) {
  if (!conexao) throw erro(409, 'Nenhuma igreja selecionada.', { codigo: 'SEM_PERFIL' });
  const senha = senhaAtual();
  const nova = bancoEmMemoria(imagem);
  definirMeta(nova, 'senha', senha);
  arrumarAnexos(perfilAtivo, nova, pastaOrigem);
  avisarFechamento();
  conexao.close();
  conexao = nova;
  persistir();
}

export function senhaAtual() {
  return db().prepare("SELECT valor FROM meta WHERE chave = 'senha'").get()?.valor ?? null;
}

export function conferirSenha(senha) {
  const atual = senhaAtual();
  if (!atual || !senhasIguais(senha, atual)) throw erro(401, 'Senha incorreta.', { codigo: 'SENHA_INCORRETA' });
}

/** Cópia cifrada do estado atual (mesma senha e mesma chave de recuperação). */
export function imagemCifrada({ comAnexos = false } = {}) {
  return cifrarArquivo(comAnexos ? imagemComAnexos(db(), perfilAtivo) : Buffer.from(db().serialize()), sessao);
}

/** Gera (ou troca) a chave de recuperação da igreja aberta. A chave só é mostrada uma vez. */
export function gerarRecuperacao() {
  db();
  const chaveRec = gerarChaveRecuperacao();
  sessao = comRecuperacao(sessao, chaveRec);
  definirMeta(conexao, 'recuperacao_em', new Date().toISOString());
  persistir();
  return chaveRec;
}

export function statusRecuperacao() {
  db();
  return { ativa: temRecuperacao(sessao), em: conexao.prepare("SELECT valor FROM meta WHERE chave = 'recuperacao_em'").get()?.valor ?? null };
}

/** Imagem SQLite em claro do estado atual — só para exportação autorizada com senha. */
export function imagemAberta() {
  const t = new DatabaseSync(':memory:');
  try {
    t.deserialize(new Uint8Array(imagemComAnexos(db(), perfilAtivo)));
    // Quem encontrar este arquivo não deve ganhar com ele a senha dos outros. O VACUUM tira o texto das páginas.
    t.exec("DELETE FROM meta WHERE chave IN ('senha', 'recuperacao_em')");
    t.exec('VACUUM');
    return Buffer.from(t.serialize());
  } finally {
    t.close();
  }
}

export { ehArquivoProtegido };

export function fecharConexao() {
  if (conexao) {
    avisarFechamento();
    try {
      persistir();
    } finally {
      conexao.close();
      conexao = null;
      sessao = null;
    }
  }
}

/** Fecha a igreja ativa (gravando) e volta à tela inicial. A chave sai da memória. */
export function desativarPerfil() {
  fecharConexao();
  perfilAtivo = null;
}

export function db() {
  if (!conexao) throw erro(409, 'Nenhuma igreja selecionada.', { codigo: 'SEM_PERFIL' });
  return conexao;
}

export function perfil() {
  return perfilAtivo;
}

/** Remove a igreja da lista; os arquivos (cifrados) vão para dados/backups. */
export function removerPerfil(id) {
  if (perfilAtivo === id) desativarPerfil();
  const quando = carimbo();
  const destino = path.join(DIR_BACKUPS, `${id}__removido__${quando}`);
  let movido = null;
  for (const [arq, ext] of [[arquivoProtegido(id), EXT], [arquivoLegado(id), '.db']]) {
    if (fs.existsSync(arq)) {
      fs.renameSync(arq, destino + ext);
      movido = path.basename(destino + ext);
    }
  }
  fs.rmSync(arquivoInfo(id), { force: true });
  if (!movido) throw erro(404, 'Igreja não encontrada.');
  // Os anexos ficam guardados à parte: reimportar o arquivo de dados/backups os encontra de novo.
  if (fs.existsSync(dirAnexos(id))) fs.renameSync(dirAnexos(id), path.join(DIR_ANEXOS, `${id}__removido__${quando}`));
  return movido;
}

/** Converte undefined→null, booleanos→0/1 e strings vazias→null para o SQLite. */
export function limpar(obj) {
  const r = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === '') r[k] = null;
    else if (typeof v === 'boolean') r[k] = v ? 1 : 0;
    else r[k] = v;
  }
  return r;
}

export function transacao(fn) {
  const c = db();
  c.exec('BEGIN');
  try {
    const r = fn(c);
    c.exec('COMMIT');
    return r;
  } catch (e) {
    c.exec('ROLLBACK');
    throw e;
  }
}

export function erro(status, mensagem, extra = {}) {
  const e = new Error(mensagem);
  e.status = status;
  Object.assign(e, extra);
  return e;
}
