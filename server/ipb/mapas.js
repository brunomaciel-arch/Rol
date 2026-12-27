// Onde cada resposta entra nos modelos da IPB:
//  • igreja:   "Relatório do Conselho ou Mesa Administrativa", "Anexo – Congregação" e
//              "Informações Cadastrais e Estatísticas" (CSM-IPB 2021 v.8.0);
//  • ministro: "Relatório do Ministro Presbiteriano" (CSM/IPB 2022 v2.0).
// Cada mapa recebe `v(id)` e devolve TODAS as células do formulário (vazias = null) e as caixas marcadas.

import { serial } from './planilha.js';

/** "Rua das Palmeiras, 100 – Sala 2" → ["Rua das Palmeiras", "100", "Sala 2"] */
export function separarNumero(endereco) {
  const t = String(endereco ?? '').trim();
  const m = /^(.*?\D),?\s+(?:n[º°o.]*\s*)?(\d+[A-Za-z]?|s\/?n)(?:\s*[,–—-]\s*(\S.*))?$/i.exec(t.replace(/\s*,\s*/g, ', '));
  // Número seguido de texto sem vírgula é parte do nome ("Av. 7 de Setembro").
  return m ? [m[1].replace(/,\s*$/, '').trim(), m[2], m[3]?.trim() ?? ''] : [t, '', ''];
}
/** "(19) 3200-0000" → ["(19)", "3200-0000"] */
export function separarDdd(tel) {
  const d = String(tel ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length !== 10 && d.length !== 11) return ['', String(tel ?? '')];
  const n = d.slice(2);
  return [`(${d.slice(0, 2)})`, `${n.slice(0, n.length - 4)}-${n.slice(-4)}`];
}
const data = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') ? serial(iso) : null);
const dataTexto = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? '') ? iso.split('-').reverse().join('/') : null);
const cep = (x) => String(x ?? '').replace(/^\D*(\d{5})\D*(\d{3})\D*$/, '$1-$2') || null;
const n = (x) => (typeof x === 'number' ? x : null);

function marcador(v) {
  const marcas = [];
  return {
    marcas,
    simNao: (id, sim, nao) => {
      if (v(id) === 'sim') marcas.push(sim);
      else if (v(id) === 'nao' && nao) marcas.push(nao);
    },
    um: (id, opcoes) => {
      if (opcoes[v(id)]) marcas.push(opcoes[v(id)]);
    },
  };
}

const cabecalho = (v, ano, nome) => ({
  R3: ano, L4: v('ident_sinodo'), AC4: v('ident_sigla_sinodo'), L5: v('ident_presbiterio'), AC5: v('ident_sigla_presbiterio'),
  [nome]: v('ident_nome'), C9: v('ident_logradouro'), V9: v('ident_numero'), AA9: v('ident_complemento'),
  C10: v('ident_bairro'), K10: v('ident_cidade'), S10: v('ident_uf'), U10: cep(v('ident_cep')), Y10: v('ident_caixa_postal'), AB10: cep(v('ident_caixa_postal_cep')),
  E12: dataTexto(v('ident_data_organizacao')), K12: v('ident_cnpj'), U12: v('ident_site'),
});

