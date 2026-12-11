export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function dataBR(iso?: string | null) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function dataExtenso(iso?: string | null) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} de ${MESES[m - 1].toLowerCase()} de ${y}`;
}

export function diaSemana(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return DIAS_SEMANA[new Date(y, m - 1, d).getDay()];
}

export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function bytes(n?: number | null) {
  if (n == null) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${u[i]}`;
}

export function iniciais(nome: string) {
  const partes = nome.replace(/^Rev\.?\s+/i, '').split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(p));
  return ((partes[0]?.[0] || '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

export function tempoDesde(iso?: string | null) {
  if (!iso) return 'nunca';
  const ms = Date.now() - new Date(iso).getTime();
  const dias = Math.floor(ms / 86400000);
  if (dias < 1) {
    const h = Math.floor(ms / 3600000);
    return h < 1 ? 'há instantes' : `há ${h} h`;
  }
  if (dias < 30) return `há ${dias} dia${dias > 1 ? 's' : ''}`;
  const meses = Math.floor(dias / 30);
  return `há ${meses} ${meses > 1 ? 'meses' : 'mês'}`;
}

export function mesesParaTexto(m: number) {
  const a = Math.floor(m / 12);
  const r = m % 12;
  return [a ? `${a} ano${a > 1 ? 's' : ''}` : '', r ? `${r} ${r > 1 ? 'meses' : 'mês'}` : ''].filter(Boolean).join(' e ') || '0 meses';
}

/** Tira o título que já venha no nome ("Rev. Fulano" → "Fulano"). */
export const semTitulo = (n: string) => n.replace(/^(Rev(\.|erendo)?|Revda?\.|Presb(\.|ítero)|Diác(\.|ono)|Pr\.|Pastor)\s+/i, '').trim();
