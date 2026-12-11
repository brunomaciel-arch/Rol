// Lista para comunicação: contatos filtrados por público, grupo, idade, gênero e congregação,
// para avisos por WhatsApp, e-mail ou correspondência. Respeita quem pediu para não receber
// comunicados (pessoas.nao_comunicar) — LGPD art. 18.

import { Router } from 'express';
import { db } from '../db.js';
import { membrosComEstado, oficiosDetalhados } from '../servicos.js';
import { hojeISO, idade, partes } from '../regras/datas.js';
import { familias } from '../visitacao.js';

export const comunicacao = Router();

const PUBLICOS = {
  rol: 'Todo o rol (comungantes e não comungantes)',
  comungantes: 'Membros comungantes',
  plena_comunhao: 'Comungantes em plena comunhão',
  nao_comungantes: 'Membros não comungantes',
  sem_vinculo: 'Sem vínculo (frequentadores e cadastros)',
  todos: 'Todos os cadastrados ativos (rol + sem vínculo)',
};

/** Telefone em formato internacional para WhatsApp (55 + DDD + número), ou null. */
export function telefoneWhatsApp(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 10 || d.length === 11) d = `55${d}`;
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) return d;
  return d.length >= 10 ? d : null;
}

comunicacao.get('/opcoes', (_req, res) => {
  const grupos = db().prepare('SELECT id, nome, sigla, tipo FROM grupos WHERE ativo = 1 ORDER BY tipo, nome').all();
  const congregacoes = db().prepare("SELECT DISTINCT congregacao FROM pessoas WHERE congregacao IS NOT NULL AND congregacao != '' ORDER BY congregacao").all().map((r) => r.congregacao);
  res.json({ publicos: PUBLICOS, grupos, congregacoes });
});

comunicacao.get('/', (req, res) => {
  const q = req.query;
  const ref = hojeISO();
  const publico = PUBLICOS[q.publico] ? q.publico : 'rol';
  const idadeMin = q.idadeMin !== undefined && q.idadeMin !== '' ? Number(q.idadeMin) : null;
  const idadeMax = q.idadeMax !== undefined && q.idadeMax !== '' ? Number(q.idadeMax) : null;
  const mes = Number(q.aniversarioMes) || null;

  let doGrupo = null;
  if (q.grupo) {
    doGrupo = new Set(
      db()
        .prepare('SELECT pessoa_id FROM grupo_participacoes WHERE grupo_id = ? AND pessoa_id IS NOT NULL AND (inicio IS NULL OR inicio <= ?) AND (fim IS NULL OR fim >= ?)')
        .all(Number(q.grupo), ref, ref)
        .map((r) => r.pessoa_id),
    );
  }
  let doOficio = null;
  if (['ministro', 'presbitero', 'diacono', 'oficiais'].includes(q.oficio)) {
    doOficio = new Set(
      oficiosDetalhados(ref)
        .filter((o) => o.pessoa_id && o.situacao === 'exercicio' && (q.oficio === 'oficiais' ? o.oficio !== 'ministro' : o.oficio === q.oficio))
        .map((o) => o.pessoa_id),
    );
  }

  let ocultosOptOut = 0;
  let selecionados = membrosComEstado(ref).filter(({ pessoa: p, estado: e }) => {
    const ativo = e.noRol || e.situacao === 'nao_membro';
    if (!ativo) return false;
    if (e.situacao === 'falecido') return false;
    switch (publico) {
      case 'rol': if (!e.noRol) return false; break;
      case 'comungantes': if (!e.noRol || e.rol !== 'comungante') return false; break;
      case 'plena_comunhao': if (!e.plenaComunhao) return false; break;
      case 'nao_comungantes': if (!e.noRol || e.rol !== 'nao_comungante') return false; break;
      case 'sem_vinculo': if (e.noRol) return false; break;
      default: break;
    }
    if (e.rolSeparadoDesde) return false; // paradeiro ignorado
    if (q.genero && p.genero !== q.genero) return false;
    if (q.congregacao === 'sede' && p.congregacao) return false;
    if (q.congregacao && q.congregacao !== 'sede' && p.congregacao !== q.congregacao) return false;
    const id = idade(p.nascimento, ref);
    if (idadeMin != null && (id == null || id < idadeMin)) return false;
    if (idadeMax != null && (id == null || id > idadeMax)) return false;
    if (mes && partes(p.nascimento)?.m !== mes) return false;
    if (doGrupo && !doGrupo.has(p.id)) return false;
    if (doOficio && !doOficio.has(p.id)) return false;
    if (p.nao_comunicar) {
      ocultosOptOut++;
      return false;
    }
    return true;
  });

  // Uma linha por família: fica quem tem o contato (titular primeiro), com os nomes da casa.
  let porFamilia = null;
  if (q.porFamilia === '1') {
    porFamilia = new Map();
    for (const f of familias(ref)) for (const m of f.membros) porFamilia.set(m.id, f);
    const vistos = new Set();
    const resultado = [];
    for (const item of selecionados) {
      const f = porFamilia.get(item.pessoa.id);
      if (!f) {
        resultado.push(item);
        continue;
      }
      if (vistos.has(f.id)) continue;
      vistos.add(f.id);
      const daCasa = selecionados.filter((x) => porFamilia.get(x.pessoa.id)?.id === f.id);
      const contato = daCasa.find((x) => x.pessoa.id === f.titular.id && (x.pessoa.telefone || x.pessoa.email)) ?? daCasa.find((x) => x.pessoa.telefone || x.pessoa.telefone2 || x.pessoa.email) ?? daCasa[0];
      resultado.push({ ...contato, familia: f.nome, casa: daCasa.map((x) => x.pessoa.nome) });
    }
    selecionados = resultado;
  }

  const canal = q.canal;
  const linhas = selecionados
    .map(({ pessoa: p, estado: e, familia, casa }) => ({
      id: p.id,
      nome: p.nome,
      familia: familia ?? null,
      casa: casa ?? null,
      idade: idade(p.nascimento, ref),
      nascimento: p.nascimento,
      genero: p.genero,
      situacao: e.situacao,
      rol: e.rol,
      telefone: p.telefone || null,
      telefone2: p.telefone2 || null,
      whatsapp: telefoneWhatsApp(p.telefone) ?? telefoneWhatsApp(p.telefone2),
      email: p.email || null,
      logradouro: p.logradouro, numero: p.numero, complemento: p.complemento, bairro: p.bairro, cidade: p.cidade, uf: p.uf, cep: p.cep,
      congregacao: p.congregacao || null,
    }))
    .filter((l) => (canal === 'telefone' ? l.whatsapp : canal === 'email' ? l.email : canal === 'endereco' ? l.logradouro : true));

  res.json({
    publico: PUBLICOS[publico],
    total: linhas.length,
    comTelefone: linhas.filter((l) => l.whatsapp).length,
    comEmail: linhas.filter((l) => l.email).length,
    comEndereco: linhas.filter((l) => l.logradouro).length,
    ocultosOptOut,
    linhas,
  });
});
