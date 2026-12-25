# Guia: publicar o Rol no GitHub e gerar o .exe por tag

O repositório já vem com o fluxo `.github/workflows/release.yml`. Toda vez que você envia ao GitHub uma **tag de versão** (`v1.0.0`, `v1.1.0`…), o GitHub, numa máquina Windows dele:

1. instala as dependências,
2. roda a verificação de tipos e os testes,
3. gera o **instalador** e a **versão portátil**,
4. cria uma **Release** com os dois arquivos para baixar:
   - `Rol-1.0.0-instalador.exe`
   - `Rol-1.0.0-portatil.exe`

A versão do programa é tirada da própria tag: `v1.2.3` vira a versão `1.2.3`. Você não precisa editar o `package.json`.

---

## 1. Antes de começar (uma vez)

- **Git** instalado: no Windows, o *Git for Windows* (git-scm.com). Ele traz o *Git Credential Manager*, que faz o login no GitHub pelo navegador.
- Uma **conta no GitHub**.
- Opcional, mas facilita: o **GitHub CLI** (`gh`, em cli.github.com). Depois de instalar, rode uma vez:

```bash
gh auth login
```

Não é preciso ter Node.js para publicar: o `.exe` é gerado nas máquinas do GitHub.

---

## 2. Subir o projeto pela primeira vez

Abra o terminal (PowerShell ou Git Bash) **na pasta do projeto** (`rol`).

### 2.1 Criar o repositório local e o primeiro commit

```bash
git init -b main
git add .
git status
```

Confira a lista do `git status`. **Não pode** aparecer nenhum destes:
- a pasta `dados/`;
- arquivos `.sipb`, `.sipc` ou `.db`;
- o arquivo `SENHA-DEMONSTRACAO.txt`;
- as pastas `node_modules/`, `dist/` ou `release/`.

O `.gitignore` já exclui todos eles. Se algum aparecer, pare e confira antes de continuar.

```bash
git commit -m "Rol 1.0.0"
```

### 2.2 Criar o repositório no GitHub e enviar

**Opção A: com o GitHub CLI (um comando)**

```bash
gh repo create rol --private --source=. --remote=origin --push
```

Troque `--private` por `--public` se quiser o código aberto (veja a seção 6 sobre a diferença).

**Opção B: pelo site**

1. Em github.com, clique em **New repository**, dê o nome `rol` e deixe-o **vazio**: sem README, sem .gitignore, sem licença.
2. No terminal, troque `SEU-USUARIO` pelo seu usuário:

```bash
git remote add origin https://github.com/SEU-USUARIO/rol.git
git push -u origin main
```

Na primeira vez, o Git abre o navegador para você entrar no GitHub.

---

## 3. Gerar o .exe e o AppImage (criar a tag)

```bash
git tag -a v1.0.0 -m "Rol 1.0.0"
git push origin v1.0.0
```

É só isso. O build começa sozinho: primeiro tipos e testes; depois cria a Release como rascunho, gera os arquivos do Windows e do Linux em paralelo, anexa tudo e só então publica a Release.

Junto dos programas vão `latest.yml`, `latest-linux.yml` e arquivos `.blockmap`: **não apague** — é por eles que o Rol instalado descobre e baixa as atualizações.

**Acompanhar o build:**
- pelo site: aba **Actions** do repositório (leva de 5 a 10 minutos);
- pelo terminal:

```bash
gh run watch
```

**Baixar o resultado:**
- pelo site: aba **Releases** → `Rol v1.0.0` → os dois `.exe` (Windows) e o `.AppImage` (Linux);
- pelo terminal:

```bash
gh release download v1.0.0
```

---

## 4. Lançar as próximas versões

Depois de alterar o projeto:

```bash
git add .
git commit -m "Descreva a mudança"
git push

git tag -a v1.5.1 -m "Rol 1.5.1"
git push origin v1.5.1
```

Sugestão de numeração:
- `v1.0.1` para correções;
- `v1.1.0` para novas funções;
- `v2.0.0` para mudanças grandes.

---

---

## 4.1 Deixar a página do projeto mais apresentável

**Imagens no README.** As capturas ficam em `docs/imagens/` e já aparecem na página inicial do repositório (capa no topo e seção **Telas**). Para atualizá-las, troque os arquivos mantendo os mesmos nomes. Use sempre a igreja de demonstração (`npm run seed`), nunca dados reais de membros.

