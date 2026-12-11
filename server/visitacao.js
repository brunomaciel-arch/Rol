// Plano de visitação: famílias do rol, última visita, prioridades e distribuição entre os visitantes.
//
// Fundamento: o pastor visita os membros e assiste os enfermos e aflitos (CI art. 36 a, f); os
// presbíteros visitam os fiéis e as famílias (CI art. 51 c); os diáconos visitam os necessitados
// e os enfermos (CI art. 53). Cada família recebe um responsável; o plano agenda as visitas de quem
// está há mais tempo sem visita, com prioridade para enfermos, enlutados, afastados e recém-chegados.

import { db } from './db.js';
import { membrosComEstado, oficiosDetalhados, comTitulo } from './servicos.js';
import { hojeISO, idade, somarMeses, somarDias, diffDias } from './regras/datas.js';
import { normalizarNome } from './familia.js';

export const MOTIVOS = {
  rotina: { rotulo: 'Visita regular', ato: 'visita' },
  enfermo: { rotulo: 'Enfermidade', ato: 'visita_enfermo' },
  luto: { rotulo: 'Luto', ato: 'visita' },
  afastado: { rotulo: 'Afastado da comunhão', ato: 'visita_afastado' },
  novo_membro: { rotulo: 'Novo membro', ato: 'visita' },
  idoso: { rotulo: 'Idoso', ato: 'visita' },
  nascimento: { rotulo: 'Nascimento', ato: 'visita' },
  catecumeno: { rotulo: 'Preparação para a profissão de fé', ato: 'visita' },
  necessidade: { rotulo: 'Necessidade material', ato: 'assistencia_necessitados' },
  outro: { rotulo: 'Outro', ato: 'visita' },
};

/** Atos pastorais que contam como visita à pessoa. */
const ATOS_VISITA = ['visita', 'visita_enfermo', 'visita_afastado', 'culto_domestico', 'ceia_enfermo', 'assistencia_necessitados'];

export function intervaloMeses() {
  const v = Number(db().prepare("SELECT valor FROM meta WHERE chave = 'visitacao_intervalo_meses'").get()?.valor);
  return Number.isInteger(v) && v >= 1 && v <= 36 ? v : 12;
}

export function definirIntervalo(meses) {
  db().prepare("INSERT INTO meta (chave, valor) VALUES ('visitacao_intervalo_meses', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run(String(meses));
}

/** Pastores, presbíteros e diáconos em exercício: quem pode receber famílias. */
export function visitantes(ref = hojeISO()) {
  const tipo = { ministro: 'pastor', presbitero: 'presbitero', diacono: 'diacono' };
  const titulo = { ministro: 'Rev.', presbitero: 'Presb.', diacono: 'Diác.' };
  const vistos = new Map();
  for (const o of oficiosDetalhados(ref)) {
    if (!o.pessoa_id || o.situacao !== 'exercicio') continue;
    const atual = vistos.get(o.pessoa_id);
    // Quem é pastor e também presbítero aparece uma vez, com o ofício mais alto.
    const ordem = ['ministro', 'presbitero', 'diacono'];
    if (atual && ordem.indexOf(atual.oficio) <= ordem.indexOf(o.oficio)) continue;
    vistos.set(o.pessoa_id, { id: o.pessoa_id, nome: comTitulo(titulo[o.oficio], o.nome), nomeSimples: o.nome, tipo: tipo[o.oficio], oficio: o.oficio, oficioId: o.id });
  }
  const ordem = { pastor: 0, presbitero: 1, diacono: 2 };
  return [...vistos.values()].sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || a.nomeSimples.localeCompare(b.nomeSimples, 'pt-BR'));
}

const chaveEndereco = (p) => (p.logradouro && p.numero ? normalizarNome(`${p.logradouro} ${p.numero} ${p.complemento ?? ''} ${p.cidade ?? ''}`) : null);

/**
 * Famílias do rol: cônjuges, filhos menores (ou não comungantes) e quem mora no mesmo endereço.
 * A chave de cada família é o id do seu titular.
 */
