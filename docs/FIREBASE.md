# Nuvem do Rol no Firebase (plano Spark, sem custo)

Este guia configura, **uma única vez**, o projeto Firebase que guarda as igrejas na nuvem. Quem usa o Rol não precisa fazer nada disso: só entra na conta (e-mail ou Google) dentro do programa.

**O que vai para a nuvem:** o arquivo da igreja **já cifrado** com a senha da igreja (AES-256-GCM), em pedaços; quem tem acesso a cada igreja; quem está com ela aberta agora; e a caixa de entrada do formulário de cadastro (cadastros cifrados no celular de quem preenche). Nem o Firebase nem quem administra o projeto conseguem ler os membros, a tesouraria ou os aconselhamentos.

**Plano Spark:** não pede cartão. Se a cota gratuita do dia acabar, a sincronização só pausa até o dia seguinte; o Rol continua funcionando no computador. **Nunca clique em "Fazer upgrade" para o Blaze** sem antes ler a seção *Limites e custos*.

---

## 1. Criar o projeto

1. Entre em <https://console.firebase.google.com> com **rol.sec.app@gmail.com**.
2. **Criar um projeto** → nome `rol-sec-app` (anote o **ID do projeto** que aparece embaixo do nome; se o Firebase acrescentar números, use o ID exato daqui em diante).
3. **Google Analytics: desativado** (o Rol não usa) → **Criar projeto**.

## 2. Registrar o app e copiar a configuração

1. No projeto: ⚙️ **Configurações do projeto → Geral → Seus apps → `</>` (Web)**.
2. Apelido: `Rol`. **Não** marque o Hosting aqui → **Registrar app**.
3. Da configuração mostrada, copie `apiKey` e `projectId`.

A `apiKey` do Firebase **não é segredo**: ela só identifica o projeto. Quem protege os dados são as regras (`firestore.rules`) e a cifragem.

## 3. Login (Authentication)

1. **Criação → Authentication → Vamos começar**.
2. Aba **Método de login**:
   - **E-mail/senha** → ativar (deixe **"Link do e-mail (login sem senha)" desativado**) → Salvar.
   - **Google** → ativar → e-mail de suporte: `rol.sec.app@gmail.com` → Salvar.
   - **Anônimo**: deixe **desativado** (o Rol nunca usa conta anônima).
3. Aba **Modelos** → idioma do modelo (lápis, embaixo) → **Português (Brasil)**. São os e-mails de confirmação e de nova senha.
4. Aba **Configurações → Política de senha** (opcional): exigir pelo menos 8 caracteres.

## 4. Login com Google no programa (cliente "App para computador")

O login com Google abre o navegador do computador e volta ao Rol. Para isso, o Google precisa conhecer o Rol como aplicativo de desktop:

1. Abra <https://console.cloud.google.com> com a mesma conta e escolha o projeto `rol-sec-app` no topo.
2. **APIs e serviços → Tela de permissão OAuth** (ou **Google Auth Platform**):
   - Nome do app: `Rol` · e-mail de suporte: `rol.sec.app@gmail.com` · Público: **Externo**.
   - Escopos: só os básicos (`openid`, `email`, `profile`) — **não** adicione outros (assim não é preciso verificação do Google).
   - **Publicar o app** ("Em produção"). No modo *Teste*, só 100 contas cadastradas conseguem entrar e o login vence em 7 dias.
3. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo de aplicativo: **App para computador** · Nome: `Rol desktop` → **Criar**.
   - Copie o **ID do cliente** e a **Chave secreta do cliente**.
4. Volte ao Firebase: **Authentication → Método de login → Google → Lista de permissões de IDs de cliente de projetos externos** → adicione o **ID do cliente** do passo 3 → Salvar.

> A "chave secreta" de um cliente de computador não é tratada como segredo pelo Google (programas instalados não conseguem guardá-la). A segurança do login vem do PKCE (o Rol cria um código novo a cada login) e de o retorno ser só para o próprio computador (`127.0.0.1`).

## 5. Banco de dados (Cloud Firestore)

1. **Criação → Firestore Database → Criar banco de dados**.
2. Edição **Standard** · ID `(default)`.
3. Local: **`southamerica-east1` (São Paulo)** — os dados ficam no Brasil (LGPD). **Não dá para mudar depois.**
4. Modo: **produção** (tudo fechado) → Criar. As regras do Rol entram no passo 6.

## 6. Publicar as regras de segurança e o formulário online

No computador onde está o código do Rol (pasta do repositório):

```bash
npx firebase-tools login          # entre com rol.sec.app@gmail.com (só na primeira vez)
```

Preencha `config/nuvem.json` e as chaves (passo 7) e rode:

```bash
npm run nuvem:publicar
```

Isso publica, no projeto do `config/nuvem.json`:
- `firestore.rules` — as regras de segurança;
- `firestore.indexes.json` — tira dos índices os campos grandes e cifrados (economiza cota);
- o **formulário de cadastro online** em `https://<ID-do-projeto>.web.app/cadastro/`.

Se aparecer erro de Hosting na primeira vez: no console do Firebase, **Criação → Hosting → Vamos começar** (só avance as telas) e rode o comando de novo.

> Alternativa sem terminal (só as regras): **Firestore → Regras** → apague tudo, cole o conteúdo de `firestore.rules` → **Publicar**. Sem o comando, o formulário online não fica publicado.

## 7. Ligar a nuvem no Rol

**Dados do projeto**, em `config/nuvem.json` (vai para o GitHub):

