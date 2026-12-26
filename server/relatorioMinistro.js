// Relatório anual do ministro ao Presbitério (CI art. 36, par. único), no modelo da IPB
// (CSM/IPB 2022 v2.0). Os números de atos, doutrinação e visitas vêm da Área pastoral; os dados
// pessoais, da ficha dele no rol e do relatório anterior; avaliação e planejamento são dele.
// Tudo o que é escrito fica no gabinete pastoral (área com senha própria).

import { db, erro } from './db.js';
import { cfg as regras, comTitulo } from './servicos.js';
import { referencias, congregacoesDoAno } from './relatorio.js';
import { desdobrar } from './regras/pastoral.js';
import { diffDias, hojeISO } from './regras/datas.js';
import { aplicar, camposDe, dia, escolha, juntar, num, sn, txt } from './campos.js';

const auto = (c) => ({ ...c, auto: true });
const opcional = (c) => ({ ...c, opcional: true });
const repete = (c) => ({ ...c, auto: true, repete: true });
const RESULTADOS = { aquem: 'Aquém do esperado', razoaveis: 'Razoáveis', muito_bons: 'Muito bons' };

/** As cinco perguntas de cada dimensão do ministério. */
const avaliacao = (id, titulo, versiculo, perguntas) => ({
  id, titulo, subtitulo: versiculo, avaliacao: true,
  grupos: [{
    campos: [
      txt(`${id}_desafios`, `1. ${perguntas[0]}`, undefined, 4),
      txt(`${id}_atuacao`, `2. ${perguntas[1]}`, undefined, 4),
      escolha(`${id}_resultado`, '3. Os resultados obtidos foram', RESULTADOS),
      txt(`${id}_plano_igreja`, `4. ${perguntas[2]}`, perguntas[4], 4),
      txt(`${id}_plano_pessoal`, `5. ${perguntas[3]}`, perguntas[5], 4),
    ],
  }],
});

