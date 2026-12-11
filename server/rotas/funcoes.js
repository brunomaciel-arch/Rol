// Funções da igreja: sociedades internas (UCP, UPA, UMP, SAF, UPH), Escola Dominical,
// departamentos, ministérios e comissões — com participantes, cargos e mandatos.

import { Router } from 'express';
import { db, transacao, erro } from '../db.js';
import { membrosComEstado } from '../servicos.js';
import { hojeISO, ehDataValida, idade, somarMeses } from '../regras/datas.js';

export const funcoes = Router();

export const TIPOS_GRUPO = {
  sociedade: { rotulo: 'Sociedade interna', funcoes: ['Presidente', 'Vice-Presidente', '1º Secretário', '2º Secretário', 'Tesoureiro', 'Conselheiro', 'Sócio'] },
  ebd: { rotulo: 'Escola Dominical', funcoes: ['Superintendente', 'Vice-Superintendente', 'Secretário', 'Professor', 'Professor auxiliar', 'Aluno'] },
  departamento: { rotulo: 'Departamento', funcoes: ['Coordenador', 'Vice-Coordenador', 'Secretário', 'Tesoureiro', 'Membro'] },
  ministerio: { rotulo: 'Ministério', funcoes: ['Líder', 'Vice-Líder', 'Regente', 'Músico', 'Membro'] },
  comissao: { rotulo: 'Comissão', funcoes: ['Relator', 'Membro'] },
  outro: { rotulo: 'Outro', funcoes: ['Responsável', 'Membro'] },
};

// As faixas etárias são sugestões editáveis; confira o Manual Unificado das Sociedades Internas.
const PADRAO = [
  { tipo: 'sociedade', sigla: 'UCP', nome: 'União de Crianças Presbiterianas', idade_max: 11, mandato_meses: 12 },
  { tipo: 'sociedade', sigla: 'UPA', nome: 'União Presbiteriana de Adolescentes', idade_min: 12, idade_max: 18, mandato_meses: 12 },
  { tipo: 'sociedade', sigla: 'UMP', nome: 'União de Mocidade Presbiteriana', idade_min: 19, idade_max: 35, mandato_meses: 12 },
  { tipo: 'sociedade', sigla: 'SAF', nome: 'Sociedade Auxiliadora Feminina', genero: 'F', idade_min: 18, mandato_meses: 12 },
  { tipo: 'sociedade', sigla: 'UPH', nome: 'União Presbiteriana de Homens', genero: 'M', idade_min: 18, mandato_meses: 12 },
  { tipo: 'ebd', sigla: 'EBD', nome: 'Escola Dominical', mandato_meses: 12 },
];

const MEMBRO = new Set(['Membro', 'Sócio', 'Aluno', 'Músico']);
const ativa = (p, ref = hojeISO()) => (!p.inicio || p.inicio <= ref) && (!p.fim || p.fim >= ref);

function validarGrupo(b) {
  if (!TIPOS_GRUPO[b.tipo]) throw erro(400, 'Tipo inválido.');
  const nome = String(b.nome || '').trim();
  if (nome.length < 2) throw erro(400, 'Informe o nome.');
  const num = (v, a, z) => (v === '' || v == null ? null : Math.max(a, Math.min(z, Math.round(Number(v)))));
  const g = {
    tipo: b.tipo,
    nome,
    sigla: String(b.sigla || '').trim().toUpperCase().slice(0, 12) || null,
    descricao: String(b.descricao || '').trim() || null,
    idade_min: num(b.idade_min, 0, 120),
    idade_max: num(b.idade_max, 0, 120),
    genero: ['M', 'F'].includes(b.genero) ? b.genero : null,
    mandato_meses: num(b.mandato_meses, 1, 120),
    ativo: b.ativo === false ? 0 : 1,
  };
  if (g.idade_min != null && g.idade_max != null && g.idade_min > g.idade_max) throw erro(400, 'Faixa etária inválida.');
  return g;
}

