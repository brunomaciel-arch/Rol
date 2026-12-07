// Regras de oficialato e governo — CI cap. IV; EST arts. 23–35; Regimento da Junta Diaconal.

import { FUNCOES } from './catalogo.js';
import { somarAnos, somarMeses, diffDias, hojeISO, mesesCompletos } from './datas.js';

/** Fim previsto do mandato conforme a função (null = definido pelo Presbitério). */
export function fimPrevisto(funcao, inicio, cfg = {}) {
  const f = FUNCOES[funcao];
  if (!f || !inicio) return null;
  let anos = f.anosPadrao;
  if (funcao === 'presbitero' || funcao === 'diacono') anos = cfg.mandato_oficial_anos ?? 5;
  if (funcao === 'pastor_efetivo') anos = cfg.mandato_pastor_anos ?? 5;
  return anos ? somarAnos(inicio, anos) : null;
}

/** Situação de um mandato na data de referência. */
export function estadoMandato(m, cfg = {}, ref = hojeISO()) {
  const avisoMeses = cfg.aviso_mandato_meses ?? 3;
  if (m.encerrado_em && m.encerrado_em <= ref) return { codigo: 'encerrado', rotulo: 'Encerrado' };
  if (m.inicio > ref) return { codigo: 'futuro', rotulo: 'A iniciar' };
  if (m.fim_previsto && m.fim_previsto <= ref) return { codigo: 'vencido', rotulo: 'Mandato vencido' };
  if (m.fim_previsto && somarMeses(m.fim_previsto, -avisoMeses) <= ref) {
    return { codigo: 'renovar', rotulo: 'Convocar eleição', dias: diffDias(ref, m.fim_previsto) };
  }
  return { codigo: 'exercicio', rotulo: 'Em exercício' };
}

export function progressoMandato(m, ref = hojeISO()) {
  if (!m.fim_previsto) return null;
  const total = diffDias(m.inicio, m.fim_previsto);
  const passado = diffDias(m.inicio, ref);
  return Math.max(0, Math.min(1, total > 0 ? passado / total : 1));
}

/** Tempo total servido (em meses) somando mandatos de presbítero/diácono. */
export function mesesServidos(mandatos, ref = hojeISO()) {
  return mandatos.reduce((acc, m) => {
    const fim = m.encerrado_em && m.encerrado_em < ref ? m.encerrado_em : (m.fim_previsto && m.fim_previsto < ref ? m.fim_previsto : ref);
    if (m.inicio > ref) return acc;
    return acc + Math.max(0, mesesCompletos(m.inicio, fim) ?? 0);
  }, 0);
}

/**
 * Situação de um ofício (perpétuo) a partir dos mandatos.
 * disponibilidade: oficial ordenado sem mandato em exercício (CI art. 54 §2).
 */
export function estadoOficio(oficio, mandatos, cfg = {}, ref = hojeISO(), estadoMembro = null) {
  const ativos = mandatos.filter((m) => ['exercicio', 'renovar', 'vencido'].includes(estadoMandato(m, cfg, ref).codigo));
  const servidos = mesesServidos(mandatos, ref);
  const alertas = [];

  for (const m of ativos) {
    const st = estadoMandato(m, cfg, ref);
    if (st.codigo === 'renovar') {
      alertas.push({ nivel: 'alerta', texto: `Mandato termina em ${st.dias} dias: o Conselho deve proceder a nova eleição.`, base: 'CI art. 54 §1' });
    }
    if (st.codigo === 'vencido') {
      alertas.push({ nivel: 'perigo', texto: 'Mandato vencido sem registro de reeleição ou encerramento.', base: 'CI art. 54; 56 a' });
    }
  }

  if (oficio.oficio !== 'ministro' && !oficio.emerito_em && servidos >= 25 * 12) {
    alertas.push({ nivel: 'info', texto: 'Mais de 25 anos de serviço: pode receber o título de Emérito pela assembleia.', base: 'CI art. 57' });
  }
  if (estadoMembro && estadoMembro.afastado && ativos.length) {
    alertas.push({ nivel: 'perigo', texto: 'Oficial afastado da comunhão está impedido do exercício do ofício.', base: 'CD art. 9 b' });
  }

  let situacao = 'disponibilidade';
  if (ativos.length) situacao = 'exercicio';
  else if (!mandatos.length) situacao = 'ordenado';
  if (estadoMembro && !estadoMembro.noRol && oficio.pessoa_id) situacao = 'fora_do_rol';

  return { situacao, ativos, mesesServidos: servidos, emerito: !!oficio.emerito_em, alertas };
}

