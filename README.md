# Rol

**Rol** é o aplicativo de desktop para a secretaria da igreja local da **Igreja Presbiteriana do Brasil**: rol de membros, movimentações, oficiais e governo, assembleias, aniversários e área pastoral, fundamentado no *Manual Presbiteriano* (Constituição, Código de Disciplina, Princípios de Liturgia e Modelo de Estatuto – Igreja Local).

**Offline-first e local-first.** É um programa Electron sem servidor e sem rede: nenhuma porta é aberta e **não existe endereço de navegador** que leve aos dados. A interface é carregada por um protocolo interno do próprio programa (`app://`) e conversa com os dados pelo canal interno do Electron (IPC). Os dados de uma igreja só podem ser acessados **no computador onde ela está registrada, com a senha da igreja**, ou levados por backup/exportação.

## Usar

- **Download:** na página *Releases* do repositório no GitHub, baixe `Rol-<versão>-instalador.exe` (instala com atalhos na área de trabalho e no menu Iniciar) ou `Rol-<versão>-portatil.exe` (um único arquivo, roda sem instalar).
- **Gerar você mesmo (Windows):** na pasta do projeto, `npm install` e depois `npm run dist:win`; os dois `.exe` saem em `release/`.
- **Gerar pelo GitHub:** cada tag `v*` enviada ao GitHub dispara o build e publica os `.exe` numa Release — veja [GUIA-GITHUB.md](GUIA-GITHUB.md).

O Windows pode mostrar o aviso do SmartScreen na primeira execução, porque o programa não tem assinatura digital paga: clique em **Mais informações → Executar assim mesmo**.

**Nome anterior:** as primeiras versões do programa se chamavam *Secretaria IPB*. Ao abrir o Rol pela primeira vez, a pasta de dados antiga é trazida automaticamente — nada precisa ser refeito. Os formatos de arquivo (`.sipb` para backups protegidos e `.sipc` para cadastros) continuam os mesmos.

## Senha e proteção dos dados

- **Uma senha por igreja**, gerada ao acaso na criação (formato `XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`, cerca de 118 bits, sem caracteres ambíguos) e **mostrada uma única vez** — o aplicativo só continua depois que se confirma que ela foi guardada, com opção de copiar ou salvar em arquivo.
- **Arquivo cifrado:** cada igreja é um arquivo `.sipb` com o banco inteiro cifrado (AES-256-GCM; chave derivada da senha por scrypt). Ao abrir a igreja, o banco é decifrado **somente na memória**; cada alteração é gravada de volta, cifrada. Nenhum dado de membro fica em claro no disco. Qualquer adulteração do arquivo é detectada.
- **Abrir a igreja exige a senha.** A tela inicial mostra apenas nome, cidade, presbitério e quantidade de membros.
- **Exportar todos os dados exige a senha.** Formatos: *backup protegido* (`.sipb`, só abre com a senha) ou, para levar a outro sistema, *dados abertos* (`.json`/`.db`, sem proteção — o aplicativo avisa).
- **Recuperação:** com a igreja aberta, **Configurações → Senha da igreja → Revelar senha**. Se a senha for perdida e ninguém estiver com a igreja aberta, **não há como recuperar os dados** — é o preço de a proteção ser real.
- **Cópias automáticas:** uma por dia ao abrir a igreja, cifradas, em `dados/backups` (as 20 mais recentes).
- **Igrejas de versões anteriores** (arquivos `.db` sem senha) aparecem na tela inicial como "Sem senha"; ao abrir, recebem uma senha, e o banco e as cópias antigas dela são cifrados (as versões em claro são apagadas).
- **Importar:** um `.sipb` pede a senha daquele arquivo, que continua valendo; um `.json`/`.db` vira uma igreja nova com senha nova.

## Desenvolver

Requisito: **Node.js 22.13 ou superior** (só para desenvolver e empacotar; o programa pronto traz tudo dentro dele).

