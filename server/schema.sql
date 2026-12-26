-- =============================================================
--  Secretaria IPB — esquema SQLite (um arquivo .db por igreja)
--  Datas sempre em ISO 'AAAA-MM-DD'. Timestamps em ISO completo.
-- =============================================================
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  chave TEXT PRIMARY KEY,
  valor TEXT
);

-- Dados da igreja e regras configuráveis (linha única, id = 1)
CREATE TABLE IF NOT EXISTS igreja (
  id                     INTEGER PRIMARY KEY CHECK (id = 1),
  nome                   TEXT NOT NULL DEFAULT 'Igreja Presbiteriana',
  cidade                 TEXT,
  uf                     TEXT,
  presbiterio            TEXT,
  sinodo                 TEXT,
  endereco               TEXT,
  -- Regras (Constituição da IPB / Modelo de Estatuto – Igreja Local)
  carencia_cargo_meses   INTEGER NOT NULL DEFAULT 6,   -- CI art. 13 §2
  carencia_oficial_meses INTEGER NOT NULL DEFAULT 12,  -- CI art. 13 §2 / Estatuto art. 7 §1
  mandato_oficial_anos   INTEGER NOT NULL DEFAULT 5,   -- CI art. 54
  mandato_pastor_anos    INTEGER NOT NULL DEFAULT 5,   -- CI art. 34 a
  quorum_age_num         INTEGER NOT NULL DEFAULT 1,   -- Estatuto art. 19 §1 (1/3)
  quorum_age_den         INTEGER NOT NULL DEFAULT 3,
  aviso_mandato_meses    INTEGER NOT NULL DEFAULT 3,   -- CI art. 54 §1
  validade_carta_meses   INTEGER NOT NULL DEFAULT 6,   -- CI art. 21
  ultimo_backup          TEXT,
  atualizado_em          TEXT
);
INSERT OR IGNORE INTO igreja (id) VALUES (1);

-- Pessoas (membros e ex-membros). Situação NÃO é guardada aqui:
-- é sempre derivada das movimentações (fonte única da verdade).
CREATE TABLE IF NOT EXISTS pessoas (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  nome              TEXT NOT NULL,
  nascimento        TEXT,
  genero            TEXT CHECK (genero IN ('M','F')),
  estado_civil      TEXT CHECK (estado_civil IN ('solteiro','casado','viuvo','divorciado','separado','uniao_estavel')),
  data_casamento    TEXT,
  conjuge_id        INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  conjuge_nome      TEXT,
  pai_nome          TEXT,             -- texto livre (legado / quando o pai não está cadastrado)
  mae_nome          TEXT,
  pai_id            INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  mae_id            INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  cadastro_aberto   INTEGER NOT NULL DEFAULT 0, -- 1 = citado por um familiar; dados a completar
  citado_por        INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  origem            TEXT,             -- app · formulario · citado
  telefone          TEXT,
  telefone2         TEXT,
  email             TEXT,
  logradouro        TEXT,
  numero            TEXT,
  complemento       TEXT,
  bairro            TEXT,
  cidade            TEXT,
  uf                TEXT,
  cep               TEXT,
  batismo_data      TEXT,
  batismo_tipo      TEXT CHECK (batismo_tipo IN ('infancia','adulto')),
  batismo_igreja    TEXT,
  batismo_oficiante TEXT,
  civilmente_capaz  INTEGER NOT NULL DEFAULT 1,
  congregacao       TEXT,           -- NULL = sede
  observacoes       TEXT,
  criado_em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em     TEXT
);
CREATE INDEX IF NOT EXISTS ix_pessoas_nome ON pessoas(nome);

-- Movimentações eclesiásticas — REGISTRO IMUTÁVEL.
-- Correções são feitas com um novo evento do tipo 'retificacao'
-- que aponta para o evento corrigido (retifica_id).
CREATE TABLE IF NOT EXISTS movimentacoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  pessoa_id      INTEGER NOT NULL REFERENCES pessoas(id),
  tipo           TEXT NOT NULL,
  data           TEXT NOT NULL,
  igreja_relacionada TEXT,          -- origem (admissão) ou destino (transferência)
  data_documento TEXT,              -- data da carta de transferência recebida
  data_fim       TEXT,              -- prazo determinado (afastamento)
  ata_referencia TEXT,              -- ex.: "Ata 214 do Conselho, 12/03/2026"
  observacao     TEXT,
  retifica_id    INTEGER REFERENCES movimentacoes(id),
  registrado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_mov_pessoa ON movimentacoes(pessoa_id, data);
