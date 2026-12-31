// =========================================================
// LOGIN DO PAINEL (passo 1 de 2) — Cloudflare Pages Function
// Rota: /api/auth
//
// O painel /admin/ abre esta rota numa janela. Ela manda a pessoa para a
// tela de autorização do GitHub. Nenhum segredo sai daqui: o client secret
// só é usado em /api/callback, do lado do servidor.
//
// Variáveis no Cloudflare Pages (Settings > Variables and Secrets):
//   GITHUB_CLIENT_ID      (texto)   Client ID do GitHub App
//   GITHUB_CLIENT_SECRET  (secreto) Client secret do GitHub App
//   GITHUB_SCOPE          (opcional) só se usar OAuth App em vez de GitHub App
// =========================================================

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);

  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return texto("Login ainda não configurado: defina GITHUB_CLIENT_ID e GITHUB_CLIENT_SECRET no Cloudflare Pages.", 500);
  }

  const provider = url.searchParams.get("provider");
  if (provider && provider !== "github") return texto("Provedor não suportado.", 400);

  // "state" aleatório, conferido no retorno, impede que outro site
  // injete uma autorização no meio do fluxo (CSRF)
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const state = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

  const destino = new URL("https://github.com/login/oauth/authorize");
  destino.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  destino.searchParams.set("redirect_uri", `${url.origin}/api/callback`);
  destino.searchParams.set("state", state);
  destino.searchParams.set("allow_signup", "false");
  if (env.GITHUB_SCOPE) destino.searchParams.set("scope", env.GITHUB_SCOPE);

  return new Response(null, {
    status: 302,
    headers: {
      Location: destino.toString(),
      "Set-Cookie": `spurs_oauth_state=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      "Cache-Control": "no-store",
    },
  });
}

function texto(msg, status) {
  return new Response(msg, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
