# Rol

![Rol — secretaria da igreja local](docs/imagens/capa.png)

**Rol** é o aplicativo de desktop para a secretaria da igreja local da **Igreja Presbiteriana do Brasil**: rol de membros, movimentações, oficiais e governo, livro de atas do Conselho, **ofícios e documentos**, cartas e certidões, relatório anual ao Presbitério, lista para comunicação, funções da igreja (sociedades internas, EBD, ministérios), assembleias, aniversários, **Escola Dominical**, **atividades** e **estatísticas**, **tesouraria** e área pastoral com plano de visitação e **aconselhamentos**, fundamentado no *Manual Presbiteriano* (Constituição, Código de Disciplina, Princípios de Liturgia e Modelo de Estatuto – Igreja Local).

**Offline-first e local-first.** É um programa Electron sem servidor: nenhuma porta fica aberta e **não existe endereço de navegador** que leve aos dados. A interface é carregada por um protocolo interno do próprio programa (`app://`) e conversa com os dados pelo canal interno do Electron (IPC). Os dados de uma igreja só abrem **com a senha da igreja** — no computador onde ela está ou, com a **nuvem opcional** (Firebase), em outros computadores da mesma conta, para onde vai apenas o arquivo **já cifrado**.

## Telas

<sub>Todas as imagens usam a igreja de demonstração, com nomes e dados fictícios.</sub>

<table>
<tr>
<td width="50%"><img src="docs/imagens/painel.png" alt="Painel"><br><b>Painel</b> — números do rol, pendências do Conselho geradas pelo histórico e próximos aniversários.</td>
<td width="50%"><img src="docs/imagens/ficha.png" alt="Ficha do membro"><br><b>Ficha do membro</b> — situação derivada do histórico, família por vínculo e linha do tempo eclesiástica.</td>
</tr>
<tr>
<td><img src="docs/imagens/ata-assuntos.png" alt="Editor de ata"><br><b>Atas do Conselho</b> — cada assunto com <i>assunto tratado</i> e <i>resolução(ões)</i>; o texto da ata e as notas de rodapé são gerados ao lado.</td>
<td><img src="docs/imagens/ata-lavrada.png" alt="Ata lavrada"><br><b>Ata lavrada</b> — parágrafo único, folhas numeradas, notas de rodapé e assinaturas, como pede o Regulamento de Atas.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/imagens/oficio.png" alt="Ofícios e documentos"><br><b>Ofícios e documentos</b> — requerimentos, ofícios e comunicados do Conselho e do pastor, com a folha ao lado e o papel timbrado da igreja, prontos em PDF.</td>
</tr>
<tr>
<td><img src="docs/imagens/visitacao.png" alt="Plano de visitação"><br><b>Plano de visitação</b> — famílias por prioridade, responsável por família e agenda semanal.</td>
<td><img src="docs/imagens/relatorio.png" alt="Relatórios anuais"><br><b>Relatórios anuais</b> — os modelos da IPB (igreja, congregações e ministro) preenchidos com o que o Rol já sabe, em Excel e PDF.</td>
</tr>
<tr>
<td><img src="docs/imagens/tesouraria.png" alt="Tesouraria"><br><b>Tesouraria</b> — senha própria, contas, dízimos e ofertas, balancete do mês e a parte financeira do relatório ao Presbitério.</td>
<td><img src="docs/imagens/aconselhamentos.png" alt="Aconselhamentos"><br><b>Aconselhamentos</b> — gabinete pastoral com senha própria: esboços e aconselhamentos efetuados, no histórico de cada membro.</td>
</tr>
<tr>
<td><img src="docs/imagens/estatisticas.png" alt="Estatísticas"><br><b>Estatísticas</b> — entradas e saídas por ano, tamanho do rol, Escola Dominical e atividades.</td>
<td><img src="docs/imagens/ebd.png" alt="Escola Dominical"><br><b>Escola Dominical</b> — classes, chamada e o estudo de cada domingo.</td>
</tr>
<tr>
<td><img src="docs/imagens/comunicacao.png" alt="Lista para comunicação"><br><b>Lista para comunicação</b> — filtros, telefones para o WhatsApp, e-mails, contatos e planilha.</td>
<td><img src="docs/imagens/certidao.png" alt="Certidão"><br><b>Cartas e certidões</b> — preenchidas pela ficha, numeradas por ano e prontas para imprimir.</td>
</tr>
</table>

