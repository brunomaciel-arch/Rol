// Cadastro pelos próprios membros — formulário avulso, enviado como arquivo.
//
// 1. O app gera um formulário (um único arquivo .html, sem dados de ninguém) com a CHAVE
//    PÚBLICA da igreja. Ele funciona aberto no celular/computador ou hospedado como página estática.
// 2. Quem preenche gera um arquivo .sipc CIFRADO no próprio aparelho (nada é enviado pela rede
//    pelo formulário) e o entrega à secretaria: WhatsApp, e-mail, pendrive, pasta na nuvem…
// 3. O app importa o arquivo — só ele tem a chave privada, guardada dentro do banco cifrado —
//    e o coloca na FILA de cadastros pendentes. Nada entra no rol sozinho: a secretaria confere,
//    vincula a quem já está cadastrado (evitando duplicados) e aplica.

import { Router, raw } from 'express';
import { db, transacao, erro, perfil } from '../db.js';
import { decifrarCadastro } from '../cripto.js';
import { cfg } from '../servicos.js';
import {
  validarPessoa, inserirPessoa, atualizarPessoa, aplicarFamilia, familiaDe, candidatos, diferencas, CAMPOS_PESSOA,
} from '../familia.js';
import { gerarFormulario } from '../formulario/gerar.js';
import { nuvem } from '../nuvem/instancia.js';
import { lerConfig } from '../nuvem/config.js';

export const cadastros = Router();

const PAPEIS = ['conjuge', 'pai', 'mae'];
const ROTULO_PAPEL = { conjuge: 'Cônjuge', pai: 'Pai', mae: 'Mãe', filho: 'Filho(a)' };
const SITUACAO_DECLARADA = {
  membro: 'Declarou já ser membro desta igreja',
  deseja: 'Deseja ser membro desta igreja',
  frequentador: 'Frequenta a igreja, sem ser membro',
};
const SUGERIR_VINCULO = 85; // pontuação a partir da qual o vínculo já vem sugerido

