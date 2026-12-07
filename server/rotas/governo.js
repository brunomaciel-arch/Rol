import { Router } from 'express';
import { db, limpar, erro, transacao } from '../db.js';
import { FUNCOES, CARGOS_ORGAO } from '../regras/catalogo.js';
import { fimPrevisto, quorumConselho, quorumJunta, quorumAdministracaoCivil, elegibilidadeOficial } from '../regras/oficiais.js';
import { ehDataValida, hojeISO, somarAnos } from '../regras/datas.js';
import { cfg, oficiosDetalhados, estadoDe } from '../servicos.js';

export const governo = Router();

function data(v, rotulo, obrigatoria = false) {
  if (!v) {
    if (obrigatoria) throw erro(400, `Informe ${rotulo}.`);
    return null;
  }
  if (!ehDataValida(v)) throw erro(400, `Data inválida: ${rotulo}.`);
  return v;
}

// ---------------- Painel de governo ----------------
governo.get('/', (_req, res) => {
  const ref = hojeISO();
  const oficios = oficiosDetalhados(ref);
  const ativosPor = (funcoes) =>
    oficios.flatMap((o) => o.ativos.filter((m) => funcoes.includes(m.funcao)).map((m) => ({ ...m, oficial: { id: o.id, nome: o.nome, pessoa_id: o.pessoa_id, alertas: o.alertas, mesesServidos: o.mesesServidos, emerito: o.emerito } })));

  const pastores = ativosPor(['pastor_efetivo', 'pastor_designado', 'pastor_auxiliar', 'pastor_evangelista']);
  const presbiteros = ativosPor(['presbitero']);
  const diaconos = ativosPor(['diacono']);
  const cargos = db()
    .prepare(`SELECT c.*, COALESCE(p.nome, c.nome_livre) AS nome FROM cargos c LEFT JOIN pessoas p ON p.id = c.pessoa_id
              ORDER BY c.orgao, c.inicio DESC`)
    .all()
    .map((c) => ({ ...c, vigente: c.inicio <= ref && (!c.fim || c.fim >= ref) }));

  const pastoresConselho = pastores.length;
  const adminCivil = cargos.filter((c) => c.orgao === 'administracao_civil' && c.vigente);

  res.json({
    pastores,
    presbiteros,
    diaconos,
    disponibilidade: oficios.filter((o) => o.oficio !== 'ministro' && ['disponibilidade', 'ordenado'].includes(o.situacao)),
    emeritos: oficios.filter((o) => o.emerito),
    oficios,
    cargos,
    quorum: {
      conselho: quorumConselho(pastoresConselho, presbiteros.length),
      junta: quorumJunta(diaconos.length),
      administracaoCivil: quorumAdministracaoCivil(adminCivil.length),
    },
  });
});