```bash
npm install
npm run dev          # abre o aplicativo numa janela Electron
```

No `npm run dev` não há servidor web: o Vite só recompila a interface em `dist/` a cada alteração em `src/`, e a janela recarrega sozinha; ao salvar algo em `server/` ou `electron/`, o aplicativo reinicia. Fechar a janela encerra tudo.

| Comando | O que faz |
|---|---|
| `npm run dev` | aplicativo em modo de desenvolvimento |
| `npm start` | compila a interface e abre o aplicativo como ficará empacotado |
| `npm run seed` | cria a igreja **de demonstração** (dados fictícios) na pasta de dados do aplicativo e mostra a senha dela (anotada também em `SENHA-DEMONSTRACAO.txt` na pasta de dados) |
| `npm test` | testes (regras constitucionais, família, formulário cifrado, fila e pasta de dados) — rodam com o Node do Electron |
| `npm run typecheck` | verificação de tipos da interface |
| `npm run dist:win` | gera instalador e `.exe` portátil para Windows (rodar no Windows) |
| `npm run dist:linux` | gera AppImage para Linux |

Em Linux, se o Electron reclamar de *sandbox* (por exemplo, como root), use `npm run dev -- --no-sandbox`.

## Tela inicial: uma base por igreja

O aplicativo sempre abre na **tela de igrejas**. Ali você escolhe a igreja, cria uma nova, importa um backup como nova igreja ou remove uma igreja da lista (o arquivo não é apagado: vai para `dados/backups`). Dentro do app, **Trocar de igreja** na barra lateral fecha a atual e volta a essa tela. Nenhuma igreja fica aberta enquanto a tela inicial está visível.

## Onde ficam os dados

Na pasta de dados do aplicativo — a mesma no `npm run dev`, no `npm run seed` e no programa instalado (menu **Arquivo → Abrir pasta de dados**):

- Windows: `%APPDATA%\Rol\dados`
- macOS: `~/Library/Application Support/Rol/dados`
- Linux: `~/.config/Rol/dados`

Para usar outra pasta, defina a variável `ROL_DADOS` (o nome antigo, `SECRETARIA_DADOS`, ainda é aceito). Desinstalar o programa não apaga os dados.

```
dados/
├── perfis/<igreja>.sipb     ← banco da igreja, cifrado com a senha dela
├── perfis/<igreja>.json     ← só nome, cidade, presbitério e contagens (para a tela inicial)
├── backups/                 ← cópias cifradas: diária, manuais, antes de restaurar e de igrejas removidas
└── perfil-ativo.txt
```

Em **Configurações e backup**: backup protegido (`.sipb`), exportação aberta (`.json`/`.db`), cópia local imediata e restauração a partir de qualquer desses formatos — sempre precedida de uma cópia cifrada do estado atual. A senha da igreja não muda numa restauração.

## Estrutura

