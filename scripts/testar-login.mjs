#!/usr/bin/env node
// Testa o login do painel (functions/api/auth.js e callback.js) SEM falar com o GitHub de verdade:
// o GitHub é simulado. Cobre o caminho feliz e os de ataque (CSRF, provedor errado, injeção de script).
//   node scripts/testar-login.mjs
// Roda em segundos e não precisa instalar nada. Rode de novo sempre que mexer em functions/.

import { onRequestGet as auth } from "../functions/api/auth.js";
import { onRequestGet as callback } from "../functions/api/callback.js";

const ORIGEM = "https://spurs-teste.pages.dev";
const ENV = { GITHUB_CLIENT_ID: "Iv1.cliente-de-teste", GITHUB_CLIENT_SECRET: "segredo-de-teste" };
let falhas = 0;
const ok = (nome, cond, detalhe = "") => {
  if (!cond) falhas++;
  console.log(`${cond ? "PASS" : "FAIL"}  ${nome}${detalhe && !cond ? `  -> ${detalhe}` : ""}`);
};

// GitHub simulado: registra as chamadas e devolve o que o teste mandar
let chamadasGitHub = [];
let respostaGitHub = { access_token: "gho_TOKEN_DE_TESTE" };
globalThis.fetch = async (url, opcoes) => {
  chamadasGitHub.push({ url: String(url), corpo: opcoes?.body ? String(opcoes.body) : "" });
  return new Response(JSON.stringify(respostaGitHub), { status: 200, headers: { "Content-Type": "application/json" } });
};
// O callback sempre responde 200 com uma página que conversa com o painel; o erro vai na mensagem.
const recusou = (html) => /authorization:github:error/.test(html) && !/authorization:github:success/.test(html) && !html.includes("gho_");
const pedido = (caminho, cookie) =>
  new Request(`${ORIGEM}${caminho}`, { headers: cookie ? { Cookie: cookie } : {} });

// ---------------- /api/auth ----------------
console.log("== /api/auth ==");
{
  const r = await auth({ request: pedido("/api/auth?provider=github&site_id=x&scope=repo"), env: {} });
  ok("sem as variáveis do Cloudflare: erro 500 explicativo", r.status === 500);

  const r1 = await auth({ request: pedido("/api/auth?provider=github&scope=repo"), env: ENV });
  const destino = new URL(r1.headers.get("Location") || "http://x/");
  const cookie1 = r1.headers.get("Set-Cookie") || "";
  const state1 = destino.searchParams.get("state") || "";
  ok("redireciona (302) para a tela de autorização do GitHub", r1.status === 302 && destino.origin + destino.pathname === "https://github.com/login/oauth/authorize");
  ok("envia o client_id correto", destino.searchParams.get("client_id") === ENV.GITHUB_CLIENT_ID);
  ok("redirect_uri aponta para o próprio site (/api/callback)", destino.searchParams.get("redirect_uri") === `${ORIGEM}/api/callback`);
  ok("bloqueia cadastro novo no GitHub (allow_signup=false)", destino.searchParams.get("allow_signup") === "false");
  ok("state aleatório de 256 bits (64 hex)", /^[0-9a-f]{64}$/.test(state1));
  ok("cookie de state é HttpOnly + Secure + SameSite=Lax", /HttpOnly/.test(cookie1) && /Secure/.test(cookie1) && /SameSite=Lax/.test(cookie1));
  ok("cookie guarda o MESMO state enviado ao GitHub", cookie1.includes(`spurs_oauth_state=${state1}`));
  ok("cookie expira em poucos minutos (Max-Age <= 600)", Number(/Max-Age=(\d+)/.exec(cookie1)?.[1]) <= 600);
  ok("resposta não pode ser guardada em cache", /no-store/.test(r1.headers.get("Cache-Control") || ""));

  const r2 = await auth({ request: pedido("/api/auth?provider=github"), env: ENV });
  ok("cada login gera um state diferente", new URL(r2.headers.get("Location")).searchParams.get("state") !== state1);

  const r3 = await auth({ request: pedido("/api/auth?provider=gitlab"), env: ENV });
  ok("provedor diferente de github: recusado (400)", r3.status === 400);
}

