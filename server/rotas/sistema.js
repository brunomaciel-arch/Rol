import { Router, raw } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import {
  db, perfil, listarPerfis, criarPerfil, abrirPerfil, protegerLegado, desativarPerfil, removerPerfil, persistir,
  substituirConteudo, senhaAtual, conferirSenha, imagemCifrada, imagemAberta, arquivoProtegido, carimbo,
  gerarRecuperacao, statusRecuperacao, senhaDaImagem,
  DIR_BACKUPS, DIR_DADOS, EXT, erro, limpar, migrar, VERSAO_ESQUEMA,
} from '../db.js';
import { SQL_BYTES, conteudosAnexos, resumoAnexos } from '../anexos.js';
import { nuvem } from '../nuvem/instancia.js';
import { abrirComSenha, ehArquivoProtegido, arquivoTemRecuperacao } from '../cripto.js';
import { configuracaoExterna, definirPastaExterna, copiarParaExterna, backupExternoAoAbrir, backupExternoAoFechar } from '../protecao.js';
import { registrarErro } from '../registro.js';
import { AREAS, conteudoArea } from '../areas.js';
import { TIPOS, SITUACOES, FUNCOES, CARGOS_ORGAO, MATERIAS_ASSEMBLEIA } from '../regras/catalogo.js';

export const sistema = Router();
const TABELAS = ['igreja', 'pessoas', 'movimentacoes', 'oficios', 'mandatos', 'cargos', 'assembleias', 'atos_pastorais', 'licencas_pastorais', 'cadastros_pendentes',
  'modelos', 'documentos', 'livros_atas', 'atas', 'ata_movimentacoes', 'grupos', 'grupo_participacoes', 'visitas', 'visitacao_responsaveis', 'relatorios_anuais', 'correspondencias', 'anexos',
  'ebd_classes', 'ebd_matriculas', 'ebd_aulas', 'ebd_presencas', 'atividades', 'atividade_registros',
  'areas_protegidas', 'meta']; // a tesouraria e o gabinete vão cifrados, como estão na base
/** Só dizem respeito à senha ou ao computador de origem: não vão na exportação aberta nem voltam dela. */
const META_LOCAL = /^(senha|recuperacao_em|versao_esquema|ultimo_acesso|form_pasta|backup_externo_.*)$/;
const daMeta = (tabela, linha) => tabela !== 'meta' || !META_LOCAL.test(linha.chave);
/** Pasta de onde veio o arquivo escolhido (para achar os anexos de um backup externo ao lado dele). */
function pastaDeOrigem(req) {
  try {
    const p = decodeURIComponent(req.get('x-origem') || '');
    return p && path.isAbsolute(p) ? path.dirname(p) : null;
  } catch {
    return null;
  }
}
// JSON não guarda bytes: os arquivos anexados vão em base64.
const paraJson = (linha) => Object.fromEntries(Object.entries(linha).map(([k, v]) => [k, v instanceof Uint8Array ? { base64: Buffer.from(v).toString('base64') } : v]));
const doJson = (v) => (v && typeof v === 'object' && typeof v.base64 === 'string' ? Buffer.from(v.base64, 'base64') : v);

sistema.get('/catalogo', (_req, res) => {
  res.json({ tipos: TIPOS, situacoes: SITUACOES, funcoes: FUNCOES, cargos: CARGOS_ORGAO, materias: MATERIAS_ASSEMBLEIA });
});

// ---------------- Igreja / regras ----------------
const CAMPOS_IGREJA = {
  nome: 'texto', cidade: 'texto', uf: 'texto', presbiterio: 'texto', sinodo: 'texto', endereco: 'texto',
  complemento: 'texto', bairro: 'texto', cep: 'texto', telefone: 'texto', email: 'texto', cnpj: 'texto', site: 'texto', data_organizacao: 'texto',
  carencia_cargo_meses: [0, 60], carencia_oficial_meses: [0, 60], mandato_oficial_anos: [1, 5],
  mandato_pastor_anos: [1, 5], quorum_age_num: [1, 10], quorum_age_den: [1, 10],
  aviso_mandato_meses: [0, 12], validade_carta_meses: [1, 24],
};

sistema.get('/igreja', (_req, res) => res.json(db().prepare('SELECT * FROM igreja WHERE id = 1').get()));

