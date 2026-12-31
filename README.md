# Spurs Futsal — site oficial

Site do **Spurs Futsal**, clube amador de futsal de Sapucaia do Sul (RS): notícias, próximo
jogo, calendário e histórico de partidas, galeria, artilharia/assistências/goleiros, elenco e
patrocinadores.

Feito com **HTML, CSS e JavaScript puro**, sem frameworks. O conteúdo é administrado por um
painel em **`/admin/`** ([Decap CMS](https://decapcms.org)) e o site é hospedado gratuitamente no
**Cloudflare Pages**.

## Como funciona

```text
Editor abre /admin/ → entra com o GitHub → edita e clica em Publicar
   → o painel grava um arquivo em content/ (commit na branch publicada)
   → o Cloudflare Pages roda o build e publica o site (1–2 min)
```

O site (`index.html` + `JS.js`) lê um único arquivo, `dados.json`. Ele **não fica no
repositório**: é gerado no deploy a partir da pasta `content/`, onde cada notícia, atleta, jogo,
foto e temporada é um arquivo JSON separado.

## Estrutura

```text
index.html, JS.js, styles.css   site público
image/                          imagens (atletas, galeria, notícias, patrocinadores, hero)
content/                        dados editados pelo painel
  noticias/ atletas/ jogos/ galeria/ temporadas/
  site.json, patrocinadores.json
admin/                          painel Decap CMS (index.html, config.yml, pre.js, iniciar.js)
functions/api/                  login GitHub do painel (Cloudflare Pages Functions)
scripts/build.mjs               valida content/ e gera dist/ com o dados.json
scripts/serve.mjs               servidor local (aplica o _headers, inclusive a CSP)
scripts/testar-login.mjs        testa as Functions de login (sem falar com o GitHub)
scripts/migrar-dados-json.mjs   migra um dados.json antigo para content/ (repetível)
redirect-github-pages/          páginas de redirecionamento do endereço antigo
_headers                        cabeçalhos HTTP e política de segurança (CSP)
CMS.md                          guia completo: implantação em etapas, segurança e uso
```

`dist/` é gerada pelo build e está no `.gitignore`.

## Rodar localmente

Requisito: [Node.js](https://nodejs.org) 18 ou mais recente. Não há dependências para instalar.

```powershell
node scripts/build.mjs        # valida os dados e gera dist/
node scripts/serve.mjs        # abre o site em http://localhost:8080
node scripts/testar-login.mjs # testa o login do painel
```

Depois de alterar qualquer coisa (código ou `content/`), rode o build de novo e recarregue.

### Testar o painel no computador (sem login)

Com o servidor rodando, em outro terminal: `npx decap-server`. Abra
<http://localhost:8080/admin/> e clique em **Entrar**. Nesse modo o painel grava direto em
`content/` e `image/`, sem commit. Para descartar os testes: `git restore content image`.

### Só validar os dados

```powershell
node scripts/build.mjs --check
```

O build para com uma mensagem clara quando encontra algo inválido (data que não existe, jogo
finalizado sem placar, link de patrocinador que não seja http/https, e-mail inválido etc.). No
Cloudflare isso faz o deploy falhar e a versão anterior do site continua no ar.

## Editar o conteúdo

Pelo painel em `https://<endereço-do-site>/admin/`. Só entram pessoas com conta no GitHub e
**permissão de escrita** neste repositório (Settings → Collaborators). Detalhes de cada área e
dicas para editores em [CMS.md](CMS.md).

## Deploy (Cloudflare Pages)

| Configuração | Valor |
|---|---|
| Production branch | `main` |
| Build command | `node scripts/build.mjs` |
| Build output directory | `dist` |
| Variáveis | `GITHUB_CLIENT_ID` (texto), `GITHUB_CLIENT_SECRET` (secreto), `NODE_VERSION=20` |

Passo a passo completo, em etapas (incluindo o GitHub App do login, testes e a troca segura do
GitHub Pages): [CMS.md](CMS.md#implantação-em-etapas-siga-a-ordem).

## Segurança

- Nenhuma senha, token ou segredo fica no repositório. O segredo do login existe só nas
  variáveis da Cloudflare.
- Quem pode editar é decidido pelo GitHub (permissão de escrita). **Todo editor é, na prática,
  administrador do site**: convide só gente de confiança e use verificação em duas etapas.
- O site tem política de segurança (CSP) rígida: scripts só do próprio site, sem código inline.
- Textos vindos dos dados entram no site como texto puro, nunca como HTML; links externos só
  `http/https`.
- O login usa um GitHub App limitado a este repositório (apenas "Contents").
