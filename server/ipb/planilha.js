// Preenche um modelo .xlsx da IPB SEM reescrever o arquivo: só o conteúdo das células, as caixas de
// marcar e, quando o texto não cabe, a altura da linha. Caixas, imagens, proteção e formatação do
// modelo ficam como a IPB as fez (as bibliotecas comuns de Excel as perderiam).
//
// Também "lê" a folha preenchida como um desenho (células, bordas, imagens e caixas), que a tela de
// impressão usa para o PDF: o PDF sai do mesmo arquivo que o Excel.

import { lerZip, gravarZip } from './zip.js';

const EMU = 12700; // por ponto
// Cores numeradas do Excel (quando o modelo não traz a sua própria lista).
const OITO = ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF'];
const PALETA = [...OITO, ...OITO, ...`800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF
  000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99
  3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333`.split(/\s+/)];
const desescapar = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]);
// Caracteres de controle não existem em XML 1.0: um texto colado com eles deixaria o arquivo ilegível.
// eslint-disable-next-line no-control-regex
const escapar = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const atrib = (tag, nome) => {
  const m = new RegExp(`(?:^|\\s)${nome}="([^"]*)"`).exec(tag);
  return m ? desescapar(m[1]) : null;
};
const bloco = (xml, tag) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? '';
/** Todos os elementos <tag …/> ou <tag …>…</tag> (sem aninhamento da mesma tag). */
const elementos = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(\\s[^>]*?)?(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((m) => ({ a: m[1] ?? '', c: m[2] ?? '' }));

export function coluna(letras) {
  let n = 0;
  for (const ch of letras) n = n * 26 + ch.charCodeAt(0) - 64;
  return n;
}
export function letras(n) {
  let s = '';
  for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
const lerRef = (ref) => {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref);
  return { c: coluna(m[1]), l: Number(m[2]) };
};
const lerFaixa = (r) => {
  const [a, b = a] = r.split(':');
  const i = lerRef(a);
  const f = lerRef(b);
  return { c0: i.c, l0: i.l, c1: f.c, l1: f.l };
};

/** Data ISO → número de série do Excel. */
export const serial = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);

export class Modelo {
  constructor(buf) {
    this.zip = lerZip(buf);
    if (!this.zip.has('xl/workbook.xml')) throw new Error('Este arquivo não é uma planilha do Excel (.xlsx).');
    const wb = this.texto('xl/workbook.xml');
    const rels = this.rels('xl/workbook.xml');
    this.folhas = elementos(bloco(wb, 'sheets'), 'sheet').map((s) => ({ nome: atrib(s.a, 'name'), oculta: /hidden/i.test(atrib(s.a, 'state') ?? ''), caminho: rels.get(atrib(s.a, 'r:id')) }));
    this.compartilhados = elementos(this.zip.has('xl/sharedStrings.xml') ? this.texto('xl/sharedStrings.xml') : '', 'si').map((s) => s.c);
    this.areas = new Map(elementos(bloco(wb, 'definedNames'), 'definedName').filter((d) => atrib(d.a, 'name') === '_xlnm.Print_Area').map((d) => [Number(atrib(d.a, 'localSheetId')), desescapar(d.c).split('!').pop()]));
    this.cacheFolhas = new Map();
  }

  texto(nome) {
    const b = this.zip.get(nome);
    if (b === undefined) throw new Error(`O modelo não tem a parte ${nome}.`);
    return Buffer.isBuffer(b) ? b.toString('utf8') : b;
  }

  rels(nome) {
    const partes = nome.split('/');
    const arq = partes.pop();
    const r = `${partes.join('/')}/_rels/${arq}.rels`;
    const mapa = new Map();
    if (!this.zip.has(r)) return mapa;
    for (const e of elementos(this.texto(r), 'Relationship')) {
      const alvo = atrib(e.a, 'Target');
      if (atrib(e.a, 'TargetMode') === 'External') continue;
      if (alvo.startsWith('/')) mapa.set(atrib(e.a, 'Id'), alvo.slice(1));
      else {
        const p = [...partes];
        for (const s of alvo.split('/')) s === '..' ? p.pop() : p.push(s);
        mapa.set(atrib(e.a, 'Id'), p.join('/'));
      }
    }
    return mapa;
  }

