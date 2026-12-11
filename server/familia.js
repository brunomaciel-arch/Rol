// Pessoas e vínculos de família (cônjuge, pai, mãe, filhos).
//
// Um familiar citado num cadastro pode ser:
//   • uma pessoa já cadastrada              → { id }
//   • cadastrado junto, com os seus dados   → { novo: { nome, nascimento, … } }
//   • deixado EM ABERTO (só o nome e pouco mais) → { novo: { nome, … }, aberto: true }
// O cadastro em aberto é uma pessoa real no banco (cadastro_aberto = 1, citado_por = quem citou):
// depois é aproveitado — completado no app ou pelo formulário personalizado da própria pessoa —
// sem duplicar o registro.

import { limpar, erro } from './db.js';
import { ehDataValida, hojeISO } from './regras/datas.js';

export const CAMPOS_PESSOA = [
  'nome', 'nascimento', 'genero', 'estado_civil', 'data_casamento', 'conjuge_id', 'conjuge_nome',
  'pai_nome', 'mae_nome', 'telefone', 'telefone2', 'email', 'logradouro', 'numero', 'complemento',
  'bairro', 'cidade', 'uf', 'cep', 'batismo_data', 'batismo_tipo', 'batismo_igreja', 'batismo_oficiante',
  'civilmente_capaz', 'congregacao', 'observacoes', 'nao_comunicar',
];
const CAMPOS_DATA = ['nascimento', 'data_casamento', 'batismo_data'];
const ESTADOS_CIVIS = ['solteiro', 'casado', 'viuvo', 'divorciado', 'separado', 'uniao_estavel'];

export const ROTULOS_CAMPOS = {
  nome: 'Nome', nascimento: 'Nascimento', genero: 'Gênero', estado_civil: 'Estado civil', data_casamento: 'Data do casamento',
  telefone: 'Telefone', telefone2: 'Telefone 2', email: 'E-mail', logradouro: 'Logradouro', numero: 'Número',
  complemento: 'Complemento', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF', cep: 'CEP', batismo_data: 'Data do batismo',
  batismo_tipo: 'Batizado na', batismo_igreja: 'Igreja do batismo', batismo_oficiante: 'Oficiante do batismo',
  congregacao: 'Congregação', observacoes: 'Observações',
};

export function validarPessoa(entrada, { parcial = false } = {}) {
  const p = {};
  for (const c of CAMPOS_PESSOA) if (c in entrada) p[c] = typeof entrada[c] === 'string' ? entrada[c].trim().slice(0, 500) : entrada[c];
  if (!parcial || 'nome' in p) {
    if (!p.nome || p.nome.length < 3) throw erro(400, 'Informe o nome completo.');
  }
  for (const c of CAMPOS_DATA) {
    if (p[c] && !ehDataValida(p[c])) throw erro(400, `Data inválida em “${ROTULOS_CAMPOS[c] ?? c}”${p.nome ? ` (${p.nome})` : ''}.`);
    if (p[c] && p[c] > hojeISO()) throw erro(400, `A data em “${ROTULOS_CAMPOS[c] ?? c}” está no futuro${p.nome ? ` (${p.nome})` : ''}.`);
  }
  if (p.genero && !['M', 'F'].includes(p.genero)) throw erro(400, 'Gênero inválido.');
  if (p.estado_civil && !ESTADOS_CIVIS.includes(p.estado_civil)) p.estado_civil = null;
  if (p.batismo_tipo && !['infancia', 'adulto'].includes(p.batismo_tipo)) p.batismo_tipo = null;
  if (p.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.email)) throw erro(400, `E-mail inválido${p.nome ? ` (${p.nome})` : ''}.`);
  if (p.uf) p.uf = String(p.uf).toUpperCase().slice(0, 2);
  if (p.conjuge_id === '' || p.conjuge_id === undefined) delete p.conjuge_id;
  if (p.conjuge_id != null) p.conjuge_id = Number(p.conjuge_id);
  if ('civilmente_capaz' in p) p.civilmente_capaz = p.civilmente_capaz ? 1 : 0;
  if ('nao_comunicar' in p) p.nao_comunicar = p.nao_comunicar ? 1 : 0;
  return limpar(p);
}

/** Insere uma pessoa (sem movimentação: ainda não está no rol). Retorna o id. */
export function inserirPessoa(c, dados, extra = {}) {
  const p = { ...dados, ...extra };
  const cols = Object.keys(p);
  const r = c.prepare(`INSERT INTO pessoas (${cols.join(',')}) VALUES (${cols.map((k) => ':' + k).join(',')})`).run(p);
  return Number(r.lastInsertRowid);
}