export const MODELO_MINISTRO = [
  {
    parte: 'numeros',
    titulo: 'Números do ano',
    secoes: [
      {
        id: 'atos', titulo: 'Atos pastorais',
        grupos: [{
          campos: [
            num('santas_ceias', 'Santas Ceias', 'Nos cultos e as levadas aos lares.', true),
            num('bencaos_nupciais', 'Bênçãos nupciais', 'Com ou sem efeito civil.', true),
            num('funerais', 'Funerais', undefined, true),
            num('batismos_infantis', 'Batismos infantis', 'Crianças que você batizou.', true),
            num('profissoes_fe', 'Profissões de fé', 'Pessoas que professaram diante de você.', true),
            num('profissoes_batismos', 'Profissões de fé e batismos', 'Os que também foram batizados.', true),
          ],
        }],
      },
      {
        id: 'doutrinacao', titulo: 'Doutrinação',
        grupos: [{
          campos: [
            num('pregacoes', 'Pregações', undefined, true),
            num('evangelizacao', 'Evangelização', undefined, true),
            num('discipulado', 'Discipulado'),
            num('artigos', 'Artigos', 'Jornais, boletins e revistas.'),
            num('producao_online', 'Produção online', 'Vídeos, transmissões, publicações.'),
            opcional({ ...txt('doutrinacao_outros', 'Outros'), max: 140 }),
          ],
        }],
      },
      {
        id: 'visitas', titulo: 'Visitas',
        grupos: [{
          campos: [
            num('visitas_lares', 'Lares', 'Conta o lugar visitado, não o número de pessoas.', true),
            num('reunioes_oracao', 'Reuniões de oração', 'Das Atividades da igreja. Ajuste se não esteve em todas.', true),
            num('visitas_pontos', 'Pontos de pregação, congregações ou campos'),
            num('aconselhamentos', 'Aconselhamentos e orientações', undefined, true),
            num('capelania', 'Capelania', 'Hospitais, escolas etc.', true),
            num('visitas_departamentos', 'Departamentos da igreja', 'Supervisão e trabalhos com infância, adolescentes e jovens.', true),
          ],
        }],
      },
    ],
  },
  {
    parte: 'avaliacao',
    titulo: 'Avaliação e planejamento pastoral',
    secoes: [
      avaliacao('lid', 'Liderança pastoral', '“Guia-me pelas veredas da justiça”', [
        'Que desafios e carências da liderança da igreja você identificou neste ano?',
        'Como procurou atuar na liderança pastoral frente a eles?',
        'Que iniciativas planeja para o próximo ano, para o amadurecimento da igreja?',
        'E para a sua preparação pessoal, para uma liderança mais efetiva?',
        'Filosofia ministerial, formação de líderes, processos. Seja específico.',
        'Dons e habilidades a aprimorar, deficiências a superar.',
      ]),
      avaliacao('nut', 'Nutrição espiritual', '“Ele me faz repousar em pastos verdejantes”', [
        'Que desafios e carências no aprendizado bíblico da igreja você identificou neste ano?',
        'Como procurou atuar como pastor-mestre frente a eles?',
        'Que iniciativas planeja para o próximo ano, para o amadurecimento da igreja?',
        'E para a sua preparação pessoal, para um ensino bíblico-reformado mais consistente?',
        'Plano de leitura bíblica, temas de púlpito, Escola Dominical, literatura reformada.',
        'Vida devocional, uso do tempo, leituras, congressos, cursos.',
      ]),
      avaliacao('ass', 'Assistência pastoral', '“Porque tu estás comigo”', [
        'Que desafios e carências na assistência da igreja você identificou neste ano?',
        'Como procurou atuar, e envolver todo o Conselho no cuidado pastoral?',
        'Que iniciativas planeja para o próximo ano, para intensificar o cuidado pastoral?',
        'E para a sua preparação pessoal, para uma assistência mais efetiva?',
        'Visitação de toda a igreja com o Conselho e a Junta Diaconal, aconselhamento, oração.',
      ]),
      avaliacao('pro', 'Proteção pastoral', '“Preparas-me uma mesa na presença dos meus adversários”', [
        'Que desafios e riscos para a igreja você identificou neste ano?',
        'Como procurou atuar na proteção do rebanho frente a eles?',
        'Que iniciativas planeja para o próximo ano, para o amadurecimento da igreja?',
        'E para a sua preparação pessoal, para uma vigilância mais efetiva?',
        'Participação consciente na Ceia, valorização da disciplina, literatura apologética.',
        'Cursos, congressos, estudo dos fundamentos bíblicos e constitucionais da disciplina.',
      ]),
      {
        id: 'outras', titulo: 'Outras atividades',
        grupos: [{
          campos: [
            opcional(txt('outras_atividades', 'Realizações não previstas nos campos anteriores', 'Atividades paraeclesiásticas, cursos, congressos, leituras marcantes, atividades seculares.', 4)),
            opcional(escolha('outras_resultado', 'Os resultados obtidos foram', RESULTADOS)),
            opcional(txt('ministerio_art37', 'Ministério designado nos termos do art. 37 da CI/IPB', 'Descrição das atividades, conforme a designação do Presbitério.', 4)),
            opcional(repete(txt('atuacao_conciliar', 'Atuação conciliar', 'Cargos em comissões executivas, secretarias de causas, juntas, comissões e autarquias.', 4))),
            opcional(txt('outras_informacoes', 'Outras informações', undefined, 4)),
          ],
        }],
      },
    ],
  },
  {
    parte: 'pessoais',
    titulo: 'Meus dados',
    secoes: [
      {
        id: 'identificacao', titulo: 'Identificação',
        grupos: [{
          campos: [
            repete(txt('nome', 'Nome')),
            repete(dia('nascimento', 'Data de nascimento')),
            repete(txt('email', 'E-mail')),
            repete(escolha('estado_civil', 'Estado civil', { casado: 'Casado', solteiro: 'Solteiro', viuvo: 'Viúvo', divorciado: 'Divorciado' })),
            opcional(repete(txt('conjuge', 'Cônjuge'))),
            opcional(repete(txt('filhos', 'Filhos'))),
            repete(num('dependentes', 'Número de dependentes')),
            repete(txt('endereco', 'Endereço')),
            repete(txt('bairro', 'Bairro')),
            repete(txt('cidade', 'Cidade')),
            repete(txt('uf', 'UF')),
            repete(txt('cep', 'CEP')),
          ],
        }],
      },
      {
        id: 'vinculo', titulo: 'Ministério e previdência',
        grupos: [{
          campos: [
            repete(escolha('dedicacao', 'Dedicação ao ministério', { integral: 'Integral', parcial: 'Parcial' })),
            auto(escolha('ferias', 'Férias no ano', { regular: 'Regular', parcial: 'Parcial', nao_teve: 'Não teve' }, 'Das férias registradas na Área pastoral.')),
            repete(sn('piso_presbiterio', 'Côngruas iguais ou maiores que o piso do Presbitério?')),
            repete(sn('inss_congruas', 'Contribui para o INSS sobre o valor das côngruas?')),
            repete(sn('previdencia_privada', 'Contribui para a previdência privada?')),
            repete(sn('aposentadoria_oficial', 'Aposentadoria oficial?')),
            repete(sn('aposentadoria_privada', 'Aposentadoria privada?')),
            repete(sn('plano_saude', 'Plano de saúde?')),
          ],
        }],
      },
      {
        id: 'campo', titulo: 'Campo de trabalho e assinatura',
        grupos: [{
          campos: [
            repete(txt('igrejas', 'Igreja(s)')),
            opcional(repete(txt('congregacoes', 'Congregação(ões)'))),
            repete(txt('sinodo', 'Sínodo')),
            repete(txt('sigla_sinodo', 'Sigla do Sínodo')),
            repete(txt('presbiterio', 'Presbitério')),
            repete(txt('sigla_presbiterio', 'Sigla do Presbitério')),
            auto(txt('local', 'Local')),
            auto(dia('data', 'Data')),
            repete(txt('assinatura', 'Nome na assinatura')),
          ],
        }],
      },
    ],
  },
];
export const CAMPOS_MINISTRO = camposDe(MODELO_MINISTRO);