CREATE INDEX IF NOT EXISTS ix_mov_data   ON movimentacoes(data);

CREATE TRIGGER IF NOT EXISTS mov_imutavel_update
BEFORE UPDATE ON movimentacoes
BEGIN
  SELECT RAISE(ABORT, 'Movimentações são imutáveis. Registre uma retificação.');
END;

CREATE TRIGGER IF NOT EXISTS mov_imutavel_delete
BEFORE DELETE ON movimentacoes
BEGIN
  SELECT RAISE(ABORT, 'Movimentações são imutáveis. Registre uma retificação.');
END;

-- Ofícios (perpétuos — CI art. 25 §1). Um registro por ordenação/ofício.
CREATE TABLE IF NOT EXISTS oficios (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pessoa_id       INTEGER REFERENCES pessoas(id),
  nome_livre      TEXT,             -- p/ pastor que não está no rol local
  oficio          TEXT NOT NULL CHECK (oficio IN ('ministro','presbitero','diacono')),
  data_ordenacao  TEXT,
  igreja_ordenacao TEXT,
  emerito_em      TEXT,             -- CI art. 44 / 57
  telefone        TEXT,             -- contato (útil p/ pastor fora do rol local)
  email           TEXT,
  presbiterio     TEXT,             -- concílio a que o ministro está jurisdicionado (CI art. 27)
  observacoes     TEXT,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK (pessoa_id IS NOT NULL OR nome_livre IS NOT NULL)
);

-- Mandatos (exercício temporário do ofício).
CREATE TABLE IF NOT EXISTS mandatos (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  oficio_id       INTEGER NOT NULL REFERENCES oficios(id) ON DELETE CASCADE,
  funcao          TEXT NOT NULL CHECK (funcao IN ('pastor_efetivo','pastor_designado','pastor_auxiliar','pastor_evangelista','presbitero','diacono')),
  data_eleicao    TEXT,
  data_posse      TEXT,
  inicio          TEXT NOT NULL,
  fim_previsto    TEXT,
  encerrado_em    TEXT,
  motivo_encerramento TEXT,
  ata_referencia  TEXT,
  observacoes     TEXT
);
CREATE INDEX IF NOT EXISTS ix_mandatos_oficio ON mandatos(oficio_id);

-- Cargos de mesa/diretoria: Conselho, Junta Diaconal, Administração Civil.
CREATE TABLE IF NOT EXISTS cargos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  orgao       TEXT NOT NULL CHECK (orgao IN ('conselho','junta_diaconal','administracao_civil')),
  cargo       TEXT NOT NULL,
  pessoa_id   INTEGER REFERENCES pessoas(id),
  nome_livre  TEXT,
  inicio      TEXT NOT NULL,
  fim         TEXT,
  ata_referencia TEXT,
  observacoes TEXT,
  CHECK (pessoa_id IS NOT NULL OR nome_livre IS NOT NULL)
);

