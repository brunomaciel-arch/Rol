// Conta na nuvem (Firebase Authentication, pela API REST): e-mail e senha ou conta Google.
// Nunca anônima. A sessão (refresh token) fica guardada CIFRADA pelo sistema operacional
// (cofre do Electron); sem esse cofre, vale só enquanto o aplicativo estiver aberto.
//
// A conta dá acesso às igrejas NA NUVEM — mas cada igreja continua cifrada com a senha dela:
// entrar na conta não abre igreja nenhuma.

import fs from 'node:fs';
import path from 'node:path';
import { lerConfig } from './config.js';
import { pedir, ErroNuvem } from './http.js';
import { entrarComGoogle } from './google.js';

const MENSAGENS = {
  EMAIL_EXISTS: 'Já existe uma conta com este e-mail. Use "Entrar".',
  EMAIL_NOT_FOUND: 'E-mail ou senha incorretos.',
  INVALID_PASSWORD: 'E-mail ou senha incorretos.',
  INVALID_LOGIN_CREDENTIALS: 'E-mail ou senha incorretos.',
  INVALID_EMAIL: 'E-mail inválido.',
  MISSING_PASSWORD: 'Informe a senha.',
  WEAK_PASSWORD: 'Senha fraca: use pelo menos 8 caracteres.',
  USER_DISABLED: 'Esta conta foi desativada.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  OPERATION_NOT_ALLOWED: 'Este tipo de login não está ativado no Firebase do Rol (veja docs/FIREBASE.md).',
  TOKEN_EXPIRED: 'A sessão expirou. Entre de novo.',
  USER_NOT_FOUND: 'A conta não existe mais. Entre de novo.',
  INVALID_REFRESH_TOKEN: 'A sessão expirou. Entre de novo.',
  INVALID_IDP_RESPONSE: 'O Google não confirmou o login. Tente de novo (veja docs/FIREBASE.md se persistir).',
  CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'Por segurança, entre de novo.',
};

