// Servidor local simples para ver o site gerado (pasta dist/).
//   node scripts/build.mjs && node scripts/serve.mjs   ->  http://localhost:8080
// Aplica o arquivo _headers (inclusive a CSP), então o teste local se comporta como a produção.
// Para testar o painel sem login: em outro terminal, `npx decap-server`
// e abra http://localhost:8080/admin/
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");
const PORTA = Number(process.env.PORT) || 8080;
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".yml": "text/yaml; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".svg": "image/svg+xml",
};

// ---- _headers (mesmo formato do Cloudflare Pages: linha sem recuo = caminho; linhas recuadas = cabeçalhos) ----
function lerRegras() {
  const arquivo = path.join(DIST, "_headers");
  if (!fs.existsSync(arquivo)) return [];
  const regras = [];
  let atual = null;
  for (const linha of fs.readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    if (!linha.trim() || linha.trim().startsWith("#")) continue;
    if (/^\s/.test(linha)) {
      const i = linha.indexOf(":");
      if (!atual || i < 0) continue;
      atual.cabecalhos.push([linha.slice(0, i).trim(), linha.slice(i + 1).trim()]);
    } else {
      const er = "^" + linha.trim().replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$";
      atual = { regex: new RegExp(er), cabecalhos: [] };
      regras.push(atual);
    }
  }
  return regras;
}
const REGRAS = lerRegras();

http.createServer((req, res) => {
  let rota;
  try {
    rota = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400); res.end("400"); return;       // endereço malformado não derruba o servidor
  }

  let arquivo = path.join(DIST, rota);
  if (arquivo.startsWith(DIST) && fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) {
    if (!rota.endsWith("/")) { res.writeHead(308, { Location: rota + "/" }); res.end(); return; }
    arquivo = path.join(arquivo, "index.html");
  }
  if (!arquivo.startsWith(DIST + path.sep) && arquivo !== DIST || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    res.writeHead(404); res.end("404"); return;
  }

  const cabecalhos = {};
  for (const regra of REGRAS) {
    if (!regra.regex.test(rota)) continue;
    for (const [nome, valor] of regra.cabecalhos) {
      const chave = nome.toLowerCase();
      cabecalhos[chave] = cabecalhos[chave] ? `${cabecalhos[chave]}, ${valor}` : valor;   // como no Cloudflare: soma
    }
  }
  cabecalhos["content-type"] = TIPOS[path.extname(arquivo).toLowerCase()] || "application/octet-stream";
  if (!cabecalhos["cache-control"]) cabecalhos["cache-control"] = "no-store";

  res.writeHead(200, cabecalhos);
  fs.createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => console.log(`Site local: http://localhost:${PORTA}  (admin: /admin/)`));