export function atualizarPessoa(c, id, dados) {
  const cols = Object.keys(dados);
  if (!cols.length) return;
  c.prepare(`UPDATE pessoas SET ${cols.map((k) => `${k} = :${k}`).join(', ')}, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`)
    .run({ ...dados, id });
}

const pessoa = (c, id) => c.prepare('SELECT * FROM pessoas WHERE id = ?').get(id);

/** Resolve uma referência a familiar: devolve o id (criando o cadastro novo/em aberto, se for o caso). */
export function resolverParente(c, ref, citadoPor, padrao = {}) {
  if (!ref) return null;
  if (ref.id) {
    const id = Number(ref.id);
    if (!pessoa(c, id)) throw erro(404, 'Familiar não encontrado.');
    return id;
  }
  if (ref.novo) {
    // Os dados informados prevalecem; `padrao` só completa o que faltar.
    const dados = validarPessoa({ ...padrao, ...ref.novo });
    return inserirPessoa(c, dados, { cadastro_aberto: ref.aberto ? 1 : 0, citado_por: citadoPor, origem: ref.origem || 'citado' });
  }
  return null;
}

/**
 * Aplica o estado desejado da família de uma pessoa.
 * familia = { conjuge?, pai?, mae?, filhos? } — cada chave AUSENTE fica como está;
 * presente com null/[] remove o vínculo.
 */
export function aplicarFamilia(c, pessoaId, familia = {}) {
  const eu = pessoa(c, pessoaId);
  if (!eu) throw erro(404, 'Pessoa não encontrada.');

  if ('conjuge' in familia) {
    const atual = eu.conjuge_id;
    const novo = resolverParente(c, familia.conjuge, pessoaId, { estado_civil: 'casado', data_casamento: eu.data_casamento ?? undefined });
    if (novo === pessoaId) throw erro(400, 'Cônjuge inválido.');
    if (atual && atual !== novo) c.prepare('UPDATE pessoas SET conjuge_id = NULL WHERE id = ? AND conjuge_id = ?').run(atual, pessoaId);
    c.prepare('UPDATE pessoas SET conjuge_id = ?, conjuge_nome = CASE WHEN ? IS NULL THEN conjuge_nome ELSE NULL END WHERE id = ?').run(novo, novo, pessoaId);
    if (novo) {
      c.prepare('UPDATE pessoas SET conjuge_id = ? WHERE id = ?').run(pessoaId, novo);
      c.prepare(`UPDATE pessoas SET data_casamento = COALESCE(data_casamento, ?), estado_civil = COALESCE(estado_civil, ?) WHERE id = ?`)
        .run(eu.data_casamento, eu.estado_civil, novo);
    }
  }

  for (const lado of ['pai', 'mae']) {
    if (!(lado in familia)) continue;
    const id = resolverParente(c, familia[lado], pessoaId, { genero: lado === 'pai' ? 'M' : 'F' });
    if (id === pessoaId) throw erro(400, 'Filiação inválida.');
    const nome = id ? pessoa(c, id).nome : null;
    c.prepare(`UPDATE pessoas SET ${lado}_id = ?, ${lado}_nome = ? WHERE id = ?`).run(id, nome, pessoaId);
  }

  if ('filhos' in familia) {
    // O titular é pai ou mãe conforme o gênero; o cônjuge, se houver, é o outro genitor.
    const atualizado = pessoa(c, pessoaId);
    const meuLado = atualizado.genero === 'F' ? 'mae' : 'pai';
    const outroLado = meuLado === 'pai' ? 'mae' : 'pai';
    const conjuge = atualizado.conjuge_id ? pessoa(c, atualizado.conjuge_id) : null;
    const desejados = new Set();
    for (const ref of familia.filhos || []) {
      const id = resolverParente(c, ref, pessoaId, {
        [`${meuLado}_nome`]: atualizado.nome,
        ...(conjuge ? { [`${outroLado}_nome`]: conjuge.nome } : {}),
      });
      if (!id || id === pessoaId) continue;
      desejados.add(id);
      c.prepare(`UPDATE pessoas SET ${meuLado}_id = ?, ${meuLado}_nome = ? WHERE id = ?`).run(pessoaId, atualizado.nome, id);
      if (conjuge) {
        c.prepare(`UPDATE pessoas SET ${outroLado}_id = COALESCE(${outroLado}_id, ?), ${outroLado}_nome = COALESCE(${outroLado}_nome, ?) WHERE id = ?`)
          .run(conjuge.id, conjuge.nome, id);
      }
    }
    // Filhos que deixaram de constar: desfaz só o vínculo com o titular.
    for (const f of c.prepare(`SELECT id FROM pessoas WHERE ${meuLado}_id = ?`).all(pessoaId)) {
      if (!desejados.has(f.id)) c.prepare(`UPDATE pessoas SET ${meuLado}_id = NULL WHERE id = ?`).run(f.id);
    }
  }
}