const meta = (k) => db().prepare('SELECT valor FROM meta WHERE chave = ?').get(k)?.valor ?? null;
const definirMeta = (k, v) =>
  v == null
    ? db().prepare('DELETE FROM meta WHERE chave = ?').run(k)
    : db().prepare('INSERT INTO meta (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(k, v);

function impressaoFormatada() {
  const i = meta('form_impressao') ?? '';
  return i.match(/.{1,4}/g)?.join('-') ?? '';
}

// ---------------------------------------------------------------- configuração
cadastros.get('/config', (_req, res) => {
  res.json({
    impressao: impressaoFormatada(),
    link_envio: meta('form_link_envio'),
    pasta: meta('form_pasta'),
    pendentes: db().prepare("SELECT COUNT(*) n FROM cadastros_pendentes WHERE status = 'pendente'").get().n,
  });
});

cadastros.put('/config', (req, res) => {
  if ('link_envio' in req.body) {
    const l = String(req.body.link_envio ?? '').trim();
    if (l && !/^https:\/\/[^\s<>"']+$/i.test(l)) throw erro(400, 'O link de envio deve começar com https://');
    definirMeta('form_link_envio', l || null);
  }
  if ('pasta' in req.body) {
    const p = String(req.body.pasta ?? '').trim();
    definirMeta('form_pasta', p || null);
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------- formulário
cadastros.post('/formulario', (req, res) => {
  const igreja = cfg();
  let alvo = null;
  if (req.body.alvo_id) {
    alvo = db().prepare('SELECT id, nome, nascimento, genero FROM pessoas WHERE id = ?').get(Number(req.body.alvo_id));
    if (!alvo) throw erro(404, 'Pessoa não encontrada.');
  }
  const html = gerarFormulario({
    igreja: [igreja.nome, [igreja.cidade, igreja.uf].filter(Boolean).join(' – ')].filter(Boolean).join(' · '),
    igrejaNome: igreja.nome,
    perfil: perfil(),
    chave: meta('form_chave_publica'),
    impressao: meta('form_impressao'),
    impressaoFormatada: impressaoFormatada(),
    link_envio: meta('form_link_envio'),
    nuvem: dadosNuvem(),
    alvo: alvo ? { id: alvo.id, nome: alvo.nome, nascimento: alvo.nascimento, genero: alvo.genero } : null,
    gerado_em: new Date().toISOString(),
  });
  const nomeArquivo = alvo
    ? `Cadastro - ${alvo.nome.replace(/[^\p{L}\p{N} ]/gu, '').trim()}.html`
    : `Formulario de cadastro - ${String(igreja.nome || 'igreja').replace(/[^\p{L}\p{N} ]/gu, '').trim()}.html`;
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(nomeArquivo)}"`);
  res.type('text/html').send(html);
});

/** Igreja na nuvem com o link aberto: o formulário avulso também envia direto para a caixa de entrada. */
function dadosNuvem() {
  try {
    const ig = nuvem().estado().igreja;
    const c = lerConfig();
    if (!ig?.vinculada || !ig.formulario?.aberto || !ig.gid || !c.ativo) return null;
    return { projectId: c.projectId, apiKey: c.apiKey, gid: ig.gid };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- importação
function lerArquivo(buf) {
  let env;
  try {
    env = JSON.parse(buf.toString('utf8'));
  } catch {
    throw erro(422, 'Arquivo não reconhecido (esperado um cadastro .sipc).');
  }
  if (env?.formato !== 'secretaria-ipb-cadastro' || !env.chave || !env.iv || !env.dados) throw erro(422, 'Arquivo não reconhecido (esperado um cadastro .sipc).');
  if (env.igreja !== meta('form_impressao')) {
    throw erro(422, 'Este cadastro foi feito com o formulário de outra igreja (ou de uma chave antiga, anterior a uma restauração). Peça que preencha o formulário atual.', { codigo: 'OUTRA_IGREJA' });
  }
  const dados = decifrarCadastro(env, meta('form_chave_privada'));
  if (!dados?.titular?.nome) throw erro(422, 'Cadastro sem o nome do titular.');
  return { env, dados };
}

/**
 * Coloca um cadastro cifrado (.sipc, ou o mesmo conteúdo vindo da caixa de entrada da nuvem)
 * na fila. Retorna { id, duplicado?, status?, nome }.
 */
export function importarEnvelope(buf) {
  const { env, dados } = lerArquivo(buf);
  const envio = String(env.envio || dados.envio || '').slice(0, 64);
  if (!envio) throw erro(422, 'Cadastro sem identificador de envio.');
  const ja = db().prepare('SELECT id, status FROM cadastros_pendentes WHERE envio = ?').get(envio);
  if (ja) return { id: ja.id, duplicado: true, status: ja.status, nome: dados.titular.nome };
  const alvo = dados.alvo_id && db().prepare('SELECT id FROM pessoas WHERE id = ?').get(Number(dados.alvo_id)) ? Number(dados.alvo_id) : null;
  const r = db()
    .prepare(`INSERT INTO cadastros_pendentes (envio, enviado_em, alvo_id, dados, consentimento_em) VALUES (?, ?, ?, ?, ?)`)
    .run(envio, dados.enviado_em ?? null, alvo, JSON.stringify(dados), dados.consentimento?.em ?? null);
  return { id: Number(r.lastInsertRowid), nome: dados.titular.nome };
}

cadastros.post('/importar', raw({ type: () => true, limit: '5mb' }), (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw erro(400, 'Envie um arquivo .sipc.');
  const r = importarEnvelope(req.body);
  res.status(r.duplicado ? 200 : 201).json(r);
});

// ---------------------------------------------------------------- fila
function nomeTitular(linha) {
  try {
    return JSON.parse(linha.dados).titular?.nome ?? JSON.parse(linha.resultado || '{}').nome ?? '—';
  } catch {
    return '—';
  }
}

cadastros.get('/', (req, res) => {
  const status = ['pendente', 'aplicado', 'descartado'].includes(req.query.status) ? req.query.status : 'pendente';
  const linhas = db().prepare('SELECT * FROM cadastros_pendentes WHERE status = ? ORDER BY recebido_em DESC, id DESC').all(status);
  res.json(
    linhas.map((l) => {
      const d = l.status === 'pendente' ? JSON.parse(l.dados) : null;
      const res_ = l.resultado ? JSON.parse(l.resultado) : null;
      const fam = d?.familia ?? {};
      return {
        id: l.id,
        status: l.status,
        recebido_em: l.recebido_em,
        enviado_em: l.enviado_em,
        resolvido_em: l.resolvido_em,
        nome: d?.titular?.nome ?? res_?.nome ?? '—',
        nascimento: d?.titular?.nascimento ?? null,
        situacao_declarada: d?.situacao_declarada ?? null,
        alvo: l.alvo_id ? db().prepare('SELECT id, nome FROM pessoas WHERE id = ?').get(l.alvo_id) ?? null : null,
        familiares: d ? PAPEIS.filter((p) => fam[p]).length + (fam.filhos?.length ?? 0) : null,
        provavelDuplicado: d && !l.alvo_id ? (candidatos(db(), d.titular, 1)[0]?.pontos ?? 0) >= SUGERIR_VINCULO : false,
        resultado: res_,
      };
    }),
  );
});

function pendente(id) {
  const l = db().prepare('SELECT * FROM cadastros_pendentes WHERE id = ?').get(id);
  if (!l) throw erro(404, 'Cadastro não encontrado.');
  return l;
}

/** Só os campos de pessoa, já validados (erros de digitação no formulário viram mensagem clara). */
function dadosPessoa(entrada) {
  const p = {};
  for (const c of CAMPOS_PESSOA) if (entrada?.[c] != null && entrada[c] !== '') p[c] = entrada[c];
  delete p.conjuge_id;
  return p;
}

/** Ids já ligados ao titular em cada papel (reforçam a semelhança de nome). */
function relacionadosDe(id) {
  const f = id ? familiaDe(db(), id) : null;
  if (!f) return {};
  return { conjuge: [f.conjuge?.id], pai: [f.pai?.id], mae: [f.mae?.id], filho: f.filhos.map((x) => x.id) };
}

function sugestao(dados, modo, excluir = [], relacionados = []) {
  const cand = candidatos(db(), dados, 4)
    .filter((c) => !excluir.includes(c.id))
    .map((c) => (relacionados.includes(c.id) ? { ...c, pontos: c.pontos + 40, motivos: [...c.motivos, 'já vinculado ao titular'] } : c))
    .sort((x, y) => y.pontos - x.pontos);
  const top = cand[0];
  const acao = top && top.pontos >= SUGERIR_VINCULO ? 'vincular' : modo === 'aberto' ? 'aberto' : 'novo';
  return { candidatos: cand, sugestao: { acao, id: acao === 'vincular' ? top.id : null } };
}

cadastros.get('/:id', (req, res) => {
  const l = pendente(Number(req.params.id));
  if (l.status !== 'pendente') {
    return res.json({ id: l.id, status: l.status, recebido_em: l.recebido_em, resolvido_em: l.resolvido_em, resultado: l.resultado ? JSON.parse(l.resultado) : null });
  }
  const d = JSON.parse(l.dados);
  const titular = dadosPessoa(d.titular);
  const alvo = l.alvo_id ? db().prepare('SELECT * FROM pessoas WHERE id = ?').get(l.alvo_id) : null;
  const sugT = alvo
    ? { candidatos: candidatos(db(), titular, 4), sugestao: { acao: 'vincular', id: alvo.id } }
    : sugestao(titular, 'completo');
  // Para cada candidato, o que mudaria se o cadastro for vinculado a ele.
  const comparar = (id) => {
    const p = db().prepare('SELECT * FROM pessoas WHERE id = ?').get(id);
    return p ? { id, nome: p.nome, cadastro_aberto: !!p.cadastro_aberto, diferencas: diferencas(p, titular), familia: familiaDe(db(), id) } : null;
  };
  const idsComparar = [...new Set([alvo?.id, ...sugT.candidatos.map((c) => c.id)].filter(Boolean))];

  const familiares = [];
  const fam = d.familia ?? {};
  const rel = relacionadosDe(sugT.sugestao.acao === 'vincular' ? sugT.sugestao.id : null);
  const excluir = [sugT.sugestao.id].filter(Boolean);
  for (const papel of PAPEIS) {
    if (!fam[papel]?.dados?.nome) continue;
    const dp = dadosPessoa(fam[papel].dados);
    familiares.push({ chave: papel, papel, rotulo: ROTULO_PAPEL[papel], modo: fam[papel].modo, dados: dp, membro: !!fam[papel].dados.membro, ...sugestao(dp, fam[papel].modo, excluir, rel[papel] ?? []) });
  }
  (fam.filhos ?? []).forEach((f, i) => {
    if (!f?.dados?.nome) return;
    const dp = dadosPessoa(f.dados);
    familiares.push({ chave: `filho${i}`, papel: 'filho', rotulo: ROTULO_PAPEL.filho, modo: f.modo, dados: dp, membro: !!f.dados.membro, ...sugestao(dp, f.modo, excluir, rel.filho ?? []) });
  });

  res.json({
    id: l.id,
    status: l.status,
    recebido_em: l.recebido_em,
    enviado_em: l.enviado_em,
    consentimento_em: l.consentimento_em,
    situacao_declarada: d.situacao_declarada ?? null,
    situacao_rotulo: SITUACAO_DECLARADA[d.situacao_declarada] ?? null,
    igreja_anterior: d.igreja_anterior ?? null,
    observacao: d.observacao ?? null,
    alvo: alvo ? { id: alvo.id, nome: alvo.nome, cadastro_aberto: !!alvo.cadastro_aberto } : null,
    titular: { dados: titular, ...sugT, comparacoes: idsComparar.map(comparar).filter(Boolean) },
    familiares,
  });
});

/**
 * Aplica o cadastro.
 * corpo = {
 *   titular:    { acao: 'novo' | 'vincular', id?, campos?: string[] }   // campos: o que sobrescrever ao vincular
 *   familiares: { [chave]: { acao: 'novo' | 'aberto' | 'vincular' | 'ignorar', id? } }
 * }
 */
cadastros.post('/:id/aplicar', (req, res) => {
  const l = pendente(Number(req.params.id));
  if (l.status !== 'pendente') throw erro(409, 'Este cadastro já foi resolvido.');
  const d = JSON.parse(l.dados);
  const escolha = req.body ?? {};
  const t = escolha.titular ?? {};
  const titular = validarPessoa(dadosPessoa(d.titular));

  const resultado = transacao((c) => {
    const criados = [];
    const vinculados = [];
    // --- titular
    let tid;
    if (t.acao === 'vincular') {
      tid = Number(t.id);
      const atual = c.prepare('SELECT * FROM pessoas WHERE id = ?').get(tid);
      if (!atual) throw erro(404, 'Pessoa a vincular não encontrada.');
      const campos = Array.isArray(t.campos) ? t.campos.filter((k) => k in titular && k !== 'conjuge_id') : [];
      const upd = Object.fromEntries(campos.map((k) => [k, titular[k]]));
      atualizarPessoa(c, tid, upd);
      if (atual.cadastro_aberto) c.prepare("UPDATE pessoas SET cadastro_aberto = 0, origem = COALESCE(origem, 'formulario') WHERE id = ?").run(tid);
      vinculados.push({ id: tid, nome: upd.nome ?? atual.nome, papel: 'titular', campos });
    } else if (t.acao === 'novo') {
      const notas = [
        titular.observacoes,
        `Cadastro recebido por formulário em ${new Date().toLocaleDateString('pt-BR')}.`,
        SITUACAO_DECLARADA[d.situacao_declarada],
        d.igreja_anterior ? `Igreja anterior: ${d.igreja_anterior}.` : null,
      ].filter(Boolean);
      tid = inserirPessoa(c, { ...titular, observacoes: notas.join('\n') }, { origem: 'formulario' });
      criados.push({ id: tid, nome: titular.nome, papel: 'titular' });
    } else {
      throw erro(400, 'Escolha se o titular é uma pessoa nova ou se vincula a um cadastro existente.');
    }

    // --- familiares
    const fam = d.familia ?? {};
    const refDe = (chave, papel, item) => {
      const e = escolha.familiares?.[chave] ?? { acao: item.modo === 'aberto' ? 'aberto' : 'novo' };
      if (e.acao === 'ignorar') return undefined;
      const dp = dadosPessoa(item.dados);
      if (e.acao === 'vincular') {
        const id = Number(e.id);
        const p = c.prepare('SELECT * FROM pessoas WHERE id = ?').get(id);
        if (!p) throw erro(404, `${ROTULO_PAPEL[papel]}: pessoa a vincular não encontrada.`);
        if (id === tid) throw erro(400, `${ROTULO_PAPEL[papel]}: não pode ser o próprio titular.`);
        // Completa só o que estiver vazio no cadastro existente (não sobrescreve).
        const v = validarPessoa(dp);
        const vazios = Object.fromEntries(Object.entries(v).filter(([k, val]) => k !== 'nome' && k !== 'conjuge_id' && val != null && (p[k] == null || p[k] === '')));
        atualizarPessoa(c, id, vazios);
        vinculados.push({ id, nome: p.nome, papel });
        return { id };
      }
      return { novo: dp, aberto: e.acao === 'aberto', origem: 'formulario' };
    };
    const familia = {};
    for (const papel of PAPEIS) {
      if (!fam[papel]?.dados?.nome) continue;
      const ref = refDe(papel, papel, fam[papel]);
      if (ref) familia[papel] = ref;
    }
    const filhosRefs = [];
    (fam.filhos ?? []).forEach((f, i) => {
      if (!f?.dados?.nome) return;
      const ref = refDe(`filho${i}`, 'filho', f);
      if (ref) filhosRefs.push(ref);
    });
    if (filhosRefs.length) {
      // Soma aos filhos já vinculados (o formulário não remove ninguém).
      const existentes = familiaDe(c, tid).filhos.map((x) => ({ id: x.id }));
      familia.filhos = [...existentes, ...filhosRefs.filter((r) => !r.id || !existentes.some((e) => e.id === r.id))];
    }
    const antes = new Set(c.prepare('SELECT id FROM pessoas').all().map((x) => x.id));
    aplicarFamilia(c, tid, familia);
    for (const p of c.prepare('SELECT id, nome, cadastro_aberto FROM pessoas').all()) {
      if (!antes.has(p.id)) criados.push({ id: p.id, nome: p.nome, papel: 'familiar', aberto: !!p.cadastro_aberto });
    }

    const resumo = { nome: titular.nome, titular: tid, criados, vinculados };
    // Minimização (LGPD art. 6º, III): resolvido o cadastro, o conteúdo bruto deixa de ser guardado.
    c.prepare(`UPDATE cadastros_pendentes SET status = 'aplicado', resolvido_em = strftime('%Y-%m-%dT%H:%M:%SZ','now'),
               resultado = ?, dados = '{}' WHERE id = ?`).run(JSON.stringify(resumo), l.id);
    return resumo;
  });
  res.json(resultado);
});

cadastros.post('/:id/descartar', (req, res) => {
  const l = pendente(Number(req.params.id));
  if (l.status !== 'pendente') throw erro(409, 'Este cadastro já foi resolvido.');
  const motivo = String(req.body?.motivo ?? '').trim().slice(0, 300) || null;
  db().prepare(`UPDATE cadastros_pendentes SET status = 'descartado', resolvido_em = strftime('%Y-%m-%dT%H:%M:%SZ','now'),
               resultado = ?, dados = '{}' WHERE id = ?`)
    .run(JSON.stringify({ nome: nomeTitular(l), motivo }), l.id);
  res.json({ ok: true });
});

/** Apaga o registro de um cadastro já resolvido (o identificador de envio também some). */
cadastros.delete('/:id', (req, res) => {
  const l = pendente(Number(req.params.id));
  if (l.status === 'pendente') throw erro(409, 'Aplique ou descarte o cadastro antes de apagá-lo.');
  db().prepare('DELETE FROM cadastros_pendentes WHERE id = ?').run(l.id);
  res.json({ ok: true });
});
