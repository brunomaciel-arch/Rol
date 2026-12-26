// Escola Dominical: classes, matrículas, aulas (estudo, data, professor) e chamada.

import { Router } from 'express';
import { db, transacao, erro, limpar } from '../db.js';
import { membrosComEstado } from '../servicos.js';
import { AULAS_SQL, NOME, faltando, matriculasDaClasse } from '../ebd.js';
import { ehDataValida, hojeISO, somarDias } from '../regras/datas.js';

export const ebd = Router();

const inteiro = (v, max, rotulo) => {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw erro(400, `${rotulo} inválida.`);
  return n;
};
const texto = (v, max = 200) => String(v ?? '').trim().slice(0, max) || null;

function classe(id) {
  const c = db().prepare('SELECT * FROM ebd_classes WHERE id = ?').get(Number(id));
  if (!c) throw erro(404, 'Classe não encontrada.');
  return { ...c, ativa: !!c.ativa };
}

// ---------------- Classes ----------------
ebd.get('/', (_req, res) => {
  const hoje = hojeISO();
  const ano = hoje.slice(0, 4);
  const classes = db().prepare('SELECT * FROM ebd_classes ORDER BY ativa DESC, COALESCE(idade_min, 999), nome COLLATE NOCASE').all();
  res.json({
    classes: classes.map((c) => {
      const ms = matriculasDaClasse(c.id, `${ano}-01-01`, hoje);
      const chamadas = ms.reduce((s, m) => s + m.chamadas, 0);
      return {
        ...c,
        ativa: !!c.ativa,
        alunos: ms.filter((m) => m.ativa && m.papel === 'aluno').length,
        professores: ms.filter((m) => m.ativa && m.papel === 'professor').map((m) => m.nome),
        aulas: db().prepare('SELECT COUNT(*) n FROM ebd_aulas WHERE classe_id = ? AND data BETWEEN ? AND ?').get(c.id, `${ano}-01-01`, hoje).n,
        frequencia: chamadas ? ms.reduce((s, m) => s + m.presencas, 0) / chamadas : null,
      };
    }),
    faltando: faltando(),
  });
});

function validarClasse(b) {
  const nome = texto(b.nome, 80);
  if (!nome || nome.length < 2) throw erro(400, 'Informe o nome da classe.');
  const c = { nome, idade_min: inteiro(b.idade_min, 120, 'Idade'), idade_max: inteiro(b.idade_max, 120, 'Idade'), local: texto(b.local, 80), ativa: b.ativa === false ? 0 : 1 };
  if (c.idade_min != null && c.idade_max != null && c.idade_min > c.idade_max) throw erro(400, 'Faixa etária inválida.');
  return c;
}

ebd.post('/classes', (req, res) => {
  const c = validarClasse(req.body);
  const id = Number(db().prepare('INSERT INTO ebd_classes (nome, idade_min, idade_max, local, ativa) VALUES (:nome, :idade_min, :idade_max, :local, :ativa)').run(c).lastInsertRowid);
  res.status(201).json({ id });
});

ebd.put('/classes/:id', (req, res) => {
  const c = classe(req.params.id);
  db().prepare('UPDATE ebd_classes SET nome = :nome, idade_min = :idade_min, idade_max = :idade_max, local = :local, ativa = :ativa WHERE id = :id').run({ ...validarClasse({ ...c, ...req.body }), id: c.id });
  res.json({ ok: true });
});

ebd.delete('/classes/:id', (req, res) => {
  const c = classe(req.params.id);
  if (db().prepare('SELECT 1 FROM ebd_aulas WHERE classe_id = ?').get(c.id)) throw erro(409, 'Esta classe já tem aulas registradas. Para manter o histórico, desative-a.', { codigo: 'TEM_AULAS' });
  db().prepare('DELETE FROM ebd_classes WHERE id = ?').run(c.id);
  res.json({ ok: true });
});

