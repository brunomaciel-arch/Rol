// Derivação da situação eclesiástica a partir do histórico imutável de movimentações.
// A ficha nunca guarda "status" diretamente: ele é sempre recalculado aqui,
// garantindo que histórico e situação atual jamais se contradigam.

import { TIPOS } from './catalogo.js';
import { hojeISO, idade, somarMeses, somarAnos, diffDias, formatarBR } from './datas.js';

const DEMISSAO_PARA_SITUACAO = {
  transferencia_efetivada: 'transferido',
  jurisdicao_outra_igreja: 'transferido',
  ordenacao_ministro: 'transferido',
  exclusao_pedido: 'excluido',
  exclusao_ausencia: 'excluido',
  exclusao_disciplina: 'excluido',
  falecimento: 'falecido',
  maioridade: 'desligado',
  solicitacao_pais: 'desligado',
};

/** Ordena eventos cronologicamente e descarta os retificados. */
export function eventosValidos(eventos) {
  const retificados = new Set(
    eventos.filter((e) => e.tipo === 'retificacao' && e.retifica_id).map((e) => e.retifica_id),
  );
  return eventos
    .filter((e) => e.tipo !== 'retificacao' && !retificados.has(e.id))
    .sort((a, b) => (a.data === b.data ? a.id - b.id : a.data < b.data ? -1 : 1));
}

/**
 * @param {object} pessoa  linha da tabela pessoas
 * @param {object[]} eventos  movimentações da pessoa (inclusive retificações)
 * @param {object} cfg  regras da igreja (tabela igreja)
 * @param {string} ref  data de referência (ISO)
 */
