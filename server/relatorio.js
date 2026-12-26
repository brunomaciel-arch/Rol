// Relatório anual ao Presbitério (CI art. 68), no modelo da IPB (CSM-IPB):
//  • "Informações Cadastrais e Estatísticas de Comunidade Presbiteriana" — identificação,
//    estrutura, rol de membros (admissões e demissões por forma), finanças e informações finais;
//  • "Relatório do Conselho" — organização, supervisão espiritual, administrativa,
//    planejamento estratégico e patrimônio.
// Os campos marcados com `auto` são calculados do Rol e podem ser ajustados; os demais são digitados.
// Fonte das regras de preenchimento: Manual de Preenchimento dos Relatórios Eletrônicos da IPB
// (Secretaria Executiva do SC/IPB).

import { db } from './db.js';
import { cargoConselho, comTitulo, oficiosDetalhados, eventosPorPessoa, cfg as regras } from './servicos.js';
import { derivarEstado, eventosValidos } from './regras/situacao.js';
import { TIPOS } from './regras/catalogo.js';
import { hojeISO } from './regras/datas.js';
import { familias } from './visitacao.js';
import { matriculados, temClasses } from './ebd.js';

const hmt = (id, rotulo, dica) => ({ id, rotulo, tipo: 'hmt', auto: true, dica });
const num = (id, rotulo, dica, auto = false) => ({ id, rotulo, tipo: 'numero', auto, dica });
const sn = (id, rotulo, dica) => ({ id, rotulo, tipo: 'simnao', dica });
const txt = (id, rotulo, dica, linhas = 1) => ({ id, rotulo, tipo: 'texto', dica, linhas });
const moeda = (id, rotulo, dica) => ({ id, rotulo, tipo: 'moeda', dica });
const total = (id, rotulo, soma, dica) => ({ id, rotulo, tipo: 'total', soma, dica });

