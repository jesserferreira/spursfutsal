#!/usr/bin/env node
// Converte um dados.json no formato ANTIGO (um arquivo só) para a pasta content/
// (um arquivo por registro), que é o que o painel /admin/ edita.
//
// Quando usar:
//   - na primeira migração (o PR do painel já trouxe o content/ pronto), ou
//   - se o dados.json do branch main foi editado DEPOIS da migração (por exemplo,
//     datas de nascimento preenchidas à mão) e você quer trazer essas mudanças.
//
// Uso:
//   node scripts/migrar-dados-json.mjs [dados.json] [--saida content] [--simular]
//
// É seguro rodar de novo: o que já foi editado pelo painel é PRESERVADO
// (campo "ativo" e "ordem" dos atletas; título/descrição/categoria da galeria).
// Nada é apagado, e notícias e temporadas existentes não são alteradas.
// Só entra dado novo ou alterado do dados.json.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

const args = process.argv.slice(2);
const SIMULAR = args.includes("--simular");
const iSaida = args.indexOf("--saida");
const SAIDA = iSaida >= 0 ? args[iSaida + 1] : "content";
const ORIGEM = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--saida") || "dados.json";

if (!existsSync(ORIGEM)) {
  console.error(`Arquivo não encontrado: ${ORIGEM}`);
  process.exit(1);
}

let dados;
try {
  dados = JSON.parse(readFileSync(ORIGEM, "utf8").replace(/^\uFEFF/, ""));
} catch (e) {
  console.error(`${ORIGEM} não é um JSON válido: ${e.message}`);
  process.exit(1);
}

const resumo = { criados: 0, atualizados: 0, iguais: 0 };

const slug = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function lerExistente(caminho) {
  try { return JSON.parse(readFileSync(caminho, "utf8").replace(/^\uFEFF/, "")); } catch { return null; }
}

function gravar(caminho, objeto) {
  const texto = JSON.stringify(objeto, null, 2) + "\n";
  const atual = existsSync(caminho) ? readFileSync(caminho, "utf8").replace(/\r\n/g, "\n") : null;
  if (atual === texto) { resumo.iguais++; return; }
  atual === null ? resumo.criados++ : resumo.atualizados++;
  if (SIMULAR) return;
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, texto, "utf8");
}

// ---------- atletas ----------
const temporadasUsadas = new Set();
(dados.atletas || []).forEach((a, i) => {
  const arquivo = join(SAIDA, "atletas", `${slug(a.nome)}.json`);
  const existente = lerExistente(arquivo) || {};

  const estatisticas = Object.keys(a.temporadas || {})
    .sort()
    .map((ano) => {
      temporadasUsadas.add(ano);
      const t = a.temporadas[ano] || {};
      const linha = { temporada: String(ano), gols: t.gols ?? 0 };
      if (t.golsSofridos !== undefined) linha.golsSofridos = t.golsSofridos;
      linha.assistencias = t.assistencias ?? 0;
      linha.jogos = t.jogos ?? 0;
      return linha;
    });

  const saida = { id: a.id ?? existente.id ?? i + 1, nome: a.nome };
  if (a.idade !== undefined) saida.idade = a.idade;
  if (a.dataNascimento !== undefined) saida.dataNascimento = a.dataNascimento;
  saida.posicao = a.posicao;
  saida.foto = a.foto;
  saida.ativo = existente.ativo ?? true;          // preserva ex-atletas marcados no painel
  saida.ordem = existente.ordem ?? i + 1;         // preserva a ordem definida no painel
  saida.estatisticas = estatisticas;
  gravar(arquivo, saida);
});

// ---------- temporadas (só cria as que faltam) ----------
[...temporadasUsadas].forEach((ano) => {
  const arquivo = join(SAIDA, "temporadas", `${ano}.json`);
  if (!existsSync(arquivo)) gravar(arquivo, { ano: String(ano), titulo: `Temporada ${ano}`, descricao: "" });
});

// ---------- jogos ----------
(dados.jogos || []).forEach((j) => {
  const arquivo = join(SAIDA, "jogos", `${j.data}-${slug(j.mandante)}-x-${slug(j.visitante)}.json`);
  const saida = { data: j.data };
  if (j.hora) saida.hora = j.hora;
  saida.temporada = String(j.temporada ?? String(j.data).slice(0, 4));
  saida.competicao = j.competicao;
  saida.local = j.local;
  saida.mandante = j.mandante;
  saida.visitante = j.visitante;
  saida.placarMandante = j.placarMandante ?? 0;
  saida.placarVisitante = j.placarVisitante ?? 0;
  saida.status = j.status;
  gravar(arquivo, saida);
});

// ---------- galeria ----------
(dados.galeria || []).forEach((g, i) => {
  const nomeArquivo = String(g.imagem).split("/").pop().replace(/\.[^.]+$/, "");
  const arquivo = join(SAIDA, "galeria", `${slug(nomeArquivo)}.json`);
  const existente = lerExistente(arquivo) || {};
  gravar(arquivo, {
    imagem: g.imagem,
    alt: g.alt ?? "",
    titulo: existente.titulo ?? g.titulo ?? "",
    descricao: existente.descricao ?? g.descricao ?? "",
    categoria: existente.categoria ?? g.categoria ?? "",
    ordem: existente.ordem ?? i + 1,
  });
});

// ---------- site e patrocinadores ----------
if (dados.site) gravar(join(SAIDA, "site.json"), dados.site);
if (Array.isArray(dados.patrocinadores)) gravar(join(SAIDA, "patrocinadores.json"), { patrocinadores: dados.patrocinadores });

console.log(
  `${SIMULAR ? "[simulação] " : ""}${ORIGEM} -> ${SAIDA}/ : ` +
  `${resumo.criados} criado(s), ${resumo.atualizados} atualizado(s), ${resumo.iguais} sem mudança.`
);
if (!SIMULAR && (resumo.criados || resumo.atualizados)) {
  console.log("Confira com: git status   e   node scripts/build.mjs --check");
}
