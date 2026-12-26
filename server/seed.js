// Cria um perfil de demonstração com dados fictícios coerentes com as regras.
// Uso: npm run seed   (não toca nos perfis existentes)

import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { iniciar, criarPerfil, db, fecharConexao, DIR_DADOS } from './db.js';
import { FORMATO_CONCILIO } from './regras/formato-ata.js';
import { hojeISO, somarMeses, somarAnos, somarDias } from './regras/datas.js';

const HOJE = hojeISO();
// Senhas das áreas protegidas da igreja de DEMONSTRAÇÃO (anotadas em SENHA-DEMONSTRACAO.txt).
const SENHA_TESOURARIA = 'Tesouraria#Demo2026';
const SENHA_GABINETE = 'Gabinete#Demo2026';
const dataBRseed = (iso) => iso.split('-').reverse().join('/');
const ANO = Number(HOJE.slice(0, 4));
const MES = HOJE.slice(5, 7);
iniciar();
const { id, senha, recuperacao } = criarPerfil('IP Demonstração (dados fictícios)');
const c = db();

c.prepare(`UPDATE igreja SET cidade='Campinas', uf='SP', presbiterio='Presbitério Exemplo', sinodo='Sínodo Exemplo',
           endereco='Rua das Palmeiras, 100 — Centro' WHERE id = 1`).run();

const insP = c.prepare(`INSERT INTO pessoas (nome, nascimento, genero, estado_civil, data_casamento, telefone, email, bairro, cidade, uf,
  batismo_data, batismo_tipo, pai_nome, mae_nome, congregacao, civilmente_capaz)
  VALUES (:nome, :nascimento, :genero, :estado_civil, :data_casamento, :telefone, :email, :bairro, 'Campinas', 'SP',
  :batismo_data, :batismo_tipo, :pai_nome, :mae_nome, :congregacao, :civilmente_capaz)`);
const insE = c.prepare(`INSERT INTO movimentacoes (pessoa_id, tipo, data, igreja_relacionada, data_documento, data_fim, ata_referencia, observacao)
  VALUES (:pessoa_id, :tipo, :data, :igreja_relacionada, :data_documento, :data_fim, :ata_referencia, :observacao)`);

let ata = 180;
function pessoa(p, eventos = []) {
  const r = insP.run({
    nascimento: null, genero: null, estado_civil: null, data_casamento: null, telefone: null, email: null, bairro: 'Centro',
    batismo_data: null, batismo_tipo: null, pai_nome: null, mae_nome: null, congregacao: null, civilmente_capaz: 1, ...p,
  });
  const pid = Number(r.lastInsertRowid);
  for (const [tipo, data, extra = {}] of eventos) {
    insE.run({ pessoa_id: pid, tipo, data, igreja_relacionada: null, data_documento: null, data_fim: null,
      ata_referencia: `Ata nº ${ata++} do Conselho`, observacao: null, ...extra });
  }
  return pid;
}
function casar(a, b, data) {
  c.prepare('UPDATE pessoas SET conjuge_id = ?, data_casamento = ?, estado_civil = ? WHERE id = ?').run(b, data, 'casado', a);
  c.prepare('UPDATE pessoas SET conjuge_id = ?, data_casamento = ?, estado_civil = ? WHERE id = ?').run(a, data, 'casado', b);
}
const tel = (n) => `(19) 9${String(8100 + n).padStart(4, '0')}-${String(1000 + n * 37).slice(-4)}`;
const aniv = (anoNasc, dia) => `${anoNasc}-${MES}-${String(dia).padStart(2, '0')}`; // aniversariantes do mês

c.exec('BEGIN');

// --- Família Albuquerque (presbítero, esposa, filhos) ---
const jose = pessoa({ nome: 'José Carlos de Albuquerque', nascimento: aniv(1968, 9), genero: 'M', telefone: tel(1), email: 'jose.albuquerque@exemplo.com', batismo_tipo: 'adulto', batismo_data: '1989-04-16' },
  [['profissao_fe_batismo', '1989-04-16']]);
const marta = pessoa({ nome: 'Marta Ribeiro de Albuquerque', nascimento: '1971-03-22', genero: 'F', telefone: tel(2), batismo_tipo: 'infancia' },
  [['carta_recebida', '1995-08-06', { igreja_relacionada: 'IP de Jundiaí', data_documento: '1995-07-10' }]]);
casar(jose, marta, `1994-${MES}-${String(Math.min(28, Number(HOJE.slice(8, 10)) + 2)).padStart(2, '0')}`);
pessoa({ nome: 'Lucas Ribeiro de Albuquerque', nascimento: '2009-07-02', genero: 'M', batismo_tipo: 'infancia', batismo_data: '2009-10-11', pai_nome: 'José Carlos de Albuquerque', mae_nome: 'Marta Ribeiro de Albuquerque' },
  [['batismo_infancia', '2009-10-11'], ['profissao_fe', '2024-11-17']]);
pessoa({ nome: 'Clara Ribeiro de Albuquerque', nascimento: aniv(2014, 21), genero: 'F', batismo_tipo: 'infancia', batismo_data: '2014-12-14', pai_nome: 'José Carlos de Albuquerque', mae_nome: 'Marta Ribeiro de Albuquerque' },
  [['batismo_infancia', '2014-12-14']]);
// não comungante que já completou 18 anos (alerta CI art. 24 c)
pessoa({ nome: 'Pedro Henrique Albuquerque', nascimento: '2007-02-03', genero: 'M', batismo_tipo: 'infancia', batismo_data: '2007-05-20', pai_nome: 'José Carlos de Albuquerque', mae_nome: 'Marta Ribeiro de Albuquerque' },
  [['batismo_infancia', '2007-05-20']]);

// --- Família Nogueira ---
const samuel = pessoa({ nome: 'Samuel Nogueira Prado', nascimento: '1975-11-30', genero: 'M', telefone: tel(3), batismo_tipo: 'infancia' },
  [['profissao_fe', '1991-12-08']]);
const ruth = pessoa({ nome: 'Ruth Helena Nogueira Prado', nascimento: aniv(1978, 3), genero: 'F', telefone: tel(4), batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '1999-06-13']]);
casar(samuel, ruth, '2001-05-19');
pessoa({ nome: 'Davi Nogueira Prado', nascimento: '2016-09-09', genero: 'M', batismo_tipo: 'infancia', pai_nome: 'Samuel Nogueira Prado', mae_nome: 'Ruth Helena Nogueira Prado' },
  [['batismo_infancia', '2016-12-04']]);

