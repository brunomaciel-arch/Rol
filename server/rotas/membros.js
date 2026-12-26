import { Router } from 'express';
import { db, limpar, transacao, erro } from '../db.js';
import { TIPOS, SITUACOES } from '../regras/catalogo.js';
import { derivarEstado, tiposPermitidos, avisosLancamento, eventosValidos } from '../regras/situacao.js';
import { elegibilidadeOficial } from '../regras/oficiais.js';
import { ehDataValida, hojeISO } from '../regras/datas.js';
import { cfg, membrosComEstado, estadoDe, oficiosDetalhados } from '../servicos.js';
import { validarPessoa, inserirPessoa, aplicarFamilia, familiaDe, normalizarNome } from '../familia.js';
import { funcoesDaPessoa } from './funcoes.js';
import { classesDaPessoa } from '../ebd.js';

export const membros = Router();

function validarEvento(entrada) {
  const tipo = entrada.tipo;
  if (!TIPOS[tipo] || tipo === 'retificacao') throw erro(400, 'Tipo de movimentação inválido.');
  if (!ehDataValida(entrada.data)) throw erro(400, 'Informe uma data válida.');
  if (entrada.data > hojeISO()) throw erro(400, 'Não é possível registrar movimentação com data futura.');
  for (const c of TIPOS[tipo].obrigatorios || []) {
    if (!entrada[c]?.toString().trim()) throw erro(400, 'Informe a igreja de origem/destino.');
  }
  if (entrada.data_documento && !ehDataValida(entrada.data_documento)) throw erro(400, 'Data do documento inválida.');
  if (entrada.data_fim && !ehDataValida(entrada.data_fim)) throw erro(400, 'Data final inválida.');
  if (entrada.data_fim && entrada.data_fim <= entrada.data) throw erro(400, 'O prazo final deve ser posterior à data do afastamento.');
  return limpar({
    tipo,
    data: entrada.data,
    igreja_relacionada: entrada.igreja_relacionada?.trim(),
    data_documento: entrada.data_documento,
    data_fim: entrada.data_fim,
    ata_referencia: entrada.ata_referencia?.trim(),
    observacao: entrada.observacao?.trim(),
  });
}

function temMandatoAtivo(pessoaId) {
  return oficiosDetalhados(hojeISO(), pessoaId).some((o) => o.oficio !== 'ministro' && o.ativos.length > 0);
}