export function ministros() {
  return db()
    .prepare(`SELECT o.id, COALESCE(p.nome, o.nome_livre) AS nome,
                EXISTS (SELECT 1 FROM mandatos m WHERE m.oficio_id = o.id AND m.encerrado_em IS NULL) AS ativo
              FROM oficios o LEFT JOIN pessoas p ON p.id = o.pessoa_id WHERE o.oficio = 'ministro' ORDER BY ativo DESC, nome`)
    .all()
    .map((m) => ({ ...m, ativo: !!m.ativo }));
}

/** O que o Rol já sabe. `b` = banco do gabinete (aconselhamentos que não viraram ato pastoral). */
function calcularMinistro(b, oficioId, ano) {
  const { inicio, fim } = referencias(ano);
  const o = db().prepare('SELECT o.*, p.nome AS pessoa_nome FROM oficios o LEFT JOIN pessoas p ON p.id = o.pessoa_id WHERE o.id = ? AND o.oficio = ?').get(oficioId, 'ministro');
  if (!o) throw erro(404, 'Ministro não encontrado.');
  const v = {};

  const atos = db().prepare('SELECT * FROM atos_pastorais WHERE oficio_id = ? AND data BETWEEN ? AND ? ORDER BY data, id').all(oficioId, inicio, fim).flatMap(desdobrar);
  const conta = (...tipos) => atos.filter((a) => tipos.includes(a.tipo)).length;
  const pessoas = (tipo) => atos.filter((a) => a.tipo === tipo).reduce((s, a) => s + (a.quantidade || 1), 0);
  v.santas_ceias = conta('santa_ceia', 'ceia_enfermo');
  v.bencaos_nupciais = conta('casamento', 'bencao_matrimonial');
  v.funerais = conta('funeral');
  v.batismos_infantis = pessoas('batismo_infantil');
  // O ato pastoral é um só ("Profissão de fé (e batismo)"): as movimentações do dia dizem quantos foram batizados.
  const batizadosNoDia = new Map(db().prepare("SELECT data, COUNT(*) n FROM movimentacoes WHERE tipo = 'profissao_fe_batismo' AND data BETWEEN ? AND ? AND id NOT IN (SELECT retifica_id FROM movimentacoes WHERE retifica_id IS NOT NULL) GROUP BY data").all(inicio, fim).map((x) => [x.data, x.n]));
  v.profissoes_batismos = 0;
  for (const a of atos.filter((x) => x.tipo === 'profissao_fe')) {
    const q = Math.min(a.quantidade || 1, batizadosNoDia.get(a.data) ?? 0);
    v.profissoes_batismos += q;
    batizadosNoDia.set(a.data, (batizadosNoDia.get(a.data) ?? 0) - q);
  }
  v.profissoes_fe = pessoas('profissao_fe') - v.profissoes_batismos;
  v.pregacoes = conta('pregacao');
  v.evangelizacao = conta('evangelizacao');
  v.visitas_lares = conta('visita', 'visita_enfermo', 'visita_afastado', 'culto_domestico');
  v.reunioes_oracao = db().prepare("SELECT COUNT(*) n FROM atividade_registros r JOIN atividades a ON a.id = r.atividade_id WHERE a.categoria = 'oracao' AND r.data BETWEEN ? AND ?").get(inicio, fim).n;
  v.aconselhamentos = conta('aconselhamento') + b.prepare("SELECT COUNT(*) n FROM aconselhamentos WHERE status = 'efetuado' AND ato_id IS NULL AND conselheiro_oficio_id = ? AND data BETWEEN ? AND ?").get(oficioId, inicio, fim).n;
  v.capelania = conta('capelania');
  v.visitas_departamentos = conta('supervisao', 'infancia', 'mocidade');

  const c = regras();
  const p = o.pessoa_id ? db().prepare('SELECT * FROM pessoas WHERE id = ?').get(o.pessoa_id) : null;
  const nome = o.pessoa_nome ?? o.nome_livre;
  v.nome = comTitulo('Rev.', nome);
  v.assinatura = v.nome;
  v.email = p?.email || o.email || '';
  if (p) {
    v.nascimento = p.nascimento ?? '';
    v.estado_civil = p.estado_civil in CAMPOS_MINISTRO.get('estado_civil').opcoes ? p.estado_civil : '';
    v.conjuge = (p.conjuge_id && db().prepare('SELECT nome FROM pessoas WHERE id = ?').get(p.conjuge_id)?.nome) || p.conjuge_nome || '';
    v.filhos = db().prepare('SELECT nome FROM pessoas WHERE pai_id = ? ORDER BY nascimento IS NULL, nascimento').all(p.id).map((f) => f.nome).join(', ');
    v.endereco = [[p.logradouro, p.numero].filter(Boolean).join(', '), p.complemento].filter(Boolean).join(' – ');
    for (const k of ['bairro', 'cidade', 'uf', 'cep']) v[k] = p[k] ?? '';
  }
  // Sem férias registradas o Rol não conclui "não teve": pode só não ter sido lançado.
  const dias = db().prepare("SELECT inicio, fim FROM licencas_pastorais WHERE oficio_id = ? AND tipo = 'ferias' AND inicio <= ? AND fim >= ?").all(oficioId, fim, inicio)
    .reduce((s, l) => s + diffDias(l.inicio < inicio ? inicio : l.inicio, l.fim > `${ano}-12-31` ? `${ano}-12-31` : l.fim) + 1, 0);
  v.ferias = dias >= 28 ? 'regular' : dias > 0 ? 'parcial' : '';
  v.igrejas = c.nome ?? '';
  v.congregacoes = congregacoesDoAno(ano).join(', ');
  v.sinodo = c.sinodo ?? '';
  v.presbiterio = o.presbiterio || c.presbiterio || '';
  const daIgreja = JSON.parse(db().prepare('SELECT valores FROM relatorios_anuais WHERE ano <= ? ORDER BY ano DESC LIMIT 1').get(ano)?.valores ?? '{}');
  v.sigla_sinodo = daIgreja.ident_sigla_sinodo ?? '';
  v.sigla_presbiterio = daIgreja.ident_sigla_presbiterio ?? '';
  v.local = c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ''}` : '';
  v.data = hojeISO();
  return v;
}

const guardado = (b, ano, oficioId) => {
  const r = b.prepare('SELECT valores, atualizado_em FROM relatorios_ministro WHERE ano = ? AND oficio_id = ?').get(ano, oficioId);
  return { valores: r ? JSON.parse(r.valores) : {}, atualizado_em: r?.atualizado_em ?? null };
};

export function relatorioMinistro(b, ano, oficioId = null) {
  const lista = ministros();
  if (!lista.length) return { ano, ministros: [], oficio: null };
  const oficio = oficioId ?? lista[0].id;
  const doRol = calcularMinistro(b, oficio, ano);
  const sv = guardado(b, ano, oficio);
  const anteriores = b.prepare('SELECT ano, valores FROM relatorios_ministro WHERE oficio_id = ? AND ano < ? ORDER BY ano DESC').all(oficio, ano).map((x) => ({ ano: x.ano, valores: JSON.parse(x.valores) }));
  return {
    ano,
    ...referencias(ano),
    ministros: lista,
    oficio,
    modelo: MODELO_MINISTRO,
    ...juntar(CAMPOS_MINISTRO, doRol, sv.valores, anteriores.map((a) => a.valores)),
    anterior: anteriores.find((a) => a.ano === ano - 1)?.valores ?? {},
    atualizado_em: sv.atualizado_em,
  };
}

export function salvarMinistro(b, ano, oficioId, novos) {
  if (!ministros().some((m) => m.id === oficioId)) throw erro(404, 'Ministro não encontrado.');
  const valores = aplicar(CAMPOS_MINISTRO, guardado(b, ano, oficioId).valores, novos);
  b.prepare(`INSERT INTO relatorios_ministro (ano, oficio_id, valores, atualizado_em) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
             ON CONFLICT(ano, oficio_id) DO UPDATE SET valores = excluded.valores, atualizado_em = excluded.atualizado_em`).run(ano, oficioId, JSON.stringify(valores));
}
