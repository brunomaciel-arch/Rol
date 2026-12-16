// Sincronização das igrejas com a nuvem.
//
// • O arquivo da igreja continua sendo o deste computador: o Rol funciona sem internet.
// • Depois de uma alteração, espera 18 s sem novas alterações (no máximo 2 min de edição
//   contínua) e envia a versão nova — já cifrada com a senha da igreja.
// • Cada envio diz de qual versão da nuvem partiu. Se outra pessoa enviou antes, nada é
//   sobrescrito: o Rol avisa e pergunta qual versão manter (a outra fica guardada em backup).
// • Enquanto a igreja está aberta: confere a nuvem a cada minuto, mostra quem mais está com a
//   igreja aberta (e em que área) e busca os cadastros recebidos pelo formulário online.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  perfil, db, persistir, arquivoCifradoDe, aplicarArquivoCifrado, gravarArquivoCifrado, desativarPerfil, idLivre, carimbo, erro,
  aoFecharIgreja, DIR_BACKUPS,
} from '../db.js';
import { importarEnvelope } from '../rotas/cadastros.js';
import { lerConfig } from './config.js';
import { registrarErro } from '../registro.js';

export const TEMPOS_PADRAO = {
  espera: 18_000, // espera depois da última alteração
  esperaMax: 120_000, // edição contínua: envia no máximo a cada 2 min
  verificar: 60_000,
  presenca: 120_000,
  cadastros: 5 * 60_000,
  abrir: 6_000, // tempo máximo esperando a nuvem ao abrir a igreja
};