/** Estrutura do relatório, na ordem do modelo da IPB. */
export const MODELO = [
  {
    parte: 'estatistica',
    titulo: 'Informações Cadastrais e Estatísticas de Comunidade Presbiteriana',
    secoes: [
      { id: 'identificacao', titulo: 'I – Identificação da Igreja', especial: 'identificacao' },
      {
        id: 'estrutura',
        titulo: 'II – Estrutura da Comunidade Presbiteriana',
        grupos: [
          {
            titulo: '1. Liderança formal',
            campos: [
              num('pastores', 'Pastores', 'Só os designados nos termos do art. 33 da CI (efetivos e auxiliares).', true),
              num('licenciados', 'Licenciados', 'Licenciados nos termos do art. 124 da CI.'),
              num('presbiteros', 'Presbíteros', 'Com mandato em vigor; não conta os em disponibilidade.', true),
              num('diaconos', 'Diáconos', 'Com mandato em vigor.', true),
              num('evangelistas', 'Evangelistas', 'Obreiros-evangelistas, conforme decisão do SC/IPB 2010.'),
              num('missionarios', 'Missionários', 'Somente os que atendem ao art. 33 §4º da CI.'),
              num('candidatos', 'Candidatos', 'Somente os que atendem ao art. 116 da CI.'),
            ],
          },
          {
            titulo: '2. Estrutura do trabalho',
            campos: [
              num('congregacoes', 'Congregações da igreja', 'Congregações informadas nas fichas dos membros.', true),
              num('pontos_pregacao', 'Pontos de pregação', 'Trabalhos iniciais com o propósito de se tornarem congregações (grupos familiares não contam).'),
              num('escolas_dominicais', 'Escolas Dominicais', 'Em atividade, na sede, nas congregações e nos pontos de pregação (grupos do tipo Escola Dominical).', true),
              num('professores_ed', 'Professores da Escola Dominical', 'Participantes com a função “Professor” na Escola Dominical.', true),
              num('alunos_ed', 'Alunos da Escola Dominical (ano atual)', 'Participantes com a função “Aluno” durante o ano.', true),
              num('alunos_ed_anterior', 'Alunos da Escola Dominical (ano anterior)', undefined, true),
            ],
          },
          { titulo: '3. Departamentos internos', especial: 'departamentos', campos: [num('departamentos', 'Nº de departamentos', 'Sociedades internas, grupos familiares, comissões, juntas e ministérios em atividade (Funções da igreja).', true)] },
        ],
      },
      {
        id: 'rol',
        titulo: 'III – Rol de Membros',
        grupos: [
          {
            titulo: 'Admissão de membros comungantes',
            campos: [
              hmt('adm_com_profissao', 'Profissão de fé'),
              hmt('adm_com_profissao_batismo', 'Profissão de fé e batismo'),
              hmt('adm_com_transferencia', 'Transferência', 'Só depois de o Conselho receber a carta.'),
              hmt('adm_com_jurisdicao', 'Jurisdição', 'A pedido e ex officio (CI art. 16 d, e).'),
              hmt('adm_com_restauracao', 'Restauração'),
              hmt('adm_com_designacao', 'Designação do Presbitério', 'CI art. 48 §1º.'),
            ],
            total: 'Total de admissões (comungantes)',
          },
          {
            titulo: 'Admissão de membros não comungantes',
            campos: [hmt('adm_nc_batismo', 'Batismo'), hmt('adm_nc_transferencia', 'Transferência', 'Com os pais.'), hmt('adm_nc_jurisdicao', 'Jurisdição', 'Com os pais (ex officio).')],
            total: 'Total de admissões (não comungantes)',
          },
          {
            titulo: 'Demissão de membros comungantes',
            campos: [
              hmt('dem_com_transferencia', 'Transferência', 'Transferências efetivadas e jurisdição assumida por outra igreja.'),
              hmt('dem_com_falecimento', 'Falecimento'),
              hmt('dem_com_exclusao', 'Exclusão', 'A pedido, por ausência ou por disciplina.'),
              hmt('dem_com_ordenacao', 'Ordenação', 'Ordenados ao ministério (passam ao rol do Presbitério — CI art. 23 §3º).'),
            ],
            total: 'Total de demissões (comungantes)',
          },
          {
            titulo: 'Demissão de membros não comungantes',
            campos: [
              hmt('dem_nc_profissao', 'Profissão de fé', 'Passaram a comungantes.'),
              hmt('dem_nc_transferencia', 'Transferência', 'Com os pais.'),
              hmt('dem_nc_falecimento', 'Falecimento'),
              hmt('dem_nc_exclusao', 'Exclusão', 'Inclui demissão por maioridade e a pedido dos pais (CI art. 24 c, e).'),
            ],
            total: 'Total de demissões (não comungantes)',
          },
          {
            titulo: 'Rol',
            campos: [
              hmt('com_anterior', 'Comungantes (ano anterior)', 'Em 31 de dezembro do ano anterior.'),
              hmt('nc_anterior', 'Não comungantes (ano anterior)'),
              hmt('com_atual', 'Comungantes (ano atual)', 'Em 31 de dezembro (ou hoje, no ano em curso). Sem o rol separado.'),
              hmt('nc_atual', 'Não comungantes (ano atual)'),
              hmt('rol_separado', 'Rol separado', 'Paradeiro ignorado (CI art. 23 §2º).'),
            ],
            especial: 'resumoRol',
          },
        ],
      },
      {
        id: 'financas',
        titulo: 'IV – Informações Financeiras',
        subtitulo: 'Movimento financeiro do ano (dados da Tesouraria)',
        grupos: [
          { titulo: 'Saldo anterior', campos: [moeda('saldo_anterior', 'Saldo anterior', 'Saldo trazido do ano anterior.')] },
          {
            titulo: 'Receitas',
            campos: [
              moeda('rec_dizimos', 'Dízimos e ofertas', 'Dízimos, contribuições regulares e ofertas sem destinação específica.'),
              moeda('rec_especificas', 'Ofertas específicas', 'Ofertas com destinação (patrimônio, construção, causas de terceiros), empréstimos recebidos, rendimentos e recuperação de despesas.'),
              total('rec_total', 'Total da receita anual', ['rec_dizimos', 'rec_especificas']),
              total('rec_grande_total', 'Grande total', ['rec_total', 'saldo_anterior']),
            ],
          },
          {
            titulo: 'Despesas',
            campos: [
              moeda('desp_patrimonio', 'Patrimônio', 'Construção, aquisição de imóveis, instrumentos, máquinas, equipamentos e móveis.'),
              moeda('desp_causas_locais', 'Causas locais', 'Folha, manutenção do culto, material, assistência social, aluguel, contas, impostos, sociedades internas, eventos, previdência, seguros.'),
              moeda('desp_evangelismo', 'Evangelismo local', 'Divulgação, material, pregadores, transporte, locais e programas de mídia.'),
              moeda('desp_missoes', 'Missões', 'Sustento e apoio a missões e missionários.'),
              moeda('desp_sustento', 'Sustento pastoral', 'Côngruas e Fundo de Amparo Pastoral (FAP).'),
              moeda('desp_verba_presbiterial', 'Verba presbiterial', 'Total transferido ao Presbitério no ano.'),
              moeda('desp_dizimo_sc', 'Dízimo ao Supremo Concílio', '10% de dízimos e ofertas (sem as ofertas específicas).'),
              total('desp_total', 'Total da despesa anual', ['desp_patrimonio', 'desp_causas_locais', 'desp_evangelismo', 'desp_missoes', 'desp_sustento', 'desp_verba_presbiterial', 'desp_dizimo_sc']),
              moeda('saldo_seguinte', 'Saldo para o ano seguinte'),
              total('desp_grande_total', 'Grande total', ['desp_total', 'saldo_seguinte']),
            ],
          },
        ],
      },
      {
        id: 'finais',
        titulo: 'V – Informações Finais',
        grupos: [
          {
            titulo: 'Secretário do Conselho',
            campos: [
              { ...txt('sec_nome', 'Nome'), auto: true },
              { ...txt('sec_endereco', 'Endereço completo'), auto: true },
              { ...txt('sec_celular', 'Celular'), auto: true },
              { ...txt('sec_telefone', 'Telefone fixo'), auto: true },
              { ...txt('sec_email', 'E-mail'), auto: true },
            ],
          },
          { titulo: 'Local e data', campos: [{ ...txt('local', 'Local'), auto: true }, { id: 'data', rotulo: 'Data', tipo: 'data', auto: true }] },
        ],
      },
    ],
  },
  {
    parte: 'conselho',
    titulo: 'Relatório do Conselho',
    secoes: [
      {
        id: 'organizacao',
        titulo: '2.1 – Organização',
        grupos: [
          {
            campos: [
              txt('imoveis', 'Imóveis documentados', 'Casas, apartamentos, terrenos e templos da igreja e das congregações.', 3),
              sn('inventario_moveis', 'Inventário de móveis e utensílios', 'Bens móveis da igreja e das congregações.'),
              { ...sn('atualizacao_rol', 'Atualização do rol de membros', 'Admissões e demissões apuradas no fim do ano.'), auto: true },
              sn('irenda', 'Declaração de Imposto de Renda', 'Obrigatória mesmo com a imunidade tributária.'),
              sn('rais', 'RAIS', 'Anual para toda igreja com CNPJ, com ou sem empregados.'),
              sn('dirf', 'DIRF'),
              sn('inventario_atualizado', 'Inventário atualizado'),
              num('congregacoes_c', 'Quantas congregações', undefined, true),
            ],
          },
        ],
      },
      {
        id: 'espiritual',
        titulo: '2.2 – Supervisão espiritual',
        grupos: [
          {
            titulo: '1. Adoração e comunhão',
            campos: [
              num('ceia_grupos', 'Nº de celebrações da Santa Ceia', 'Na igreja e nas congregações (atos pastorais “Ministração da Ceia”).', true),
              num('ceia_individuos', 'Santa Ceia a indivíduos', 'Ministrada a quem não pôde ir ao culto (atos “Ceia a enfermo”).', true),
            ],
          },
          {
            titulo: '2. Evangelização e missões',
            campos: [
              num('atividades_evangelisticas', 'Nº de atividades evangelísticas', 'Atos pastorais de evangelização/missões no ano.', true),
              num('textos_distribuidos', 'Textos distribuídos', 'Bíblias, Novos Testamentos, folhetos e outras publicações.'),
              sn('missao_jmn', 'Trabalho missionário com a JMN'),
              sn('missao_apmt', 'Trabalho missionário com a APMT'),
              sn('missao_pmc', 'Trabalho missionário com o PMC'),
              txt('missao_outra', 'Outra parceria missionária', 'Projeto, missão ou missionário fora da JMN, APMT e PMC.'),
            ],
          },
          {
            titulo: '3. Educação e aperfeiçoamento (capacitações realizadas)',
            campos: [
              num('cap_professores', 'Para professores de Escola Dominical'),
              num('cap_musica', 'Para equipe de música'),
              num('cap_oficiais', 'Para oficiais (presbíteros e diáconos)'),
              num('cap_lideranca', 'Para liderança', 'Comissões, sociedades, tesouraria, secretaria.'),
              num('grupos_corais', 'Nº de grupos corais'),
              num('conjuntos_musicais', 'Nº de conjuntos musicais', 'Aprovados pelo Conselho.'),
            ],
          },
          {
            titulo: '4. Ação social e visitação',
            campos: [
              num('atos_beneficentes', 'Nº de atos beneficentes', 'Pela Junta Diaconal e demais departamentos.'),
              num('visitas_oficiais', 'Nº de visitas feitas por presbíteros e diáconos', 'Visitas realizadas no Plano de visitação.', true),
            ],
          },
        ],
      },
      {
        id: 'administrativa',
        titulo: '2.3 – Supervisão administrativa',
        grupos: [
          {
            campos: [
              sn('dizimo_dizimos', 'Dízimo dos dízimos', 'Enviado fielmente à Tesouraria da IPB durante o ano.'),
              num('reunioes_conselho', 'Reuniões do Conselho', 'Do Conselho e do Tribunal do Conselho (atas do ano).', true),
              num('reunioes_junta', 'Reuniões da Junta Diaconal'),
              num('reunioes_assembleia', 'Reuniões da Assembleia Geral', 'Ordinárias e extraordinárias registradas.', true),
              num('reunioes_mesa', 'Reuniões da Mesa Administrativa da Congregação Presbiterial'),
              num('reunioes_comissao_contas', 'Reuniões da Comissão de Exame de Contas', 'O Modelo de Estatuto prevê reuniões trimestrais.'),
              sn('balancetes_aprovados', 'Houve exame e aprovação dos balancetes da Tesouraria'),
              { ...num('mandatos_vencer', 'Oficiais com mandato a vencer (no próximo ano)', 'Presbíteros e diáconos cujo mandato termina no ano seguinte.', true) },
              sn('livros_sociedades', 'Houve aprovação dos livros e relatórios das Sociedades Internas'),
              sn('conselheiros_sociedades', 'Houve nomeação de conselheiros para as Sociedades Internas'),
              sn('causas_extralocais', 'Houve contribuição para causas extralocais'),
              sn('previdencia_pastores', 'Contribuiu com a previdência social dos pastores'),
              txt('reforma_construcao', 'Reforma e/ou construção em projeto ou em andamento', undefined, 2),
            ],
          },
        ],
      },
      {
        id: 'planejamento',
        titulo: '2.4 – Planejamento estratégico',
        grupos: [
          {
            campos: [
              sn('tem_planejamento', 'A igreja tem planejamento estratégico?'),
              txt('objetivos_alcancados', 'Objetivos alcançados', undefined, 3),
              txt('objetivos_nao_alcancados', 'Objetivos não alcançados', undefined, 3),
            ],
          },
        ],
      },
      {
        id: 'patrimonio',
        titulo: '2.5 – Patrimônio',
        grupos: [{ campos: [sn('seguro', 'A igreja tem seguro do bem patrimonial?'), sn('alvara', 'Tem alvará de funcionamento?'), sn('bombeiros', 'Tem licença do Corpo de Bombeiros?'), sn('certificado_digital', 'Tem certificado digital?')] }],
      },
    ],
  },
];