sistema.put('/igreja', (req, res) => {
  const upd = {};
  for (const [k, regra] of Object.entries(CAMPOS_IGREJA)) {
    if (!(k in req.body)) continue;
    const v = req.body[k];
    if (regra === 'texto') upd[k] = typeof v === 'string' ? v.trim() : v;
    else {
      const n = Number(v);
      if (!Number.isInteger(n) || n < regra[0] || n > regra[1]) throw erro(400, `Valor inválido para ${k.replaceAll('_', ' ')} (${regra[0]}–${regra[1]}).`);
      upd[k] = n;
    }
  }
  if (upd.nome !== undefined && !upd.nome) throw erro(400, 'Informe o nome da igreja.');
  if (upd.data_organizacao && !/^\d{4}-\d{2}-\d{2}$/.test(upd.data_organizacao)) throw erro(400, 'Data de organização inválida.');
  if (upd.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(upd.email)) throw erro(400, 'E-mail da igreja inválido.');
  if (upd.quorum_age_num && upd.quorum_age_den && upd.quorum_age_num > upd.quorum_age_den) throw erro(400, 'Fração de quórum inválida.');
  const cols = Object.keys(upd);
  if (cols.length) {
    db().prepare(`UPDATE igreja SET ${cols.map((c) => `${c} = :${c}`).join(', ')}, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = 1`)
      .run(limpar(upd));
  }
  res.json(db().prepare('SELECT * FROM igreja WHERE id = 1').get());
});

// ---------------- Igrejas (uma base cifrada por igreja) ----------------
sistema.get('/perfis', (_req, res) => res.json({ ativo: perfil(), perfis: listarPerfis(), pasta: DIR_DADOS }));

/** Cópia automática do dia (arquivo cifrado), se ainda não houver. */
function backupDoDia() {
  try {
    const hoje = carimbo().slice(0, 10);
    const jaFeito = fs.readdirSync(DIR_BACKUPS).some((f) => f.startsWith(`${perfil()}__auto__${hoje}`));
    if (!jaFeito) backupLocal('auto');
  } catch (e) {
    console.warn('Aviso: backup automático não realizado —', e.message);
    registrarErro('Backup automático diário', e);
  }
  try {
    backupExternoAoAbrir();
  } catch (e) {
    registrarErro('Backup externo ao abrir', e);
  }
}

sistema.post('/perfis', (req, res) => {
  const nome = (req.body.nome || '').trim();
  if (nome.length < 3) throw erro(400, 'Informe o nome da igreja.');
  const dados = {};
  for (const k of ['cidade', 'uf', 'presbiterio', 'sinodo']) dados[k] = typeof req.body[k] === 'string' ? req.body[k].trim() : null;
  if (dados.uf && !/^[A-Za-z]{2}$/.test(dados.uf)) throw erro(400, 'UF deve ter duas letras.');
  if (dados.uf) dados.uf = dados.uf.toUpperCase();
  const r = criarPerfil(nome, dados);
  backupDoDia();
  // A senha é mostrada UMA vez aqui; depois, só dentro da própria igreja (Configurações).
  res.status(201).json({ ativo: r.id, senha: r.senha, recuperacao: r.recuperacao, nome: r.nome });
});

/** Abre a igreja. Protegida: exige a senha. Versão anterior sem senha: gera a senha e protege. */
sistema.post('/perfis/ativar', (req, res) => {
  const id = String(req.body.id || '');
  const lista = listarPerfis();
  const p = lista.find((x) => x.id === id);
  if (!p) throw erro(404, 'Igreja não encontrada.');
  if (!p.protegido) {
    const { senha, recuperacao } = protegerLegado(id);
    backupDoDia();
    return res.json({ ativo: id, senhaNova: senha, recuperacaoNova: recuperacao });
  }
  const { via } = abrirPerfil(id, req.body.senha);
  backupDoDia();
  // Aberta com a chave de recuperação: a senha é revelada para ser guardada de novo.
  res.json({ ativo: id, via, ...(via === 'recuperacao' ? { senha: senhaAtual() } : {}) });
});

/** Fecha a igreja atual (a chave sai da memória) e volta à tela inicial. */
sistema.post('/perfis/sair', (_req, res) => {
  try {
    backupExternoAoFechar();
  } catch (e) {
    registrarErro('Backup externo ao fechar', e);
  }
  desativarPerfil();
  res.json({ ok: true });
});