// ---------------- Ofícios ----------------
governo.post('/oficios', (req, res) => {
  const b = req.body;
  if (!['ministro', 'presbitero', 'diacono'].includes(b.oficio)) throw erro(400, 'Ofício inválido.');
  const pessoaId = b.pessoa_id ? Number(b.pessoa_id) : null;
  if (!pessoaId && !b.nome_livre?.trim()) throw erro(400, 'Escolha o membro ou informe o nome.');
  if (b.oficio !== 'ministro' && !pessoaId) throw erro(400, 'Presbíteros e diáconos devem constar do rol de membros.');

  const avisos = [];
  if (pessoaId) {
    const d = estadoDe(pessoaId);
    if (!d) throw erro(404, 'Membro não encontrado.');
    if (d.pessoa.genero !== 'M') throw erro(422, 'Para o oficialato só podem ser votados homens (CI art. 25 §2).');
    if (b.oficio !== 'ministro') {
      const el = elegibilidadeOficial(d.pessoa, d.estado, cfg());
      avisos.push(...el.motivos, ...el.ressalvas);
      const outro = db().prepare('SELECT oficio FROM oficios WHERE pessoa_id = ? AND oficio != ?').all(pessoaId, b.oficio);
      if (outro.length) avisos.push('Já possui outro ofício registrado; ninguém pode exercer dois ofícios simultaneamente (CI art. 29).');
      const mesmo = db().prepare('SELECT id FROM oficios WHERE pessoa_id = ? AND oficio = ?').get(pessoaId, b.oficio);
      if (mesmo) throw erro(422, 'Este ofício já está registrado para o membro (ofícios são perpétuos — registre um novo mandato).');
    }
  }
  if (avisos.length && !b.confirmar) return res.status(409).json({ erro: 'Confirme os avisos para prosseguir.', avisos });

  const id = transacao((c) => {
    const r = c
      .prepare(`INSERT INTO oficios (pessoa_id, nome_livre, oficio, data_ordenacao, igreja_ordenacao, telefone, email, presbiterio, observacoes)
                VALUES (:pessoa_id, :nome_livre, :oficio, :data_ordenacao, :igreja_ordenacao, :telefone, :email, :presbiterio, :observacoes)`)
      .run(limpar({
        pessoa_id: pessoaId, nome_livre: pessoaId ? null : b.nome_livre?.trim(), oficio: b.oficio,
        data_ordenacao: data(b.data_ordenacao, 'a data de ordenação'), igreja_ordenacao: b.igreja_ordenacao,
        telefone: b.telefone?.trim(), email: b.email?.trim(), presbiterio: b.presbiterio?.trim(), observacoes: b.observacoes,
      }));
    const oid = Number(r.lastInsertRowid);
    if (b.mandato?.funcao) inserirMandato(c, oid, b.oficio, b.mandato);
    return oid;
  });
  res.status(201).json({ id });
});

governo.post('/oficios/:id/emerito', (req, res) => {
  const d = data(req.body.data, 'a data da assembleia', true);
  const r = db().prepare('UPDATE oficios SET emerito_em = ? WHERE id = ?').run(d, Number(req.params.id));
  if (!r.changes) throw erro(404, 'Ofício não encontrado.');
  res.json({ ok: true });
});

governo.delete('/oficios/:id', (req, res) => {
  const r = db().prepare('DELETE FROM oficios WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Ofício não encontrado.');
  res.json({ ok: true });
});

// ---------------- Mandatos ----------------
export function inserirMandato(c, oficioId, oficio, m) {
  const f = FUNCOES[m.funcao];
  if (!f) throw erro(400, 'Função inválida.');
  if (f.oficio !== oficio) throw erro(400, `A função ${f.rotulo} não corresponde ao ofício.`);
  const inicio = data(m.inicio, 'o início do mandato', true);
  let fim = data(m.fim_previsto, 'o fim previsto');
  const padrao = fimPrevisto(m.funcao, inicio, cfg());
  if (!fim) fim = padrao;
  if (fim && fim <= inicio) throw erro(400, 'O fim do mandato deve ser posterior ao início.');
  if ((m.funcao === 'presbitero' || m.funcao === 'diacono' || m.funcao === 'pastor_efetivo') && fim > somarAnos(inicio, 5)) {
    throw erro(422, 'O mandato não pode exceder cinco anos (CI art. 34 a; 54).');
  }
  if (m.funcao === 'pastor_auxiliar' && fim > somarAnos(inicio, 1)) throw erro(422, 'Pastor Auxiliar é designado por um ano (CI art. 34 c).');
  const sobreposto = c
    .prepare(`SELECT id FROM mandatos WHERE oficio_id = ? AND encerrado_em IS NULL AND (fim_previsto IS NULL OR fim_previsto > ?)`)
    .get(oficioId, inicio);
  if (sobreposto && !m.substituir) throw erro(409, 'Já existe mandato em exercício neste ofício. Encerre-o ou marque como reeleição.', { podeSubstituir: true });
  if (sobreposto && m.substituir) {
    c.prepare(`UPDATE mandatos SET encerrado_em = ?, motivo_encerramento = 'Reeleição / renovação' WHERE id = ?`).run(inicio, sobreposto.id);
  }
  c.prepare(`INSERT INTO mandatos (oficio_id, funcao, data_eleicao, data_posse, inicio, fim_previsto, ata_referencia, observacoes)
             VALUES (:oficio_id, :funcao, :data_eleicao, :data_posse, :inicio, :fim_previsto, :ata_referencia, :observacoes)`)
    .run(limpar({
      oficio_id: oficioId, funcao: m.funcao, data_eleicao: data(m.data_eleicao, 'a data da eleição'),
      data_posse: data(m.data_posse, 'a data da posse'), inicio, fim_previsto: fim,
      ata_referencia: m.ata_referencia, observacoes: m.observacoes,
    }));
}