function traduzir(e) {
  if (!(e instanceof ErroNuvem) || e.offline) return e;
  const chave = Object.keys(MENSAGENS).find((k) => e.message.startsWith(k));
  return new ErroNuvem(chave ? MENSAGENS[chave] : `A conta não pôde ser acessada: ${e.message}`, { status: e.status || 400, codigo: chave || e.codigo });
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function criarConta({ dir, cofre = null, abrirNavegador = null }) {
  const arquivo = path.join(dir, 'conta.bin');
  /** { uid, email, nome, verificado, provedor, idToken, expira, refreshToken } */
  let s = null;

  const cfg = () => {
    const c = lerConfig();
    if (!c.ativo) throw new ErroNuvem('A nuvem ainda não foi configurada neste Rol.', { status: 503, codigo: 'SEM_CONFIG' });
    return c;
  };

  // ------------------------------------------------ sessão guardada
  function guardar() {
    if (!cofre?.disponivel() || !s) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const { uid, email, nome, verificado, provedor, refreshToken } = s;
      fs.writeFileSync(arquivo, cofre.cifrar(Buffer.from(JSON.stringify({ uid, email, nome, verificado, provedor, refreshToken }))));
    } catch {
      /* sem disco: a sessão vale só agora */
    }
  }

  function carregar() {
    if (s || !cofre?.disponivel() || !fs.existsSync(arquivo)) return;
    try {
      s = { ...JSON.parse(cofre.decifrar(fs.readFileSync(arquivo)).toString('utf8')), idToken: null, expira: 0 };
    } catch {
      s = null;
    }
  }

  function aplicarLogin(r, provedor) {
    s = {
      uid: r.localId,
      email: (r.email || '').toLowerCase(),
      nome: r.displayName || r.fullName || null,
      verificado: provedor === 'google' ? true : !!r.emailVerified,
      provedor,
      idToken: r.idToken,
      expira: Date.now() + (Number(r.expiresIn) || 3600) * 1000,
      refreshToken: r.refreshToken,
    };
    guardar();
  }

  async function chamar(metodo, corpo) {
    const c = cfg();
    try {
      return await pedir(`${c.urls.auth}/accounts:${metodo}?key=${encodeURIComponent(c.apiKey)}`, { metodo: 'POST', corpo });
    } catch (e) {
      throw traduzir(e);
    }
  }

  async function renovar() {
    const c = cfg();
    try {
      const r = await pedir(`${c.urls.token}/token?key=${encodeURIComponent(c.apiKey)}`, {
        metodo: 'POST',
        form: { grant_type: 'refresh_token', refresh_token: s.refreshToken },
      });
      s.idToken = r.id_token;
      s.refreshToken = r.refresh_token;
      s.expira = Date.now() + (Number(r.expires_in) || 3600) * 1000;
      // A verificação do e-mail vem dentro do token renovado.
      try {
        const claims = JSON.parse(Buffer.from(r.id_token.split('.')[1], 'base64url').toString('utf8'));
        s.verificado = s.provedor === 'google' || !!claims.email_verified;
      } catch {
        /* token sem corpo legível: mantém o que havia */
      }
      guardar();
    } catch (e) {
      const t = traduzir(e);
      if (!t.offline && (t.status === 400 || t.status === 401 || t.status === 403)) sairLocal();
      throw t;
    }
  }

  function sairLocal() {
    s = null;
    try {
      fs.rmSync(arquivo, { force: true });
    } catch {
      /* nada a apagar */
    }
  }

  return {
    estado() {
      carregar();
      const c = lerConfig();
      return { configurada: c.ativo, google: !!(c.googleClientId && c.googleClientSecret), conta: s ? { uid: s.uid, email: s.email, nome: s.nome, verificado: s.verificado, provedor: s.provedor } : null, sessaoGuardada: !!cofre?.disponivel() };
    },

    atual() {
      carregar();
      return s ? { uid: s.uid, email: s.email, nome: s.nome, verificado: s.verificado } : null;
    },

    /** ID token válido (renova se estiver para vencer). Null sem login. */
    async token() {
      carregar();
      if (!s) return null;
      if (!s.idToken || Date.now() > s.expira - 120000) await renovar();
      return s.idToken;
    },

    async criar(email, senha) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new ErroNuvem('E-mail inválido.', { status: 400 });
      if (String(senha || '').length < 8) throw new ErroNuvem('A senha da conta precisa ter pelo menos 8 caracteres.', { status: 400 });
      const r = await chamar('signUp', { email, password: senha, returnSecureToken: true });
      aplicarLogin(r, 'senha');
      await chamar('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: s.idToken }).catch(() => null);
      return this.estado();
    },

    async entrar(email, senha) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new ErroNuvem('E-mail inválido.', { status: 400 });
      const r = await chamar('signInWithPassword', { email, password: String(senha || ''), returnSecureToken: true });
      aplicarLogin(r, 'senha');
      if (!s.verificado) {
        const u = await chamar('lookup', { idToken: s.idToken }).catch(() => null);
        s.verificado = !!u?.users?.[0]?.emailVerified;
        guardar();
      }
      return this.estado();
    },

    async entrarGoogle() {
      const c = cfg();
      if (!c.googleClientId || !c.googleClientSecret) throw new ErroNuvem('O login com Google ainda não foi configurado neste Rol.', { status: 503, codigo: 'SEM_GOOGLE' });
      if (!abrirNavegador) throw new ErroNuvem('Não foi possível abrir o navegador.', { status: 500 });
      const idTokenGoogle = await entrarComGoogle({ clientId: c.googleClientId, clientSecret: c.googleClientSecret, abrirNavegador });
      const r = await chamar('signInWithIdp', {
        postBody: `id_token=${encodeURIComponent(idTokenGoogle)}&providerId=google.com`,
        requestUri: 'http://localhost',
        returnSecureToken: true,
        returnIdpCredential: true,
      });
      aplicarLogin(r, 'google');
      return this.estado();
    },

    async reenviarVerificacao() {
      await this.token();
      if (!s) throw new ErroNuvem('Entre na conta primeiro.', { status: 401 });
      await chamar('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: s.idToken });
      return { ok: true };
    },

    /** Depois de clicar no link do e-mail: renova o token para pegar a confirmação. */
    async conferirVerificacao() {
      carregar();
      if (!s) throw new ErroNuvem('Entre na conta primeiro.', { status: 401 });
      await renovar();
      return this.estado();
    },

    async esqueciSenha(email) {
      email = String(email || '').trim().toLowerCase();
      if (!EMAIL.test(email)) throw new ErroNuvem('Informe o e-mail da conta.', { status: 400 });
      // Responde igual exista ou não a conta (não revela quais e-mails têm conta).
      await chamar('sendOobCode', { requestType: 'PASSWORD_RESET', email }).catch((e) => {
        if (e.offline) throw e;
      });
      return { ok: true };
    },

    sair() {
      sairLocal();
      return this.estado();
    },
  };
}
