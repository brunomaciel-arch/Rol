// Modelos de texto: cartas, certidões, declarações e atas do Conselho.
//
// Um modelo é um texto com campos entre chaves duplas — {{nome}}, {{igreja}}, {{data_extenso}} —
// preenchidos com os dados da igreja, da pessoa e do documento. Nas atas, {{^chave}} marca o ponto
// de uma nota de rodapé (o Regulamento para Confecção de Atas exige notas para número, data e hora
// de início, presentes e ausentes, ata anterior, cada assunto e o encerramento — art. 6º §9º V).
//
// Os modelos padrão abaixo seguem o Regulamento para Confecção de Atas dos Concílios da IPB
// (Manual Presbiteriano) e a praxe das igrejas; a igreja pode criar os seus a partir deles.

import { formatarBR } from './regras/datas.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const UNIDADES = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

/** Número por extenso (até 9999), para datas e numerais de atas. */
export function porExtenso(n) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0) return String(n);
  if (n < 20) return UNIDADES[n];
  if (n < 100) return DEZENAS[Math.floor(n / 10)] + (n % 10 ? ` e ${UNIDADES[n % 10]}` : '');
  if (n === 100) return 'cem';
  if (n < 1000) return CENTENAS[Math.floor(n / 100)] + (n % 100 ? ` e ${porExtenso(n % 100)}` : '');
  const mil = Math.floor(n / 1000);
  const resto = n % 1000;
  const cab = mil === 1 ? 'mil' : `${porExtenso(mil)} mil`;
  if (!resto) return cab;
  return `${cab}${resto < 100 || resto % 100 === 0 ? ' e ' : ' '}${porExtenso(resto)}`;
}

/** "Aos 10 (dez) dias do mês de dezembro de 2026" — sem o "Aos". */
export function dataExtenso(iso) {
  if (!iso) return '____';
  const [a, m, d] = iso.split('-').map(Number);
  const dia = d === 1 ? '1º (primeiro) dia' : `${d} (${porExtenso(d)}) dias`;
  return `${dia} do mês de ${MESES[m - 1]} de ${a}`;
}

