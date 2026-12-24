// Rotas da nuvem: conta (e-mail/Google), igrejas na nuvem, convites, sincronização, presença
// e formulário online. A conta dá acesso à nuvem; cada igreja continua exigindo a senha dela.

import { Router } from 'express';
import { erro } from '../db.js';
import { nuvem } from '../nuvem/instancia.js';

export const rotasNuvem = Router();

/** Erros da nuvem viram respostas com status e mensagem em português. */
const embrulhar = (fn) => async (req, res, next) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    if (e?.offline) return next(erro(503, e.message, { codigo: 'OFFLINE' }));
    if (e && e.status === undefined && e.codigo) return next(erro(400, e.message, { codigo: e.codigo }));
    if (e && e.status === 0) return next(erro(503, e.message, { codigo: e.codigo }));
    next(e);
  }
};

const n = () => nuvem();
const texto = (v) => (typeof v === 'string' ? v : '');

rotasNuvem.get('/estado', embrulhar(() => n().estado()));

// ---------------- conta
rotasNuvem.post('/conta/criar', embrulhar(async (req) => (await n().conta.criar(texto(req.body.email), texto(req.body.senha)), n().estado())));
rotasNuvem.post('/conta/entrar', embrulhar(async (req) => (await n().conta.entrar(texto(req.body.email), texto(req.body.senha)), n().estado())));
rotasNuvem.post('/conta/google', embrulhar(async () => (await n().conta.entrarGoogle(), n().estado())));
rotasNuvem.post('/conta/verificacao', embrulhar(() => n().conta.reenviarVerificacao()));
rotasNuvem.post('/conta/conferir', embrulhar(async () => (await n().conta.conferirVerificacao(), n().estado())));
rotasNuvem.post('/conta/esqueci', embrulhar((req) => n().conta.esqueciSenha(texto(req.body.email))));
rotasNuvem.post('/conta/sair', embrulhar(() => (n().conta.sair(), n().estado())));

// ---------------- igrejas na nuvem (tela inicial)
rotasNuvem.get('/igrejas', embrulhar(() => n().sincronia.listarNuvem()));
rotasNuvem.get('/locais', embrulhar(() => n().sincronia.vinculosLocais()));
rotasNuvem.post('/igrejas/:gid/baixar', embrulhar((req) => n().sincronia.baixarIgreja(gidValido(req.params.gid))));
rotasNuvem.post('/convites/:gid/aceitar', embrulhar((req) => n().sincronia.aceitarConvite(gidValido(req.params.gid))));
rotasNuvem.post('/convites/:gid/recusar', embrulhar((req) => n().sincronia.recusarConvite(gidValido(req.params.gid))));

// ---------------- igreja aberta
rotasNuvem.post('/ligar', embrulhar((req) => n().sincronia.ligar({ formulario: req.body.formulario !== false })));
rotasNuvem.post('/desligar', embrulhar((req) => n().sincronia.desligar({ apagar: !!req.body.apagar })));
rotasNuvem.post('/sincronizar', embrulhar(() => n().sincronia.enviarAgora()));
rotasNuvem.post('/aplicar', embrulhar(() => n().sincronia.aplicarRemoto()));
rotasNuvem.post('/conflito', embrulhar((req) => n().sincronia.resolverConflito(texto(req.body.manter))));
rotasNuvem.get('/pessoas', embrulhar(() => n().sincronia.pessoas()));
rotasNuvem.post('/pessoas/convidar', embrulhar((req) => n().sincronia.convidar(texto(req.body.email))));
rotasNuvem.post('/pessoas/cancelar-convite', embrulhar((req) => n().sincronia.cancelarConvite(texto(req.body.email))));
rotasNuvem.post('/pessoas/remover', embrulhar((req) => n().sincronia.removerAcesso(texto(req.body.uid))));
rotasNuvem.post('/presenca', embrulhar((req) => (n().sincronia.definirArea(texto(req.body.area)), { ok: true })));
rotasNuvem.post('/formulario', embrulhar(async (req) => (await n().sincronia.publicarFormulario(!!req.body.aberto), n().estado())));
rotasNuvem.post('/anexos', embrulhar((req) => n().sincronia.definirAnexos(!!req.body.ligados)));
rotasNuvem.post('/cadastros/buscar', embrulhar(async () => ({ novos: await n().sincronia.buscarCadastros() })));

function gidValido(gid) {
  if (!/^[A-Za-z0-9]{10,40}$/.test(gid || '')) throw erro(400, 'Identificador de igreja na nuvem inválido.');
  return gid;
}