  folha(i) {
    if (!this.cacheFolhas.has(i)) {
      if (!this.folhas[i]?.caminho) throw new Error('O modelo não tem todas as abas esperadas.');
      this.cacheFolhas.set(i, new Folha(this, i));
    }
    return this.cacheFolhas.get(i);
  }

  get estilos() {
    return (this._estilos ??= new Estilos(this));
  }

  gravar() {
    for (const f of this.cacheFolhas.values()) f.devolver();
    let wb = this.texto('xl/workbook.xml');
    wb = /<calcPr[^>]*fullCalcOnLoad/.test(wb) ? wb : wb.replace(/<calcPr/, '<calcPr fullCalcOnLoad="1"');
    const saida = new Map(this.zip);
    saida.set('xl/workbook.xml', wb);
    if (this._estilos) saida.set('xl/styles.xml', this._estilos.xml);
    // Resposta no lugar de uma fórmula: a lista de fórmulas do arquivo (calcChain) deixaria de conferir e o
    // Excel pediria reparo. Ela é opcional: sem ela, o Excel a refaz ao abrir.
    if (this.semOrdemDeCalculo && saida.delete('xl/calcChain.xml')) {
      for (const [arq, tag] of [['xl/_rels/workbook.xml.rels', 'Relationship'], ['[Content_Types].xml', 'Override']]) {
        if (saida.has(arq)) saida.set(arq, this.texto(arq).replace(new RegExp(`<${tag}\\s[^>]*calcChain\\.xml"[^>]*/>`, 'g'), ''));
      }
    }
    return gravarZip(saida);
  }
}

class Estilos {
  constructor(m) {
    this.xml = m.texto('xl/styles.xml');
    const tema = m.zip.has('xl/theme/theme1.xml') ? m.texto('xl/theme/theme1.xml') : '';
    const cor = (t) => /(?:lastClr|srgbClr val)="([0-9A-Fa-f]{6})"/.exec(bloco(tema, `a:${t}`))?.[1] ?? '000000';
    this.tema = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'].map(cor);
    const paleta = elementos(bloco(this.xml, 'indexedColors'), 'rgbColor').map((c) => atrib(c.a, 'rgb').slice(-6));
    this.indexadas = paleta.length ? paleta : PALETA;
    this.fontes = elementos(bloco(this.xml, 'fonts'), 'font').map((f) => this.fonte(f.c));
    this.fundos = elementos(bloco(this.xml, 'fills'), 'fill').map((f) => (/patternType="solid"/.test(f.c) ? this.cor(/<fgColor[^>]*>/.exec(f.c)?.[0]) : null));
    this.bordas = elementos(bloco(this.xml, 'borders'), 'border').map((b) =>
      Object.fromEntries(['left', 'right', 'top', 'bottom'].map((l) => {
        const e = elementos(b.c, l)[0];
        const estilo = e && atrib(e.a, 'style');
        return [l, estilo && estilo !== 'none' ? { estilo, cor: this.cor(/<color[^>]*>/.exec(e.c)?.[0]) ?? '#000000' } : null];
      })));
    this.formatos = new Map(elementos(bloco(this.xml, 'numFmts'), 'numFmt').map((f) => [Number(atrib(f.a, 'numFmtId')), atrib(f.a, 'formatCode')]));
    this.brutos = [...bloco(this.xml, 'cellXfs').matchAll(/<xf\s[^>]*?(?:\/>|(?<!\/)>[\s\S]*?<\/xf>)/g)].map((x) => x[0]);
    this.xfs = this.brutos.map((x) => this.ler(x));
    this.variantes = new Map();
  }

