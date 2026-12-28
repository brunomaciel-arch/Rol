// Estatísticas: entradas e saídas de membros por ano, Escola Dominical e atividades.
//
// Os números dos membros são os dos relatórios anuais ao Presbitério (calculados do histórico ou digitados
// para aquele ano), para as duas telas nunca se contradizerem. Aqui a igreja aparece inteira: a sede somada
// às congregações, que nos relatórios vão separadas.

import { Router } from 'express';
import { db, erro } from '../db.js';
import { baseRol, referencias, rolPorComunidade } from '../relatorio.js';
import { AULAS_SQL, faltando, matriculados } from '../ebd.js';
import { CATEGORIAS } from './atividades.js';
import { TIPOS } from '../regras/catalogo.js';
import { hojeISO, idade } from '../regras/datas.js';

export const estatisticas = Router();

const anoAtual = () => Number(hojeISO().slice(0, 4));
const anoValido = (a) => {
  const n = Number(a);
  if (!Number.isInteger(n) || n < 1900 || n > anoAtual()) throw erro(400, 'Ano inválido.');
  return n;
};

const zero = () => ({ h: 0, m: 0, t: 0 });
const mais = (...xs) => xs.reduce((s, x) => ({ h: s.h + (x?.h ?? 0), m: s.m + (x?.m ?? 0), t: s.t + (x?.t ?? 0) }), zero());
const menos = (a, b) => ({ h: Math.max(0, a.h - b.h), m: Math.max(0, a.m - b.m), t: Math.max(0, a.t - b.t) });

const CAMPO_ROL = /^(adm|dem)_|_(atual|anterior)$|^rol_separado$/;

/** Entradas e saídas de um ano. Quem já estava no rol e professou a fé (ou foi restaurado) não é entrada. */
function membrosDoAno(ano, base) {
  const partes = rolPorComunidade(ano, base).map((p) => ({ ...p, digitados: Object.fromEntries(Object.entries(p.digitados).filter(([k, v]) => CAMPO_ROL.test(k) && v && typeof v === 'object')) }));
  const v = Object.fromEntries(Object.keys(partes[0].valores).map((k) => [k, mais(...partes.map((p) => p.digitados[k] ?? p.valores[k]))]));

  const passagens = v.dem_nc_profissao;
  const restNoRol = mais(...partes.map((p) => (p.digitados.adm_com_restauracao ? null : p.restauracoes)));
  const profissao = menos(v.adm_com_profissao, passagens);
  // O que exceder as profissões de fé simples veio de "profissão de fé e batismo".
  const resto = menos(passagens, v.adm_com_profissao);
  const entradas = [
    ['Profissão de fé', profissao],
    ['Profissão de fé e batismo', menos(v.adm_com_profissao_batismo, resto)],
    ['Batismo na infância', v.adm_nc_batismo],
    ['Transferência', mais(v.adm_com_transferencia, v.adm_nc_transferencia)],
    ['Jurisdição', mais(v.adm_com_jurisdicao, v.adm_nc_jurisdicao)],
    ['Restauração', menos(v.adm_com_restauracao, restNoRol)],
    ['Designação do Presbitério', v.adm_com_designacao],
  ];
  const saidas = [
    ['Transferência', mais(v.dem_com_transferencia, v.dem_nc_transferencia)],
    ['Falecimento', mais(v.dem_com_falecimento, v.dem_nc_falecimento)],
    ['Exclusão', mais(v.dem_com_exclusao, v.dem_nc_exclusao)],
    ['Ordenação ao ministério', v.dem_com_ordenacao],
  ];
  const lista = (xs) => xs.map(([rotulo, n]) => ({ rotulo, ...n }));
  const rol = mais(v.com_atual, v.nc_atual);
  return {
    ano,
    emCurso: referencias(ano).emCurso,
    digitado: partes.some((p) => Object.keys(p.digitados).length),
    entradas: mais(...entradas.map((x) => x[1])),
    saidas: mais(...saidas.map((x) => x[1])),
    porEntrada: lista(entradas),
    porSaida: lista(saidas),
    passagens,
    transcricoes: partes.reduce((s, p) => s + p.transcricoes, 0),
    rol: { comungantes: v.com_atual.t, naoComungantes: v.nc_atual.t, total: rol.t, separado: v.rol_separado.t },
    pessoas: partes.flatMap((p) => p.pessoas).sort((a, b) => (a.data < b.data ? -1 : 1)),
  };
}

