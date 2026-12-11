// Servidor local simples para ver o site gerado (pasta dist/).
//   node scripts/build.mjs && node scripts/serve.mjs   ->  http://localhost:8080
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

http.createServer((req, res) => {
  let rota = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (rota.endsWith("/")) rota += "index.html";
  const arquivo = path.join(DIST, rota);
  if (!arquivo.startsWith(DIST) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    res.writeHead(404); res.end("404"); return;
  }
  res.writeHead(200, { "Content-Type": TIPOS[path.extname(arquivo).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => console.log(`Site local: http://localhost:${PORTA}  (admin: /admin/)`));