  cor(tag) {
    if (!tag) return null;
    const rgb = atrib(tag, 'rgb');
    let hex = rgb ? rgb.slice(-6) : null;
    if (!hex && atrib(tag, 'theme') !== null) hex = this.tema[Number(atrib(tag, 'theme'))];
    if (!hex && atrib(tag, 'indexed') !== null) {
      const i = Number(atrib(tag, 'indexed'));
      hex = i === 65 ? 'FFFFFF' : this.indexadas[i] ?? '000000';
    }
    if (!hex) return null;
    const t = Number(atrib(tag, 'tint') ?? 0);
    const c = [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16)).map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
    return `#${c.map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, '0')).join('')}`;
  }

  fonte(xml) {
    const liga = (t) => {
      const m = new RegExp(`<${t}(\\s[^>]*)?/>`).exec(xml);
      return !!m && !/val="(0|false|none)"/.test(m[1] ?? '');
    };
    return {
      nome: atrib(/<(?:name|rFont)[^>]*>/.exec(xml)?.[0] ?? '', 'val') ?? 'Arial',
      tam: Number(atrib(/<sz[^>]*>/.exec(xml)?.[0] ?? '', 'val') ?? 10),
      negrito: liga('b'),
      italico: liga('i'),
      sublinhado: liga('u'),
      cor: this.cor(/<color[^>]*>/.exec(xml)?.[0]) ?? '#000000',
    };
  }

  ler(x) {
    const al = /<alignment[^>]*>/.exec(x)?.[0] ?? '';
    return {
      fonte: this.fontes[Number(atrib(x, 'fontId') ?? 0)],
      fundo: this.fundos[Number(atrib(x, 'fillId') ?? 0)] ?? null,
      borda: this.bordas[Number(atrib(x, 'borderId') ?? 0)] ?? {},
      formato: Number(atrib(x, 'numFmtId') ?? 0),
      h: atrib(al, 'horizontal'),
      v: atrib(al, 'vertical') ?? 'bottom',
      quebra: atrib(al, 'wrapText') === '1',
      recuo: Number(atrib(al, 'indent') ?? 0),
      empilhado: atrib(al, 'textRotation') === '255',
      livre: /<protection[^>]*locked="0"/.test(x),
    };
  }

  /** Cópia de um estilo com outro alinhamento (a proteção, a fonte e as bordas ficam iguais). */
  variante(i, nome, mudar) {
    const chave = `${nome}:${i}`;
    if (!this.variantes.has(chave)) {
      const x = this.brutos[i].replace(/\sapplyAlignment="[^"]*"/, '').replace(/^<xf/, '<xf applyAlignment="1"');
      const al = /<alignment[^>]*>/.exec(x)?.[0];
      const novo = al ? x.replace(al, mudar(al)) : /\/>$/.test(x) ? x.replace(/\/>$/, `>${mudar('<alignment/>')}</xf>`) : x.replace(/>/, `>${mudar('<alignment/>')}`);
      this.brutos.push(novo);
      this.xfs.push(this.ler(novo));
      this.variantes.set(chave, this.brutos.length - 1);
      this.xml = this.xml.replace(/<cellXfs[^>]*>/, `<cellXfs count="${this.brutos.length}">`).replace('</cellXfs>', `${novo}</cellXfs>`);
    }
    return this.variantes.get(chave);
  }

  /** Texto no meio da altura (o modelo do ministro prende local, data e assinatura no topo). */
  centrado(i) {
    return this.variante(i, 'centro', (a) => a.replace(/vertical="[^"]*"/, 'vertical="center"').replace(/indent="[^"]*"/, 'indent="1"'));
  }

  /** Letra que diminui até o texto caber na linha (a folha é protegida: quem recebe não poderia alargá-la). */
  encolhido(i) {
    return this.variante(i, 'cabe', (a) => a.replace(/\s(?:shrinkToFit|wrapText)="[^"]*"/g, '').replace(/\s*(\/?)>$/, ' shrinkToFit="1"$1>'));
  }
}