<details>
<summary><b>Mais telas</b> (rol, governo, área pastoral, funções, assembleias…)</summary>
<br>
<table>
<tr>
<td width="50%"><img src="docs/imagens/inicio.png" alt="Tela inicial"><br><b>Tela inicial</b> — uma base cifrada por igreja, aberta só com a senha.</td>
<td width="50%"><img src="docs/imagens/rol.png" alt="Rol de membros"><br><b>Rol de membros</b> — comungantes, não comungantes, rol separado e histórico.</td>
</tr>
<tr>
<td><img src="docs/imagens/governo.png" alt="Oficiais e governo"><br><b>Oficiais e governo</b> — mandatos, quórum do Conselho e mesa.</td>
<td><img src="docs/imagens/pastoral.png" alt="Área pastoral"><br><b>Área pastoral</b> — atos pastorais por atribuição, relatórios, férias e licenças.</td>
</tr>
<tr>
<td><img src="docs/imagens/funcoes.png" alt="Funções da igreja"><br><b>Funções da igreja</b> — sociedades internas, EBD e ministérios, com diretoria e mandatos.</td>
<td><img src="docs/imagens/assembleias.png" alt="Assembleias"><br><b>Assembleias</b> — votantes, impedidos, elegíveis, quórum e maioria pela pauta.</td>
</tr>
<tr>
<td><img src="docs/imagens/ata-editor.png" alt="Dados da reunião"><br><b>Dados da reunião</b> — presenças tiradas do Conselho em exercício, quórum e ata anterior.</td>
<td><img src="docs/imagens/aniversarios.png" alt="Aniversários e bodas"><br><b>Aniversários e bodas</b> — calendário do mês, pronto para o boletim.</td>
</tr>
<tr>
<td><img src="docs/imagens/relatorio-ministro.png" alt="Relatório do ministro"><br><b>Relatório do ministro</b> — números da Área pastoral, avaliação e planejamento, sob a senha do gabinete.</td>
<td><img src="docs/imagens/balancete.png" alt="Balancete"><br><b>Balancete do mês</b> — receitas e despesas por categoria, saldos por conta e assinaturas.</td>
</tr>
<tr>
<td><img src="docs/imagens/nuvem-configuracoes.png" alt="Nuvem"><br><b>Nuvem (opcional)</b> — conta por e-mail ou Google, igrejas em vários computadores, convites e link de cadastro online.</td>
<td></td>
</tr>
</table>
</details>

**Site de apresentação:** <https://rol-app.github.io/> (código em [Rol-App/rol-app.github.io](https://github.com/Rol-App/rol-app.github.io)).

## Usar

- **Download:** na página *Releases* do repositório no GitHub:
  - Windows: `Rol-<versão>-instalador.exe` (instala com atalhos; **atualiza sozinho**) ou `Rol-<versão>-portatil.exe` (um único arquivo, roda sem instalar; avisa quando há versão nova);
  - Linux: `Rol-<versão>-linux.AppImage` — dê permissão de execução (`chmod +x`) e abra; **atualiza sozinho**. Requer FUSE (na maioria das distribuições já vem; no Ubuntu 22.04+ instale `libfuse2`).
- **Gerar você mesmo:** `npm install` e depois `npm run dist:win` (no Windows) ou `npm run dist:linux` (no Linux); os arquivos saem em `release/`.
- **Gerar pelo GitHub:** cada tag `v*` enviada ao GitHub dispara o build de Windows e Linux e publica tudo numa Release — veja [GUIA-GITHUB.md](GUIA-GITHUB.md).

## Atualização automática

O instalador do Windows e o AppImage do Linux procuram versão nova ao abrir (alguns segundos depois), baixam em segundo plano e mostram o aviso **Reiniciar e atualizar**; o arquivo baixado é conferido pelo resumo SHA-512 publicado na Release. A versão portátil só avisa e abre a página de download. A verificação consulta apenas a página de versões do Rol no GitHub — **nenhum dado de igreja sai do computador** — e pode ser desligada em **Configurações → Atualizações**. Para funcionar, o repositório precisa ser **público**.

O Windows pode mostrar o aviso do SmartScreen na primeira execução, porque o programa não tem assinatura digital paga: clique em **Mais informações → Executar assim mesmo**.

**Nome anterior:** as primeiras versões do programa se chamavam *Secretaria IPB*. Ao abrir o Rol pela primeira vez, a pasta de dados antiga é trazida automaticamente — nada precisa ser refeito. Os formatos de arquivo (`.sipb` para backups protegidos e `.sipc` para cadastros) continuam os mesmos.

## Senha e proteção dos dados

