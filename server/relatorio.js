// Relatório anual ao Presbitério (CI art. 68), nos modelos da IPB (CSM-IPB):
//  • "Relatório do Conselho ou Mesa Administrativa";
//  • "Anexo – Congregação da Igreja";
//  • "Informações Cadastrais e Estatísticas de Comunidade Presbiteriana".
// Cada comunidade tem o seu arquivo: a igreja usa o Relatório do Conselho e o cadastro dela; cada congregação
// da igreja, o Anexo e o cadastro dela.
// Os campos marcados com `auto` vêm do Rol e podem ser ajustados; os demais são digitados.
// Fonte das regras de contagem: Manual de Preenchimento dos Relatórios Eletrônicos da IPB
// (Secretaria Executiva do SC/IPB).

import { db, erro } from './db.js';
import { cargoConselho, oficiosDetalhados, eventosPorPessoa, cfg as regras, comTitulo } from './servicos.js';
import { derivarEstado, eventosValidos } from './regras/situacao.js';
import { TIPOS } from './regras/catalogo.js';
import { hojeISO } from './regras/datas.js';
import { familias } from './visitacao.js';
import { matriculados, temClasses } from './ebd.js';
import { aplicar, camposDe, dia, hmt, juntar, moeda, num, sn, total, txt } from './campos.js';
import { separarNumero } from './ipb/mapas.js';

const auto = (c) => ({ ...c, auto: true });
const opcional = (c) => ({ ...c, opcional: true });
const repete = (c) => ({ ...c, auto: true, repete: true });
const daIgreja = (c) => ({ ...c, daIgreja: true });

const RECEITAS = [
  ['dizimos', 'Dízimos', 'Contribuições regulares dos membros.'],
  ['ofertas', 'Ofertas', 'Ofertas avulsas, sem destinação específica.'],
  ['missionarias', 'Ofertas missionárias', 'Destinadas a missões e missionários.'],
  ['especificas', 'Ofertas específicas', 'Com outra destinação: patrimônio, construção, campanhas, causas de terceiros.'],
  ['financeiras', 'Receitas financeiras', 'Rendimentos de aplicações.'],
  ['emprestimos', 'Empréstimos IPB / JPEF'],
  ['parcerias', 'Parcerias'],
  ['outras', 'Outras receitas'],
];
const DESPESAS = [
  ['patrimonio', 'Patrimônio', 'Construção, aquisição de imóveis, instrumentos, máquinas, equipamentos e móveis.'],
  ['causas_locais', 'Causas locais', 'Folha, manutenção do culto, material, aluguel, contas, impostos, sociedades internas, eventos, seguros.'],
  ['evangelismo', 'Evangelismo local', 'Divulgação, material, pregadores, transporte, locais e programas de mídia.'],
  ['missoes', 'Missões', 'Sustento e apoio a missões e missionários.'],
  ['social', 'Ação social', 'Assistência aos necessitados e atos da Junta Diaconal.'],
  ['sustento', 'Sustento pastoral', 'Côngruas e Fundo de Amparo Pastoral (FAP).'],
  ['verba_presbiterial', 'Verba presbiterial', 'Total transferido ao Presbitério no ano.'],
  ['dizimo_sc', 'Dízimo ao Supremo Concílio', '10% de dízimos e ofertas, sem as missionárias e as específicas.'],
  ['emprestimos', 'Empréstimos IPB / JPEF'],
  ['outras', 'Outras despesas'],
];
/** Movimento do ano (p = '') ou previsão do ano seguinte (p = 'prev_'): mesmas linhas e mesmas contas. */
const financas = (p) => {
  const linha = p ? (c) => opcional({ ...c, dica: undefined }) : (c) => c;
  return [
    { campos: [linha(moeda(`${p}saldo_anterior`, 'Saldo do ano anterior', p ? undefined : 'Saldo trazido do ano anterior.'))] },
    {
      titulo: 'Receitas',
      campos: [
        ...RECEITAS.map(([k, r, d]) => linha(moeda(`${p}rec_${k}`, r, d))),
        total(`${p}rec_total`, 'Total da receita anual', RECEITAS.map(([k]) => `${p}rec_${k}`)),
        total(`${p}rec_grande_total`, 'Grande total', [`${p}rec_total`, `${p}saldo_anterior`]),
      ],
    },
    {
      titulo: 'Despesas',
      campos: [
        ...DESPESAS.map(([k, r, d]) => linha(moeda(`${p}desp_${k}`, r, d))),
        total(`${p}desp_total`, 'Total da despesa anual', DESPESAS.map(([k]) => `${p}desp_${k}`)),
        total(`${p}saldo_calculado`, 'Saldo para o ano seguinte', [`${p}rec_grande_total`], undefined, { menos: [`${p}desp_total`] }),
        total(`${p}desp_grande_total`, 'Grande total', [`${p}desp_total`, `${p}saldo_calculado`]),
        ...(p ? [] : [opcional(moeda('saldo_seguinte', 'Saldo nas contas em 31/12', 'Só para conferência: o modelo da IPB calcula o saldo; este é o que há de fato no caixa e no banco.'))]),
      ],
    },
  ];
};
const DEPARTAMENTOS = [['ucp', 'UCP'], ['upa', 'UPA'], ['ump', 'UMP'], ['saf', 'SAF'], ['uph', 'UPH'], ['outras', 'Outras']];