/** "10 de dezembro de 2026" */
export function dataLonga(iso) {
  if (!iso) return '____';
  const [a, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1º' : d} de ${MESES[m - 1]} de ${a}`;
}

/** "19h30" a partir de "19:30". */
export function horaExtenso(h) {
  if (!h) return '____';
  const [hh, mm] = h.split(':').map(Number);
  return `${hh}h${mm ? String(mm).padStart(2, '0') : ''}`;
}

/** Numeral no feminino ("vinte e uma", "duzentas"), para horas e votos femininos. */
export const porExtensoFem = (n) => porExtenso(n).replace(/\bum\b/g, 'uma').replace(/\bdois\b/g, 'duas').replace(/entos\b/g, 'entas');

/** "vinte horas e dez minutos" a partir de "20:10". */
export function horaPorExtenso(h) {
  if (!h) return '____';
  const [hh, mm] = h.split(':').map(Number);
  return `${porExtensoFem(hh)} ${hh < 2 ? 'hora' : 'horas'}${mm ? ` e ${porExtenso(mm)} ${mm === 1 ? 'minuto' : 'minutos'}` : ''}`;
}

/** "dez de março de dois mil e vinte e cinco" */
export function diaPorExtenso(iso) {
  if (!iso) return '____';
  const [a, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? 'primeiro' : porExtenso(d)} de ${MESES[m - 1]} de ${porExtenso(a)}`;
}

export function lista(nomes) {
  const l = nomes.filter(Boolean);
  if (l.length <= 1) return l[0] ?? '';
  return `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

// ---------------------------------------------------------------- tipos de documento
export const TIPOS_DOCUMENTO = {
  carta_transferencia: { rotulo: 'Carta de transferência', titulo: 'CARTA DE TRANSFERÊNCIA', sigla: 'CT', base: 'CI art. 18–22', pedeDestino: true, registraMovimentacao: 'carta_expedida' },
  certidao_batismo: { rotulo: 'Certidão de batismo', titulo: 'CERTIDÃO DE BATISMO', sigla: 'CB', base: 'PL cap. V; CI art. 31 a' },
  certidao_profissao: { rotulo: 'Certidão de profissão de fé', titulo: 'CERTIDÃO DE PROFISSÃO DE FÉ', sigla: 'CP', base: 'CI art. 16 a–b; PL cap. VI' },
  declaracao_membro: { rotulo: 'Declaração de membro', titulo: 'DECLARAÇÃO', sigla: 'DM', base: 'CI art. 11–12' },
  carta_recomendacao: { rotulo: 'Carta de recomendação', titulo: 'CARTA DE RECOMENDAÇÃO', sigla: 'CR', base: 'Praxe (apresentação a outra igreja, sem transferência)', pedeDestino: true },
};

export const TIPOS_ATA = {
  ata_conselho: { rotulo: 'Ata do Conselho — texto corrido' },
  ata_conselho_secoes: { rotulo: 'Ata do Conselho — seções em destaque' },
  auto_correcao: { rotulo: 'Auto de correção, emenda ou acréscimo' },
  termo_abertura: { rotulo: 'Termo de abertura do livro' },
  termo_encerramento: { rotulo: 'Termo de encerramento do livro' },
};

// ---------------------------------------------------------------- modelos padrão
export const MODELOS_PADRAO = {
  carta_transferencia: {
    categoria: 'documento',
    nome: 'Carta de transferência (padrão)',
    corpo:
      'Ao Conselho da {{destino}}.\n\n' +
      'Amados irmãos, graça e paz da parte de Deus, nosso Pai, e do Senhor Jesus Cristo.\n\n' +
      'O Conselho da {{igreja}} certifica que {{tratamento}} {{nome}}, nascid{{o_a}} em {{nascimento}}{{filiacao_frase}}, ' +
      'é membro {{tipo_membro}} desta igreja, em plena comunhão, tendo sido recebid{{o_a}} em {{data_admissao}} por {{forma_admissao}}. ' +
      'A seu pedido, concedemos-lhe a presente carta de transferência e {{o_a_pron}} recomendamos ao vosso cuidado pastoral e comunhão.' +
      '{{dependentes_frase}}\n\n' +
      'Rogamos a gentileza de nos comunicarem o recebimento, a fim de que seja efetivada a transferência em nosso rol. ' +
      'Esta carta é válida por {{validade_meses}} meses a contar desta data (CI art. 21).\n\n' +
      'Fraternalmente, em Cristo.',
  },
  certidao_batismo: {
    categoria: 'documento',
    nome: 'Certidão de batismo (padrão)',
    corpo:
      'Certificamos, para os devidos fins, que {{nome}}, nascid{{o_a}} em {{nascimento}}{{filiacao_frase}}, ' +
      'recebeu o santo batismo em {{batismo_data}}, {{batismo_local}}{{batismo_oficiante_frase}}, ' +
      'em nome do Pai, do Filho e do Espírito Santo, conforme os registros desta igreja.\n\n' +
      'Por ser verdade, firmamos a presente certidão.',
  },
  certidao_profissao: {
    categoria: 'documento',
    nome: 'Certidão de profissão de fé (padrão)',
    corpo:
      'Certificamos, para os devidos fins, que {{nome}}, nascid{{o_a}} em {{nascimento}}{{filiacao_frase}}, ' +
      'tendo sido examinad{{o_a}} pelo Conselho quanto à sua fé, ao conhecimento do evangelho e à prática da vida cristã, ' +
      'fez pública profissão de fé em {{data_profissao}}, perante a {{igreja}}{{profissao_batismo_frase}}, ' +
      'sendo arrolad{{o_a}} como membro comungante.\n\n' +
      'Por ser verdade, firmamos a presente certidão.',
  },
  declaracao_membro: {
    categoria: 'documento',
    nome: 'Declaração de membro (padrão)',
    corpo:
      'Declaramos, para os devidos fins, que {{nome}}, nascid{{o_a}} em {{nascimento}}, ' +
      'é membro {{tipo_membro}} da {{igreja}}, {{situacao_frase}}, arrolad{{o_a}} desde {{data_admissao}}.\n\n' +
      'Por ser verdade, firmamos a presente declaração.',
  },
  carta_recomendacao: {
    categoria: 'documento',
    nome: 'Carta de recomendação (padrão)',
    corpo:
      'À {{destino}}.\n\n' +
      'Amados irmãos, graça e paz.\n\n' +
      'Apresentamos e recomendamos {{tratamento}} {{nome}}, membro {{tipo_membro}} da {{igreja}}, em plena comunhão, ' +
      'que estará entre vós por algum tempo. Pedimos que {{o_a_pron}} recebais no Senhor, como convém aos santos, ' +
      'e que {{o_a_pron}} acolhais em vossa comunhão.\n\n' +
      'Esta carta não transfere a condição de membro, que permanece nesta igreja.\n\n' +
      'Fraternalmente, em Cristo.',
  },
  ata_conselho: {
    categoria: 'ata',
    nome: 'Ata de reunião do Conselho (padrão — Regulamento de Atas da IPB)',
    corpo:
      'Ata número {{numero}}{{^inicio}} da reunião {{tipo_reuniao}} do Conselho da {{igreja}}. ' +
      'Aos {{data_extenso}}, às {{hora_inicio}}, {{local_frase}}, reuniu-se {{tipo_reuniao_adv}} o Conselho da {{igreja}}, ' +
      'sob a presidência do {{presidente}}, estando presentes {{presentes}}{{^presencas}}{{ausentes_frase}}. ' +
      '{{quorum_frase}} O presidente abriu a reunião, sendo a oração inicial dirigida por {{oracao_inicial}}{{devocional_frase}}. ' +
      '{{ata_anterior_frase}}{{^ata_anterior}} {{itens}} ' +
      'Nada mais havendo a tratar, o presidente encerrou a reunião às {{hora_fim}}, com oração final dirigida por {{oracao_final}}{{^encerramento}}, ' +
      'e eu, {{secretario}}, {{secretario_funcao}}, lavrei a presente ata, que, depois de lida e aprovada, será assinada por mim e pelo presidente.',
  },
  // Redação com subtítulos, usada em atas de concílios (art. 18: itens bem definidos, com destaque).
  ata_conselho_secoes: {
    categoria: 'ata',
    nome: 'Ata com seções em destaque (padrão — Regulamento de Atas, art. 18)',
    corpo:
      '**ATA Nº {{numero}} DA REUNIÃO {{tipo_reuniao_maiusculas}} DO CONSELHO DA {{igreja_maiusculas}}.**{{^inicio}} ' +
      '{{as_hora_inicio}} do dia {{dia_extenso}} ({{data}}), {{local_frase}},{{^local}} sob a presidência do {{presidente}}, reúne-se {{tipo_reuniao_adv}} o Conselho da {{igreja}}. ' +
      '**COMPOSIÇÃO DA MESA:** _Presidente_: {{presidente}}; _{{secretario_cargo}}_: {{secretario}}. ' +
      '**VERIFICAÇÃO DE PRESENÇA:**{{^presencas}} {{presencas_secoes}} {{quorum_secoes}} ' +
      '**EXERCÍCIO DEVOCIONAL:** {{devocional_secoes}} ' +
      '**ATA ANTERIOR:**{{^ata_anterior}} {{ata_anterior_frase}} {{itens}} ' +
      '**ENCERRAMENTO:**{{^encerramento}} Nada mais havendo a tratar, o presidente encerra a reunião às {{hora_fim_extenso}}, com oração feita {{oracao_final_por}}. ' +
      'E, para constar, eu, {{secretario}}, {{secretario_funcao}}, lavro a presente ata, que, depois de lida e aprovada, será assinada por mim e pelo presidente.',
  },
  auto_correcao: {
    categoria: 'ata',
    nome: 'Auto de correção, emenda ou acréscimo (padrão)',
    corpo:
      'AUTO DE {{tipo_auto}}{{^inicio}}. Na ata número {{numero_ref}}, de {{data_ref}}, {{correcao}} ' +
      'E, para constar, eu, {{secretario}}, {{secretario_funcao}}, lavrei o presente auto, nos termos do art. 15 do Regulamento para Confecção de Atas.',
  },
  termo_abertura: {
    categoria: 'ata',
    nome: 'Termo de abertura (Regulamento de Atas, art. 3º §1º)',
    corpo:
      'TERMO DE ABERTURA. Este livro, contendo {{folhas}} folhas eletronicamente numeradas e rubricadas, servirá para o registro das atas do Conselho da {{igreja}}{{livro_tipo_frase}}, ' +
      'sendo este livro de número {{livro_numero}}. {{presidente}}, {{cidade}}, {{data}}.',
  },
  termo_encerramento: {
    categoria: 'ata',
    nome: 'Termo de encerramento (Regulamento de Atas, art. 3º §2º)',
    corpo:
      'TERMO DE ENCERRAMENTO. Este livro, contendo {{folhas}} folhas eletronicamente numeradas e rubricadas, serviu para o registro das atas do Conselho da {{igreja}}{{livro_tipo_frase}}, ' +
      'sendo este livro de número {{livro_numero}}. {{presidente}}, {{cidade}}, {{data}}.',
  },
};

/** Campos disponíveis em cada tipo (para a tela de edição de modelos). */
export const CAMPOS_MODELO = {
  documento: {
    nome: 'Nome completo da pessoa', tratamento: '“o irmão” / “a irmã”', o_a: '“o” ou “a” (nascido/nascida)', o_a_pron: '“o” ou “a” (pronome: recomendamos-o/a)',
    nascimento: 'Data de nascimento', filiacao_frase: '“, filho(a) de … e …” (se houver)', tipo_membro: 'comungante / não comungante',
    data_admissao: 'Data da recepção no rol', forma_admissao: 'Forma de recepção', situacao_frase: 'situação atual (em plena comunhão…)',
    batismo_data: 'Data do batismo', batismo_local: 'Igreja do batismo', batismo_oficiante_frase: '“, oficiado pelo …”',
    data_profissao: 'Data da profissão de fé', profissao_batismo_frase: '“, ocasião em que também foi batizado(a)”',
    destino: 'Igreja de destino', dependentes_frase: 'Filhos menores que acompanham a carta', validade_meses: 'Validade da carta (meses)',
    igreja: 'Nome da igreja', cidade: 'Cidade', data: 'Data de emissão (10/12/2026)', data_longa: 'Data de emissão por extenso',
  },
  ata: {
    numero: 'Número da ata', tipo_reuniao: 'ordinária / extraordinária', tipo_reuniao_adv: 'ordinariamente / extraordinariamente',
    data_extenso: '“10 (dez) dias do mês de dezembro de 2026”', hora_inicio: 'Hora de início', hora_fim: 'Hora de término',
    local_frase: '“no templo da igreja, à …”', presidente: 'Presidente (com título)', presentes: 'Presentes (pastores e presbíteros)',
    ausentes_frase: 'Ausentes, com justificativa', quorum_frase: 'Registro do quórum', oracao_inicial: 'Quem orou no início',
    devocional_frase: 'Leitura bíblica / devocional', ata_anterior_frase: 'Leitura e aprovação da ata anterior', itens: 'Assuntos internos e externos',
    oracao_final: 'Quem orou no encerramento', secretario: 'Secretário', secretario_funcao: '“secretário” / “Presidente-Secretário” / “secretário ad hoc”',
    igreja: 'Nome da igreja', cidade: 'Cidade', data: 'Data (10/12/2026)',
    '^inicio, ^presencas, ^ata_anterior, ^encerramento': 'Pontos das notas de rodapé obrigatórias',
    '**texto**, _texto_, *texto*': 'Negrito, sublinhado e itálico (se o formato do livro usar destaques)',
    igreja_maiusculas: 'Seções: nome da igreja em maiúsculas', tipo_reuniao_maiusculas: 'Seções: ORDINÁRIA / EXTRAORDINÁRIA',
    as_hora_inicio: 'Seções: “Às vinte horas e dez minutos (20h10)”', hora_fim_extenso: 'Seções: “vinte e uma horas (21h)”', dia_extenso: 'Seções: “dez de março de dois mil e vinte e seis”',
    oracao_final_por: 'Seções: “pelo Rev. …”, “pela irmã …”',
    secretario_cargo: 'Seções: cargo do secretário na mesa', presencas_secoes: 'Seções: pastores, presbíteros, ausentes e visitantes',
    quorum_secoes: 'Seções: registro do quórum e abertura', devocional_secoes: 'Seções: devocional e oração inicial', '^local': 'Nota do local da reunião',
    folhas: 'Termos: número de folhas do livro', livro_numero: 'Termos: número do livro', livro_tipo_frase: 'Termos: “, para assuntos disciplinares”',
    tipo_auto: 'Auto: CORREÇÃO / EMENDA / ACRÉSCIMO', numero_ref: 'Auto: número da ata corrigida', data_ref: 'Auto: data da ata corrigida', correcao: 'Auto: texto da correção',
  },
};

// ---------------------------------------------------------------- renderização
/**
 * Preenche um modelo. Campos sem valor ficam como "____" (para completar à mão).
 * Marcas {{^chave}} viram [^n] e a nota correspondente entra na lista de notas.
 * Retorna { texto, notas, faltando }.
 */
export function renderizar(corpo, vars = {}, notasPorChave = {}) {
  const notas = [];
  const faltando = new Set();
  const texto = String(corpo).replace(/\{\{\s*(\^?)([\w]+)\s*\}\}/g, (_m, nota, chave) => {
    if (nota) {
      const t = notasPorChave[chave];
      if (!t) return '';
      notas.push(t);
      return `[^${notas.length}]`;
    }
    const v = vars[chave];
    if (v == null || v === '') {
      if (!(chave in vars)) faltando.add(chave);
      return chave in vars ? '' : '____';
    }
    return String(v);
  });
  return { texto, notas, faltando: [...faltando] };
}

export const dataBR = (iso) => (iso ? formatarBR(iso) : '____');
