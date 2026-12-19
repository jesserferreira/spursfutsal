# Painel administrativo (Decap CMS) — Spurs Futsal

Painel em **`/admin/`** para editar notícias, atletas, jogos, galeria, temporadas,
**contato do site e patrocinadores** sem mexer em código. Tudo em planos gratuitos:

| Peça | Função |
|---|---|
| **Decap CMS** (`admin/`) | A tela do painel. Arquivos pequenos dentro do próprio site. |
| **Cloudflare Pages** | Hospeda o site e o painel e roda o login (`functions/api/`). |
| **GitHub** | Guarda os dados. Cada "Publicar" no painel vira um commit. |

```text
/admin/ → login GitHub → Publicar → commit na branch → Cloudflare roda o build → site atualizado (1–2 min)
```

Autoria da proposta original do painel: pull request nº 1 (commit `7403680`). Esta versão
parte dele e acrescenta as melhorias descritas abaixo.

## O que esta versão acrescenta ao PR original

- Código do PR **unido ao `main` atual** (o PR foi feito sobre uma versão antiga e perderia
  galeria do celular, popup de e-mail, idade por data e filtro da artilharia).
- **Data de nascimento** dos atletas no painel (o site calcula a idade) e **patrocinadores,
  contato e WhatsApp** editáveis (antes só por arquivo).
- O painel grava **sempre na branch que está publicada** (variável `CF_PAGES_BRANCH`):
  trocar de `cms` para `main` não exige editar o `config.yml`.
- **Política de segurança (CSP)** no site e no painel; scripts do painel sem código inline.
- O build **valida** contato, patrocinadores e nascimento: links só `http/https`, e-mails e
  telefones com formato válido. Dado ruim derruba o deploy; a versão anterior continua no ar.
- Testes: `node scripts/testar-login.mjs` (login) e `node scripts/build.mjs --check` (dados).
- `scripts/migrar-dados-json.mjs`: repete a migração do `dados.json` antigo para `content/`.
- Páginas de redirecionamento para o endereço antigo do GitHub Pages (`redirect-github-pages/`).

## Como os dados estão organizados

```text
content/
  noticias/*.json      uma notícia por arquivo
  atletas/*.json       um atleta por arquivo (estatísticas por temporada dentro)
  jogos/*.json         um jogo por arquivo
  galeria/*.json       uma foto por arquivo
  temporadas/*.json    uma temporada por arquivo (2024.json, 2025.json...)
  site.json            e-mail, WhatsApp e assunto padrão do contato
  patrocinadores.json  lista de patrocinadores
```

No deploy, `scripts/build.mjs` valida tudo e gera **`dist/dados.json`** no formato que o
`JS.js` lê. O `dados.json` da raiz deixou de existir: edite sempre pelo painel (ou direto em
`content/`). A pasta `dist/` é gerada e não vai para o repositório.

---

# Segurança: leia antes de começar

1. **Todo editor é, na prática, administrador do site.** No GitHub, a permissão de escrita vale
   para o repositório inteiro, e quem consegue alterar `functions/` consegue ler o segredo do
   login guardado na Cloudflare no deploy seguinte. Convide **só pessoas de confiança**.
2. **Ative a verificação em duas etapas (2FA)** na sua conta do GitHub e na da Cloudflare, e
   peça o mesmo aos editores (GitHub → *Settings → Password and authentication*).
3. **Nunca coloque senha, token ou segredo no repositório.** O segredo do login existe apenas
   nas variáveis da Cloudflare (etapa 3). Se suspeitar que vazou: gere outro em *GitHub App →
   Generate a new client secret* e troque na Cloudflare.
4. **Datas de nascimento são dado pessoal** e ficam públicas (no repositório e no
   `dados.json` do site). Combine com cada atleta; para mais discrição use só mês e ano
   (`05/1998`).
5. **Contatos de patrocinadores** só aparecem no site se "Mostrar os contatos" estiver marcado
   (marque somente com autorização da empresa).