// ---------------- /api/callback ----------------
console.log("== /api/callback ==");
const STATE = "a".repeat(64);
const COOKIE = `spurs_oauth_state=${STATE}`;
{
  chamadasGitHub = [];
  const r = await callback({ request: pedido(`/api/callback?code=abc&state=${STATE}`, COOKIE), env: ENV });
  const html = await r.text();
  ok("fluxo correto: resposta 200 em HTML", r.status === 200 && /text\/html/.test(r.headers.get("Content-Type") || ""));
  ok("troca o código no GitHub com o segredo do ambiente", chamadasGitHub.length === 1 && chamadasGitHub[0].corpo.includes("segredo-de-teste") && chamadasGitHub[0].url === "https://github.com/login/oauth/access_token");
  ok("entrega o token ao painel no formato esperado pelo Decap", html.includes("authorization:github:success:") && html.includes("gho_TOKEN_DE_TESTE"));
  ok("postMessage restrito à origem do site (nunca '*')", html.includes(JSON.stringify(ORIGEM)) && !/postMessage\([^)]*["']\*["']\)/.test(html));
  ok("apaga o cookie de state (uso único)", /spurs_oauth_state=;/.test(r.headers.get("Set-Cookie") || "") && /Max-Age=0/.test(r.headers.get("Set-Cookie") || ""));
  ok("não pode ser guardada em cache", /no-store/.test(r.headers.get("Cache-Control") || ""));
  ok("a página tem CSP própria", /Content-Security-Policy/i.test([...r.headers.keys()].join(",")));
}
{
  chamadasGitHub = [];
  const r = await callback({ request: pedido(`/api/callback?code=abc&state=${"b".repeat(64)}`, COOKIE), env: ENV });
  const html = await r.text();
  ok("CSRF: state diferente do cookie é recusado (erro ao painel, sem token)", recusou(html));
  ok("CSRF: o GitHub NÃO é consultado", chamadasGitHub.length === 0);
}
{
  chamadasGitHub = [];
  const r = await callback({ request: pedido(`/api/callback?code=abc&state=${STATE}`), env: ENV });
  ok("CSRF: sem cookie de state é recusado e o GitHub não é consultado", recusou(await r.text()) && chamadasGitHub.length === 0);
}
{
  chamadasGitHub = [];
  const r = await callback({ request: pedido(`/api/callback?state=${STATE}`, COOKIE), env: ENV });
  ok("sem 'code' é recusado e o GitHub não é consultado", recusou(await r.text()) && chamadasGitHub.length === 0);
}
{
  respostaGitHub = { error: "bad_verification_code", error_description: "The code passed is incorrect or expired." };
  const r = await callback({ request: pedido(`/api/callback?code=velho&state=${STATE}`, COOKIE), env: ENV });
  const html = await r.text();
  ok("erro do GitHub: mostra falha e NÃO entrega token", !html.includes("authorization:github:success") && /error/i.test(html));
  respostaGitHub = { access_token: "gho_TOKEN_DE_TESTE" };
}
{
  const ataque = encodeURIComponent(`</script><script>window.__invadido=1</script><img src=x onerror=alert(1)>`);
  const r = await callback({ request: pedido(`/api/callback?error=access_denied&error_description=${ataque}&state=${STATE}`, COOKIE), env: ENV });
  const html = await r.text();
  ok("XSS: texto de erro com </script> não vira código", !html.includes("</script><script>window.__invadido") && !/<img src=x onerror/i.test(html));
}

console.log(falhas ? `\n${falhas} verificação(ões) FALHARAM` : "\nTodas as verificações de login passaram.");
process.exit(falhas ? 1 : 0);
