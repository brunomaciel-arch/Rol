// Escola Dominical: matrículas por período, frequência e estudos dados.

import { db } from './db.js';
import { hojeISO, idade } from './regras/datas.js';

/** Aulas seguidas sem comparecer para o aluno aparecer em "Faltando". */
export const FALTAS_SEGUIDAS = 3;

export const temClasses = () => !!db().prepare('SELECT 1 FROM ebd_matriculas LIMIT 1').get();

/** Pessoas distintas matriculadas em algum momento do período (quem mudou de classe conta uma vez). */
export function matriculados(papel, de, ate) {
  return db()
    .prepare(`SELECT COUNT(DISTINCT COALESCE('p' || pessoa_id, 'n' || lower(nome_livre))) n FROM ebd_matriculas
              WHERE papel = ? AND inicio <= ? AND (fim IS NULL OR fim >= ?)`)
    .get(papel, ate, de).n;
}

export const NOME = 'COALESCE(p.nome, m.nome_livre)';

/** Matrículas de uma classe, com a frequência do período. */
export function matriculasDaClasse(classeId, de = '0000-01-01', ate = '9999-12-31') {
  const hoje = hojeISO();
  return db()
    .prepare(`SELECT m.*, ${NOME} AS nome, COALESCE(p.nascimento, m.nascimento) AS nasc,
                (SELECT COUNT(*) FROM ebd_presencas x JOIN ebd_aulas a ON a.id = x.aula_id WHERE x.matricula_id = m.id AND a.data BETWEEN ? AND ?) AS chamadas,
                (SELECT COUNT(*) FROM ebd_presencas x JOIN ebd_aulas a ON a.id = x.aula_id WHERE x.matricula_id = m.id AND x.presente = 1 AND a.data BETWEEN ? AND ?) AS presencas
              FROM ebd_matriculas m LEFT JOIN pessoas p ON p.id = m.pessoa_id WHERE m.classe_id = ? ORDER BY nome COLLATE NOCASE`)
    .all(de, ate, de, ate, classeId)
    .map(({ nasc, ...m }) => ({ ...m, idade: nasc ? idade(nasc) : null, ativa: m.inicio <= hoje && (!m.fim || m.fim >= hoje) }));
}

/** Alunos em curso que faltaram às últimas aulas da classe. */
export function faltando(minimo = FALTAS_SEGUIDAS) {
  const hoje = hojeISO();
  const alunos = db()
    .prepare(`SELECT m.id, m.pessoa_id, ${NOME} AS nome, c.nome AS classe FROM ebd_matriculas m JOIN ebd_classes c ON c.id = m.classe_id LEFT JOIN pessoas p ON p.id = m.pessoa_id
              WHERE m.papel = 'aluno' AND c.ativa = 1 AND m.inicio <= ? AND (m.fim IS NULL OR m.fim >= ?) ORDER BY nome COLLATE NOCASE`)
    .all(hoje, hoje);
  const chamadas = db().prepare('SELECT x.presente, a.data FROM ebd_presencas x JOIN ebd_aulas a ON a.id = x.aula_id WHERE x.matricula_id = ? ORDER BY a.data DESC');
  return alunos
    .map((a) => {
      const cs = chamadas.all(a.id);
      const i = cs.findIndex((c) => c.presente);
      return { ...a, faltas: i < 0 ? cs.length : i, ultima: i < 0 ? null : cs[i].data };
    })
    .filter((a) => a.faltas >= minimo)
    .sort((a, b) => b.faltas - a.faltas);
}

export const AULAS_SQL = `SELECT a.*, c.nome AS classe,
    (SELECT COUNT(*) FROM ebd_presencas x WHERE x.aula_id = a.id) AS chamados,
    (SELECT COUNT(*) FROM ebd_presencas x WHERE x.aula_id = a.id AND x.presente = 1) AS presentes
  FROM ebd_aulas a JOIN ebd_classes c ON c.id = a.classe_id`;

/** Classes da Escola Dominical de uma pessoa, para a ficha. */
export function classesDaPessoa(pessoaId) {
  const hoje = hojeISO();
  return db()
    .prepare(`SELECT m.id, m.papel, m.inicio, m.fim, c.nome AS classe,
                (SELECT COUNT(*) FROM ebd_presencas x WHERE x.matricula_id = m.id) AS chamadas,
                (SELECT COUNT(*) FROM ebd_presencas x WHERE x.matricula_id = m.id AND x.presente = 1) AS presencas
              FROM ebd_matriculas m JOIN ebd_classes c ON c.id = m.classe_id WHERE m.pessoa_id = ? ORDER BY m.inicio DESC`)
    .all(pessoaId)
    .map((m) => ({ ...m, ativa: m.inicio <= hoje && (!m.fim || m.fim >= hoje) }));
}