export const CAMPOS = new Map(MODELO.flatMap((p) => p.secoes.flatMap((s) => (s.grupos ?? []).flatMap((g) => g.campos ?? []))).map((c) => [c.id, c]));

// ------------------------------------------------------------------ cálculo a partir do Rol
const ADM_COM = { profissao_fe: 'profissao', profissao_fe_batismo: 'profissao_batismo', carta_recebida: 'transferencia', jurisdicao_pedido: 'jurisdicao', jurisdicao_ex_officio: 'jurisdicao', restauracao: 'restauracao', designacao_presbiterio: 'designacao' };
const ADM_NC = { batismo_infancia: 'batismo', transferencia_pais: 'transferencia', jurisdicao_pais: 'jurisdicao' };
const DEM = { transferencia_efetivada: 'transferencia', jurisdicao_outra_igreja: 'transferencia', falecimento: 'falecimento', exclusao_pedido: 'exclusao', exclusao_ausencia: 'exclusao', exclusao_disciplina: 'exclusao', ordenacao_ministro: 'ordenacao', maioridade: 'exclusao', solicitacao_pais: 'exclusao' };

const vazio = () => ({ h: 0, m: 0, t: 0 });
const somar = (alvo, genero) => {
  alvo.t++;
  if (genero === 'M') alvo.h++;
  else if (genero === 'F') alvo.m++;
};