/** Relatório do Conselho ou Mesa Administrativa; serve também para o anexo de congregação (mesmos lugares). */
export function mapaConselho(v, ano) {
  const m = marcador(v);
  const [ddd, tel] = separarDdd(v('ident_telefone'));
  const vencer = [v('mandatos_presbiteros'), v('mandatos_diaconos')];
  m.simNao('imoveis_documentados', 'I15', 'K15');
  m.simNao('irenda', 'V15');
  m.simNao('rais', 'Y15');
  m.simNao('dirf', 'AB15');
  m.simNao('inventario_moveis', 'I16', 'K16');
  m.simNao('inventario_atualizado', 'T16', 'V16');
  m.simNao('atualizacao_rol', 'I17', 'K17');
  m.simNao('missao_jmn', 'H24');
  m.simNao('missao_apmt', 'L24');
  m.simNao('missao_pmc', 'P24');
  m.simNao('plantacao_igrejas', 'V24');
  m.simNao('cap_professores', 'M27', 'O27');
  m.simNao('cap_musica', 'M28', 'O28');
  m.simNao('cap_oficiais', 'M29', 'O29');
  m.simNao('cap_lideranca', 'M30', 'O30');
  m.simNao('dizimo_dizimos', 'O35', 'S35');
  m.simNao('balancetes_aprovados', 'L41', 'N41');
  if (vencer.some((x) => typeof x === 'number')) m.marcas.push(vencer.some((x) => x > 0) ? 'AA41' : 'AC41');
  m.simNao('livros_sociedades', 'L42', 'N42');
  m.simNao('conselheiros_sociedades', 'L43', 'N43');
  m.simNao('causas_extralocais', 'L44', 'N44');
  m.simNao('previdencia_pastores', 'L45', 'N45');
  m.simNao('fap', 'S45', 'U45');
  m.simNao('ipb_prev', 'AA45', 'AC45');
  m.simNao('tem_planejamento', 'L51', 'N51');
  m.simNao('seguro', 'K61', 'M61');
  m.simNao('alvara', 'K62', 'M62');
  m.simNao('bombeiros', 'Z61', 'AB61');
  m.simNao('certificado_digital', 'Z62', 'AB62');
  return {
    celulas: {
      ...cabecalho(v, ano, 'G8'), D11: ddd, E11: tel, K11: v('ident_email'),
      U17: n(v('congregacoes')), K20: n(v('ceia_grupos')), X20: n(v('ceia_individuos')), I22: n(v('atividades_evangelisticas')),
      I23: n(v('textos_biblias')), O23: n(v('textos_nt')), R23: n(v('textos_folhetos')), X23: n(v('textos_outros')), H25: v('missao_outra'),
      Y27: n(v('grupos_corais')), Y28: n(v('conjuntos_musicais')), Y29: n(v('discipulados')),
      M32: n(v('atos_beneficentes')), V32: n(v('atos_outros')), M33: n(v('visitas_oficiais')), V33: n(v('visitas_outros')),
      M36: n(v('reunioes_conselho')), M37: n(v('reunioes_junta')), M38: n(v('reunioes_assembleia')), M39: n(v('reunioes_mesa')), M40: n(v('reunioes_comissao_contas')),
      T42: n(vencer[0]), Z42: n(vencer[1]), R44: v('mandatos_quais'), A47: v('reforma_projeto'), P47: v('reforma_andamento'),
      A53: v('objetivos_alcancados'), A57: v('objetivos_nao_alcancados'), I64: v('local'), T64: data(v('data')),
    },
    marcas: m.marcas,
  };
}

const RECEITAS = ['dizimos', 'ofertas', 'missionarias', 'especificas', 'financeiras', 'emprestimos', 'parcerias', 'outras'];
const DESPESAS = ['patrimonio', 'causas_locais', 'evangelismo', 'missoes', 'social', 'sustento', 'verba_presbiterial', 'dizimo_sc', 'emprestimos', 'outras'];
const DEPARTAMENTOS = ['ucp', 'upa', 'ump', 'saf', 'uph', 'outras'];

