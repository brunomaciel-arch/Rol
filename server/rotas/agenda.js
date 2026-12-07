import { Router } from 'express';
import { db } from '../db.js';
import { nomeBodas, SITUACOES } from '../regras/catalogo.js';
import { hojeISO, partes, somarDias, idade } from '../regras/datas.js';
import { membrosComEstado, oficiosDetalhados } from '../servicos.js';

export const agenda = Router();

/** Próxima ocorrência (ISO) de um aniversário a partir de `ref`. */
function proximaOcorrencia(iso, ref) {
  const p = partes(iso);
  const r = partes(ref);
  let ano = r.y;
  const mk = (y) => {
    const dia = p.m === 2 && p.d === 29 && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 28 : p.d;
    return `${y}-${String(p.m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  };
  let d = mk(ano);
  if (d < ref) d = mk(++ano);
  return d;
}

function datasComemorativas(ref) {
  const membros = membrosComEstado(ref).filter(({ estado }) => estado.noRol);
  const porId = new Map(membros.map((m) => [m.pessoa.id, m]));

  const nascimentos = membros
    .filter(({ pessoa }) => pessoa.nascimento)
    .map(({ pessoa, estado }) => ({
      id: pessoa.id,
      nome: pessoa.nome,
      data: pessoa.nascimento,
      telefone: pessoa.telefone,
      rol: estado.rol,
      mes: partes(pessoa.nascimento).m,
      dia: partes(pessoa.nascimento).d,
    }));

  const vistos = new Set();
  const bodas = [];
  for (const { pessoa } of membros) {
    if (!pessoa.data_casamento || vistos.has(pessoa.id)) continue;
    if (!['casado', 'uniao_estavel'].includes(pessoa.estado_civil || 'casado')) continue;
    const conj = pessoa.conjuge_id ? porId.get(pessoa.conjuge_id) : null;
    vistos.add(pessoa.id);
    if (conj) vistos.add(conj.pessoa.id);
    const { m, d } = partes(pessoa.data_casamento);
    bodas.push({
      id: pessoa.id,
      conjugeId: conj?.pessoa.id ?? null,
      nome: conj ? `${pessoa.nome} & ${conj.pessoa.nome}` : pessoa.conjuge_nome ? `${pessoa.nome} & ${pessoa.conjuge_nome}` : pessoa.nome,
      data: pessoa.data_casamento,
      telefone: pessoa.telefone,
      mes: m,
      dia: d,
    });
  }
  return { nascimentos, bodas };
}

function enriquecer(item, ref, tipo) {
  const prox = proximaOcorrencia(item.data, ref);
  const anos = idade(item.data, prox);
  return {
    ...item,
    proxima: prox,
    anos,
    bodas: tipo === 'bodas' ? nomeBodas(anos) : undefined,
  };
}

agenda.get('/aniversarios', (req, res) => {
  const ref = hojeISO();
  const mes = Number(req.query.mes) || partes(ref).m;
  const ano = Number(req.query.ano) || partes(ref).y;
  const inicioMes = `${ano}-${String(mes).padStart(2, '0')}-01`;
  const { nascimentos, bodas } = datasComemorativas(ref);
  const ordenar = (a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR');
  res.json({
    mes,
    ano,
    nascimentos: nascimentos.filter((n) => n.mes === mes).map((n) => enriquecer(n, inicioMes, 'nasc')).sort(ordenar),
    bodas: bodas.filter((b) => b.mes === mes).map((b) => enriquecer(b, inicioMes, 'bodas')).sort(ordenar),
  });
});

function proximosDias(ref, dias) {
  const ate = somarDias(ref, dias);
  const { nascimentos, bodas } = datasComemorativas(ref);
  const filtra = (lista, tipo) =>
    lista
      .map((x) => enriquecer(x, ref, tipo))
      .filter((x) => x.proxima <= ate)
      .sort((a, b) => (a.proxima < b.proxima ? -1 : a.proxima > b.proxima ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')));
  return { nascimentos: filtra(nascimentos, 'nasc'), bodas: filtra(bodas, 'bodas'), ate };
}

agenda.get('/semana', (_req, res) => {
  res.json(proximosDias(hojeISO(), 7));
});

agenda.get('/painel', (_req, res) => {
  const ref = hojeISO();
  const todos = membrosComEstado(ref);
  const noRol = todos.filter(({ estado }) => estado.noRol);
  const contar = (f) => noRol.filter(f).length;

  const alertas = [];
  for (const { pessoa, estado } of noRol) {
    for (const a of estado.alertas) {
      if (a.codigo === 'sem_nascimento') continue;
      alertas.push({ ...a, pessoa: { id: pessoa.id, nome: pessoa.nome } });
    }
  }
  for (const o of oficiosDetalhados(ref)) {
    for (const a of o.alertas) alertas.push({ ...a, pessoa: o.pessoa_id ? { id: o.pessoa_id, nome: o.nome } : { id: null, nome: o.nome }, oficial: true });
  }
  const semNascimento = contar(({ estado }) => estado.idade == null);
  if (semNascimento) {
    alertas.push({ nivel: 'info', texto: `${semNascimento} membro(s) sem data de nascimento — necessária para listas de assembleia e aniversários.`, base: 'CI art. 13 §1', pessoa: null });
  }
  const ordem = { perigo: 0, alerta: 1, info: 2 };
  alertas.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);

  const recentes = db()
    .prepare(`SELECT m.id, m.tipo, m.data, m.pessoa_id, p.nome AS pessoa_nome FROM movimentacoes m JOIN pessoas p ON p.id = m.pessoa_id
              ORDER BY m.registrado_em DESC, m.id DESC LIMIT 8`)
    .all();

  const porSituacao = {};
  for (const { estado } of noRol) porSituacao[estado.situacao] = (porSituacao[estado.situacao] || 0) + 1;

  res.json({
    totais: {
      comungantes: contar(({ estado }) => estado.rol === 'comungante'),
      naoComungantes: contar(({ estado }) => estado.rol === 'nao_comungante'),
      plenaComunhao: contar(({ estado }) => estado.plenaComunhao),
      rolSeparado: contar(({ estado }) => estado.situacao === 'rol_separado'),
      disciplina: contar(({ estado }) => ['afastado', 'sob_processo'].includes(estado.situacao)),
      congregacoes: new Set(noRol.map(({ pessoa }) => pessoa.congregacao).filter(Boolean)).size,
    },
    porSituacao: Object.entries(porSituacao).map(([s, n]) => ({ situacao: s, rotulo: SITUACOES[s]?.rotulo, n })),
    alertas,
    semana: proximosDias(ref, 7),
    recentes,
  });
});
