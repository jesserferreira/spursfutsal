// =========================================================
// BUILD DO SITE (sem dependências: só Node 18+)
//
// Lê os arquivos editados pelo CMS em content/, valida tudo e gera
// dist/dados.json no MESMO formato que o JS.js sempre usou. Copia o site
// estático para dist/, que é a pasta publicada pelo Cloudflare Pages.
//
// Se algum dado estiver inválido, o build FALHA e o Cloudflare mantém no ar
// a última versão boa do site.
//
//   node scripts/build.mjs            gera dist/
//   node scripts/build.mjs --check    só valida (não grava nada)
// =========================================================

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");
const DIST = path.join(ROOT, "dist");
const SOMENTE_VALIDAR = process.argv.includes("--check");

// Arquivos e pastas do site público copiados para dist/
const PUBLICOS = ["index.html", "JS.js", "styles.css", "image", "admin", "_headers"];

const erros = [];
const avisos = [];

// ---------- leitura ----------

function lerJSON(arquivo) {
  try {
    return JSON.parse(fs.readFileSync(arquivo, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    erros.push(`${rel(arquivo)}: JSON inválido (${e.message})`);
    return null;
  }
}

function lerPasta(nome) {
  const dir = path.join(CONTENT, nome);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const arquivo = path.join(dir, f);
      const dado = lerJSON(arquivo);
      return dado && { ...dado, __arquivo: rel(arquivo) };
    })
    .filter(Boolean);
}

const rel = (f) => path.relative(ROOT, f).replace(/\\/g, "/");

// ---------- helpers de validação ----------

const vazio = (v) => v === undefined || v === null || v === "";