function primeiroAno() {
  const naoContam = Object.keys(TIPOS).filter((t) => TIPOS[t].estatistica === false);
  const ev = db().prepare(`SELECT MIN(data) d FROM movimentacoes WHERE tipo NOT IN (${naoContam.map(() => '?').join(',')})`).get(...naoContam).d;
  const salvosRol = db().prepare('SELECT ano, valores, anexos FROM relatorios_anuais ORDER BY ano').all()
    .find((r) => [JSON.parse(r.valores), ...Object.values(JSON.parse(r.anexos || '{}')).map((a) => a.valores ?? {})].some((v) => Object.keys(v).some((k) => CAMPO_ROL.test(k))))?.ano;
  return Math.min(ev ? Number(ev.slice(0, 4)) : anoAtual(), salvosRol ?? anoAtual());
}

estatisticas.get('/membros', (req, res) => {
  const fim = anoAtual();
  const primeiro = primeiroAno();
  const n = Math.min(100, Math.max(1, Number(req.query.anos) || 10));
  const base = baseRol();
  const anos = [];
  for (let a = Math.max(primeiro, fim - n + 1); a <= fim; a++) {
    const { pessoas: _p, ...x } = membrosDoAno(a, base);
    anos.push(x);
  }
  res.json({ primeiro, anos });
});

const FAIXAS = [['Até 11 anos', 0, 11], ['12 a 17', 12, 17], ['18 a 35', 18, 35], ['36 a 59', 36, 59], ['60 ou mais', 60, 200]];

estatisticas.get('/membros/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  const x = membrosDoAno(ano, baseRol());
  const comIdade = x.pessoas.map(({ nascimento, ...p }) => ({ ...p, idade: nascimento ? idade(nascimento, p.data) : null }));
  const faixas = FAIXAS.map(([rotulo, a, b]) => {
    const conta = (s) => comIdade.filter((p) => p.sentido === s && p.idade != null && p.idade >= a && p.idade <= b).length;
    return { rotulo, entradas: conta('entrada'), saidas: conta('saida') };
  });
  const semIdade = comIdade.filter((p) => p.sentido !== 'interna' && p.idade == null).length;
  res.json({ ...x, pessoas: comIdade, faixas, semIdade });
});

// ---------------- Escola Dominical ----------------
const razao = (a, b) => (b ? a / b : null);

function resumoAulas(aulas) {
  const soma = (k) => aulas.reduce((s, a) => s + a[k], 0);
  const dias = new Map();
  for (const a of aulas) {
    const d = dias.get(a.data) ?? { data: a.data, presentes: 0, chamados: 0, visitantes: 0 };
    d.presentes += a.presentes;
    d.chamados += a.chamados;
    d.visitantes += a.visitantes;
    dias.set(a.data, d);
  }
  return {
    aulas: aulas.length,
    dias: [...dias.values()].sort((a, b) => (a.data < b.data ? -1 : 1)),
    media: razao(soma('presentes'), dias.size),
    frequencia: razao(soma('presentes'), soma('chamados')),
    visitantes: soma('visitantes'),
  };
}