```
electron/main.js           janela, protocolo interno app:// e canais IPC (dados, exportar, salvar, importar pasta)
electron/preload.cjs       ponte mínima entre a janela e o processo principal
scripts/dev.mjs            npm run dev: compilação contínua da interface + Electron (sem servidor)
scripts/seed.mjs           npm run seed (roda com o Node embutido no Electron)
build/icon.svg|png|ico     marca do Rol (cruz sob arco ogival, sobre as linhas do rol) e ícones
.github/workflows/         release.yml: gera os .exe no GitHub a cada tag v*
server/
├── app.js                 núcleo de dados: as rotas são atendidas em memória, sem rede
├── cripto.js              senha da igreja e cifra dos arquivos (.sipb)
├── caminho-dados.js       pasta de dados do aplicativo (AppData etc.)
├── db.js                  node:sqlite em memória, abrir/gravar cifrado, igrejas, transações
├── schema.sql             esquema (com gatilhos de imutabilidade)
├── servicos.js            consultas compostas (estado derivado, ofícios)
├── familia.js             cônjuge/pai/mãe/filhos por vínculo, cadastros em aberto, semelhança (duplicados)
├── formulario/            formulário avulso de cadastro (modelo.html autocontido + gerador)
├── seed.js                perfil de demonstração
├── regras/                ← o Manual Presbiteriano em código, sem dependência de banco
│   ├── catalogo.js        tipos de movimentação, funções, cargos, matérias de assembleia, bodas
│   ├── situacao.js        situação do membro derivada do histórico; transições permitidas
│   ├── oficiais.js        mandatos, disponibilidade, eméritos, quóruns, elegibilidade
│   ├── assembleia.js      votantes, impedidos, elegíveis, quórum e maioria
│   ├── pastoral.js        atribuições do ministro, tipos de ato, férias e licenças
│   └── datas.js
└── rotas/                 membros, movimentacoes, governo, pastoral, agenda, assembleias, sistema, cadastros
src/                       React 19 + Tailwind 4 (tema escuro carvão e ouro, fontes embutidas)
├── paginas/               Inicio (igrejas), Painel, Rol, Ficha, Cadastros, Movimentacoes, Governo, Pastoral, Aniversarios, Assembleias, Configuracoes
├── components/            ui.tsx (primitivas), Marca, Layout, FormMembro, FamiliaEditor, Movimentar
└── lib/                   api, contexto (dados/toasts), tipos, formato
tests/regras.test.js       19 cenários (rol, governo, assembleia, pastoral, senha e cifra)
tests/cadastros.test.js    5 cenários (família por vínculo, cadastro em aberto, formulário cifrado, fila)
tests/sistema.test.js      2 cenários (migração da pasta de dados)
```

## Família e cadastros em aberto

Em qualquer cadastro — no aplicativo ou pelo formulário — cônjuge, pai, mãe e filhos podem ser:

- **uma pessoa já cadastrada** (vínculo direto entre as fichas, gravado nos dois sentidos);
- **cadastrados junto**, com os dados que se souber;
- **deixados em aberto**: fica só o nome (e o que mais se souber). A pessoa existe no banco, marcada *em aberto* e com a indicação de quem a citou.

Um cadastro em aberto é **aproveitado** depois, sem duplicar: pela ficha (**Completar cadastro**) ou gerando o **formulário personalizado** daquela pessoa, que chega à fila já ligado à ficha dela. Os filhos ganham o titular como pai ou mãe (pelo gênero) e o cônjuge dele como o outro genitor.

Pessoas cadastradas sem recepção como membro (frequentadores, familiares, crianças ainda não batizadas, cadastros em aberto) ficam na aba **Sem vínculo** do rol — fora do rol, das assembleias e das estatísticas. A recepção continua sendo um ato do Conselho, registrado na ficha como movimentação.

## Cadastro pelos próprios membros (formulário avulso)

Para igrejas grandes, os membros podem preencher o próprio cadastro **sem que o aplicativo saia do computador da secretaria**:

1. Em **Cadastros recebidos → Gerar formulário**, o app salva um arquivo `.html` autocontido. Ele não contém dados de ninguém — só o nome da igreja e a **chave pública** dela.
2. O arquivo é enviado aos membros (WhatsApp, e-mail) ou publicado como página estática (o link pode ser enviado no lugar do arquivo). A página não se conecta a nada (política de segurança `connect-src 'none'`).
3. A pessoa preenche no celular ou computador. O próprio navegador **cifra** os dados (RSA-OAEP 3072 + AES-256-GCM) e gera um arquivo `.sipc`, que ela devolve: compartilhando (WhatsApp, e-mail), copiando como texto ou pelo **link de envio** (ex.: uma *solicitação de arquivos* do Dropbox, que deposita o arquivo direto numa pasta sua).
4. No app: **Importar da pasta** (lê os `.sipc` da pasta sincronizada e os move para `importados/`), **Importar arquivos** ou **Colar cadastro**.
5. Cada cadastro entra na **fila de pendentes**. O app procura quem já está cadastrado (nome, nascimento, telefone, e-mail, vínculos de família) e sugere vincular; você escolhe o que atualizar campo a campo, decide cada familiar (vincular, cadastrar junto, deixar em aberto ou não registrar) e **aplica** — ou descarta. Nada entra no banco sozinho.

