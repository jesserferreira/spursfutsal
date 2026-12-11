// As notícias agora vêm do dados.json ("noticias"), gerado a partir do
// painel /admin/ (arquivos em content/noticias/).

// =======================
// HELPERS (datas, texto seguro, status)
// =======================

// Converte "YYYY-MM-DD" em Date LOCAL (meia-noite no fuso do usuário).
// new Date("2026-01-01") é lido como UTC e vira 31/12/2025 no Brasil (UTC-3).
function parseData(iso) {
  if (!iso) return null;
  const [ano, mes, dia] = String(iso).slice(0, 10).split("-").map(Number);
  if (!ano || !mes || !dia) return null;
  return new Date(ano, mes - 1, dia);
}

function hojeLocal() {
  const h = new Date();
  h.setHours(0, 0, 0, 0);
  return h;
}

function formatarDataBR(iso) {
  const d = parseData(iso);
  return d ? d.toLocaleDateString("pt-BR") : "Data a definir";
}

// Escapa texto vindo de dados (JSON/Firestore) antes de entrar em innerHTML
function escapeHTML(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

// "proximo" com data já passada não é mais próximo: vira "aguardando" resultado
function statusEfetivo(jogo) {
  const status = jogo.status || "proximo";
  const data = parseData(jogo.data);
  if (status === "proximo" && data && data < hojeLocal()) return "aguardando";
  return status;
}

// Placar só vale para jogo finalizado (cancelado com 0x0 não deve mostrar "0 x 0")
function temPlacar(jogo) {
  return (
    jogo.status === "finalizado" &&
    jogo.placarMandante != null &&
    jogo.placarVisitante != null
  );
}

function createElement(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function renderNews(noticias) {
  const grid = document.getElementById("newsGrid");
  if (!grid) return;
  grid.innerHTML = "";

  // notícia com data futura fica escondida até o dia chegar
  const hoje = hojeLocal();
  const visiveis = (noticias || []).filter((n) => {
    const d = parseData(n.data);
    return !d || d <= hoje;
  });

  if (!visiveis.length) {
    grid.appendChild(createElement("p", "news-empty", "Nenhuma notícia publicada no momento."));
    return;
  }

  visiveis.forEach((n) => {
    const card = createElement("article", "news-card");

    if (n.capa) {
      const img = createElement("img", "news-cover");
      img.src = n.capa;
      img.alt = "";
      // sem loading="lazy": o CSS global deixa img[loading=lazy] invisível
      img.decoding = "async";
      img.addEventListener("error", () => img.remove());
      card.appendChild(img);
    }

    if (n.area) card.appendChild(createElement("div", "news-chip", n.area.toUpperCase()));
    card.appendChild(createElement("h3", "news-title", n.titulo));
    card.appendChild(createElement("p", "news-excerpt", n.resumo));

    const footer = createElement("div", "news-footer");
    footer.appendChild(createElement("span", "", n.data ? `Spurs News · ${formatarDataBR(n.data)}` : "Spurs News"));

    if (n.conteudo && n.conteudo.trim()) {
      const btn = createElement("button", "news-more", "Ler mais");
      btn.type = "button";
      btn.addEventListener("click", () => abrirNoticia(n));
      footer.appendChild(btn);
    }
    card.appendChild(footer);

    grid.appendChild(card);
  });
}

// Janela com a notícia completa. O texto é inserido como texto puro
// (textContent), então nada digitado no painel vira HTML no site.
function abrirNoticia(n) {
  let dlg = document.getElementById("newsDialog");
  if (!dlg) {
    dlg = createElement("dialog", "news-dialog");
    dlg.id = "newsDialog";
    dlg.setAttribute("aria-labelledby", "newsDialogTitle");
    // clique fora da caixa (no fundo escuro) fecha
    dlg.addEventListener("click", (e) => { if (e.target === dlg) fecharNoticia(dlg); });
    document.body.appendChild(dlg);
  }

  dlg.innerHTML = "";
  const box = createElement("article", "news-dialog-box");

  const fechar = createElement("button", "news-dialog-close", "×");
  fechar.type = "button";
  fechar.setAttribute("aria-label", "Fechar notícia");
  fechar.addEventListener("click", () => fecharNoticia(dlg));
  box.appendChild(fechar);

  if (n.capa) {
    const img = createElement("img", "news-dialog-cover");
    img.src = n.capa;
    img.alt = "";
    box.appendChild(img);
  }
  if (n.area) box.appendChild(createElement("div", "news-chip", n.area.toUpperCase()));
  const h = createElement("h3", "news-dialog-title", n.titulo);
  h.id = "newsDialogTitle";
  box.appendChild(h);
  if (n.data) box.appendChild(createElement("p", "news-dialog-date", formatarDataBR(n.data)));

  String(n.conteudo)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((p) => box.appendChild(createElement("p", "news-dialog-text", p)));

  dlg.appendChild(box);
  if (typeof dlg.showModal === "function") dlg.showModal();
  else dlg.setAttribute("open", "");
}

function fecharNoticia(dlg) {
  if (typeof dlg.close === "function") dlg.close();
  else dlg.removeAttribute("open");
}

// =======================
// NAV / SCROLL
// =======================

function setupNavToggle() {
  const nav = document.getElementById("mainNav");
  const toggle = document.getElementById("navToggle");
  if (!nav || !toggle) return;

  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });

  nav.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", () => {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}

function setupSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (e) => {
      const id = link.getAttribute("href");
      if (!id || id === "#") return;

      const target = document.querySelector(id);
      if (!target) return;

      e.preventDefault();
      const headerOffset = 72;
      const top =
        target.getBoundingClientRect().top + window.scrollY - headerOffset;

      window.scrollTo({ top, behavior: "smooth" });
    });
  });
}

// =======================
// DADOS EXTERNOS (JSON)
// =======================