governo.post('/oficios/:id/mandatos', (req, res) => {
  const o = db().prepare('SELECT * FROM oficios WHERE id = ?').get(Number(req.params.id));
  if (!o) throw erro(404, 'Ofício não encontrado.');
  if (o.pessoa_id) {
    const d = estadoDe(o.pessoa_id);
    if (!d.estado.noRol) throw erro(422, 'O oficial não está no rol de membros.');
    if (d.estado.afastado) throw erro(422, 'Oficial afastado da comunhão não pode exercer o ofício (CD art. 9 b).');
  }
  transacao((c) => inserirMandato(c, o.id, o.oficio, req.body));
  res.status(201).json({ ok: true });
});

governo.post('/mandatos/:id/encerrar', (req, res) => {
  const d = data(req.body.data, 'a data de encerramento', true);
  const motivo = (req.body.motivo || '').trim();
  if (!motivo) throw erro(400, 'Informe o motivo (CI art. 56).');
  const r = db().prepare('UPDATE mandatos SET encerrado_em = ?, motivo_encerramento = ? WHERE id = ? AND encerrado_em IS NULL').run(d, motivo, Number(req.params.id));
  if (!r.changes) throw erro(404, 'Mandato não encontrado ou já encerrado.');
  res.json({ ok: true });
});

governo.delete('/mandatos/:id', (req, res) => {
  const r = db().prepare('DELETE FROM mandatos WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Mandato não encontrado.');
  res.json({ ok: true });
});

// ---------------- Cargos de mesa / diretoria ----------------
governo.post('/cargos', (req, res) => {
  const b = req.body;
  if (!CARGOS_ORGAO[b.orgao]) throw erro(400, 'Órgão inválido.');
  if (!b.cargo?.trim()) throw erro(400, 'Informe o cargo.');
  if (!b.pessoa_id && !b.nome_livre?.trim()) throw erro(400, 'Escolha o membro ou informe o nome.');
  const inicio = data(b.inicio, 'o início', true);
  const fim = data(b.fim, 'o fim') ?? somarAnos(inicio, 1);
  if (fim <= inicio) throw erro(400, 'O fim deve ser posterior ao início.');
  db().prepare(`INSERT INTO cargos (orgao, cargo, pessoa_id, nome_livre, inicio, fim, ata_referencia, observacoes)
                VALUES (:orgao, :cargo, :pessoa_id, :nome_livre, :inicio, :fim, :ata_referencia, :observacoes)`)
    .run(limpar({
      orgao: b.orgao, cargo: b.cargo.trim(), pessoa_id: b.pessoa_id ? Number(b.pessoa_id) : null,
      nome_livre: b.pessoa_id ? null : b.nome_livre?.trim(), inicio, fim, ata_referencia: b.ata_referencia, observacoes: b.observacoes,
    }));
  res.status(201).json({ ok: true });
});

governo.delete('/cargos/:id', (req, res) => {
  const r = db().prepare('DELETE FROM cargos WHERE id = ?').run(Number(req.params.id));
  if (!r.changes) throw erro(404, 'Cargo não encontrado.');
  res.json({ ok: true });
});
