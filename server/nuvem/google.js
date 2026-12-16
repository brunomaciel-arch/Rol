// Login com Google para aplicativo de desktop (OAuth 2.0 + PKCE, retorno em 127.0.0.1).
//
// O Rol abre o navegador do computador na página de login do Google; depois do login, o
// Google devolve um código para um endereço local temporário (só neste computador, aberto
// apenas durante o login e fechado logo em seguida). O código é trocado por um ID token,
// que o Firebase transforma na sessão da conta. O Rol nunca vê a senha do Google.

import crypto from 'node:crypto';
import http from 'node:http';
import { pedir, ErroNuvem } from './http.js';

const TEMPO_MS = 5 * 60 * 1000;

const PAGINA = (titulo, texto) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${titulo}</title>
<body style="background:#121212;color:#d4d4d8;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center;max-width:420px"><h1 style="font-weight:600;color:#e3c98f">${titulo}</h1><p>${texto}</p></div></body></html>`;

export async function entrarComGoogle({ clientId, clientSecret, abrirNavegador, tempo = TEMPO_MS }) {
  const verificador = crypto.randomBytes(48).toString('base64url');
  const desafio = crypto.createHash('sha256').update(verificador).digest('base64url');
  const estado = crypto.randomBytes(16).toString('hex');

  const servidor = http.createServer();
  await new Promise((ok, falha) => {
    servidor.once('error', falha);
    servidor.listen(0, '127.0.0.1', ok);
  });
  const porta = servidor.address().port;
  const retorno = `http://127.0.0.1:${porta}`;

  try {
    const codigo = await new Promise((ok, falha) => {
      const limite = setTimeout(() => falha(new ErroNuvem('O login com Google não foi concluído a tempo. Tente de novo.', { status: 408, codigo: 'TEMPO' })), tempo);
      servidor.on('request', (req, res) => {
        const u = new URL(req.url, retorno);
        if (u.pathname !== '/') {
          res.writeHead(404).end();
          return;
        }
        const erroGoogle = u.searchParams.get('error');
        if (u.searchParams.get('state') !== estado) {
          res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' }).end(PAGINA('Login não reconhecido', 'Volte ao Rol e tente de novo.'));
          return;
        }
        clearTimeout(limite);
        if (erroGoogle) {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGINA('Login cancelado', 'Você pode fechar esta janela e voltar ao Rol.'));
          falha(new ErroNuvem('O login com Google foi cancelado.', { status: 400, codigo: 'CANCELADO' }));
          return;
        }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGINA('Pronto!', 'Login feito. Pode fechar esta janela e voltar ao Rol.'));
        ok(u.searchParams.get('code'));
      });
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: retorno,
        response_type: 'code',
        scope: 'openid email profile',
        code_challenge: desafio,
        code_challenge_method: 'S256',
        state: estado,
        prompt: 'select_account',
      }).toString();
      Promise.resolve(abrirNavegador(url.toString())).catch((e) => {
        clearTimeout(limite);
        falha(e);
      });
    });

    const r = await pedir('https://oauth2.googleapis.com/token', {
      metodo: 'POST',
      form: { code: codigo, client_id: clientId, client_secret: clientSecret, redirect_uri: retorno, grant_type: 'authorization_code', code_verifier: verificador },
    }).catch((e) => {
      throw e.offline ? e : new ErroNuvem(`O Google não confirmou o login (${e.message}).`, { status: 400, codigo: 'GOOGLE' });
    });
    if (!r?.id_token) throw new ErroNuvem('O Google não devolveu a identificação da conta.', { status: 400, codigo: 'GOOGLE' });
    return r.id_token;
  } finally {
    servidor.close();
  }
}
