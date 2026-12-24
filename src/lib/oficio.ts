// Ofícios e documentos: tipos e montagem das folhas (papel timbrado em todas, texto dividido por medida).

import { dataExtenso } from './formato';

export interface Assinante {
  nome: string;
  cargo: string;
}
export interface DadosOficio {
  /** Órgão que assina, quando não é o Conselho (Junta Diaconal, sociedade interna, federação). */
  emissor?: string;
  tratamento?: string;
  /** Qualificação do destinatário, abaixo do nome. */
  complemento?: string;
  /** Versículo ou lema no encerramento. */
  versiculo?: string;
  /** Subtítulos I. DOS FATOS, II. DA FUNDAMENTAÇÃO, III. DO PEDIDO. */
  secoes?: boolean;
  /** Cada considerando num parágrafo iniciado por CONSIDERANDO, em vez de numerado. */
  considerando_extenso?: boolean;
  /** Data no encerramento, junto das assinaturas. */
  data_final?: boolean;
  fatos?: string[];
  ac?: string;
  vocativo?: string;
  titulo?: string;
  introducao?: string;
  frase_considerandos?: string;
  considerandos?: string[];
  frase_resolucoes?: string;
  resolucoes?: string[];
  final?: string;
  fecho?: string;
  cidade?: string;
  assinantes?: Assinante[];
  mostrar_numero?: boolean;
  // recebidos
  numero_origem?: string;
  data_documento?: string;
  prazo?: string;
  observacoes?: string;
  especie_livre?: string;
}
export interface Timbre {
  logo?: string | null;
  modelo?: 'completo' | 'simples';
  fonte?: 'arial' | 'times';
  linha?: string;
  organizada?: boolean;
}
export interface IgrejaTimbre {
  nome: string;
  cidade: string | null;
  uf: string | null;
  presbiterio: string | null;
  sinodo: string | null;
  endereco: string | null;
  bairro: string | null;
  cep: string | null;
  telefone: string | null;
  email: string | null;
  site: string | null;
  cnpj: string | null;
  data_organizacao: string | null;
}
export interface Anexo {
  /** O arquivo já está neste computador (senão, é baixado da nuvem ao abrir). */
  local: boolean;
  id: number;
  nome: string;
  tipo: 'pdf' | 'jpg' | 'png';
  tamanho: number;
  criado_em: string;
}
export type StatusDoc = 'rascunho' | 'expedido' | 'cancelado' | 'pendente' | 'resolvido';
export interface DocResumo {
  id: number;
  sentido: 'expedido' | 'recebido';
  especie: 'oficio' | 'comunicado' | 'outro';
  numero: number | null;
  ano: number | null;
  data: string;
  assunto: string;
  correspondente: string;
  status: StatusDoc;
  ata_id: number | null;
  ata_numero?: number | null;
  anexos: number;
  prazo?: string | null;
}
interface Ligado {
  id: number;
  especie: string;
  numero: number | null;
  ano: number | null;
  assunto: string;
}
export interface Oficio extends Omit<DocResumo, 'anexos'> {
  dados: DadosOficio;
  anexos: Anexo[];
  ata: { id: number; numero: number; data: string; status: string } | null;
  referencia: (Ligado & { correspondente: string }) | null;
  respostas: (Ligado & { status: StatusDoc })[];
  resposta_a: number | null;
  motivo_cancelamento: string | null;
  igreja: IgrejaTimbre;
  timbre: Timbre;
  numeroPrevisto: number | null;
}