**Texto da Release com imagens.** Se existir `docs/notas/<tag>.md` (por exemplo, `docs/notas/v1.2.1.md`), o texto dele abre a página da Release daquela versão, acima da lista automática de mudanças. Escreva `{{REPO}}` e `{{TAG}}` nos endereços das imagens; o build troca pelo nome do repositório e pela tag:

```markdown
![Capa](https://github.com/{{REPO}}/raw/{{TAG}}/docs/imagens/capa.png)
```

O arquivo precisa estar no commit da tag. Sem ele, a Release sai só com a lista automática, como antes.

**Prévia nas redes sociais.** Quando o link do repositório é colado no WhatsApp, Telegram ou e-mail, aparece uma imagem. Para usar a do Rol: no repositório, **Settings → General → Social preview → Edit → Upload an image** e escolha `docs/imagens/previa-social.png` (1280×640, menos de 1 MB).

**Descrição e tópicos.** Na página inicial do repositório, clique na engrenagem ao lado de **About**:
- *Description*: `Secretaria da igreja local da IPB: rol de membros, atas do Conselho, cartas, visitação e relatório ao Presbitério. Offline e cifrado.`
- *Topics*: `igreja`, `ipb`, `presbiteriana`, `secretaria`, `electron`, `offline-first`
- marque **Releases** para mostrar a última versão ao lado.

---

## 5. Se o build falhar

1. Abra a execução que falhou na aba **Actions** e veja em qual passo ela parou (testes, tipos ou empacotamento).
2. Corrija o problema, faça o commit e o push.
3. Apague a tag com problema (no seu computador e no GitHub) e crie-a de novo:

```bash
git tag -d v1.0.0
git push origin :refs/tags/v1.0.0
git tag -a v1.0.0 -m "Rol 1.0.0"
git push origin v1.0.0
```

Se uma Release incompleta já tiver sido criada, apague-a antes de recriar a tag:

```bash
gh release delete v1.0.0 --yes
```

Ou, pelo site: **Releases → … → Delete**.

---

## 6. Repositório privado ou público?

|  | Privado | Público |
|---|---|---|
| Quem vê o código | só você e quem você convidar | qualquer pessoa |
| Quem baixa os `.exe` da Release | só quem tem acesso ao repositório | qualquer pessoa, por link |
| Minutos do GitHub Actions | cota mensal gratuita limitada; máquinas Windows gastam a cota mais rápido | gratuitos |

O código **não contém dados de nenhuma igreja**: os dados ficam só nos computadores, cifrados, e a pasta `dados/` nunca é enviada. Por isso o repositório pode ser público sem expor membros.

Se você quer que outras igrejas baixem o programa por um link, o caminho mais simples é o **repositório público**. Outra opção é manter o código privado e repassar os `.exe` por outro meio.

**Atualização automática exige repositório público:** o Rol instalado consulta as Releases sem login. Com o repositório privado, a verificação falha (sem prejuízo para os dados) e o aviso de versão nova não aparece.

---

## 7. Aviso do Windows na primeira execução

O `.exe` não tem assinatura digital, que é paga. Por isso, na primeira vez, o Windows pode mostrar **"O Windows protegeu o computador"** (SmartScreen).

Para abrir, clique em **Mais informações → Executar assim mesmo**. O aviso tende a sumir conforme o arquivo é baixado e usado por mais pessoas.

---

## Resumo dos comandos

```bash
# primeira vez
git init -b main
git add .
git commit -m "Rol 1.0.0"
gh repo create rol --private --source=. --remote=origin --push

# cada nova versão
git add .
git commit -m "..."
git push
git tag -a v1.0.0 -m "Rol 1.0.0"
git push origin v1.0.0
```

---

## Site de apresentação

O site fica na pasta `site/` e é publicado pelo próprio GitHub (GitHub Pages, gratuito em repositório público).

**Ligar, uma única vez:** no repositório, **Settings → Pages → Build and deployment → Source: GitHub Actions**. Depois, **Actions → Site → Run workflow**. Em cerca de um minuto ele abre em `https://brunomaciel-arch.github.io/Rol/`.

**Links de download:** apontam sempre para a versão mais recente. São regravados quando uma Release termina, e a página ainda confere a versão no GitHub ao abrir.

**Mudar um texto:** edite `site/index.html`, envie para a `main` e o site se atualiza sozinho.

**Oferta por Pix:** a chave está em `site/index.html` e o código QR em `site/img/pix.svg`. Se a chave mudar, troque os dois: o QR leva a chave dentro dele.