ebd.get('/classes/:id', (req, res) => {
  const c = classe(req.params.id);
  const hoje = hojeISO();
  const matriculas = matriculasDaClasse(c.id, `${hoje.slice(0, 4)}-01-01`, hoje);
  // Sugestões: alunos já lançados em Funções da igreja e quem cabe na faixa etária, sem classe em curso.
  const comClasse = new Set(db().prepare('SELECT pessoa_id FROM ebd_matriculas WHERE pessoa_id IS NOT NULL AND (fim IS NULL OR fim >= ?)').all(hoje).map((x) => x.pessoa_id));
  const doGrupo = new Set(
    db().prepare(`SELECT gp.pessoa_id FROM grupo_participacoes gp JOIN grupos g ON g.id = gp.grupo_id WHERE g.tipo = 'ebd' AND gp.funcao = 'Aluno' AND gp.pessoa_id IS NOT NULL AND (gp.fim IS NULL OR gp.fim >= ?)`).all(hoje).map((x) => x.pessoa_id),
  );
  const comFaixa = c.idade_min != null || c.idade_max != null;
  const cabe = (i) => (c.idade_min == null || (i != null && i >= c.idade_min)) && (c.idade_max == null || (i != null && i <= c.idade_max));
  const sugestoes = membrosComEstado()
    .filter(({ pessoa, estado }) => !comClasse.has(pessoa.id) && (estado.noRol || estado.situacao === 'nao_membro') && cabe(estado.idade) && (comFaixa || doGrupo.has(pessoa.id)))
    .slice(0, 300)
    .map(({ pessoa, estado }) => ({ id: pessoa.id, nome: pessoa.nome, idade: estado.idade, noRol: estado.noRol }));
  res.json({ ...c, matriculas, sugestoes });
});

// ---------------- Matrículas ----------------
function dataMatricula(v, padrao = hojeISO()) {
  const d = v || padrao;
  if (!ehDataValida(d)) throw erro(400, 'Data inválida.');
  return d;
}

const emCurso = (c, classeId, papel, pessoaId, nome) =>
  c.prepare(`SELECT 1 FROM ebd_matriculas WHERE classe_id = ? AND papel = ? AND (fim IS NULL OR fim >= ?) AND ${pessoaId ? 'pessoa_id = ?' : 'pessoa_id IS NULL AND lower(nome_livre) = lower(?)'}`)
    .get(classeId, papel, hojeISO(), pessoaId ?? nome);

ebd.post('/classes/:id/matriculas', (req, res) => {
  const cl = classe(req.params.id);
  const b = req.body;
  const papel = b.papel === 'professor' ? 'professor' : 'aluno';
  const inicio = dataMatricula(b.inicio);
  const ids = [...new Set((Array.isArray(b.pessoas) ? b.pessoas : []).map(Number).filter(Boolean))];
  const nome = texto(b.nome_livre, 120);
  if (!ids.length && (!nome || nome.length < 3)) throw erro(400, 'Escolha a pessoa (ou informe o nome).');
  if (b.nascimento && !ehDataValida(b.nascimento)) throw erro(400, 'Data de nascimento inválida.');
  const n = transacao((c) => {
    const ins = c.prepare('INSERT INTO ebd_matriculas (classe_id, pessoa_id, nome_livre, nascimento, papel, inicio) VALUES (?, ?, ?, ?, ?, ?)');
    if (!ids.length) {
      if (emCurso(c, cl.id, papel, null, nome)) throw erro(409, `${nome} já está nesta classe.`);
      ins.run(cl.id, null, nome, b.nascimento || null, papel, inicio);
      return 1;
    }
    let k = 0;
    for (const id of ids) {
      if (!c.prepare('SELECT 1 FROM pessoas WHERE id = ?').get(id)) throw erro(404, 'Pessoa não encontrada.');
      if (emCurso(c, cl.id, papel, id)) continue; // já matriculado: não repete
      ins.run(cl.id, id, null, null, papel, inicio);
      k++;
    }
    return k;
  });
  res.status(201).json({ incluidos: n });
});