-- Assembleias registradas (snapshot da lista gerada).
CREATE TABLE IF NOT EXISTS assembleias (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo        TEXT NOT NULL CHECK (tipo IN ('ordinaria','extraordinaria')),
  data        TEXT NOT NULL,
  materias    TEXT NOT NULL,        -- JSON
  snapshot    TEXT NOT NULL,        -- JSON com listas e quórum
  presentes   INTEGER,
  observacoes TEXT,
  criado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- =============================================================
--  Área pastoral (v2)
-- =============================================================

-- Atos pastorais: diário do trabalho do ministro, por atribuição (CI art. 30–31, 36; Princípios de Liturgia).
-- É um registro de trabalho (editável), distinto das movimentações do rol (imutáveis).
CREATE TABLE IF NOT EXISTS atos_pastorais (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  oficio_id     INTEGER NOT NULL REFERENCES oficios(id) ON DELETE CASCADE,
  tipo          TEXT NOT NULL,
  subtipo       TEXT,             -- concílio (reunião de concílio) ou modalidade (capelania)
  combinado     INTEGER NOT NULL DEFAULT 0, -- 1 = pregação e direção do mesmo culto num só registro
  data          TEXT NOT NULL,
  descricao     TEXT,
  local         TEXT,
  pessoa_id     INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  pessoas       TEXT,             -- nomes envolvidos (texto livre)
  quantidade    INTEGER,          -- batizados, participantes da Ceia, presentes…
  texto_biblico TEXT,
  observacao    TEXT,
  criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em TEXT
);
CREATE INDEX IF NOT EXISTS ix_atos_oficio_data ON atos_pastorais(oficio_id, data);
CREATE INDEX IF NOT EXISTS ix_atos_pessoa ON atos_pastorais(pessoa_id);

-- Férias, ausências e licenças do ministro (CI art. 39–42).
CREATE TABLE IF NOT EXISTS licencas_pastorais (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  oficio_id   INTEGER NOT NULL REFERENCES oficios(id) ON DELETE CASCADE,
  tipo        TEXT NOT NULL CHECK (tipo IN ('ferias','ausencia','licenca_saude','licenca_interesse')),
  inicio      TEXT NOT NULL,
  fim         TEXT NOT NULL,
  autorizacao TEXT,               -- ata do Conselho / comunicação ao Vice-Presidente / Presbitério
  observacao  TEXT,
  criado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- =============================================================
--  Cadastros recebidos por formulário (v4)
-- =============================================================
-- Respostas do formulário avulso, já decifradas, aguardando a decisão da secretaria.
CREATE TABLE IF NOT EXISTS cadastros_pendentes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  envio          TEXT NOT NULL UNIQUE,    -- identificador gerado pelo formulário (evita importar duas vezes)
  recebido_em    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  enviado_em     TEXT,
  alvo_id        INTEGER REFERENCES pessoas(id) ON DELETE SET NULL, -- formulário personalizado (cadastro em aberto)
  dados          TEXT NOT NULL,           -- JSON do formulário
  status         TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','aplicado','descartado')),
  resolvido_em   TEXT,
  resultado      TEXT,                    -- JSON: pessoas criadas/atualizadas, ou motivo do descarte
  consentimento_em TEXT                   -- aceite do termo (LGPD art. 11, I)
);

-- ============================================================================
-- Modelos de texto (cartas, certidões e atas). Os modelos padrão ficam no código
-- (server/modelos.js); aqui ficam os que a igreja criou ou adaptou.
CREATE TABLE IF NOT EXISTS modelos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  categoria     TEXT NOT NULL CHECK (categoria IN ('documento','ata')),
  tipo          TEXT NOT NULL,
  nome          TEXT NOT NULL,
  corpo         TEXT NOT NULL,
  padrao        INTEGER NOT NULL DEFAULT 0,       -- 1 = usado por padrão para o tipo
  criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em TEXT
);

-- Cartas, certidões e declarações emitidas (numeração anual por tipo).
CREATE TABLE IF NOT EXISTS documentos (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo                TEXT NOT NULL,
  numero              INTEGER NOT NULL,
  ano                 INTEGER NOT NULL,
  pessoa_id           INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  titulo              TEXT NOT NULL,
  corpo               TEXT NOT NULL,
  dados               TEXT NOT NULL DEFAULT '{}',  -- JSON: destinatário, assinantes, local e data
  emitido_em          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  movimentacao_id     INTEGER REFERENCES movimentacoes(id),
  cancelado_em        TEXT,
  motivo_cancelamento TEXT,
  UNIQUE (tipo, ano, numero)
);
CREATE INDEX IF NOT EXISTS ix_documentos_pessoa ON documentos(pessoa_id);

-- Livros de atas do Conselho (Regulamento para Confecção de Atas dos Concílios da IPB).
-- tipo 'disciplinar': atas de assuntos disciplinares, em livro próprio (art. 12 §4).
CREATE TABLE IF NOT EXISTS livros_atas (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo          TEXT NOT NULL DEFAULT 'conselho' CHECK (tipo IN ('conselho','disciplinar')),
  numero        INTEGER NOT NULL,
  abertura      TEXT NOT NULL,
  encerramento  TEXT,
  folhas        INTEGER NOT NULL DEFAULT 100 CHECK (folhas BETWEEN 50 AND 100),
  presidente    TEXT,
  local         TEXT,
  folha_inicial INTEGER NOT NULL DEFAULT 1,
  UNIQUE (tipo, numero)
);