export function mapaCadastro(v, ano) {
  const cel = { ...cabecalho(v, ano, 'F8'), T12: v('ident_site') };
  delete cel.U12;
  const [ddd, tel] = separarDdd(v('ident_telefone'));
  const [ddd2, tel2] = separarDdd(v('ident_telefone2'));
  Object.assign(cel, { D11: ddd, E11: tel, K11: ddd2 && ddd2 !== ddd ? `${ddd2} ${tel2}` : tel2, T11: v('ident_email') });
  ['pastores', 'licenciados', 'presbiteros', 'diaconos', 'evangelistas', 'missionarios', 'candidatos'].forEach((k, i) => (cel[`E${15 + i}`] = n(v(k))));
  ['congregacoes', 'pontos_pregacao', 'escolas_dominicais', 'professores_ed', 'alunos_ed', 'alunos_ed_anterior'].forEach((k, i) => (cel[`Q${15 + i}`] = n(v(k))));
  DEPARTAMENTOS.forEach((k, i) => {
    cel[`Y${16 + i}`] = n(v(`dep_${k}_n`));
    cel[`AB${16 + i}`] = n(v(`dep_${k}_m`));
  });
  const hm = (id, ch, cm, l) => {
    cel[`${ch}${l}`] = v(id)?.h ?? 0;
    cel[`${cm}${l}`] = v(id)?.m ?? 0;
  };
  ['profissao', 'profissao_batismo', 'transferencia', 'jurisdicao', 'restauracao', 'designacao'].forEach((k, i) => hm(`adm_com_${k}`, 'I', 'K', 25 + i));
  ['transferencia', 'falecimento', 'exclusao', 'ordenacao'].forEach((k, i) => hm(`dem_com_${k}`, 'I', 'K', 31 + i));
  ['batismo', 'transferencia', 'jurisdicao'].forEach((k, i) => hm(`adm_nc_${k}`, 'X', 'Z', 25 + i));
  ['profissao', 'transferencia', 'falecimento', 'exclusao'].forEach((k, i) => hm(`dem_nc_${k}`, 'X', 'Z', 31 + i));
  hm('rol_separado', 'I', 'K', 35);
  hm('com_anterior', 'I', 'K', 37);
  hm('nc_anterior', 'X', 'Z', 36);
  cel.H45 = n(v('saldo_anterior'));
  cel.W45 = n(v('prev_saldo_anterior'));
  RECEITAS.forEach((k, i) => {
    cel[`H${47 + i}`] = n(v(`rec_${k}`));
    cel[`W${47 + i}`] = n(v(`prev_rec_${k}`));
  });
  DESPESAS.forEach((k, i) => {
    cel[`H${59 + i}`] = n(v(`desp_${k}`));
    cel[`W${59 + i}`] = n(v(`prev_desp_${k}`));
  });
  const [cd, cn] = separarDdd(v('sec_celular'));
  // O formulário tem um DDD só, o do celular: outro DDD vai junto do número.
  const semDdd = (tel) => {
    const [d, t] = separarDdd(tel);
    return d && d !== cd ? `${d} ${t}` : t;
  };
  Object.assign(cel, {
    F74: v('sec_nome'), C75: v('sec_logradouro'), V75: v('sec_numero'), AA75: v('sec_complemento'), C76: v('sec_bairro'), K76: v('sec_cidade'), S76: v('sec_uf'),
    U76: cep(v('sec_cep')), Y76: v('sec_caixa_postal'), AB76: cep(v('sec_caixa_postal_cep')), C77: cd, E77: cn, K77: semDdd(v('sec_telefone')), P77: semDdd(v('sec_telefone_igreja')), V77: v('sec_email'), I79: v('local'), T79: data(v('data')),
  });
  return { celulas: cel, marcas: [] };
}