/** Família de uma pessoa, com o essencial de cada familiar. */
export function familiaDe(c, pessoaId) {
  const eu = pessoa(c, pessoaId);
  if (!eu) return null;
  const resumo = (id) => {
    if (!id) return null;
    const p = c.prepare('SELECT id, nome, nascimento, genero, cadastro_aberto FROM pessoas WHERE id = ?').get(id);
    return p ? { ...p, cadastro_aberto: !!p.cadastro_aberto } : null;
  };
  const filhos = c
    .prepare('SELECT id, nome, nascimento, genero, cadastro_aberto FROM pessoas WHERE (pai_id = :id OR mae_id = :id) AND id != :id ORDER BY nascimento IS NULL, nascimento, nome')
    .all({ id: pessoaId })
    .map((f) => ({ ...f, cadastro_aberto: !!f.cadastro_aberto }));
  return {
    conjuge: resumo(eu.conjuge_id),
    conjuge_nome: eu.conjuge_id ? null : eu.conjuge_nome,
    pai: resumo(eu.pai_id),
    pai_nome: eu.pai_id ? null : eu.pai_nome,
    mae: resumo(eu.mae_id),
    mae_nome: eu.mae_id ? null : eu.mae_nome,
    filhos,
    citado_por: resumo(eu.citado_por),
  };
}

// ---------------------------------------------------------------- semelhança (evitar duplicados)
export function normalizarNome(n) {
  return String(n || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\b(rev|pb|diac|presb)\.?\s+/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const digitos = (t) => String(t || '').replace(/\D/g, '').slice(-8);

/** Pessoas já cadastradas parecidas com os dados informados (nome, nascimento, telefone, e-mail). */
/** Lista enxuta de pessoas para comparar muitos cadastros de uma vez (importação). */
export const pessoasParaComparar = (c) => c.prepare('SELECT id, nome, nascimento, genero, telefone, telefone2, email, cadastro_aberto FROM pessoas').all();

export function candidatos(c, dados, limite = 3, pessoas = null) {
  const alvo = normalizarNome(dados.nome);
  if (!alvo) return [];
  const partes = alvo.split(' ');
  const primeiro = partes[0];
  const ultimo = partes[partes.length - 1];
  const tel = digitos(dados.telefone);
  const email = String(dados.email || '').toLowerCase();
  const lista = [];
  for (const p of pessoas ?? pessoasParaComparar(c)) {
    const n = normalizarNome(p.nome);
    const pp = n.split(' ');
    let pontos = 0;
    const motivos = [];
    if (n === alvo) {
      pontos += 60;
      motivos.push('mesmo nome');
    } else if (pp[0] === primeiro && pp[pp.length - 1] === ultimo) {
      pontos += 35;
      motivos.push('mesmo primeiro e último nome');
    } else if (pp[0] === primeiro && partes.length > 1 && pp.some((x) => partes.slice(1).includes(x) && x.length > 3)) {
      pontos += 20;
      motivos.push('nome parecido');
    }
    if (dados.nascimento && p.nascimento === dados.nascimento) {
      pontos += 30;
      motivos.push('mesma data de nascimento');
    }
    if (tel.length >= 8 && [p.telefone, p.telefone2].some((t) => digitos(t) === tel)) {
      pontos += 25;
      motivos.push('mesmo telefone');
    }
    if (email && p.email && p.email.toLowerCase() === email) {
      pontos += 25;
      motivos.push('mesmo e-mail');
    }
    if (pontos >= 50) lista.push({ id: p.id, nome: p.nome, nascimento: p.nascimento, cadastro_aberto: !!p.cadastro_aberto, pontos, motivos });
  }
  return lista.sort((a, b) => b.pontos - a.pontos).slice(0, limite);
}

/** Diferenças entre o que chegou e o cadastro existente (para escolher o que atualizar). */
export function diferencas(atual, novo) {
  const r = [];
  for (const [campo, rotulo] of Object.entries(ROTULOS_CAMPOS)) {
    const v = novo[campo];
    if (v == null || v === '') continue;
    const a = atual[campo];
    if (String(a ?? '') === String(v)) continue;
    r.push({ campo, rotulo, atual: a ?? null, novo: v, vazio: a == null || a === '' });
  }
  return r;
}