/** Estrutura do relatório: as respostas dos três formulários da IPB, sem repetir o que é comum. */
export const MODELO = [
  {
    parte: 'conselho',
    titulo: 'Relatório do Conselho ou Mesa Administrativa',
    secoes: [
      {
        id: 'organizacao',
        titulo: 'Organização',
        grupos: [
          {
            campos: [
              sn('imoveis_documentados', 'Os imóveis estão documentados?'),
              sn('inventario_moveis', 'Há inventário dos móveis e utensílios?'),
              sn('inventario_atualizado', 'O inventário está atualizado?'),
              auto(sn('atualizacao_rol', 'Os róis de membros estão atualizados?', 'Admissões e demissões apuradas no fim do ano.')),
              sn('irenda', 'Apresentou a declaração de Imposto de Renda?', 'Obrigatória mesmo com a imunidade tributária.'),
              sn('rais', 'Apresentou a RAIS?'),
              sn('dirf', 'Apresentou a DIRF?'),
              daIgreja(num('congregacoes', 'Quantas congregações da igreja?', 'As que aparecem na aba Congregações. Vai também na estatística.', true)),
            ],
          },
        ],
      },
      {
        id: 'espiritual',
        titulo: 'Supervisão espiritual',
        grupos: [
          {
            titulo: 'Adoração e comunhão',
            campos: [
              num('ceia_grupos', 'Celebrações da Santa Ceia', 'Dos atos pastorais.', true),
              num('ceia_individuos', 'Santa Ceia a indivíduos', 'Levada a quem não pôde ir ao culto. Dos atos pastorais.', true),
            ],
          },
          {
            titulo: 'Evangelização e missões',
            campos: [
              num('atividades_evangelisticas', 'Atividades evangelísticas', 'Das Atividades e dos atos pastorais (no mesmo dia, contam uma vez).', true),
              num('textos_biblias', 'Bíblias distribuídas'),
              num('textos_nt', 'Novos Testamentos distribuídos'),
              num('textos_folhetos', 'Folhetos distribuídos'),
              num('textos_outros', 'Outras literaturas distribuídas'),
              sn('missao_jmn', 'Trabalho missionário com a JMN'),
              sn('missao_apmt', 'Trabalho missionário com a APMT'),
              sn('missao_pmc', 'Parceria com o PMC'),
              sn('plantacao_igrejas', 'Plantação de igrejas'),
              opcional({ ...txt('missao_outra', 'Outra participação missionária', 'Projeto, missão ou missionário fora da JMN, da APMT e do PMC.'), max: 110 }),
            ],
          },
          {
            titulo: 'Educação e aperfeiçoamento',
            campos: [
              sn('cap_professores', 'Houve capacitação de professores da Escola Dominical?'),
              sn('cap_musica', 'Houve capacitação da equipe de música?'),
              sn('cap_oficiais', 'Houve capacitação de oficiais?'),
              sn('cap_lideranca', 'Houve capacitação da liderança?', 'Comissões, sociedades, tesouraria, secretaria.'),
              num('grupos_corais', 'Grupos corais'),
              num('conjuntos_musicais', 'Conjuntos musicais', 'Aprovados pelo Conselho.'),
              num('discipulados', 'Discipulados realizados'),
            ],
          },
          {
            titulo: 'Ação social e visitação',
            campos: [
              num('atos_beneficentes', 'Atos beneficentes da Junta Diaconal'),
              num('atos_outros', 'Atos beneficentes de outros departamentos'),
              num('visitas_oficiais', 'Visitas de presbíteros e diáconos', 'Do Plano de visitação.', true),
              num('visitas_outros', 'Visitas de outros departamentos', 'Do Plano de visitação, feitas por quem não é oficial.', true),
            ],
          },
        ],
      },
      {
        id: 'administrativa',
        titulo: 'Supervisão administrativa',
        grupos: [
          {
            titulo: 'Reuniões',
            campos: [
              daIgreja(num('reunioes_conselho', 'Reuniões do Conselho', 'Das atas; inclui o Tribunal do Conselho.', true)),
              daIgreja(num('reunioes_junta', 'Reuniões da Junta Diaconal')),
              daIgreja(num('reunioes_assembleia', 'Reuniões da Assembleia Geral', 'Das assembleias registradas.', true)),
              opcional(num('reunioes_mesa', 'Reuniões da Mesa Administrativa')),
              daIgreja(num('reunioes_comissao_contas', 'Reuniões da Comissão de Exame de Contas', 'O Modelo de Estatuto prevê reuniões trimestrais.')),
            ],
          },
          {
            titulo: 'Finanças, sociedades e oficiais',
            campos: [
              sn('dizimo_dizimos', 'Enviou fielmente o dízimo dos dízimos à Tesouraria da IPB?'),
              sn('balancetes_aprovados', 'Houve exame e aprovação dos balancetes da tesouraria?'),
              sn('livros_sociedades', 'Houve exame e aprovação dos livros e relatórios das sociedades?'),
              sn('conselheiros_sociedades', 'Houve nomeação de conselheiros às sociedades?'),
              num('mandatos_presbiteros', 'Presbíteros com mandato a vencer no ano seguinte', undefined, true),
              num('mandatos_diaconos', 'Diáconos com mandato a vencer no ano seguinte', undefined, true),
              opcional(auto({ ...txt('mandatos_quais', 'Quais oficiais?', 'Nomes de quem tem mandato a vencer. O formulário só tem uma linha para eles.'), max: 160 })),
              sn('causas_extralocais', 'Contribuiu para causas extralocais?'),
              sn('previdencia_pastores', 'Contribuiu com a previdência social do(s) pastor(es)?'),
              sn('fap', 'Contribuiu com o FAP?', 'Fundo de Amparo ao Pastor: 8% sobre a côngrua.'),
              sn('ipb_prev', 'Contribuiu com a IPB-PREV?'),
              opcional(txt('reforma_projeto', 'Reforma ou construção em projeto', undefined, 2)),
              opcional(txt('reforma_andamento', 'Reforma ou construção em andamento', undefined, 2)),
            ],
          },
        ],
      },
      {
        id: 'planejamento',
        titulo: 'Planejamento estratégico',
        grupos: [
          {
            campos: [
              sn('tem_planejamento', 'Tem planejamento estratégico?'),
              txt('objetivos_alcancados', 'Objetivos propostos e alcançados', undefined, 3),
              txt('objetivos_nao_alcancados', 'Objetivos propostos e não alcançados', 'Identifique as dificuldades.', 3),
            ],
          },
        ],
      },
      {
        id: 'patrimonio',
        titulo: 'Patrimônio',
        grupos: [
          {
            campos: [
              sn('seguro', 'Tem seguro do bem patrimonial?'),
              sn('alvara', 'Tem alvará de funcionamento?'),
              sn('bombeiros', 'Tem licença do Corpo de Bombeiros em dia?'),
              sn('certificado_digital', 'Tem certificado digital?'),
            ],
          },
        ],
      },
    ],
  },
  {
    parte: 'estatistica',
    titulo: 'Informações Cadastrais e Estatísticas de Comunidade Presbiteriana',
    secoes: [
      {
        id: 'estrutura',
        titulo: 'Estrutura da comunidade',
        grupos: [
          {
            titulo: 'Liderança formal',
            campos: [
              num('pastores', 'Pastores', 'Só efetivos, designados e auxiliares.', true),
              num('licenciados', 'Licenciados', 'CI art. 124.'),
              num('presbiteros', 'Presbíteros', 'Com mandato em vigor; não conta os em disponibilidade.', true),
              num('diaconos', 'Diáconos', 'Com mandato em vigor.', true),
              num('evangelistas', 'Evangelistas', 'Obreiros-evangelistas (SC/IPB 2010).'),
              num('missionarios', 'Missionários', 'Só os que atendem à CI art. 33 §4º.'),
              num('candidatos', 'Candidatos', 'Só os que atendem à CI art. 116.'),
            ],
          },
          {
            titulo: 'Estrutura do trabalho',
            campos: [
              num('pontos_pregacao', 'Pontos de pregação', 'Trabalhos iniciais que devem tornar-se congregações (grupos familiares não contam).'),
              num('escolas_dominicais', 'Escolas Dominicais', 'Em atividade, na sede, nas congregações e nos pontos de pregação.', true),
              num('professores_ed', 'Professores da Escola Dominical', undefined, true),
              num('alunos_ed', 'Alunos da Escola Dominical (ano atual)', 'Matriculados durante o ano.', true),
              num('alunos_ed_anterior', 'Alunos da Escola Dominical (ano anterior)', undefined, true),
            ],
          },
          {
            titulo: 'Departamentos internos',
            especial: 'departamentos',
            campos: [
              ...DEPARTAMENTOS.flatMap(([k, r]) => [num(`dep_${k}_n`, `${r}: departamentos`, undefined, true), num(`dep_${k}_m`, `${r}: membros`, undefined, true)]),
              total('departamentos', 'Total de departamentos', DEPARTAMENTOS.map(([k]) => `dep_${k}_n`), undefined, { formato: 'numero' }),
              total('dep_membros', 'Total de membros', DEPARTAMENTOS.map(([k]) => `dep_${k}_m`), undefined, { formato: 'numero' }),
            ],
          },
        ],
      },
      {
        id: 'rol',
        titulo: 'Rol de membros',
        grupos: [
          {
            titulo: 'Admissão de comungantes',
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
            titulo: 'Admissão de não comungantes',
            campos: [hmt('adm_nc_batismo', 'Batismo'), hmt('adm_nc_transferencia', 'Transferência', 'Com os pais.'), hmt('adm_nc_jurisdicao', 'Jurisdição ex officio', 'Com os pais.')],
            total: 'Total de admissões (não comungantes)',
          },
          {
            titulo: 'Demissão de comungantes',
            campos: [
              hmt('dem_com_transferencia', 'Transferência', 'Efetivadas, e jurisdição assumida por outra igreja.'),
              hmt('dem_com_falecimento', 'Falecimento'),
              hmt('dem_com_exclusao', 'Exclusão', 'A pedido, por ausência ou por disciplina.'),
              hmt('dem_com_ordenacao', 'Ordenação', 'Passam ao rol do Presbitério (CI art. 23 §3º).'),
            ],
            total: 'Total de demissões (comungantes)',
          },
          {
            titulo: 'Demissão de não comungantes',
            campos: [
              hmt('dem_nc_profissao', 'Profissão de fé', 'Passaram a comungantes.'),
              hmt('dem_nc_transferencia', 'Transferência', 'Com os pais.'),
              hmt('dem_nc_falecimento', 'Falecimento'),
              hmt('dem_nc_exclusao', 'Exclusão', 'Inclui maioridade e a pedido dos pais (CI art. 24 c, e).'),
            ],
            total: 'Total de demissões (não comungantes)',
          },
          {
            titulo: 'Rol',
            campos: [
              hmt('com_anterior', 'Comungantes (ano anterior)', 'Em 31 de dezembro do ano anterior.'),
              hmt('nc_anterior', 'Não comungantes (ano anterior)'),
              hmt('com_atual', 'Comungantes (ano atual)', 'Em 31 de dezembro (ou hoje, no ano em curso), sem o rol separado.'),
              hmt('nc_atual', 'Não comungantes (ano atual)'),
              hmt('rol_separado', 'Rol separado', 'Paradeiro ignorado (CI art. 23 §2º).'),
            ],
            especial: 'resumoRol',
          },
        ],
      },
      { id: 'financas', titulo: 'Movimento financeiro do ano', grupos: financas('') },
      { id: 'previsao', titulo: 'Previsão orçamentária do ano seguinte', subtitulo: 'Votada pelo Conselho.', grupos: financas('prev_') },
    ],
  },
  {
    parte: 'geral',
    titulo: 'Identificação e assinatura',
    secoes: [
      {
        id: 'identificacao',
        titulo: 'Identificação',
        subtitulo: 'Vem do cadastro da igreja. O que mudar aqui vale só para este relatório.',
        grupos: [
          {
            campos: [
              auto(txt('ident_nome', 'Nome', 'Como está no estatuto.')),
              auto(txt('ident_logradouro', 'Endereço')),
              auto(txt('ident_numero', 'Número')),
              opcional(auto(txt('ident_complemento', 'Complemento'))),
              auto(txt('ident_bairro', 'Bairro')),
              auto(txt('ident_cidade', 'Cidade')),
              auto(txt('ident_uf', 'UF')),
              auto(txt('ident_cep', 'CEP')),
              opcional(repete(txt('ident_caixa_postal', 'Caixa postal'))),
              opcional(repete(txt('ident_caixa_postal_cep', 'CEP da caixa postal'))),
              auto(txt('ident_telefone', 'Telefone (com DDD)')),
              opcional(repete(txt('ident_telefone2', 'Outro telefone'))),
              auto(txt('ident_email', 'E-mail', 'Sem e-mail próprio, use o do pastor.')),
              auto(dia('ident_data_organizacao', 'Data de organização')),
              opcional(auto(txt('ident_cnpj', 'CNPJ'))),
              opcional(auto(txt('ident_site', 'Site'))),
              auto(txt('ident_sinodo', 'Sínodo')),
              repete(txt('ident_sigla_sinodo', 'Sigla do Sínodo')),
              auto(txt('ident_presbiterio', 'Presbitério')),
              repete(txt('ident_sigla_presbiterio', 'Sigla do Presbitério')),
            ],
          },
        ],
      },
      {
        id: 'secretario',
        titulo: 'Secretário do Conselho',
        grupos: [
          {
            campos: [
              ...[['nome', 'Nome'], ['logradouro', 'Endereço'], ['numero', 'Número'], ['complemento', 'Complemento', 1], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['uf', 'UF'], ['cep', 'CEP'], ['celular', 'Celular'], ['telefone', 'Telefone residencial', 1], ['telefone_igreja', 'Telefone da igreja', 1], ['email', 'E-mail']]
                .map(([k, r, op]) => ({ ...auto(txt(`sec_${k}`, r)), ...(op ? { opcional: true } : {}) })),
              opcional(repete(txt('sec_caixa_postal', 'Caixa postal'))),
              opcional(repete(txt('sec_caixa_postal_cep', 'CEP da caixa postal'))),
            ],
          },
        ],
      },
      { id: 'local', titulo: 'Local e data', grupos: [{ campos: [auto(txt('local', 'Local')), auto(dia('data', 'Data'))] }] },
    ],
  },
];