// --- Família Tavares (bodas de prata) ---
const andre = pessoa({ nome: 'André Luís Tavares', nascimento: '1966-01-14', genero: 'M', telefone: tel(5), batismo_tipo: 'adulto' },
  [['jurisdicao_pedido', '2003-03-09', { igreja_relacionada: 'Igreja Batista Central' }]]);
const debora = pessoa({ nome: 'Débora Cristina Tavares', nascimento: '1969-08-25', genero: 'F', telefone: tel(6), batismo_tipo: 'adulto' },
  [['jurisdicao_pedido', '2003-03-09', { igreja_relacionada: 'Igreja Batista Central' }]]);
casar(andre, debora, `${ANO - 25}-${MES}-${String(Math.min(28, Number(HOJE.slice(8, 10)) + 4)).padStart(2, '0')}`);

// --- Oficiais e outros membros ---
const elias = pessoa({ nome: 'Elias Moreira Campos', nascimento: '1955-04-02', genero: 'M', telefone: tel(7), batismo_tipo: 'infancia' },
  [['profissao_fe', '1970-10-11']]);
const tiago = pessoa({ nome: 'Tiago Fernandes Lima', nascimento: '1984-06-18', genero: 'M', telefone: tel(8), batismo_tipo: 'adulto' },
  [['carta_recebida', '2012-02-12', { igreja_relacionada: 'IP do Cambuí', data_documento: '2012-01-20' }]]);
const natanael = pessoa({ nome: 'Natanael Souza Rocha', nascimento: aniv(1979, 27), genero: 'M', telefone: tel(9), batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '2008-09-14']]);
const filipe = pessoa({ nome: 'Filipe Augusto Mendes', nascimento: '1990-12-01', genero: 'M', telefone: tel(10), batismo_tipo: 'infancia' },
  [['profissao_fe', '2006-04-16']]);
const gabriel = pessoa({ nome: 'Gabriel Costa Pires', nascimento: '1992-03-15', genero: 'M', telefone: tel(11), batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '2015-08-02']]);
const mateus = pessoa({ nome: 'Mateus Vieira Antunes', nascimento: '1987-07-21', genero: 'M', telefone: tel(12), batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '2010-05-30']]);
const ezequiel = pessoa({ nome: 'Ezequiel Barros Teixeira', nascimento: '1950-02-10', genero: 'M', telefone: tel(13), batismo_tipo: 'infancia' },
  [['profissao_fe', '1966-12-18']]);
// recém-chegado (carência de 1 ano para oficialato)
pessoa({ nome: 'Rafael Duarte Siqueira', nascimento: '1995-10-05', genero: 'M', telefone: tel(14), batismo_tipo: 'adulto' },
  [['carta_recebida', somarMeses(HOJE, -4), { igreja_relacionada: 'IP Betel de Sorocaba', data_documento: somarMeses(HOJE, -5) }]]);

pessoa({ nome: 'Ana Beatriz Fontes', nascimento: aniv(1998, 14), genero: 'F', telefone: tel(15), batismo_tipo: 'infancia' }, [['profissao_fe', '2013-11-24']]);
pessoa({ nome: 'Lídia Maria Carvalho', nascimento: '1948-05-30', genero: 'F', telefone: tel(16), estado_civil: 'viuvo', batismo_tipo: 'adulto' }, [['profissao_fe_batismo', '1972-03-26']]);
pessoa({ nome: 'Priscila Andrade Souto', nascimento: '2001-01-28', genero: 'F', telefone: tel(17), batismo_tipo: 'adulto' }, [['profissao_fe_batismo', '2020-12-20']]);
pessoa({ nome: 'Joana Darc Pereira', nascimento: '1962-09-12', genero: 'F', telefone: tel(18), batismo_tipo: 'adulto' }, [['profissao_fe_batismo', '1990-07-08']]);
pessoa({ nome: 'Raquel Simões Leme', nascimento: '1985-02-17', genero: 'F', telefone: tel(19), batismo_tipo: 'infancia', civilmente_capaz: 0 }, [['profissao_fe', '2000-06-11']]);
pessoa({ nome: 'Isabela Rocha Monteiro', nascimento: aniv(2011, 5), genero: 'F', batismo_tipo: 'infancia' }, [['batismo_infancia', '2011-11-06'], ['profissao_fe', somarMeses(HOJE, -2)]]);

// --- Congregação ---
pessoa({ nome: 'Moisés Antônio Ferraz', nascimento: '1973-04-04', genero: 'M', telefone: tel(20), congregacao: 'Congregação Jardim Aurora', batismo_tipo: 'adulto' }, [['profissao_fe_batismo', '2018-09-23']]);
pessoa({ nome: 'Eunice Ferraz', nascimento: '1976-06-06', genero: 'F', telefone: tel(21), congregacao: 'Congregação Jardim Aurora', batismo_tipo: 'adulto' }, [['profissao_fe_batismo', '2018-09-23']]);

// --- Situações especiais ---
pessoa({ nome: 'Marcos Paulo Antunes', nascimento: '1980-08-08', genero: 'M', batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '2005-03-27'], ['rol_separado', somarAnos(HOJE, -3), { observacao: 'Paradeiro ignorado desde 2022.' }]]);
pessoa({ nome: 'Simone Lacerda', nascimento: '1983-01-19', genero: 'F', batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '2009-04-12'], ['processo_instaurado', somarMeses(HOJE, -2)], ['afastamento', somarMeses(HOJE, -1), { data_fim: somarMeses(HOJE, 5) }]]);
pessoa({ nome: 'Otávio Reis Brandão', nascimento: '1970-10-10', genero: 'M', batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '1998-05-17'], ['carta_expedida', somarMeses(HOJE, -1), { igreja_relacionada: 'IP de Ribeirão Preto' }]]);
pessoa({ nome: 'Helena Prado Vasconcelos', nascimento: '1958-12-25', genero: 'F', batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '1985-02-10'], ['transferencia_efetivada', `${ANO}-03-02`, { igreja_relacionada: 'IP de Curitiba' }]]);
pessoa({ nome: 'Benedito Lopes', nascimento: '1935-06-01', genero: 'M', batismo_tipo: 'adulto' },
  [['profissao_fe_batismo', '1960-08-14'], ['falecimento', `${ANO}-07-19`]]);

// --- Ofícios e mandatos ---
const insO = c.prepare('INSERT INTO oficios (pessoa_id, nome_livre, oficio, data_ordenacao) VALUES (?, ?, ?, ?)');
const insM = c.prepare(`INSERT INTO mandatos (oficio_id, funcao, data_eleicao, data_posse, inicio, fim_previsto, encerrado_em, motivo_encerramento, ata_referencia)
                        VALUES (:o, :f, :el, :po, :i, :fim, :enc, :mot, :ata)`);