class Folha {
  constructor(m, i) {
    this.m = m;
    this.indice = i;
    this.caminho = m.folhas[i].caminho;
    this.xml = m.texto(this.caminho);
    this.rel = m.rels(this.caminho);
    this.linhas = new Map();
    for (const r of elementos(bloco(this.xml, 'sheetData'), 'row')) this.linhas.set(Number(atrib(r.a, 'r')), { a: r.a, altura: atrib(r.a, 'ht') ? Number(atrib(r.a, 'ht')) : null, oculta: atrib(r.a, 'hidden') === '1' });
    this.padrao = Number(atrib(/<sheetFormatPr[^>]*>/.exec(this.xml)?.[0] ?? '', 'defaultRowHeight') ?? 15);
    this.larguras = new Map();
    this.larguraPadrao = Number(atrib(/<sheetFormatPr[^>]*>/.exec(this.xml)?.[0] ?? '', 'defaultColWidth') ?? 9);
    for (const c of elementos(bloco(this.xml, 'cols'), 'col')) for (let k = Number(atrib(c.a, 'min')); k <= Math.min(Number(atrib(c.a, 'max')), 60); k++) this.larguras.set(k, atrib(c.a, 'hidden') === '1' ? 0 : Number(atrib(c.a, 'width')));
    this.mesclas = elementos(bloco(this.xml, 'mergeCells'), 'mergeCell').map((x) => ({ ref: atrib(x.a, 'ref'), ...lerFaixa(atrib(x.a, 'ref')) }));
    this.cels = new Map();
    for (const c of elementos(bloco(this.xml, 'sheetData'), 'c')) {
      const ref = atrib(c.a, 'r');
      const f = elementos(c.c, 'f')[0];
      const v = elementos(c.c, 'v')[0];
      const tipo = atrib(c.a, 't');
      const cel = { ref, ...lerRef(ref), s: Number(atrib(c.a, 's') ?? 0), v: null, ricos: null, f: null };
      if (tipo === 's' && v) {
        const si = m.compartilhados[Number(v.c)] ?? '';
        const runs = elementos(si, 'r');
        cel.v = runs.length ? runs.map((r) => this.textoDe(r.c)).join('') : this.textoDe(si);
        if (runs.length) cel.ricos = runs.map((r) => ({ t: this.textoDe(r.c), rPr: bloco(r.c, 'rPr') }));
      } else if (tipo === 'inlineStr') cel.v = this.textoDe(c.c);
      else if (v) cel.v = tipo === 'str' || tipo === 'e' ? desescapar(v.c) : Number(v.c);
      if (f) cel.f = { texto: desescapar(f.c), si: atrib(f.a, 't') === 'shared' ? atrib(f.a, 'si') : null };
      this.cels.set(ref, cel);
    }
    // Fórmulas compartilhadas: cada célula recebe a sua, com as referências deslocadas.
    const mestres = new Map();
    for (const c of this.cels.values()) {
      if (c.f?.si == null) continue;
      if (c.f.texto) mestres.set(c.f.si, c);
      else {
        const o = mestres.get(c.f.si);
        c.f.texto = o ? o.f.texto.replace(/(\$?)([A-Z]{1,3})(\$?)(\d+)/g, (_, a, col, b, l) => `${a}${a ? col : letras(coluna(col) + c.c - o.c)}${b}${b ? l : Number(l) + c.l - o.l}`) : '';
      }
    }
    this.alteradas = new Set();
    this.novasAlturas = new Map();
    this.marcadas = new Set();
  }

  textoDe(xml) {
    return elementos(xml, 't').map((t) => desescapar(t.c)).join('');
  }

  valor(ref) {
    return this.cels.get(ref)?.v ?? null;
  }

  /** Escreve texto, número ou nada (null) numa célula, sem mexer no formato dela. */
  escrever(ref, v) {
    const c = this.cels.get(ref);
    if (!c) throw new Error(`O modelo não tem a célula ${ref}.`);
    c.v = v === '' || v === undefined ? null : v;
    c.ricos = null;
    if (c.f) this.m.semOrdemDeCalculo = true;
    c.f = null;
    this.alteradas.add(ref);
  }

  /** As caixas de marcar da folha, com a célula em que cada uma está. */
  get caixas() {
    return (this._caixas ??= [...this.xml.matchAll(/<control\s([^>]*)>([\s\S]*?)<\/control>/g)].map(([, a, c]) => {
      const num = (parte, campo) => Number(new RegExp(`<xdr:${campo}>(-?\\d+)</xdr:${campo}>`).exec(bloco(c, parte))?.[1] ?? 0);
      const de = { col: num('from', 'col'), dx: num('from', 'colOff'), lin: num('from', 'row'), dy: num('from', 'rowOff') };
      const ate = { lin: num('to', 'row'), dy: num('to', 'rowOff') };
      // Caixas que começam no fim de uma linha pertencem à linha seguinte.
      return { id: atrib(a, 'shapeId'), rid: atrib(a, 'r:id'), de, ate, cel: `${letras(de.col + 1)}${de.lin + 1 + (de.dy > 110000 ? 1 : 0)}` };
    }));
  }