export const CAMPOS = camposDe(MODELO);
/** Na congregação, os mesmos campos; o endereço e o contato, que o Rol não guarda, repetem-se do ano anterior. */
const CAMPOS_CONGREGACAO = new Map([...CAMPOS].map(([id, c]) => [id, id.startsWith('ident_') ? { ...c, auto: true, repete: true } : c]));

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

/** Presbíteros e diáconos cujo mandato termina no ano seguinte. */
const mandatosAVencer = (ano) =>
  db()
    .prepare(`SELECT o.pessoa_id, COALESCE(p.nome, o.nome_livre) AS nome, o.oficio, m.fim_previsto FROM mandatos m JOIN oficios o ON o.id = m.oficio_id LEFT JOIN pessoas p ON p.id = o.pessoa_id
              WHERE m.funcao IN ('presbitero','diacono') AND m.encerrado_em IS NULL AND m.fim_previsto >= ? AND m.fim_previsto <= ? ORDER BY m.fim_previsto`)
    .all(`${ano + 1}-01-01`, `${ano + 1}-12-31`);
const comNomeETitulo = (m) => ({ nome: comTitulo(m.oficio === 'presbitero' ? 'Presb.' : 'Diác.', m.nome), fim: m.fim_previsto });
function resumoMandatos(vencer) {
  // Uma linha só no formulário: com muitos nomes, ficam o primeiro e o último de cada um.
  const nomes = vencer.map((m) => m.nome);
  const curtos = nomes.map((n) => n.trim().split(/\s+/)).map((n) => (n.length > 2 ? `${n[0]} ${n.at(-1)}` : n.join(' ')));
  return {
    mandatos_presbiteros: vencer.filter((m) => m.oficio === 'presbitero').length,
    mandatos_diaconos: vencer.filter((m) => m.oficio === 'diacono').length,
    mandatos_quais: (nomes.join(' / ').length <= 100 ? nomes : curtos).join(' / ').slice(0, 160),
  };
}