function oficio(pessoaId, nomeLivre, of, ord, mandatos) {
  const oid = Number(insO.run(pessoaId, nomeLivre, of, ord).lastInsertRowid);
  for (const [f, inicio, anos, enc = null, mot = null] of mandatos) {
    insM.run({ o: oid, f, el: somarDias(inicio, -30), po: inicio, i: inicio, fim: anos ? somarAnos(inicio, anos) : null, enc, mot, ata: `Ata nº ${ata++}` });
  }
  return oid;
}
const rev = pessoa({ nome: 'Rev. Daniel Augusto Moura', nascimento: '1976-02-29', genero: 'M', telefone: tel(30), batismo_tipo: 'infancia' }, [['carta_recebida', '2021-02-14', { igreja_relacionada: 'Presbitério Exemplo (ministro)', data_documento: '2021-01-30' }]]);
const ofRev = oficio(rev, null, 'ministro', '2004-12-12', [['pastor_efetivo', '2021-02-14', 5, '2026-02-14', 'Reeleição'], ['pastor_efetivo', '2026-02-14', 5]]);
const ofAux = oficio(null, 'Rev. Paulo César Arantes', 'ministro', '2018-11-25', [['pastor_auxiliar', somarMeses(HOJE, -7), 1]]);

oficio(jose, null, 'presbitero', '2006-06-11', [['presbitero', '2006-06-11', 5, '2011-06-11', 'Reeleição'], ['presbitero', '2011-06-11', 5, '2016-06-11', 'Reeleição'], ['presbitero', '2016-06-11', 5, '2021-06-11', 'Reeleição'], ['presbitero', '2021-06-11', 5, '2026-06-11', 'Reeleição'], ['presbitero', '2026-06-11', 5]]);
oficio(samuel, null, 'presbitero', '2015-03-08', [['presbitero', '2015-03-08', 5, '2020-03-08', 'Reeleição'], ['presbitero', '2020-03-08', 5, '2025-03-08', 'Reeleição'], ['presbitero', '2025-03-08', 5]]);
oficio(elias, null, 'presbitero', '1990-09-16', [['presbitero', '1990-09-16', 5, '1995-09-16', 'Reeleição'], ['presbitero', '1995-09-16', 5, '2000-09-16', 'Reeleição'], ['presbitero', '2000-09-16', 5, '2005-09-16', 'Reeleição'], ['presbitero', '2005-09-16', 5, '2010-09-16', 'Reeleição'], ['presbitero', '2010-09-16', 5, '2015-09-16', 'Reeleição'], ['presbitero', '2015-09-16', 5, '2020-09-16', 'Reeleição'], ['presbitero', somarAnos(somarMeses(HOJE, 2), -5), 5]]);
oficio(tiago, null, 'presbitero', '2019-08-04', [['presbitero', '2019-08-04', 5, '2024-08-04', 'Término do mandato — não reeleito']]);
oficio(ezequiel, null, 'presbitero', '1985-04-14', [['presbitero', '1985-04-14', 5, '2015-04-14', 'Término do mandato']]);
c.prepare("UPDATE oficios SET emerito_em = '2016-03-20' WHERE pessoa_id = ?").run(ezequiel);

oficio(andre, null, 'diacono', '2008-10-12', [['diacono', '2023-10-08', 5]]);
oficio(natanael, null, 'diacono', '2012-05-13', [['diacono', '2022-05-15', 5]]);
oficio(filipe, null, 'diacono', '2020-11-29', [['diacono', '2020-11-29', 5, '2025-11-29', 'Reeleição'], ['diacono', '2025-11-29', 5]]);
oficio(gabriel, null, 'diacono', '2024-02-25', [['diacono', '2024-02-25', 5]]);
oficio(mateus, null, 'diacono', '2021-09-12', [['diacono', '2021-09-12', 5]]);

c.prepare("UPDATE oficios SET presbiterio = 'Presbitério Exemplo', igreja_ordenacao = 'Presbitério de Jundiaí' WHERE id = ?").run(ofRev);
c.prepare("UPDATE oficios SET presbiterio = 'Presbitério Exemplo', telefone = '(19) 99876-5432', email = 'rev.paulo@exemplo.com' WHERE id = ?").run(ofAux);

// --- Área pastoral: atos dos últimos meses ---
const insA = c.prepare(`INSERT INTO atos_pastorais (oficio_id, tipo, subtipo, combinado, data, descricao, local, pessoa_id, pessoas, quantidade, texto_biblico)
                        VALUES (:o, :tipo, :subtipo, :combinado, :data, :descricao, :local, :pessoa_id, :pessoas, :quantidade, :texto_biblico)`);
const ato = (tipo, diasAtras, extra = {}) =>
  insA.run({ o: ofRev, tipo, subtipo: null, combinado: 0, data: somarDias(HOJE, -diasAtras), descricao: null, local: null, pessoa_id: null, pessoas: null, quantidade: null, texto_biblico: null, ...extra });