6. Tudo que o painel faz fica no **histórico de commits** e pode ser desfeito.

---

# Implantação em etapas (siga a ordem)

A ideia é **não mexer no site que está no ar** até o painel estar testado. O site atual
(GitHub Pages, branch `main`) continua funcionando durante as etapas 1 a 5.

## Etapa 1 — Subir a branch `cms`

Você recebeu o arquivo `spursfutsal-cms.bundle`. No PowerShell, dentro da pasta do repositório:

```powershell
git checkout main
git pull
git fetch C:\caminho\para\spursfutsal-cms.bundle cms:cms
git checkout cms
git log --oneline -8      # o commit do seu amigo (7403680) aparece no histórico
git push -u origin cms
```

Subir a branch `cms` **não altera** o site publicado (o GitHub Pages usa a `main`).

## Etapa 2 — Criar o GitHub App (o login)

Dica: faça a etapa 3 primeiro até saber o endereço `SEU-PROJETO.pages.dev`; o primeiro deploy
pode falhar por falta das variáveis, e não tem problema.

Em <https://github.com/settings/apps/new>, logado como dono do repositório:

- **GitHub App name:** um nome único, ex.: `spurs-futsal-cms`
- **Homepage URL:** `https://SEU-PROJETO.pages.dev`
- **Callback URL:** `https://SEU-PROJETO.pages.dev/api/callback`
  (com domínio próprio no futuro, adicione também `https://seudominio/api/callback`)
- **Expire user authorization tokens:** marcado (o login vale ~8 horas)
- **Request user authorization (OAuth) during installation:** desmarcado
- **Webhook → Active:** desmarcado
- **Repository permissions → Contents:** `Read and write` (Metadata fica `Read-only`).
  **Nenhuma outra permissão.**
- **Where can this GitHub App be installed?** `Only on this account`

Depois de criar:

1. Copie o **Client ID**.
2. **Generate a new client secret** e copie o segredo (aparece uma única vez).
3. Menu **Install App** → sua conta → **Only select repositories** → `spursfutsal`.

O App só enxerga este repositório.

## Etapa 3 — Criar o projeto no Cloudflare Pages (apontando para a `cms`)

Em <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → aba **Pages** →
**Connect to Git** → `jesserferreira/spursfutsal`.

- **Production branch:** `cms`  ← *temporário, só durante os testes*
- **Framework preset:** `None`
- **Build command:** `node scripts/build.mjs`
- **Build output directory:** `dist`

Em **Settings → Variables and Secrets** (ambiente *Production*):

| Nome | Tipo | Valor |
|---|---|---|
| `GITHUB_CLIENT_ID` | Text | Client ID da etapa 2 |
| `GITHUB_CLIENT_SECRET` | **Secret** | Client secret da etapa 2 |
| `NODE_VERSION` | Text | `20` (garante um Node compatível com o build) |

Faça um novo deploy (**Deployments → Retry deployment**) para as variáveis valerem.

Plano gratuito: 500 builds por mês (cada "Publicar" gera 1 build) e 100.000 requisições por dia
nas Functions do login — muito acima do uso esperado. Arquivos estáticos são ilimitados.

## Etapa 4 — Testar (checklist)

Abra `https://SEU-PROJETO.pages.dev/admin/` e confira, marcando cada item:

- [ ] O site abre e mostra notícias, elenco, galeria, calendário e patrocinadores.
- [ ] **Entrar com o GitHub** funciona e o painel abre (a branch gravada é a `cms`).
- [ ] Editar o texto de uma notícia → **Publicar** → em 1–2 min o site mostra a mudança.
- [ ] Atleta: preencher **Data de nascimento** → a idade aparece correta no elenco.
- [ ] Contato e patrocinadores → adicionar um patrocinador de teste (logo + site) → aparece no
      site, o logo abre o site do patrocinador em **nova aba**. Depois desmarque "Ativo".
