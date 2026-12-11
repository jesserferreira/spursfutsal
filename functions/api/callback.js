// =========================================================
// LOGIN DO PAINEL (passo 2 de 2) — Cloudflare Pages Function
// Rota: /api/callback
//
// O GitHub volta para cá com um "code". Ele é trocado por um token de acesso
// usando o client secret (que fica só na Cloudflare) e o token é entregue
// ao painel /admin/ pela janela de login, apenas para a mesma origem do site.
//
// Quem pode editar é decidido pelo GitHub: só contas com permissão de escrita
// no repositório conseguem salvar alterações.
// =========================================================

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const origem = url.origin;

  const erroGitHub = url.searchParams.get("error_description") || url.searchParams.get("error");
  if (erroGitHub) return resposta(origem, "error", { message: erroGitHub });

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const stateCookie = lerCookie(request.headers.get("Cookie"), "spurs_oauth_state");

  if (!code || !state || !stateCookie || state !== stateCookie) {
    return resposta(origem, "error", { message: "Sessão de login inválida ou expirada. Tente entrar novamente." });
  }

  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return resposta(origem, "error", { message: "Login não configurado no servidor." });
  }

  let dados;
  try {
    const r = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": "spurs-futsal-cms",
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${origem}/api/callback`,
      }),
    });
    dados = await r.json();
  } catch (e) {
    return resposta(origem, "error", { message: "Não foi possível falar com o GitHub. Tente novamente." });
  }

  if (!dados || !dados.access_token) {
    return resposta(origem, "error", { message: (dados && (dados.error_description || dados.error)) || "GitHub não devolveu o token." });
  }

  return resposta(origem, "success", { token: dados.access_token, provider: "github" });
}

// Página mínima que conversa com o painel pelo protocolo do Decap CMS:
//   janela -> painel: "authorizing:github"
//   painel -> janela: (mesma mensagem, confirmando)
//   janela -> painel: "authorization:github:<success|error>:<json>"
// As mensagens só são enviadas/aceitas para a origem do próprio site.
function resposta(origem, status, conteudo) {
  const mensagem = `authorization:github:${status}:${JSON.stringify(conteudo)}`;
  // JSON dentro de <script>: escapa "<" para não fechar a tag
  const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c");

  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8"><meta name="robots" content="noindex">
<title>Login · Spurs Futsal</title></head>
<body style="font-family:system-ui,sans-serif;background:#020617;color:#e5f2ff;padding:24px">
<p id="msg">${status === "success" ? "Login concluído. Esta janela vai fechar sozinha." : "Não foi possível entrar."}</p>
<script>
(function () {
  var origem = ${js(origem)};
  var mensagem = ${js(mensagem)};
  var detalhe = ${js(status === "error" ? conteudo.message : "")};
  if (detalhe) document.getElementById("msg").textContent = "Não foi possível entrar: " + detalhe;
  if (!window.opener) {
    document.getElementById("msg").textContent += " Abra o painel em " + origem + "/admin/ e tente de novo.";
    return;
  }
  function receber(e) {
    if (e.origin !== origem) return;
    window.removeEventListener("message", receber);
    window.opener.postMessage(mensagem, origem);
  }
  window.addEventListener("message", receber);
  window.opener.postMessage("authorizing:github", origem);
})();
</script>
</body></html>`;

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
      // o state é de uso único: apaga o cookie
      "Set-Cookie": "spurs_oauth_state=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0",
    },
  });
}

function lerCookie(cabecalho, nome) {
  if (!cabecalho) return null;
  for (const parte of cabecalho.split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return v.join("=");
  }
  return null;
}