export function mapaMinistro(v, ano) {
  const m = marcador(v);
  m.um('estado_civil', { casado: 'B7', solteiro: 'C7', viuvo: 'D7', divorciado: 'E7' });
  m.um('dedicacao', { integral: 'C12', parcial: 'D12' });
  m.um('ferias', { regular: 'G12', parcial: 'H12', nao_teve: 'I12' });
  m.simNao('aposentadoria_oficial', 'C13', 'D13');
  m.simNao('aposentadoria_privada', 'G13', 'H13');
  m.simNao('plano_saude', 'C14', 'D14');
  m.simNao('inss_congruas', 'I14', 'J14');
  m.simNao('previdencia_privada', 'D15', 'E15');
  m.simNao('piso_presbiterio', 'I15', 'J15');
  [['lid', 34], ['nut', 58], ['ass', 75], ['pro', 94], ['outras', 103]].forEach(([k, l]) => m.um(`${k}_resultado`, { aquem: `A${l}`, razoaveis: `D${l}`, muito_bons: `G${l}` }));
  const textos = { lid: [30, 32, 36, 38], nut: [54, 56, 60, 62], ass: [71, 73, 78, 80], pro: [90, 92, 96, 98] };
  const cel = {};
  for (const [k, ls] of Object.entries(textos)) ['desafios', 'atuacao', 'plano_igreja', 'plano_pessoal'].forEach((q, i) => (cel[`A${ls[i]}`] = v(`${k}_${q}`)));
  return {
    celulas: {
      ...cel, B2: v('sinodo'), H2: v('sigla_sinodo'), J2: ano, B3: v('presbiterio'), H3: v('sigla_presbiterio'), B5: v('nome'), J5: data(v('nascimento')), B6: v('email'),
      B8: v('conjuge'), J8: n(v('dependentes')), B9: v('filhos'), B10: v('endereco'), B11: v('bairro'), E11: v('cidade'), H11: v('uf'), J11: cep(v('cep')), B18: v('igrejas'), C19: v('congregacoes'),
      D41: n(v('santas_ceias')), H41: n(v('batismos_infantis')), D42: n(v('bencaos_nupciais')), H42: n(v('profissoes_fe')), D43: n(v('funerais')), H43: n(v('profissoes_batismos')),
      A46: v('ministerio_art37'), A49: v('atuacao_conciliar'),
      B65: n(v('pregacoes')), D65: n(v('evangelizacao')), F65: n(v('discipulado')), H65: n(v('artigos')), J65: n(v('producao_online')), B66: v('doutrinacao_outros'),
      E83: n(v('visitas_lares')), I83: n(v('aconselhamentos')), E84: n(v('reunioes_oracao')), I84: n(v('capelania')), E85: n(v('visitas_pontos')), I85: n(v('visitas_departamentos')),
      A101: v('outras_atividades'), A106: v('outras_informacoes'), C108: v('local'), F108: dataTexto(v('data')), D110: v('assinatura'),
    },
    marcas: m.marcas,
  };
}

/**
 * `comuns`: ano, sínodo e presbitério, que o presbitério pode distribuir já escritos (não são dados de ninguém
 * e o Rol escreve os seus por cima); `encolher`: respostas de uma linha só, cuja letra diminui se preciso.
 *
 * Como reconhecer cada modelo: rótulos que têm de estar no lugar (senão as respostas cairiam no campo errado).
 */
export const MODELOS = {
  igreja: {
    comuns: ['R3', 'L4', 'AC4', 'L5', 'AC5'],
    rotulo: 'Relatório da igreja', versao: 'CSM-IPB 2021, versão 8.0',
    mapas: [mapaConselho, mapaConselho, mapaCadastro],
    encolher: [['H25', 'R44'], ['H25', 'R44'], ['K77', 'P77']],
    marcos: [
      [0, 'I1', 'RELATÓRIO DO CONSELHO'], [0, 'A20', '2.1.1.'], [0, 'A35', '3.1.'], [0, 'A46', '3.13.'], [0, 'A56', '4.3.'], [0, 'A62', '5.2.'],
      [1, 'A8', 'Nome  da Congregação'], [1, 'A33', '2.4.2.'], [1, 'A62', '5.2.'],
      [2, 'A21', 'Candidatos'], [2, 'B34', 'Ordenação'], [2, 'A54', 'Outras Receitas'], [2, 'A68', 'Outras Despesas'], [2, 'A74', 'Secretário do Conselho'],
    ],
  },
  ministro: {
    comuns: ['B2', 'H2', 'J2', 'B3', 'H3'],
    rotulo: 'Relatório do ministro', versao: 'CSM/IPB 2022, versão 2.0',
    mapas: [mapaMinistro],
    centralizar: ['C108:D109', 'F108:H109', 'D110:H111'],
    marcos: [[0, 'A5', 'NOME'], [0, 'A19', 'Congregação'], [0, 'A43', 'Funerais'], [0, 'A66', 'Outros'], [0, 'A85', 'Pontos de Pregação'], [0, 'A97', '5.'], [0, 'B110', 'Assinatura do Ministro']],
  },
};
