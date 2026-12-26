// Banco do GABINETE PASTORAL (área com senha própria): aconselhamentos.
// O conteúdo do aconselhamento é sigiloso (CI art. 36 e; Código de Disciplina): só quem tem a
// senha do gabinete o lê. Na ficha do membro, o histórico só aparece com o gabinete aberto.
// O relatório anual do ministro também fica aqui: tem dados pessoais, previdenciários e a avaliação
// que ele faz do próprio ministério.

export const ESQUEMA_GABINETE = `
CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT);

CREATE TABLE IF NOT EXISTS aconselhamentos (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  status                TEXT NOT NULL DEFAULT 'esboco' CHECK (status IN ('esboco','efetuado')),
  data                  TEXT,              -- obrigatória quando efetuado
  tema                  TEXT,
  vinculo               TEXT NOT NULL DEFAULT 'membros' CHECK (vinculo IN ('membros','visitante','solto')),
  visitante_nome        TEXT,
  visitante_contato     TEXT,
  conselheiro_oficio_id INTEGER,           -- pastor/oficial do rol (id da igreja)
  conselheiro_nome      TEXT,
  anotacoes             TEXT,
  encaminhamentos       TEXT,
  proximo_encontro      TEXT,
  ato_id                INTEGER,           -- ato pastoral registrado (sem nome e sem conteúdo)
  criado_em             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em         TEXT
);
CREATE INDEX IF NOT EXISTS ix_acons_status ON aconselhamentos(status, data);

CREATE TABLE IF NOT EXISTS aconselhamento_pessoas (
  aconselhamento_id     INTEGER NOT NULL REFERENCES aconselhamentos(id) ON DELETE CASCADE,
  pessoa_id             INTEGER NOT NULL,  -- membro do rol (id da igreja)
  nome                  TEXT,              -- nome no momento (se a pessoa sair do rol)
  PRIMARY KEY (aconselhamento_id, pessoa_id)
);
CREATE INDEX IF NOT EXISTS ix_acons_pessoa ON aconselhamento_pessoas(pessoa_id);

-- Relatório anual do ministro ao Presbitério: dados pessoais, avaliação e planejamento (v1.8).
CREATE TABLE IF NOT EXISTS relatorios_ministro (
  ano                   INTEGER NOT NULL,
  oficio_id             INTEGER NOT NULL,  -- ministro (id da igreja)
  valores               TEXT NOT NULL DEFAULT '{}',
  atualizado_em         TEXT,
  PRIMARY KEY (ano, oficio_id)
);
`;

export function migrarGabinete(banco) {
  banco.prepare("INSERT INTO meta (chave, valor) VALUES ('versao', '1') ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run();
}