CREATE TABLE IF NOT EXISTS atas (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  livro_id      INTEGER NOT NULL REFERENCES livros_atas(id),
  tipo          TEXT NOT NULL CHECK (tipo IN ('ordinaria','extraordinaria','auto')),
  numero        INTEGER,                     -- número da ata (autos de correção não têm)
  ata_ref_id    INTEGER REFERENCES atas(id), -- auto de correção, emenda ou acréscimo: a ata corrigida
  data          TEXT NOT NULL,
  hora_inicio   TEXT,
  hora_fim      TEXT,
  local         TEXT,
  dados         TEXT NOT NULL DEFAULT '{}',  -- JSON: presidência, presentes, itens…
  texto         TEXT NOT NULL DEFAULT '',
  notas         TEXT NOT NULL DEFAULT '[]',  -- JSON: notas de rodapé
  status        TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','lavrada')),
  folha_inicial INTEGER,
  folhas        INTEGER,
  lavrada_em    TEXT,
  aprovada_em   TEXT,
  criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em TEXT
);
CREATE INDEX IF NOT EXISTS ix_atas_livro ON atas(livro_id);

-- Ata lavrada não se altera (art. 13: sem entrelinhas, emendas ou rasuras): corrige-se por auto (art. 15).
CREATE TRIGGER IF NOT EXISTS trg_ata_lavrada_imutavel
BEFORE UPDATE OF texto, notas, dados, numero, data, livro_id ON atas
WHEN OLD.status = 'lavrada'
BEGIN
  SELECT RAISE(ABORT, 'Ata lavrada não pode ser alterada: registre um auto de correção, emenda ou acréscimo.');
END;
CREATE TRIGGER IF NOT EXISTS trg_ata_lavrada_sem_exclusao
BEFORE DELETE ON atas
WHEN OLD.status = 'lavrada'
BEGIN
  SELECT RAISE(ABORT, 'Ata lavrada não pode ser excluída.');
END;

CREATE TABLE IF NOT EXISTS ata_movimentacoes (
  ata_id          INTEGER NOT NULL REFERENCES atas(id) ON DELETE CASCADE,
  movimentacao_id INTEGER NOT NULL REFERENCES movimentacoes(id),
  PRIMARY KEY (ata_id, movimentacao_id)
);

-- Funções da igreja: sociedades internas, Escola Dominical, departamentos, ministérios, comissões.
CREATE TABLE IF NOT EXISTS grupos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo          TEXT NOT NULL CHECK (tipo IN ('sociedade','ebd','departamento','ministerio','comissao','outro')),
  nome          TEXT NOT NULL,
  sigla         TEXT,
  descricao     TEXT,
  idade_min     INTEGER,
  idade_max     INTEGER,
  genero        TEXT CHECK (genero IN ('M','F')),
  mandato_meses INTEGER,
  ativo         INTEGER NOT NULL DEFAULT 1,
  criado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS grupo_participacoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  grupo_id       INTEGER NOT NULL REFERENCES grupos(id) ON DELETE CASCADE,
  pessoa_id      INTEGER REFERENCES pessoas(id) ON DELETE CASCADE,
  nome_livre     TEXT,
  funcao         TEXT NOT NULL DEFAULT 'Membro',
  inicio         TEXT,
  fim            TEXT,
  ata_referencia TEXT,
  observacoes    TEXT,
  CHECK (pessoa_id IS NOT NULL OR nome_livre IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_participacoes_pessoa ON grupo_participacoes(pessoa_id);
CREATE INDEX IF NOT EXISTS ix_participacoes_grupo ON grupo_participacoes(grupo_id);

-- =============================================================
--  Plano de visitação (v1.2)
-- =============================================================
-- Visitas às famílias: planejadas e realizadas, por pastor, presbítero ou diácono (CI art. 36 a; 51; 53).
CREATE TABLE IF NOT EXISTS visitas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  pessoa_id       INTEGER NOT NULL REFERENCES pessoas(id) ON DELETE CASCADE, -- visitado (a família é a dele)
  visitante_id    INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  visitante_nome  TEXT,
  visitante_tipo  TEXT,               -- pastor | presbitero | diacono | outro
  motivo          TEXT NOT NULL DEFAULT 'rotina',
  urgente         INTEGER NOT NULL DEFAULT 0,
  data_prevista   TEXT,
  status          TEXT NOT NULL DEFAULT 'planejada' CHECK (status IN ('planejada','realizada','cancelada')),
  realizada_em    TEXT,
  ato_id          INTEGER REFERENCES atos_pastorais(id) ON DELETE SET NULL,
  observacao      TEXT,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em   TEXT
);
CREATE INDEX IF NOT EXISTS ix_visitas_pessoa ON visitas(pessoa_id);
CREATE INDEX IF NOT EXISTS ix_visitas_status ON visitas(status, data_prevista);

