// Paginação das atas conforme o Regulamento para Confecção de Atas dos Concílios da IPB:
//  • A4, margens de 3 cm, texto justificado num único parágrafo, Times 12;
//  • cada ata começa na primeira linha de uma página nova (art. 6º §7º);
//  • notas de rodapé numeradas a partir de 1 em cada ata, em fonte menor, separadas do texto
//    por um traço de ~10 cm (art. 6º §9º), na página em que são referenciadas;
//  • depois da assinatura do secretário, as linhas restantes da página são inutilizadas com
//    hífens repetidos, sem espaços (art. 6º §7º, IV);
//  • páginas numeradas em sequência no canto superior direito (art. 20).
//
// A medição é feita no próprio navegador, com o mesmo HTML que vai para a impressão; por isso
// a quantidade de folhas informada ao lavrar é a mesma que sai no papel ou no PDF.

export interface OpcoesPagina {
  /** Assinaturas que fecham o texto (na última página). */
  assinaturas?: { rotulo: string; nome?: string }[];
  /** Linhas de hífens após as assinaturas (padrão: sim). */
  hifens?: boolean;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tokens(texto: string) {
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((t) => {
      const notas = [...t.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
      return { html: esc(t).replace(/\[\^(\d+)\]/g, '<sup>$1</sup>'), notas };
    });
}

function htmlAssinaturas(a: OpcoesPagina['assinaturas']) {
  if (!a?.length) return '';
  return `<div class="ata-assinaturas">${a
    .map((x) => `<div class="ata-assinatura"><span class="ata-linha"></span><span>${esc(x.nome || '')}</span><span class="ata-cargo">${esc(x.rotulo)}</span></div>`)
    .join('')}</div>`;
}

function htmlNotas(nums: number[], notas: string[]) {
  if (!nums.length) return '';
  return `<div class="ata-notas"><div class="ata-traco"></div>${nums.map((n) => `<p><sup>${n}</sup> ${esc(notas[n - 1] ?? '')}</p>`).join('')}</div>`;
}

const HIFENS = `<div class="ata-hifens">${'-'.repeat(6000)}</div>`;

/** Monta o HTML interno de uma página. */
function pagina(tk: ReturnType<typeof tokens>, i: number, k: number, notas: string[], final: boolean, op: OpcoesPagina, comHifens: boolean) {
  const fatia = tk.slice(i, k);
  const nums = [...new Set(fatia.flatMap((t) => t.notas))].sort((a, b) => a - b);
  return (
    `<div class="ata-texto${final ? ' ata-fim' : ''}">${fatia.map((t) => t.html).join(' ')}</div>` +
    (final ? htmlAssinaturas(op.assinaturas) : '') +
    (final && comHifens && op.hifens !== false ? HIFENS : '') +
    htmlNotas(nums, notas)
  );
}

let medidor: HTMLDivElement | null = null;
function caixa() {
  if (!medidor) {
    medidor = document.createElement('div');
    medidor.className = 'folha-ata-conteudo';
    medidor.setAttribute('aria-hidden', 'true');
    Object.assign(medidor.style, { position: 'fixed', left: '-10000px', top: '0', visibility: 'hidden' });
    const papel = document.createElement('div');
    papel.className = 'papel-ata';
    papel.appendChild(medidor);
    document.body.appendChild(papel);
  }
  return medidor;
}

/**
 * Divide o texto em páginas. Devolve o HTML interno de cada página (já com hífens na última).
 * Texto vazio → uma página só com as assinaturas.
 */
export function paginar(texto: string, notas: string[], op: OpcoesPagina = {}): string[] {
  const tk = tokens(texto || '');
  const el = caixa();
  const cabe = (i: number, k: number, final: boolean) => {
    el.innerHTML = pagina(tk, i, k, notas, final, op, false);
    return el.scrollHeight <= el.clientHeight + 1;
  };
  const paginas: string[] = [];
  let i = 0;
  const n = tk.length;
  while (i < n || paginas.length === 0) {
    if (cabe(i, n, true)) {
      paginas.push(pagina(tk, i, n, notas, true, op, true));
      break;
    }
    // Maior quantidade de palavras que cabe sem o fecho; o restante (com as assinaturas) segue.
    let lo = i + 1;
    let hi = Math.max(i + 1, n - 1);
    while (lo < hi) {
      const meio = Math.ceil((lo + hi) / 2);
      if (cabe(i, meio, false)) lo = meio;
      else hi = meio - 1;
    }
    paginas.push(pagina(tk, i, lo, notas, false, op, false));
    i = lo;
    if (paginas.length > 60) break; // proteção contra laço (texto anômalo)
  }
  el.innerHTML = '';
  return paginas;
}

/** Quantas folhas a ata ocupa (para lavrar). */
export const contarFolhas = (texto: string, notas: string[], op?: OpcoesPagina) => paginar(texto, notas, op).length;

/** Texto com marcas [^n] → HTML com números sobrescritos (para a tela). */
export const textoComNotas = (texto: string) => esc(texto).replace(/\[\^(\d+)\]/g, '<sup class="text-ouro-400">$1</sup>');
