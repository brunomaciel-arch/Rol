// Cliente mínimo da API REST do Cloud Firestore (sem SDK): ler, gravar em lote atômico com
// pré-condição, consultar, listar e apagar documentos.

import { pedir, ErroNuvem } from './http.js';

// ---------------------------------------------------------------- valores

/** JS → valor do Firestore. Buffer vira bytes; Date vira timestamp; inteiros, integerValue. */
export function paraValor(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { bytesValue: Buffer.from(v).toString('base64') };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(paraValor) } };
  if (typeof v === 'object') return { mapValue: { fields: paraCampos(v) } };
  throw new Error(`Valor não suportado: ${typeof v}`);
}

export const paraCampos = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [k, paraValor(v)]));

/** Valor do Firestore → JS. */
export function deValor(v) {
  if (!v || 'nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('bytesValue' in v) return Buffer.from(v.bytesValue, 'base64');
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(deValor);
  if ('mapValue' in v) return deCampos(v.mapValue.fields || {});
  if ('referenceValue' in v) return v.referenceValue;
  return null;
}
export const deCampos = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, deValor(v)]));

function doc(d) {
  if (!d?.name) return null;
  return { nome: d.name, id: d.name.split('/').pop(), dados: deCampos(d.fields), updateTime: d.updateTime, createTime: d.createTime };
}

// ---------------------------------------------------------------- cliente

export class Firestore {
  /**
   * @param {string} base  URL até .../databases/(default)/documents
   * @param {() => Promise<string|null>} obterToken  ID token do usuário (ou null: sem login)
   */
  constructor(base, obterToken) {
    this.base = base;
    this.obterToken = obterToken;
    this.raizNome = base.replace(/^https?:\/\/[^/]+\/v1\//, ''); // projects/.../documents
  }

  nome(caminho) {
    return `${this.raizNome}/${caminho}`;
  }

  async #pedir(url, o = {}) {
    const token = await this.obterToken();
    try {
      return await pedir(url, { ...o, token: token || undefined });
    } catch (e) {
      throw traduzir(e);
    }
  }

  /** Documento ou null. */
  async ler(caminho) {
    try {
      return doc(await this.#pedir(`${this.base}/${caminho}`));
    } catch (e) {
      if (e.codigo === 'NAO_ENCONTRADO') return null;
      throw e;
    }
  }

  /**
   * Grava várias alterações de uma vez (tudo ou nada).
   * Cada escrita: { atualizar: caminho, campos, mascara?, precondicao?: {updateTime}|{existe:boolean}, horaServidor?: [campo] }
   *            ou { apagar: caminho, precondicao? }
   */
  async gravar(escritas) {
    const writes = escritas.map((w) => {
      const r = {};
      if (w.apagar) r.delete = this.nome(w.apagar);
      else {
        r.update = { name: this.nome(w.atualizar), fields: paraCampos(w.campos) };
        if (w.mascara) r.updateMask = { fieldPaths: w.mascara };
        if (w.horaServidor?.length) r.updateTransforms = w.horaServidor.map((c) => ({ fieldPath: c, setToServerValue: 'REQUEST_TIME' }));
      }
      if (w.precondicao?.updateTime) r.currentDocument = { updateTime: w.precondicao.updateTime };
      else if (w.precondicao && 'existe' in w.precondicao) r.currentDocument = { exists: w.precondicao.existe };
      return r;
    });
    const r = await this.#pedir(`${this.base}:commit`, { metodo: 'POST', corpo: { writes } });
    return { commitTime: r?.commitTime, resultados: (r?.writeResults || []).map((x) => x.updateTime) };
  }

  /** Consulta simples numa coleção (filtros de igualdade / array-contains). */
  async consultar(colecao, filtros, { pai = '', limite = 100 } = {}) {
    const onde = filtros.map(([campo, op, valor]) => ({ fieldFilter: { field: { fieldPath: campo }, op, value: paraValor(valor) } }));
    const structuredQuery = {
      from: [{ collectionId: colecao }],
      ...(onde.length ? { where: onde.length === 1 ? onde[0] : { compositeFilter: { op: 'AND', filters: onde } } } : {}),
      limit: limite,
    };
    const url = `${this.base}${pai ? `/${pai}` : ''}:runQuery`;
    const r = await this.#pedir(url, { metodo: 'POST', corpo: { structuredQuery } });
    return (r || []).map((x) => doc(x.document)).filter(Boolean);
  }

  /** Lista os documentos de uma (sub)coleção. */
  async listar(caminhoColecao, { limite = 100 } = {}) {
    const r = await this.#pedir(`${this.base}/${caminhoColecao}?pageSize=${limite}`);
    return (r?.documents || []).map(doc);
  }

  /** Lista todos os documentos de uma (sub)coleção, página por página. */
  async listarTudo(caminhoColecao) {
    const todos = [];
    let pagina = '';
    do {
      const r = await this.#pedir(`${this.base}/${caminhoColecao}?pageSize=300${pagina && `&pageToken=${encodeURIComponent(pagina)}`}`);
      todos.push(...(r?.documents || []).map(doc));
      pagina = r?.nextPageToken || '';
    } while (pagina);
    return todos;
  }
}

function traduzir(e) {
  if (!(e instanceof ErroNuvem) || e.offline) return e;
  const c = e.codigo;
  if (e.status === 404 || c === 'NOT_FOUND') return new ErroNuvem('Não encontrado na nuvem.', { status: 404, codigo: 'NAO_ENCONTRADO' });
  if (c === 'FAILED_PRECONDITION' || c === 'ABORTED' || c === 'ALREADY_EXISTS') {
    return new ErroNuvem('Outra pessoa salvou uma versão mais nova na nuvem.', { status: 409, codigo: 'CONFLITO' });
  }
  if (e.status === 403 || c === 'PERMISSION_DENIED') return new ErroNuvem('A nuvem recusou o acesso (permissão).', { status: 403, codigo: 'SEM_PERMISSAO' });
  if (e.status === 401 || c === 'UNAUTHENTICATED') return new ErroNuvem('Sessão da conta expirada. Entre de novo.', { status: 401, codigo: 'SEM_LOGIN' });
  if (e.status === 429 || c === 'RESOURCE_EXHAUSTED') {
    return new ErroNuvem('O limite diário gratuito da nuvem foi atingido. A sincronização volta amanhã; o Rol continua funcionando.', { status: 429, codigo: 'COTA' });
  }
  return e;
}