export function referencias(ano) {
  const hoje = hojeISO();
  const fim = `${ano}-12-31` > hoje ? hoje : `${ano}-12-31`;
  return { inicio: `${ano}-01-01`, fim, fimAnterior: `${ano - 1}-12-31`, emCurso: `${ano}-12-31` > hoje };
}

/** Pessoas e lançamentos lidos uma vez, para calcular vários anos seguidos. */
export const baseRol = () => ({ c: regras(), eventos: eventosPorPessoa(), pessoas: db().prepare('SELECT * FROM pessoas').all() });

/** Rol no fim do ano e do anterior, admissões e demissões por forma, e a lista de quem entrou e saiu. */
export function movimentoRol(ano, { c, eventos, pessoas } = baseRol()) {
  const { inicio, fim, fimAnterior } = referencias(ano);
  const v = {};
  for (const [id, campo] of CAMPOS) if (campo.tipo === 'hmt') v[id] = vazio();
  const pessoasDoAno = [];
  const restauracoes = vazio();
  let transcricoes = 0;
  for (const p of pessoas) {
    const evs = eventos.get(p.id) ?? [];
    if (!evs.length) continue;
    for (const [ref, com, nc] of [[fimAnterior, 'com_anterior', 'nc_anterior'], [fim, 'com_atual', 'nc_atual']]) {
      const e = derivarEstado(p, evs, c, ref);
      if (!e.noRol) continue;
      if (e.rolSeparadoDesde) {
        if (ref === fim) somar(v.rol_separado, p.genero);
        continue;
      }
      somar(v[e.rol === 'comungante' ? com : nc], p.genero);
    }
    const validos = eventosValidos(evs);
    validos.forEach((ev, i) => {
      if (ev.data < inicio || ev.data > fim) return;
      const t = TIPOS[ev.tipo];
      if (!t) return;
      const antes = derivarEstado(p, validos.slice(0, i), c, ev.data);
      const anotar = (sentido) => pessoasDoAno.push({ id: p.id, nome: p.nome, genero: p.genero, nascimento: p.nascimento, tipo: ev.tipo, rotulo: t.rotulo, data: ev.data, sentido });
      if (t.grupo === 'admissao') {
        if (t.estatistica === false) {
          transcricoes++;
          return;
        }
        if (ADM_COM[ev.tipo]) {
          somar(v[`adm_com_${ADM_COM[ev.tipo]}`], p.genero);
          if (ev.tipo === 'restauracao' && antes.noRol) somar(restauracoes, p.genero);
          // Não comungante que professa a fé sai do rol de menores (CI art. 24 d).
          if (antes.noRol && antes.rol === 'nao_comungante' && ['profissao_fe', 'profissao_fe_batismo'].includes(ev.tipo)) somar(v.dem_nc_profissao, p.genero);
          // Quem já estava no rol (menor que professa a fé, afastado restaurado) não é gente nova.
          anotar(antes.noRol ? 'interna' : 'entrada');
        } else if (ADM_NC[ev.tipo]) {
          somar(v[`adm_nc_${ADM_NC[ev.tipo]}`], p.genero);
          anotar('entrada');
        }
      } else if (DEM[ev.tipo] && antes.noRol) {
        const rol = antes.rol === 'comungante' ? 'com' : 'nc';
        const motivo = DEM[ev.tipo] === 'ordenacao' && rol === 'nc' ? 'transferencia' : DEM[ev.tipo];
        somar(v[`dem_${rol}_${motivo}`], p.genero);
        anotar('saida');
      }
    });
  }
  return { valores: v, transcricoes, restauracoes, pessoas: pessoasDoAno.sort((a, b) => (a.data < b.data ? -1 : 1)) };
}