- [ ] Enviar uma foto grande (celular) → ela fica reduzida e sem localização GPS.
- [ ] Erro proposital (ex.: jogo "Finalizado" sem placar) → o deploy falha e o **site anterior
      continua no ar** (veja o log em *Deployments*).
- [ ] Um editor convidado (sem ser o dono) consegue entrar e publicar.
- [ ] Alguém **sem** permissão no repositório entra no GitHub mas não consegue salvar.
- [ ] Abrir o site pelo celular e pelo navegador do Instagram.

Se algo falhar, veja "Problemas comuns" no fim deste guia.

## Etapa 5 — Ativar a política de segurança do painel

No arquivo `_headers`, o painel (`/admin/*`) usa `Content-Security-Policy-Report-Only`: o navegador
só **registra** no console o que bloquearia. Abra o painel, faça login e uma edição com o console
aberto (F12 → Console). **Sem nenhum aviso de "Content Security Policy"**, troque o nome do
cabeçalho para `Content-Security-Policy` (tirando o `-Report-Only`), faça commit e teste de novo.
Se algum recurso legítimo for bloqueado, o aviso diz qual endereço precisa ser liberado em
`connect-src`, `img-src` etc.

## Etapa 6 — Redirecionamento do endereço antigo (antes de mexer na `main`)

Quando a `main` perder o `dados.json`, o site antigo do GitHub Pages ficaria vazio. Para o link
do Instagram (`jesserferreira.github.io/spursfutsal/?utm_source=ig...`) continuar funcionando:

```powershell
git switch --orphan gh-pages
git rm -rf . 2>$null
git checkout cms -- redirect-github-pages
Move-Item redirect-github-pages\* . ; Remove-Item redirect-github-pages
# abra index.html e 404.html e troque SEU-PROJETO.pages.dev pelo endereço real
git add . ; git commit -m "Redireciona para o novo endereço"
git push -u origin gh-pages
git checkout cms
```

No GitHub: repositório → **Settings → Pages → Branch: `gh-pages` / (root)** → Save. Em ~1 minuto o
link antigo passa a levar ao site novo, mantendo os parâmetros (`?utm_source=ig`). Atualize
também o link da bio do Instagram para o endereço novo quando puder.

## Etapa 7 — Passar para a `main`

1. **Dados novos no `main`?** Se você editou o `dados.json` na `main` depois de criar a `cms`
   (ex.: datas de nascimento) e **ainda não editou os mesmos dados pelo painel**, traga-as:

   ```powershell
   git checkout cms
   git show main:dados.json > $env:TEMP\dados-main.json
   node scripts/migrar-dados-json.mjs $env:TEMP\dados-main.json
   git add content ; git commit -m "Traz alterações do dados.json da main"
   ```

   Atenção: a migração **sobrescreve** estatísticas, idade e data de nascimento com os valores do
   `dados.json`. Não rode depois que o painel já tiver sido usado para esses dados.
2. Leve a `cms` para a `main` (recomendado: abra um *Pull Request* `cms → main` no GitHub e faça
   *Merge*; o commit do seu amigo fica no histórico com o nome dele).
3. Cloudflare → projeto → **Settings → Builds → Production branch → `main`** e faça um deploy.
   O painel passa a gravar na `main` sozinho. Apague a branch `cms` se quiser.
4. Confira de novo os itens principais da etapa 4.

## Etapa 8 — Proteções do repositório

- **Settings → Rules → Rulesets → New branch ruleset**, alvo `main`: ative *Restrict deletions* e
  *Block force pushes* (não atrapalham o painel, que usa commits comuns).
- Mantenha a lista de **Collaborators** enxuta e revise de tempos em tempos.
- Na Cloudflare, ative os avisos de deploy com falha (Notifications), se disponível no seu plano,
  e olhe o ✓/✗ ao lado do commit no GitHub: se o deploy falhar, o painel não avisa o editor.

---

## Quem pode editar