function inserirEvento(c, pessoaId, ev) {
  const r = c
    .prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, igreja_relacionada, data_documento, data_fim, ata_referencia, observacao)
              VALUES (:pessoa_id, :tipo, :data, :igreja_relacionada, :data_documento, :data_fim, :ata_referencia, :observacao)`)
    .run({ pessoa_id: pessoaId, ...ev });
  return Number(r.lastInsertRowid);
}

/** Efeitos colaterais sobre mandatos (CI art. 56; CD art. 9 d). */
function encerrarMandatos(c, pessoaId, data, motivo) {
  c.prepare(`UPDATE mandatos SET encerrado_em = :data, motivo_encerramento = :motivo
             WHERE encerrado_em IS NULL AND funcao IN ('presbitero','diacono')
               AND oficio_id IN (SELECT id FROM oficios WHERE pessoa_id = :pessoa)`)
    .run({ data, motivo, pessoa: pessoaId });
}

function resumo({ pessoa, estado }) {
  return {
    id: pessoa.id,
    nome: pessoa.nome,
    nascimento: pessoa.nascimento,
    genero: pessoa.genero,
    telefone: pessoa.telefone,
    email: pessoa.email,
    congregacao: pessoa.congregacao,
    idade: estado.idade,
    rol: estado.rol,
    noRol: estado.noRol,
    situacao: estado.situacao,
    situacaoRotulo: SITUACOES[estado.situacao]?.rotulo,
    dataAdmissao: estado.dataAdmissao,
    demissao: estado.demissao,
    cartaExpedida: estado.cartaExpedida,
    alertas: estado.alertas.filter((a) => a.codigo !== 'sem_nascimento').length,
    cadastroAberto: !!pessoa.cadastro_aberto,
    origem: pessoa.origem,
  };
}

// ---------------------------------------------------------------
membros.get('/', (req, res) => {
  const { busca = '', rol = '', situacao = '', escopo = 'rol' } = req.query;
  const termo = busca.toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let lista = membrosComEstado().map(resumo);
  if (escopo === 'rol') lista = lista.filter((m) => m.noRol);
  else if (escopo === 'historico') lista = lista.filter((m) => !m.noRol && m.situacao !== 'nao_membro');
  else if (escopo === 'sem_vinculo') lista = lista.filter((m) => m.situacao === 'nao_membro');
  if (rol) lista = lista.filter((m) => m.rol === rol);
  if (situacao) lista = lista.filter((m) => m.situacao === situacao);
  if (termo) {
    lista = lista.filter((m) =>
      [m.nome, m.telefone, m.email, m.congregacao].filter(Boolean).join(' ')
        .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes(termo),
    );
  }
  res.json(lista);
});

membros.get('/opcoes', (_req, res) => {
  // lista curta para seletores (cônjuge, oficiais, cargos)
  res.json(
    membrosComEstado().map(({ pessoa, estado }) => ({
      id: pessoa.id, nome: pessoa.nome, genero: pessoa.genero, nascimento: pessoa.nascimento, noRol: estado.noRol, rol: estado.rol,
      cadastroAberto: !!pessoa.cadastro_aberto, situacao: estado.situacao,
    })),
  );
});

/**
 * Busca rápida em todas as pessoas (rol, histórico e sem vínculo): nome sem acento, parte do nome,
 * telefone (só dígitos) ou e-mail. Ordena por relevância.
 */
membros.get('/busca', (req, res) => {
  const q = String(req.query.q || '').trim();
  const limite = Math.min(50, Number(req.query.limite) || 12);
  if (q.length < 2) return res.json([]);
  const termo = normalizarNome(q);
  const partesQ = termo.split(' ').filter(Boolean);
  const dig = q.replace(/\D/g, '');
  const mail = q.toLowerCase();
  const achados = [];
  for (const { pessoa, estado } of membrosComEstado()) {
    const n = normalizarNome(pessoa.nome);
    let pontos = 0;
    if (n === termo) pontos = 100;
    else if (n.startsWith(termo)) pontos = 80;
    else if (partesQ.length && partesQ.every((p) => n.split(' ').some((w) => w.startsWith(p)))) pontos = 60;
    else if (termo.length >= 3 && n.includes(termo)) pontos = 40;
    if (!pontos && dig.length >= 4 && [pessoa.telefone, pessoa.telefone2].some((t) => String(t || '').replace(/\D/g, '').includes(dig))) pontos = 50;
    if (!pontos && mail.includes('@') === false && mail.length >= 4 && String(pessoa.email || '').toLowerCase().includes(mail)) pontos = 30;
    if (!pontos && mail.includes('@') && String(pessoa.email || '').toLowerCase().startsWith(mail)) pontos = 50;
    if (!pontos) continue;
    if (estado.noRol) pontos += 5;
    achados.push({ pontos, ...resumo({ pessoa, estado }) });
  }
  achados.sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome, 'pt-BR'));
  res.json(achados.slice(0, limite));
});

membros.post('/', (req, res) => {
  const pessoa = validarPessoa(req.body.pessoa || {});
  // Só o cadastro, sem recepção (frequentador, familiar, criança ainda não batizada…).
  if (req.body.semVinculo) {
    const id = transacao((c) => {
      const { conjuge_id: _ignorado, ...dados } = pessoa;
      const novoId = inserirPessoa(c, dados, { origem: 'app' });
      if (req.body.familia) aplicarFamilia(c, novoId, req.body.familia);
      return novoId;
    });
    return res.status(201).json({ id });
  }
  const adm = validarEvento(req.body.admissao || {});
  if (TIPOS[adm.tipo].grupo !== 'admissao') throw erro(400, 'Escolha a forma de recepção (admissão).');
  if (pessoa.nascimento && adm.data < pessoa.nascimento) throw erro(400, 'A recepção não pode ser anterior ao nascimento.');

  const estadoVazio = derivarEstado(pessoa, [], cfg());
  const perm = tiposPermitidos(estadoVazio, pessoa)[adm.tipo];
  if (!perm?.permitido) throw erro(422, perm?.motivo || 'Forma de recepção não permitida.');

  const id = transacao((c) => {
    const { conjuge_id: _ignorado, ...dados } = pessoa;
    const novoId = inserirPessoa(c, dados, { origem: 'app' });
    inserirEvento(c, novoId, adm);
    if (req.body.familia) aplicarFamilia(c, novoId, req.body.familia);
    return novoId;
  });
  res.status(201).json({ id });
});

membros.get('/:id', (req, res) => {
  const id = Number(req.params.id);
  const dados = estadoDe(id);
  if (!dados) throw erro(404, 'Membro não encontrado.');
  const { pessoa, eventos, estado } = dados;
  const oficios = oficiosDetalhados(hojeISO(), id);
  const ativo = oficios.some((o) => o.oficio !== 'ministro' && o.ativos.length > 0);
  const retificados = new Set(eventos.filter((e) => e.retifica_id).map((e) => e.retifica_id));
  const validos = new Set(eventosValidos(eventos).map((e) => e.id));
  const familia = familiaDe(db(), id);
  const funcoesIgreja = funcoesDaPessoa(id);
  const documentosEmitidos = db().prepare('SELECT id, tipo, numero, ano, titulo, emitido_em, cancelado_em FROM documentos WHERE pessoa_id = ? ORDER BY emitido_em DESC').all(id);
  // Em que ata do Conselho cada movimentação foi registrada.
  const atasDe = new Map(
    db()
      .prepare(`SELECT am.movimentacao_id, a.id, a.numero, a.data, a.status, l.tipo AS livro FROM ata_movimentacoes am JOIN atas a ON a.id = am.ata_id JOIN livros_atas l ON l.id = a.livro_id
                JOIN movimentacoes m ON m.id = am.movimentacao_id WHERE m.pessoa_id = ?`)
      .all(id)
      .map((r) => [r.movimentacao_id, { id: r.id, numero: r.numero, data: r.data, status: r.status, livro: r.livro }]),
  );

  res.json({
    pessoa: { ...pessoa, cadastro_aberto: !!pessoa.cadastro_aberto },
    familia,
    funcoesIgreja,
    ebd: classesDaPessoa(id),
    documentos: documentosEmitidos,
    estado: { ...estado, situacaoRotulo: SITUACOES[estado.situacao]?.rotulo },
    elegibilidadeOficial: pessoa.genero === 'M' && estado.noRol ? elegibilidadeOficial(pessoa, estado, cfg()) : null,
    eventos: eventos.map((e) => ({
      ...e,
      rotulo: TIPOS[e.tipo]?.rotulo,
      grupo: TIPOS[e.tipo]?.grupo,
      base: TIPOS[e.tipo]?.base,
      retificado: retificados.has(e.id),
      efetivo: validos.has(e.id),
      ata: atasDe.get(e.id) ?? null,
    })),
    permitidos: tiposPermitidos(estado, pessoa, ativo),
    oficios,
  });
});

membros.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const atual = db().prepare('SELECT * FROM pessoas WHERE id = ?').get(id);
  if (!atual) throw erro(404, 'Membro não encontrado.');
  const { conjuge_id: _c, pai_nome: _p, mae_nome: _m, conjuge_nome: _n, ...p } = validarPessoa({ ...atual, ...(req.body.pessoa ?? req.body) });
  transacao((c) => {
    const cols = Object.keys(p);
    c.prepare(`UPDATE pessoas SET ${cols.map((k) => `${k} = :${k}`).join(', ')}, atualizado_em = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = :id`)
      .run({ ...p, id });
    // Cadastro em aberto completado na própria ficha.
    if (req.body.concluirCadastro) c.prepare('UPDATE pessoas SET cadastro_aberto = 0 WHERE id = ?').run(id);
    if (req.body.familia) aplicarFamilia(c, id, req.body.familia);
  });
  res.json({ ok: true });
});

membros.post('/:id/movimentacoes', (req, res) => {
  const id = Number(req.params.id);
  const dados = estadoDe(id);
  if (!dados) throw erro(404, 'Membro não encontrado.');
  const ev = validarEvento(req.body);
  const { pessoa, eventos } = dados;
  if (pessoa.nascimento && ev.data < pessoa.nascimento) throw erro(400, 'A data é anterior ao nascimento.');

  // Valida contra o estado NA DATA do lançamento (permite registrar histórico retroativo em ordem).
  const anteriores = eventos.filter((e) => e.data <= ev.data);
  const estadoNaData = derivarEstado(pessoa, anteriores, cfg(), ev.data);
  const perm = tiposPermitidos(estadoNaData, pessoa, temMandatoAtivo(id))[ev.tipo];
  if (!perm?.permitido) throw erro(422, perm?.motivo || 'Movimentação não permitida na situação atual.');

  const avisos = avisosLancamento(ev.tipo, ev, estadoNaData, cfg());
  const posteriores = eventosValidos(eventos).filter((e) => e.data > ev.data);
  if (posteriores.length) avisos.push(`Lançamento retroativo: há ${posteriores.length} movimentação(ões) posterior(es) a esta data.`);
  if (avisos.length && !req.body.confirmar) {
    return res.status(409).json({ erro: 'Confirme os avisos para prosseguir.', avisos });
  }

  const novoId = transacao((c) => {
    const nid = inserirEvento(c, id, ev);
    const def = TIPOS[ev.tipo];
    if (ev.tipo === 'deposicao') encerrarMandatos(c, id, ev.data, 'Deposição (CD art. 9 d)');
    else if (def.grupo === 'demissao') encerrarMandatos(c, id, ev.data, `${def.rotulo} (CI art. 56)`);
    return nid;
  });
  res.status(201).json({ id: novoId, avisos });
});