function numero(v) {
  if (vazio(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function dataISO(v) {
  if (vazio(v)) return "";
  const s = String(v).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  // recusa datas que não existem (ex.: 2026-02-30)
  const [a, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? s : null;
}

function exigir(item, campo, rotulo = campo) {
  if (vazio(item[campo]) || String(item[campo]).trim() === "") {
    erros.push(`${item.__arquivo}: campo obrigatório "${rotulo}" está vazio`);
    return false;
  }
  return true;
}

// Caminhos de imagem são relativos ao site (ex.: image/atleta/dock.png).
// Imagem inexistente não derruba o site: vira aviso no log do build.
function normalizarImagem(item, campo) {
  let v = item[campo];
  if (vazio(v)) return "";
  v = String(v).trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (/^https?:/i.test(v)) return v;
  if (!fs.existsSync(path.join(ROOT, v))) {
    avisos.push(`${item.__arquivo}: imagem "${v}" não encontrada no repositório`);
  }
  return v;
}

// Data de nascimento: AAAA-MM-DD, DD/MM/AAAA, MM/AAAA ou AAAA-MM (o site calcula a idade).
// Devolve true se estiver vazia ou for uma data real, passada e plausível.
function nascimentoValido(v) {
  if (vazio(v) || String(v).trim() === "") return true;
  const s = String(v).trim();
  let m, ano, mes, dia = 1;
  if ((m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(s))) { ano = +m[1]; mes = +m[2]; dia = m[3] ? +m[3] : 1; }
  else if ((m = /^(?:(\d{1,2})\/)?(\d{1,2})\/(\d{4})$/.exec(s))) { ano = +m[3]; mes = +m[2]; dia = m[1] ? +m[1] : 1; }
  else return false;
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) return false;
  return ano >= 1900 && dt.getTime() <= Date.now();
}

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const soDigitos = (v) => String(v ?? "").replace(/\D/g, "");

// Links externos só podem ser http/https (bloqueia "javascript:" e outros).
// Sem protocolo (ex.: www.empresa.com.br) o site assume https.
function urlWebValida(v) {
  let u = String(v ?? "").trim();
  if (!u) return true;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
  try { const x = new URL(u); return x.protocol === "http:" || x.protocol === "https:"; } catch { return false; }
}

const porOrdem = (a, b) =>
  (numero(a.ordem) ?? 1e9) - (numero(b.ordem) ?? 1e9) ||
  a.__arquivo.localeCompare(b.__arquivo);

// ---------- temporadas ----------

const temporadasBrutas = lerPasta("temporadas");
const anosTemporada = new Set();

const temporadas = temporadasBrutas
  .filter((t) => exigir(t, "ano"))
  .map((t) => {
    const ano = String(t.ano).trim();
    if (!/^\d{4}$/.test(ano)) erros.push(`${t.__arquivo}: ano "${ano}" deve ter 4 dígitos`);
    if (anosTemporada.has(ano)) erros.push(`${t.__arquivo}: temporada ${ano} cadastrada duas vezes`);
    anosTemporada.add(ano);
    return { ano, titulo: t.titulo || `Temporada ${ano}`, descricao: t.descricao || "" };
  })
  .sort((a, b) => b.ano.localeCompare(a.ano));

const temporadaAtual = temporadas[0]?.ano;

function conferirTemporada(item, ano, contexto) {
  if (!anosTemporada.has(String(ano))) {
    erros.push(`${item.__arquivo}: ${contexto} usa a temporada "${ano}", que não está cadastrada em Temporadas`);
  }
}

// ---------- atletas ----------

const CAMPOS_STATS = ["gols", "assistencias", "jogos", "golsSofridos"];

const atletas = lerPasta("atletas")
  .sort(porOrdem)
  .filter((a) => exigir(a, "nome"))
  .map((a) => {
    const temporadasAtleta = {};

    (Array.isArray(a.estatisticas) ? a.estatisticas : []).forEach((s) => {
      const ano = String(s?.temporada ?? "").trim();
      // linha deixada em branco no painel (sem temporada e sem números): ignora
      if (!ano && CAMPOS_STATS.every((c) => !numero(s?.[c]))) { avisos.push(`${a.__arquivo}: linha de estatísticas vazia ignorada`); return; }
      if (!ano) { erros.push(`${a.__arquivo}: há uma linha de estatísticas sem temporada`); return; }
      conferirTemporada(a, ano, "estatística");
      if (temporadasAtleta[ano]) erros.push(`${a.__arquivo}: temporada ${ano} repetida nas estatísticas`);

      const stats = {};
      CAMPOS_STATS.forEach((c) => {
        const n = numero(s[c]);
        if (Number.isNaN(n) || (n !== null && n < 0)) erros.push(`${a.__arquivo}: ${c} inválido em ${ano}`);
        else if (n !== null) stats[c] = n;
      });
      // gols, assistências e jogos sempre existem (0 quando vazios), como no dados.json original
      ["gols", "assistencias", "jogos"].forEach((c) => { if (stats[c] == null) stats[c] = 0; });
      temporadasAtleta[ano] = stats;
    });

    const ativo = a.ativo !== false;

    // Atleta ativo sem linha na temporada mais recente aparece zerado nela,
    // para não precisar abrir atleta por atleta quando uma temporada nova começa.
    if (ativo && temporadaAtual && !temporadasAtleta[temporadaAtual]) {
      temporadasAtleta[temporadaAtual] = { gols: 0, assistencias: 0, jogos: 0 };
      if (String(a.posicao || "").toLowerCase().includes("goleiro")) temporadasAtleta[temporadaAtual].golsSofridos = 0;
    }

    if (!nascimentoValido(a.dataNascimento)) {
      erros.push(`${a.__arquivo}: dataNascimento "${a.dataNascimento}" inválida (use AAAA-MM-DD, DD/MM/AAAA ou MM/AAAA, e uma data que já passou)`);
    }

    const idade = numero(a.idade);
    const saida = {
      id: a.id,
      nome: String(a.nome).trim(),
      idade: Number.isNaN(idade) ? null : idade,
      dataNascimento: vazio(a.dataNascimento) ? "" : String(a.dataNascimento).trim(),
      posicao: a.posicao || "",
      foto: normalizarImagem(a, "foto"),
      ativo,
      temporadas: temporadasAtleta,
    };
    if (saida.id === undefined || saida.id === null || saida.id === "") delete saida.id;
    if (saida.idade === null) delete saida.idade;
    if (saida.dataNascimento === "") delete saida.dataNascimento;   // vazio: o site usa o campo "idade"
    return saida;
  });

// ---------- jogos ----------

const STATUS = ["proximo", "finalizado", "adiado", "cancelado"];

const jogos = lerPasta("jogos")
  .filter((j) => ["data", "mandante", "visitante"].every((c) => exigir(j, c)))
  .map((j) => {
    const data = dataISO(j.data);
    if (!data) erros.push(`${j.__arquivo}: data "${j.data}" inválida (use AAAA-MM-DD)`);

    const status = j.status || "proximo";
    if (!STATUS.includes(status)) erros.push(`${j.__arquivo}: status "${status}" desconhecido`);

    const temporada = String(j.temporada || (data || "").slice(0, 4));
    conferirTemporada(j, temporada, "o jogo");

    const pm = numero(j.placarMandante);
    const pv = numero(j.placarVisitante);
    if (Number.isNaN(pm) || Number.isNaN(pv) || pm < 0 || pv < 0) erros.push(`${j.__arquivo}: placar inválido`);
    if (status === "finalizado" && (pm === null || pv === null)) {
      erros.push(`${j.__arquivo}: jogo finalizado precisa dos dois placares`);
    }

    const saida = {
      data: data || "",
      competicao: j.competicao || "",
      local: j.local || "",
      mandante: String(j.mandante).trim(),
      visitante: String(j.visitante).trim(),
      placarMandante: pm,
      placarVisitante: pv,
      status,
      temporada,
    };
    if (!vazio(j.hora)) saida.hora = String(j.hora).trim();
    return saida;
  })
  .sort((a, b) => a.data.localeCompare(b.data));

// ---------- galeria ----------

const galeria = lerPasta("galeria")
  .sort(porOrdem)
  .filter((g) => exigir(g, "imagem"))
  .map((g) => ({
    imagem: normalizarImagem(g, "imagem"),
    alt: g.alt || g.titulo || "",
    titulo: g.titulo || "",
    descricao: g.descricao || "",
    categoria: g.categoria || "",
  }));

// ---------- notícias ----------
// Só as marcadas como publicadas entram no site. Rascunhos ficam apenas no repositório.
// Notícia com data futura é escondida pelo próprio site até o dia chegar.

const noticias = lerPasta("noticias")
  .filter((n) => n.publicado !== false)
  .filter((n) => ["titulo", "resumo"].every((c) => exigir(n, c)))
  .map((n) => {
    const data = dataISO(n.data);
    if (data === null) erros.push(`${n.__arquivo}: data "${n.data}" inválida`);
    return {
      titulo: String(n.titulo).trim(),
      area: n.area || "",
      resumo: n.resumo,
      conteudo: n.conteudo || "",
      capa: normalizarImagem(n, "capa"),
      data: data || "",
      __ordem: numero(n.ordem) ?? 1e9,
      __arquivo: n.__arquivo,
    };
  })
  // mais recentes primeiro; sem data vão para o fim, na ordem definida
  .sort((a, b) =>
    (b.data || "").localeCompare(a.data || "") || a.__ordem - b.__ordem || a.__arquivo.localeCompare(b.__arquivo))
  .map(({ __ordem, __arquivo, ...n }) => n);

// ---------- contato do site ----------

const siteBruto = lerJSON(path.join(CONTENT, "site.json")) || {};
const site = {};
{
  const arq = "content/site.json";
  const email = String(siteBruto.email ?? "").trim();
  if (email) {
    if (EMAIL_OK.test(email)) site.email = email;
    else erros.push(`${arq}: e-mail "${email}" inválido`);
  }
  const zap = soDigitos(siteBruto.whatsapp);
  if (zap) {
    if (zap.length >= 10 && zap.length <= 15) site.whatsapp = zap;
    else erros.push(`${arq}: WhatsApp deve ter DDI+DDD+número (ex.: 5551999999999), com 10 a 15 dígitos`);
  }
  const assunto = String(siteBruto.assuntoEmail ?? "").trim();
  if (assunto) site.assuntoEmail = assunto;
}

// ---------- patrocinadores ----------
// Nada vai ao ar sem validação: links só http/https, e-mail e telefones com formato válido.

const CATEGORIAS = ["ouro", "prata", "apoio"];
const handleInstagram = (v) =>
  String(v ?? "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];

const patrocinadores = ((lerJSON(path.join(CONTENT, "patrocinadores.json")) || {}).patrocinadores || [])
  .map((p, i) => {
    const ctx = `content/patrocinadores.json (item ${i + 1}${p?.nome ? ` - ${p.nome}` : ""})`;
    const item = { ...p, __arquivo: ctx };
    exigir(item, "nome");

    const categoria = vazio(p.categoria) ? "apoio" : String(p.categoria).trim();
    if (!CATEGORIAS.includes(categoria)) erros.push(`${ctx}: categoria "${categoria}" desconhecida (use ouro, prata ou apoio)`);
    if (!urlWebValida(p.site)) erros.push(`${ctx}: site "${p.site}" inválido (só http:// ou https://)`);

    const c = p.contatos || {};
    const contatos = {};
    if (!vazio(c.whatsapp)) {
      const z = soDigitos(c.whatsapp);
      if (z.length >= 10 && z.length <= 15) contatos.whatsapp = z; else erros.push(`${ctx}: WhatsApp inválido (DDI+DDD+número)`);
    }
    if (!vazio(c.telefone)) {
      if (soDigitos(c.telefone).length >= 8) contatos.telefone = String(c.telefone).trim(); else erros.push(`${ctx}: telefone inválido`);
    }
    if (!vazio(c.email)) {
      if (EMAIL_OK.test(String(c.email).trim())) contatos.email = String(c.email).trim(); else erros.push(`${ctx}: e-mail do contato inválido`);
    }
    if (!vazio(c.instagram)) {
      const h = handleInstagram(c.instagram);
      if (/^[A-Za-z0-9._]{1,30}$/.test(h)) contatos.instagram = `@${h}`; else erros.push(`${ctx}: Instagram inválido`);
    }

    return {
      id: p.id ?? i + 1,
      nome: String(p.nome ?? "").trim(),
      logo: normalizarImagem(item, "logo"),
      site: String(p.site ?? "").trim(),
      categoria,
      descricao: String(p.descricao ?? "").trim(),
      contatos,
      mostrarContato: p.mostrarContato === true,   // só aparece se o patrocinador autorizou
      ativo: p.ativo !== false,
      ordem: numero(p.ordem) ?? i + 1,
    };
  });

// ---------- resultado ----------

const dados = { atletas, jogos, galeria, noticias, temporadas, site, patrocinadores };

avisos.forEach((a) => console.warn("AVISO:", a));

if (erros.length) {
  console.error(`\nBuild interrompido: ${erros.length} erro(s) nos dados.\n`);
  erros.forEach((e) => console.error("ERRO:", e));
  process.exit(1);
}

console.log(
  `Dados OK: ${atletas.length} atletas, ${jogos.length} jogos, ${galeria.length} fotos, ` +
  `${noticias.length} notícias, ${temporadas.length} temporadas, ${patrocinadores.filter((p) => p.ativo).length} patrocinador(es) ativo(s).`
);

if (SOMENTE_VALIDAR) process.exit(0);

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
PUBLICOS.forEach((item) => {
  const origem = path.join(ROOT, item);
  if (fs.existsSync(origem)) fs.cpSync(origem, path.join(DIST, item), { recursive: true });
});
fs.writeFileSync(path.join(DIST, "dados.json"), JSON.stringify(dados, null, 2) + "\n");

// O painel grava SEMPRE na branch que está sendo publicada. No Cloudflare Pages a variável
// CF_PAGES_BRANCH traz o nome dela; assim, trocar de "cms" para "main" não exige editar
// o config.yml (esquecer isso faria as edições irem para a branch errada).
const ramo = (process.env.CF_PAGES_BRANCH || "").trim();
if (ramo) {
  if (!/^[A-Za-z0-9._\/-]{1,100}$/.test(ramo)) {
    console.error(`Nome de branch inválido em CF_PAGES_BRANCH: "${ramo}"`);
    process.exit(1);
  }
  const cfg = path.join(DIST, "admin", "config.yml");
  const yml = fs.readFileSync(cfg, "utf8");
  const novo = yml.replace(/(backend:[\s\S]*?^[ \t]*branch:[ \t]*)\S+/m, `$1${ramo}`);
  if (novo === yml && !new RegExp(`branch:[ \\t]*${ramo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(yml)) {
    console.error("Não foi possível definir a branch do painel em admin/config.yml (linha 'branch:' não encontrada).");
    process.exit(1);
  }
  fs.writeFileSync(cfg, novo);
  console.log(`Painel configurado para gravar na branch "${ramo}".`);
}
console.log("Site gerado em dist/");