export function familias(ref = hojeISO()) {
  const membros = membrosComEstado(ref).filter(({ estado }) => estado.noRol && !estado.rolSeparadoDesde);
  const porId = new Map(membros.map((m) => [m.pessoa.id, m]));
  const pai = new Map(membros.map((m) => [m.pessoa.id, m.pessoa.id]));
  const raiz = (x) => {
    while (pai.get(x) !== x) {
      pai.set(x, pai.get(pai.get(x)));
      x = pai.get(x);
    }
    return x;
  };
  const unir = (a, b) => {
    if (!porId.has(a) || !porId.has(b)) return;
    const ra = raiz(a);
    const rb = raiz(b);
    if (ra !== rb) pai.set(ra, rb);
  };
  const enderecos = new Map();
  for (const { pessoa: p, estado } of membros) {
    if (p.conjuge_id) unir(p.id, p.conjuge_id);
    const menor = estado.rol === 'nao_comungante' || (idade(p.nascimento, ref) ?? 99) < 18;
    if (menor) {
      if (p.pai_id) unir(p.id, p.pai_id);
      if (p.mae_id) unir(p.id, p.mae_id);
    }
    const k = chaveEndereco(p);
    if (k) {
      if (enderecos.has(k)) unir(p.id, enderecos.get(k));
      else enderecos.set(k, p.id);
    }
  }
  const grupos = new Map();
  for (const m of membros) {
    const r = raiz(m.pessoa.id);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(m);
  }
  return [...grupos.values()].map((ms) => {
    // Titular: o comungante mais velho (com data de nascimento), senão o primeiro em ordem alfabética.
    const ordenados = [...ms].sort((a, b) => {
      const ca = a.estado.rol === 'comungante' ? 0 : 1;
      const cb = b.estado.rol === 'comungante' ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return (a.pessoa.nascimento ?? '9999').localeCompare(b.pessoa.nascimento ?? '9999') || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt-BR');
    });
    const titular = ordenados[0].pessoa;
    const sobrenome = titular.nome.trim().split(/\s+/).at(-1);
    const comEndereco = ordenados.find((m) => m.pessoa.logradouro)?.pessoa ?? titular;
    const comTelefone = ordenados.find((m) => m.pessoa.telefone || m.pessoa.telefone2)?.pessoa;
    return {
      id: titular.id,
      nome: ms.length > 1 ? `Família ${sobrenome}` : titular.nome,
      titular: { id: titular.id, nome: titular.nome },
      membros: ordenados.map(({ pessoa: p, estado }) => ({
        id: p.id, nome: p.nome, idade: idade(p.nascimento, ref), genero: p.genero, rol: estado.rol, situacao: estado.situacao,
        afastado: estado.afastado, dataAdmissao: estado.dataAdmissao, congregacao: p.congregacao,
      })),
      endereco: [comEndereco.logradouro, comEndereco.numero, comEndereco.complemento].filter(Boolean).join(', ') || null,
      bairro: comEndereco.bairro || null,
      cidade: comEndereco.cidade || null,
      telefone: comTelefone ? comTelefone.telefone || comTelefone.telefone2 : null,
      congregacao: titular.congregacao || null,
    };
  });
}

/** Última visita de cada pessoa (visitas realizadas e atos pastorais de visita). */
function ultimasVisitas() {
  const mapa = new Map();
  const anotar = (pessoaId, data, por) => {
    if (!pessoaId || !data) return;
    const a = mapa.get(pessoaId);
    if (!a || a.data < data) mapa.set(pessoaId, { data, por });
  };
  for (const v of db().prepare("SELECT pessoa_id, realizada_em, visitante_nome, visitante_id FROM visitas WHERE status = 'realizada'").all()) {
    const nome = v.visitante_nome ?? db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(v.visitante_id)?.nome ?? null;
    anotar(v.pessoa_id, v.realizada_em, nome);
  }
  const atos = db()
    .prepare(`SELECT a.pessoa_id, a.data, COALESCE(p.nome, o.nome_livre) AS pastor FROM atos_pastorais a JOIN oficios o ON o.id = a.oficio_id
              LEFT JOIN pessoas p ON p.id = o.pessoa_id WHERE a.pessoa_id IS NOT NULL AND a.tipo IN (${ATOS_VISITA.map(() => '?').join(',')})`)
    .all(...ATOS_VISITA);
  for (const a of atos) anotar(a.pessoa_id, a.data, a.pastor ? comTitulo('Rev.', a.pastor) : null);
  return mapa;
}

