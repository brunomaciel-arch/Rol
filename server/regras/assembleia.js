// Listas de assembleia e quórum — CI art. 9, 12, 13, 25; EST arts. 6, 16–22, 50 §2.

import { MATERIAS_ASSEMBLEIA } from './catalogo.js';
import { mesesCompletos, somarDias } from './datas.js';
import { elegibilidadeOficial } from './oficiais.js';

/**
 * @param {{pessoa, estado}[]} membros  todos os membros com estado derivado na data da assembleia
 * @param {{tipo:'ordinaria'|'extraordinaria', materias:string[], data:string}} params
 * @param {object} cfg  regras da igreja
 * @param {Map<number,string[]>} funcoesAtivas  pessoa_id -> funções em exercício (para CI art. 29)
 */
export function gerarAssembleia(membros, params, cfg = {}, funcoesAtivas = new Map()) {
  const { tipo, data } = params;
  const materias = (params.materias || []).filter((m) => MATERIAS_ASSEMBLEIA[m]);
  const exigeCapacidadeCivil = materias.some((m) => MATERIAS_ASSEMBLEIA[m].civil);
  const carenciaCargo = cfg.carencia_cargo_meses ?? 6;

  const votantes = [];
  const impedidos = [];

  // ---- Quem pode votar ----
  for (const { pessoa, estado } of membros) {
    if (!estado.noRol) continue;
    const base = { id: pessoa.id, nome: pessoa.nome, idade: estado.idade, congregacao: pessoa.congregacao || null };

    if (estado.rol !== 'comungante') continue; // não comungantes não compõem a assembleia (CI art. 9; 13)

    const motivos = [];
    if (estado.rolSeparadoDesde) motivos.push('Inscrito no rol separado (paradeiro ignorado).');
    if (estado.afastado) motivos.push('Afastado da comunhão (EST art. 50 §2).');
    if (exigeCapacidadeCivil) {
      if (estado.idade == null) motivos.push('Sem data de nascimento: não é possível verificar a maioridade civil.');
      else if (estado.idade < 18) motivos.push('Menor de 18 anos: a pauta exige membros civilmente capazes (CI art. 9 §2).');
      if (!pessoa.civilmente_capaz) motivos.push('Não é civilmente capaz (CI art. 9 §2).');
    }

    if (motivos.length) impedidos.push({ ...base, motivos });
    else {
      const observacoes = [];
      if (estado.cartaExpedida) observacoes.push(`Carta expedida para ${estado.cartaExpedida.destino || '—'} (ainda sob nossa jurisdição).`);
      if (estado.sobProcesso) observacoes.push('Sob processo disciplinar.');
      votantes.push({ ...base, observacoes });
    }
  }

  // ---- Quem pode ser votado ----
  const elegiveis = {};
  const precisa = new Set(materias.map((m) => MATERIAS_ASSEMBLEIA[m].eleicao).filter(Boolean));

  for (const funcao of ['presbitero', 'diacono']) {
    if (!precisa.has(funcao)) continue;
    const aptos = [];
    const inaptos = [];
    for (const { pessoa, estado } of membros) {
      if (!estado.noRol || estado.rol !== 'comungante' || pessoa.genero !== 'M') continue;
      const r = elegibilidadeOficial(pessoa, estado, cfg, data);
      const atuais = funcoesAtivas.get(pessoa.id) || [];
      const ressalvas = [...r.ressalvas];
      if (atuais.includes(funcao)) ressalvas.push('Já em exercício: eleição vale como reeleição.');
      const outra = atuais.find((f) => f !== funcao && ['presbitero', 'diacono'].includes(f));
      if (outra) ressalvas.push(`Exerce hoje o ofício de ${outra === 'diacono' ? 'diácono' : 'presbítero'}: não pode exercer dois ofícios simultaneamente (CI art. 29).`);
      const item = { id: pessoa.id, nome: pessoa.nome, idade: estado.idade, motivos: r.motivos, ressalvas, excecao: r.excecaoPossivel };
      // Quem depende de exceção do Conselho (CI art. 13 §2, in fine) aparece entre os aptos, com a ressalva destacada.
      (r.elegivel || r.excecaoPossivel ? aptos : inaptos).push(item);
    }
    elegiveis[funcao] = { aptos, inaptos };
  }

  if (precisa.has('cargo')) {
    const aptos = [];
    for (const { pessoa, estado } of membros) {
      if (!estado.plenaComunhao) continue;
      if (estado.idade == null || estado.idade < 18 || !pessoa.civilmente_capaz) continue;
      if (estado.dataRecepcao && mesesCompletos(estado.dataRecepcao, data) < carenciaCargo) continue;
      aptos.push({ id: pessoa.id, nome: pessoa.nome, idade: estado.idade, motivos: [], ressalvas: [] });
    }
    elegiveis.cargo = { aptos, inaptos: [] };
  }

  // ---- Quórum ----
  // Base: comungantes arrolados na sede (EST art. 19 §1), sem o rol separado.
  const arroladosSede = membros.filter(
    ({ pessoa, estado }) => estado.noRol && estado.rol === 'comungante' && !estado.rolSeparadoDesde && !pessoa.congregacao,
  ).length;
  const num = cfg.quorum_age_num ?? 1;
  const den = cfg.quorum_age_den ?? 3;

  const quorum =
    tipo === 'ordinaria'
      ? {
          primeiraConvocacao: 0,
          texto: 'A Assembleia Geral Ordinária funciona sempre em primeira convocação, com qualquer número de presentes.',
          base: 'EST art. 18 parágrafo único',
          arroladosSede,
        }
      : {
          primeiraConvocacao: Math.ceil((arroladosSede * num) / den),
          fracao: `${num}/${den}`,
          segundaConvocacao: 'qualquer número, no prazo mínimo de 7 dias',
          editalAte: data ? somarDias(data, -7) : null,
          segundaConvocacaoApos: data ? somarDias(data, 7) : null,
          texto: `Em primeira convocação, presença mínima de ${num}/${den} dos membros arrolados na sede; em segunda convocação, qualquer número.`,
          base: 'EST art. 19 §§1–2',
          arroladosSede,
        };

  const avisos = [];
  const materiasForaDoTipo = materias.filter((m) => MATERIAS_ASSEMBLEIA[m].tipo !== tipo);
  if (materiasForaDoTipo.length) {
    avisos.push(
      `Matéria(s) próprias de assembleia ${tipo === 'ordinaria' ? 'extraordinária' : 'ordinária'}: ${materiasForaDoTipo.map((m) => MATERIAS_ASSEMBLEIA[m].rotulo).join('; ')} (EST art. 18–19).`,
    );
  }
  if (materias.includes('eleicao_pastor')) avisos.push('A eleição de Pastor Efetivo é julgada pelo Presbitério, que dá posse ao eleito (CI art. 34 a). Na assembleia, fica impedido de presidir o pastor que concorre (EST art. 22 §4).');
  if (materias.includes('emeritos')) avisos.push('O título de Pastor Emérito exige ainda aprovação do Presbitério (CI art. 44).');
  if (exigeCapacidadeCivil) avisos.push('Pauta com matéria civil: a assembleia deve constituir-se de membros civilmente capazes (CI art. 9 §2; EST art. 20).');
  avisos.push('Votam somente membros comungantes “em dia com seus deveres” (EST art. 16) — conferir antes de assinar a lista.');

  votantes.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  impedidos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const g of Object.values(elegiveis)) {
    g.aptos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    g.inaptos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  return { tipo, data, materias, exigeCapacidadeCivil, votantes, impedidos, elegiveis, quorum, avisos };
}

/** Maioria para deliberação: mais de 50% dos votos dos presentes (EST art. 21; 34). */
export function maioria(presentes) {
  if (!presentes || presentes < 1) return 0;
  return Math.floor(presentes / 2) + 1;
}