export const ESPECIE: Record<string, string> = { oficio: 'Ofício', comunicado: 'Comunicado', outro: 'Documento' };
export const numeroDe = (d: Pick<DocResumo, 'especie' | 'numero' | 'ano'>) => (d.numero ? `${ESPECIE[d.especie]} nº ${String(d.numero).padStart(3, '0')}/${d.ano}` : ESPECIE[d.especie]);
export const tamanhoBR = (n: number) => (n < 1e6 ? `${n ? Math.max(1, Math.round(n / 1000)) : 0} KB` : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`);
export const nomeArquivoDe = (d: Pick<Oficio, 'especie' | 'numero' | 'ano' | 'assunto'>) =>
  `${d.numero ? `${ESPECIE[d.especie]} ${String(d.numero).padStart(3, '0')}-${d.ano}` : `${ESPECIE[d.especie]} (rascunho)`} - ${d.assunto || 'sem assunto'}`.slice(0, 120);

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** **negrito** e *itálico* funcionam no texto; campos em branco aparecem realçados na prévia. */
const rico = (t: string) => esc(t).replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<b>$1</b>').replace(/(?<![\p{L}\d*])\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?![\p{L}\d*])/gu, '<i>$1</i>').replace(/_{4,}/g, '<mark class="of-branco">$&</mark>');

const comPrefixo = (p: string, v?: string | null) => (v ? `${p} ${v.replace(new RegExp(`^${p}\\s+`, 'i'), '')}` : '');

export function linhasTimbre(ig: IgrejaTimbre, t: Timbre) {
  const concilios = [comPrefixo('Presbitério', ig.presbiterio), comPrefixo('Sínodo', ig.sinodo)].filter(Boolean).join(' · ');
  const bairro = ig.bairro && !ig.endereco?.toLowerCase().includes(ig.bairro.toLowerCase()) ? ig.bairro : null;
  const local = [ig.endereco, bairro, [ig.cidade, ig.uf].filter(Boolean).join('/'), ig.cep && `CEP ${ig.cep}`].filter(Boolean).join(' – ');
  const contato = [ig.telefone && `Fone: ${ig.telefone}`, ig.email && `E-mail: ${ig.email}`, ig.site].filter(Boolean).join(' | ');
  const organizada = t.organizada !== false && ig.data_organizacao ? `Organizada em ${dataExtenso(ig.data_organizacao)}` : '';
  return { concilios, local, contato, organizada, cnpj: ig.cnpj ? `CNPJ ${ig.cnpj}` : '' };
}

function cabecalho(ig: IgrejaTimbre, t: Timbre) {
  const l = linhasTimbre(ig, t);
  const p = (x: string, c = '') => (x ? `<p class="${c}">${esc(x)}</p>` : '');
  const logo = t.logo ? `<img src="${esc(t.logo)}" alt="" />` : '';
  if (t.modelo === 'simples') {
    return `<header class="of-cab of-simples">${logo || `<div>${p(ig.nome, 'of-nome')}</div>`}</header>`;
  }
  return `<header class="of-cab of-completo">${logo}<div>${p(ig.nome.toUpperCase(), 'of-nome')}${p(l.organizada)}${p(t.linha ?? '', 'of-linha')}${p(l.concilios)}${p(l.local)}${p(l.contato)}${p(l.cnpj)}</div></header>`;
}
function rodape(ig: IgrejaTimbre, t: Timbre, i: number, total: number) {
  const l = linhasTimbre(ig, t);
  const linhas = t.modelo === 'simples' ? [[ig.nome, l.cnpj].filter(Boolean).join(' – '), t.linha ?? '', l.local, l.contato].filter(Boolean) : [];
  if (!linhas.length && total < 2) return '';
  return `<footer class="of-rodape">${linhas.map((x) => `<p>${esc(x)}</p>`).join('')}${total > 1 ? `<p class="of-pagina">${i + 1}/${total}</p>` : ''}</footer>`;
}

interface Bloco {
  html: string;
  /** Texto que pode ser dividido entre duas folhas. */
  texto?: string;
  classe?: string;
  marca?: string;
  /** Não ficar sozinho no pé da folha: segue com o próximo bloco. */
  junto?: boolean;
}
const paragrafo = (texto: string, extra: Partial<Bloco> = {}): Bloco => {
  const classe = extra.classe ?? 'of-p';
  return { classe, texto, html: `<p class="${classe}">${extra.marca ?? ''}${rico(texto)}</p>`, ...extra };
};
/** Pontuação da enumeração: ";", "; e" no penúltimo e "." no último, se a pessoa não pontuou. */
const pontuar = (l: string[]) => l.map((x, i) => (/[.;:!?]$/.test(x) || /[;,] e$/.test(x) ? x : x + (i === l.length - 1 ? '.' : i === l.length - 2 ? '; e' : ';')));
const lista = (l: string[]): Bloco[] => pontuar(l).map((x, i) => paragrafo(x, { classe: 'of-li', marca: `<span class="of-n">${i + 1}.</span>` }));
/** "**CONSIDERANDO** que …;", aproveitando o que a pessoa já tiver escrito. */
const considerando = (l: string[]): Bloco[] =>
  pontuar(l).map((x) => {
    const t = x.replace(/^\*{0,2}considerando\*{0,2}/i, '').trim().replace(/; e$/, ';');
    return paragrafo(`**CONSIDERANDO**${/^,/.test(t) ? '' : ' '}${/^(que\b|,|o |a |os |as )/i.test(t) ? t : `que ${t}`}`);
  });
const paragrafos = (t?: string, junto = false): Bloco[] =>
  (t ?? '')
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x, i, todos) => paragrafo(x, { junto: junto && i === todos.length - 1 }));

const assinaturas = (l: Assinante[]) =>
  `<div class="of-assinaturas">${l.map((a) => `<div><span class="of-traco"></span><p class="of-forte">${esc(a.nome)}</p><p>${esc(a.cargo)}</p></div>`).join('')}</div>`;

type Conteudo = Pick<Oficio, 'especie' | 'numero' | 'ano' | 'data' | 'assunto' | 'correspondente' | 'dados'>;

function blocos(o: Conteudo): Bloco[] {
  const d = o.dados;
  const b: Bloco[] = [];
  if (d.emissor) b.push({ html: `<p class="of-emissor">${rico(d.emissor)}</p>`, junto: true });
  let nSecao = 0;
  const secao = (nome: string) => {
    if (d.secoes) b.push({ html: `<p class="of-secao">${['I', 'II', 'III'][nSecao++]}. ${nome}</p>`, junto: true });
  };
  const numero = d.mostrar_numero === false ? '' : `${ESPECIE[o.especie]} nº ${o.numero ? `${String(o.numero).padStart(3, '0')}/${o.ano}` : '___'}`;
  const local = `${d.cidade ? `${esc(d.cidade)}, ` : ''}${dataExtenso(o.data)}.`;
  if (o.especie === 'comunicado') {
    if (d.titulo) b.push({ html: `<p class="of-titulo">${rico(d.titulo)}</p>`, junto: true });
    b.push({ html: `<p class="of-subtitulo">${rico(o.assunto || '____')}${numero ? `<br/><span>(${esc(numero)})</span>` : ''}</p>`, junto: true });
  } else {
    b.push({ html: `<p class="of-data"><span>${esc(numero)}</span><span>${d.data_final ? '' : local}</span></p>`, junto: true });
    const dest = [d.tratamento, o.correspondente || '____', d.complemento, d.ac && `A/C: ${d.ac}`].filter(Boolean) as string[];
    b.push({ html: `<div class="of-dest">${dest.map((x, i) => `<p${i === (d.tratamento ? 1 : 0) ? ' class="of-forte"' : ''}>${rico(x)}</p>`).join('')}</div>`, junto: true });
    b.push({ html: `<p class="of-assunto"><b>Assunto:</b> ${rico(o.assunto || '____')}</p>`, junto: true });
  }
  if (d.vocativo) b.push({ ...paragrafo(d.vocativo), junto: true });
  const segue = d.fatos?.length || d.considerandos?.length || (!d.frase_resolucoes && d.resolucoes?.length);
  b.push(...paragrafos(d.introducao, !d.secoes && !!segue));
  if (d.fatos?.length) {
    secao('DOS FATOS');
    b.push(...lista(d.fatos));
  }
  if (d.considerandos?.length) {
    secao('DA FUNDAMENTAÇÃO');
    b.push(...paragrafos(d.frase_considerandos, true));
    b.push(...(d.considerando_extenso ? considerando : lista)(d.considerandos));
  }
  if (d.resolucoes?.length) {
    secao('DO PEDIDO');
    b.push(...paragrafos(d.frase_resolucoes, true));
    b.push(...lista(d.resolucoes));
  }
  b.push(...paragrafos(d.final));
  const ass = (d.assinantes ?? []).filter((a) => a.nome || a.cargo);
  b.push({
    html:
      `<div class="of-fim">${d.fecho ? `<p class="of-p">${rico(d.fecho)}</p>` : ''}${o.especie === 'comunicado' || d.data_final ? `<p class="of-p">${local}</p>` : ''}${assinaturas(ass.slice(0, 2))}</div>`,
  });
  // Muitas assinaturas: de duas em duas, para passarem inteiras à folha seguinte.
  for (let i = 2; i < ass.length; i += 2) b.push({ html: assinaturas(ass.slice(i, i + 2)) });
  if (d.versiculo) b.push({ html: `<p class="of-versiculo">${rico(d.versiculo)}</p>` });
  return b;
}

let medidor: HTMLDivElement | null = null;

/** Divide o documento em folhas A4. Devolve o HTML interno de cada uma. */
export function folhasOficio(o: Conteudo, ig: IgrejaTimbre, t: Timbre): string[] {
  if (!medidor) {
    medidor = document.createElement('div');
    medidor.setAttribute('aria-hidden', 'true');
    medidor.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden';
    document.body.appendChild(medidor);
  }
  const montar = (corpo: string, i: number, n: number) => `${cabecalho(ig, t)}<div class="of-corpo">${corpo}</div>${rodape(ig, t, i, n)}`;
  medidor.innerHTML = `<div class="${classeOficio(t)}"><div class="folha-oficio">${montar('', 0, 2)}</div></div>`;
  // O logotipo tem altura fixa no CSS, então a medida não depende de a imagem já ter carregado.
  const corpo = medidor.querySelector<HTMLElement>('.of-corpo')!;
  const limite = corpo.clientHeight;
  corpo.style.flex = 'none';
  const altura = (html: string) => {
    corpo.innerHTML = html;
    return corpo.scrollHeight;
  };
  const cabe = (html: string) => altura(html) <= limite + 0.5;

  const paginas: string[] = [];
  let atual: Bloco[] = [];
  const html = (l: Bloco[]) => l.map((x) => x.html).join('');
  const fila = blocos(o);
  while (fila.length) {
    const b = fila.shift()!;
    if (cabe(html([...atual, b]))) {
      atual.push(b);
      continue;
    }
    // Divide o parágrafo se sobrar espaço para ao menos duas linhas e restar texto que valha a pena.
    if (b.texto) {
      const palavras = b.texto.split(' ');
      const parte = (k: number, resto = false): Bloco => {
        const x = (resto ? palavras.slice(k) : palavras.slice(0, k)).join(' ');
        return paragrafo(x, { classe: `${b.classe}${resto ? ' of-segue' : ' of-cortado'}`, marca: resto ? '' : b.marca, junto: resto ? b.junto : false });
      };
      let lo = 0;
      let hi = palavras.length - 1;
      while (lo < hi) {
        const m = Math.ceil((lo + hi) / 2);
        if (cabe(html([...atual, parte(m)]))) lo = m;
        else hi = m - 1;
      }
      // Nunca corta no meio de um trecho em negrito ou itálico.
      while (lo > 0 && (palavras.slice(0, lo).join(' ').match(/\*+/g)?.length ?? 0) % 2) lo--;
      if (lo >= 14 && palavras.length - lo >= 8) {
        atual.push(parte(lo));
        paginas.push(html(atual));
        atual = [];
        fila.unshift(parte(lo, true));
        continue;
      }
    }
    if (!atual.length) {
      atual.push(b); // bloco maior que a folha: não há como dividir
      continue;
    }
    // Leva junto o que não pode ficar sozinho no pé da folha; a assinatura leva o último parágrafo.
    const levar: Bloco[] = [b];
    while (atual.length > 1 && atual.at(-1)!.junto) levar.unshift(atual.pop()!);
    if (b.html.startsWith('<div class="of-fim"') && levar.length === 1 && atual.length > 1) levar.unshift(atual.pop()!);
    paginas.push(html(atual));
    atual = [];
    fila.unshift(...levar);
  }
  if (atual.length) paginas.push(html(atual));
  medidor.innerHTML = '';
  return paginas.map((p, i) => montar(p, i, paginas.length));
}

export const classeOficio = (t: Timbre) => `papel-oficio${t.fonte === 'times' ? ' of-times' : ''}`;