function carregarDadosExternos() {
  fetch("dados.json")
    .then((res) => {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then((dados) => {
      const jogos   = dados.jogos   || [];
      const atletas = dados.atletas || [];
      const galeria = dados.galeria || [];
      const noticias = dados.noticias || [];

      // cada seção roda isolada: se uma falhar, as outras continuam funcionando
      executarSeguro("noticias",   () => renderNews(noticias));
      executarSeguro("hero",       () => atualizarHeroProximoJogo(jogos));
      executarSeguro("calendario", () => inicializarCalendarioTimeline(jogos));
      executarSeguro("historico",  () => inicializarHistoricoCalendario(jogos));
      executarSeguro("artilharia", () => inicializarArtilhariaEAassistencias(atletas));
      executarSeguro("galeria",    () => iniciarGaleria(galeria));
      // ex-atletas (ativo = false) saem do elenco, mas continuam nas estatísticas
      executarSeguro("elenco",     () => inicializarElencoCarrossel(atletas.filter((a) => a.ativo !== false)));
    })
    .catch((err) => {
      console.error("Erro ao carregar dados.json", err);
      if (window.__logSpurs) window.__logSpurs("ERRO dados.json: " + (err && err.message));
    });
}

// =======================
// HERO - PRÓXIMO JOGO
// =======================

function atualizarHeroProximoJogo(jogos) {
  const container = document.getElementById("heroNextMatch");
  if (!container) return;

  const kicker = document.querySelector("#proximoJogo .hero-card-kicker");
  const hoje = hojeLocal();

  // PRÓXIMO = data de hoje em diante, ainda não finalizado nem cancelado
  const futuros = jogos
    .map((j) => ({ ...j, dataObj: parseData(j.data) }))
    .filter(
      (j) =>
        j.dataObj &&
        j.dataObj >= hoje &&
        j.status !== "cancelado" &&
        j.status !== "finalizado"
    )
    .sort((a, b) => a.dataObj - b.dataObj);

  const proximo = futuros[0];

  // Sem jogo futuro: mostra o ÚLTIMO resultado (o mais recente), nunca o mais antigo
  if (!proximo) {
    const ultimo = jogos
      .map((j) => ({ ...j, dataObj: parseData(j.data) }))
      .filter((j) => j.dataObj && j.status === "finalizado")
      .sort((a, b) => b.dataObj - a.dataObj)[0];

    if (!ultimo) {
      if (kicker) kicker.textContent = "Próximo jogo";
      container.innerHTML = `
        <div class="match-info">
          <p>Nenhuma partida agendada no momento.</p>
          <p>Acompanhe nossas redes para novidades.</p>
        </div>`;
      return;
    }

    if (kicker) kicker.textContent = "Último jogo";
    container.innerHTML = `
      <div class="teams">
        <div class="team">
          <span class="team-label">Casa</span>
          <span class="team-name">${escapeHTML(ultimo.mandante)}</span>
        </div>
        <div class="vs">${escapeHTML(ultimo.placarMandante)} x ${escapeHTML(ultimo.placarVisitante)}</div>
        <div class="team">
          <span class="team-label">Visitante</span>
          <span class="team-name highlight">${escapeHTML(ultimo.visitante)}</span>
        </div>
      </div>
      <div class="match-info">
        <p><strong>Data:</strong> ${formatarDataBR(ultimo.data)}</p>
        <p><strong>Ginásio:</strong> ${escapeHTML(ultimo.local || "A definir")}</p>
        <p>Próxima partida ainda não agendada.</p>
      </div>
      <a href="#calendario" class="btn">Ver calendário completo</a>`;
    return;
  }

  if (kicker) kicker.textContent = "Próximo jogo";

  // Sem horário cadastrado: não inventa "20h00"
  const hora = proximo.hora ? ` · ${escapeHTML(proximo.hora)}` : " · horário a definir";

  container.innerHTML = `
    <div class="teams">
      <div class="team">
        <span class="team-label">Casa</span>
        <span class="team-name">${escapeHTML(proximo.mandante)}</span>
      </div>
      <div class="vs">vs</div>
      <div class="team">
        <span class="team-label">Visitante</span>
        <span class="team-name highlight">${escapeHTML(proximo.visitante)}</span>
      </div>
    </div>
    <div class="match-info">
      <p><strong>Data:</strong> ${formatarDataBR(proximo.data)}${hora}</p>
      <p><strong>Ginásio:</strong> ${escapeHTML(proximo.local || "A definir")}</p>
    </div>
    <a href="#calendario" class="btn">Ver calendário completo</a>`;
}

// =======================
// CALENDÁRIO
// =======================

const STATUS_LABEL = {
  finalizado: "Finalizado",
  proximo: "Próxima partida",
  adiado: "Adiado",
  cancelado: "Cancelado",
  aguardando: "Aguardando resultado",
};

function inicializarCalendarioTimeline(jogos) {
  const list = document.getElementById("calendarList");
  if (!list) return;

  list.innerHTML = "";

  // ORDENA POR DATA CRESCENTE (datas locais, sem deslocamento de fuso)
  const ordenados = [...jogos].sort(
    (a, b) => (parseData(a.data) || 0) - (parseData(b.data) || 0)
  );

  // Usa o status EFETIVO: "proximo" com data passada vira "aguardando"
  const proximos = ordenados.filter((j) => statusEfetivo(j) === "proximo");
  const outros = ordenados.filter((j) => statusEfetivo(j) !== "proximo").reverse();

  // Sempre até 3 jogos: 1 próximo (se houver) + os mais recentes
  const exibidos = [
    ...proximos.slice(0, 1),
    ...outros.slice(0, 3 - Math.min(1, proximos.length)),
  ];

  exibidos.forEach((jogo) => {
    const item = document.createElement("div");
    item.className = "timeline-item";

    const status = statusEfetivo(jogo);
    const statusLabel = STATUS_LABEL[status] || "Cancelado";

    const placar = temPlacar(jogo)
      ? `<div class="calendar-score">${escapeHTML(jogo.placarMandante)} x ${escapeHTML(jogo.placarVisitante)}</div>`
      : `<div class="calendar-score">- x -</div>`;

    item.innerHTML = `
      <div class="timeline-content">
        <div class="calendar-row">

          <!-- ESQUERDA -->
          <div class="calendar-col calendar-left">
            <div class="timeline-competition">${escapeHTML((jogo.competicao || "Jogo").toUpperCase())}</div>
            <div class="timeline-local">${escapeHTML(jogo.local || "Local a definir")}</div>
          </div>

          <!-- CENTRO -->
          <div class="calendar-col calendar-middle">
            <div class="calendar-team-grid">
              <div class="team-box">
                <span class="calendar-team-label">Casa</span>
                <span class="calendar-team-name">${escapeHTML(jogo.mandante)}</span>
              </div>

              ${placar}

              <div class="team-box">
                <span class="calendar-team-label">Visitante</span>
                <span class="calendar-team-name">${escapeHTML(jogo.visitante)}</span>
              </div>
            </div>
          </div>

          <!-- DIREITA -->
          <div class="calendar-col calendar-right">
            <div class="timeline-date">${formatarDataBR(jogo.data)}</div>
            <div class="timeline-status badge-${status}">${statusLabel}</div>
          </div>

        </div>
      </div>
    `;

    list.appendChild(item);
  });
}

function inicializarHistoricoCalendario(jogos) {
  const grid = document.getElementById("calendarHistoryGrid");
  const selectTemporada = document.getElementById("filtroTemporada");
  const selectMes = document.getElementById("filtroMes");

  if (!grid || !selectTemporada || !selectMes) return;

  // Só jogos com data válida entram nos filtros
  const validos = jogos.filter((j) => parseData(j.data));
  if (!validos.length) {
    grid.innerHTML = '<p class="history-empty">Nenhum jogo cadastrado.</p>';
    return;
  }

  // ----- temporadas (ano da data LOCAL) -----
  const temporadas = [
    ...new Set(validos.map((j) => parseData(j.data).getFullYear())),
  ].sort((a, b) => b - a);

  selectTemporada.innerHTML = "";
  temporadas.forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    selectTemporada.appendChild(opt);
  });
  selectTemporada.value = temporadas[0];

  function montarFiltroMes() {
    const ano = Number(selectTemporada.value);

    const mesesUnicos = [
      ...new Set(
        validos
          .filter((j) => parseData(j.data).getFullYear() === ano)
          .map((j) => parseData(j.data).getMonth())
      ),
    ].sort((a, b) => b - a);

    selectMes.innerHTML = "";
    mesesUnicos.forEach((m) => {
      const opt = document.createElement("option");
      opt.value = m;
      opt.textContent = new Date(ano, m, 1).toLocaleString("pt-BR", {
        month: "long",
      });
      selectMes.appendChild(opt);
    });

    // seleciona automaticamente o mês mais recente
    selectMes.value = mesesUnicos[0];
  }

  function renderHistorico() {
    const ano = Number(selectTemporada.value);
    const mes = Number(selectMes.value);

    const filtrados = validos
      .filter((j) => {
        const d = parseData(j.data);
        return d.getFullYear() === ano && d.getMonth() === mes;
      })
      .sort((a, b) => parseData(b.data) - parseData(a.data));

    grid.innerHTML = "";

    filtrados.forEach((jogo) => {
      const card = document.createElement("div");
      card.className = "history-card";

      const status = statusEfetivo(jogo);
      const mostraPlacar = temPlacar(jogo);
      // Jogo que não foi finalizado mostra o status ao lado da data
      const sufixo = status === "finalizado" ? "" : ` · ${STATUS_LABEL[status] || ""}`;

      card.innerHTML = `
        <div class="history-card-inner">
          <div class="history-row">
            <span class="history-team left">${escapeHTML(jogo.mandante)}</span>

            <span class="history-score">
              ${mostraPlacar ? escapeHTML(jogo.placarMandante) : "-"}
              x
              ${mostraPlacar ? escapeHTML(jogo.placarVisitante) : "-"}
            </span>

            <span class="history-team right">${escapeHTML(jogo.visitante)}</span>
          </div>

          <div class="history-date">${formatarDataBR(jogo.data)}${sufixo}</div>
        </div>
      `;

      grid.appendChild(card);
    });
  }

  montarFiltroMes();
  renderHistorico();

  selectTemporada.addEventListener("change", () => {
    montarFiltroMes();
    renderHistorico();
  });

  selectMes.addEventListener("change", renderHistorico);
}