const PESO = { luto: 90, enfermo: 85, afastado: 70, novo_membro: 60, nascimento: 55, nunca: 50, atrasada: 40, idoso: 35, catecumeno: 25 };

/** Painel do plano: famílias com última visita, motivos de prioridade, responsável e próxima visita. */
export function painel(ref = hojeISO()) {
  const intervalo = intervaloMeses();
  const limite = somarMeses(ref, -intervalo);
  const ultimas = ultimasVisitas();
  const resp = new Map(db().prepare('SELECT pessoa_id, visitante_id FROM visitacao_responsaveis').all().map((r) => [r.pessoa_id, r.visitante_id]));
  const vis = visitantes(ref);
  const visPorId = new Map(vis.map((v) => [v.id, v]));
  const planejadas = db().prepare("SELECT * FROM visitas WHERE status = 'planejada' ORDER BY data_prevista").all();
  // Falecimentos recentes (90 dias) e nascimentos/batismos recentes, para luto e alegria.
  const desde90 = somarDias(ref, -90);
  const falecidos = db()
    .prepare("SELECT p.id, p.conjuge_id, p.pai_id, p.mae_id, m.data FROM movimentacoes m JOIN pessoas p ON p.id = m.pessoa_id WHERE m.tipo = 'falecimento' AND m.data >= ? AND m.data <= ?")
    .all(desde90, ref);
  const filhosDe = (id) => db().prepare('SELECT id FROM pessoas WHERE pai_id = ? OR mae_id = ?').all(id, id).map((r) => r.id);

  const lista = familias(ref).map((f) => {
    const ids = new Set(f.membros.map((m) => m.id));
    let ultima = null;
    for (const id of ids) {
      const u = ultimas.get(id);
      if (u && (!ultima || u.data > ultima.data)) ultima = u;
    }
    const motivos = [];
    const desde = (d) => !ultima || ultima.data < d;
    if (!ultima) motivos.push('nunca');
    else if (ultima.data < limite) motivos.push('atrasada');
    for (const fal of falecidos) {
      const parentes = [fal.conjuge_id, fal.pai_id, fal.mae_id, ...filhosDe(fal.id)].filter(Boolean);
      if (parentes.some((p) => ids.has(p)) && desde(fal.data)) motivos.push('luto');
    }
    for (const m of f.membros) {
      if (m.afastado && !motivos.includes('afastado')) motivos.push('afastado');
      if (m.dataAdmissao && m.dataAdmissao >= somarMeses(ref, -6) && desde(m.dataAdmissao) && !motivos.includes('novo_membro')) motivos.push('novo_membro');
      if (m.idade != null && m.idade < 1 && !motivos.includes('nascimento')) motivos.push('nascimento');
      if (m.idade != null && m.idade >= 80 && (!ultima || ultima.data < somarMeses(ref, -6)) && !motivos.includes('idoso')) motivos.push('idoso');
      if (m.rol === 'nao_comungante' && m.idade != null && m.idade >= 16 && !motivos.includes('catecumeno')) motivos.push('catecumeno');
    }
    // Enfermidade: visita a enfermo ou Ceia em casa nos últimos 60 dias pede acompanhamento.
    const enfermo = db()
      .prepare(`SELECT 1 FROM atos_pastorais WHERE pessoa_id IN (${[...ids].map(() => '?').join(',')}) AND tipo IN ('visita_enfermo','ceia_enfermo') AND data >= ? LIMIT 1`)
      .get(...ids, somarDias(ref, -60));
    const enfermoPlano = planejadas.some((v) => ids.has(v.pessoa_id) && v.motivo === 'enfermo');
    if (enfermo || enfermoPlano) motivos.push('enfermo');

    const prioridade = Math.max(0, ...motivos.map((m) => PESO[m] ?? 0)) + Math.min(30, ultima ? Math.floor(diffDias(ultima.data, ref) / 30) : 30);
    const respId = f.membros.map((m) => resp.get(m.id)).find((x) => x != null) ?? null;
    const proxima = planejadas.find((v) => ids.has(v.pessoa_id)) ?? null;
    return {
      ...f,
      ultimaVisita: ultima,
      diasSemVisita: ultima ? diffDias(ultima.data, ref) : null,
      emDia: !!ultima && ultima.data >= limite,
      motivos,
      prioridade,
      responsavel: respId ? (visPorId.get(respId) ?? { id: respId, nome: db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(respId)?.nome ?? '—', tipo: 'outro', inativo: true }) : null,
      proxima: proxima ? { id: proxima.id, data: proxima.data_prevista, visitante: proxima.visitante_nome, motivo: proxima.motivo } : null,
    };
  });
  lista.sort((a, b) => b.prioridade - a.prioridade || a.nome.localeCompare(b.nome, 'pt-BR'));

  const ano = ref.slice(0, 4);
  const realizadasAno = db().prepare("SELECT visitante_tipo, COUNT(*) n FROM visitas WHERE status = 'realizada' AND substr(realizada_em, 1, 4) = ? GROUP BY visitante_tipo").all(ano);
  const atosAno = db()
    .prepare(`SELECT COUNT(*) n FROM atos_pastorais WHERE substr(data, 1, 4) = ? AND tipo IN (${ATOS_VISITA.map(() => '?').join(',')}) AND id NOT IN (SELECT ato_id FROM visitas WHERE ato_id IS NOT NULL)`)
    .get(ano, ...ATOS_VISITA).n;
  const porVisitante = vis.map((v) => ({
    ...v,
    familias: lista.filter((f) => f.responsavel?.id === v.id).length,
    atrasadas: lista.filter((f) => f.responsavel?.id === v.id && !f.emDia).length,
    planejadas: planejadas.filter((p) => p.visitante_id === v.id).length,
  }));
  return {
    ref,
    intervalo,
    motivos: MOTIVOS,
    familias: lista,
    visitantes: porVisitante,
    resumo: {
      familias: lista.length,
      pessoas: lista.reduce((s, f) => s + f.membros.length, 0),
      emDia: lista.filter((f) => f.emDia).length,
      semVisita: lista.filter((f) => !f.emDia).length,
      semResponsavel: lista.filter((f) => !f.responsavel).length,
      urgentes: lista.filter((f) => f.motivos.some((m) => ['luto', 'enfermo', 'afastado'].includes(m))).length,
      planejadas: planejadas.length,
      atrasadasNoPlano: planejadas.filter((p) => p.data_prevista && p.data_prevista < ref).length,
      realizadasAno: realizadasAno.reduce((s, r) => s + r.n, 0) + atosAno,
      porOficiais: realizadasAno.filter((r) => ['presbitero', 'diacono'].includes(r.visitante_tipo)).reduce((s, r) => s + r.n, 0),
    },
  };
}

