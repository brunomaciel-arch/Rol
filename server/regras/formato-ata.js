// Formato (leiaute e estilo) das atas. É do LIVRO, porque o Regulamento para Confecção de Atas exige
// uniformidade de formatação em todas as atas de um mesmo livro (art. 6º §7º, II). Ao lavrar, a ata
// guarda uma cópia do formato: mudar o livro depois não altera o que já foi lavrado.

export const FORMATO_CLASSICO = Object.freeze({ redacao: 'corrida', destaques: false, linhas: false, fonte: 'times', assinatura: 'bloco', resolucoes: 'assunto' });
export const FORMATO_CONCILIO = Object.freeze({ redacao: 'secoes', destaques: true, linhas: true, fonte: 'arial', assinatura: 'linha', resolucoes: 'assunto' });

const OPCOES = {
  redacao: ['corrida', 'secoes'],
  destaques: [false, true],
  linhas: [false, true],
  fonte: ['times', 'arial'],
  assinatura: ['bloco', 'linha'],
  resolucoes: ['assunto', 'final'],
};

/** Aceita JSON ou objeto; o que faltar ou for inválido fica no clássico (atas anteriores à 1.4). */
export function lerFormato(v) {
  let f = v;
  if (typeof v === 'string') {
    try {
      f = JSON.parse(v);
    } catch {
      f = null;
    }
  }
  const r = { ...FORMATO_CLASSICO };
  for (const [k, validos] of Object.entries(OPCOES)) if (f && validos.includes(f[k])) r[k] = f[k];
  return r;
}

/** Uma resolução por linha, sem marcadores ("1)", "-") nem pontuação final. */
export const separarResolucoes = (texto) =>
  String(texto || '')
    .split(/\n+/)
    .map((l) => l.trim().replace(/^(?:[-–•]|\d{1,2}[).]|[a-z]\))\s+/i, '').replace(/[.;,]+$/, ''))
    .filter(Boolean);

// Destaques no texto: **negrito**, _sublinhado_ e *itálico*, sempre em volta de palavras inteiras.
// "____" (campo em branco) e sublinhados no meio de palavras ou e-mails não contam como marca.
const MARCAS = [
  /\*\*(?=\S)(.+?)(?<=\S)\*\*/gu,
  /(?<![\p{L}\d_@.])_(?=[^\s_])([^_]+?)(?<=[^\s_])_(?![\p{L}\d_@])/gu,
  /(?<![\p{L}\d*])\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?![\p{L}\d*])/gu,
];
export const semDestaques = (t) => MARCAS.reduce((s, re) => s.replace(re, '$1'), String(t ?? ''));