  /** Marca as caixas que estão numa célula (o modelo tem caixas sobrepostas: todas são marcadas). */
  marcar(cel) {
    const alvo = this.caixas.filter((k) => k.cel === cel);
    if (!alvo.length) throw new Error(`O modelo não tem caixa de marcar em ${cel}.`);
    this.marcadas.add(cel);
  }

  temMarcaOriginal() {
    return this.caixas.some((k) => /checked="Checked"/i.test(this.m.texto(this.rel.get(k.rid))));
  }

  centralizar(faixas) {
    for (const f of faixas.map(lerFaixa)) {
      for (const c of this.cels.values()) {
        if (c.c < f.c0 || c.c > f.c1 || c.l < f.l0 || c.l > f.l1) continue;
        c.s = this.m.estilos.centrado(c.s);
        this.alteradas.add(c.ref);
      }
    }
  }

  /** Só nas células com texto que não cabe: as demais ficam com o estilo do modelo. */
  encolher(refs) {
    for (const ref of refs) {
      const c = this.cels.get(ref);
      if (!c || typeof c.v !== 'string') continue;
      const f = this.faixaDe(c);
      let larg = -4;
      for (let k = f.c0; k <= f.c1; k++) larg += this.largura(k);
      if (c.v.length * this.m.estilos.xfs[c.s].fonte.tam * 0.53 > larg) c.s = this.m.estilos.encolhido(c.s);
    }
  }

  // ---------------------------------------------------------------- medidas (em pontos)
  largura(c) {
    const w = this.larguras.get(c) ?? this.larguraPadrao;
    return Math.trunc(((256 * w + 18) / 256) * 7) * 0.75;
  }

  altura(l) {
    const r = this.linhas.get(l);
    if (r?.oculta) return 0;
    return this.novasAlturas.get(l) ?? r?.altura ?? this.padrao;
  }

  faixaDe(c) {
    return this.mesclas.find((x) => x.c0 === c.c && x.l0 === c.l) ?? { c0: c.c, l0: c.l, c1: c.c, l1: c.l };
  }

  /** Texto longo digitado: aumenta a última linha do campo até caber (a folha é protegida; quem recebe não poderia). */
  ajustarAlturas() {
    for (const ref of this.alteradas) {
      const c = this.cels.get(ref);
      const st = this.m.estilos.xfs[c.s];
      if (typeof c.v !== 'string' || !st.quebra) continue;
      const f = this.faixaDe(c);
      let larg = -6 - st.recuo * 8.3;
      for (let k = f.c0; k <= f.c1; k++) larg += this.largura(k);
      const porLinha = Math.max(8, Math.floor(larg / (st.fonte.tam * 0.51)));
      const linhas = c.v.split('\n').reduce((s, p) => s + Math.max(1, Math.ceil(p.length / porLinha)), 0);
      let tem = 0;
      for (let l = f.l0; l <= f.l1; l++) tem += this.altura(l);
      const precisa = linhas * st.fonte.tam * 1.2 + 6;
      if (precisa > tem) this.novasAlturas.set(f.l1, Math.min(409, Math.round((this.altura(f.l1) + precisa - tem) * 4) / 4));
    }
  }

  // ---------------------------------------------------------------- fórmulas (SOMA e as quatro operações)
  calcular() {
    const pilha = new Set();
    const valorDe = (ref) => {
      const c = this.cels.get(ref.replace(/\$/g, ''));
      if (!c) return 0;
      if (c.f && !c.pronto) {
        if (pilha.has(c.ref)) return NaN;
        pilha.add(c.ref);
        c.v = avaliar(c.f.texto);
        c.pronto = true;
        pilha.delete(c.ref);
      }
      return typeof c.v === 'number' ? c.v : 0;
    };
    const avaliar = (texto) => {
      const t = texto.match(/\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\d+(?:\.\d+)?|SUM|[-+*/()]/g) ?? [];
      let i = 0;
      const soma = () => {
        let v = produto();
        while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + produto() : v - produto();
        return v;
      };
      const produto = () => {
        let v = fator();
        while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * fator() : v / fator();
        return v;
      };
      const fator = () => {
        const x = t[i++];
        if (x === '-') return -fator();
        if (x === '+') return fator();
        if (x === 'SUM') return fator();
        if (x === '(') {
          const v = soma();
          i++;
          return v;
        }
        if (/^\d/.test(x ?? '')) return Number(x);
        if (x?.includes(':')) {
          const f = lerFaixa(x);
          let s = 0;
          for (let l = f.l0; l <= f.l1; l++) for (let c = f.c0; c <= f.c1; c++) s += valorDe(`${letras(c)}${l}`);
          return s;
        }
        return x ? valorDe(x) : 0;
      };
      const v = soma();
      return Number.isFinite(v) ? Math.round(v * 1e10) / 1e10 : NaN;
    };
    // Fórmula que lê outra aba (ex.: o ano): fica com o valor que o arquivo traz; o Excel a recalcula ao abrir.
    for (const c of this.cels.values()) c.pronto = !!c.f?.texto.includes('!');
    for (const c of this.cels.values()) if (c.f) valorDe(c.ref);
  }

