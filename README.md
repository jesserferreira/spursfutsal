# Spurs Futsal — site oficial

Site do **Spurs Futsal**, clube amador de futsal de Sapucaia do Sul (RS):
notícias, próximo jogo, calendário e histórico de partidas, galeria,
artilharia/assistências/goleiros e elenco.

Feito com **HTML, CSS e JavaScript puro**, sem frameworks. O conteúdo é
administrado por um painel em **`/admin/`** ([Decap CMS](https://decapcms.org)),
e o site é hospedado gratuitamente no **Cloudflare Pages**.

## Como funciona

```text
Editor abre /admin/ → entra com o GitHub → edita e clica em Publicar
   → o painel grava um arquivo em content/ (commit na main)
   → o Cloudflare Pages roda o build e publica o site (1–2 min)
```

O site em si (`index.html` + `JS.js`) lê um único arquivo, `dados.json`.
Esse arquivo **não fica no repositório**: ele é gerado no deploy a partir da
pasta `content/`, onde cada notícia, atleta, jogo, foto e temporada é um
arquivo JSON separado.

## Estrutura

```text
index.html, JS.js, styles.css   site público
image/                          imagens (atletas, galeria, notícias, logos)
content/                        dados editados pelo painel
  noticias/  atletas/  jogos/  galeria/  temporadas/
  site.json, patrocinadores.json   (ainda não editáveis pelo painel)
admin/                          painel Decap CMS (index.html + config.yml)
functions/api/                  login GitHub do painel (Cloudflare Pages Functions)
scripts/build.mjs               valida content/ e gera dist/ com o dados.json
scripts/serve.mjs               servidor local para testar
_headers                        cabeçalhos HTTP do Cloudflare Pages
CMS.md                          guia detalhado do painel (configuração e uso)
```

`dist/` é gerada pelo build e está no `.gitignore`.

## Rodar localmente

Requisito: [Node.js](https://nodejs.org) 18 ou mais recente. Não há
dependências para instalar.

```powershell
node scripts/build.mjs       # valida os dados e gera dist/
node scripts/serve.mjs       # abre o site em http://localhost:8080
```

Depois de alterar qualquer coisa (código ou `content/`), rode o build de novo
e recarregue a página.

### Testar o painel no computador (sem login)

Com o servidor rodando, em outro terminal:

```powershell
npx decap-server
```

Abra <http://localhost:8080/admin/> e clique em **Entrar**. Nesse modo o
painel grava direto em `content/` e `image/`, sem commit e sem publicar.
Para descartar os testes: `git restore content image`.

### Só validar os dados

```powershell
node scripts/build.mjs --check
```

O build para com uma mensagem clara quando encontra algo inválido (data que
não existe, jogo finalizado sem placar, temporada não cadastrada etc.). No
Cloudflare isso faz o deploy falhar e a versão anterior do site continua no ar.

## Editar o conteúdo

Pelo painel em `https://<endereço-do-site>/admin/`. Só entram pessoas com
conta no GitHub e **permissão de escrita** neste repositório
(Settings → Collaborators). Detalhes de cada área e dicas para editores em
[CMS.md](CMS.md).

## Deploy (Cloudflare Pages)

| Configuração | Valor |
|---|---|
| Production branch | `main` |
| Build command | `node scripts/build.mjs` |
| Build output directory | `dist` |
| Variáveis | `GITHUB_CLIENT_ID` (texto), `GITHUB_CLIENT_SECRET` (secreto) |

Passo a passo completo, incluindo a criação do GitHub App usado no login, em
[CMS.md](CMS.md#configuração-uma-vez-só-feita-pelo-dono-do-repositório).

## Segurança

- Nenhuma senha, token ou segredo fica no repositório. O segredo do login
  existe só nas variáveis do Cloudflare.
- Quem pode editar é decidido pelo GitHub (permissão de escrita no repositório).
- Textos vindos dos dados são inseridos no site como texto puro, nunca como HTML.

## Licença

Ver [LICENSE](LICENSE).
