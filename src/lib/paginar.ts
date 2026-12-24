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

import type { FormatoAta } from './tiposDocs';

export interface OpcoesPagina {
  /** Assinaturas que fecham o texto (na última página). */
  assinaturas?: { rotulo: string; nome?: string }[];
  /** Linhas de hífens após as assinaturas (padrão: sim). */
  hifens?: boolean;
  /** Formato do livro (fonte, destaques, assinatura na linha). Sem ele, o clássico. */
  formato?: FormatoAta;
}

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Destaques: **negrito**, _sublinhado_ e *itálico* — as mesmas regras de server/regras/formato-ata.js.
// Viram marcas de um caractere de controle, para sobreviver à divisão em palavras e em páginas.
const LIGA = { b: '\u0001', u: '\u0002', i: '\u0003' };
const FIM = { b: '\u0004', u: '\u0005', i: '\u0006' };
const limpo = (t: string) => t.replace(/[\u0001-\u0006]/g, '');
const comMarcas = (t: string) =>
  limpo(t)
    .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/gu, `${LIGA.b}$1${FIM.b}`)
    .replace(/(?<![\p{L}\d_@.])_(?=[^\s_])([^_]+?)(?<=[^\s_])_(?![\p{L}\d_@])/gu, `${LIGA.u}$1${FIM.u}`)
    .replace(/(?<![\p{L}\d*])\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?![\p{L}\d*])/gu, `${LIGA.i}$1${FIM.i}`);

interface Pedaco {
  html: string;
  estilo: string;
}
interface Palavra {
  pedacos: Pedaco[];
  notas: number[];
}

function tokens(texto: string, destaques = false): Palavra[] {
  const ligados = new Set<string>();
  return (destaques ? comMarcas(texto) : limpo(texto))
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((t) => {
      const notas = [...t.matchAll(/\[\^(\d+)\]/g)].map((m) => Number(m[1]));
      const pedacos: Pedaco[] = [];
      for (const parte of t.split(/([\u0001-\u0006])/)) {
        const c = parte.charCodeAt(0);
        if (c >= 1 && c <= 3) ligados.add('bui'[c - 1]);
        else if (c >= 4 && c <= 6) ligados.delete('bui'[c - 4]);
        else if (parte) pedacos.push({ html: esc(parte).replace(/\[\^(\d+)\]/g, '<sup>$1</sup>'), estilo: [...ligados].sort().join('') });
      }
      return { pedacos, notas };
    });
}

/** Junta as palavras, abrindo cada destaque uma vez só (o sublinhado cobre os espaços internos). */
function juntar(palavras: Palavra[]) {
  const seq: Pedaco[] = [];
  const por = (p: Pedaco) => {
    const u = seq.at(-1);
    if (u && u.estilo === p.estilo) u.html += p.html;
    else seq.push({ ...p });
  };
  palavras.forEach((w, i) => {
    if (i) {
      const antes = seq.at(-1)?.estilo ?? '';
      por({ html: ' ', estilo: antes === (w.pedacos[0]?.estilo ?? '') ? antes : '' });
    }
    w.pedacos.forEach(por);
  });
  return seq.map((p) => [...p.estilo].reduce((h, e) => `<${e}>${h}</${e}>`, p.html)).join('');
}

function htmlAssinaturas(a: OpcoesPagina['assinaturas']) {
  if (!a?.length) return '';
  return `<div class="ata-assinaturas">${a
    .map((x) => `<div class="ata-assinatura"><span class="ata-linha"></span><span>${esc(x.nome || '')}</span><span class="ata-cargo">${esc(x.rotulo)}</span></div>`)
    .join('')}</div>`;
}

/** Assinaturas na própria linha do texto, seguidas dos hífens (praxe das atas de concílios). */
const htmlAssinaturasLinha = (a: OpcoesPagina['assinaturas']) =>
  (a ?? []).map((x) => ` <span class="ata-assina">${esc(x.rotulo)}:<span class="ata-traco-assina"></span></span>`).join('');

function htmlNotas(nums: number[], notas: string[]) {
  if (!nums.length) return '';
  return `<div class="ata-notas"><div class="ata-traco"></div>${nums.map((n) => `<p><sup>${n}</sup> ${esc(notas[n - 1] ?? '')}</p>`).join('')}</div>`;
}

const TRACOS = '-'.repeat(6000);
const HIFENS = `<div class="ata-hifens">${TRACOS}</div>`;

/** Monta o HTML interno de uma página. */
function pagina(tk: Palavra[], i: number, k: number, notas: string[], final: boolean, op: OpcoesPagina, comHifens: boolean) {
  const fatia = tk.slice(i, k);
  const nums = [...new Set(fatia.flatMap((t) => t.notas))].sort((a, b) => a - b);
  const hifens = final && comHifens && op.hifens !== false;
  const naLinha = final && op.formato?.assinatura === 'linha' && !!op.assinaturas?.length;
  return (
    `<div class="ata-texto${final ? ' ata-fim' : ''}${naLinha && hifens ? ' ata-preenche' : ''}">${juntar(fatia)}${naLinha ? '<span class="ata-completa"></span>' : ''}${naLinha ? htmlAssinaturasLinha(op.assinaturas) : ''}${naLinha && hifens ? `<span class="ata-tracos">${TRACOS}</span>` : ''}</div>` +
    (final && !naLinha ? htmlAssinaturas(op.assinaturas) : '') +
    (hifens && !naLinha ? HIFENS : '') +
    htmlNotas(nums, notas)
  );
}

/** Classes do papel conforme o formato (a medição e a impressão usam as mesmas). */
export const classePapel = (f?: FormatoAta) => `papel-ata${f?.fonte === 'arial' ? ' papel-arial' : ''}`;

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
  const tk = tokens(texto || '', op.formato?.destaques);
  const el = caixa();
  el.parentElement!.className = classePapel(op.formato);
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

/** Texto com marcas → HTML com destaques e números sobrescritos (para a tela). */
export const textoComNotas = (texto: string, destaques = false) => juntar(tokens(texto, destaques)).replace(/<sup>/g, '<sup class="text-ouro-400">');