/** Remove uma igreja da lista. Os arquivos, cifrados, vão para dados/backups. */
sistema.delete('/perfis/:id', (req, res) => {
  const id = req.params.id;
  const nome = listarPerfis().find((p) => p.id === id)?.nome;
  if (!nome) throw erro(404, 'Igreja não encontrada.');
  if ((req.body?.confirmacao || '').trim() !== nome) throw erro(400, 'Digite o nome da igreja exatamente como aparece para confirmar.');
  res.json({ ok: true, arquivo: removerPerfil(id) });
});

/**
 * Cria uma igreja a partir de um arquivo:
 *  • .sipb (protegido): exige a senha daquele arquivo, que continua valendo;
 *  • .db ou .json (exportação aberta / versões anteriores): recebe uma senha nova.
 */
sistema.post('/perfis/importar', raw({ type: () => true, limit: '500mb' }), (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw erro(400, 'Envie um arquivo .sipb, .db ou .json.');
  if (ehArquivoProtegido(buf)) {
    const segredo = req.get('x-senha');
    const { dados, sessao, via } = abrirComSenha(buf, segredo);
    // Mantém a senha e a chave de recuperação do arquivo (os mesmos cofres).
    const senha = via === 'senha' ? segredo : senhaDaImagem(dados);
    const r = criarPerfil(null, {}, dados, senha, sessao, pastaDeOrigem(req));
    backupDoDia();
    return res.status(201).json({ ativo: r.id, nome: r.nome, via, ...(via === 'recuperacao' ? { senha: r.senha } : {}), ...(r.recuperacao ? { recuperacao: r.recuperacao } : {}) });
  }
  const r = criarPerfil(null, {}, imagemDeUpload(buf), null, null, pastaDeOrigem(req));
  backupDoDia();
  res.status(201).json({ ativo: r.id, nome: r.nome, senha: r.senha, recuperacao: r.recuperacao });
});

// ---------------- Senha da igreja ----------------
/** Recuperação da senha, possível apenas com a igreja aberta. */
sistema.post('/senha/revelar', (_req, res) => res.json({ senha: senhaAtual() }));

// ---------------- Chave de recuperação ----------------
sistema.get('/recuperacao', (_req, res) => res.json(statusRecuperacao()));

/** Gera (ou troca) a chave de recuperação. Exige a senha. A chave é mostrada uma única vez. */
sistema.post('/recuperacao/gerar', (req, res) => {
  conferirSenha(req.body.senha);
  const chave = gerarRecuperacao();
  // As cópias antigas continuam abrindo com a chave anterior: faz uma cópia nova já com a nova chave.
  backupLocal('recuperacao');
  res.json({ chave });
});

/** Diz se um arquivo .sipb aceita chave de recuperação (para a tela de importação). */
sistema.post('/arquivo/info', raw({ type: () => true, limit: '500mb' }), (req, res) => {
  res.json({ protegido: ehArquivoProtegido(req.body), recuperacao: ehArquivoProtegido(req.body) && arquivoTemRecuperacao(req.body) });
});

// ---------------- Backup externo ----------------
sistema.get('/backup/externo', (_req, res) => res.json(configuracaoExterna()));

sistema.put('/backup/externo', (req, res) => {
  definirPastaExterna(req.body.pasta);
  if (req.body.pasta) copiarParaExterna('manual');
  res.json(configuracaoExterna());
});

sistema.post('/backup/externo/agora', (_req, res) => {
  copiarParaExterna('manual');
  res.json(configuracaoExterna());
});

// ---------------- Status de armazenamento ----------------
function tamanho(arq) {
  try { return fs.statSync(arq).size; } catch { return 0; }
}

function listarBackups() {
  return fs.readdirSync(DIR_BACKUPS)
    .filter((f) => f.startsWith(perfil() + '__') && f.endsWith(EXT))
    .map((f) => ({ arquivo: f, tamanho: tamanho(path.join(DIR_BACKUPS, f)), criado: fs.statSync(path.join(DIR_BACKUPS, f)).mtime.toISOString() }))
    .sort((a, b) => (a.criado < b.criado ? 1 : -1));
}