// =======================
// ARTILHARIA & ASSISTÊNCIAS
// =======================

function inicializarArtilhariaEAassistencias(atletas) {
  const selectTemporada = document.getElementById("temporadaSelect");
  const tbodyGols = document.getElementById("tbodyGols");
  const tbodyAssist = document.getElementById("tbodyAssistencias");
  const tbodyGoleiros = document.getElementById("tbodyGoleiros");

  if (!selectTemporada || !tbodyGols || !tbodyAssist || !tbodyGoleiros) return;

  // ----- MONTA TEMPORADAS DINAMICAMENTE DO JSON -----
  const temporadasSet = new Set();

  atletas.forEach((a) => {
    if (a.temporadas) {
      Object.keys(a.temporadas).forEach((t) => temporadasSet.add(t));
    }
  });

  const temporadasOrdenadas = [...temporadasSet].sort((a, b) => b - a);

  selectTemporada.innerHTML = "";
  temporadasOrdenadas.forEach((t) => {
    const opt = document.createElement("option");
    opt.value = t;
    opt.textContent = t;
    selectTemporada.appendChild(opt);
  });

  selectTemporada.value = temporadasOrdenadas[0];

  // ----------------------------
  // RENDERIZA AS TABELAS
  // ----------------------------
  function renderTabelas() {
    const temporada = selectTemporada.value;

    tbodyGols.innerHTML = "";
    tbodyAssist.innerHTML = "";
    tbodyGoleiros.innerHTML = "";

    const listaGols = [];
    const listaAssist = [];
    const listaGoleiros = [];

    atletas.forEach((a) => {
      const stats = a.temporadas?.[temporada];
      if (!stats) return;

      listaGols.push({ ...a, valor: stats.gols, jogos: stats.jogos || 0 });
      listaAssist.push({
        ...a,
        valor: stats.assistencias,
        jogos: stats.jogos || 0,
      });

      if (
        a.posicao?.toLowerCase().includes("goleiro") &&
        stats.golsSofridos != null &&
        !listaGoleiros.some((g) => g.nome === a.nome)
      ) {
        listaGoleiros.push({
          ...a,
          valor: stats.golsSofridos,
          assistencias: stats.assistencias ?? 0,
          jogos: stats.jogos || 0,
        });
      }
    });

    listaGols.sort((a, b) => b.valor - a.valor);
    listaAssist.sort((a, b) => b.valor - a.valor);
    listaGoleiros.sort((a, b) => a.valor - b.valor);

    renderLista(listaGols, tbodyGols);
    renderLista(listaAssist, tbodyAssist);
    renderLista(listaGoleiros, tbodyGoleiros);

    ativarLazyFade(tbodyGols);
    ativarLazyFade(tbodyAssist);
    ativarLazyFade(tbodyGoleiros);
  }

  // ----------------------------
  // RENDERIZA UMA LISTA
  // ----------------------------
  function renderLista(lista, tbody) {
    lista.forEach((a, idx) => {
      const medalha =
        idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : "";

      const tr = document.createElement("tr");

      // Coluna extra de assistências para goleiros
      const colExtra = tbody.id === "tbodyGoleiros"
        ? `<td>${a.assistencias ?? 0}</td>`
        : "";

      // O flex fica numa <div> DENTRO do <td>. Aplicar display:flex no próprio
      // <td> tira a célula do layout de tabela e quebra as bordas das linhas.
      tr.innerHTML = `
        <td>
          <div class="atleta-col">
            <img class="atleta-avatar" src="${escapeHTML(a.foto)}" alt="${escapeHTML(a.nome)}"
                 onerror="this.style.opacity='0.3'">
            <span>${escapeHTML(a.nome)}</span>
          </div>
        </td>
        <td>${escapeHTML(a.valor)} ${medalha}</td>
        ${colExtra}
        <td>${escapeHTML(a.jogos || 0)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  selectTemporada.addEventListener("change", renderTabelas);
  renderTabelas();
}

// =======================
// CARROSSEL ELENCO
// =======================

function inicializarElencoCarrossel(atletas) {
  const track    = document.getElementById("elencoTrack");
  const viewport = document.querySelector(".elenco-viewport");
  const section  = document.getElementById("elenco");
  const btnPrev  = document.getElementById("elencoPrev");
  const btnNext  = document.getElementById("elencoNext");

  if (!track || !viewport || !atletas?.length) return;

  track.innerHTML = "";

  // ----------------------------
  // MONTA OS CARDS
  // ----------------------------
  atletas.forEach((a) => {
    const card = document.createElement("div");
    card.className = "jogador-card";

    const img = document.createElement("img");
    img.src = a.foto;
    img.alt = a.nome;
    img.draggable = false;
    img.style.opacity    = "0";
    img.style.transition = "opacity 0.45s ease";
    img.addEventListener("load",  () => { img.style.opacity = "1"; });
    img.addEventListener("error", () => { img.style.opacity = "1"; });

    const info = document.createElement("div");
    info.className = "jogador-info";
    info.innerHTML = `
      <strong>${escapeHTML(a.nome)}</strong>
      <span class="jogador-cargo">${escapeHTML(a.posicao || "Atleta")}</span>
      ${a.idade ? `<span class="jogador-idade">${escapeHTML(a.idade)} anos</span>` : ""}
    `;

    card.appendChild(img);
    card.appendChild(info);
    track.appendChild(card);
  });

  const cards = Array.from(track.children);
  const total = cards.length;

  let index          = 0;      // card em destaque
  let autoplayTimer  = null;
  let visivel        = false;  // seção está na tela?
  let pausadoPorUser = false;  // usuário assumiu o controle (toque/rolagem/clique)
  let mouseSobre     = false;  // mouse em cima (só aparelhos com hover)
  let retomarTimer   = null;

  // Scroll disparado pelo CÓDIGO (autoplay/botões/clique). Serve só para não
  // confundir esse scroll com o do usuário.
  let programatico      = false;
  let programaticoTimer = null;
  let scrollEndTimer    = null;

  function marcarProgramatico() {
    programatico = true;
    clearTimeout(programaticoTimer);
    programaticoTimer = setTimeout(() => { programatico = false; }, 900);
  }

  // true quando a trilha já está encostada no fim
  function noFimDaTrilha() {
    return viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 4;
  }

  function destacar(i) {
    index = i;
    cards.forEach((c) => c.classList.remove("ativo"));
    cards[i]?.classList.add("ativo");
  }

  // Posição de scroll que centraliza o card i, respeitando os limites da trilha
  function alvoScroll(i) {
    const card = cards[i];
    const max  = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const alvo = card.offsetLeft - viewport.offsetWidth / 2 + card.offsetWidth / 2;
    return Math.max(0, Math.min(alvo, max));
  }

  // ----------------------------
  // ROLA ATÉ UM CARD (autoplay, botões e clique no card)
  // O destaque vai SEMPRE para o card pedido. Os últimos cards não conseguem
  // ir ao centro (a trilha acaba), mas ainda assim são destacados em ordem:
  // ..., Pelézinho, Gabriel, Pantera, e só então volta ao primeiro.
  // ----------------------------
  function scrollParaIndex(i, smooth = true) {
    const alvoIdx = ((i % total) + total) % total;
    if (!cards[alvoIdx]) return;
    marcarProgramatico();
    destacar(alvoIdx);
    viewport.scrollTo({ left: alvoScroll(alvoIdx), top: 0, behavior: smooth ? "smooth" : "auto" });
  }

  // ----------------------------
  // ROLAGEM DO USUÁRIO (dedo, trackpad, barra): apenas SINCRONIZA o destaque
  // com o que está no centro da tela. Não rola nada: quem segura o scroll é o
  // navegador (rolagem nativa + CSS scroll-snap no celular).
  // ----------------------------
  function sincronizarComScroll() {
    if (viewport.scrollLeft <= 2) { destacar(0); return; }
    if (noFimDaTrilha())          { destacar(total - 1); return; }

    const centro = viewport.scrollLeft + viewport.offsetWidth / 2;
    let melhor = 0, melhorDist = Infinity;
    cards.forEach((c, i) => {
      const dist = Math.abs(c.offsetLeft + c.offsetWidth / 2 - centro);
      if (dist < melhorDist) { melhorDist = dist; melhor = i; }
    });
    if (melhor !== index) destacar(melhor);
  }

  // ----------------------------
  // AUTOPLAY INFINITO
  // ----------------------------
  function iniciarAutoplay() {
    if (autoplayTimer || pausadoPorUser || mouseSobre || !visivel) return;
    autoplayTimer = setInterval(() => {
      // card seguinte; depois do último, volta ao primeiro
      scrollParaIndex(index + 1 >= total ? 0 : index + 1, true);
    }, 3200);
  }

  function pararAutoplay() {
    clearInterval(autoplayTimer);
    autoplayTimer = null;
  }

  function pausarPorUsuario() {
    pausadoPorUser = true;
    pararAutoplay();
  }

  // Retoma o autoplay depois que o usuário parar de mexer
  function agendarRetomada(ms) {
    clearTimeout(retomarTimer);
    retomarTimer = setTimeout(() => {
      pausadoPorUser = false;
      iniciarAutoplay();
    }, ms);
  }

  // ----------------------------
  // AUTOPLAY SÓ COM A SEÇÃO VISÍVEL
  // ----------------------------
  if ("IntersectionObserver" in window && section) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visivel = entry.isIntersecting;
          if (visivel) iniciarAutoplay();
          else pararAutoplay();
        });
      },
      { threshold: 0.25 }
    );
    io.observe(section);
  } else {
    visivel = true;
    iniciarAutoplay();
  }

  // ----------------------------
  // BOTÕES ‹ ›
  // ----------------------------
  btnNext?.addEventListener("click", (e) => {
    e.preventDefault();
    pausarPorUsuario();
    scrollParaIndex(index + 1, true);
    agendarRetomada(1500);
  });

  btnPrev?.addEventListener("click", (e) => {
    e.preventDefault();
    pausarPorUsuario();
    scrollParaIndex(index - 1, true);
    agendarRetomada(1500);
  });

  // ----------------------------
  // CLIQUE/TOQUE NO CARD
  // ----------------------------
  cards.forEach((card, i) => {
    card.addEventListener("click", () => {
      pausarPorUsuario();
      scrollParaIndex(i, true);
      agendarRetomada(1500);
    });
  });

  // ----------------------------
  // EVENTO DE SCROLL
  // ----------------------------
  viewport.addEventListener("scroll", () => {
    // Scroll vindo do código: só renova a janela de "programático"
    if (programatico) {
      marcarProgramatico();
      clearTimeout(scrollEndTimer);
      scrollEndTimer = setTimeout(() => { programatico = false; }, 180);
      return;
    }

    // Scroll do usuário: pausa o autoplay e mantém o destaque em dia
    pausarPorUsuario();
    clearTimeout(scrollEndTimer);
    scrollEndTimer = setTimeout(sincronizarComScroll, 100);
    agendarRetomada(1500);
  }, { passive: true });

  // ----------------------------
  // TOQUE: rolagem 100% nativa (livre, para os dois lados). O JS só pausa o
  // autoplay e devolve o controle ao usuário. Sem swipe próprio.
  // ----------------------------
  viewport.addEventListener("touchstart", () => {
    pausarPorUsuario();
    clearTimeout(retomarTimer);
    // o dedo assumiu: qualquer rolagem em andamento passa a ser do usuário
    programatico = false;
    clearTimeout(programaticoTimer);
    clearTimeout(scrollEndTimer);
  }, { passive: true });

  viewport.addEventListener("touchend",    () => agendarRetomada(1500), { passive: true });
  viewport.addEventListener("touchcancel", () => agendarRetomada(1500), { passive: true });

  // Hover só em aparelhos com mouse (no toque o mouseenter "emulado" travava o autoplay)
  if (window.matchMedia("(hover: hover)").matches) {
    viewport.addEventListener("mouseenter", () => { mouseSobre = true; pararAutoplay(); });
    viewport.addEventListener("mouseleave", () => { mouseSobre = false; iniciarAutoplay(); });
  }

  // ----------------------------
  // INIT
  // ----------------------------
  requestAnimationFrame(() => {
    scrollParaIndex(0, false);
    const rect = section?.getBoundingClientRect();
    if (rect && rect.top < window.innerHeight * 0.75) {
      visivel = true;
      iniciarAutoplay();
    }
  });
}

// =======================
// LAZY LOAD + FADE-IN GLOBAL (ROBUSTO)
// =======================

function ativarLazyFade(contexto = document) {
  const imagens = contexto.querySelectorAll("img[data-src]");

  if (!("IntersectionObserver" in window)) {
    imagens.forEach((img) => {
      img.src = img.dataset.src;
      img.classList.add("carregado");
    });
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const img = entry.target;

        if (!img.src) {
          img.src = img.dataset.src;
        }

        if (img.complete) {
          img.classList.add("carregado");
        } else {
          img.onload = () => img.classList.add("carregado");
        }

        obs.unobserve(img);
      });
    },
    { threshold: 0.15 }
  );

  imagens.forEach((img) => observer.observe(img));
}

// =======================
// MODO LOW PERFORMANCE AUTOMÁTICO
// =======================

function ativarLowPerformanceAuto() {
  const memoria = navigator.deviceMemory || 8;
  const nucleos = navigator.hardwareConcurrency || 8;
  const reduzMovimento = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // Limites antigos (<= 4) pegavam boa parte dos celulares e notebooks comuns.
  // Agora só aparelhos realmente limitados (<= 2) ou quem pediu menos movimento.
  const ativar = reduzMovimento || memoria <= 2 || nucleos <= 2;

  if (ativar) {
    document.body.classList.add("low-performance");
    console.warn("Modo LOW PERFORMANCE ativado automaticamente");
  }
}

document.addEventListener("DOMContentLoaded", ativarLowPerformanceAuto);

// =======================
// GALERIA – ESCOLHE O MODO POR LARGURA
//   ≤ 768px  → carrossel de ROLAGEM NATIVA (scroll-snap): melhor experiência no
//              celular/iOS, sem depender de posicionamento 3D calculado por JS
//   > 768px  → carrossel 3D
// Reinicia sozinho ao girar o aparelho / mudar de largura.
// =======================

// registra ouvintes para poder removê-los todos de uma vez (reinicialização limpa)
function criarListeners() {
  const regs = [];
  return {
    on(alvo, tipo, fn, opcoes) {
      alvo.addEventListener(tipo, fn, opcoes);
      regs.push([alvo, tipo, fn, opcoes]);
    },
    off() {
      regs.forEach(([a, t, f, o]) => a.removeEventListener(t, f, o));
      regs.length = 0;
    },
  };
}

// executa uma etapa sem deixar que um erro derrube o resto da página
function executarSeguro(nome, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[Spurs] falha em ${nome}:`, err);
    if (window.__logSpurs) window.__logSpurs(`FALHA em ${nome}: ${err && err.message}`);
  }
}

let galeriaTeardown = null;
let galeriaMQ = null;
let galeriaMQHandler = null;

function iniciarGaleria(galeria) {
  const container = document.getElementById("galeria3d");
  if (!container || !galeria?.length) return;

  // chamada repetida (ex.: dados atualizados): remove o ouvinte anterior
  if (galeriaMQ && galeriaMQHandler) {
    if (galeriaMQ.removeEventListener) galeriaMQ.removeEventListener("change", galeriaMQHandler);
    else if (galeriaMQ.removeListener) galeriaMQ.removeListener(galeriaMQHandler);
  }

  const mq = window.matchMedia("(max-width: 768px)");

  const montar = () => {
    try { if (galeriaTeardown) galeriaTeardown(); } catch (_) {}
    galeriaTeardown = null;
    executarSeguro("galeria", () => {
      galeriaTeardown = mq.matches ? iniciarGaleriaMobile(galeria) : iniciarGaleria3D(galeria);
    });
  };

  montar();
  galeriaMQ = mq;
  galeriaMQHandler = montar;
  if (mq.addEventListener) mq.addEventListener("change", montar);
  else if (mq.addListener) mq.addListener(montar);
}

// =======================
// GALERIA MOBILE – ROLAGEM NATIVA (dedo livre, para os dois lados)
// =======================

function iniciarGaleriaMobile(galeria) {
  const container = document.getElementById("galeria3d");
  const stage     = document.querySelector(".galeria-stage");
  if (!container || !galeria?.length) return null;

  const L = criarListeners();

  // limpa qualquer resto do modo 3D
  container.innerHTML = "";
  container.removeAttribute("style");
  container.className = "galeria-modo-mobile";
  if (stage) stage.classList.add("galeria-stage--mobile");

  const scroller = document.createElement("div");
  scroller.className = "galeria-scroller";
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", "Galeria de fotos");
  scroller.tabIndex = 0;

  const itens = galeria.map((dado) => {
    const item = document.createElement("div");
    item.className = "galeria-item";

    const img = document.createElement("img");
    img.alt = dado.alt || "";
    img.draggable = false;
    img.decoding = "async";

    // classifica retrato/paisagem para a borda azul abraçar a foto
    const aoCarregar = () => {
      img.classList.add(img.naturalWidth >= img.naturalHeight ? "paisagem" : "retrato");
      img.classList.add("carregada");
    };
    img.addEventListener("load", aoCarregar);
    img.addEventListener("error", () => img.classList.add("carregada"));
    img.src = dado.imagem;
    if (img.complete && img.naturalWidth) aoCarregar();   // veio do cache

    item.appendChild(img);
    scroller.appendChild(item);
    return item;
  });

  container.appendChild(scroller);

  const total = itens.length;
  let index          = 0;
  let autoplay       = null;
  let visivel        = false;
  let pausadoPorUser = false;
  let retomarTimer   = null;
  let rafId          = null;
  let io             = null;

  // rolagem feita pelo código (autoplay/teclado) x rolagem do usuário
  let programatico      = false;
  let programaticoTimer = null;
  let scrollEndTimer    = null;

  function marcarProgramatico() {
    programatico = true;
    clearTimeout(programaticoTimer);
    programaticoTimer = setTimeout(() => { programatico = false; }, 900);
  }

  function alvoScroll(i) {
    const it  = itens[i];
    const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const alvo = it.offsetLeft - scroller.clientWidth / 2 + it.offsetWidth / 2;
    return Math.max(0, Math.min(alvo, max));
  }

  // escala/opacidade pelo afastamento do centro + descobre o item central
  function atualizarEfeito() {
    const centro = scroller.scrollLeft + scroller.clientWidth / 2;
    let melhor = 0, melhorDist = Infinity;

    itens.forEach((it, i) => {
      const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - centro);
      if (d < melhorDist) { melhorDist = d; melhor = i; }
      const n = Math.min(1, d / Math.max(1, it.offsetWidth * 0.9));
      it.style.transform = `scale(${(1 - 0.14 * n).toFixed(3)})`;
      it.style.opacity   = (1 - 0.5 * n).toFixed(3);
    });

    index = melhor;
    itens.forEach((it, i) => it.classList.toggle("active", i === melhor));
  }

  function agendarEfeito() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => { rafId = null; atualizarEfeito(); });
  }

  function irPara(i) {
    const alvoIdx = ((i % total) + total) % total;
    marcarProgramatico();
    try {
      scroller.scrollTo({ left: alvoScroll(alvoIdx), top: 0, behavior: "smooth" });
    } catch (_) {
      scroller.scrollLeft = alvoScroll(alvoIdx);
    }
  }

  // ----- autoplay -----
  function iniciarAutoplay() {
    if (autoplay || pausadoPorUser || !visivel) return;
    autoplay = setInterval(() => irPara(index + 1 >= total ? 0 : index + 1), 3500);
  }

  function pararAutoplay() {
    clearInterval(autoplay);
    autoplay = null;
  }

  function pausarPorUsuario() {
    pausadoPorUser = true;
    pararAutoplay();
  }

  function agendarRetomada(ms) {
    clearTimeout(retomarTimer);
    retomarTimer = setTimeout(() => { pausadoPorUser = false; iniciarAutoplay(); }, ms);
  }

  try {
    if ("IntersectionObserver" in window && stage) {
      io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          visivel = e.isIntersecting;
          if (visivel) iniciarAutoplay(); else pararAutoplay();
        });
      }, { threshold: 0.3 });
      io.observe(stage);
    } else {
      visivel = true;
      iniciarAutoplay();
    }
  } catch (_) {
    visivel = true;
    iniciarAutoplay();
  }

  // ----- rolagem -----
  L.on(scroller, "scroll", () => {
    agendarEfeito();

    if (programatico) {                 // veio do código: só renova a janela
      marcarProgramatico();
      clearTimeout(scrollEndTimer);
      scrollEndTimer = setTimeout(() => { programatico = false; }, 180);
      return;
    }
    pausarPorUsuario();                 // veio do dedo/trackpad
    agendarRetomada(1500);
  }, { passive: true });

  L.on(scroller, "touchstart", () => {
    pausarPorUsuario();
    clearTimeout(retomarTimer);
    programatico = false;               // o dedo assume o controle
    clearTimeout(programaticoTimer);
    clearTimeout(scrollEndTimer);
  }, { passive: true });
  L.on(scroller, "touchend",    () => agendarRetomada(1500), { passive: true });
  L.on(scroller, "touchcancel", () => agendarRetomada(1500), { passive: true });

  // teclado (acessibilidade)
  L.on(scroller, "keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); pausarPorUsuario(); irPara(index + 1); agendarRetomada(1500); }
    if (e.key === "ArrowLeft")  { e.preventDefault(); pausarPorUsuario(); irPara(index - 1); agendarRetomada(1500); }
  });

  L.on(window, "resize", agendarEfeito);
  L.on(window, "orientationchange", () => setTimeout(atualizarEfeito, 250));

  atualizarEfeito();
  requestAnimationFrame(() => {
    atualizarEfeito();
    const rect = stage && stage.getBoundingClientRect();
    if (rect && rect.top < window.innerHeight * 0.7) { visivel = true; iniciarAutoplay(); }
  });

  return function teardown() {
    pararAutoplay();
    clearTimeout(retomarTimer);
    clearTimeout(programaticoTimer);
    clearTimeout(scrollEndTimer);
    if (rafId) cancelAnimationFrame(rafId);
    if (io) io.disconnect();
    L.off();
    if (stage) stage.classList.remove("galeria-stage--mobile");
  };
}

