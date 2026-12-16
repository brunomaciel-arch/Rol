// Dinheiro em CENTAVOS (inteiros) — como a tesouraria guarda.

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 123456 → "R$ 1.234,56" */
export const reais = (centavos: number | null | undefined) => fmt.format((centavos ?? 0) / 100);

/** Para campos de digitação: 123456 → "1.234,56" */
export const paraCampo = (centavos: number | null | undefined) =>
  centavos == null ? '' : ((centavos ?? 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Lê o que a pessoa digitou ("1.234,56", "1234,5", "1234.56", "R$ 50") em centavos.
 * Retorna null se não for um valor.
 */
export function deCampo(texto: string): number | null {
  let t = String(texto || '').replace(/[R$\s]/g, '').trim();
  if (!t) return null;
  const negativo = t.startsWith('-');
  t = t.replace(/^-/, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const v = Math.round(Number(t) * 100);
  return negativo ? -v : v;
}