/** Mudança de classe (promoção de fim de ano): encerra a matrícula atual e abre outra na classe nova. */
ebd.post('/matriculas/mover', (req, res) => {
  const destino = classe(req.body.classe_id);
  const data = dataMatricula(req.body.data);
  const ids = (Array.isArray(req.body.matriculas) ? req.body.matriculas : []).map(Number).filter(Boolean);
  if (!ids.length) throw erro(400, 'Escolha os alunos.');
  const n = transacao((c) => {
    let k = 0;
    for (const id of ids) {
      const m = c.prepare('SELECT * FROM ebd_matriculas WHERE id = ?').get(id);
      if (!m || m.classe_id === destino.id) continue;
      if (data <= m.inicio) throw erro(400, 'A mudança deve ser depois do início da matrícula.');
      c.prepare('UPDATE ebd_matriculas SET fim = ? WHERE id = ?').run(somarDias(data, -1), id);
      if (!emCurso(c, destino.id, m.papel, m.pessoa_id, m.nome_livre)) {
        c.prepare('INSERT INTO ebd_matriculas (classe_id, pessoa_id, nome_livre, nascimento, papel, inicio) VALUES (?, ?, ?, ?, ?, ?)').run(destino.id, m.pessoa_id, m.nome_livre, m.nascimento, m.papel, data);
      }
      k++;
    }
    return k;
  });
  res.json({ movidos: n });
});

function matricula(id) {
  const m = db().prepare('SELECT * FROM ebd_matriculas WHERE id = ?').get(Number(id));
  if (!m) throw erro(404, 'Matrícula não encontrada.');
  return m;
}

ebd.put('/matriculas/:id', (req, res) => {
  const m = matricula(req.params.id);
  const inicio = dataMatricula(req.body.inicio, m.inicio);
  const fim = 'fim' in req.body ? req.body.fim || null : m.fim;
  if (fim && !ehDataValida(fim)) throw erro(400, 'Data inválida.');
  if (fim && fim < inicio) throw erro(400, 'O fim deve ser posterior ao início.');
  db().prepare('UPDATE ebd_matriculas SET inicio = ?, fim = ? WHERE id = ?').run(inicio, fim, m.id);
  res.json({ ok: true });
});

ebd.delete('/matriculas/:id', (req, res) => {
  const m = matricula(req.params.id);
  if (db().prepare('SELECT 1 FROM ebd_presencas WHERE matricula_id = ?').get(m.id)) throw erro(409, 'Este aluno já consta em chamadas. Encerre a matrícula para manter o histórico.', { codigo: 'TEM_CHAMADAS' });
  db().prepare('DELETE FROM ebd_matriculas WHERE id = ?').run(m.id);
  res.json({ ok: true });
});

// ---------------- Aulas e chamada ----------------
ebd.get('/aulas', (req, res) => {
  const de = ehDataValida(req.query.de) ? req.query.de : '0000-01-01';
  const ate = ehDataValida(req.query.ate) ? req.query.ate : '9999-12-31';
  const cl = Number(req.query.classe) || null;
  res.json(db().prepare(`${AULAS_SQL} WHERE a.data BETWEEN ? AND ? ${cl ? 'AND a.classe_id = ?' : ''} ORDER BY a.data DESC, c.nome COLLATE NOCASE`).all(...(cl ? [de, ate, cl] : [de, ate])));
});

/** Alunos a chamar: os matriculados na data e, numa aula já registrada, quem já constava nela. */
function chamada(classeId, data, aulaId = null) {
  return db()
    .prepare(`SELECT m.id, m.pessoa_id, ${NOME} AS nome, x.presente FROM ebd_matriculas m LEFT JOIN pessoas p ON p.id = m.pessoa_id
              LEFT JOIN ebd_presencas x ON x.matricula_id = m.id AND x.aula_id = ?
              WHERE m.papel = 'aluno' AND m.classe_id = ? AND ((m.inicio <= ? AND (m.fim IS NULL OR m.fim >= ?)) OR x.aula_id IS NOT NULL) ORDER BY nome COLLATE NOCASE`)
    .all(aulaId, classeId, data, data)
    .map((a) => ({ ...a, presente: !!a.presente }));
}