export function calcular(ano, base = baseRol()) {
  const { inicio, fim, fimAnterior } = referencias(ano);
  const { c } = base;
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
    .map((g) => ({ id: g.id, sigla: g.sigla?.trim().toUpperCase() ?? null, nome: g.sigla ? `${g.sigla} – ${g.nome.replace(new RegExp(`^${g.sigla}\\s*[-–]?\\s*`), '')}` : g.nome, membros: participacoes([g.id], fim, fim, null) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  for (const [k] of DEPARTAMENTOS) {
    const deste = departamentos.filter((d) => (DEPARTAMENTOS.some(([x, sigla]) => x !== 'outras' && sigla === d.sigla) ? d.sigla.toLowerCase() : 'outras') === k);
    v[`dep_${k}_n`] = deste.length;
    v[`dep_${k}_m`] = deste.reduce((t, d) => t + d.membros, 0);
  }

  // ---- Relatório do Conselho
  const contaAtos = (tipo) => db().prepare('SELECT COUNT(*) n FROM atos_pastorais WHERE tipo = ? AND data >= ? AND data <= ?').get(tipo, inicio, fim).n;
  v.ceia_grupos = contaAtos('santa_ceia');
  v.ceia_individuos = contaAtos('ceia_enfermo');
  // Um mesmo trabalho pode estar nas Atividades e nos atos pastorais: em cada dia vale o maior dos dois.
  v.atividades_evangelisticas = db()
    .prepare(`SELECT COALESCE(SUM(m), 0) n FROM (SELECT MAX(q) m FROM (
                SELECT data, COUNT(*) q FROM atos_pastorais WHERE tipo = 'evangelizacao' AND data BETWEEN :i AND :f GROUP BY data
                UNION ALL SELECT r.data, COUNT(*) FROM atividade_registros r JOIN atividades a ON a.id = r.atividade_id WHERE a.categoria = 'evangelizacao' AND r.data BETWEEN :i AND :f GROUP BY r.data
              ) GROUP BY data)`)
    .get({ i: inicio, f: fim }).n;
  const visitas = (oficiais) => db().prepare(`SELECT COUNT(*) n FROM visitas WHERE status = 'realizada' AND ${oficiais ? "visitante_tipo IN ('presbitero','diacono')" : "COALESCE(visitante_tipo, 'outro') = 'outro'"} AND realizada_em >= ? AND realizada_em <= ?`).get(inicio, fim).n;
  v.visitas_oficiais = visitas(true);
  v.visitas_outros = visitas(false);
  const reunioesAtas = db().prepare("SELECT COUNT(*) n FROM atas WHERE tipo IN ('ordinaria','extraordinaria') AND data >= ? AND data <= ?").get(inicio, fim).n;
  const reunioesAtos = db().prepare("SELECT COUNT(DISTINCT data) n FROM atos_pastorais WHERE tipo = 'reuniao_concilio' AND subtipo = 'conselho' AND data >= ? AND data <= ?").get(inicio, fim).n;
  v.reunioes_conselho = Math.max(reunioesAtas, reunioesAtos);
  v.reunioes_assembleia = db().prepare('SELECT COUNT(*) n FROM assembleias WHERE data >= ? AND data <= ?').get(inicio, fim).n;
  const vencer = mandatosAVencer(ano);
  Object.assign(v, resumoMandatos(vencer));
  v.atualizacao_rol = 'sim';

  // ---- Identificação e assinatura
  const ig = db().prepare('SELECT * FROM igreja WHERE id = 1').get();
  for (const k of ['nome', 'complemento', 'bairro', 'cidade', 'uf', 'cep', 'telefone', 'email', 'data_organizacao', 'cnpj', 'site', 'sinodo', 'presbiterio']) v[`ident_${k}`] = ig[k] ?? '';
  const [rua, n, resto] = separarNumero(ig.endereco);
  Object.assign(v, { ident_logradouro: rua, ident_numero: n });
  // O que vem depois do número costuma ser o bairro (que tem campo próprio) ou o complemento.
  if (!v.ident_complemento && resto && resto.toLowerCase() !== v.ident_bairro.toLowerCase()) v.ident_complemento = resto;
  const sec = cargoConselho('Secretário', fim);
  const sp = sec?.pessoa_id ? db().prepare('SELECT * FROM pessoas WHERE id = ?').get(sec.pessoa_id) : null;
  v.sec_nome = sec?.nome ?? '';
  for (const k of ['logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep', 'email']) v[`sec_${k}`] = sp?.[k] ?? '';
  const celular = (t) => /^\D*\d{2}\D*9\d{4}/.test(String(t || '').replace(/^\D*55/, ''));
  const tels = sp ? [sp.telefone, sp.telefone2].filter(Boolean) : [];
  v.sec_celular = tels.find(celular) ?? tels[0] ?? '';
  v.sec_telefone = tels.find((t) => t !== v.sec_celular) ?? '';
  v.sec_telefone_igreja = ig.telefone ?? '';
  v.local = c.cidade ? `${c.cidade}${c.uf ? `/${c.uf}` : ''}` : '';
  v.data = hojeISO();

  return {
    valores: v,
    departamentos,
    mandatosVencer: vencer.map(comNomeETitulo),
    conferencia: { transcricoes, restauracoesNoRol },
  };
}

// ------------------------------------------------------------------ valores salvos e totais
const chaveCongregacao = (nome) => String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^congregacao\s+(da|de|do|das|dos)?\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'congregacao';

/** Até a 1.7 alguns campos eram um só ou tinham outro tipo: aproveita o que dá sem adivinhar. */
function deVersaoAnterior(v) {
  const r = { ...v };
  const passar = (de, para, fn = (x) => x) => {
    if (de in r && !(para in r)) r[para] = fn(r[de]);
  };
  passar('textos_distribuidos', 'textos_outros');
  passar('reforma_construcao', 'reforma_projeto');
  for (const k of ['cap_professores', 'cap_musica', 'cap_oficiais', 'cap_lideranca']) if (typeof r[k] === 'number') r[k] = r[k] > 0 ? 'sim' : 'nao';
  for (const [k, x] of Object.entries(r)) if (x === 'parcial') delete r[k];
  return r;
}

export function salvos(ano) {
  const r = db().prepare('SELECT valores, anexos, atualizado_em FROM relatorios_anuais WHERE ano = ?').get(ano);
  return { valores: r ? deVersaoAnterior(JSON.parse(r.valores)) : {}, anexos: r ? JSON.parse(r.anexos || '{}') : {}, atualizado_em: r?.atualizado_em ?? null };
}

const numero = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Totais (receitas, despesas, admissões, demissões) e conferência do rol. */
export function totais(valores) {
  const t = {};
  const centavos = (x) => Math.round(x * 100) / 100;
  for (const [id, campo] of CAMPOS) {
    if (campo.tipo !== 'total') continue;
    // os totais podem depender de outros totais (grande total = total + saldo)
    const somar = (ids) => ids.reduce((s, k) => s + numero(t[k] ?? valores[k]), 0);
    t[id] = centavos(somar(campo.soma) - somar(campo.menos ?? []));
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

/** Congregações do ano: as que têm membros no rol e as acrescentadas à mão (menos as retiradas). */
function listaCongregacoes(ano, { pessoas } = baseRol(), anexos = salvos(ano).anexos) {
  const noRol = new Set(familias(referencias(ano).fim).flatMap((f) => f.membros.map((m) => m.id)));
  const lista = new Map(pessoas.filter((p) => p.congregacao?.trim() && noRol.has(p.id)).map((p) => [chaveCongregacao(p.congregacao), p.congregacao.trim()]).map(([chave, nome]) => [chave, { chave, nome, doRol: true }]));
  for (const [chave, a] of Object.entries(anexos)) if (!lista.has(chave)) lista.set(chave, { chave, nome: a.nome, doRol: false });
  return [...lista.values()].filter((x) => !anexos[x.chave]?.oculta).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Nomes das congregações do relatório daquele ano (para o relatório do ministro). */
export const congregacoesDoAno = (ano) => listaCongregacoes(ano).map((a) => a.nome);

/** O que o Rol sabe de uma congregação, pelos membros que têm o nome dela na ficha. */
function calcularCongregacao(ano, { chave, nome }, base, igreja) {
  const { inicio, fim, fimAnterior } = referencias(ano);
  const v = { ident_nome: /^congrega/i.test(nome) ? nome : `Congregação ${nome}`, atualizacao_rol: 'sim' };
  // Do mesmo presbitério, com o mesmo secretário (o do Conselho da igreja): pode ser trocado.
  for (const id of CAMPOS.keys()) if (/^(sec_|local$|data$|ident_(sigla_)?(sinodo|presbiterio)$)/.test(id)) v[id] = igreja[id];
  const daqui = base.pessoas.filter((p) => p.congregacao?.trim() && chaveCongregacao(p.congregacao) === chave);
  if (!daqui.length) return { valores: v, mandatosVencer: [], conferencia: { transcricoes: 0, restauracoesNoRol: 0 } };
  const ids = new Set(daqui.map((p) => p.id));
  const rol = movimentoRol(ano, { ...base, pessoas: daqui });
  Object.assign(v, rol.valores);
  const emExercicio = (oficio) => oficiosDetalhados(fim).filter((o) => o.oficio === oficio && o.situacao === 'exercicio' && ids.has(o.pessoa_id)).length;
  v.presbiteros = emExercicio('presbitero');
  v.diaconos = emExercicio('diacono');
  const vencer = mandatosAVencer(ano).filter((m) => ids.has(m.pessoa_id));
  Object.assign(v, resumoMandatos(vencer));
  const visitas = db().prepare("SELECT pessoa_id, visitante_tipo FROM visitas WHERE status = 'realizada' AND realizada_em BETWEEN ? AND ?").all(inicio, fim).filter((x) => ids.has(x.pessoa_id));
  v.visitas_oficiais = visitas.filter((x) => ['presbitero', 'diacono'].includes(x.visitante_tipo)).length;
  v.visitas_outros = visitas.filter((x) => (x.visitante_tipo ?? 'outro') === 'outro').length;
  // Escola Dominical: só quando há matrículas de gente da congregação (sem elas, o Rol não sabe se há escola lá).
  const alunos = (papel, de, ate) => new Set(db().prepare('SELECT pessoa_id FROM ebd_matriculas WHERE papel = ? AND inicio <= ? AND (fim IS NULL OR fim >= ?)').all(papel, ate, de).map((m) => m.pessoa_id).filter((id) => ids.has(id))).size;
  const ed = { professores_ed: alunos('professor', fim, fim), alunos_ed: alunos('aluno', inicio, fim), alunos_ed_anterior: alunos('aluno', `${ano - 1}-01-01`, fimAnterior) };
  if (ed.professores_ed || ed.alunos_ed || ed.alunos_ed_anterior) Object.assign(v, ed);
  return { valores: v, mandatosVencer: vencer.map(comNomeETitulo), conferencia: { transcricoes: rol.transcricoes, restauracoesNoRol: rol.restauracoes.t } };
}

/** O relatório pronto para a tela: o que o Rol sabe, com o que foi escrito por cima. */
export function relatorio(ano) {
  const base = baseRol();
  const calc = calcular(ano, base);
  const sv = salvos(ano);
  const anteriores = db().prepare('SELECT ano FROM relatorios_anuais WHERE ano < ? ORDER BY ano DESC').all(ano).map((x) => ({ ano: x.ano, ...salvos(x.ano) }));
  const lista = listaCongregacoes(ano, base, sv.anexos);
  calc.valores.congregacoes = lista.length;
  const { valores, calculados, ajustados, doAnoAnterior } = juntar(CAMPOS, calc.valores, sv.valores, anteriores.map((a) => a.valores));
  const anexos = lista.map((x) => {
    const { valores: doRol, ...resto } = calcularCongregacao(ano, x, base, valores);
    const antes = anteriores.map((a) => ({ ano: a.ano, valores: a.anexos[x.chave]?.valores ?? {} }));
    return { ...x, ...resto, ...juntar(CAMPOS_CONGREGACAO, doRol, sv.anexos[x.chave]?.valores ?? {}, antes.map((a) => a.valores)), anterior: antes.find((a) => a.ano === ano - 1)?.valores ?? {} };
  });
  const t = totais(valores);
  // Conferência: anterior + admissões − demissões deve dar o rol atual (comungantes).
  const esperado = numero(valores.com_anterior?.t) + t.adm_com.t - t.dem_com.t;
  const esperadoNc = numero(valores.nc_anterior?.t) + t.adm_nc.t - t.dem_nc.t;
  const conferencia = {
    comungantes: { esperado, informado: numero(valores.com_atual?.t) },
    naoComungantes: { esperado: esperadoNc, informado: numero(valores.nc_atual?.t) },
    // Até a 1.7, "Dízimos e ofertas" era uma linha só.
    dizimosJuntos: sv.valores.rec_dizimos > 0 && !('rec_ofertas' in sv.valores),
    ...calc.conferencia,
  };
  return {
    ano,
    ...referencias(ano),
    modelo: MODELO,
    igreja: db().prepare('SELECT nome FROM igreja WHERE id = 1').get(),
    valores,
    calculados,
    ajustados,
    doAnoAnterior,
    anterior: anteriores.find((a) => a.ano === ano - 1)?.valores ?? {},
    anexos,
    totais: t,
    departamentos: calc.departamentos,
    mandatosVencer: calc.mandatosVencer,
    conferencia,
    atualizado_em: sv.atualizado_em,
  };
}

function gravar(ano, valores, anexos) {
  db().prepare(`INSERT INTO relatorios_anuais (ano, valores, anexos, atualizado_em) VALUES (?, ?, ?, strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                ON CONFLICT(ano) DO UPDATE SET valores = excluded.valores, anexos = excluded.anexos, atualizado_em = excluded.atualizado_em`).run(ano, JSON.stringify(valores), JSON.stringify(anexos));
}

/** Valida e grava os valores digitados/ajustados. `null` em um campo volta ao valor do Rol. */
export function salvar(ano, novos) {
  const sv = salvos(ano);
  const valores = aplicar(CAMPOS, sv.valores, novos);
  gravar(ano, valores, sv.anexos);
}

/** Anexo de uma congregação: grava respostas, acrescenta ou retira. */
export function salvarAnexo(ano, chave, { valores, oculta } = {}) {
  const sv = salvos(ano);
  const atual = listaCongregacoes(ano).find((a) => a.chave === chave);
  if (!atual) throw erro(404, 'Congregação não encontrada neste relatório.');
  const a = sv.anexos[chave] ?? { nome: atual.nome, valores: {} };
  sv.anexos[chave] = { nome: a.nome ?? atual.nome, valores: aplicar(CAMPOS_CONGREGACAO, a.valores ?? {}, valores), ...(oculta ? { oculta: true } : {}) };
  gravar(ano, sv.valores, sv.anexos);
}

export function acrescentarAnexo(ano, nome) {
  const limpo = String(nome ?? '').trim().slice(0, 120);
  if (!limpo) throw erro(400, 'Informe o nome da congregação.');
  const chave = chaveCongregacao(limpo);
  if (listaCongregacoes(ano).some((a) => a.chave === chave)) throw erro(409, 'Esta congregação já está no relatório.');
  const sv = salvos(ano);
  sv.anexos[chave] = { nome: limpo, valores: sv.anexos[chave]?.valores ?? {} };
  gravar(ano, sv.valores, sv.anexos);
  return chave;
}

// ------------------------------------------------------------------ Excel e PDF da IPB
/** Uma função de respostas por aba do modelo (Conselho ou Mesa, Anexo, Cadastro e Estatística), de uma só comunidade. */
export function respostas(r, chaveCong = null) {
  if (chaveCong) {
    const a = r.anexos.find((x) => x.chave === chaveCong);
    if (!a) throw erro(404, 'Congregação não encontrada neste relatório.');
    const dela = (id) => a.valores[id];
    return [null, dela, dela];
  }
  const geral = (id) => r.valores[id];
  return [geral, null, geral];
}