Só o aplicativo com aquela igreja aberta consegue ler os arquivos: a chave privada fica dentro do banco cifrado. Um arquivo de outra igreja, adulterado ou repetido é recusado. Resolvido o cadastro, o conteúdo bruto é apagado da fila (minimização, LGPD art. 6º, III); o formulário registra o consentimento do titular (LGPD art. 11, I).

## Área pastoral

Em cada igreja, a **Área pastoral** registra o trabalho do pastor segundo suas funções e atribuições:

| Atribuição | Atividades registráveis | Fonte |
|---|---|---|
| Ministério da Palavra | pregação (com texto bíblico), estudo bíblico, Escola Dominical | CI art. 30; 36 b |
| Sacramentos | batismo de criança, profissão de fé, Ceia do Senhor, Ceia a enfermo | CI art. 31 a; PL cap. V–VII |
| Culto e atos solenes | direção de culto, casamento com efeito civil, bênção matrimonial, funeral, jejum/ações de graças, culto doméstico | CI art. 31 b–d; PL cap. III, IV, VIII, X, XI |
| Assistência pastoral | visita, visita a enfermo, aconselhamento, visita a afastados, assistência a necessitados | CI art. 36 a, e, f; PL cap. IX |
| Ensino e formação | catecúmenos, infância, mocidade, formação de oficiais | CI art. 36 f |
| Governo e concílios | **reunião de concílio** — Conselho, Presbitério, Sínodo ou Supremo Concílio —, presidência da Assembleia, ordenação de oficiais, supervisão | CI art. 36 d, g; 38; 59–62; EST art. 22; PL cap. XII |
| Capelania | **capelania escolar, hospitalar, militar ou policial**, com local e número de atendidos | CI art. 36 f; 37 |

- **Pregação e direção de culto num só registro:** tanto em *Pregação* quanto em *Direção de culto público* há a opção de unir os dois. O registro reúne os campos de ambos (texto bíblico, local, presentes) e conta como pregação e como direção de culto no relatório e no panorama; os presentes são somados uma vez só.
- **Capelania:** o Manual não trata da capelania nominalmente; o registro se apoia no CI art. 37 (ministros designados para beneficência, ensino ou outra obra de interesse eclesiástico, com a superintendência espiritual dos que lhes forem confiados) e no art. 36 f (cuidado dos enfermos e aflitos).
- **Pastores:** cadastrados como ofício de ministro (no rol local ou não), com presbitério de jurisdição, contatos e mandato (efetivo, designado, auxiliar ou evangelista). O mesmo cadastro aparece em *Oficiais e governo*.
- **Relatório de atos pastorais**, consolidado por atribuição e com lista detalhada opcional, pronto para imprimir: ao **Conselho** (CI art. 36, parágrafo único) ou ao **Presbitério** (CI art. 38).
- **Férias e licenças** com as regras da Constituição: férias de um mês por ano (art. 40), ausência acima de 10 dias exige licença do Conselho (art. 39), licença de saúde (art. 41) e para interesses particulares, de no máximo dois anos (art. 42).
- **Atribuições:** um panorama dos últimos 12 meses por atribuição, com o último registro de cada uma.
- Atividades ligadas a um membro (visitas, aconselhamento, batismos…) aparecem na ficha dele, em **Cuidado pastoral**.

Diferente das movimentações do rol, que são imutáveis, os atos pastorais são um diário de trabalho e podem ser corrigidos ou excluídos.

## Princípio central: histórico imutável, situação derivada