  finalizar() {
    this.ajustarAlturas();
    this.calcular();
  }

  // ---------------------------------------------------------------- gravação
  devolver() {
    let xml = this.xml.replace(/<c(\s[^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (tudo, a, dentro) => {
      const c = this.cels.get(atrib(a, 'r'));
      if (!c) return tudo;
      if (c.f) {
        const f = /<f[\s\S]*?(?:\/>|<\/f>)/.exec(dentro)[0];
        const at = a.replace(/\st="[^"]*"/, '');
        return Number.isNaN(c.v) ? `<c${at} t="e">${f}<v>#DIV/0!</v></c>` : `<c${at}>${f}<v>${c.v ?? 0}</v></c>`;
      }
      if (!this.alteradas.has(c.ref)) return tudo;
      const at = ` r="${c.ref}" s="${c.s}"`;
      if (c.ricos || c.v === null) return c.ricos ? tudo.replace(/\ss="\d+"/, ` s="${c.s}"`) : `<c${at}/>`;
      return typeof c.v === 'number' ? `<c${at}><v>${c.v}</v></c>` : `<c${at} t="inlineStr"><is><t xml:space="preserve">${escapar(c.v)}</t></is></c>`;
    });
    for (const [l, h] of this.novasAlturas) {
      xml = xml.replace(new RegExp(`<row\\s([^>]*?\\b)?r="${l}"[^>]*>`), (tag) => {
        const limpa = tag.replace(/\s(?:ht|customHeight)="[^"]*"/g, '');
        return limpa.replace(/^<row/, `<row ht="${h}" customHeight="1"`);
      });
    }
    this.m.zip.set(this.caminho, xml);
    if (!this.marcadas.size) return;
    const legado = this.rel.get(atrib(/<legacyDrawing\s[^>]*>/.exec(this.xml)?.[0] ?? '', 'r:id'));
    let vml = legado ? this.m.texto(legado) : null;
    for (const k of this.caixas) {
      if (!this.marcadas.has(k.cel)) continue;
      const p = this.rel.get(k.rid);
      const ctl = this.m.texto(p);
      if (!/checked="Checked"/i.test(ctl)) this.m.zip.set(p, ctl.replace(/<formControlPr/, '<formControlPr checked="Checked"'));
      const i = vml?.indexOf(`id="_x0000_s${k.id}"`) ?? -1;
      const f = i < 0 ? -1 : vml.indexOf('</x:ClientData>', i);
      if (f > 0 && !/<x:Checked>/.test(vml.slice(i, f))) vml = `${vml.slice(0, f)} <x:Checked>1</x:Checked>\n  ${vml.slice(f)}`;
    }
    if (vml !== null) this.m.zip.set(legado, vml);
  }

  // ---------------------------------------------------------------- desenho para o PDF
  mostrar(c, st) {
    const v = c.v;
    if (v === null || v === '') return '';
    if (typeof v === 'string') return v;
    if (Number.isNaN(v)) return '';
    const f = st.formato;
    const cod = this.m.estilos.formatos.get(f) ?? '';
    const dec = (n, casas) => n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    if (f === 14) {
      const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
      return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    }
    if (/%/.test(cod) || f === 9 || f === 10) return `${dec(v * 100, f === 9 ? 0 : f === 10 ? 2 : 1)}%`;
    if ([2, 4, 39, 40, 43, 44].includes(f) || /0\.00/.test(cod)) return dec(v, 2);
    return Number.isInteger(v) ? String(v) : dec(v, 2);
  }

  /** Páginas da folha: [{ largura, altura, fundos, bordas, textos, imagens, caixas }], em pontos. */
  paginas() {
    const E = this.m.estilos;
    const area = lerFaixa(this.m.areas.get(this.indice)?.replace(/\$/g, '') ?? 'A1:J60');
    const pg = /<pageSetup[^>]*>/.exec(this.xml)?.[0] ?? '';
    const mg = /<pageMargins[^>]*>/.exec(this.xml)?.[0] ?? '';
    const margem = Object.fromEntries(['left', 'right', 'top', 'bottom'].map((l) => [l, Math.max(18, Number(atrib(mg, l) ?? 0.5) * 72)]));
    const cortes = elementos(bloco(this.xml, 'rowBreaks'), 'brk').map((b) => Number(atrib(b.a, 'id'))).filter((l) => l >= area.l0 && l < area.l1);
    const x = [0];
    for (let c = area.c0; c <= area.c1; c++) x.push(x.at(-1) + this.largura(c));
    const X = (c) => x[Math.max(0, Math.min(c, area.c1 + 1) - area.c0)];
    const inicios = [area.l0, ...cortes.map((l) => l + 1)];
    const imagens = this.imagens();
    return inicios.map((l0, k) => {
      const l1 = (inicios[k + 1] ?? area.l1 + 1) - 1;
      const y = [0];
      for (let l = l0; l <= l1; l++) y.push(y.at(-1) + this.altura(l));
      const Y = (l) => y[Math.max(0, Math.min(l, l1 + 1) - l0)];
      const larg = x.at(-1);
      const alt = y.at(-1);
      const utilL = 595.3 - margem.left - margem.right;
      const utilA = 841.9 - margem.top - margem.bottom;
      const e = Math.min(utilL / larg, utilA / alt, (Number(atrib(pg, 'scale') ?? 100) / 100) * 1.12);
      const ox = (595.3 - larg * e) / 2;
      const oy = margem.top;
      const r = (n) => Math.round(n * 100) / 100;
      const fundos = [];
      const textos = [];
      const linhas = new Map();
      const linha = (a, b, c, d, bd) => {
        if (!bd || (a === c && b === d)) return;
        const esp = { hair: 0.3, thin: 0.6, dotted: 0.5, medium: 1.2, double: 1.4, thick: 1.8 }[bd.estilo] ?? 0.6;
        const chave = [a, b, c, d].map(r).join();
        if (!linhas.has(chave) || linhas.get(chave).e < esp) linhas.set(chave, { x1: r(ox + a * e), y1: r(oy + b * e), x2: r(ox + c * e), y2: r(oy + d * e), e: esp, cor: bd.cor, t: bd.estilo === 'dotted' });
      };
      for (const c of this.cels.values()) {
        if (c.c < area.c0 || c.c > area.c1 || c.l < l0 || c.l > l1) continue;
        const st = E.xfs[c.s];
        const bx = [X(c.c), Y(c.l), X(c.c + 1), Y(c.l + 1)];
        const m = this.mesclas.find((q) => c.c >= q.c0 && c.c <= q.c1 && c.l >= q.l0 && c.l <= q.l1);
        // Numa mescla, só as bordas de fora; o fundo é o da primeira célula.
        if (!m || c.c === m.c0) linha(bx[0], bx[1], bx[0], bx[3], st.borda.left);
        if (!m || c.c === m.c1) linha(bx[2], bx[1], bx[2], bx[3], st.borda.right);
        if (!m || c.l === m.l0) linha(bx[0], bx[1], bx[2], bx[1], st.borda.top);
        if (!m || c.l === m.l1) linha(bx[0], bx[3], bx[2], bx[3], st.borda.bottom);
        if (m && (c.c !== m.c0 || c.l !== m.l0)) continue;
        const f = m ?? { c0: c.c, c1: c.c, l0: c.l, l1: c.l };
        const caixa = { x: X(f.c0), y: Y(f.l0), w: X(f.c1 + 1) - X(f.c0), h: Y(f.l1 + 1) - Y(f.l0) };
        if (!caixa.w || !caixa.h) continue;
        const pos = { x: r(ox + caixa.x * e), y: r(oy + caixa.y * e), w: r(caixa.w * e), h: r(caixa.h * e) };
        if (st.fundo && st.fundo !== '#ffffff') fundos.push({ ...pos, cor: st.fundo });
        const t = this.mostrar(c, st);
        if (!t) continue;
        const estiloDe = (fo) => ({ f: fo.nome, tam: r(fo.tam * e), cor: fo.cor, ...(fo.negrito ? { b: 1 } : {}), ...(fo.italico ? { i: 1 } : {}), ...(fo.sublinhado ? { u: 1 } : {}) });
        const h = st.h && st.h !== 'general' ? st.h : typeof c.v === 'number' ? 'right' : 'left';
        textos.push({
          ...pos, alt: pos.h, ...estiloDe(st.fonte), h, v: st.v === 'justify' ? 'top' : st.v, q: st.quebra || st.v === 'justify' ? 1 : 0, r: r(st.recuo * 8.3 * e),
          ...(st.empilhado ? { emp: 1 } : {}), ...(this.alteradas.has(c.ref) ? { aj: 1 } : {}), ...(m ? { m: 1 } : {}),
          t: c.ricos ? c.ricos.map((q) => ({ t: q.t, ...(q.rPr ? estiloDe({ ...st.fonte, ...E.fonte(q.rPr) }) : {}) })) : t,
        });
      }
      const dentro = (lin) => lin + 1 >= l0 && lin + 1 <= l1;
      const lado = 9.3 * Math.max(e, 0.62) * 0.92;
      return {
        n: k + 1, fundos, textos, linhas: [...linhas.values()],
        imagens: imagens.filter((im) => dentro(im.lin)).map((im) => ({
          x: r(ox + (X(im.col + 1) + im.dx) * e), y: r(oy + (Y(im.lin + 1) + im.dy) * e),
          w: r((im.w ?? X(im.col2 + 1) + im.dx2 - X(im.col + 1) - im.dx) * e), h: r((im.h ?? Y(im.lin2 + 1) + im.dy2 - Y(im.lin + 1) - im.dy) * e), src: im.src,
        })),
        // Uma caixa por célula (o modelo repete algumas, umas sobre as outras).
        caixas: [...new Map(this.caixas.filter((q) => dentro(q.de.lin)).map((q) => [q.cel, q])).values()].map((q) => {
          const topo = Y(q.de.lin + 1) + q.de.dy / EMU;
          const base = Y(q.ate.lin + 1) + q.ate.dy / EMU;
          return { x: r(ox + (X(q.de.col + 1) + q.de.dx / EMU + 1) * e), y: r(oy + ((topo + base) / 2) * e - lado / 2), l: r(lado), s: this.marcadas.has(q.cel) ? 1 : 0 };
        }),
      };
    });
  }

  imagens() {
    const d = this.rel.get(atrib(/<drawing\s[^>]*>/.exec(this.xml)?.[0] ?? '', 'r:id'));
    if (!d) return [];
    const xml = this.m.texto(d);
    const rel = this.m.rels(d);
    return [...xml.matchAll(/<xdr:(one|two)CellAnchor(?:\s[^>]*)?>([\s\S]*?)<\/xdr:\1CellAnchor>/g)].filter((a) => /<xdr:pic>/.test(a[2])).map((a) => {
      const num = (parte, campo) => Number(new RegExp(`<xdr:${campo}>(-?\\d+)</xdr:${campo}>`).exec(bloco(a[2], `xdr:${parte}`))?.[1] ?? 0);
      const arq = rel.get(/r:embed="([^"]+)"/.exec(a[2])?.[1]);
      const ext = /<xdr:ext\s+cx="(\d+)"\s+cy="(\d+)"/.exec(a[2]);
      const tipo = /\.jpe?g$/i.test(arq) ? 'jpeg' : 'png';
      return {
        col: num('from', 'col'), dx: num('from', 'colOff') / EMU, lin: num('from', 'row'), dy: num('from', 'rowOff') / EMU,
        col2: num('to', 'col'), dx2: num('to', 'colOff') / EMU, lin2: num('to', 'row'), dy2: num('to', 'rowOff') / EMU,
        ...(a[1] === 'one' && ext ? { w: Number(ext[1]) / EMU, h: Number(ext[2]) / EMU } : {}),
        src: arq ? `data:image/${tipo};base64,${this.m.zip.get(arq).toString('base64')}` : null,
      };
    }).filter((i) => i.src);
  }
}
