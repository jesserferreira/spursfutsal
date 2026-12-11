# Painel administrativo (Decap CMS) — Spurs Futsal

Painel em **`/admin/`** para editar notícias, atletas, jogos, galeria e
temporadas sem mexer em código. Tudo gratuito:

| Peça | Função |
|---|---|
| **Decap CMS** (`admin/`) | A tela do painel. São só dois arquivos dentro do site. |
| **Cloudflare Pages** | Hospeda o site e o painel e roda o login (`functions/api/`). |
| **GitHub** | Guarda os dados. Cada "Publicar" no painel vira um commit na `main`. |

```text
/admin/ → login GitHub → Publicar → commit na main → Cloudflare roda o build → site atualizado (1–2 min)
```

## Como os dados estão organizados

```text
content/
  noticias/*.json     uma notícia por arquivo
  atletas/*.json      um atleta por arquivo (estatísticas por temporada dentro)
  jogos/*.json        um jogo por arquivo
  galeria/*.json      uma foto por arquivo
  temporadas/*.json   uma temporada por arquivo (2024.json, 2025.json...)
  site.json           e-mail/WhatsApp do site (não editado pelo painel)
  patrocinadores.json patrocinadores (não editado pelo painel)
```

No deploy, `scripts/build.mjs` valida tudo e gera **`dist/dados.json`** no
mesmo formato que o `JS.js` sempre usou. O antigo `dados.json` da raiz foi
removido: os dados ficam só em `content/` (a pasta `dist/` é gerada e não vai
para o repositório).

O build **falha de propósito** quando encontra dado inválido (data que não
existe, jogo finalizado sem placar, temporada inexistente...). Nesse caso o
Cloudflare mantém no ar a última versão boa e o erro aparece no log do deploy.

### Mudanças de estrutura (migração feita em dezembro/2026)

Todos os registros foram preservados (o `dados.json` gerado foi comparado com
o original: atletas, jogos, galeria, site e patrocinadores idênticos).

- **Atletas:** `temporadas: {"2025": {...}}` virou a lista
  `estatisticas: [{temporada: "2025", ...}]`, porque o painel não edita chaves
  dinâmicas. O build converte de volta. Novos campos: `ativo` (ex-atleta sai do
  elenco mas continua nas estatísticas) e `ordem`.
- **Jogos:** novo campo `temporada` (preenchido com o ano da data).
- **Galeria:** novos campos opcionais `titulo`, `descricao`, `categoria`, `ordem`.
- **Notícias:** saíram do array dentro do `JS.js` para `content/noticias/`.
  Novos campos: `data`, `capa`, `conteudo` (botão "Ler mais"), `publicado`.
  As 3 notícias antigas ficaram **sem data** (não havia essa informação) —
  dá para preencher pelo painel.
- **Temporadas:** agora são um cadastro próprio, referenciado por jogos e
  estatísticas. Não podem ser excluídas pelo painel.

## Configuração (uma vez só, feita pelo dono do repositório)

### 1. Criar o GitHub App (login)

Dica: crie antes o projeto no Cloudflare (passo 2) para já saber o endereço
`SEU-PROJETO.pages.dev` usado aqui. O primeiro deploy pode falhar; tudo bem.

Em <https://github.com/settings/apps/new>, logado como `jesserferreira`:

- **GitHub App name:** um nome único, ex.: `spurs-futsal-cms`
- **Homepage URL:** `https://SEU-PROJETO.pages.dev`
- **Callback URL:** `https://SEU-PROJETO.pages.dev/api/callback`
  (se depois usar domínio próprio, adicione também `https://seudominio/api/callback`)
- **Expire user authorization tokens:** deixe marcado (mais seguro; o login
  vale ~8 horas, depois é só sair e entrar de novo no painel)
- **Request user authorization (OAuth) during installation:** desmarcado
- **Webhook → Active:** desmarcado
- **Repository permissions → Contents:** `Read and write` (Metadata fica
  `Read-only` automaticamente). Nenhuma outra permissão.
- **Where can this GitHub App be installed?** `Only on this account`

Depois de criar:

1. Copie o **Client ID**.
2. Clique em **Generate a new client secret** e copie o segredo (aparece uma vez só).
3. Menu **Install App** → instalar na sua conta → **Only select repositories**
   → `spursfutsal`.

O App só enxerga este repositório. O segredo nunca vai para o repositório.

### 2. Criar o projeto no Cloudflare Pages

Em <https://dash.cloudflare.com> → **Workers & Pages** → **Create** →
aba **Pages** → **Connect to Git** → escolha `jesserferreira/spursfutsal`.

- **Production branch:** `main`
- **Framework preset:** `None`
- **Build command:** `node scripts/build.mjs`
- **Build output directory:** `dist`

Depois, em **Settings → Variables and Secrets** (ambiente *Production*):

| Nome | Tipo | Valor |
|---|---|---|
| `GITHUB_CLIENT_ID` | Text | Client ID do passo 1 |
| `GITHUB_CLIENT_SECRET` | **Secret** | Client secret do passo 1 |

Faça um novo deploy (**Deployments → Retry deployment**) para as variáveis valerem.

### 3. Troca para a Cloudflare (ordem importa)

Hoje o site também está publicado pelo **GitHub Pages** a partir da `main`.
O novo `JS.js` lê as notícias do `dados.json` gerado pelo build, que o GitHub
Pages não roda. Por isso:

1. Configure os passos 1 e 2 e confira o site em `SEU-PROJETO.pages.dev`.
2. Só então leve estas mudanças para a `main`.
3. Desative o GitHub Pages: repositório → **Settings → Pages** → **Unpublish**
   (ou Source: None).

## Quem pode editar

Quem entra no painel precisa de uma conta GitHub com **permissão de escrita**
no repositório. Para adicionar alguém: repositório → **Settings →
Collaborators → Add people**. Para tirar: remover da mesma tela.

Atenção: no GitHub, a permissão de escrita vale para o repositório inteiro
(não dá para limitar só à pasta `content/`). Convide apenas pessoas de
confiança. Tudo fica no histórico de commits e pode ser revertido.

Visitantes podem até abrir a tela `/admin/`, mas sem login com permissão no
repositório não conseguem ver nem salvar nada.

## Uso do painel (resumo para editores)

- **Publicar** = salva e coloca no ar (1–2 minutos depois).
- **Notícias:** desmarque "Publicada" para guardar como rascunho. Com data
  futura, a notícia só aparece a partir daquele dia. Parágrafos do texto
  completo são separados por uma linha em branco.
- **Atletas:** quem saiu do time → desmarque "Ativo no elenco" em vez de
  excluir (o histórico continua nas tabelas). Goleiros precisam de "Goleiro"
  na posição para entrar na tabela de goleiros.
- **Temporada nova:** crie em Temporadas (ex.: `2027`). Atletas ativos passam a
  aparecer nela automaticamente com zero; atualize os números em cada atleta.
- **Fotos:** o painel reduz e converte as imagens para JPG no envio
  (atletas 800 px, galeria 1600 px, capas 1280 px) e remove dados do
  arquivo como localização GPS.
- Excluir uma foto da galeria tira a foto do site, mas o arquivo da imagem
  continua no repositório (pode ser apagado depois em **Mídia**).

## Desenvolvimento local

```powershell
node scripts/build.mjs          # valida e gera dist/
node scripts/build.mjs --check  # só valida
node scripts/serve.mjs          # http://localhost:8080
```

Para usar o painel no computador sem login (grava direto em `content/`):
em outro terminal rode `npx decap-server` e abra
`http://localhost:8080/admin/`. Depois de editar, rode o build de novo.
