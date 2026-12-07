// Utilidades de data — trabalham com strings ISO 'AAAA-MM-DD' em horário local,
// evitando os deslocamentos de fuso que `new Date('AAAA-MM-DD')` (UTC) provoca.

export function hojeISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dia}`;
}

export function partes(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return { y, m, d };
}

export function ehDataValida(iso) {
  const p = partes(iso);
  if (!p) return false;
  const dt = new Date(p.y, p.m - 1, p.d);
  return dt.getFullYear() === p.y && dt.getMonth() === p.m - 1 && dt.getDate() === p.d;
}

function paraDate(iso) {
  const p = partes(iso);
  return new Date(p.y, p.m - 1, p.d);
}

/** Idade completa em anos na data de referência. */
export function idade(nascimento, ref = hojeISO()) {
  const n = partes(nascimento);
  const r = partes(ref);
  if (!n || !r) return null;
  let anos = r.y - n.y;
  if (r.m < n.m || (r.m === n.m && r.d < n.d)) anos--;
  return anos;
}

/** Soma meses preservando o fim de mês (31/01 + 1 mês = 28/02 ou 29/02). */
export function somarMeses(iso, meses) {
  const p = partes(iso);
  if (!p) return null;
  const alvo = new Date(p.y, p.m - 1 + meses, 1);
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  alvo.setDate(Math.min(p.d, ultimoDia));
  return hojeISO(alvo);
}

export function somarAnos(iso, anos) {
  return somarMeses(iso, anos * 12);
}

export function somarDias(iso, dias) {
  const d = paraDate(iso);
  d.setDate(d.getDate() + dias);
  return hojeISO(d);
}

/** Diferença em dias (b - a). */
export function diffDias(a, b) {
  const ms = paraDate(b) - paraDate(a);
  return Math.round(ms / 86400000);
}

/** Meses completos decorridos entre a e b. */
export function mesesCompletos(a, b) {
  const pa = partes(a);
  const pb = partes(b);
  if (!pa || !pb) return null;
  let m = (pb.y - pa.y) * 12 + (pb.m - pa.m);
  if (pb.d < pa.d) m--;
  return m;
}

export function formatarBR(iso) {
  const p = partes(iso);
  if (!p) return '';
  return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}`;
}