sistema.get('/status', (_req, res) => {
  const arq = arquivoProtegido(perfil());
  const integridade = db().prepare('PRAGMA quick_check').get();
  let disco = null;
  try {
    const s = fs.statfsSync(DIR_DADOS);
    disco = { livre: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch { /* plataforma sem statfs */ }
  const contagens = Object.fromEntries(TABELAS.slice(1).filter((t) => t !== 'meta').map((t) => [t, db().prepare(`SELECT COUNT(*) n FROM ${t}`).get().n]));
  res.json({
    perfil: perfil(),
    arquivo: arq,
    pastaDados: DIR_DADOS,
    tamanho: tamanho(arq),
    anexos: resumoAnexos(db(), perfil()),
    integridade: Object.values(integridade)[0],
    cifra: 'AES-256-GCM · chave de dados protegida pela senha e pela chave de recuperação (scrypt)',
    recuperacao: statusRecuperacao(),
    sqlite: db().prepare('SELECT sqlite_version() v').get().v,
    versaoEsquema: VERSAO_ESQUEMA,
    ultimoBackup: db().prepare('SELECT ultimo_backup FROM igreja WHERE id = 1').get().ultimo_backup,
    contagens,
    areas: db().prepare('SELECT area FROM areas_protegidas ORDER BY area DESC').all().map((a) => ({ area: a.area, rotulo: AREAS[a.area].rotulo })),
    disco,
    host: os.hostname(),
    backups: listarBackups().slice(0, 15),
  });
});

// ---------------- Backup e exportação ----------------
export function backupLocal(motivo) {
  persistir();
  const destino = path.join(DIR_BACKUPS, `${perfil()}__${motivo}__${carimbo()}${EXT}`);
  fs.copyFileSync(arquivoProtegido(perfil()), destino);
  // Poda só as cópias automáticas (mantém 20); manuais, de restauração e de remoção ficam.
  for (const b of listarBackups().filter((x) => x.arquivo.includes('__auto__')).slice(20)) fs.unlinkSync(path.join(DIR_BACKUPS, b.arquivo));
  return destino;
}

function marcarBackup() {
  db().prepare("UPDATE igreja SET ultimo_backup = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = 1").run();
}

sistema.post('/backup/local', (_req, res) => {
  marcarBackup();
  const arq = backupLocal('manual');
  res.json({ arquivo: path.basename(arq) });
});

/**
 * Exportação de TODOS os dados — exige a senha da igreja.
 *  protegido → .sipb cifrado (só abre com a mesma senha) — recomendado
 *  json / db → arquivo aberto, sem proteção, para levar a outro sistema
 */
sistema.post('/exportar', async (req, res) => {
  conferirSenha(req.body.senha);
  const formato = req.body.formato;
  // A exportação leva os anexos: traz da nuvem os que ainda não estão neste computador.
  if (!req.body.semAnexosAusentes) {
    await nuvem().sincronia.baixarAnexosFaltantes().catch(() => null);
    const { ausentes } = resumoAnexos(db(), perfil());
    if (ausentes) throw erro(409, `${ausentes === 1 ? '1 arquivo anexado não está' : `${ausentes} arquivos anexados não estão`} neste computador e não foi possível baixar da nuvem agora.`, { codigo: 'ANEXOS_AUSENTES' });
  }
  marcarBackup();
  persistir();
  const base = `${perfil()}_${carimbo()}`;
  let corpo;
  let nome;
  if (formato === 'protegido') {
    corpo = imagemCifrada({ comAnexos: true });
    nome = `${base}${EXT}`;
  } else if (formato === 'db') {
    corpo = imagemAberta();
    nome = `${base}_SEM-PROTECAO.db`;
  } else if (formato === 'json') {
    const dados = { formato: 'secretaria-ipb', versao: VERSAO_ESQUEMA, exportado_em: new Date().toISOString(), perfil: perfil(), tabelas: {} };
    for (const t of TABELAS) dados.tabelas[t] = db().prepare(`SELECT * FROM ${t}`).all().filter((l) => daMeta(t, l)).map(paraJson);
    // Para outro sistema poder ler: cada área vai também aberta, só com a senha dela.
    for (const [area, senha] of Object.entries(req.body.areas ?? {})) if (senha) (dados.areas_abertas ??= {})[area] = conteudoArea(area, senha);
    dados.tabelas.anexos_bytes = [...conteudosAnexos(db(), perfil())].map(paraJson);
    corpo = Buffer.from(JSON.stringify(dados, null, 1));
    nome = `${base}_SEM-PROTECAO.json`;
  } else {
    throw erro(400, 'Formato de exportação inválido.');
  }
  res.setHeader('Content-Disposition', `attachment; filename="${nome}"`);
  res.type('application/octet-stream').send(corpo);
});

// ---------------- Restauração ----------------
/** Converte o upload (.db SQLite ou .json exportado) em imagem SQLite. */
function imagemDeUpload(buf) {
  if (buf.subarray(0, 15).toString() === 'SQLite format 3') return buf;
  let json;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    throw erro(422, 'Arquivo não reconhecido (esperado .sipb, .db ou .json do Rol).');
  }
  return jsonParaImagem(json);
}

/** Exportação JSON feita até a 1.8.1, sem as áreas protegidas. */
function semAreas(buf) {
  if (ehArquivoProtegido(buf) || buf.subarray(0, 15).toString() === 'SQLite format 3') return false;
  return !JSON.parse(buf.toString('utf8')).tabelas?.areas_protegidas;
}

function jsonParaImagem(json) {
  if (json?.formato !== 'secretaria-ipb' || !json.tabelas?.pessoas) throw erro(422, 'JSON não reconhecido como exportação do Rol.');
  const schema = fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const t = new DatabaseSync(':memory:');
  try {
    t.exec(schema);
    migrar(t); // colunas acrescentadas em versões posteriores também precisam ser importadas
    t.exec('PRAGMA foreign_keys = OFF');
    t.exec('BEGIN');
    t.exec('DELETE FROM igreja');
    if (json.tabelas.anexos_bytes?.length) t.exec(SQL_BYTES);
    for (const tabela of [...TABELAS, 'anexos_bytes']) {
      const cols = new Set(t.prepare(`PRAGMA table_info(${tabela})`).all().map((c) => c.name));
      for (const linha of json.tabelas[tabela] || []) {
        if (!daMeta(tabela, linha)) continue;
        const chaves = Object.keys(linha).filter((k) => cols.has(k));
        t.prepare(`INSERT ${tabela === 'meta' ? 'OR REPLACE ' : ''}INTO ${tabela} (${chaves.join(',')}) VALUES (${chaves.map((k) => ':' + k).join(',')})`)
          .run(Object.fromEntries(chaves.map((k) => [k, doJson(linha[k])])));
      }
    }
    t.prepare('INSERT OR IGNORE INTO igreja (id) VALUES (1)').run();
    const violacoes = t.prepare('PRAGMA foreign_key_check').all();
    if (violacoes.length) throw new Error(`${violacoes.length} referência(s) inconsistente(s)`);
    t.exec('COMMIT');
    return Buffer.from(t.serialize());
  } catch (e) {
    try { t.exec('ROLLBACK'); } catch { /* */ }
    throw erro(422, `Falha ao importar JSON: ${e.message}`);
  } finally {
    t.close();
  }
}

/**
 * Restaura o conteúdo da igreja aberta a partir de um arquivo. A senha da igreja não muda.
 * Um .sipb exige a senha DAQUELE arquivo (enviada em x-senha).
 */
sistema.post('/restaurar', raw({ type: () => true, limit: '500mb' }), (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length < 100) throw erro(400, 'Envie um arquivo .sipb, .db ou .json.');
  const imagem = ehArquivoProtegido(buf) ? abrirComSenha(buf, req.get('x-senha')).dados : imagemDeUpload(buf);
  const seguranca = path.basename(backupLocal('antes-restauracao'));
  // Até a 1.8.1 o JSON saía sem a tesouraria e o gabinete: ficam os desta igreja, em vez de se perderem.
  const mantidas = semAreas(buf) ? db().prepare('SELECT * FROM areas_protegidas').all() : [];
  substituirConteudo(imagem, pastaDeOrigem(req));
  for (const a of mantidas) db().prepare('INSERT INTO areas_protegidas (area, dados, criado_em, atualizado_em, recuperacao_em) VALUES (:area, :dados, :criado_em, :atualizado_em, :recuperacao_em)').run(a);
  if (mantidas.length) persistir();
  res.json({ ok: true, seguranca, areasMantidas: mantidas.map((a) => AREAS[a.area].rotulo) });
});

