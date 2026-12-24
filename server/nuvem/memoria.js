// Armazém em memória, com o mesmo comportamento do armazém do Firestore (versões, conflito,
// convites). Usado só nos testes automáticos da sincronização.

import { ErroNuvem } from './http.js';
import { fatiar } from './armazem.js';
import { lerConfig } from './config.js';

export function criarArmazemMemoria() {
  const igrejas = new Map();
  const formularios = new Map();
  const anexos = new Map(); // gid → Map(arquivo → { bytes, sha256, completo, criado_em })
  const anexosDe = (gid) => anexos.get(gid) ?? anexos.set(gid, new Map()).get(gid);
  let relogio = 0;
  const tempo = () => `2030-01-01T00:00:${String(++relogio).padStart(6, '0')}Z`;
  const conflito = () => new ErroNuvem('Outra pessoa salvou uma versão mais nova na nuvem.', { status: 409, codigo: 'CONFLITO' });
  let offline = false;
  const rede = () => {
    if (offline) throw new ErroNuvem('Sem conexão', { codigo: 'OFFLINE', offline: true });
  };
  const resumo = (gid, d) => {
    const { bytes: _b, cadastros: _c, presenca: _p, ...r } = d;
    return { gid, ...structuredClone(r) };
  };

  const api = {
    _igrejas: igrejas,
    _anexos: anexosDe,
    baixados: 0,
    _offline(v) {
      offline = v;
    },
    _cadastrar(gid, id, envelope) {
      igrejas.get(gid).cadastros.set(id, envelope);
    },
    async minhasIgrejas(uid) {
      rede();
      return [...igrejas.entries()].filter(([, d]) => d.membros[uid]).map(([g, d]) => resumo(g, d));
    },
    async convites(email) {
      rede();
      return [...igrejas.entries()].filter(([, d]) => d.convites.includes(email)).map(([g, d]) => ({ gid: g, nome: d.nome, dono_email: d.membros[d.dono]?.email }));
    },
    async ler(gid) {
      rede();
      const d = igrejas.get(gid);
      return d ? resumo(gid, d) : null;
    },
    async criar({ gid, nome, uid, email, bytes, sha256, dispositivo }) {
      rede();
      if (igrejas.has(gid)) throw conflito();
      const partes = fatiar(bytes).length;
      const updateTime = tempo();
      igrejas.set(gid, {
        nome, dono: uid, membros: { [uid]: { papel: 'dono', email } }, convites: [], versao: 1, tamanho: bytes.length, sha256, partes,
        atualizado_por: dispositivo, atualizado_uid: uid, atualizado_em: updateTime, updateTime, bytes: Buffer.from(bytes), cadastros: new Map(), presenca: new Map(),
      });
      return { versao: 1, updateTime, partes };
    },
    async enviar({ gid, base, bytes, sha256, uid, dispositivo }) {
      rede();
      const d = igrejas.get(gid);
      if (!d) throw new ErroNuvem('Esta igreja não está mais na nuvem.', { status: 404, codigo: 'REMOVIDA' });
      if (!d.membros[uid]) throw new ErroNuvem('sem permissão', { status: 403, codigo: 'SEM_PERMISSAO' });
      if (d.updateTime !== base.updateTime) throw conflito();
      const partes = fatiar(bytes).length;
      Object.assign(d, { versao: d.versao + 1, tamanho: bytes.length, sha256, partes, atualizado_por: dispositivo, atualizado_uid: uid, bytes: Buffer.from(bytes) });
      d.updateTime = d.atualizado_em = tempo();
      return { versao: d.versao, updateTime: d.updateTime, partes };
    },
    async baixar(gid, conferirSha) {
      rede();
      const d = igrejas.get(gid);
      if (!d) throw new ErroNuvem('Esta igreja não está mais na nuvem.', { status: 404, codigo: 'REMOVIDA' });
      if (conferirSha(d.bytes) !== d.sha256) throw new ErroNuvem('incompleto', { codigo: 'INCOMPLETO' });
      return { bytes: Buffer.from(d.bytes), meta: resumo(gid, d) };
    },
    async convidar(gid, email) {
      rede();
      const d = igrejas.get(gid);
      if (!d.convites.includes(email)) d.convites.push(email);
      d.updateTime = tempo();
    },
    async cancelarConvite(gid, email) {
      const d = igrejas.get(gid);
      d.convites = d.convites.filter((e) => e !== email);
      d.updateTime = tempo();
    },
    async aceitarConvite(gid, uid, email) {
      rede();
      const d = igrejas.get(gid);
      if (!d.convites.includes(email)) throw new ErroNuvem('sem convite', { status: 403, codigo: 'SEM_PERMISSAO' });
      d.membros[uid] = { papel: 'editor', email };
      d.convites = d.convites.filter((e) => e !== email);
      d.updateTime = tempo();
    },
    async removerMembro(gid, uid) {
      const d = igrejas.get(gid);
      delete d.membros[uid];
      d.updateTime = tempo();
    },
    async apagar(gid) {
      igrejas.delete(gid);
      formularios.delete(gid);
      anexos.delete(gid);
    },
    async listarAnexos(gid) {
      rede();
      return [...anexosDe(gid)].map(([arquivo, a]) => ({ arquivo, tamanho: a.bytes.length, sha256: a.sha256, completo: a.completo, criado_em: a.criado_em }));
    },
    async enviarAnexo({ gid, arquivo, bytes, sha256 }) {
      rede();
      const usado = [...anexosDe(gid).values()].reduce((s, a) => s + a.bytes.length, 0);
      if (usado + bytes.length > lerConfig().anexosBytes) throw new ErroNuvem('sem permissão', { status: 403, codigo: 'SEM_PERMISSAO' });
      anexosDe(gid).set(arquivo, { bytes: Buffer.from(bytes), sha256, completo: true, criado_em: new Date().toISOString() });
    },
    async baixarAnexo(gid, arquivo, conferirSha) {
      rede();
      const a = anexosDe(gid).get(arquivo);
      if (a) api.baixados++;
      return a?.completo && conferirSha(a.bytes) === a.sha256 ? Buffer.from(a.bytes) : null;
    },
    async apagarAnexo(gid, arquivo) {
      rede();
      anexosDe(gid).delete(arquivo);
    },
    async publicarFormulario(gid, f) {
      rede();
      formularios.set(gid, { ...f });
    },
    async lerFormulario(gid) {
      return formularios.get(gid) ?? null;
    },
    async listarCadastros(gid) {
      rede();
      return [...igrejas.get(gid).cadastros.entries()].map(([id, envelope]) => ({ id, envelope }));
    },
    async apagarCadastro(gid, id) {
      igrejas.get(gid).cadastros.delete(id);
    },
    async marcarPresenca(gid, sid, dados) {
      rede();
      igrejas.get(gid)?.presenca.set(sid, { ...dados, ate: new Date(Date.now() + 300000).toISOString() });
    },
    async listarPresenca(gid) {
      rede();
      return [...(igrejas.get(gid)?.presenca.entries() ?? [])].map(([id, p]) => ({ id, ...p }));
    },
    async removerPresenca(gid, sid) {
      igrejas.get(gid)?.presenca.delete(sid);
    },
  };
  return api;
}
