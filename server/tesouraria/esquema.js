// Banco da TESOURARIA (área com senha própria). Valores sempre em centavos (inteiros).

export const ESQUEMA_TESOURARIA = `
CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT);

CREATE TABLE IF NOT EXISTS contas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nome            TEXT NOT NULL,
  tipo            TEXT NOT NULL DEFAULT 'banco' CHECK (tipo IN ('caixa','banco','aplicacao')),
  banco           TEXT,
  agencia         TEXT,
  numero          TEXT,
  saldo_inicial   INTEGER NOT NULL DEFAULT 0,
  data_saldo_inicial TEXT,
  ativa           INTEGER NOT NULL DEFAULT 1,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

-- grupo: campo do Relatório ao Presbitério em que a categoria entra (CSM-IPB, parte IV).
CREATE TABLE IF NOT EXISTS categorias (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  nome            TEXT NOT NULL,
  tipo            TEXT NOT NULL CHECK (tipo IN ('receita','despesa')),
  grupo           TEXT NOT NULL,
  contribuicao    INTEGER NOT NULL DEFAULT 0,  -- dízimo/oferta pessoal: pede o contribuinte
  ativa           INTEGER NOT NULL DEFAULT 1,
  ordem           INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lancamentos (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  data            TEXT NOT NULL,
  tipo            TEXT NOT NULL CHECK (tipo IN ('receita','despesa','transferencia')),
  valor           INTEGER NOT NULL CHECK (valor > 0),
  conta_id        INTEGER NOT NULL REFERENCES contas(id),
  conta_destino_id INTEGER REFERENCES contas(id),
  categoria_id    INTEGER REFERENCES categorias(id),
  descricao       TEXT,
  pessoa_id       INTEGER,           -- membro do rol (id da igreja); sem chave estrangeira: outro banco
  pessoa_nome     TEXT,              -- nome no momento do lançamento (ou contribuinte de fora do rol)
  forma           TEXT,              -- dinheiro | pix | transferencia | cheque | cartao | boleto | outro
  documento       TEXT,              -- nº do recibo, nota fiscal, comprovante
  conciliado      INTEGER NOT NULL DEFAULT 0,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  atualizado_em   TEXT
);
CREATE INDEX IF NOT EXISTS ix_lanc_data ON lancamentos(data);
CREATE INDEX IF NOT EXISTS ix_lanc_conta ON lancamentos(conta_id, data);
CREATE INDEX IF NOT EXISTS ix_lanc_categoria ON lancamentos(categoria_id, data);
CREATE INDEX IF NOT EXISTS ix_lanc_pessoa ON lancamentos(pessoa_id, data);

-- Meses fechados (balancete conferido): lançamentos desses meses ficam travados.
CREATE TABLE IF NOT EXISTS fechamentos (
  mes             TEXT PRIMARY KEY,   -- AAAA-MM
  fechado_em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  observacao      TEXT
);
`;

export const GRUPOS = {
  rec_dizimos: { tipo: 'receita', rotulo: 'Dízimos e ofertas' },
  rec_especificas: { tipo: 'receita', rotulo: 'Ofertas específicas e outras receitas' },
  desp_patrimonio: { tipo: 'despesa', rotulo: 'Patrimônio' },
  desp_causas_locais: { tipo: 'despesa', rotulo: 'Causas locais' },
  desp_evangelismo: { tipo: 'despesa', rotulo: 'Evangelismo local' },
  desp_missoes: { tipo: 'despesa', rotulo: 'Missões' },
  desp_sustento: { tipo: 'despesa', rotulo: 'Sustento pastoral' },
  desp_verba_presbiterial: { tipo: 'despesa', rotulo: 'Verba presbiterial' },
  desp_dizimo_sc: { tipo: 'despesa', rotulo: 'Dízimo ao Supremo Concílio' },
};

// [nome, tipo, grupo, contribuicao]
const CATEGORIAS_PADRAO = [
  ['Dízimos', 'receita', 'rec_dizimos', 1],
  ['Ofertas dos cultos', 'receita', 'rec_dizimos', 0],
  ['Ofertas da Escola Dominical', 'receita', 'rec_dizimos', 0],
  ['Ofertas pessoais', 'receita', 'rec_dizimos', 1],
  ['Ofertas missionárias', 'receita', 'rec_especificas', 1],
  ['Ofertas para construção e patrimônio', 'receita', 'rec_especificas', 1],
  ['Doações com destinação', 'receita', 'rec_especificas', 0],
  ['Rendimentos de aplicações', 'receita', 'rec_especificas', 0],
  ['Outras receitas', 'receita', 'rec_especificas', 0],
  ['Côngruas e sustento pastoral', 'despesa', 'desp_sustento', 0],
  ['Fundo de Amparo Pastoral (FAP)', 'despesa', 'desp_sustento', 0],
  ['Dízimo ao Supremo Concílio', 'despesa', 'desp_dizimo_sc', 0],
  ['Verba presbiterial', 'despesa', 'desp_verba_presbiterial', 0],
  ['Missões e missionários', 'despesa', 'desp_missoes', 0],
  ['Evangelismo', 'despesa', 'desp_evangelismo', 0],
  ['Folha de pagamento e encargos', 'despesa', 'desp_causas_locais', 0],
  ['Água, energia, telefone e internet', 'despesa', 'desp_causas_locais', 0],
  ['Aluguel e condomínio', 'despesa', 'desp_causas_locais', 0],
  ['Manutenção e limpeza', 'despesa', 'desp_causas_locais', 0],
  ['Material de culto e Escola Dominical', 'despesa', 'desp_causas_locais', 0],
  ['Assistência social (diaconia)', 'despesa', 'desp_causas_locais', 0],
  ['Sociedades internas e eventos', 'despesa', 'desp_causas_locais', 0],
  ['Impostos e tarifas bancárias', 'despesa', 'desp_causas_locais', 0],
  ['Obras, móveis e equipamentos', 'despesa', 'desp_patrimonio', 0],
  ['Outras despesas', 'despesa', 'desp_causas_locais', 0],
];

export function migrarTesouraria(banco) {
  const versao = banco.prepare("SELECT valor FROM meta WHERE chave = 'versao'").get()?.valor;
  if (!versao) {
    const ins = banco.prepare('INSERT INTO categorias (nome, tipo, grupo, contribuicao, ordem) VALUES (?, ?, ?, ?, ?)');
    CATEGORIAS_PADRAO.forEach(([nome, tipo, grupo, contrib], i) => ins.run(nome, tipo, grupo, contrib, i));
    banco.prepare("INSERT INTO contas (nome, tipo) VALUES ('Caixa (dinheiro)', 'caixa')").run();
  }
  banco.prepare("INSERT INTO meta (chave, valor) VALUES ('versao', '1') ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run();
}