export function derivarEstado(pessoa, eventos, cfg = {}, ref = hojeISO()) {
  const validadeCarta = cfg.validade_carta_meses ?? 6;
  const e = {
    noRol: false,
    rol: null, // 'comungante' | 'nao_comungante'
    situacao: 'nao_membro',
    sobProcesso: false,
    afastado: false,
    afastadoAte: null,
    afastamentoPreventivo: false,
    rolSeparadoDesde: null,
    cartaExpedida: null, // { data, destino, validaAte }
    dataAdmissao: null, // primeira admissão no rol atual
    dataRecepcao: null, // recepção como comungante (carência do CI art. 13 §2)
    formaAdmissao: null,
    demissao: null, // { tipo, data }
    admoestacoes: 0,
    depostoEm: null,
    alertas: [],
  };

  // Só o que aconteceu até a data de referência (estado "naquela data").
  for (const ev of eventosValidos(eventos).filter((x) => x.data <= ref)) {
    const t = TIPOS[ev.tipo];
    if (!t) continue;

    if (t.grupo === 'admissao') {
      const vinhaDeFora = !e.noRol;
      if (ev.tipo === 'restauracao') {
        e.afastado = false;
        e.afastadoAte = null;
        e.afastamentoPreventivo = false;
        e.sobProcesso = false;
      }
      e.noRol = true;
      e.demissao = null;
      e.rolSeparadoDesde = null;
      if (vinhaDeFora) {
        e.dataAdmissao = ev.data;
        e.formaAdmissao = ev.tipo;
      }
      if (t.rol === 'comungante') {
        if (e.rol !== 'comungante' || vinhaDeFora) e.dataRecepcao = ev.data;
        e.rol = 'comungante';
      } else {
        e.rol = 'nao_comungante';
      }
      e.cartaExpedida = null;
      continue;
    }

    switch (ev.tipo) {
      case 'carta_expedida':
        e.cartaExpedida = {
          data: ev.data,
          destino: ev.igreja_relacionada,
          validaAte: somarMeses(ev.data, validadeCarta),
        };
        break;
      case 'carta_devolvida':
        e.cartaExpedida = null;
        break;
      case 'processo_instaurado':
        e.sobProcesso = true;
        break;
      case 'afastamento_preventivo':
        e.sobProcesso = true;
        e.afastado = true;
        e.afastamentoPreventivo = true;
        break;
      case 'processo_encerrado':
        e.sobProcesso = false;
        if (e.afastamentoPreventivo) {
          e.afastado = false;
          e.afastamentoPreventivo = false;
        }
        break;
      case 'admoestacao':
        e.sobProcesso = false;
        e.admoestacoes++;
        if (e.afastamentoPreventivo) {
          e.afastado = false;
          e.afastamentoPreventivo = false;
        }
        break;
      case 'afastamento':
        e.sobProcesso = false;
        e.afastado = true;
        e.afastamentoPreventivo = false;
        e.afastadoAte = ev.data_fim || null;
        break;
      case 'deposicao':
        e.sobProcesso = false;
        e.depostoEm = ev.data;
        if (e.afastamentoPreventivo) {
          e.afastado = false;
          e.afastamentoPreventivo = false;
        }
        break;
      case 'rol_separado':
        e.rolSeparadoDesde = ev.data;
        break;
      case 'retorno_rol_separado':
        e.rolSeparadoDesde = null;
        break;
      default:
        if (DEMISSAO_PARA_SITUACAO[ev.tipo]) {
          e.noRol = false;
          e.demissao = { tipo: ev.tipo, data: ev.data, destino: ev.igreja_relacionada };
          e.cartaExpedida = null;
          e.rolSeparadoDesde = null;
          e.sobProcesso = false;
          e.afastamentoPreventivo = false;
          // Após exclusão por disciplina, o estado de "afastado/excluído" é o que permite restauração
          if (ev.tipo !== 'exclusao_disciplina') e.afastado = false;
        }
    }
  }

  // ---- Situação final ----
  if (!e.noRol) {
    e.situacao = e.demissao ? DEMISSAO_PARA_SITUACAO[e.demissao.tipo] : 'nao_membro';
  } else if (e.rolSeparadoDesde) {
    e.situacao = 'rol_separado';
  } else if (e.afastado) {
    e.situacao = 'afastado';
  } else if (e.sobProcesso) {
    e.situacao = 'sob_processo';
  } else {
    e.situacao = 'plena_comunhao';
  }

  e.idade = idade(pessoa.nascimento, ref);
  e.plenaComunhao = e.noRol && e.rol === 'comungante' && !e.afastado && !e.rolSeparadoDesde;

  // ---- Alertas pastorais/administrativos ----
  if (e.noRol) {
    if (e.rol === 'nao_comungante' && e.idade != null && e.idade >= 18) {
      e.alertas.push({
        nivel: 'alerta',
        codigo: 'maioridade',
        texto: `Completou 18 anos: registrar profissão de fé ou demissão por maioridade.`,
        base: 'CI art. 12; 24 c',
      });
    }
    if (e.rolSeparadoDesde) {
      const prazo = somarAnos(e.rolSeparadoDesde, 2);
      if (ref >= prazo) {
        e.alertas.push({
          nivel: 'alerta',
          codigo: 'exclusao_ausencia',
          texto: `No rol separado desde ${formatarBR(e.rolSeparadoDesde)}: passível de exclusão por ausência desde ${formatarBR(prazo)}.`,
          base: 'CI art. 23 §2',
        });
      }
    }
    if (e.cartaExpedida && ref > e.cartaExpedida.validaAte) {
      e.alertas.push({
        nivel: 'alerta',
        codigo: 'carta_vencida',
        texto: `Carta expedida para ${e.cartaExpedida.destino || 'destino não informado'} venceu em ${formatarBR(e.cartaExpedida.validaAte)} sem confirmação.`,
        base: 'CI art. 21; 22',
      });
    }
    if (e.afastado && e.afastadoAte && ref >= e.afastadoAte) {
      e.alertas.push({
        nivel: 'info',
        codigo: 'fim_afastamento',
        texto: `Prazo do afastamento terminou em ${formatarBR(e.afastadoAte)}: o Conselho deve chamar o disciplinado e apreciar as provas de arrependimento.`,
        base: 'CD art. 134 a',
      });
    }
    if (!pessoa.nascimento) {
      e.alertas.push({ nivel: 'info', codigo: 'sem_nascimento', texto: 'Data de nascimento não informada (necessária para listas de assembleia).', base: 'CI art. 13 §1' });
    }
  }

  return e;
}

/**
 * Quais movimentações podem ser lançadas a partir do estado atual.
 * Retorna { tipo: { permitido: boolean, motivo?: string } }
 */