export function calcular(ano) {
  const { inicio, fim, fimAnterior } = referencias(ano);
  const base = baseRol();
  const { c, pessoas } = base;
  const rol = movimentoRol(ano, base);
  const v = rol.valores;
  const transcricoes = rol.transcricoes;
  const restauracoesNoRol = rol.restauracoes.t;

  // ---- Liderança formal (na data de referência)
  const oficios = oficiosDetalhados(fim);
  v.pastores = oficios.filter((o) => o.oficio === 'ministro' && o.ativos.some((m) => ['pastor_efetivo', 'pastor_designado', 'pastor_auxiliar'].includes(m.funcao))).length;
  v.presbiteros = oficios.filter((o) => o.oficio === 'presbitero' && o.situacao === 'exercicio').length;
  v.diaconos = oficios.filter((o) => o.oficio === 'diacono' && o.situacao === 'exercicio').length;

  // ---- Estrutura do trabalho
  const membrosAtuais = new Set(familias(fim).flatMap((f) => f.membros.map((m) => m.id)));
  const congregacoes = new Set(pessoas.filter((p) => p.congregacao && membrosAtuais.has(p.id)).map((p) => p.congregacao.trim().toLowerCase()));
  v.congregacoes = congregacoes.size;
  v.congregacoes_c = congregacoes.size;
  const grupos = db().prepare('SELECT * FROM grupos WHERE ativo = 1').all();
  const ebd = grupos.filter((g) => g.tipo === 'ebd').map((g) => g.id);
  const participacoes = (ids, de, ate, funcao) =>
    ids.length
      ? db()
          .prepare(`SELECT COUNT(DISTINCT COALESCE(pessoa_id, nome_livre)) n FROM grupo_participacoes WHERE grupo_id IN (${ids.map(() => '?').join(',')})
                    AND (inicio IS NULL OR inicio <= ?) AND (fim IS NULL OR fim >= ?) ${funcao ? 'AND lower(funcao) LIKE ?' : ''}`)
          .get(...ids, ate, de, ...(funcao ? [`%${funcao}%`] : [])).n
      : 0;
  // Escola Dominical: matrículas nas classes; sem classes, os participantes do grupo em Funções da igreja.
  const naEbd = (papel, de, ate) => (temClasses() ? matriculados(papel, de, ate) : participacoes(ebd, de, ate, papel));
  v.escolas_dominicais = ebd.length || (temClasses() ? 1 : 0);
  v.professores_ed = naEbd('professor', fim, fim);
  v.alunos_ed = naEbd('aluno', inicio, fim);
  v.alunos_ed_anterior = matriculados('aluno', `${ano - 1}-01-01`, fimAnterior) || participacoes(ebd, `${ano - 1}-01-01`, fimAnterior, 'aluno');
  const departamentos = grupos
    .filter((g) => g.tipo !== 'ebd')
    .map((g) => ({ id: g.id, nome: g.sigla ? `${g.sigla} – ${g.nome.replace(new RegExp(`^${g.sigla}\\s*[-–]?\\s*`), '')}` : g.nome, membros: participacoes([g.id], fim, fim, null) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  v.departamentos = departamentos.length;

  // ---- Relatório do Conselho
  const contaAtos = (tipo) => db().prepare('SELECT COUNT(*) n FROM atos_pastorais WHERE tipo = ? AND data >= ? AND data <= ?').get(tipo, inicio, fim).n;
  v.ceia_grupos = contaAtos('santa_ceia');
  v.ceia_individuos = contaAtos('ceia_enfermo');
  v.atividades_evangelisticas = contaAtos('evangelizacao');
  v.visitas_oficiais = db().prepare("SELECT COUNT(*) n FROM visitas WHERE status = 'realizada' AND visitante_tipo IN ('presbitero','diacono') AND realizada_em >= ? AND realizada_em <= ?").get(inicio, fim).n;
  const reunioesAtas = db().prepare("SELECT COUNT(*) n FROM atas WHERE tipo IN ('ordinaria','extraordinaria') AND data >= ? AND data <= ?").get(inicio, fim).n;
  const reunioesAtos = db().prepare("SELECT COUNT(DISTINCT data) n FROM atos_pastorais WHERE tipo = 'reuniao_concilio' AND subtipo = 'conselho' AND data >= ? AND data <= ?").get(inicio, fim).n;
  v.reunioes_conselho = Math.max(reunioesAtas, reunioesAtos);
  v.reunioes_assembleia = db().prepare('SELECT COUNT(*) n FROM assembleias WHERE data >= ? AND data <= ?').get(inicio, fim).n;
  const vencer = db()
    .prepare(`SELECT COALESCE(p.nome, o.nome_livre) AS nome, o.oficio, m.fim_previsto FROM mandatos m JOIN oficios o ON o.id = m.oficio_id LEFT JOIN pessoas p ON p.id = o.pessoa_id
              WHERE m.funcao IN ('presbitero','diacono') AND m.encerrado_em IS NULL AND m.fim_previsto >= ? AND m.fim_previsto <= ? ORDER BY m.fim_previsto`)
    .all(`${ano + 1}-01-01`, `${ano + 1}-12-31`);
  v.mandatos_vencer = vencer.length;
  v.atualizacao_rol = 'sim';

  // ---- Informações finais
  const sec = cargoConselho('Secretário', fim);
  const sp = sec?.pessoa_id ? db().prepare('SELECT * FROM pessoas WHERE id = ?').get(sec.pessoa_id) : null;
  v.sec_nome = sec?.nome ?? '';
  v.sec_endereco = sp ? [[sp.logradouro, sp.numero].filter(Boolean).join(', '), sp.complemento, sp.bairro, [sp.cidade, sp.uf].filter(Boolean).join('/'), sp.cep && `CEP ${sp.cep}`].filter(Boolean).join(' – ') : '';
  const celular = (t) => /^\D*\d{2}\D*9\d{4}/.test(String(t || '').replace(/^\D*55/, ''));
  const tels = sp ? [sp.telefone, sp.telefone2].filter(Boolean) : [];
  v.sec_celular = tels.find(celular) ?? tels[0] ?? '';
  v.sec_telefone = tels.find((t) => t !== v.sec_celular) ?? '';
  v.sec_email = sp?.email ?? '';
  v.local = c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ''}` : '';
  v.data = hojeISO();

  return {
    valores: v,
    departamentos,
    mandatosVencer: vencer.map((m) => ({ nome: comTitulo(m.oficio === 'presbitero' ? 'Presb.' : 'Diác.', m.nome), fim: m.fim_previsto })),
    conferencia: { transcricoes, restauracoesNoRol },
  };
}

// ------------------------------------------------------------------ valores salvos e totais
export function salvos(ano) {
  const r = db().prepare('SELECT valores, atualizado_em FROM relatorios_anuais WHERE ano = ?').get(ano);
  return { valores: r ? JSON.parse(r.valores) : {}, atualizado_em: r?.atualizado_em ?? null };
}

const numero = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Totais (receitas, despesas, admissões, demissões) e conferência do rol. */
export function totais(valores) {
  const t = {};
  for (const [id, campo] of CAMPOS) {
    if (campo.tipo !== 'total') continue;
    // os totais podem depender de outros totais (grande total = total + saldo)
    t[id] = campo.soma.reduce((s, k) => s + numero(t[k] ?? valores[k]), 0);
  }
  const soma = (prefixo) => {
    const s = vazio();
    for (const [id, campo] of CAMPOS) {
      if (campo.tipo !== 'hmt' || !id.startsWith(prefixo)) continue;
      const x = valores[id] ?? vazio();
      s.h += numero(x.h);
      s.m += numero(x.m);
      s.t += numero(x.t);
    }
    return s;
  };
  t.adm_com = soma('adm_com_');
  t.adm_nc = soma('adm_nc_');
  t.dem_com = soma('dem_com_');
  t.dem_nc = soma('dem_nc_');
  const dif = (a, b) => ({ h: a.h - b.h, m: a.m - b.m, t: a.t - b.t });
  t.dif_com = dif(t.adm_com, t.dem_com);
  t.dif_nc = dif(t.adm_nc, t.dem_nc);
  const ca = valores.com_atual ?? vazio();
  const na = valores.nc_atual ?? vazio();
  t.rol_atual = { h: numero(ca.h) + numero(na.h), m: numero(ca.m) + numero(na.m), t: numero(ca.t) + numero(na.t) };
  return t;
}

/** Junta calculado e salvo: o salvo (digitado/ajustado) prevalece. */
export function relatorio(ano) {
  const calc = calcular(ano);
  const sv = salvos(ano);
  const valores = { ...calc.valores };
  const ajustados = [];
  for (const [id, valor] of Object.entries(sv.valores)) {
    if (!CAMPOS.has(id)) continue;
    valores[id] = valor;
    if (CAMPOS.get(id).auto && JSON.stringify(valor) !== JSON.stringify(calc.valores[id])) ajustados.push(id);
  }
  const t = totais(valores);
  // Conferência: anterior + admissões − demissões deve dar o rol atual (comungantes).
  const esperado = numero(valores.com_anterior?.t) + t.adm_com.t - t.dem_com.t;
  const esperadoNc = numero(valores.nc_anterior?.t) + t.adm_nc.t - t.dem_nc.t;
  const conferencia = {
    comungantes: { esperado, informado: numero(valores.com_atual?.t) },
    naoComungantes: { esperado: esperadoNc, informado: numero(valores.nc_atual?.t) },
    ...calc.conferencia,
  };
  const igreja = db().prepare('SELECT * FROM igreja WHERE id = 1').get();
  return {
    ano,
    ...referencias(ano),
    modelo: MODELO,
    igreja,
    valores,
    calculados: calc.valores,
    ajustados,
    totais: t,
    departamentos: calc.departamentos,
    mandatosVencer: calc.mandatosVencer,
    conferencia,
    atualizado_em: sv.atualizado_em,
  };
}

/** Valida e grava os valores digitados/ajustados. `null` em um campo volta ao valor calculado. */
export function salvar(ano, novos) {
  const atuais = salvos(ano).valores;
  for (const [id, valor] of Object.entries(novos ?? {})) {
    const campo = CAMPOS.get(id);
    if (!campo || campo.tipo === 'total') continue;
    if (valor === null || valor === undefined || valor === '') {
      delete atuais[id];
      continue;
    }
    let v = valor;
    if (campo.tipo === 'numero') v = Math.max(0, Math.round(Number(valor)) || 0);
    else if (campo.tipo === 'moeda') v = Math.round((Number(valor) || 0) * 100) / 100;
    else if (campo.tipo === 'hmt') {
      const h = Math.max(0, Math.round(Number(valor.h) || 0));
      const m = Math.max(0, Math.round(Number(valor.m) || 0));
      const t = Math.max(h + m, Math.round(Number(valor.t) || 0));
      v = { h, m, t };
    } else if (campo.tipo === 'simnao') v = ['sim', 'nao', 'parcial'].includes(valor) ? valor : null;
    else if (campo.tipo === 'data') v = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null;
    else v = String(valor).slice(0, campo.linhas > 1 ? 2000 : 300);
    if (v === null) delete atuais[id];
    else atuais[id] = v;
  }
  db().prepare(`INSERT INTO relatorios_anuais (ano, valores, atualizado_em) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                ON CONFLICT(ano) DO UPDATE SET valores = excluded.valores, atualizado_em = excluded.atualizado_em`).run(ano, JSON.stringify(atuais));
}