A ficha **não guarda** “comungante”, “afastado” ou “transferido”. Cada fato é um lançamento em `movimentacoes`, protegido por gatilhos SQLite que impedem `UPDATE` e `DELETE`. A situação atual é sempre recalculada a partir do histórico (`regras/situacao.js`), então rol e histórico nunca se contradizem. Erros de lançamento são corrigidos por **retificação**: um novo lançamento que anula o anterior, que continua visível (riscado) na linha do tempo.

Cada lançamento é validado contra a situação do membro **na data do fato** — o que permite digitar o histórico antigo em ordem.

## Regras implementadas

| Regra | Fonte |
|---|---|
| Comungante = quem fez pública profissão de fé; não comungante = menor de 18 batizado na infância sem profissão | CI art. 12 |
| Formas de admissão de comungantes (7) e de não comungantes (3) | CI art. 16–17 |
| Carta de transferência válida por 6 meses; membro segue sob nossa jurisdição até a efetivação | CI art. 21–22 |
| Sob processo: vedadas carta de transferência e exclusão a pedido | CI art. 23 §1 |
| Paradeiro ignorado 1 ano → rol separado; não encontrado 2 anos **após** isso → exclusão por ausência | CI art. 23 §2 |
| Não comungante que completa 18 anos: pendência de profissão de fé ou demissão por maioridade | CI art. 24 c |
| Penas: admoestação, afastamento (com ou sem prazo), exclusão, deposição; restauração | CD art. 9; 134 |
| Deposição e demissões encerram automaticamente os mandatos em curso | CD art. 9 d; CI art. 56 |
| Oficialato: homens, maiores de 18, civilmente capazes, 1 ano após a recepção (exceção a juízo do Conselho para oficiais vindos de igreja presbiteriana) | CI art. 13; 25 §2 |
| Mandato de presbítero/diácono: 5 anos, renovável; pendência 3 meses antes do fim | CI art. 54 |
| Pastor Efetivo eleito até 5 anos; Pastor Auxiliar 1 ano | CI art. 34 |
| Disponibilidade e título de Emérito (25+ anos de serviço) | CI art. 54 §2; 57 |
| Quórum do Conselho: Pastor + 1/3 dos presbíteros (mín. 2); matéria administrativa: mais da metade | EST art. 32–33 |
| Junta Diaconal: maioria; Administração civil: mais da metade | Regimento JD art. 16; CI art. 8 §2 |
| Assembleia: só comungantes em plena comunhão; afastados não participam | CI art. 9; EST art. 16; 50 §2 |
| Pautas de estatuto, orçamento/administração e imóveis exigem maiores e civilmente capazes | CI art. 9 §2; EST art. 20 |
| AGO: qualquer número. AGE: 1/3 dos arrolados na sede em 1ª convocação; qualquer número em 2ª, após 7 dias; edital com 7 dias | EST art. 18–19 |
| Deliberação: mais de 50% dos votos dos presentes | EST art. 21 |

Os prazos (carências, mandatos, aviso, validade de carta e fração de quórum) são configuráveis em **Configurações**, com os valores do Manual como padrão.

## Pontos em que o código segue o Manual e não a especificação original

1. **Carência de 6 meses / 1 ano** é requisito para **ser votado** (exercer cargo eletivo / oficialato), não para votar (CI art. 13 §2). Todo comungante em plena comunhão vota.
2. **Comungante não depende de idade.** Um adolescente que fez profissão de fé é comungante e vota em eleições; ele só fica de fora quando a pauta tem matéria civil (art. 9 §2).
3. **Exclusão por ausência** ocorre dois anos *depois* da inscrição no rol separado (que por sua vez exige um ano de paradeiro ignorado) — três anos no total.
4. **Mesa Administrativa** não é órgão autônomo no Manual: a administração civil compete ao Conselho, que pode incluir diáconos (CI art. 8). O módulo registra a diretoria civil com mandatos e quórum.
5. O quórum da AGE usa a regra do Modelo de Estatuto da edição 2026 (1/3 dos arrolados na sede). Membros de congregações são marcados na ficha e votam, mas não entram na base do quórum.