function participacoes(grupoId) {
  return db()
    .prepare(`SELECT gp.*, p.nome AS pessoa_nome, p.nascimento, p.genero FROM grupo_participacoes gp LEFT JOIN pessoas p ON p.id = gp.pessoa_id
              WHERE gp.grupo_id = ? ORDER BY COALESCE(p.nome, gp.nome_livre) COLLATE NOCASE`)
    .all(grupoId)
    .map((x) => {
      const hoje = hojeISO();
      const vencido = x.fim && x.fim < hoje;
      const aviso = !vencido && x.fim && !MEMBRO.has(x.funcao) && x.fim <= somarMeses(hoje, 1);
      return { ...x, nome: x.pessoa_nome || x.nome_livre, idade: x.nascimento ? idade(x.nascimento) : null, ativa: ativa(x), vencido, aviso, cargo: !MEMBRO.has(x.funcao) };
    });
}

funcoes.get('/', (_req, res) => {
  const grupos = db().prepare('SELECT * FROM grupos ORDER BY ativo DESC, tipo, nome').all();
  res.json({
    tipos: TIPOS_GRUPO,
    grupos: grupos.map((g) => {
      const ps = participacoes(g.id);
      return {
        ...g,
        ativo: !!g.ativo,
        participantes: ps.filter((p) => p.ativa && !p.cargo).length,
        diretoria: ps.filter((p) => p.ativa && p.cargo).map((p) => ({ funcao: p.funcao, nome: p.nome, fim: p.fim })),
        mandatosVencidos: ps.filter((p) => p.cargo && p.vencido && !ps.some((q) => q.cargo && q.funcao === p.funcao && q.ativa)).length,
      };
    }),
  });
});

funcoes.post('/padrao', (_req, res) => {
  const criados = transacao((c) => {
    let n = 0;
    for (const g of PADRAO) {
      if (c.prepare('SELECT 1 FROM grupos WHERE sigla = ?').get(g.sigla)) continue;
      c.prepare(`INSERT INTO grupos (tipo, nome, sigla, idade_min, idade_max, genero, mandato_meses) VALUES (:tipo, :nome, :sigla, :idade_min, :idade_max, :genero, :mandato_meses)`)
        .run({ idade_min: null, idade_max: null, genero: null, ...g });
      n++;
    }
    return n;
  });
  res.json({ criados });
});

funcoes.post('/', (req, res) => {
  const g = validarGrupo(req.body);
  const id = Number(db().prepare(`INSERT INTO grupos (tipo, nome, sigla, descricao, idade_min, idade_max, genero, mandato_meses, ativo) VALUES (:tipo, :nome, :sigla, :descricao, :idade_min, :idade_max, :genero, :mandato_meses, :ativo)`).run(g).lastInsertRowid);
  res.status(201).json({ id });
});

function grupo(id) {
  const g = db().prepare('SELECT * FROM grupos WHERE id = ?').get(Number(id));
  if (!g) throw erro(404, 'Grupo não encontrado.');
  return g;
}

funcoes.get('/:id', (req, res) => {
  const g = grupo(req.params.id);
  const ps = participacoes(g.id);
  const jaAtivos = new Set(ps.filter((p) => p.ativa && p.pessoa_id).map((p) => p.pessoa_id));
  // Sugestões: quem está no rol (ou sem vínculo, se a faixa for de crianças) e cabe no perfil do grupo.
  const sugestoes = membrosComEstado()
    .filter(({ pessoa, estado }) => !jaAtivos.has(pessoa.id) && (estado.noRol || estado.situacao === 'nao_membro'))
    .filter(({ pessoa }) => !g.genero || pessoa.genero === g.genero)
    .filter(({ estado }) => (g.idade_min == null || (estado.idade != null && estado.idade >= g.idade_min)) && (g.idade_max == null || (estado.idade != null && estado.idade <= g.idade_max)))
    .filter(() => g.genero || g.idade_min != null || g.idade_max != null)
    .slice(0, 300)
    .map(({ pessoa, estado }) => ({ id: pessoa.id, nome: pessoa.nome, idade: estado.idade, noRol: estado.noRol }));
  res.json({ ...g, ativo: !!g.ativo, funcoes: TIPOS_GRUPO[g.tipo].funcoes, participacoes: ps, sugestoes });
});

funcoes.put('/:id', (req, res) => {
  const g = grupo(req.params.id);
  const n = validarGrupo({ ...g, ...req.body, ativo: req.body.ativo ?? !!g.ativo });
  db().prepare(`UPDATE grupos SET tipo = :tipo, nome = :nome, sigla = :sigla, descricao = :descricao, idade_min = :idade_min, idade_max = :idade_max, genero = :genero, mandato_meses = :mandato_meses, ativo = :ativo WHERE id = :id`).run({ ...n, id: g.id });
  res.json({ ok: true });
});