- **Uma senha por igreja**, gerada ao acaso na criação (formato `XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`, cerca de 118 bits, sem caracteres ambíguos) e **mostrada uma única vez** — o aplicativo só continua depois que se confirma que ela foi guardada, com opção de copiar ou salvar em arquivo.
- **Arquivo cifrado:** cada igreja é um arquivo `.sipb` com o banco inteiro compactado e cifrado (AES-256-GCM; chave derivada da senha por scrypt). Ao abrir a igreja, o banco é decifrado **somente na memória**; cada alteração é gravada de volta, cifrada. Nenhum dado de membro fica em claro no disco. Qualquer adulteração do arquivo é detectada.
- **Abrir a igreja exige a senha.** A tela inicial mostra apenas nome, cidade, presbitério e quantidade de membros.
- **Exportar todos os dados exige a senha.** Formatos: *backup protegido* (`.sipb`, só abre com a senha) ou, para levar a outro sistema, *dados abertos* (`.json`/`.db`, sem proteção — o aplicativo avisa). Todos levam os arquivos anexados, a tesouraria e o gabinete pastoral. Nos abertos, essas duas áreas continuam sob a senha delas; no `.json`, quem digitar a senha de cada uma as leva também em formato legível (`areas_abertas`).
- **Chave de recuperação:** junto com a senha, cada igreja recebe uma segunda chave (`XXXX-…`, 8 grupos), para guardar **separada** da senha (por exemplo, com o presidente do Conselho). Na tela inicial, **Esqueci a senha** aceita essa chave: a igreja abre e a senha é mostrada. Tecnicamente, uma chave aleatória cifra os dados, e ela fica guardada no arquivo em dois "cofres" — um aberto pela senha, outro pela chave de recuperação. Pode ser gerada de novo em **Configurações → Chave de recuperação** (igrejas criadas antes da 1.1 começam sem ela; o Painel avisa).
- **Revelar a senha:** com a igreja aberta, **Configurações → Senha da igreja → Revelar senha**. Sem senha, sem chave de recuperação e sem ninguém com a igreja aberta, **não há como recuperar os dados** — é o preço de a proteção ser real.
- **Cópias automáticas:** uma por dia ao abrir a igreja, cifradas, em `dados/backups` (as 20 mais recentes), e uma antes de cada importação de planilha e de cada restauração. Os arquivos anexados não são repetidos em cada cópia: um anexo apagado continua em `dados/anexos` por 30 dias, e restaurar uma cópia nesse prazo o encontra.
- **Segunda pasta de backup:** em **Configurações → Segunda pasta de backup**, escolha um pendrive, HD externo ou pasta sincronizada (OneDrive, Google Drive, Dropbox). O Rol copia a igreja para lá ao abri-la (se a última cópia tiver mais de 20 horas) e ao fechá-la ou sair do programa, quando houve alterações; mantém as 10 cópias mais recentes. As cópias são o arquivo cifrado — só abrem com a senha ou a chave de recuperação. O Painel avisa se a pasta não estiver configurada, disponível ou em dia. Os arquivos anexados vão uma vez só, cifrados, para a pasta `… - anexos` ao lado das cópias: **mantenha as duas juntas**.
- **Igrejas de versões anteriores** (arquivos `.db` sem senha) aparecem na tela inicial como "Sem senha"; ao abrir, recebem uma senha, e o banco e as cópias antigas dela são cifrados (as versões em claro são apagadas).
- **Importar:** um `.sipb` pede a senha (ou a chave de recuperação) daquele arquivo, que continuam valendo; um `.json`/`.db` vira uma igreja nova com senha e chave novas.

- **Tesouraria e gabinete pastoral com senha própria:** cada área tem a sua senha (escolhida no primeiro acesso, com chave de recuperação mostrada uma vez) e é um banco cifrado **dentro** do arquivo da igreja. Quem tem só a senha da igreja não lê a tesouraria nem os aconselhamentos. A área fecha sozinha após 15 minutos sem uso; 5 senhas erradas seguidas pedem 30 segundos de espera.

## Nuvem (opcional)

Com a nuvem ligada (Firebase, plano gratuito — configuração única descrita em [docs/FIREBASE.md](docs/FIREBASE.md)):

- **Conta:** e-mail e senha (com confirmação do e-mail) ou Google — nunca anônima. A sessão fica cifrada pelo sistema operacional.
- **Igrejas por conta:** *Configurações → Nuvem → Ligar esta igreja à nuvem*. Em outro computador: entrar na conta → *Na sua nuvem → Baixar* → abrir **com a senha da igreja** (a proteção continua igual).
- **Sincronização sem enxurrada:** depois de uma alteração, o Rol espera ~18 s sem novas alterações (no máximo 2 min de edição contínua) e envia uma versão nova. Sem internet, tudo continua funcionando e o envio acontece quando a conexão voltar; ao fechar o programa, o envio pendente é concluído.
- **Quem mais está mexendo:** a tela mostra quem está com a igreja aberta e em que área ("Maria também está em Atas"). Se duas pessoas alterarem ao mesmo tempo, **nada é sobrescrito**: o Rol pede para escolher a versão e guarda a outra em `dados/backups`.
- **Convites:** quem ligou a igreja convida por e-mail; a pessoa aceita ao entrar no Rol e também precisa da senha da igreja.
- **Link de cadastro online:** `https://<projeto>.web.app/cadastro/#<igreja>` — o cadastro é cifrado no celular de quem preenche e **chega sozinho** à fila de *Cadastros recebidos* (a secretaria confere antes de aplicar). O formulário avulso (.html) gerado com o link aberto também envia direto.
- **Regras de segurança** (`firestore.rules`): só contas confirmadas; cada conta só acessa as igrejas a que tem acesso; pedaços do arquivo com tamanho e versão conferidos; a caixa de entrada só aceita cadastros cifrados para aquela igreja. Testadas contra os emuladores oficiais a cada envio ao GitHub (*Actions → Nuvem*).

## Tesouraria

Contas (caixa, bancos, aplicações) com saldo inicial; receitas, despesas e transferências; dízimos e ofertas com contribuinte (busca no rol ou nome livre); conferência com o extrato; **fechamento do mês** (trava os lançamentos daquele mês); **balancete mensal** e **movimento do ano** para imprimir/PDF, com campos de assinatura; **contribuições por pessoa** e comprovante anual; planilha (CSV). Cada categoria indica a linha da parte IV do **Relatório ao Presbitério** (dízimos e ofertas, ofertas específicas, causas locais, sustento pastoral, missões, verba presbiterial, dízimo ao Supremo Concílio…): **Preencher com a tesouraria** completa a parte financeira do relatório. Valores guardados em centavos (sem erros de arredondamento).

## Aconselhamentos (gabinete pastoral)