-- Distribuição das famílias entre os visitantes (gravada para cada pessoa da família).
CREATE TABLE IF NOT EXISTS visitacao_responsaveis (
  pessoa_id       INTEGER PRIMARY KEY REFERENCES pessoas(id) ON DELETE CASCADE,
  visitante_id    INTEGER REFERENCES pessoas(id) ON DELETE CASCADE,
  atualizado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- =============================================================
--  Relatório anual ao Presbitério (CI art. 68)
-- =============================================================
-- Valores digitados ou ajustados no relatório de cada ano (os demais são calculados do rol).
CREATE TABLE IF NOT EXISTS relatorios_anuais (
  ano             INTEGER PRIMARY KEY,
  valores         TEXT NOT NULL DEFAULT '{}',   -- JSON { campo: valor }
  anexos          TEXT NOT NULL DEFAULT '{}',   -- JSON { congregação: { nome, valores, oculta } }
  atualizado_em   TEXT
);

-- =============================================================
--  Áreas com senha própria (v1.3): tesouraria e gabinete pastoral
-- =============================================================
-- Cada área é um banco SQLite à parte, cifrado com a senha da própria área (e uma chave de
-- recuperação). Fica guardado aqui dentro, já cifrado: quem abre a igreja com a senha dela
-- NÃO consegue ler a tesouraria nem os aconselhamentos sem a senha de cada área.
CREATE TABLE IF NOT EXISTS areas_protegidas (
  area            TEXT PRIMARY KEY CHECK (area IN ('tesouraria','gabinete')),
  dados           BLOB NOT NULL,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em   TEXT,
  recuperacao_em  TEXT
);

-- Ofícios e documentos do Conselho e do pastor: expedidos (feitos no Rol) e recebidos.
CREATE TABLE IF NOT EXISTS correspondencias (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  sentido             TEXT NOT NULL CHECK (sentido IN ('expedido','recebido')),
  especie             TEXT NOT NULL DEFAULT 'oficio' CHECK (especie IN ('oficio','comunicado','outro')),
  numero              INTEGER,               -- expedidos: numeração anual por espécie, dada ao expedir
  ano                 INTEGER,
  data                TEXT NOT NULL,         -- expedido: data do documento; recebido: data do recebimento
  assunto             TEXT NOT NULL DEFAULT '',
  correspondente      TEXT NOT NULL DEFAULT '', -- destinatário ou remetente
  status              TEXT NOT NULL CHECK (status IN ('rascunho','expedido','cancelado','pendente','resolvido')),
  dados               TEXT NOT NULL DEFAULT '{}', -- JSON: texto, listas, assinantes; nº de origem, prazo, observações
  ata_id              INTEGER REFERENCES atas(id) ON DELETE SET NULL,
  resposta_a          INTEGER REFERENCES correspondencias(id) ON DELETE SET NULL,
  expedido_em         TEXT,
  motivo_cancelamento TEXT,
  criado_em           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em       TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_correspondencias_numero ON correspondencias(especie, ano, numero) WHERE sentido = 'expedido' AND numero IS NOT NULL;

-- Documento expedido não muda (o que foi enviado fica registrado): cancela-se e faz-se outro.
CREATE TRIGGER IF NOT EXISTS trg_correspondencia_expedida
BEFORE UPDATE OF dados, assunto, correspondente, data, numero, ano, especie ON correspondencias
WHEN OLD.sentido = 'expedido' AND OLD.status != 'rascunho'
BEGIN
  SELECT RAISE(ABORT, 'Documento expedido não pode ser alterado: cancele-o e expeça outro.');
END;

-- Arquivos (PDF ou imagem) dos documentos recebidos e das versões assinadas. O conteúdo fica fora do
-- banco, cifrado com a chave guardada aqui (ver server/anexos.js).
CREATE TABLE IF NOT EXISTS anexos (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  correspondencia_id INTEGER NOT NULL REFERENCES correspondencias(id) ON DELETE CASCADE,
  nome               TEXT NOT NULL,
  tipo               TEXT NOT NULL CHECK (tipo IN ('pdf','jpg','png')),
  tamanho            INTEGER NOT NULL,
  arquivo            TEXT NOT NULL UNIQUE,
  chave              TEXT NOT NULL,
  criado_em          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX IF NOT EXISTS ix_anexos_correspondencia ON anexos(correspondencia_id);

-- =============================================================
--  Escola Dominical e atividades (v1.7)
-- =============================================================
CREATE TABLE IF NOT EXISTS ebd_classes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT NOT NULL,
  idade_min   INTEGER,
  idade_max   INTEGER,
  local       TEXT,
  ativa       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- Matrícula: aluno ou professor de uma classe, num período. Quem muda de classe tem duas.
CREATE TABLE IF NOT EXISTS ebd_matriculas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  classe_id   INTEGER NOT NULL REFERENCES ebd_classes(id) ON DELETE CASCADE,
  pessoa_id   INTEGER REFERENCES pessoas(id) ON DELETE CASCADE,
  nome_livre  TEXT,                       -- quem não está cadastrado (criança da vizinhança, visitante…)
  nascimento  TEXT,                       -- só para nome_livre
  papel       TEXT NOT NULL DEFAULT 'aluno' CHECK (papel IN ('aluno','professor')),
  inicio      TEXT NOT NULL,
  fim         TEXT,
  CHECK (pessoa_id IS NOT NULL OR nome_livre IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_ebd_matriculas_classe ON ebd_matriculas(classe_id);
CREATE INDEX IF NOT EXISTS ix_ebd_matriculas_pessoa ON ebd_matriculas(pessoa_id);

-- Aula dada: estudo (tema), data, professor e visitantes.
CREATE TABLE IF NOT EXISTS ebd_aulas (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  classe_id     INTEGER NOT NULL REFERENCES ebd_classes(id) ON DELETE CASCADE,
  data          TEXT NOT NULL,
  tema          TEXT NOT NULL,
  texto_biblico TEXT,
  professor     TEXT,
  visitantes    INTEGER NOT NULL DEFAULT 0,
  observacao    TEXT,
  UNIQUE (classe_id, data)
);
CREATE INDEX IF NOT EXISTS ix_ebd_aulas_data ON ebd_aulas(data);

-- Chamada: uma linha por aluno chamado (presente ou ausente), para a frequência não mudar depois.
CREATE TABLE IF NOT EXISTS ebd_presencas (
  aula_id       INTEGER NOT NULL REFERENCES ebd_aulas(id) ON DELETE CASCADE,
  matricula_id  INTEGER NOT NULL REFERENCES ebd_matriculas(id) ON DELETE CASCADE,
  presente      INTEGER NOT NULL,
  PRIMARY KEY (aula_id, matricula_id)
);

-- Atividades que se repetem (culto, reunião de oração, estudo…), com dia e horário habituais.
CREATE TABLE IF NOT EXISTS atividades (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nome        TEXT NOT NULL,
  categoria   TEXT NOT NULL DEFAULT 'outro',
  dia_semana  INTEGER CHECK (dia_semana BETWEEN 0 AND 6),  -- 0 = domingo; vazio = sem dia fixo
  hora        TEXT,
  ativa       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- Cada realização: data, horário, tema e quantidade de pessoas. Não guarda nomes.
CREATE TABLE IF NOT EXISTS atividade_registros (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  atividade_id  INTEGER NOT NULL REFERENCES atividades(id) ON DELETE CASCADE,
  data          TEXT NOT NULL,
  hora          TEXT,
  tema          TEXT,
  quantidade    INTEGER NOT NULL,
  ato_id        INTEGER REFERENCES atos_pastorais(id) ON DELETE SET NULL  -- o mesmo culto nos atos pastorais
);
CREATE INDEX IF NOT EXISTS ix_atividade_registros ON atividade_registros(atividade_id, data);
CREATE INDEX IF NOT EXISTS ix_atividade_registros_data ON atividade_registros(data);