funcoes.delete('/:id', (req, res) => {
  const g = grupo(req.params.id);
  const n = db().prepare('SELECT COUNT(*) n FROM grupo_participacoes WHERE grupo_id = ?').get(g.id).n;
  if (n && !req.body?.confirmar) throw erro(409, `Este grupo tem ${n} registro(s) de participação. Para manter o histórico, prefira desativá-lo.`, { codigo: 'TEM_PARTICIPANTES' });
  db().prepare('DELETE FROM grupos WHERE id = ?').run(g.id);
  res.json({ ok: true });
});

function validarParticipacao(b, g) {
  const funcao = String(b.funcao || '').trim() || (TIPOS_GRUPO[g.tipo].funcoes.at(-1));
  const inicio = b.inicio || null;
  let fim = b.fim || null;
  for (const d of [inicio, fim]) if (d && !ehDataValida(d)) throw erro(400, 'Data inválida.');
  // Cargo com mandato: se o fim não foi informado, usa a duração padrão do grupo.
  if (!fim && inicio && !MEMBRO.has(funcao) && g.mandato_meses) fim = somarMeses(inicio, g.mandato_meses);
  if (inicio && fim && fim < inicio) throw erro(400, 'O fim deve ser posterior ao início.');
  return { funcao, inicio, fim, ata_referencia: String(b.ata_referencia || '').trim() || null, observacoes: String(b.observacoes || '').trim() || null };
}

funcoes.post('/:id/participantes', (req, res) => {
  const g = grupo(req.params.id);
  const base = validarParticipacao(req.body, g);
  const ids = Array.isArray(req.body.pessoas) ? req.body.pessoas.map(Number).filter(Boolean) : req.body.pessoa_id ? [Number(req.body.pessoa_id)] : [];
  const livre = String(req.body.nome_livre || '').trim();
  if (!ids.length && livre.length < 3) throw erro(400, 'Escolha a pessoa (ou informe o nome).');
  const n = transacao((c) => {
    const ins = c.prepare(`INSERT INTO grupo_participacoes (grupo_id, pessoa_id, nome_livre, funcao, inicio, fim, ata_referencia, observacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    if (!ids.length) {
      ins.run(g.id, null, livre, base.funcao, base.inicio, base.fim, base.ata_referencia, base.observacoes);
      return 1;
    }
    for (const id of ids) {
      if (!c.prepare('SELECT 1 FROM pessoas WHERE id = ?').get(id)) throw erro(404, 'Pessoa não encontrada.');
      ins.run(g.id, id, null, base.funcao, base.inicio, base.fim, base.ata_referencia, base.observacoes);
    }
    return ids.length;
  });
  res.status(201).json({ incluidos: n });
});

funcoes.put('/participacoes/:pid', (req, res) => {
  const p = db().prepare('SELECT * FROM grupo_participacoes WHERE id = ?').get(Number(req.params.pid));
  if (!p) throw erro(404, 'Registro não encontrado.');
  const g = grupo(p.grupo_id);
  const n = validarParticipacao({ ...p, ...req.body }, g);
  db().prepare('UPDATE grupo_participacoes SET funcao = :funcao, inicio = :inicio, fim = :fim, ata_referencia = :ata_referencia, observacoes = :observacoes WHERE id = :id').run({ ...n, id: p.id });
  res.json({ ok: true });
});

funcoes.delete('/participacoes/:pid', (req, res) => {
  db().prepare('DELETE FROM grupo_participacoes WHERE id = ?').run(Number(req.params.pid));
  res.json({ ok: true });
});

/** Participações de uma pessoa (para a ficha). */
export function funcoesDaPessoa(pessoaId) {
  return db()
    .prepare(`SELECT gp.id, gp.funcao, gp.inicio, gp.fim, g.id AS grupo_id, g.nome AS grupo, g.sigla, g.tipo
              FROM grupo_participacoes gp JOIN grupos g ON g.id = gp.grupo_id WHERE gp.pessoa_id = ? ORDER BY (gp.fim IS NULL OR gp.fim >= date('now')) DESC, gp.inicio DESC`)
    .all(pessoaId)
    .map((x) => ({ ...x, ativa: ativa(x) }));
}