```json
{
  "ativo": true,
  "projectId": "rol-sec-app",
  "googleClientId": "….apps.googleusercontent.com",
  "anexosMB": 40,
  "formularioUrl": ""
}
```

**Chaves**, que não vão para o GitHub:

- **Para gerar as versões:** no repositório, **Settings → Secrets and variables → Actions → New repository secret**, uma vez para cada:
  - `ROL_FIREBASE_API_KEY`: a chave de API do Firebase (`AIza…`);
  - `ROL_GOOGLE_CLIENT_SECRET`: a chave secreta do cliente Google (`GOCSPX-…`).
- **No seu computador:** `npm run chaves` pergunta as duas e cria `config/chaves.json`, que o Git ignora. É preciso para `npm run nuvem:publicar` e para usar a nuvem no `npm run dev`.

O build coloca as chaves dentro do programa, então quem procurar no instalador consegue achá-las. Isso é esperado num programa de computador. O que protege os dados são as regras e a cifragem.

(`formularioUrl` vazio = `https://<projectId>.web.app/cadastro/`.) Gere a versão (tag): a partir dela, o Rol mostra **Entrar na nuvem** na tela inicial e o cartão **Nuvem** em Configurações.

## 8. Proteger a chave de API (recomendado)

<https://console.cloud.google.com> → **APIs e serviços → Credenciais → Chaves de API** → a chave criada pelo Firebase (*Browser key*) → **Restrições de API → Restringir chave** e marque só:
- Identity Toolkit API
- Token Service API
- Cloud Firestore API

Não use restrição por "referenciadores HTTP": o programa de desktop não envia referenciador e seria bloqueado.

---

## Como funciona no Rol

- **Conta:** e-mail e senha (com confirmação do e-mail) ou Google. A sessão fica guardada cifrada pelo sistema operacional (cofre do Windows / chaveiro do Linux).
- **Ligar a igreja:** *Configurações → Nuvem → Ligar esta igreja à nuvem*. A igreja continua abrindo **só com a senha dela** em qualquer computador.
- **Sincronização:** depois de cada alteração, o Rol espera ~18 s sem novas alterações (no máximo 2 min de edição contínua) e envia. Sem internet, envia quando voltar. Ao fechar o programa, termina o envio pendente.
- **Outro computador:** entra na mesma conta → *Na sua nuvem → Baixar* → abre com a senha da igreja.
- **Duas pessoas ao mesmo tempo:** o Rol mostra quem mais está com a igreja aberta e em que área (ex.: "Maria também está em Atas"). Se as duas alterarem, **nada é sobrescrito**: aparece *Escolher a versão*, e a outra fica guardada em `dados/backups`.
- **Convites:** quem ligou a igreja convida por e-mail; a pessoa aceita ao entrar no Rol com aquele e-mail e também precisa da senha da igreja.
- **Formulário online:** o link `…/cadastro/#<identificador>` (em *Cadastros recebidos* ou *Configurações → Nuvem*) — o cadastro é cifrado no celular e chega sozinho à fila de conferência.

## Limites e custos

No Spark, por projeto: 1 GiB guardado, 50 mil leituras e 20 mil gravações por dia, 10 GiB de saída por mês (Firestore); Hosting com 10 GB e 360 MB/dia de transferência. Uma igreja média ocupa poucos MB; o Rol guarda na nuvem só a versão atual (o histórico fica nos backups locais).

**Arquivos anexados (a partir da 1.5):** cada anexo é enviado uma vez, já cifrado, e outro computador só o baixa ao abri-lo. As regras limitam cada igreja a **40 MB de anexos**, para que uma só não ocupe o espaço gratuito de todas: com o teto cheio, cabem cerca de 25 igrejas em 1 GiB. Para mudar o teto, altere os dois lugares e publique de novo com `npm run nuvem:publicar`:

- `firestore.rules`: função `limiteAnexos()`, em bytes (é o que vale);
- `config/nuvem.json`: `anexosMB`, em MB (o que o aplicativo mostra e respeita).

**Ao passar da 1.4 para a 1.5, publique as regras novas** (`npm run nuvem:publicar`). Sem isso, tudo continua sincronizando, menos os anexos, que ficam só no computador em que foram guardados.

Se um dia passar para o Blaze: orçamentos do Google Cloud **só avisam** — não param o Firestore. Para um teto real, é preciso uma função que desligue o faturamento (o que também derruba a sincronização de todas as igrejas). Leia a documentação do Firebase sobre *budget alerts* e *spend caps* antes.

## Testes das regras

Cada envio ao GitHub que mexa em `firestore.rules`, `firebase.json`, `server/nuvem/` ou `tests-nuvem/` roda os testes contra os emuladores oficiais do Firebase (aba **Actions → Nuvem (regras de segurança)**). No computador (precisa de Java 21):

```bash
npm run test:nuvem
```

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| "Este tipo de login não está ativado" | Passo 3: ative E-mail/senha e Google. |
| Login Google: "app não verificado" ou só funciona por 7 dias | Passo 4.2: publique a tela de permissão ("Em produção"). |
| Login Google: "O Google não confirmou o login" (INVALID_IDP_RESPONSE) | Passo 4.4: o ID do cliente precisa estar na lista de permissões do provedor Google. |
| "A nuvem recusou o acesso (permissão)" | Regras não publicadas (passo 6) ou e-mail da conta ainda não confirmado. |
| "O limite diário gratuito da nuvem foi atingido" | Volta sozinho no dia seguinte (meia-noite no horário do Pacífico). |
| E-mail de confirmação não chega | Confira o spam; no Rol, *Reenviar o link*. |