Quem entra no painel precisa de conta GitHub com **permissão de escrita** no repositório
(*Settings → Collaborators → Add people*; para remover, na mesma tela). Visitantes veem a tela de
login de `/admin/`, mas sem permissão não conseguem ver nem salvar nada.

## Uso do painel (resumo para editores)

- **Publicar** = salva e coloca no ar (1–2 minutos depois). Menos cliques = menos builds: edite
  vários campos e publique uma vez só.
- **Notícias:** desmarque "Publicada" para guardar como rascunho. Com data futura, só aparece a
  partir daquele dia. Parágrafos do texto completo são separados por uma linha em branco.
- **Atletas:** quem saiu do time → desmarque "Ativo no elenco" em vez de excluir (o histórico
  continua nas tabelas). Goleiros precisam de "Goleiro" na posição. Preencha a **data de
  nascimento** (`DD/MM/AAAA` ou só `MM/AAAA`) e o site calcula a idade sozinho.
- **Estatísticas:** só aparecem na artilharia atletas com algum valor diferente de zero.
- **Temporada nova:** crie em Temporadas (ex.: `2027`). Atletas ativos passam a aparecer nela
  com zero; atualize os números em cada atleta.
- **Patrocinadores** (*Contato e patrocinadores*): logo + site + categoria. "Ativo" liga e desliga
  a exibição sem apagar. Prefira logos PNG ou WebP com fundo transparente.
- **Fotos:** o painel reduz e converte as imagens no envio (atletas 800 px, galeria 1600 px,
  capas 1280 px, logos 600 px) e remove dados do arquivo, como a localização GPS.
- Excluir uma foto da galeria tira a foto do site, mas o arquivo continua no repositório.

## Desenvolvimento local

```powershell
node scripts/build.mjs           # valida e gera dist/
node scripts/build.mjs --check   # só valida
node scripts/serve.mjs           # http://localhost:8080 (aplica o _headers, inclusive a CSP)
node scripts/testar-login.mjs    # testa as Functions de login
```

Para usar o painel no computador sem login (grava direto em `content/`): em outro terminal rode
`npx decap-server` e abra `http://localhost:8080/admin/`. Depois de editar, rode o build de novo.
Para descartar testes: `git restore content image`.

## Problemas comuns

| Sintoma | O que verificar |
|---|---|
| Login abre e fecha com erro | Callback URL do GitHub App é exatamente `https://SEU-PROJETO.pages.dev/api/callback`; variáveis `GITHUB_CLIENT_ID/SECRET` no ambiente *Production*; houve novo deploy depois de criá-las. |
| Entra, mas não consegue salvar | O usuário não tem permissão de escrita no repositório, ou o App não está instalado no repositório. |
| Login cai de tempos em tempos | Normal: o login vale ~8 horas (tokens expiram por segurança). Saia e entre de novo. |
| "Publiquei" e o site não mudou | O build falhou (dado inválido). Veja o log em *Deployments* e corrija o campo indicado. |
| Painel em branco | Console (F12). Se houver bloqueio da CSP do painel, veja a etapa 5. |
| Imagem não aparece | O nome do arquivo no `content/` precisa existir em `image/` (minúsculas, sem acento). O build avisa. |

## Mudanças de estrutura em relação ao `dados.json` antigo

- **Atletas:** `temporadas: {"2025": {...}}` virou a lista `estatisticas: [{temporada: "2025", ...}]`
  (o painel não edita chaves dinâmicas); o build converte de volta. Novos campos: `ativo`, `ordem`,
  `dataNascimento`.
- **Jogos:** novo campo `temporada` (ano da data).
- **Galeria:** campos opcionais `titulo`, `descricao`, `categoria`, `ordem`.
- **Notícias:** saíram do `JS.js` para `content/noticias/`, com `data`, `capa`, `conteudo`
  (botão "Ler mais") e `publicado`.
- **Temporadas:** cadastro próprio, referenciado por jogos e estatísticas.