/** Quórum do Conselho — EST art. 32–34; CI art. 8 §2. */
export function quorumConselho(numPastores, numPresbiteros) {
  const presbiterosMin = Math.max(2, Math.ceil(numPresbiteros / 3));
  const total = numPastores + numPresbiteros;
  return {
    reuniao: {
      pastores: numPastores > 0 ? 1 : 0,
      presbiteros: Math.min(presbiterosMin, numPresbiteros),
      insuficiente: numPresbiteros < 2,
      base: 'EST art. 32 — Pastor e um terço dos Presbíteros, não inferior a dois',
    },
    administrativo: {
      minimo: Math.floor(total / 2) + 1,
      total,
      base: 'EST art. 33 — mais da metade dos membros do Conselho',
    },
    urgencia: total <= 4 ? 'Em urgência, pode funcionar com um Pastor e um Presbítero, ad referendum (EST art. 33 parágrafo único).' : null,
    minimoPresbiteros: 2,
    vagasMinimas: 'O número de vagas de presbítero não pode ser inferior a duas (EST art. 23 parágrafo único).',
  };
}

export function quorumJunta(numDiaconos) {
  return {
    minimo: Math.floor(numDiaconos / 2) + 1,
    total: numDiaconos,
    acumulaSecretario: numDiaconos === 3,
    base: 'Regimento da Junta Diaconal art. 16 — maioria de seus membros',
  };
}

export function quorumAdministracaoCivil(numMembros) {
  return {
    minimo: Math.floor(numMembros / 2) + 1,
    total: numMembros,
    base: 'CI art. 8 §2 — mais da metade de seus membros',
  };
}

/**
 * Elegibilidade ao oficialato (presbítero/diácono).
 * CI art. 13 §§1–2; art. 25 §2; EST art. 7.
 */
export function elegibilidadeOficial(pessoa, estado, cfg = {}, ref = hojeISO()) {
  const motivos = [];
  const ressalvas = [];
  const carencia = cfg.carencia_oficial_meses ?? 12;

  if (pessoa.genero !== 'M') motivos.push('Para o oficialato só podem ser votados homens (CI art. 25 §2).');
  if (estado.idade == null) motivos.push('Data de nascimento não informada.');
  else if (estado.idade < 18) motivos.push('Menor de 18 anos (CI art. 13 §1).');
  if (!pessoa.civilmente_capaz) motivos.push('Não é civilmente capaz (CI art. 13 §1).');
  if (!estado.plenaComunhao) motivos.push('Não está em plena comunhão.');
  if (estado.sobProcesso) motivos.push('Está sob processo disciplinar.');
  if (estado.dataRecepcao) {
    const meses = mesesCompletos(estado.dataRecepcao, ref);
    if (meses < carencia) {
      const vindoDePresbiteriana = ['carta_recebida', 'jurisdicao_ex_officio'].includes(estado.formaAdmissao);
      const msg = `Recebido há ${meses} ${meses === 1 ? 'mês' : 'meses'}; exige ${carencia} (CI art. 13 §2).`;
      if (vindoDePresbiteriana) ressalvas.push(msg + ' Somente por exceção, a juízo do Conselho, se for oficial vindo de outra Igreja Presbiteriana.');
      else motivos.push(msg);
    }
  }
  // Elegível de pleno direito só sem impedimentos e sem depender de exceção do Conselho.
  return { elegivel: motivos.length === 0 && ressalvas.length === 0, excecaoPossivel: motivos.length === 0 && ressalvas.length > 0, motivos, ressalvas };
}
