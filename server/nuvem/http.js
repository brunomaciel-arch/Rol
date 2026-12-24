// Pedidos HTTP da nuvem: JSON, tempo-limite, e erros traduzidos para o português.

export class ErroNuvem extends Error {
  constructor(mensagem, { status = 0, codigo = 'FALHA', offline = false } = {}) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.offline = offline;
  }
}

const SEM_REDE = 'Sem conexão com a nuvem agora. O Rol continua funcionando e envia as alterações quando a internet voltar.';

/**
 * @param {string} url
 * @param {{ metodo?: string, corpo?: unknown, form?: Record<string,string>, token?: string, tempo?: number }} o
 */
export async function pedir(url, { metodo = 'GET', corpo, form, token, tempo = 20000 } = {}) {
  const cabecalhos = {};
  let body;
  if (form) {
    cabecalhos['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(form).toString();
  } else if (corpo !== undefined) {
    cabecalhos['content-type'] = 'application/json';
    body = JSON.stringify(corpo);
  }
  if (token) cabecalhos.authorization = `Bearer ${token}`;
  let r;
  // Envios grandes ganham tempo proporcional (conta com pelo menos ~50 KB/s de internet).
  const limite = tempo + Math.round((body?.length ?? 0) / 50);
  try {
    r = await fetch(url, { method: metodo, headers: cabecalhos, body, signal: AbortSignal.timeout(limite) });
  } catch (e) {
    throw new ErroNuvem(SEM_REDE, { codigo: 'OFFLINE', offline: true, causa: e });
  }
  const texto = await r.text();
  let dados = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = texto;
  }
  if (!r.ok) {
    const e = Array.isArray(dados) ? dados[0]?.error : dados?.error;
    const msg = typeof e === 'string' ? e : e?.message || `Erro ${r.status}`;
    const status = typeof e === 'object' ? e?.status : null;
    throw new ErroNuvem(msg, { status: r.status, codigo: status || String(msg).split(/[ :]/)[0] || 'FALHA' });
  }
  return dados;
}