// =======================
// GALERIA 3D (tablet/desktop) – ARRASTE LIVRE (dedo/mouse) + AUTOPLAY POR SEÇÃO
// =======================

function iniciarGaleria3D(galeria) {
  const container = document.getElementById("galeria3d");
  const stage     = document.querySelector(".galeria-stage");
  if (!container || !galeria?.length) return null;

  const L = criarListeners();
  let io = null, ro = null, retryTimer = null;

  container.innerHTML = "";
  container.removeAttribute("style");          // limpa resto do modo mobile
  container.className = "galeria-modo-3d";
  if (stage) stage.classList.remove("galeria-stage--mobile");
  container.style.position          = "relative";
  container.style.width             = "100%";
  container.style.height            = "100%";
  container.style.perspective       = "1200px";
  container.style.perspectiveOrigin = "50% 50%";
  // vertical = rolagem da página (navegador); horizontal = arrastar o carrossel (JS)
  container.style.touchAction       = "pan-y";
  container.style.userSelect        = "none";
  container.style.webkitUserSelect  = "none";

  const total = galeria.length;

  // pos = posição CONTÍNUA do carrossel (0, 1, 2… ou fracionária durante o arraste).
  // Cada slide calcula sua posição 3D a partir de (i - pos), então ele acompanha
  // o dedo em tempo real e dá a volta nos dois sentidos.
  let pos       = 0;
  let autoplay  = null;
  let visivel   = false;
  let animId    = null;
  let retomarTimer = null;
  let mouseSobre   = false;

  // ----------------------------
  // DIMENSÕES RESPONSIVAS — lidas a cada render
  // ----------------------------
  function getDims() {
    const w = container.offsetWidth;

    if (w <= 480) {                      // celular
      return { slotW: Math.round(w * 0.78), slotH: Math.round(w * 0.78 * 1.25),
               espacoX: Math.round(w * 0.82), rotateY: 18, translateZ: 40, mostrarAte: 1 };
    }
    if (w <= 768) {                      // tablet
      return { slotW: Math.round(w * 0.55), slotH: Math.round(w * 0.55 * 1.3),
               espacoX: Math.round(w * 0.52), rotateY: 22, translateZ: 60, mostrarAte: 1 };
    }
    return { slotW: 380, slotH: 480, espacoX: 240, rotateY: 28, translateZ: 80, mostrarAte: 2 };
  }

  // ----------------------------
  // CRIA SLIDES
  // ----------------------------
  galeria.forEach((item) => {
    const slide = document.createElement("div");
    slide.className = "galeria-slide";
    slide.style.position        = "absolute";
    slide.style.top             = "50%";
    slide.style.left            = "50%";
    slide.style.transformOrigin = "center center";
    slide.style.willChange      = "transform, opacity";
    slide.style.transition      = "none";      // o movimento é animado pelo JS (frame a frame)
    slide.style.cursor          = "pointer";

    slide.innerHTML = `
      <div class="galeria-card" style="
        width:100%; height:100%;
        display:flex; align-items:center; justify-content:center;
        background:transparent; border:none; overflow:visible;
      ">
        <img alt="${escapeHTML(item.alt || "")}" draggable="false" style="
          display:block; max-width:100%; max-height:100%;
          width:auto; height:auto; object-fit:contain;
          border-radius:14px; border:2px solid #2499C7;
          opacity:0; transition:opacity 0.4s ease;
          pointer-events:none; -webkit-user-drag:none;
        ">
      </div>
    `;

    const img = slide.querySelector("img");
    img.addEventListener("load", () => {
      const ratio = img.naturalWidth / img.naturalHeight;
      img.style.width  = ratio >= 1 ? "100%" : "auto";
      img.style.height = ratio >= 1 ? "auto"  : "100%";
      img.style.opacity = "1";
    });
    img.src = item.imagem;

    container.appendChild(slide);
  });

  const slides = [...container.children];

  // distância circular (menor caminho) entre o slide i e a posição p
  function offsetCircular(i, p) {
    let o = (i - p) % total;
    if (o >  total / 2) o -= total;
    if (o < -total / 2) o += total;
    return o;
  }

  // ----------------------------
  // RENDER — aplica a posição 3D de cada slide para o valor atual de pos.
  // Tudo é contínuo (sem degraus), então o arraste e a animação ficam suaves.
  // ----------------------------
  function render() {
    const { slotW, slotH, espacoX, rotateY, translateZ, mostrarAte } = getDims();
    const ativo = ((Math.round(pos) % total) + total) % total;

    slides.forEach((slide, i) => {
      const offset = offsetCircular(i, pos);
      const abs    = Math.abs(offset);

      const tZ   = abs <= 1 ? translateZ + (-55 - translateZ) * abs : -55 * abs;
      const esc  = abs <= 1 ? 1 - 0.24 * abs : 0.80 - 0.04 * abs;
      const opaB = abs <= 1 ? 1 - 0.58 * abs : 0.50 - 0.08 * abs;
      // além do alcance visível, some suavemente em 1 posição
      const fade = abs <= mostrarAte ? 1 : Math.max(0, 1 - (abs - mostrarAte));
      const opa  = Math.max(0, opaB) * fade;

      slide.style.width         = `${slotW}px`;
      slide.style.height        = `${slotH}px`;
      slide.style.opacity       = String(opa);
      slide.style.zIndex        = String(Math.max(0, 10 - Math.round(abs)));
      slide.style.pointerEvents = opa > 0.05 ? "auto" : "none";
      slide.style.transform     = `
        translate(-50%, -50%)
        translateX(${offset * espacoX}px)
        translateZ(${tZ}px)
        rotateY(${offset * -rotateY}deg)
        scale(${esc})
      `;
      slide.classList.toggle("active", i === ativo);
    });
  }

  // ----------------------------
  // ANIMAÇÃO até uma posição-alvo (ease-out)
  // ----------------------------
  function duracaoPadrao() {
    return document.body.classList.contains("low-performance") ? 0 : 520;
  }

  function animarPara(alvo, duracao = duracaoPadrao()) {
    cancelAnimationFrame(animId);
    const inicio = pos;
    const delta  = alvo - inicio;

    if (!delta || !duracao) { pos = alvo; render(); return; }

    const t0 = performance.now();
    const passo = () => {
      const t = Math.min(1, (performance.now() - t0) / duracao);
      pos = inicio + delta * (1 - Math.pow(1 - t, 3));
      render();
      if (t < 1) animId = requestAnimationFrame(passo);
    };
    animId = requestAnimationFrame(passo);
  }

  function avancar(passos) {
    animarPara(Math.round(pos) + passos);
  }

  function irPara(i) {
    const base = Math.round(pos);
    animarPara(base + offsetCircular(i, base));
  }

  // ----------------------------
  // AUTOPLAY (só com a seção visível)
  // ----------------------------
  function iniciarAutoplay() {
    if (autoplay || !visivel || mouseSobre) return;
    autoplay = setInterval(() => avancar(1), 3500);
  }

  function pararAutoplay() {
    clearInterval(autoplay);
    autoplay = null;
  }

  function agendarRetomada(ms) {
    clearTimeout(retomarTimer);
    retomarTimer = setTimeout(iniciarAutoplay, ms);
  }

  try {
    if ("IntersectionObserver" in window && stage) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            visivel = entry.isIntersecting;
            visivel ? iniciarAutoplay() : pararAutoplay();
          });
        },
        { threshold: 0.3 }
      );
      io.observe(stage);
    } else {
      visivel = true;
      iniciarAutoplay();
    }
  } catch (_) {
    visivel = true;
    iniciarAutoplay();
  }

  // Hover só em aparelhos com mouse
  try {
    if (window.matchMedia("(hover: hover)").matches) {
      L.on(container, "mouseenter", () => { mouseSobre = true; pararAutoplay(); });
      L.on(container, "mouseleave", () => { mouseSobre = false; iniciarAutoplay(); });
    }
  } catch (_) {}

  // ----------------------------
  // ARRASTE COM O DEDO / MOUSE (Pointer Events)
  // O carrossel segue o dedo; ao soltar, continua pela inércia e assenta no
  // slide mais próximo. Funciona para frente e para trás, sem limite (circular).
  // ----------------------------
  let pressionado  = false;
  let arrastando   = false;
  let houveArraste = false;
  let ptrId        = null;
  let inicioX      = 0;
  let posInicio    = 0;
  let amostras     = [];

  L.on(container, "pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pressionado  = true;
    arrastando   = false;
    houveArraste = false;
    ptrId        = e.pointerId;
    inicioX      = e.clientX;
    posInicio    = pos;
    amostras     = [{ t: performance.now(), p: pos }];
    cancelAnimationFrame(animId);        // o dedo "segura" o carrossel
    pararAutoplay();
    clearTimeout(retomarTimer);
  });

  L.on(container, "pointermove", (e) => {
    if (!pressionado || e.pointerId !== ptrId) return;
    const dx = e.clientX - inicioX;

    if (!arrastando) {
      if (Math.abs(dx) < 6) return;      // tolerância: toque simples não vira arraste
      arrastando = houveArraste = true;
      try { container.setPointerCapture(ptrId); } catch (_) {}
      container.classList.add("arrastando");
    }

    pos = posInicio - dx / getDims().espacoX;   // dedo para a esquerda = próximo slide
    amostras.push({ t: performance.now(), p: pos });
    if (amostras.length > 8) amostras.shift();
    render();
  });

  function soltar(e) {
    if (!pressionado || (e && e.pointerId !== ptrId)) return;
    pressionado = false;
    const eraArraste = arrastando;
    arrastando = false;
    container.classList.remove("arrastando");
    try { container.releasePointerCapture(ptrId); } catch (_) {}

    let alvo = Math.round(pos);

    if (eraArraste) {
      // inércia: velocidade (slides/ms) das últimas amostras
      const agora = performance.now();
      const ultima = amostras[amostras.length - 1];
      const recentes = amostras.filter((s) => ultima.t - s.t <= 120);
      let v = 0;
      if (agora - ultima.t < 80 && recentes.length > 1) {
        v = (ultima.p - recentes[0].p) / Math.max(1, ultima.t - recentes[0].t);
      }
      const inercia = Math.max(-3, Math.min(3, v * 260));
      alvo = Math.round(pos + inercia);
    }

    const distancia = Math.abs(alvo - pos);
    animarPara(alvo, duracaoPadrao() ? 380 + Math.min(3, distancia) * 110 : 0);
    agendarRetomada(1500);
  }

  L.on(container, "pointerup", soltar);
  L.on(container, "pointercancel", soltar);

  // ----------------------------
  // CLIQUE NO SLIDE (vai até ele) — ignorado se acabou de arrastar
  // ----------------------------
  slides.forEach((slide, i) => {
    slide.addEventListener("click", () => {
      if (houveArraste) { houveArraste = false; return; }
      if (i === ((Math.round(pos) % total) + total) % total) return;
      pararAutoplay();
      irPara(i);
      agendarRetomada(1500);
    });
  });

  // ----------------------------
  // POSICIONAMENTO INICIAL À PROVA DE FALHAS
  // Navegadores embutidos (Instagram, Facebook...) medem o layout tarde e podem
  // atrasar o requestAnimationFrame. Por isso: posiciona AGORA (síncrono), de novo
  // quando o layout assentar e sempre que o tamanho do palco mudar.
  // ----------------------------
  function renderSeguro(tentativas = 0) {
    if (container.offsetWidth > 0 || tentativas >= 30) { render(); return; }
    retryTimer = setTimeout(() => renderSeguro(tentativas + 1), 100);
  }

  let resizeTimer;
  L.on(window, "resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 120);
  });
  L.on(window, "load", () => renderSeguro());
  L.on(window, "pageshow", () => renderSeguro());
  L.on(window, "orientationchange", () => setTimeout(render, 250));

  try {
    if ("ResizeObserver" in window) {
      ro = new ResizeObserver(() => render());
      ro.observe(container);
    }
  } catch (_) {}

  renderSeguro();                       // 1) já, sem esperar frame
  requestAnimationFrame(() => {         // 2) de novo após o primeiro frame
    renderSeguro();
    const rect = stage?.getBoundingClientRect();
    if (rect && rect.top < window.innerHeight * 0.7) {
      visivel = true;
      iniciarAutoplay();
    }
  });

  return function teardown() {
    pararAutoplay();
    clearTimeout(retomarTimer);
    clearTimeout(resizeTimer);
    clearTimeout(retryTimer);
    cancelAnimationFrame(animId);
    if (io) io.disconnect();
    if (ro) ro.disconnect();
    L.off();
  };
}