/** Grava o responsável para todas as pessoas da família. */
export function atribuir(pessoasIds, visitanteId) {
  const c = db();
  for (const id of pessoasIds) {
    if (visitanteId == null) c.prepare('DELETE FROM visitacao_responsaveis WHERE pessoa_id = ?').run(id);
    else
      c.prepare(`INSERT INTO visitacao_responsaveis (pessoa_id, visitante_id) VALUES (?, ?)
                 ON CONFLICT(pessoa_id) DO UPDATE SET visitante_id = excluded.visitante_id, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now')`).run(id, visitanteId);
  }
}

/**
 * Distribui as famílias entre os visitantes escolhidos: mantém juntas as do mesmo bairro e equilibra
 * a quantidade. Com `todas = false`, só as famílias sem responsável (ou com responsável fora de exercício).
 */
export function distribuir(visitantesIds, todas = false, ref = hojeISO()) {
  const p = painel(ref);
  const validos = new Set(p.visitantes.map((v) => v.id));
  const ids = visitantesIds.filter((id) => validos.has(id));
  if (!ids.length) return { distribuidas: 0 };
  const carga = new Map(ids.map((id) => [id, todas ? 0 : p.familias.filter((f) => f.responsavel?.id === id).length]));
  const alvo = p.familias.filter((f) => todas || !f.responsavel || f.responsavel.inativo || !validos.has(f.responsavel.id));
  // Bairros maiores primeiro; dentro do bairro, cada família vai para o visitante que já tem aquele
  // bairro, se ele não estiver muito acima da média; senão, para o de menor carga.
  const porBairro = new Map();
  for (const f of alvo) {
    const b = normalizarNome(f.bairro || f.congregacao || '') || '~';
    if (!porBairro.has(b)) porBairro.set(b, []);
    porBairro.get(b).push(f);
  }
  const media = Math.ceil((alvo.length + [...carga.values()].reduce((s, n) => s + n, 0)) / ids.length);
  const bairroDe = new Map();
  let n = 0;
  for (const [b, fs] of [...porBairro.entries()].sort((x, y) => y[1].length - x[1].length)) {
    for (const f of fs) {
      let escolhido = b !== '~' ? bairroDe.get(b) : null;
      if (!escolhido || carga.get(escolhido) >= media) escolhido = [...carga.entries()].sort((x, y) => x[1] - y[1])[0][0];
      if (b !== '~') bairroDe.set(b, escolhido);
      carga.set(escolhido, carga.get(escolhido) + 1);
      atribuir(f.membros.map((m) => m.id), escolhido);
      n++;
    }
  }
  return { distribuidas: n };
}