Na *Área pastoral → Aconselhamentos*, protegida pela senha do gabinete: anotações em **esboço** (em preparo) ou **efetuadas** (já realizadas), ligadas a um ou mais membros do rol (ex.: um casal), a um visitante ou "soltas"; tema, conselheiro, anotações, encaminhamentos e próximo encontro. O aconselhamento efetuado entra no **histórico do membro** (ficha → *Cuidado pastoral → Aconselhamentos*, só com o gabinete aberto) e, se o conselheiro for ministro, conta nos atos pastorais **sem nome e sem assunto**. A ficha mostra também o **histórico completo de visitas** (plano de visitação e atos pastorais de visita).

## Escola Dominical

*Vida da igreja → Escola Dominical*. **Classes** com faixa etária (que serve para sugerir alunos), **matrícula** de alunos e professores com data de início — do cadastro ou só pelo nome — e **mudança de classe** de vários alunos de uma vez, sem perder a frequência anterior. A **chamada** guarda quem estava presente e quem faltou, o tema, o texto bíblico, o professor e os visitantes; uma aula por classe e data, que pode ser corrigida depois. Quem falta a três aulas seguidas aparece em destaque. A ficha do membro mostra a classe e a frequência, e os números de alunos e professores vão para o Relatório ao Presbitério (sem classes cadastradas, continuam valendo os participantes do grupo EBD em *Funções da igreja*).

## Atividades

*Vida da igreja → Atividades*. Cadastre uma vez o que se repete (dia da semana e horário); depois, cada realização leva **data, horário, tema e quantidade de pessoas** — sem nomes. A tela lembra o que falta registrar. Opcionalmente, o registro entra também nos **atos pastorais** (dirigi, preguei, estudo…); corrigir ou excluir um atualiza o outro.

## Estatísticas

*Vida da igreja → Estatísticas*, com PDF e planilha:

- **Membros**: entradas e saídas por ano, por forma, homens e mulheres e idade; saldo e tamanho do rol. São os números dos relatórios anuais ao Presbitério, com a sede e as congregações somadas. Não contam como entrada nem como saída: o não comungante que professa a fé e o afastado restaurado (já estavam no rol) e a transcrição do rol anterior.
- **Anos anteriores ao Rol**: *Digitar totais de um ano*; os valores ficam no relatório daquele ano e podem voltar ao calculado.
- **Escola Dominical**: alunos, média por domingo, frequência por classe e lista de estudos.
- **Atividades**: quantas vezes, média, maior e menor presença, e comparação com o ano anterior.

O PDF traz só números e temas, sem nomes de membros.

## Temas