// Diagnóstico para celular: abra o site com ?debug no final do endereço
// (ex.: https://seu-site/index.html?debug) e um painel mostra erros de JavaScript,
// o tamanho da tela e o modo da galeria. Útil para testar no iPhone/Instagram.
function ativarDiagnostico() {
  if (!/[?&]debug\b/.test(location.search)) return;

  const box = document.createElement("pre");
  box.style.cssText =
    "position:fixed;left:0;right:0;bottom:0;max-height:38vh;overflow:auto;margin:0;" +
    "padding:8px 10px;background:rgba(0,0,0,.88);color:#8be9fd;font:11px/1.35 monospace;" +
    "white-space:pre-wrap;z-index:99999;";
  const log = (msg) => { box.textContent += msg + "\n"; box.scrollTop = box.scrollHeight; };
  window.__logSpurs = log;

  log("UA: " + navigator.userAgent);
  log("tela: " + innerWidth + "x" + innerHeight + " dpr=" + devicePixelRatio);
  window.addEventListener("error", (e) =>
    log("ERRO: " + e.message + " @" + String(e.filename || "").split("/").pop() + ":" + e.lineno));
  window.addEventListener("unhandledrejection", (e) =>
    log("PROMISE: " + ((e.reason && e.reason.message) || e.reason)));

  document.body.appendChild(box);
  setTimeout(() => {
    const c = document.getElementById("galeria3d");
    log("galeria: modo=" + (c && c.className) + " largura=" + (c && c.offsetWidth) +
        " itens=" + (c && c.querySelectorAll(".galeria-slide,.galeria-item").length));
  }, 2500);
}

// =======================
// INICIALIZAÇÃO GERAL
// =======================

document.addEventListener("DOMContentLoaded", () => {
  ativarDiagnostico();
  executarSeguro("menu", setupNavToggle);
  executarSeguro("rolagem suave", setupSmoothScroll);
  carregarDadosExternos();
});