const textos = ['Romanos 8.28-39', 'Salmo 23', 'João 15.1-17', 'Efésios 2.1-10', 'Mateus 5.1-12', 'Hebreus 11.1-6', 'Filipenses 4.4-9', '1 Pedro 2.1-10', 'Isaías 40.27-31', 'Lucas 15.11-32'];
for (let s = 0; s < 26; s++) {
  // Culto dominical: pregação e direção do culto num só registro
  ato('culto', 3 + s * 7, { combinado: 1, texto_biblico: textos[s % textos.length], local: 'Culto dominical — templo', quantidade: 70 + ((s * 13) % 30) });
  if (s % 5 === 2) ato('pregacao', 6 + s * 7, { texto_biblico: 'Salmo 121', local: 'Congregação Jardim Aurora' });
  if (s % 2 === 0) ato('estudo_biblico', 7 + s * 7, { texto_biblico: 'Confissão de Fé de Westminster, cap. ' + (s / 2 + 1), quantidade: 20 + (s % 7) });
  if (s % 4 === 0) ato('santa_ceia', 3 + s * 7, { local: 'Templo', quantidade: 58 + (s % 9) });
  if (s % 3 === 0) ato('reuniao_concilio', 10 + s * 7, { subtipo: 'conselho', local: 'Sala do Conselho' });
  if (s % 6 === 1) ato('capelania', 4 + s * 7, { subtipo: 'hospitalar', local: 'Hospital Municipal', quantidade: 6 + (s % 4) });
  if (s % 6 === 4) ato('capelania', 5 + s * 7, { subtipo: 'escolar', local: 'Colégio Presbiteriano', quantidade: 120 });
}
ato('visita', 2, { pessoa_id: elias, pessoas: 'Presb. Elias e família', local: 'Residência' });
ato('visita_enfermo', 9, { pessoas: 'Ir. Lídia Maria Carvalho', local: 'Hospital Municipal' });
ato('visita_enfermo', 40, { pessoas: 'Ir. Benedito Lopes', local: 'Residência' });
ato('funeral', 140, { pessoas: 'Benedito Lopes', local: 'Cemitério da Saudade' });
ato('aconselhamento', 5, { pessoas: 'Casal (reservado)' });
ato('aconselhamento', 33, { pessoa_id: gabriel });
ato('visita_afastado', 21, { pessoas: 'Marcos Paulo Antunes — tentativa de contato', local: 'Endereço antigo' });
ato('catecumenos', 12, { quantidade: 4 });
ato('catecumenos', 19, { quantidade: 4 });
ato('profissao_fe', 60, { pessoas: 'Isabela Rocha Monteiro', quantidade: 1 });
ato('batismo_infantil', 95, { pessoas: 'Davi (filho de Samuel e Ruth)', quantidade: 1 });
ato('casamento', 75, { pessoas: 'Priscila Andrade Souto e Thiago Lemos', local: 'Templo' });
ato('mocidade', 15, { quantidade: 22, local: 'Salão social' });
ato('assembleia', 150, { quantidade: 41, descricao: 'AGO — relatório e contas' });
ato('reuniao_concilio', 120, { subtipo: 'presbiterio', local: 'IP Central de Campinas' });
ato('reuniao_concilio', 200, { subtipo: 'sinodo', local: 'IP de Jundiaí' });
ato('capelania', 30, { subtipo: 'policial', local: '8º Batalhão da PM', quantidade: 35, descricao: 'Culto de ação de graças' });
ato('ordenacao_oficiais', 7, { pessoa_id: filipe, pessoas: 'Diác. Filipe Augusto Mendes (reeleição)' });

const insL = c.prepare('INSERT INTO licencas_pastorais (oficio_id, tipo, inicio, fim, autorizacao) VALUES (?, ?, ?, ?, ?)');
insL.run(ofRev, 'ferias', `${ANO}-01-06`, `${ANO}-01-25`, 'Comunicado ao Conselho — ata nº 210');
insL.run(ofRev, 'ausencia', `${ANO}-05-12`, `${ANO}-05-16`, 'Comunicado ao Vice-Presidente');

// --- Cargos ---
const insC = c.prepare('INSERT INTO cargos (orgao, cargo, pessoa_id, nome_livre, inicio, fim) VALUES (?, ?, ?, ?, ?, ?)');
const ini = `${ANO}-01-15`;
const fim = `${ANO + 1}-01-14`;
insC.run('conselho', 'Presidente', rev, null, ini, fim);
insC.run('conselho', 'Vice-Presidente', jose, null, ini, fim);
insC.run('conselho', 'Secretário', samuel, null, ini, fim);
insC.run('conselho', 'Tesoureiro', tiago, null, ini, fim);
insC.run('junta_diaconal', 'Presidente', andre, null, ini, fim);
insC.run('junta_diaconal', 'Vice-Presidente', natanael, null, ini, fim);
insC.run('junta_diaconal', 'Secretário', filipe, null, ini, fim);
insC.run('junta_diaconal', 'Tesoureiro', mateus, null, ini, fim);
insC.run('junta_diaconal', 'Conselheiro', elias, null, ini, fim);
insC.run('administracao_civil', 'Presidente', rev, null, ini, fim);
insC.run('administracao_civil', 'Vice-Presidente', jose, null, ini, fim);
insC.run('administracao_civil', 'Tesoureiro', tiago, null, ini, fim);

// --- Família por vínculo: liga a filiação digitada às fichas existentes ---
c.exec(`UPDATE pessoas SET pai_id = (SELECT q.id FROM pessoas q WHERE q.nome = pessoas.pai_nome AND q.id != pessoas.id) WHERE pai_nome IS NOT NULL;
        UPDATE pessoas SET mae_id = (SELECT q.id FROM pessoas q WHERE q.nome = pessoas.mae_nome AND q.id != pessoas.id) WHERE mae_nome IS NOT NULL;`);

// --- Cadastros em aberto: citados por um familiar, ainda só com o nome ---
const aberto = (nome, extra = {}) =>
  Number(c.prepare(`INSERT INTO pessoas (nome, genero, nascimento, cadastro_aberto, citado_por, origem, estado_civil, data_casamento)
                    VALUES (:nome, :genero, :nascimento, 1, :citado_por, 'citado', :estado_civil, :data_casamento)`)
    .run({ nome, genero: null, nascimento: null, estado_civil: null, data_casamento: null, citado_por: null, ...extra }).lastInsertRowid);
const priscila = c.prepare("SELECT id FROM pessoas WHERE nome = 'Priscila Andrade Souto'").get().id;
const bruno = aberto('Bruno Henrique Souto', { genero: 'M', citado_por: priscila, estado_civil: 'casado', data_casamento: '2023-04-15' });
casar(priscila, bruno, '2023-04-15');
const bebe = aberto('Sofia Andrade Souto', { genero: 'F', nascimento: '2025-02-10', citado_por: priscila });
c.prepare('UPDATE pessoas SET mae_id = ?, mae_nome = ?, pai_id = ?, pai_nome = ? WHERE id = ?').run(priscila, 'Priscila Andrade Souto', bruno, 'Bruno Henrique Souto', bebe);

// --- Um cadastro recebido pelo formulário, aguardando conferência (cifrado como o formulário faz) ---
{
  const meta = (k) => c.prepare('SELECT valor FROM meta WHERE chave = ?').get(k).valor;
  const payload = {
    versao: 1, envio: crypto.randomBytes(16).toString('hex'), enviado_em: new Date().toISOString(), alvo_id: null,
    titular: { nome: 'Gabriela Martins Rocha', nascimento: '1994-09-03', genero: 'F', estado_civil: 'casado', data_casamento: '2019-11-23',
      telefone: '(19) 98877-6655', email: 'gabriela.rocha@exemplo.com', logradouro: 'Rua dos Ipês', numero: '45', bairro: 'Jardim Botânico',
      cidade: 'Campinas', uf: 'SP', batismo_tipo: 'adulto', batismo_data: '2012-06-10', batismo_igreja: 'IP de Valinhos' },
    situacao_declarada: 'deseja', igreja_anterior: 'Igreja Presbiteriana de Valinhos',
    familia: {
      conjuge: { modo: 'completo', dados: { nome: 'Natanael Souza Rocha', telefone: tel(9), membro: true } },
      filhos: [{ modo: 'aberto', dados: { nome: 'Miguel Martins Rocha', nascimento: '2021-03-14', genero: 'M' } }],
    },
    consentimento: { aceito: true, em: new Date().toISOString() },
  };
  const aes = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);
  const ci = crypto.createCipheriv('aes-256-gcm', aes, iv);
  const ct = Buffer.concat([ci.update(JSON.stringify(payload)), ci.final(), ci.getAuthTag()]);
  const pub = crypto.createPublicKey({ key: Buffer.from(meta('form_chave_publica'), 'base64'), format: 'der', type: 'spki' });
  const chaveCifrada = crypto.publicEncrypt({ key: pub, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, aes);
  // Importado pelo mesmo caminho do aplicativo, depois que a igreja estiver gravada.
  globalThis.__cadastroDemo = Buffer.from(JSON.stringify({ formato: 'secretaria-ipb-cadastro', versao: 1, igreja: meta('form_impressao'), envio: payload.envio,
    chave: chaveCifrada.toString('base64'), iv: iv.toString('base64'), dados: ct.toString('base64') }));
}