ebd.get('/chamada', (req, res) => {
  const cl = classe(req.query.classe);
  if (!ehDataValida(req.query.data)) throw erro(400, 'Data inválida.');
  const aula = db().prepare(`${AULAS_SQL} WHERE a.classe_id = ? AND a.data = ?`).get(cl.id, req.query.data) ?? null;
  const professores = matriculasDaClasse(cl.id).filter((m) => m.ativa && m.papel === 'professor').map((m) => m.nome);
  res.json({ aula, alunos: chamada(cl.id, req.query.data, aula?.id ?? null), professores });
});

function validarAula(b) {
  const cl = classe(b.classe_id);
  if (!ehDataValida(b.data)) throw erro(400, 'Informe uma data válida.');
  if (b.data > hojeISO()) throw erro(400, 'Registre somente aulas já dadas.');
  const tema = texto(b.tema);
  if (!tema) throw erro(400, 'Informe o tema do estudo.');
  return limpar({ classe_id: cl.id, data: b.data, tema, texto_biblico: texto(b.texto_biblico, 120), professor: texto(b.professor, 120), visitantes: inteiro(b.visitantes, 10000, 'Quantidade de visitantes') ?? 0, observacao: texto(b.observacao, 500) });
}

function gravarChamada(c, aulaId, a, presentes) {
  const sim = new Set((Array.isArray(presentes) ? presentes : []).map(Number));
  const lista = chamada(a.classe_id, a.data, aulaId);
  c.prepare('DELETE FROM ebd_presencas WHERE aula_id = ?').run(aulaId);
  const ins = c.prepare('INSERT INTO ebd_presencas (aula_id, matricula_id, presente) VALUES (?, ?, ?)');
  for (const x of lista) ins.run(aulaId, x.id, sim.has(x.id) ? 1 : 0);
}

const repetida = (a, menos = 0) => {
  if (db().prepare('SELECT 1 FROM ebd_aulas WHERE classe_id = ? AND data = ? AND id <> ?').get(a.classe_id, a.data, menos)) throw erro(409, 'Já existe uma aula desta classe nesta data.');
};

ebd.post('/aulas', (req, res) => {
  const a = validarAula(req.body);
  repetida(a);
  const id = transacao((c) => {
    const novo = Number(c.prepare('INSERT INTO ebd_aulas (classe_id, data, tema, texto_biblico, professor, visitantes, observacao) VALUES (:classe_id, :data, :tema, :texto_biblico, :professor, :visitantes, :observacao)').run(a).lastInsertRowid);
    gravarChamada(c, novo, a, req.body.presentes);
    return novo;
  });
  res.status(201).json({ id });
});

ebd.put('/aulas/:id', (req, res) => {
  const atual = db().prepare('SELECT * FROM ebd_aulas WHERE id = ?').get(Number(req.params.id));
  if (!atual) throw erro(404, 'Aula não encontrada.');
  // A aula não muda de classe: a chamada é daquela turma.
  const a = validarAula({ ...atual, ...req.body, classe_id: atual.classe_id });
  repetida(a, atual.id);
  transacao((c) => {
    c.prepare('UPDATE ebd_aulas SET classe_id = :classe_id, data = :data, tema = :tema, texto_biblico = :texto_biblico, professor = :professor, visitantes = :visitantes, observacao = :observacao WHERE id = :id').run({ ...a, id: atual.id });
    if (Array.isArray(req.body.presentes)) gravarChamada(c, atual.id, a, req.body.presentes);
  });
  res.json({ ok: true });
});

ebd.delete('/aulas/:id', (req, res) => {
  if (!db().prepare('DELETE FROM ebd_aulas WHERE id = ?').run(Number(req.params.id)).changes) throw erro(404, 'Aula não encontrada.');
  res.json({ ok: true });
});