/**
 * Gera visitas planejadas no período para as famílias que precisam de visita e têm responsável:
 * as de maior prioridade primeiro, espalhadas pelas semanas, até `porSemana` por visitante.
 */
export function gerarPlano({ de, ate, porSemana = 2, apenasPendentes = true }, ref = hojeISO()) {
  const p = painel(ref);
  const vis = new Map(p.visitantes.map((v) => [v.id, v]));
  const semanas = Math.max(1, Math.ceil((diffDias(de, ate) + 1) / 7));
  const ocupacao = new Map(); // visitante -> [qtde por semana]
  const c = db();
  let criadas = 0;
  const semResponsavel = [];
  for (const f of p.familias) {
    if (f.proxima) continue; // já tem visita marcada
    if (apenasPendentes && f.emDia && !f.motivos.some((m) => PESO[m] >= 55)) continue;
    const v = f.responsavel && vis.get(f.responsavel.id);
    if (!v) {
      semResponsavel.push(f.nome);
      continue;
    }
    if (!ocupacao.has(v.id)) ocupacao.set(v.id, Array(semanas).fill(0));
    const occ = ocupacao.get(v.id);
    const semana = occ.findIndex((x) => x < porSemana);
    if (semana < 0) continue; // agenda deste visitante cheia no período
    occ[semana]++;
    let data = somarDias(de, semana * 7 + (occ[semana] - 1) * 2);
    if (data > ate) data = ate;
    const motivo = ['luto', 'enfermo', 'afastado', 'novo_membro', 'nascimento', 'idoso', 'catecumeno'].find((m) => f.motivos.includes(m)) ?? 'rotina';
    c.prepare(`INSERT INTO visitas (pessoa_id, visitante_id, visitante_nome, visitante_tipo, motivo, urgente, data_prevista) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(f.titular.id, v.id, v.nome, v.tipo, motivo, ['luto', 'enfermo'].includes(motivo) ? 1 : 0, data);
    criadas++;
  }
  return { criadas, semResponsavel };
}