const IGNORAR = [/^\/sistema\/perfis/, /^\/nuvem\//, /^\/areas\/[^/]+\/(abrir|fechar)$/];
const AREA = /^[a-z][a-z0-9-]{0,29}$/;
const MANTER_COPIAS = 5;

export const hash = (b) => crypto.createHash('sha256').update(b).digest('hex');
const agoraISO = () => new Date().toISOString();

export function criarSincronia({ conta, armazem, dir, aoMudar = () => {}, tempos = {} }) {
  const T = { ...TEMPOS_PADRAO, ...tempos };
  const arqVinculos = path.join(dir, 'vinculos.json');
  const arqDispositivo = path.join(dir, 'dispositivo.json');

  // ------------------------------------------------ estado guardado (sem dados de membros)
  const lerJson = (arq, padrao) => {
    try {
      return JSON.parse(fs.readFileSync(arq, 'utf8'));
    } catch {
      return padrao;
    }
  };
  /** localId → { gid, uid, versao, updateTime, partes, sha256, pendente, papel, nome, formulario, removida } */
  const vinculos = lerJson(arqVinculos, {});
  let dispositivo = lerJson(arqDispositivo, null);
  if (!dispositivo?.id) {
    dispositivo = { id: crypto.randomBytes(9).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x') };
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(arqDispositivo, JSON.stringify(dispositivo));
    } catch {
      /* sem disco: identificador só desta sessão */
    }
  }
  const nomeDispositivo = () => (os.hostname() || 'computador').slice(0, 40);

  function salvar() {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${arqVinculos}.tmp`, JSON.stringify(vinculos, null, 1));
      fs.renameSync(`${arqVinculos}.tmp`, arqVinculos);
    } catch (e) {
      registrarErro('Nuvem: gravar vínculos', e);
    }
  }

  // ------------------------------------------------ estado da sessão
  const st = {
    enviando: false,
    reenviar: false,
    timerEnvio: null,
    proximoEnvio: null,
    primeiraAlteracao: null,
    tentativas: 0,
    erro: null,
    offline: false,
    conflito: null,
    remotoNovo: null,
    presenca: [],
    area: null,
    timerArea: null,
    ultimaVerificacao: null,
    intervalos: [],
    promessa: null,
    aplicando: false,
    recebidos: 0,
  };

  const usuario = () => conta.atual();
  const minha = (v) => !!v && v.uid === usuario()?.uid;
  const vinculoAtual = () => {
    const id = perfil();
    const v = id && vinculos[id];
    return minha(v) && !v.removida ? { id, v } : null;
  };
  const sid = () => `${usuario()?.uid}_${dispositivo.id}`;

  let emissao = null;
  function emitir() {
    clearTimeout(emissao);
    emissao = setTimeout(() => {
      try {
        aoMudar(estado());
      } catch {
        /* a janela pode ter fechado */
      }
    }, 80);
    emissao.unref?.();
  }

  function tratarErro(e, contexto) {
    if (e?.offline) {
      st.offline = true;
      st.tentativas += 1;
      if (vinculoAtual()?.v.pendente) agendarEnvio(Math.min(30_000 * 2 ** (st.tentativas - 1), 300_000));
    } else if (e?.codigo === 'SEM_LOGIN') {
      st.erro = 'A sessão da conta expirou. Entre na conta de novo para continuar sincronizando.';
    } else if (e?.codigo === 'REMOVIDA') {
      const a = vinculoAtual();
      if (a) a.v.removida = true;
      salvar();
      st.erro = 'Esta igreja foi apagada da nuvem por quem a criou. Os dados continuam neste computador.';
    } else if (e?.codigo === 'SEM_PERMISSAO') {
      st.erro = 'Esta conta não tem mais acesso a esta igreja na nuvem.';
    } else {
      st.erro = e?.message || 'Falha na sincronização.';
      if (e?.codigo === 'COTA') agendarEnvio(30 * 60_000);
      registrarErro(`Nuvem: ${contexto}`, { message: String(e?.message || e).slice(0, 300), stack: '' });
    }
    emitir();
  }

  const ok = () => {
    st.offline = false;
    st.tentativas = 0;
    st.erro = null;
  };

  // ------------------------------------------------ envio
  function agendarEnvio(espera = null) {
    clearTimeout(st.timerEnvio);
    const agora = Date.now();
    const limite = st.primeiraAlteracao ? st.primeiraAlteracao + T.esperaMax - agora : T.espera;
    const ms = Math.max(0, espera ?? Math.min(T.espera, limite));
    st.proximoEnvio = agora + ms;
    st.timerEnvio = setTimeout(() => {
      st.timerEnvio = null;
      st.proximoEnvio = null;
      st.promessa = enviar(perfil()).finally(() => (st.promessa = null));
    }, ms);
    st.timerEnvio.unref?.();
    emitir();
  }

  async function enviar(localId) {
    const v = localId && vinculos[localId];
    const u = usuario();
    if (!v || !minha(v) || v.removida || !u?.verificado) return;
    if (st.enviando) {
      st.reenviar = true;
      return;
    }
    st.enviando = true;
    emitir();
    try {
      const bytes = arquivoCifradoDe(localId);
      if (!bytes) return;
      const sha = hash(bytes);
      if (sha === v.sha256) {
        v.pendente = false;
        salvar();
        return;
      }
      let base = { versao: v.versao, updateTime: v.updateTime, partes: v.partes };
      for (let tentativa = 0; tentativa < 3; tentativa++) {
        try {
          const r = await armazem.enviar({ gid: v.gid, base, bytes, sha256: sha, uid: u.uid, dispositivo: nomeDispositivo() });
          Object.assign(v, { versao: r.versao, updateTime: r.updateTime, partes: r.partes, sha256: sha, pendente: false, ultimoEnvio: agoraISO() });
          if (localId === perfil()) {
            ok();
            st.conflito = null;
            st.primeiraAlteracao = null;
          }
          salvar();
          return;
        } catch (e) {
          if (e.codigo !== 'CONFLITO') throw e;
          const remoto = await armazem.ler(v.gid);
          if (!remoto) throw Object.assign(new Error('removida'), { codigo: 'REMOVIDA' });
          if (remoto.versao === v.versao) {
            // Só os dados de acesso mudaram (ex.: um convite): continua da mesma versão.
            base = { versao: remoto.versao, updateTime: remoto.updateTime, partes: remoto.partes };
            v.updateTime = remoto.updateTime;
            continue;
          }
          st.conflito = { versao: remoto.versao, por: remoto.atualizado_por, em: remoto.atualizado_em, uid: remoto.atualizado_uid };
          return;
        }
      }
    } catch (e) {
      tratarErro(e, 'enviar');
    } finally {
      st.enviando = false;
      emitir();
      if (st.reenviar) {
        st.reenviar = false;
        agendarEnvio();
      }
    }
  }

  // ------------------------------------------------ conferir a nuvem
  async function verificar({ automatico = false } = {}) {
    const a = vinculoAtual();
    if (!a || !usuario()?.verificado) return;
    const { id, v } = a;
    try {
      const remoto = await armazem.ler(v.gid);
      st.ultimaVerificacao = agoraISO();
      ok();
      if (!remoto) throw Object.assign(new Error('removida'), { codigo: 'REMOVIDA' });
      v.papel = remoto.membros?.[usuario().uid]?.papel ?? null;
      if (!v.papel) throw Object.assign(new Error('sem acesso'), { codigo: 'SEM_PERMISSAO' });
      if (remoto.versao > v.versao) {
        const info = { versao: remoto.versao, por: remoto.atualizado_por, em: remoto.atualizado_em, uid: remoto.atualizado_uid };
        if (v.pendente) st.conflito = info;
        else if (automatico) await aplicarRemoto(id);
        else st.remotoNovo = info;
      } else if (remoto.versao === v.versao) {
        v.updateTime = remoto.updateTime;
        v.partes = remoto.partes;
      }
      salvar();
      try {
        const agora = Date.now();
        st.presenca = (await armazem.listarPresenca(v.gid))
          .filter((p) => p.id !== sid() && Date.parse(p.ate) > agora)
          .map((p) => ({ nome: p.nome, dispositivo: p.dispositivo, area: p.area, eu: p.uid === usuario().uid }));
      } catch {
        st.presenca = [];
      }
    } catch (e) {
      tratarErro(e, 'conferir');
    } finally {
      emitir();
    }
  }

  function guardarCopiaLocal(id) {
    const local = arquivoCifradoDe(id);
    if (!local) return;
    try {
      fs.writeFileSync(path.join(DIR_BACKUPS, `${id}__antes-da-nuvem__${carimbo()}.sipb`), local);
      const copias = fs.readdirSync(DIR_BACKUPS).filter((f) => f.startsWith(`${id}__antes-da-nuvem__`)).sort();
      for (const f of copias.slice(0, Math.max(0, copias.length - MANTER_COPIAS))) fs.rmSync(path.join(DIR_BACKUPS, f), { force: true });
    } catch (e) {
      registrarErro('Nuvem: cópia antes de baixar', e);
    }
  }

  /** Baixa a versão da nuvem e a coloca no lugar da deste computador (que vira cópia de segurança). */
  async function aplicarRemoto(localId = perfil()) {
    const v = vinculos[localId];
    if (!minha(v)) throw erro(409, 'Esta igreja não está ligada à sua conta na nuvem.');
    const { bytes, meta } = await armazem.baixar(v.gid, hash);
    guardarCopiaLocal(localId);
    let precisaSenha = false;
    st.aplicando = true;
    try {
      if (perfil() === localId) {
        if (!aplicarArquivoCifrado(bytes)) {
          // A senha da igreja foi trocada em outro computador: é preciso abrir de novo.
          desativarPerfil();
          gravarArquivoCifrado(localId, bytes, { nome: meta.nome });
          precisaSenha = true;
        }
      } else {
        gravarArquivoCifrado(localId, bytes, { nome: meta.nome });
      }
    } finally {
      st.aplicando = false;
    }
    Object.assign(v, { versao: meta.versao, updateTime: meta.updateTime, partes: meta.partes, sha256: meta.sha256, pendente: false, nome: meta.nome });
    salvar();
    st.remotoNovo = null;
    st.conflito = null;
    emitir();
    return { precisaSenha, versao: meta.versao };
  }

  // ------------------------------------------------ presença e caixa de entrada
  async function marcarPresenca() {
    const a = vinculoAtual();
    const u = usuario();
    if (!a || !u?.verificado) return;
    try {
      await armazem.marcarPresenca(a.v.gid, sid(), { uid: u.uid, nome: (u.nome || u.email.split('@')[0]).slice(0, 60), dispositivo: nomeDispositivo(), area: st.area || 'painel' });
    } catch (e) {
      if (!e.offline && e.codigo !== 'SEM_PERMISSAO') registrarErro('Nuvem: presença', { message: String(e.message).slice(0, 200), stack: '' });
    }
  }

  async function buscarCadastros() {
    const a = vinculoAtual();
    if (!a || !usuario()?.verificado || !a.v.formulario) return 0;
    let novos = 0;
    try {
      const lista = await armazem.listarCadastros(a.v.gid);
      for (const { id, envelope } of lista) {
        if (perfil() !== a.id) break; // a igreja foi fechada no meio
        try {
          const r = importarEnvelope(Buffer.from(JSON.stringify(envelope)));
          if (!r.duplicado) novos++;
        } catch (e) {
          if (!(e.status >= 400 && e.status < 500)) throw e; // inválido ou de outra igreja: descarta
        }
        await armazem.apagarCadastro(a.v.gid, id);
      }
      if (novos) {
        persistir();
        alterado(a.id, '/cadastros/nuvem');
        st.recebidos += novos;
      }
    } catch (e) {
      tratarErro(e, 'caixa de entrada');
    }
    emitir();
    return novos;
  }

  async function publicarFormulario(aberto) {
    const a = vinculoAtual();
    if (!a) throw erro(409, 'Ligue a igreja à nuvem primeiro.');
    const meta = (k) => db().prepare('SELECT valor FROM meta WHERE chave = ?').get(k)?.valor ?? null;
    const nome = db().prepare('SELECT nome FROM igreja WHERE id = 1').get()?.nome ?? a.v.nome;
    await armazem.publicarFormulario(a.v.gid, { nome, chave: meta('form_chave_publica'), impressao: meta('form_impressao'), aberto });
    a.v.formulario = !!aberto;
    salvar();
    emitir();
  }

  // ------------------------------------------------ sessão da igreja aberta
  function pararSessao() {
    for (const i of st.intervalos) clearInterval(i);
    st.intervalos = [];
    clearTimeout(st.timerArea);
  }

  async function aoAbrir(localId) {
    pararSessao();
    Object.assign(st, { conflito: null, remotoNovo: null, presenca: [], erro: null, recebidos: 0, area: null, primeiraAlteracao: null });
    const a = vinculoAtual();
    if (!a || a.id !== localId || !usuario()?.verificado) {
      emitir();
      return;
    }
    // Confere a nuvem antes de começar (versão mais nova de outro computador entra já);
    // sem internet, não espera mais que alguns segundos.
    await Promise.race([verificar({ automatico: true }), new Promise((r) => setTimeout(r, T.abrir).unref?.())]);
    if (a.v.pendente && !st.conflito) agendarEnvio(2000);
    const repetir = (fn, ms) => {
      const i = setInterval(fn, ms);
      i.unref?.();
      st.intervalos.push(i);
    };
    repetir(() => verificar(), T.verificar);
    repetir(() => marcarPresenca(), T.presenca);
    repetir(() => buscarCadastros(), T.cadastros);
    marcarPresenca();
    setTimeout(() => buscarCadastros(), 3000).unref?.();
    emitir();
  }

  function aoFechar(localId) {
    pararSessao();
    const v = vinculos[localId];
    if (minha(v)) {
      const gid = v.gid;
      const id = sid();
      armazem.removerPresenca(gid, id).catch(() => null);
      if (v.pendente) {
        clearTimeout(st.timerEnvio);
        st.timerEnvio = null;
        st.promessa = enviar(localId).finally(() => (st.promessa = null));
      }
    }
    Object.assign(st, { conflito: null, remotoNovo: null, presenca: [], recebidos: 0 });
    emitir();
  }

  let ativa = true;
  aoFecharIgreja((id) => {
    if (ativa && !st.aplicando && id) aoFechar(id);
  });

  // ------------------------------------------------ alterações
  function alterado(localId, url = '') {
    if (!ativa || !localId || IGNORAR.some((r) => r.test(url))) return;
    const v = vinculos[localId];
    if (!minha(v) || v.removida) return;
    if (!v.pendente) {
      v.pendente = true;
      salvar();
    }
    if (!st.primeiraAlteracao) st.primeiraAlteracao = Date.now();
    if (st.conflito) {
      emitir();
      return; // não envia por cima: espera a decisão sobre o conflito
    }
    agendarEnvio();
  }

  // ------------------------------------------------ consulta
  function estado() {
    const cfg = lerConfig();
    const c = conta.estado();
    const id = perfil();
    const v = id && vinculos[id];
    return {
      configurada: cfg.ativo,
      google: c.google,
      conta: c.conta,
      sessaoGuardada: c.sessaoGuardada,
      igreja: id
        ? {
            id,
            vinculada: minha(v) && !v.removida,
            gid: minha(v) ? v.gid : null,
            outraConta: !!v && !minha(v),
            removida: !!v?.removida,
            papel: minha(v) ? v.papel : null,
            versao: minha(v) ? v.versao : null,
            pendente: !!(minha(v) && v.pendente),
            enviando: st.enviando,
            ultimoEnvio: minha(v) ? v.ultimoEnvio ?? null : null,
            proximoEnvio: st.proximoEnvio,
            ultimaVerificacao: st.ultimaVerificacao,
            offline: st.offline,
            erro: st.erro,
            conflito: st.conflito,
            remotoNovo: st.remotoNovo,
            presenca: st.presenca,
            formulario: minha(v) ? { aberto: !!v.formulario, link: cfg.formularioUrl ? `${cfg.formularioUrl}#${v.gid}` : null } : null,
            recebidos: st.recebidos,
          }
        : null,
    };
  }

  function exigirConta() {
    const u = usuario();
    if (!u) throw erro(401, 'Entre na conta da nuvem primeiro.', { codigo: 'SEM_LOGIN' });
    if (!u.verificado) throw erro(403, 'Confirme o seu e-mail (pelo link que enviamos) antes de usar a nuvem.', { codigo: 'NAO_VERIFICADO' });
    return u;
  }

  function exigirVinculo() {
    const a = vinculoAtual();
    if (!a) throw erro(409, 'Esta igreja não está ligada à nuvem nesta conta.');
    return a;
  }

  return {
    estado,
    alterado,
    aoAbrir,
    verificar,
    aplicarRemoto,

    /** Vínculos das igrejas deste computador (para a tela inicial). */
    vinculosLocais() {
      const u = usuario();
      return Object.fromEntries(Object.entries(vinculos).map(([id, v]) => [id, { gid: v.gid, pendente: !!v.pendente, minha: !!u && v.uid === u.uid, removida: !!v.removida }]));
    },

    async enviarAgora() {
      const a = exigirVinculo();
      exigirConta();
      clearTimeout(st.timerEnvio);
      st.timerEnvio = null;
      st.proximoEnvio = null;
      if (!a.v.pendente) a.v.sha256 = null; // força conferir com o arquivo
      a.v.pendente = true;
      await enviar(a.id);
      await verificar();
      return estado();
    },

    async resolverConflito(escolha) {
      const a = exigirVinculo();
      const u = exigirConta();
      if (escolha === 'nuvem') return aplicarRemoto(a.id);
      if (escolha !== 'minha') throw erro(400, 'Escolha qual versão manter.');
      const remoto = await armazem.ler(a.v.gid);
      if (!remoto) throw erro(404, 'Esta igreja não está mais na nuvem.');
      // Guarda a versão da nuvem como cópia de segurança antes de substituí-la.
      try {
        const { bytes } = await armazem.baixar(a.v.gid, hash);
        fs.writeFileSync(path.join(DIR_BACKUPS, `${a.id}__nuvem-substituida__${carimbo()}.sipb`), bytes);
      } catch (e) {
        registrarErro('Nuvem: cópia da versão substituída', e);
      }
      Object.assign(a.v, { versao: remoto.versao, updateTime: remoto.updateTime, partes: remoto.partes, sha256: null, pendente: true });
      st.conflito = null;
      salvar();
      void u;
      await enviar(a.id);
      return estado();
    },

    async ligar({ formulario = true } = {}) {
      const u = exigirConta();
      const id = perfil();
      if (!id) throw erro(409, 'Abra a igreja primeiro.');
      if (minha(vinculos[id]) && !vinculos[id].removida) throw erro(409, 'Esta igreja já está ligada à nuvem.');
      const bytes = arquivoCifradoDe(id);
      const sha = hash(bytes);
      const nome = db().prepare('SELECT nome FROM igreja WHERE id = 1').get()?.nome ?? id;
      const gid = crypto.randomBytes(16).toString('base64url').replace(/[^A-Za-z0-9]/g, '').slice(0, 20).padEnd(20, '0');
      const r = await armazem.criar({ gid, nome, uid: u.uid, email: u.email, bytes, sha256: sha, dispositivo: nomeDispositivo() });
      vinculos[id] = { gid, uid: u.uid, versao: r.versao, updateTime: r.updateTime, partes: r.partes, sha256: sha, pendente: false, papel: 'dono', nome, formulario: false, desde: agoraISO() };
      salvar();
      if (formulario) await publicarFormulario(true).catch((e) => tratarErro(e, 'formulário'));
      await aoAbrir(id);
      return estado();
    },

    async desligar({ apagar = false } = {}) {
      const u = exigirConta();
      const { id, v } = exigirVinculo();
      if (apagar) {
        if (v.papel === 'dono') await armazem.apagar(v.gid);
        else await armazem.removerMembro(v.gid, u.uid);
      }
      pararSessao();
      armazem.removerPresenca(v.gid, sid()).catch(() => null);
      delete vinculos[id];
      salvar();
      Object.assign(st, { conflito: null, remotoNovo: null, presenca: [], erro: null });
      emitir();
      return estado();
    },

    async listarNuvem() {
      const u = exigirConta();
      const [minhas, convites] = await Promise.all([armazem.minhasIgrejas(u.uid), armazem.convites(u.email)]);
      const locais = Object.fromEntries(Object.entries(vinculos).filter(([, v]) => v.uid === u.uid && !v.removida).map(([id, v]) => [v.gid, id]));
      return {
        igrejas: minhas.map((m) => ({
          gid: m.gid, nome: m.nome, papel: m.membros?.[u.uid]?.papel ?? null, versao: m.versao, tamanho: m.tamanho,
          atualizado_em: m.atualizado_em, atualizado_por: m.atualizado_por, local: locais[m.gid] ?? null,
        })),
        convites,
      };
    },

    async baixarIgreja(gid) {
      const u = exigirConta();
      if (Object.values(vinculos).some((v) => v.gid === gid && v.uid === u.uid && !v.removida)) throw erro(409, 'Esta igreja já está neste computador.');
      const { bytes, meta } = await armazem.baixar(gid, hash);
      const id = idLivre(meta.nome || 'igreja');
      gravarArquivoCifrado(id, bytes, { nome: meta.nome });
      vinculos[id] = {
        gid, uid: u.uid, versao: meta.versao, updateTime: meta.updateTime, partes: meta.partes, sha256: meta.sha256, pendente: false,
        papel: meta.membros?.[u.uid]?.papel ?? 'editor', nome: meta.nome, formulario: false, desde: agoraISO(),
      };
      // O formulário online já publicado continua valendo: descobre se está aberto.
      try {
        vinculos[id].formulario = !!(await armazem.lerFormulario(gid))?.aberto;
      } catch {
        /* sem formulário */
      }
      salvar();
      return { id, nome: meta.nome };
    },

    async aceitarConvite(gid) {
      const u = exigirConta();
      await armazem.aceitarConvite(gid, u.uid, u.email);
      return { ok: true };
    },

    async recusarConvite(gid) {
      const u = exigirConta();
      await armazem.cancelarConvite(gid, u.email);
      return { ok: true };
    },

    async pessoas() {
      exigirConta();
      const { v } = exigirVinculo();
      const remoto = await armazem.ler(v.gid);
      if (!remoto) throw erro(404, 'Esta igreja não está mais na nuvem.');
      return {
        papel: remoto.membros?.[usuario().uid]?.papel ?? null,
        membros: Object.entries(remoto.membros || {}).map(([uid, m]) => ({ uid, email: m.email, papel: m.papel, eu: uid === usuario().uid })),
        convites: remoto.convites || [],
      };
    },

    async convidar(email) {
      exigirConta();
      const { v } = exigirVinculo();
      const e = String(email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw erro(400, 'E-mail inválido.');
      await armazem.convidar(v.gid, e);
      return this.pessoas();
    },

    async cancelarConvite(email) {
      exigirConta();
      const { v } = exigirVinculo();
      await armazem.cancelarConvite(v.gid, String(email || '').toLowerCase());
      return this.pessoas();
    },

    async removerAcesso(uid) {
      exigirConta();
      const { v } = exigirVinculo();
      await armazem.removerMembro(v.gid, String(uid));
      return this.pessoas();
    },

    definirArea(area) {
      if (typeof area !== 'string' || !AREA.test(area) || area === st.area) return;
      st.area = area;
      clearTimeout(st.timerArea);
      st.timerArea = setTimeout(() => marcarPresenca(), 3000);
      st.timerArea.unref?.();
    },

    publicarFormulario,
    buscarCadastros,

    /** Ao sair do aplicativo: termina o envio pendente (até alguns segundos) e sai da presença. */
    async encerrar(limiteMs = 10_000) {
      pararSessao();
      const id = perfil();
      const v = id && vinculos[id];
      const tarefas = [];
      if (minha(v)) {
        clearTimeout(st.timerEnvio);
        if (v.pendente) tarefas.push(enviar(id));
        tarefas.push(armazem.removerPresenca(v.gid, sid()).catch(() => null));
      }
      if (st.promessa) tarefas.push(st.promessa);
      await Promise.race([Promise.allSettled(tarefas), new Promise((r) => setTimeout(r, limiteMs))]);
    },

    /** Substituída por outra configuração: para tudo. */
    desativar() {
      ativa = false;
      pararSessao();
      clearTimeout(st.timerEnvio);
    },

    /** Só para testes. */
    _st: st,
    _vinculos: vinculos,
  };
}