estatisticas.get('/ebd/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  const { inicio, fim } = referencias(ano);
  const todas = db().prepare(`${AULAS_SQL} WHERE a.data <= ? ORDER BY a.data, c.nome COLLATE NOCASE`).all(fim);
  const doAno = todas.filter((a) => a.data >= inicio);
  const classes = db().prepare('SELECT id, nome FROM ebd_classes ORDER BY COALESCE(idade_min, 999), nome COLLATE NOCASE').all();
  const alunosDa = db().prepare("SELECT COUNT(*) n FROM ebd_matriculas WHERE classe_id = ? AND papel = 'aluno' AND inicio <= ? AND (fim IS NULL OR fim >= ?)");
  const primeiroMat = db().prepare('SELECT MIN(inicio) d FROM ebd_matriculas').get().d;
  const primeiro = Math.min(ano, Number((primeiroMat ?? `${ano}`).slice(0, 4)));
  const porAno = [];
  for (let a = Math.max(primeiro, ano - 9); a <= ano; a++) {
    const r = referencias(a);
    const { dias: _d, ...x } = resumoAulas(todas.filter((y) => y.data >= r.inicio && y.data <= r.fim));
    porAno.push({ ano: a, alunos: matriculados('aluno', r.inicio, r.fim), professores: matriculados('professor', r.inicio, r.fim), ...x });
  }
  const { frequencia, ...resumo } = resumoAulas(doAno);
  res.json({
    ano,
    primeiro,
    ...resumo,
    frequencia,
    alunos: porAno.at(-1).alunos,
    professores: porAno.at(-1).professores,
    classes: classes
      .map((c) => {
        const { dias: _d, ...x } = resumoAulas(doAno.filter((a) => a.classe_id === c.id));
        return { ...c, ...x, alunos: alunosDa.get(c.id, fim, inicio).n };
      })
      .filter((c) => c.aulas || c.alunos),
    estudos: doAno.map((a) => ({ id: a.id, data: a.data, classe: a.classe, classe_id: a.classe_id, tema: a.tema, texto_biblico: a.texto_biblico, professor: a.professor, presentes: a.presentes, chamados: a.chamados, visitantes: a.visitantes })).reverse(),
    porAno,
    faltando: ano === anoAtual() ? faltando() : [],
  });
});

// ---------------- Atividades ----------------
function resumoRegistros(rs) {
  const q = rs.map((r) => r.quantidade);
  return { n: rs.length, total: q.reduce((s, x) => s + x, 0), media: razao(q.reduce((s, x) => s + x, 0), rs.length), maior: q.length ? Math.max(...q) : null, menor: q.length ? Math.min(...q) : null };
}

estatisticas.get('/atividades/:ano', (req, res) => {
  const ano = anoValido(req.params.ano);
  const doAno = (a) => db().prepare('SELECT * FROM atividade_registros WHERE data BETWEEN ? AND ? ORDER BY data, hora').all(`${a}-01-01`, `${a}-12-31`);
  const atuais = doAno(ano);
  const anteriores = doAno(ano - 1);
  const lista = db().prepare('SELECT * FROM atividades ORDER BY dia_semana IS NULL, dia_semana, hora, nome COLLATE NOCASE').all();
  const primeiro = db().prepare('SELECT MIN(data) d FROM atividade_registros').get().d;
  res.json({
    ano,
    primeiro: Math.min(ano, Number((primeiro ?? `${ano}`).slice(0, 4))),
    ...resumoRegistros(atuais),
    atividades: lista
      .map((a) => {
        const rs = atuais.filter((r) => r.atividade_id === a.id);
        return {
          id: a.id,
          nome: a.nome,
          categoria: CATEGORIAS[a.categoria] ?? CATEGORIAS.outro,
          ...resumoRegistros(rs),
          mediaAnterior: resumoRegistros(anteriores.filter((r) => r.atividade_id === a.id)).media,
          registros: rs.map((r) => ({ id: r.id, data: r.data, hora: r.hora, tema: r.tema, quantidade: r.quantidade })),
        };
      })
      .filter((a) => a.n),
  });
});