c.exec('COMMIT');
{
  const { atender } = await import('./app.js');
  const r = await atender({ metodo: 'POST', url: '/cadastros/importar', binario: globalThis.__cadastroDemo });
  if (r.status >= 400) console.warn('Cadastro de demonstração não importado:', r.corpo);

  // --- Funções da igreja, cartas/certidões e livro de atas, pelas mesmas rotas do aplicativo ---
  const pedir = async (metodo, url, corpo) => {
    const x = await atender({ metodo, url, corpo });
    if (x.status >= 400) throw new Error(`${metodo} ${url}: ${JSON.stringify(x.corpo)}`);
    return x.corpo;
  };
  const idDe = (nome) => c.prepare('SELECT id FROM pessoas WHERE nome = ?').get(nome)?.id;
  try {
    await pedir('POST', '/funcoes/padrao', {});
    const grupos = (await pedir('GET', '/funcoes')).grupos;
    const g = (sigla) => grupos.find((x) => x.sigla === sigla).id;
    const inicioAno = `${ANO}-01-20`;
    for (const [sigla, funcao] of [['SAF', 'Presidente'], ['UMP', 'Presidente'], ['UPH', 'Presidente'], ['EBD', 'Superintendente']]) {
      const det = await pedir('GET', `/funcoes/${g(sigla)}`);
      const [primeiro, ...resto] = det.sugestoes;
      if (primeiro) await pedir('POST', `/funcoes/${g(sigla)}/participantes`, { pessoa_id: primeiro.id, funcao, inicio: inicioAno, ata_referencia: `Eleição de ${dataBRseed(somarDias(inicioAno, -10))}` });
      if (resto.length) await pedir('POST', `/funcoes/${g(sigla)}/participantes`, { pessoas: resto.slice(0, 12).map((x) => x.id), funcao: det.funcoes.at(-1), inicio: `${ANO - 1}-03-01` });
    }
    const louvor = (await pedir('POST', '/funcoes', { tipo: 'ministerio', nome: 'Ministério de Louvor', mandato_meses: 12 })).id;
    const ruth = idDe('Ruth Oliveira Prado') ?? idDe('Isabela Rocha Monteiro');
    if (ruth) await pedir('POST', `/funcoes/${louvor}/participantes`, { pessoa_id: ruth, funcao: 'Regente', inicio: inicioAno });

    // Documentos
    const qualquer = c.prepare("SELECT p.id FROM pessoas p JOIN movimentacoes m ON m.pessoa_id = p.id WHERE m.tipo IN ('profissao_fe','profissao_fe_batismo') AND p.batismo_data IS NOT NULL LIMIT 1").get();
    if (qualquer) {
      for (const tipo of ['declaracao_membro', 'certidao_profissao']) {
        const pv = await pedir('POST', '/documentos/previa', { tipo, pessoa_id: qualquer.id });
        if (!pv.corpo.includes('____')) await pedir('POST', '/documentos', { tipo, pessoa_id: qualquer.id, corpo: pv.corpo, dados: { data: somarDias(HOJE, -12) } });
      }
    }

    // Livro de atas: continua a numeração do livro em papel (livro 3, próxima ata nº 214).
    await pedir('POST', '/atas/livros', { tipo: 'conselho', numero: 4, abertura: somarDias(HOJE, -120), folhas: 100, primeira_ata: 214, local: 'na sala do Conselho', formato: FORMATO_CONCILIO });
    const novaAta = async (data, anterior, lavrar) => {
      const ctx = await pedir('GET', `/atas/contexto?livro=conselho&data=${data}`);
      const presentes = [...ctx.conselho.pastores, ...ctx.conselho.presbiteros].map((m) => ({ pessoa_id: m.pessoa_id, nome: m.nome, funcao: m.funcao, presente: true }));
      const secId = ctx.conselho.secretario?.pessoa_id;
      const faltou = presentes.filter((p) => p.funcao === 'presbitero' && p.pessoa_id !== secId).at(-1);
      if (faltou && presentes.length > 3) faltou.presente = false;
      const movs = ctx.sugestoes.movimentacoes.filter((m) => !m.jaEmAta).slice(0, 6);
      const itens = [];
      if (!lavrar) {
        itens.push({ secao: 'expediente', titulo: 'Pedido de uso do salão social', origem: 'Sociedade Auxiliadora Feminina', texto: 'A SAF solicita o salão para o chá beneficente', resolucao: 'Tomar conhecimento\nDeferir o pedido\nEncaminhar à Junta Diaconal, para os preparativos', votacao: { modo: 'unanime' } });
        itens.push({ secao: 'internos', titulo: 'Reforma do telhado', texto: 'O tesoureiro apresentou três orçamentos para a reforma do telhado do templo', resolucao: 'Aprovar o segundo orçamento apresentado\nAutorizar a tesouraria a fazer os pagamentos conforme o andamento da obra', votacao: { modo: 'maioria' } });
      }
      if (movs.length) itens.push({ secao: 'internos', titulo: 'Movimentação de membros', texto: 'Foram apresentadas as movimentações de membros do período', resolucao: movs.map((m) => m.frase).join('; ') });
      if (ctx.sugestoes.relatorio) itens.push({ secao: 'internos', titulo: 'Relatório de atos pastorais', texto: ctx.sugestoes.relatorio, resolucao: 'O relatório foi recebido e registrado' });
      itens.push({ secao: 'internos', titulo: 'Escola Dominical', texto: 'O superintendente apresentou o calendário de classes do próximo trimestre', resolucao: 'Aprovado o calendário apresentado' });
      itens.push({ secao: 'externos', titulo: 'Presbitério', texto: 'Foi lida a convocação da reunião ordinária do Presbitério Exemplo', resolucao: 'Designar o presbítero representante do Conselho' });
      const aus = presentes.filter((p) => p.presente === false).map((p) => ({ nome: p.nome, justificativa: 'por motivo de viagem' }));
      const dados = {
        presidente: { nome: ctx.conselho.presidente?.nome }, secretario: { nome: ctx.conselho.secretario?.nome, modo: 'efetivo' },
        presentes, ausentes: aus, oracao_inicial: ctx.conselho.presbiteros[0] ? `Presb. ${ctx.conselho.presbiteros[0].nome}` : ctx.conselho.presidente?.nome,
        devocional: 'com leitura bíblica de Salmo 133', ata_anterior: anterior ? { situacao: 'aprovada', numero: anterior } : { situacao: 'aprovada', numero: 213 },
        itens, oracao_final: ctx.conselho.presidente?.nome,
      };
      const { id: ataId } = await pedir('POST', '/atas', { livro: 'conselho', tipo: 'ordinaria', data, hora_inicio: '19:30', hora_fim: '21:15', local: 'na sala do Conselho', dados, movimentacoes: movs.map((m) => m.id) });
      const gtxt = await pedir('POST', `/atas/${ataId}/gerar`, {});
      await pedir('PUT', `/atas/${ataId}`, { texto: gtxt.texto, notas: gtxt.notas });
      if (lavrar) {
        const palavras = gtxt.texto.split(/\s+/).length;
        await pedir('POST', `/atas/${ataId}/lavrar`, { folhas: Math.max(1, Math.ceil((palavras + 100) / 400)) });
      }
      return ataId;
    };
    await novaAta(somarDias(HOJE, -75), null, true);
    await novaAta(somarDias(HOJE, -40), 214, true);
    await novaAta(somarDias(HOJE, -5), 215, false);

    // Plano de visitação: famílias distribuídas entre pastor e presbíteros, plano gerado e algumas visitas feitas.
    const plano = await pedir('GET', '/visitacao');
    await pedir('POST', '/visitacao/distribuir', { visitantes: plano.visitantes.filter((v) => v.tipo !== 'diacono').map((v) => v.id) });
    await pedir('POST', '/visitacao/gerar', { de: somarDias(HOJE, -8), ate: somarDias(HOJE, 45), porSemana: 2 });
    const agendadas = (await pedir('GET', '/visitacao/visitas?status=planejada')).filter((v) => v.data_prevista < HOJE).slice(0, 4);
    for (const v of agendadas) await pedir('POST', `/visitacao/visitas/${v.id}/realizar`, { data: v.data_prevista });

    // Dados cadastrais da igreja e parte do relatório ao Presbitério (fictícios).
    await pedir('PUT', '/sistema/igreja', { bairro: 'Centro', cep: '13010-000', telefone: '(19) 3200-0000', email: 'secretaria@ipdemo.example', data_organizacao: '1952-03-16' });
    await pedir('PUT', `/relatorio-anual/${ANO}`, { valores: { pontos_pregacao: 1, saldo_anterior: 18250.4, rec_dizimos: 351300, rec_ofertas: 61000, rec_missionarias: 14900, rec_especificas: 24000, desp_causas_locais: 196400, desp_sustento: 118000, desp_missoes: 24000, desp_evangelismo: 9800, desp_patrimonio: 31000, desp_verba_presbiterial: 8200, desp_dizimo_sc: 41230, saldo_seguinte: 40820.4, dizimo_dizimos: 'sim', tem_planejamento: 'sim', imoveis_documentados: 'sim', inventario_moveis: 'sim', inventario_atualizado: 'nao', irenda: 'sim', rais: 'sim', textos_biblias: 22, textos_folhetos: 600, missao_apmt: 'sim', cap_professores: 'sim', cap_oficiais: 'sim', discipulados: 9, atos_beneficentes: 18, reunioes_junta: 6, seguro: 'sim', alvara: 'sim', objetivos_alcancados: 'Classe de adolescentes na Escola Dominical; visitação de todas as famílias do rol.', ident_sigla_sinodo: 'SEX', ident_sigla_presbiterio: 'PEX' } });

    // Ofícios e documentos: dois recebidos, um ofício expedido a partir da ata, um requerimento em rascunho.
    await pedir('POST', '/correspondencias', { sentido: 'recebido', data: somarDias(HOJE, -12), assunto: 'Convocação para a reunião ordinária do Presbitério', correspondente: 'Presbitério Exemplo', dados: { numero_origem: `07/${ANO}`, data_documento: somarDias(HOJE, -14), prazo: somarDias(HOJE, 15), observacoes: 'Pede a nomeação do representante e a remessa do relatório anual.' } });
    await pedir('POST', '/correspondencias', { sentido: 'recebido', data: somarDias(HOJE, -4), assunto: 'Pedido de verba para o conserto do bebedouro', correspondente: 'Junta Diaconal', dados: { data_documento: somarDias(HOJE, -5) } });
    const ataBase = (await pedir('GET', '/correspondencias/atas'))[0];
    const oficioId = (await pedir('POST', '/correspondencias', { modelo: 'pastor_efetivo', ata_id: ataBase.id })).id;
    const oficio = await pedir('GET', `/correspondencias/${oficioId}`);
    await pedir('PUT', `/correspondencias/${oficioId}`, { ...oficio, data: somarDias(HOJE, -30) });
    await pedir('POST', `/correspondencias/${oficioId}/expedir`, {});
    const req = await pedir('GET', `/correspondencias/${(await pedir('POST', '/correspondencias', { modelo: 'requerimento' })).id}`);
    await pedir('PUT', `/correspondencias/${req.id}`, {
      ...req,
      assunto: 'Autorização para organizar em igreja a congregação do Jardim Exemplo',
      dados: {
        ...req.dados,
        fatos: ['A congregação reúne-se há doze anos no Jardim Exemplo, com cultos dominicais e Escola Dominical', 'O número de membros comungantes cresceu nos últimos três anos e a congregação mantém as próprias despesas'],
        considerandos: ['que a congregação dispõe de liderança local formada e em atividade', 'há local de culto próprio, com a documentação regular', ', por fim, que a organização favorece o testemunho do Evangelho naquele bairro'],
        resolucoes: ['Receber este requerimento e submetê-lo à apreciação do Concílio', 'Nomear comissão para visitar a congregação e dar parecer', 'Comunicar a decisão a este Conselho'],
        versiculo: '“Tudo, porém, seja feito com decência e ordem.” (1 Coríntios 14.40)',
      },
    });

    // Tesouraria (senha própria) com um ano de movimento fictício.
    await pedir('POST', '/areas/tesouraria/criar', { senha: SENHA_TESOURARIA });
    const contaBanco = (await pedir('POST', '/tesouraria/contas', { nome: 'Banco do Brasil — conta corrente', tipo: 'banco', banco: 'Banco do Brasil', saldo_inicial: 1825040, data_saldo_inicial: `${ANO - 1}-12-31` })).id;
    const contas = await pedir('GET', '/tesouraria/contas');
    const caixa = contas.find((x) => x.tipo === 'caixa').id;
    const { categorias } = await pedir('GET', '/tesouraria/categorias');
    const cat = (n) => categorias.find((x) => x.nome === n).id;
    const dizimistas = [jose, marta, samuel, ruth, andre, debora, elias, tiago, natanael, filipe];
    const lanc = (corpo) => pedir('POST', '/tesouraria/lancamentos', corpo);
    const ultimoMes = Number(MES);
    for (let m = 1; m <= ultimoMes; m++) {
      const d = (dia) => `${ANO}-${String(m).padStart(2, '0')}-${String(Math.min(dia, m === ultimoMes ? Math.max(1, Number(HOJE.slice(8, 10))) : 28)).padStart(2, '0')}`;
      for (const [i, p] of dizimistas.entries()) {
        if ((i + m) % 7 === 0) continue;
        await lanc({ data: d(5 + (i % 3)), tipo: 'receita', valor: 38000 + i * 9000 + (m % 3) * 1000, conta_id: contaBanco, categoria_id: cat('Dízimos'), pessoa_id: p, forma: i % 2 ? 'pix' : 'transferencia', conciliado: m < ultimoMes });
      }
      for (const dom of [7, 14, 21, 28]) await lanc({ data: d(dom), tipo: 'receita', valor: 42000 + ((dom * m) % 9) * 3100, conta_id: caixa, categoria_id: cat('Ofertas dos cultos'), descricao: 'Ofertas do culto de domingo', forma: 'dinheiro', conciliado: m < ultimoMes });
      await lanc({ data: d(12), tipo: 'receita', valor: 15000 + m * 700, conta_id: caixa, categoria_id: cat('Ofertas missionárias'), descricao: 'Oferta missionária do mês', forma: 'dinheiro' });
      await lanc({ data: d(26), tipo: 'transferencia', valor: 160000, conta_id: caixa, conta_destino_id: contaBanco, descricao: 'Depósito das ofertas' });
      await lanc({ data: d(5), tipo: 'despesa', valor: 520000, conta_id: contaBanco, categoria_id: cat('Côngruas e sustento pastoral'), descricao: 'Côngrua do pastor', forma: 'transferencia', conciliado: m < ultimoMes });
      await lanc({ data: d(10), tipo: 'despesa', valor: 38000 + m * 900, conta_id: contaBanco, categoria_id: cat('Água, energia, telefone e internet'), descricao: 'Contas de consumo', forma: 'boleto', documento: `NF ${4100 + m}`, conciliado: m < ultimoMes });
      await lanc({ data: d(15), tipo: 'despesa', valor: 90000, conta_id: contaBanco, categoria_id: cat('Missões e missionários'), descricao: 'Sustento missionário (JMN)', forma: 'pix', conciliado: m < ultimoMes });
      await lanc({ data: d(20), tipo: 'despesa', valor: 21000, conta_id: contaBanco, categoria_id: cat('Dízimo ao Supremo Concílio'), descricao: 'Dízimo ao SC', forma: 'boleto' });
      if (m % 3 === 0) await lanc({ data: d(18), tipo: 'despesa', valor: 82000, conta_id: contaBanco, categoria_id: cat('Verba presbiterial'), descricao: 'Verba presbiterial do trimestre', forma: 'pix' });
      if (m < ultimoMes - 1) await pedir('POST', '/tesouraria/fechamentos', { mes: `${ANO}-${String(m).padStart(2, '0')}` });
    }
    await pedir('POST', '/areas/tesouraria/fechar');

    // Gabinete pastoral (senha própria): aconselhamentos fictícios.
    await pedir('POST', '/areas/gabinete/criar', { senha: SENHA_GABINETE });
    const pastorId = (await pedir('GET', '/gabinete/conselheiros')).find((x) => x.oficio === 'ministro')?.id ?? null;
    await pedir('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: somarDias(HOJE, -20), tema: 'Preparação para o casamento', vinculo: 'membros', pessoas: [gabriel], conselheiro_oficio_id: pastorId, anotacoes: 'Primeiro encontro do curso de noivos (texto fictício de demonstração).', encaminhamentos: 'Próximos encontros quinzenais.', proximo_encontro: somarDias(HOJE, 10) });
    await pedir('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: somarDias(HOJE, -45), tema: 'Luto', vinculo: 'membros', pessoas: [jose, marta], conselheiro_oficio_id: pastorId, anotacoes: 'Visita ao casal após o falecimento de familiar (texto fictício).' });
    await pedir('POST', '/gabinete/aconselhamentos', { status: 'esboco', tema: 'Orientação vocacional', vinculo: 'membros', pessoas: [filipe], conselheiro_oficio_id: pastorId, anotacoes: 'Pontos para conversar (rascunho).' });
    await pedir('POST', '/gabinete/aconselhamentos', { status: 'efetuado', data: somarDias(HOJE, -8), tema: 'Primeiro contato', vinculo: 'visitante', visitante_nome: 'Visitante do culto de domingo', anotacoes: 'Conversa após o culto (texto fictício).' });
    // Relatório do ministro: o plano do ano passado aparece ao lado das respostas deste ano.
    const doMinistro = await pedir('GET', `/gabinete/relatorio/${ANO}`);
    await pedir('PUT', `/gabinete/relatorio/${ANO - 1}`, { oficio: doMinistro.oficio, valores: { dedicacao: 'integral', plano_saude: 'sim', inss_congruas: 'sim', piso_presbiterio: 'sim', lid_plano_igreja: 'Formar líderes para as sociedades internas, com encontros a cada trimestre.', lid_plano_pessoal: 'Participar do encontro de pastores do Presbitério.' } });
    await pedir('PUT', `/gabinete/relatorio/${ANO}`, { oficio: doMinistro.oficio, valores: { discipulado: 9, artigos: 3, lid_desafios: 'Poucos líderes preparados para dirigir as sociedades internas e concentração de tarefas em dois presbíteros.', lid_atuacao: 'Quatro encontros de formação com oficiais e líderes; acompanhamento da nova diretoria da UMP.', lid_resultado: 'razoaveis' } });
    await pedir('POST', '/areas/gabinete/fechar');

    // Escola Dominical e atividades: chamadas, estudos e presença desde janeiro do ano passado.
    const inicioEbd = `${ANO - 1}-01-05`;
    const classes = [
      ['Crianças', null, 11, 'Marta Ribeiro de Albuquerque'],
      ['Adolescentes', 12, 17, 'Débora'],
      ['Adultos', 18, null, 'José Carlos de Albuquerque'],
    ];
    const estudos = {
      Crianças: [['A criação', 'Gn 1'], ['Noé e a arca', 'Gn 6'], ['O chamado de Abraão', 'Gn 12'], ['José no Egito', 'Gn 39'], ['O bebê Moisés', 'Êx 2'], ['Davi, o pastor', '1Sm 16']],
      Adolescentes: [['Quem é Deus?', 'Êx 3.14'], ['O valor da oração', 'Mt 6.5-15'], ['Amizades', 'Pv 17.17'], ['Tentação', '1Co 10.13'], ['A igreja', 'Ef 4.1-16']],
      Adultos: [['A soberania de Deus', 'Is 46.9-10'], ['A justificação pela fé', 'Rm 5.1-11'], ['A santificação', 'Rm 8.1-13'], ['A perseverança dos santos', 'Fp 1.6'], ['O Dia do Senhor', 'Êx 20.8-11'], ['Os sacramentos', '1Co 11.23-26'], ['A mordomia cristã', '2Co 9.6-8']],
    };
    const temasCulto = ['O bom pastor', 'A graça que basta', 'Vinde a mim', 'A videira verdadeira', 'Sal da terra e luz do mundo', 'O filho que voltou', 'Firmes na esperança'];
    const domingos = [];
    const diaSem = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
    let dia = inicioEbd;
    while (diaSem(dia) !== 0) dia = somarDias(dia, 1);
    for (; dia <= HOJE; dia = somarDias(dia, 7)) domingos.push(dia);
    const turmas = [];
    for (const [nome, idade_min, idade_max, prof] of classes) {
      const cid = (await pedir('POST', '/ebd/classes', { nome, idade_min, idade_max })).id;
      const sug = (await pedir('GET', `/ebd/classes/${cid}`)).sugestoes.map((x) => x.id);
      if (sug.length) await pedir('POST', `/ebd/classes/${cid}/matriculas`, { pessoas: sug.slice(0, 16), inicio: inicioEbd });
      const professor = c.prepare('SELECT id, nome FROM pessoas WHERE nome LIKE ? ORDER BY id LIMIT 1').get(`${prof}%`);
      if (professor) await pedir('POST', `/ebd/classes/${cid}/matriculas`, { pessoas: [professor.id], papel: 'professor', inicio: inicioEbd });
      if (nome === 'Crianças') await pedir('POST', `/ebd/classes/${cid}/matriculas`, { nome_livre: 'Pedrinho (vizinho da igreja)', nascimento: `${ANO - 8}-05-10`, inicio: `${ANO}-03-01` });
      turmas.push({ cid, nome, professor: professor?.nome ?? null });
    }
    const ativ = (await pedir('POST', '/atividades', { atividades: [
      { nome: 'Culto de domingo', categoria: 'culto', dia_semana: 0, hora: '19:00' },
      { nome: 'Reunião de oração', categoria: 'oracao', dia_semana: 3, hora: '19:30' },
      { nome: 'Estudo bíblico', categoria: 'estudo', dia_semana: 5, hora: '19:30' },
    ] })).ids;
    // Direto no banco: são centenas de lançamentos, e cada pedido regravaria o arquivo.
    c.exec('BEGIN');
    const insAula = c.prepare('INSERT INTO ebd_aulas (classe_id, data, tema, texto_biblico, professor, visitantes) VALUES (?, ?, ?, ?, ?, ?)');
    const insPres = c.prepare('INSERT INTO ebd_presencas (aula_id, matricula_id, presente) VALUES (?, ?, ?)');
    const insReg = c.prepare('INSERT INTO atividade_registros (atividade_id, data, hora, tema, quantidade) VALUES (?, ?, ?, ?, ?)');
    for (const t of turmas) {
      const alunos = c.prepare("SELECT id, inicio FROM ebd_matriculas WHERE classe_id = ? AND papel = 'aluno'").all(t.cid);
      domingos.forEach((d, i) => {
        const [tema, texto] = estudos[t.nome][i % estudos[t.nome].length];
        const aula = Number(insAula.run(t.cid, d, tema, texto, t.professor, i % 5 === 0 ? 1 + (i % 3) : 0).lastInsertRowid);
        alunos.forEach((a, k) => {
          if (a.inicio > d) return;
          const sumido = t.nome === 'Adultos' && k === 1 && i >= domingos.length - 4; // aparece em "Faltaram"
          insPres.run(aula, a.id, !sumido && (i * 7 + k * 5 + t.cid) % 9 < (i > domingos.length / 2 ? 7 : 6) ? 1 : 0);
        });
      });
    }
    domingos.forEach((d, i) => {
      if (i < domingos.length - 1 || diaSem(HOJE) !== 0) insReg.run(ativ[0], d, '19:00', temasCulto[i % temasCulto.length], 38 + Math.round(i / 6) + ((i * 11) % 9));
      if (somarDias(d, 3) <= HOJE) insReg.run(ativ[1], somarDias(d, 3), '19:30', i % 3 ? null : 'Intercessão pelas famílias', 11 + ((i * 5) % 7));
      if (i % 2 && somarDias(d, 5) <= HOJE) insReg.run(ativ[2], somarDias(d, 5), '19:30', ['Catecismo Maior', 'Carta aos Gálatas'][i % 4 === 1 ? 0 : 1], 14 + ((i * 3) % 6));
    });
    c.exec('COMMIT');
  } catch (e) {
    console.warn('Dados de demonstração (funções, documentos, atas, visitação, tesouraria, Escola Dominical) incompletos:', e.message);
  }
}
fecharConexao(); // grava, cifrado
const arqSenha = path.join(DIR_DADOS, 'SENHA-DEMONSTRACAO.txt');
fs.writeFileSync(arqSenha, `Igreja de demonstração (dados fictícios): ${id}\nSenha: ${senha}\nChave de recuperação: ${recuperacao}\nSenha da tesouraria: ${SENHA_TESOURARIA}\nSenha do gabinete pastoral: ${SENHA_GABINETE}\n`);
console.log(`\n  ✦ Igreja de demonstração criada: ${id}`);
console.log(`    Senha: ${senha}`);
console.log(`    (anotada também em ${arqSenha})\n`);