export function tiposPermitidos(estado, pessoa, temOficioAtivo = false) {
  const r = {};
  const ok = (t) => (r[t] = { permitido: true });
  const nao = (t, motivo) => (r[t] = { permitido: false, motivo });

  for (const [tipo, def] of Object.entries(TIPOS)) {
    if (tipo === 'retificacao') continue;

    if (def.grupo === 'admissao') {
      if (tipo === 'restauracao') {
        const podeRestaurar =
          (estado.noRol && estado.afastado && !estado.afastamentoPreventivo) ||
          (!estado.noRol && estado.demissao && ['exclusao_disciplina', 'exclusao_pedido', 'exclusao_ausencia'].includes(estado.demissao.tipo));
        podeRestaurar ? ok(tipo) : nao(tipo, 'Aplica-se a quem foi afastado ou excluído (CI art. 16 f).');
        continue;
      }
      if (estado.noRol) {
        if (tipo === 'profissao_fe' && estado.rol === 'nao_comungante') ok(tipo);
        else nao(tipo, 'Já está no rol de membros.');
        continue;
      }
      if (estado.demissao?.tipo === 'falecimento') { nao(tipo, 'Registro de falecido.'); continue; }
      // A transcrição registra o rol como estava (mesmo maior de 18): o alerta de maioridade aparece depois.
      if (def.rol === 'nao_comungante' && !def.transcricao && estado.idade != null && estado.idade >= 18) {
        nao(tipo, 'O rol de não comungantes é de menores de 18 anos (CI art. 12).');
        continue;
      }
      if (tipo === 'profissao_fe' && pessoa.batismo_tipo === 'adulto') {
        nao(tipo, 'Batizado como adulto: use “Profissão de fé e batismo” ou outra forma.');
        continue;
      }
      ok(tipo);
      continue;
    }

    if (!estado.noRol) { nao(tipo, 'Não está no rol de membros.'); continue; }

    switch (tipo) {
      case 'carta_expedida':
        if (estado.sobProcesso) nao(tipo, 'Membro sob processo (CI art. 23 §1).');
        else if (estado.afastado) nao(tipo, 'Membro afastado da comunhão: a carta certifica plena comunhão (CI art. 21).');
        else if (estado.cartaExpedida) nao(tipo, 'Já existe carta expedida pendente.');
        else ok(tipo);
        break;
      case 'carta_devolvida':
      case 'transferencia_efetivada':
        estado.cartaExpedida ? ok(tipo) : nao(tipo, 'Não há carta expedida pendente.');
        break;
      case 'exclusao_pedido':
        if (estado.rol !== 'comungante') nao(tipo, 'Para não comungantes use “a pedido dos pais”.');
        else if (estado.sobProcesso) nao(tipo, 'Membro sob processo (CI art. 23 §1).');
        else ok(tipo);
        break;
      case 'exclusao_ausencia':
        estado.rolSeparadoDesde ? ok(tipo) : nao(tipo, 'Exige inscrição prévia no rol separado (CI art. 23 §2).');
        break;
      case 'maioridade':
        if (estado.rol !== 'nao_comungante') nao(tipo, 'Somente para membros não comungantes.');
        else if (estado.idade != null && estado.idade < 18) nao(tipo, 'Ainda não completou 18 anos.');
        else ok(tipo);
        break;
      case 'solicitacao_pais':
        estado.rol === 'nao_comungante' ? ok(tipo) : nao(tipo, 'Somente para membros não comungantes.');
        break;
      case 'ordenacao_ministro':
        estado.rol === 'comungante' && pessoa.genero === 'M' ? ok(tipo) : nao(tipo, 'Somente membro comungante do sexo masculino.');
        break;
      case 'processo_instaurado':
      case 'afastamento_preventivo':
        estado.rol !== 'comungante' ? nao(tipo, 'Disciplina aplica-se a membros comungantes.')
          : estado.sobProcesso && tipo === 'processo_instaurado' ? nao(tipo, 'Já existe processo em curso.')
          : estado.afastado ? nao(tipo, 'Já está afastado.') : ok(tipo);
        break;
      case 'processo_encerrado':
        estado.sobProcesso ? ok(tipo) : nao(tipo, 'Não há processo em curso.');
        break;
      case 'admoestacao':
      case 'afastamento':
      case 'exclusao_disciplina':
        if (estado.rol !== 'comungante') nao(tipo, 'Disciplina aplica-se a membros comungantes.');
        else if (tipo === 'afastamento' && estado.afastado && !estado.afastamentoPreventivo) nao(tipo, 'Já está afastado.');
        else ok(tipo);
        break;
      case 'deposicao':
        temOficioAtivo ? ok(tipo) : nao(tipo, 'Não há mandato de presbítero/diácono em exercício.');
        break;
      case 'rol_separado':
        estado.rolSeparadoDesde ? nao(tipo, 'Já está no rol separado.') : ok(tipo);
        break;
      case 'retorno_rol_separado':
        estado.rolSeparadoDesde ? ok(tipo) : nao(tipo, 'Não está no rol separado.');
        break;
      default:
        ok(tipo);
    }
  }
  return r;
}

/** Avisos não bloqueantes ao lançar um evento. */
export function avisosLancamento(tipo, dados, estado, cfg = {}) {
  const avisos = [];
  if (tipo === 'carta_recebida' && dados.data_documento) {
    const validade = cfg.validade_carta_meses ?? 6;
    if (dados.data > somarMeses(dados.data_documento, validade)) {
      avisos.push(`A carta foi expedida há mais de ${validade} meses e já não era válida na data da recepção (CI art. 21).`);
    }
  }
  if (tipo === 'exclusao_ausencia' && estado.rolSeparadoDesde) {
    const dias = diffDias(estado.rolSeparadoDesde, dados.data);
    if (dias < 730) avisos.push('Ainda não se passaram dois anos desde a inscrição no rol separado (CI art. 23 §2).');
  }
  return avisos;
}
