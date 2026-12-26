// Campos dos relatórios anuais: tipos, validação e a regra única de edição —
// o número do Rol é só o ponto de partida; o que a pessoa escreve sempre prevalece.
//
//  auto      o Rol calcula ou já conhece o valor (pode ser ajustado e desfeito)
//  repete    sem valor no Rol, vale o do relatório do ano anterior (dados que mudam pouco)
//  opcional  em branco não conta como "a preencher"
//  tipos     só se espera resposta nestes tipos de comunidade
//  max       tamanho do texto, quando o formulário da IPB só tem uma linha para ele
//  anexo     false = no anexo de congregação vem do relatório principal (ou não se usa)

export const hmt = (id, rotulo, dica) => ({ id, rotulo, tipo: 'hmt', auto: true, dica });
export const num = (id, rotulo, dica, auto = false) => ({ id, rotulo, tipo: 'numero', auto, dica });
export const sn = (id, rotulo, dica) => ({ id, rotulo, tipo: 'simnao', dica });
export const txt = (id, rotulo, dica, linhas = 1) => ({ id, rotulo, tipo: 'texto', dica, linhas });
export const moeda = (id, rotulo, dica) => ({ id, rotulo, tipo: 'moeda', dica });
export const dia = (id, rotulo, dica) => ({ id, rotulo, tipo: 'data', dica });
export const escolha = (id, rotulo, opcoes, dica) => ({ id, rotulo, tipo: 'escolha', opcoes, dica });
export const total = (id, rotulo, soma, dica, extra = {}) => ({ id, rotulo, tipo: 'total', soma, dica, ...extra });

export const camposDe = (modelo) => new Map(modelo.flatMap((p) => p.secoes.flatMap((s) => s.grupos.flatMap((g) => g.campos ?? []))).map((c) => [c.id, c]));

export const vazio = (v) => v === null || v === undefined || v === '';

/**
 * Valor pronto para guardar; undefined = nada a guardar (volta ao do Rol).
 * Texto vazio num campo que o Rol preenche é uma escolha: "deixar em branco".
 */
export function validar(campo, valor) {
  if (valor === null || valor === undefined) return undefined;
  if (valor === '') return campo.auto && campo.tipo !== 'hmt' ? '' : undefined;
  switch (campo.tipo) {
    case 'numero':
      return Number.isFinite(Number(valor)) ? Math.min(9_999_999, Math.max(0, Math.round(Number(valor)))) : undefined;
    case 'moeda':
      return Number.isFinite(Number(valor)) ? Math.round(Number(valor) * 100) / 100 : undefined;
    case 'hmt': {
      const h = Math.max(0, Math.round(Number(valor.h) || 0));
      const m = Math.max(0, Math.round(Number(valor.m) || 0));
      return { h, m, t: Math.max(h + m, Math.round(Number(valor.t) || 0)) };
    }
    case 'simnao':
      return ['sim', 'nao'].includes(valor) ? valor : undefined;
    case 'escolha':
      return valor in campo.opcoes ? valor : undefined;
    case 'data':
      return /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor)) ? valor : undefined;
    case 'total':
      return undefined;
    default:
      return String(valor).slice(0, campo.linhas > 1 ? 3000 : campo.max ?? 300);
  }
}

/** Aplica as alterações sobre os valores já guardados (sem mexer no que não é deste modelo). */
export function aplicar(campos, atuais, novos) {
  const r = { ...atuais };
  for (const [id, valor] of Object.entries(novos ?? {})) {
    const campo = campos.get(id);
    if (!campo || campo.tipo === 'total') continue;
    const v = validar(campo, valor);
    if (v === undefined) delete r[id];
    else r[id] = v;
  }
  return r;
}

/**
 * Junta o que o Rol sabe, o que se repete do ano anterior e o que foi escrito.
 * @param anteriores valores (já juntos) dos anos anteriores, do mais novo ao mais antigo
 */
export function juntar(campos, doRol, guardados, anteriores = []) {
  const calculados = {};
  const doAnoAnterior = [];
  for (const [id, c] of campos) {
    if (!c.auto && !c.repete) continue;
    if (!vazio(doRol[id])) calculados[id] = doRol[id];
    else if (c.repete) {
      const a = anteriores.find((x) => !vazio(x[id]));
      if (a) {
        calculados[id] = a[id];
        doAnoAnterior.push(id);
      }
    }
  }
  const valores = { ...calculados };
  const ajustados = [];
  for (const [id, valor] of Object.entries(guardados)) {
    if (!campos.has(id)) continue;
    valores[id] = valor;
    if (!vazio(calculados[id]) && JSON.stringify(valor) !== JSON.stringify(calculados[id])) ajustados.push(id);
  }
  return { valores, calculados, ajustados, doAnoAnterior };
}