**Configurações → Aparência**: *Grafite e ouro* (padrão), *Verde presbiteriano* (verde institucional da IPB, Pantone 350 C, com dourado) e *Azul da Escócia* (“Church Blue” da Igreja da Escócia, #003057, com o branco da cruz de Santo André). É uma opção do computador, guardada com as preferências do programa, e não altera documentos impressos.

![Temas verde e azul](docs/imagens/temas.png)

## Acessibilidade e desempenho

- Contraste mínimo de 4,5:1 (WCAG AA) em todo texto; conferido com axe-core nas telas principais (0 violações A/AA).
- Diálogos prendem o foco e o devolvem ao fechar; abas navegáveis por setas, Home e End; "Pular para o conteúdo"; rótulos em todos os campos; respeito a "reduzir movimento" do sistema.
- Telas carregadas sob demanda: o código inicial da interface caiu de 645 KB para 351 KB.

## Registro de erros

Quando algo dá errado, o Rol anota no arquivo `rol.log` da pasta do aplicativo (`…/Rol/logs`, **fora** da pasta de dados): versão, sistema, mensagem técnica e a tela ou rota em que ocorreu (com números trocados por `:id`). Nomes, endereços e corpos de pedidos não são gravados, e e-mails, CPFs e telefones são mascarados por segurança. Até 1 MB, com 3 arquivos anteriores. Ver, salvar cópia, abrir a pasta ou limpar: **Configurações → Registro de erros** ou menu **Ajuda → Abrir registro de erros**.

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
| `npm test` | testes (regras constitucionais, família, formulário cifrado, fila, pasta de dados, chave de recuperação, segunda pasta, importação, cartas, atas, funções, busca, registro, visitação, comunicação e relatório ao Presbitério) — rodam com o Node do Electron |
| `npm run chaves` | grava as chaves da nuvem em `config/chaves.json`, fora do Git |
| `npm run typecheck` | verificação de tipos da interface |
| `npm run dist:win` | gera instalador e `.exe` portátil para Windows (rodar no Windows) |
| `npm run dist:linux` | gera AppImage para Linux (com `latest-linux.yml` para a atualização automática) |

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
├── modelos-ipb/             ← formulários em branco da IPB (sem dados de ninguém)
├── anexos/<igreja>/         ← arquivos anexados aos documentos, cada um cifrado
├── backups/                 ← cópias cifradas: diária, manuais, antes de restaurar e de igrejas removidas
└── perfil-ativo.txt
```

Em **Configurações e backup**: chave de recuperação, segunda pasta de backup, backup protegido (`.sipb`), exportação aberta (`.json`/`.db`), cópia local imediata e restauração a partir de qualquer desses formatos — sempre precedida de uma cópia cifrada do estado atual. A senha da igreja não muda numa restauração.

## Estrutura

```
electron/main.js           janela, protocolo interno app:// e canais IPC (dados, exportar, salvar, PDF, registro, atualização)
electron/atualizacao.js    atualização automática pelas Releases do GitHub (electron-updater; aviso na versão portátil)
electron/preferencias.js   preferências do programa (não de igreja): procurar atualizações ao abrir
electron/temas.js          nomes dos temas e fundo da janela (as cores ficam em src/index.css)
electron/preload.cjs       ponte mínima entre a janela e o processo principal
scripts/dev.mjs            npm run dev: compilação contínua da interface + Electron (sem servidor)
scripts/seed.mjs           npm run seed (roda com o Node embutido no Electron)
build/icon.svg|png|ico     marca do Rol (cruz sob arco ogival, sobre as linhas do rol) e ícones
.github/workflows/         release.yml (tag v*: .exe, AppImage e Release) · verificar.yml (tipos, testes e build a cada envio)
                           · nuvem.yml (regras do Firestore contra os emuladores do Firebase)
site/                      página que leva o endereço antigo do site ao novo (rol-app.github.io)
config/nuvem.json          dados do projeto Firebase; as chaves ficam em config/chaves.json, fora do Git — ver docs/FIREBASE.md
firebase.json              Firestore (regras e índices), Hosting do formulário online e emuladores
firestore.rules            regras de segurança da nuvem
hosting/public/            página do formulário de cadastro online (gerada por npm run nuvem:publicar)
tests-nuvem/               testes das regras e do cliente da nuvem (npm run test:nuvem, precisa de Java)
docs/imagens/              capturas de tela (igreja de demonstração), capa e prévia para redes sociais
docs/notas/<tag>.md        texto opcional que abre a página da Release daquela versão
server/
├── app.js                 núcleo de dados: as rotas são atendidas em memória, sem rede
├── cripto.js              senha, chave de recuperação e cifra dos arquivos (.sipb v2, com cofres)
├── anexos.js              arquivos anexados, cifrados fora da base: guardar, recuperar, exportar, limpar
├── protecao.js            segunda pasta de backup (pendrive, HD externo, pasta sincronizada)
├── registro.js            registro de erros local (rol.log), sem dados de membros
├── importacao.js          importação de planilhas (.xlsx/.csv): colunas, conversões, duplicados, família
├── oficios/modelos.js     modelos de ofícios, requerimento e comunicado
├── modelos.js             modelos de cartas, certidões, atas e termos; preenchimento e notas de rodapé
├── visitacao.js           famílias, prioridades, distribuição e geração do plano de visitação
├── relatorio.js           relatório anual da igreja e de cada congregação: campos, cálculo e totais
├── relatorioMinistro.js   relatório anual do ministro (guardado no gabinete pastoral)
├── campos.js              campos dos relatórios: tipos, validação e a regra "o que se escreve prevalece"
├── ipb/                   modelos da IPB: zip, planilha (preencher e desenhar), mapa das células, guarda do modelo
├── ebd.js                 Escola Dominical: matrículas por período, frequência, faltas seguidas
├── areas.js               áreas com senha própria (tesouraria, gabinete): cofre, bloqueio, recuperação
├── tesouraria/            esquema e categorias padrão da tesouraria
├── gabinete/              esquema dos aconselhamentos e do relatório do ministro
├── nuvem/                 Firebase sem SDK: conta (e-mail/Google), Firestore REST, armazém, sincronização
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
│   ├── formato-ata.js     formato das atas por livro e marcas de destaque
│   ├── conferencia-ata.js conferência do texto antes de lavrar
│   └── datas.js
└── rotas/                 membros (e busca), movimentacoes, governo, pastoral, agenda, assembleias, sistema, cadastros,
                           importacao, documentos (cartas e modelos), atas (livros, atas, autos), funcoes,
                           visitacao, comunicacao, relatorio (anual ao Presbitério), ebd, atividades, estatisticas, areas, tesouraria, gabinete, nuvem
src/                       React 19 + Tailwind 4 (tema escuro carvão e ouro, fontes embutidas)
├── paginas/               Inicio (igrejas), Painel, Rol, Importar, Ficha, Cadastros, Movimentacoes, Governo, Atas, EditorAta,
│                          Oficios, EditorOficio, ImprimirOficio,
│                          Estatisticas, Ebd, Atividades, ImprimirEstatisticas, ImprimirRelatorios,
│                          Documentos, Funcoes, Pastoral, Visitacao, Comunicacao, RelatorioAnual, Aniversarios, Assembleias,
│                          Configuracoes, Tesouraria, Aconselhamentos, Imprimir, ImprimirListas e ImprimirTesouraria (A4 / PDF)
├── components/            ui.tsx (primitivas), Grafico (colunas, linha e tabela), Marca, CampoRelatorio, ModeloIPB, Layout, Busca (Ctrl+K), FormMembro, FamiliaEditor, Movimentar,
│                          EmitirDocumento, EditorModelos, PapelOficio, Anexos, DocumentoRecebido, Protecao, AvisoProtecao, AvisoAtualizacao, Falha, PortaoArea,
│                          ContaNuvem, NuvemIgreja, StatusNuvem, HistoricoPastoral
└── lib/                   api, contexto (dados/toasts), tipos, tiposDocs, formato, paginar (folhas das atas), relatorioAnual
tests/regras.test.js       19 cenários (rol, governo, assembleia, pastoral, senha e cifra)
tests/cadastros.test.js    5 cenários (família por vínculo, cadastro em aberto, formulário cifrado, fila)
tests/sistema.test.js      2 cenários (migração da pasta de dados)
tests/recursos.test.js     10 cenários (formato compactado, recuperação, segunda pasta, planilha, cartas, atas e imutabilidade, funções, busca, registro)
tests/v12.test.js          3 cenários (famílias e plano de visitação, lista para comunicação, relatório ao Presbitério)
tests/v13-areas.test.js    8 cenários (senha das áreas, tesouraria, recuperação, sigilo, aconselhamentos, visitas, exportação completa)
tests/v13-nuvem.test.js    13 cenários (envio com espera, offline, conflito, convite, versão mais nova, caixa de entrada, anexos)
tests/v14-atas.test.js     5 cenários (extenso, destaques, seções e expediente, formato por livro, conferência)
tests/temas.test.js        2 cenários (nomes aceitos, contraste do texto em cada tema)
tests/v17-estatisticas.test.js 6 cenários (entradas e saídas, anos digitados, chamada, faltas, atividades, exportação)
tests/v18-relatorios.test.js 15 cenários (edição de tudo, um arquivo por congregação, números separados da sede, modelo em branco, Excel, relatório do ministro e sigilo)
tests/v15-documentos.test.js 9 cenários (ofício a partir da ata, baixa ao lavrar e responder, numeração, arquivos e backups, papel timbrado, JSON, requerimento)
```

## Busca de membros

**Ctrl+K** (ou **Buscar membro** na barra lateral) abre a busca em qualquer tela; o Painel também tem o campo de busca. Procura em todo o cadastro — rol, ex-membros e não membros — por nome (sem acentos, por início de palavra: "lu per" acha "Ana Lúcia Pereira"), telefone ou e-mail. Setas escolhem, Enter abre a ficha.

## Importar membros de planilha

**Rol de membros → Importar** (ou **Configurações → Importar planilha**). Aceita Excel `.xlsx` e CSV (separado por `;`, `,` ou tabulação, em UTF-8 ou no padrão do Excel brasileiro).

1. **Arquivo:** o Rol encontra a linha de títulos (mesmo que não seja a primeira) e a aba da planilha.
2. **Colunas:** cada coluna é associada a um campo (Nome, Nascimento, Sexo, Estado civil, Cônjuge, Pai, Mãe, Telefone, E-mail, Endereço, Batismo, Profissão de fé, Situação, Data e Forma de recepção, Igreja de origem, Congregação, Observações), com sugestão automática pelos títulos. Opções: situação quando a planilha não informa (automática pela idade e pela profissão de fé), data de recepção padrão e o que fazer com possíveis duplicados (pular, completar o cadastro existente só nos campos vazios, importar mesmo assim).
3. **Prévia:** cada linha mostra como entrará, com avisos (data não reconhecida, e-mail inválido, forma de recepção incompatível…), erros e possíveis duplicados — no banco e na própria planilha.
4. **Importar:** uma cópia de segurança é feita antes; cônjuge, pai e mãe são ligados pelo nome quando houver uma só pessoa com aquele nome.

Quem não tem forma de recepção conhecida entra como **Transcrição do rol anterior** (comungante ou não comungante): fica registrado no histórico, mas não conta como recepção nas estatísticas do ano.

## Livro de atas do Conselho

Segue o **Regulamento para Confecção de Atas dos Concílios da IPB** (Manual Presbiteriano):

- **Livros** de 50 a 100 folhas, com **termo de abertura e de encerramento** (art. 3º); um livro aberto por vez; **livro próprio para assuntos disciplinares** (art. 12 §4º). Para continuar livros em papel, informe o número do livro e da próxima ata.
- **Ata como dados**: reunião (ordinária/extraordinária, data, horas, local), presidente e secretário (efetivo, *ad hoc* ou Presidente-Secretário — art. 16), presenças tiradas do Conselho em exercício na data, ausências com justificativa, quórum (EST art. 32), oração inicial e final, leitura e aprovação da ata anterior, e os assuntos em **ASSUNTOS INTERNOS / EXTERNOS** (art. 18), cada um com duas caixas: **assunto tratado** (o que foi apresentado e discutido) e **resolução(ões)** (o que o Conselho decidiu). No texto, cada item sai como “1) TÍTULO¹: assunto tratado. Resolução: …”.
- **Sugestões do período**: as movimentações de membros (com a redação da CI: "Examinou… e recebeu por profissão de fé…", "Concedeu carta de transferência…") e o **relatório de atos pastorais** (Santa Ceia, batismos, casamentos…) desde a última ata entram com um clique; as movimentações ficam ligadas à ata e aparecem na ficha do membro.
- **Texto gerado** pelo modelo (o padrão, ou um da igreja): parágrafo único, justificado, com as **notas de rodapé obrigatórias** (art. 6º §9º — número, data e hora de início; presentes e ausentes; ata anterior; cada assunto; término). O texto pode ser ajustado à mão.
- **Lavrar**: o Rol mede quantas folhas a ata ocupa (A4, Times 12, margens de 3 cm), numera as folhas em sequência no canto superior direito, preenche com hífens as linhas que sobram depois da assinatura do secretário (art. 6º §7º) e torna a ata **imutável** — nem a API nem o banco aceitam alteração (art. 13). Correções, só por **auto de correção, emenda ou acréscimo** (art. 15), lavrado em seguida no livro.
- **Imprimir / PDF**: cada ata, os termos ou o livro inteiro.

- **Formato por livro** (*Livros → Formato das atas*), uniforme como pede o art. 6º §7º: **Seções em destaque** (subtítulos em negrito, cargos sublinhados, linhas numeradas, data e hora por extenso, assinatura na linha do texto e hífens até o fim da folha) ou **Texto corrido**. Fonte, linhas, assinaturas e lugar das resoluções podem ser ajustados. A ata lavrada guarda o formato em que foi lavrada.
- **Expediente**: documentos recebidos numerados (Doc. nº 1, 2…), com a origem. **Resoluções**: uma por linha, enumeradas a), b), c), com registro opcional da **votação**. Também visitantes e reunião por videoconferência.
- **Conferência antes de lavrar**: compara horas, datas e números por extenso com os algarismos, as notas de rodapé, presenças, votos e a numeração dos documentos. Só avisa; a decisão é do secretário.

## Ofícios e documentos

Documentos do Conselho e do pastor, criados e recebidos (*Conselho e secretaria → Ofícios e documentos*).

- **Modelos**: solicitação de designação de pastor, ofício ao Presbitério com resolução do Conselho, ofício com considerandos e resoluções, requerimento em seções (fatos, fundamentação e pedido), comunicado, carta do pastor e em branco. O requerimento aceita outro órgão emissor (Junta Diaconal, sociedade interna) e até 12 assinaturas.
- **Ligação com a ata**: escolhida a ata lavrada, entram a data, o número, as folhas, o livro e as resoluções marcadas. Atas do livro disciplinar não aparecem, pelo sigilo.
- **Expedir** dá o número do ano (ex.: **Ofício nº 003/2026**) e torna o texto definitivo. Campos em branco (`____`) impedem a expedição. Documento expedido se cancela com motivo; o número não é reutilizado.
- **Papel timbrado**: logotipo, dados da igreja no cabeçalho ou só o logotipo, fonte e linha extra. Repete-se em todas as folhas do PDF.
- **Recebidos**: remetente, número de origem, prazo, observações e arquivos. O pendente é oferecido no expediente da ata do Conselho e recebe baixa quando a ata é lavrada ou a resposta é expedida.
- **Arquivos** (PDF, JPG, PNG): até 10 MB cada e 200 MB por igreja. Fotos grandes são reduzidas ao anexar; PDFs ficam intactos, para não invalidar assinaturas digitais. Cada arquivo é cifrado com uma chave própria, guardada na base da igreja, e fica **fora** do arquivo `.sipb`, em `dados/anexos`. *Abrir* cria uma cópia temporária sem cifra, apagada ao fechar a igreja ou o Rol.
- **Arquivos na nuvem**: cada um é enviado uma única vez, já cifrado, e outro computador só o baixa ao abri-lo. O teto é de 40 MB por igreja; o que passar disso fica só no computador em que foi anexado. Quem ligou a igreja à nuvem pode desligar o envio dos anexos em *Configurações → Nuvem*.

## Cartas e certidões

**Cartas e certidões** (ou o botão na ficha do membro): carta de transferência, certidão de batismo, certidão de profissão de fé, declaração de membro e carta de recomendação. O texto vem preenchido com os dados da ficha (filiação, datas, forma de recepção) e pode ser ajustado; campos que faltam aparecem como `____` e impedem a emissão. Numeração anual por tipo (ex.: **CT nº 003/2026**), com cabeçalho da igreja, local e data por extenso e assinaturas do presidente e do secretário do Conselho. A **carta de transferência** pode registrar a carta expedida nas movimentações (também para os filhos menores que a acompanham — CI art. 17 b); a pessoa continua no rol até a confirmação da igreja de destino. Documento emitido não se apaga: pode ser **cancelado** com motivo, e o número não é reutilizado.

**Modelos de texto** (em Cartas e certidões e em Atas): os padrões do Rol não se editam — duplique e ajuste; marque o seu como padrão. Campos entre chaves duplas (`{{nome}}`, `{{data_admissao}}`…) são preenchidos na emissão; a lista aparece ao lado do editor.

## Funções da igreja

**Funções da igreja** reúne **sociedades internas** (UCP, UPA, UMP, SAF, UPH — criadas com um clique), **Escola Dominical**, departamentos, ministérios e comissões. Para cada grupo: diretoria e cargos com mandato (o fim é calculado pela duração padrão do grupo; avisa quando está para vencer), participantes, histórico, e **sugestões** de quem cabe no perfil (faixa etária e gênero). As faixas etárias e mandatos das sociedades são sugestões editáveis — confira o Manual Unificado das Sociedades Internas. As funções aparecem na ficha do membro.

## Plano de visitação

Na **Área pastoral → Plano de visitação**. Os membros do rol são agrupados em **famílias** (cônjuges, filhos menores ou não comungantes e quem mora no mesmo endereço), e cada família fica sob um **responsável**: pastor, presbítero ou diácono em exercício (CI art. 36 a, f; 51; 53).

- **Prioridades:** famílias sem visita há mais do intervalo definido (12 meses por padrão), sem nenhuma visita registrada, com **luto** recente (falecimento de familiar), **enfermidade** (visita a enfermo ou Ceia em casa recentes), membro **afastado**, **novo membro**, bebê, idoso (80+) ou adolescente a preparar para a profissão de fé.
- **Distribuição:** manual, família a família, ou **automática** — mantém o mesmo bairro com o mesmo visitante e equilibra a quantidade.
- **Gerar plano:** agenda num período as famílias que aguardam visita, as de maior prioridade primeiro, até N visitas por semana para cada visitante, sem duplicar as já agendadas.
- **Agenda:** por semana, com “Feita”, “Remarcar” e “Cancelar”; **imprimir a agenda** de cada visitante (com endereço, telefone e espaço para anotar). Visita feita pelo pastor pode entrar também nos atos pastorais dele.
- O número de **visitas feitas por presbíteros e diáconos** vai para o relatório ao Presbitério. Observações não devem conter conteúdo de aconselhamento.

## Lista para comunicação

**Lista para comunicação** escolhe o público — todo o rol, comungantes, em plena comunhão, não comungantes, sem vínculo — e filtra por grupo ou sociedade, oficiais, gênero, faixa etária, mês de aniversário, congregação e canal (celular, e-mail, endereço), com a opção de **uma linha por família**. Ações: **copiar telefones** no formato internacional (+55…, aceito pelo WhatsApp), **copiar e-mails**, exportar **contatos (.vcf)** para o celular (base para listas de transmissão), **planilha (.csv)** e **imprimir a lista**. Quem marcou **“Não deseja receber comunicados”** na ficha fica de fora (LGPD art. 18); rol separado e falecidos nunca aparecem. Exportar pede confirmação, porque os contatos saem da proteção do Rol.

## Relatórios anuais ao Presbitério

*Conselho e secretaria → Relatórios anuais*, em qualquer época do ano. O Rol preenche **os formulários da própria IPB** e entrega o **Excel** e o **PDF** deles.

- **Igreja (CI art. 68):** Relatório do Conselho e Informações Cadastrais e Estatísticas (CSM-IPB 2021, v. 8.0).
- **Congregações da igreja:** cada uma tem **o seu próprio arquivo**, com o Anexo – Congregação e o cadastro e a estatística dela. Endereço e contato se repetem do ano anterior. Uma congregação sem membros no rol pode ser acrescentada à mão.
- **Números separados:** o relatório da igreja conta só a sede, e o de cada congregação, só o que é dela (rol, admissões e demissões, oficiais, mandatos, visitas, Escola Dominical e departamentos), pela congregação que está na ficha de cada pessoa. Sem congregação na ficha, a pessoa é da sede. Um departamento é da congregação quando só tem gente dela ou traz o nome dela; Santa Ceia e evangelização, quando o local ou o nome da atividade a cita.
- **Ministro (CI art. 36):** Relatório do Ministro Presbiteriano (CSM/IPB 2022, v. 2.0). Atos, doutrinação e visitas vêm da Área pastoral; os dados pessoais, da ficha e do ano anterior; ao lado das perguntas aparece **o que ele planejou no ano passado**. Fica **sob a senha do gabinete pastoral**.
- **Tudo pode ser editado.** Cada campo mostra de onde veio (*do Rol*, *do ano anterior*, *digitado*, *a preencher*). O que se escreve prevalece, fica salvo por ano e pode ser desfeito com um clique; apagar um campo do Rol deixa-o em branco no relatório. Nada disso altera o rol nem o cadastro da igreja.
- **Conferência:** conta do rol, saldo negativo, pessoas sem sexo na ficha, fechamento das finanças e dízimo ao Supremo Concílio (10% de dízimos e ofertas).
- **Finanças:** *Preencher com a tesouraria* (pede a senha dela). As categorias prontas da tesouraria já apontam para as linhas do modelo.

**Modelo em branco.** Os formulários não vêm com o Rol: cada pessoa escolhe o arquivo em branco uma vez (`.xlsx`, ou o `.zip` como foi baixado; por exemplo, de <https://prip.com.br/documentos-publicos/>). Ele fica em `dados/modelos-ipb`, neste computador. O Rol confere se é o modelo que conhece e **recusa um relatório já preenchido**, que teria dados pessoais. Sem o modelo, *Imprimir ou PDF* faz uma versão simples com as mesmas respostas.

O preenchimento mexe só nas células de resposta, nas caixas de marcar e, se o texto não couber, na altura da linha; a proteção, as imagens e as fórmulas do modelo ficam como a IPB as fez. As regras de contagem seguem o *Manual de Preenchimento dos Relatórios Eletrônicos* da Secretaria Executiva do SC/IPB.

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

## Licença

© 2026 Rev. Bruno Maciel. **Todos os direitos reservados.**

O uso do programa é gratuito, em quantos computadores e igrejas for preciso, e o instalador original pode ser repassado sem alterações. O código está visível para consulta, mas **não é de código aberto**: copiar, adaptar, reutilizar ou redistribuir qualquer parte dele depende de autorização prévia e por escrito do autor. Os componentes de terceiros seguem as próprias licenças. Leia o texto completo em [LICENSE](LICENSE); para pedir autorização, abra uma [issue](https://github.com/brunomaciel-arch/Rol/issues).
