(() => {
  const STORAGE_KEY = "duo_players_v1";
  const WIN_SCORE = 25;

  const state = {
    players: {
      1: { name: "", gender: "f" },
      2: { name: "", gender: "m" }
    },
    selectedCatId: null,
    deck: {
      cards: [],
      index: 0
    },
    tod: {
      scores: { 1: 0, 2: 0 },
      turn: 1,
      usedTruths: new Set(),
      usedDares: new Set()
    },
    timers: {
      deck: { interval: null, initial: 0, remaining: 0, running: false },
      tod: { interval: null, initial: 0, remaining: 0, running: false }
    }
  };

  const $ = (id) => document.getElementById(id);

  function showView(viewId) {
    stopAllTimers();
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    $(viewId).classList.add("active");
  }

  function loadPlayers() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && saved[1] && saved[2]) {
        state.players = saved;
        $("p1-name").value = saved[1].name || "";
        $("p2-name").value = saved[2].name || "";
        syncGenderButtons(1, saved[1].gender || "f");
        syncGenderButtons(2, saved[2].gender || "m");
      }
    } catch (_) {}
  }

  function savePlayers() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.players));
  }

  function syncGenderButtons(playerNum, gender) {
    const group = document.querySelector(`.gender-group[data-player="${playerNum}"]`);
    if (!group) return;
    group.querySelectorAll(".gender-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.gender === gender);
    });
  }

  function getCategory(catId) {
    return window.DUO_DATA.categories.find((c) => c.id === catId);
  }

  function applyCategoryTheme(cat) {
    document.documentElement.style.setProperty("--accent-cat", cat.color);
    const darkText = cat.textDark !== false;
    const tagBg = cat.color;
    const tagColor = darkText ? "#18181B" : "#FAF7F2";

    document.querySelectorAll(".pill-tag, .card-mini-tag").forEach((el) => {
      el.style.backgroundColor = tagBg;
      el.style.color = tagColor;
    });
  }

  // Reemplaza placeholders dinámicos {p1}, {p2}, {actor}, {target}, y concordancias {a/o}
  function formatPrompt(rawText, actorNum = 1) {
    const targetNum = actorNum === 1 ? 2 : 1;
    const actor = state.players[actorNum];
    const target = state.players[targetNum];

    const endActor = actor.gender === "f" ? "a" : actor.gender === "m" ? "o" : "e";
    const endTarget = target.gender === "f" ? "a" : target.gender === "m" ? "o" : "e";
    const artActor = actor.gender === "f" ? "la" : actor.gender === "m" ? "el" : "le";
    const artTarget = target.gender === "f" ? "la" : target.gender === "m" ? "el" : "le";

    return rawText
      .replace(/\{p1\}/g, state.players[1].name)
      .replace(/\{p2\}/g, state.players[2].name)
      .replace(/\{actor\}/g, actor.name)
      .replace(/\{target\}/g, target.name)
      .replace(/\{actor_ao\}/g, endActor)
      .replace(/\{target_ao\}/g, endTarget)
      .replace(/\{actor_el_la\}/g, artActor)
      .replace(/\{target_el_la\}/g, artTarget);
  }

  // Detecta segundos o minutos en el texto para habilitar el cronómetro automático
  function extractSeconds(text) {
    const secMatch = text.match(/(\d+)\s*segundos?/i);
    if (secMatch) return parseInt(secMatch[1], 10);
    const minMatch = text.match(/(\d+)\s*minutos?/i);
    if (minMatch) return parseInt(minMatch[1], 10) * 60;
    return 0;
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function setupTimer(mode, seconds) {
    stopTimer(mode);
    const box = $(`${mode}-timer-box`);
    const display = $(`${mode}-timer-display`);
    const toggleBtn = $(`${mode}-timer-toggle`);

    if (!seconds || seconds <= 0) {
      box.classList.add("hidden");
      return;
    }

    state.timers[mode].initial = seconds;
    state.timers[mode].remaining = seconds;
    state.timers[mode].running = false;
    display.textContent = formatTime(seconds);
    toggleBtn.textContent = "Iniciar";
    box.classList.remove("hidden");
  }

  function toggleTimer(mode) {
    const t = state.timers[mode];
    const display = $(`${mode}-timer-display`);
    const toggleBtn = $(`${mode}-timer-toggle`);

    if (t.running) {
      clearInterval(t.interval);
      t.running = false;
      toggleBtn.textContent = "Seguir";
      return;
    }

    if (t.remaining <= 0) {
      t.remaining = t.initial;
    }

    t.running = true;
    toggleBtn.textContent = "Pausar";
    t.interval = setInterval(() => {
      t.remaining -= 1;
      display.textContent = formatTime(Math.max(0, t.remaining));
      if (t.remaining <= 0) {
        clearInterval(t.interval);
        t.running = false;
        toggleBtn.textContent = "Listo";
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      }
    }, 1000);
  }

  function resetTimer(mode) {
    const t = state.timers[mode];
    stopTimer(mode);
    t.remaining = t.initial;
    $(`${mode}-timer-display`).textContent = formatTime(t.initial);
    $(`${mode}-timer-toggle`).textContent = "Iniciar";
  }

  function stopTimer(mode) {
    const t = state.timers[mode];
    if (t.interval) clearInterval(t.interval);
    t.running = false;
  }

  function stopAllTimers() {
    stopTimer("deck");
    stopTimer("tod");
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function renderCategories() {
    const list = $("categories-list");
    list.innerHTML = "";
    window.DUO_DATA.categories.forEach((cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cat-card";
      btn.style.backgroundColor = cat.color;
      btn.style.color = cat.textDark === false ? "#FAF7F2" : "#18181B";
      btn.innerHTML = `
        <div class="cat-card-info">
          <h4>${cat.title}</h4>
          <p>${cat.description}</p>
        </div>
        <span class="cat-arrow">→</span>
      `;
      btn.addEventListener("click", () => openModeModal(cat.id));
      list.appendChild(btn);
    });
  }

  function openModeModal(catId) {
    state.selectedCatId = catId;
    const cat = getCategory(catId);
    applyCategoryTheme(cat);
    $("modal-cat-pill").textContent = `${cat.deck.length} cartas`;
    $("modal-cat-title").textContent = cat.title;
    $("modal-cat-desc").textContent = cat.description;
    $("mode-modal").classList.remove("hidden");
  }

  function closeModeModal() {
    $("mode-modal").classList.add("hidden");
  }

  // MODO MAZO DE CARTAS
  function startDeckMode() {
    closeModeModal();
    const cat = getCategory(state.selectedCatId);
    applyCategoryTheme(cat);

    // En Picante mantenemos orden progresivo al inicio; en el resto mezclamos
    state.deck.cards = cat.keepInitialOrder ? [...cat.deck] : shuffleArray(cat.deck);
    state.deck.index = 0;

    $("deck-category-label").textContent = cat.title;
    renderCurrentDeckCard();
    showView("view-deck");
  }

  function renderCurrentDeckCard() {
    const total = state.deck.cards.length;
    const raw = state.deck.cards[state.deck.index];
    const actorTurn = (state.deck.index % 2) + 1;
    const text = formatPrompt(raw, actorTurn);

    $("deck-counter").textContent = `${state.deck.index + 1} / ${total}`;
    $("card-badge").textContent = `Carta #${state.deck.index + 1}`;
    $("card-text").textContent = text;
    setupTimer("deck", extractSeconds(text));
  }

  // MODO VERDAD O RETO (META 25)
  function startTodMode() {
    closeModeModal();
    const cat = getCategory(state.selectedCatId);
    applyCategoryTheme(cat);

    state.tod.scores = { 1: 0, 2: 0 };
    state.tod.turn = 1;
    state.tod.usedTruths.clear();
    state.tod.usedDares.clear();

    $("tod-category-label").textContent = cat.title;
    $("score-name-1").textContent = state.players[1].name;
    $("score-name-2").textContent = state.players[2].name;

    updateScoreboard();
    showTodChoice();
    showView("view-tod");
  }

  function updateScoreboard() {
    [1, 2].forEach((num) => {
      const pts = state.tod.scores[num];
      $(`score-val-${num}`).textContent = `${pts}/${WIN_SCORE}`;
      const pct = Math.min(100, (pts / WIN_SCORE) * 100);
      $(`score-bar-${num}`).style.width = `${pct}%`;
      $(`score-box-${num}`).classList.toggle("active-turn", state.tod.turn === num);
    });
  }

  function showTodChoice() {
    stopTimer("tod");
    $("tod-turn-name").textContent = state.players[state.tod.turn].name;
    $("tod-prompt-panel").classList.add("hidden");
    $("tod-choice-panel").classList.remove("hidden");
    updateScoreboard();
  }

  function pickTodItem(type) {
    const cat = getCategory(state.selectedCatId);
    const pool = type === "truth" ? cat.truths : cat.dares;
    const usedSet = type === "truth" ? state.tod.usedTruths : state.tod.usedDares;

    if (usedSet.size >= pool.length) usedSet.clear();

    let idx;
    do {
      idx = Math.floor(Math.random() * pool.length);
    } while (usedSet.has(idx) && usedSet.size < pool.length);

    usedSet.add(idx);

    const formatted = formatPrompt(pool[idx], state.tod.turn);
    $("tod-type-badge").textContent = type === "truth" ? "VERDAD" : "RETO";
    $("tod-player-badge").textContent = state.players[state.tod.turn].name;
    $("tod-prompt-text").textContent = formatted;

    setupTimer("tod", extractSeconds(formatted));

    $("tod-choice-panel").classList.add("hidden");
    $("tod-prompt-panel").classList.remove("hidden");
  }

  function resolveTodTurn(completed) {
    const current = state.tod.turn;
    if (completed) {
      state.tod.scores[current] += 1;
      updateScoreboard();
      if (state.tod.scores[current] >= WIN_SCORE) {
        showWinner(current);
        return;
      }
    }
    state.tod.turn = current === 1 ? 2 : 1;
    showTodChoice();
  }

  function showWinner(winnerNum) {
    $("winner-title").textContent = `¡Ganó ${state.players[winnerNum].name}!`;
    $("final-p1").textContent = `${state.players[1].name}: ${state.tod.scores[1]} pts`;
    $("final-p2").textContent = `${state.players[2].name}: ${state.tod.scores[2]} pts`;
    showView("view-winner");
  }

  // Eventos UI
  function bindEvents() {
    document.querySelectorAll(".gender-group").forEach((group) => {
      const pNum = Number(group.dataset.player);
      group.querySelectorAll(".gender-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.players[pNum].gender = btn.dataset.gender;
          syncGenderButtons(pNum, btn.dataset.gender);
        });
      });
    });

    $("players-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const n1 = $("p1-name").value.trim() || "Jugador 1";
      const n2 = $("p2-name").value.trim() || "Jugador 2";
      state.players[1].name = n1;
      state.players[2].name = n2;
      savePlayers();
      $("players-summary").textContent = `${n1} & ${n2}`;
      renderCategories();
      showView("view-categories");
    });

    $("btn-edit-players").addEventListener("click", () => showView("view-setup"));
    $("btn-close-modal").addEventListener("click", closeModeModal);
    $("mode-modal").addEventListener("click", (e) => {
      if (e.target === $("mode-modal")) closeModeModal();
    });

    $("btn-start-deck").addEventListener("click", startDeckMode);
    $("btn-start-tod").addEventListener("click", startTodMode);

    // Navegación Mazo + gesto swipe horizontal
    $("btn-deck-back").addEventListener("click", () => showView("view-categories"));
    $("btn-deck-shuffle").addEventListener("click", () => {
      state.deck.cards = shuffleArray(state.deck.cards);
      state.deck.index = 0;
      renderCurrentDeckCard();
    });

    $("btn-next-card").addEventListener("click", () => {
      state.deck.index = (state.deck.index + 1) % state.deck.cards.length;
      renderCurrentDeckCard();
    });

    $("btn-prev-card").addEventListener("click", () => {
      state.deck.index = (state.deck.index - 1 + state.deck.cards.length) % state.deck.cards.length;
      renderCurrentDeckCard();
    });

    let touchStartX = 0;
    $("swipe-card").addEventListener("touchstart", (e) => {
      touchStartX = e.changedTouches[0].screenX;
    }, { passive: true });

    $("swipe-card").addEventListener("touchend", (e) => {
      const diff = e.changedTouches[0].screenX - touchStartX;
      if (Math.abs(diff) > 45) {
        if (diff < 0) {
          state.deck.index = (state.deck.index + 1) % state.deck.cards.length;
        } else {
          state.deck.index = (state.deck.index - 1 + state.deck.cards.length) % state.deck.cards.length;
        }
        renderCurrentDeckCard();
      }
    }, { passive: true });

    // Verdad o Reto
    $("btn-tod-back").addEventListener("click", () => showView("view-categories"));
    $("btn-tod-reset").addEventListener("click", startTodMode);
    $("btn-choose-truth").addEventListener("click", () => pickTodItem("truth"));
    $("btn-choose-dare").addEventListener("click", () => pickTodItem("dare"));
    $("btn-tod-skip").addEventListener("click", () => resolveTodTurn(false));
    $("btn-tod-complete").addEventListener("click", () => resolveTodTurn(true));

    // Victoria
    $("btn-play-again").addEventListener("click", startTodMode);
    $("btn-winner-categories").addEventListener("click", () => showView("view-categories"));

    // Cronómetros
    $("deck-timer-toggle").addEventListener("click", () => toggleTimer("deck"));
    $("deck-timer-reset").addEventListener("click", () => resetTimer("deck"));
    $("tod-timer-toggle").addEventListener("click", () => toggleTimer("tod"));
    $("tod-timer-reset").addEventListener("click", () => resetTimer("tod"));
  }

  function registerSW() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  loadPlayers();
  bindEvents();
  registerSW();
})();
