import { loadState, saveState, normalizeData, todayKey } from "./storage.js";
import { renderRichText, renderGoal, renderMenu, renderOverview } from "./render.js";

const LONG_PRESS_MS = 550;

let state = loadState();
let currentView = "menu";
let currentTheme = "";
let currentSubTheme = "";
let index = 0;
let contextTarget = null;
let editingCardId = null;
let importMode = "merge";

let shuffleMode = false;
let priorityMode = false;
let reverseMode = false;
let sessionOrderIds = [];
let sessionGood = 0;
let sessionBad = 0;
let sessionWrongIds = new Set();
let isWrongOnlyMode = false;

const els = {
  menuView: document.getElementById("menuView"),
  overviewView: document.getElementById("overviewView"),
  studyView: document.getElementById("studyView"),
  summaryView: document.getElementById("summaryView"),
  menuList: document.getElementById("menuList"),
  menuStatus: document.getElementById("menuStatus"),
  importMergeBtn: document.getElementById("importMergeBtn"),
  importReplaceBtn: document.getElementById("importReplaceBtn"),
  importFileInput: document.getElementById("importFileInput"),
  addThemeBtn: document.getElementById("addThemeBtn"),
  goalText: document.getElementById("goalText"),
  goalFill: document.getElementById("goalFill"),
  setGoalBtn: document.getElementById("setGoalBtn"),
  backFromOverviewBtn: document.getElementById("backFromOverviewBtn"),
  overviewPath: document.getElementById("overviewPath"),
  startStudyBtn: document.getElementById("startStudyBtn"),
  overviewCount: document.getElementById("overviewCount"),
  overviewList: document.getElementById("overviewList"),
  cardFormDetails: document.getElementById("cardFormDetails"),
  cardFormSummary: document.getElementById("cardFormSummary"),
  addForm: document.getElementById("addForm"),
  cardTheme: document.getElementById("cardTheme"),
  cardSubTheme: document.getElementById("cardSubTheme"),
  frontInput: document.getElementById("frontInput"),
  backInput: document.getElementById("backInput"),
  hintInput: document.getElementById("hintInput"),
  submitCardBtn: document.getElementById("submitCardBtn"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),
  exportClipBtn: document.getElementById("exportClipBtn"),
  exportFileBtn: document.getElementById("exportFileBtn"),
  statusMsg: document.getElementById("statusMsg"),
  backFromStudyBtn: document.getElementById("backFromStudyBtn"),
  menuFromStudyBtn: document.getElementById("menuFromStudyBtn"),
  currentPath: document.getElementById("currentPath"),
  shuffleBtn: document.getElementById("shuffleBtn"),
  priorityBtn: document.getElementById("priorityBtn"),
  reverseBtn: document.getElementById("reverseBtn"),
  hintBtn: document.getElementById("hintBtn"),
  hintBox: document.getElementById("hintBox"),
  counter: document.getElementById("counter"),
  goodCount: document.getElementById("goodCount"),
  badCount: document.getElementById("badCount"),
  resetScoresBtn: document.getElementById("resetScoresBtn"),
  card: document.getElementById("card"),
  frontTag: document.getElementById("frontTag"),
  backTag: document.getElementById("backTag"),
  frontText: document.getElementById("frontText"),
  backText: document.getElementById("backText"),
  prevBtn: document.getElementById("prevBtn"),
  badBtn: document.getElementById("badBtn"),
  goodBtn: document.getElementById("goodBtn"),
  nextBtn: document.getElementById("nextBtn"),
  backFromSummaryBtn: document.getElementById("backFromSummaryBtn"),
  summaryPath: document.getElementById("summaryPath"),
  summaryChart: document.getElementById("summaryChart"),
  summaryPct: document.getElementById("summaryPct"),
  summaryGood: document.getElementById("summaryGood"),
  summaryBad: document.getElementById("summaryBad"),
  retryWrongBtn: document.getElementById("retryWrongBtn"),
  retryAllBtn: document.getElementById("retryAllBtn"),
  summaryOverviewBtn: document.getElementById("summaryOverviewBtn"),
  contextMenu: document.getElementById("contextMenu"),
  ctxEditBtn: document.getElementById("ctxEditBtn"),
  ctxDuplicateBtn: document.getElementById("ctxDuplicateBtn"),
  ctxDeleteBtn: document.getElementById("ctxDeleteBtn")
};

function persist() {
  if (!saveState(state)) {
    els.menuStatus.textContent = "Sauvegarde locale impossible.";
  }
}

function ensureValidSelection() {
  const themes = Object.keys(state.tree);
  if (!themes.length) {
    state.tree = { "Général": [] };
    themes.push("Général");
  }
  if (!state.tree[currentTheme]) currentTheme = themes[0];
  const subs = state.tree[currentTheme] || [];
  if (!subs.includes(currentSubTheme)) currentSubTheme = subs[0] || "";
}

function renameInTree(tree, oldName, newName) {
  const next = {};
  for (const [k, v] of Object.entries(tree)) next[k === oldName ? newName : k] = v;
  return next;
}

function pathLabel() {
  return currentSubTheme ? `${currentTheme} › ${currentSubTheme}` : currentTheme;
}

function subThemeCards() {
  if (!currentSubTheme) return [];
  return state.cards.filter(c => c.theme === currentTheme && c.subTheme === currentSubTheme);
}

function computeSessionOrder() {
  let cards = subThemeCards();
  if (isWrongOnlyMode) cards = cards.filter(c => sessionWrongIds.has(c.id));
  const ids = cards.map(c => c.id);

  if (priorityMode) {
    const byId = new Map(cards.map(c => [c.id, c]));
    ids.sort((a, b) => ((byId.get(b).bad + 1) / (byId.get(b).good + 1)) - ((byId.get(a).bad + 1) / (byId.get(a).good + 1)));
  }

  if (shuffleMode) {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
  }
  sessionOrderIds = ids;
}

function getSessionCards() {
  const byId = new Map(subThemeCards().map(c => [c.id, c]));
  return sessionOrderIds.map(id => byId.get(id)).filter(Boolean);
}

function resetCardForm() {
  editingCardId = null;
  els.cardFormSummary.textContent = "+ Ajouter une carte";
  els.submitCardBtn.textContent = "Ajouter la carte";
  els.cancelEditBtn.classList.add("hidden");
  els.frontInput.value = "";
  els.backInput.value = "";
  els.hintInput.value = "";
  els.cardTheme.value = currentTheme;
  els.cardSubTheme.value = currentSubTheme;
}

function showView(view) {
  currentView = view;
  hideContextMenu();
  ensureValidSelection();
  els.menuView.classList.toggle("hidden", view !== "menu");
  els.overviewView.classList.toggle("hidden", view !== "overview");
  els.studyView.classList.toggle("hidden", view !== "study");
  els.summaryView.classList.toggle("hidden", view !== "summary");

  if (view === "menu") {
    renderMenu(els, state, {
      bindContext: bindContextTriggers,
      onAddSubTheme: theme => {
        const clean = prompt(`Nouveau sous-thème pour "${theme}" :`)?.trim();
        if (!clean) return;
        if (!state.tree[theme].includes(clean)) state.tree[theme].push(clean);
        persist();
        showView("menu");
      },
      onOpenSubTheme: (theme, sub) => {
        currentTheme = theme;
        currentSubTheme = sub;
        resetCardForm();
        showView("overview");
      }
    });
  }
  if (view === "overview") {
    renderOverview(els, subThemeCards(), pathLabel(), Boolean(editingCardId), currentTheme, currentSubTheme, bindContextTriggers);
  }
  if (view === "study") renderStudy();
  if (view === "summary") renderSummary();
}

function startStudy(onlyWrong = false) {
  ensureValidSelection();
  if (!currentSubTheme) {
    els.menuStatus.textContent = "Ajoute ou sélectionne d'abord un sous-thème.";
    showView("menu");
    return;
  }
  isWrongOnlyMode = onlyWrong;
  sessionGood = 0;
  sessionBad = 0;
  sessionWrongIds = new Set();
  index = 0;
  computeSessionOrder();
  showView("study");
}

function openContextMenuAt(x, y, target) {
  contextTarget = target;
  els.ctxEditBtn.textContent = target.type === "card" ? "Modifier" : "Renommer";
  els.ctxDuplicateBtn.classList.toggle("hidden", target.type !== "card");
  const menu = els.contextMenu;
  menu.classList.remove("hidden");
  menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - 190))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - 140))}px`;
}

function hideContextMenu() {
  els.contextMenu.classList.add("hidden");
  contextTarget = null;
}

function bindContextTriggers(el, target) {
  let timer = null;
  let triggeredLongPress = false;

  el.addEventListener("contextmenu", e => {
    e.preventDefault();
    openContextMenuAt(e.clientX, e.clientY, target);
  });

  el.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") return;
    triggeredLongPress = false;
    timer = setTimeout(() => {
      triggeredLongPress = true;
      openContextMenuAt(e.clientX, e.clientY, target);
    }, LONG_PRESS_MS);
  });

  const cancelTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
  el.addEventListener("pointerup", cancelTimer);
  el.addEventListener("pointercancel", cancelTimer);
  el.addEventListener("pointermove", cancelTimer);
  el.addEventListener("click", e => {
    if (triggeredLongPress) {
      e.preventDefault();
      e.stopImmediatePropagation();
      triggeredLongPress = false;
    }
  }, true);
}

document.addEventListener("click", e => {
  if (!els.contextMenu.contains(e.target)) hideContextMenu();
});

function renameEntity(target) {
  if (target.type === "theme") {
    const clean = prompt("Nouveau nom du thème :", target.theme)?.trim();
    if (!clean || clean === target.theme || state.tree[clean]) return;
    state.tree = renameInTree(state.tree, target.theme, clean);
    state.cards.forEach(c => { if (c.theme === target.theme) c.theme = clean; });
    if (currentTheme === target.theme) currentTheme = clean;
    persist();
    showView("menu");
  } else if (target.type === "sub") {
    const clean = prompt("Nouveau nom du sous-thème :", target.subTheme)?.trim();
    const subs = state.tree[target.theme] || [];
    if (!clean || clean === target.subTheme || subs.includes(clean)) return;
    state.tree[target.theme] = subs.map(s => (s === target.subTheme ? clean : s));
    state.cards.forEach(c => {
      if (c.theme === target.theme && c.subTheme === target.subTheme) c.subTheme = clean;
    });
    const oldK = `${target.theme}::${target.subTheme}`;
    if (state.history[oldK]) {
      state.history[`${target.theme}::${clean}`] = state.history[oldK];
      delete state.history[oldK];
    }
    if (currentTheme === target.theme && currentSubTheme === target.subTheme) currentSubTheme = clean;
    persist();
    showView("menu");
  } else if (target.type === "card") {
    const card = state.cards.find(c => c.id === target.id);
    if (!card) return;
    editingCardId = card.id;
    els.cardFormDetails.open = true;
    els.cardFormSummary.textContent = "Modifier la carte";
    els.submitCardBtn.textContent = "Enregistrer";
    els.cancelEditBtn.classList.remove("hidden");
    els.cardTheme.value = card.theme;
    els.cardSubTheme.value = card.subTheme || "";
    els.frontInput.value = card.front;
    els.backInput.value = card.back;
    els.hintInput.value = card.hint || "";
    els.frontInput.focus();
  }
}

function duplicateCard(id) {
  const card = state.cards.find(c => c.id === id);
  if (!card) return;
  state.cards.push({ ...card, id: String(Date.now()), good: 0, bad: 0 });
  persist();
  showView("overview");
  els.statusMsg.textContent = "Carte dupliquée.";
}

function deleteEntity(target) {
  if (target.type === "theme") {
    if (!confirm(`Supprimer le thème "${target.theme}" et toutes ses cartes ?`)) return;
    delete state.tree[target.theme];
    state.cards = state.cards.filter(c => c.theme !== target.theme);
    ensureValidSelection();
    persist();
    showView("menu");
  } else if (target.type === "sub") {
    if (!confirm(`Supprimer le sous-thème "${target.subTheme}" et ses cartes ?`)) return;
    state.tree[target.theme] = (state.tree[target.theme] || []).filter(s => s !== target.subTheme);
    state.cards = state.cards.filter(c => !(c.theme === target.theme && c.subTheme === target.subTheme));
    delete state.history[`${target.theme}::${target.subTheme}`];
    ensureValidSelection();
    persist();
    showView("menu");
  } else if (target.type === "card") {
    if (!confirm("Supprimer cette carte ?")) return;
    state.cards = state.cards.filter(c => c.id !== target.id);
    if (editingCardId === target.id) resetCardForm();
    persist();
    showView("overview");
  }
}

els.ctxEditBtn.addEventListener("click", () => { if (contextTarget) { const t = contextTarget; hideContextMenu(); renameEntity(t); } });
els.ctxDuplicateBtn.addEventListener("click", () => { if (contextTarget) { const t = contextTarget; hideContextMenu(); duplicateCard(t.id); } });
els.ctxDeleteBtn.addEventListener("click", () => { if (contextTarget) { const t = contextTarget; hideContextMenu(); deleteEntity(t); } });

function renderStudy() {
  els.card.classList.remove("flipped");
  els.hintBox.classList.add("hidden");
  els.currentPath.textContent = isWrongOnlyMode ? `${pathLabel()} (erreurs)` : pathLabel();
  els.goodCount.textContent = `✓ ${sessionGood}`;
  els.badCount.textContent = `✕ ${sessionBad}`;
  els.shuffleBtn.classList.toggle("active", shuffleMode);
  els.priorityBtn.classList.toggle("active", priorityMode);
  els.reverseBtn.classList.toggle("active", reverseMode);

  const list = getSessionCards();
  if (!list.length) {
    index = 0;
    els.counter.textContent = "0 / 0";
    els.frontText.textContent = "Aucune carte ici.";
    els.backText.textContent = "Ajoute une carte dans ce sous-thème.";
    return;
  }

  index = ((index % list.length) + list.length) % list.length;
  const c = list[index];
  els.counter.textContent = `${index + 1} / ${list.length}`;
  els.frontTag.textContent = `${reverseMode ? "VERSO" : "RECTO"} • ✓${c.good} ✕${c.bad}`;
  els.backTag.textContent = reverseMode ? "RECTO" : "VERSO";
  renderRichText(els.frontText, reverseMode ? c.back : c.front);
  renderRichText(els.backText, reverseMode ? c.front : c.back);
  els.hintBtn.disabled = !c.hint;
}

function answerCurrent(isGood) {
  const list = getSessionCards();
  if (!list.length) return;
  const current = list[index % list.length];

  if (isGood) {
    current.good += 1;
    sessionGood += 1;
  } else {
    current.bad += 1;
    sessionBad += 1;
    sessionWrongIds.add(current.id);
  }

  const today = todayKey();
  if (state.goal.day !== today) {
    state.goal.day = today;
    state.goal.count = 0;
  }
  state.goal.count += 1;
  persist();

  if (index >= list.length - 1) {
    const total = sessionGood + sessionBad;
    const pct = total ? Math.round((sessionGood / total) * 100) : 0;
    state.history[`${currentTheme}::${currentSubTheme}`] = { pct, date: today };
    persist();
    showView("summary");
    return;
  }
  index += 1;
  renderStudy();
}

function renderSummary() {
  els.summaryPath.textContent = pathLabel();
  const total = sessionGood + sessionBad;
  const goodPct = total ? Math.round((sessionGood / total) * 100) : 0;
  const badPct = total ? 100 - goodPct : 0;

  els.summaryChart.style.background = `conic-gradient(var(--ok) 0% ${goodPct}%, var(--err) ${goodPct}% 100%)`;
  els.summaryPct.textContent = `${goodPct}%`;
  els.summaryGood.textContent = `✓ ${goodPct}% (${sessionGood})`;
  els.summaryBad.textContent = `✕ ${badPct}% (${sessionBad})`;

  const wrongCount = getSessionCards().filter(c => sessionWrongIds.has(c.id)).length;
  els.retryWrongBtn.classList.toggle("hidden", wrongCount === 0);
  els.retryWrongBtn.textContent = `Réviser les mauvaises (${wrongCount})`;
}

els.addThemeBtn.addEventListener("click", () => {
  const clean = prompt("Nom du nouveau thème :")?.trim();
  if (!clean) return;
  if (!state.tree[clean]) state.tree[clean] = [];
  persist();
  showView("menu");
});

els.setGoalBtn.addEventListener("click", () => {
  const val = Number(prompt("Objectif de cartes par jour :", String(state.goal.target)));
  if (!val || val < 1) return;
  state.goal.target = Math.round(val);
  persist();
  renderGoal(els, state);
});

els.importMergeBtn.addEventListener("click", () => { importMode = "merge"; els.importFileInput.click(); });
els.importReplaceBtn.addEventListener("click", () => { importMode = "replace"; els.importFileInput.click(); });
els.importFileInput.addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const incoming = normalizeData(JSON.parse(await file.text()));
    if (importMode === "replace") {
      state = incoming;
    } else {
      for (const [t, subs] of Object.entries(incoming.tree)) {
        if (!state.tree[t]) state.tree[t] = [];
        for (const s of subs) if (!state.tree[t].includes(s)) state.tree[t].push(s);
      }
      const existingIds = new Set(state.cards.map(c => c.id));
      for (const c of incoming.cards) {
        state.cards.push(existingIds.has(c.id) ? { ...c, id: String(Date.now() + Math.random()) } : c);
      }
      Object.assign(state.history, incoming.history);
    }
    currentTheme = "";
    currentSubTheme = "";
    persist();
    showView("menu");
    els.menuStatus.textContent = `Import ${importMode === "merge" ? "fusionné" : "remplacé"} (${state.cards.length} cartes).`;
  } catch {
    els.menuStatus.textContent = "Fichier JSON invalide.";
  }
  e.target.value = "";
});

els.backFromOverviewBtn.addEventListener("click", () => showView("menu"));
els.startStudyBtn.addEventListener("click", () => startStudy(false));
els.backFromStudyBtn.addEventListener("click", () => showView("overview"));
els.menuFromStudyBtn.addEventListener("click", () => showView("menu"));
els.backFromSummaryBtn.addEventListener("click", () => showView("menu"));
els.summaryOverviewBtn.addEventListener("click", () => showView("overview"));
els.retryWrongBtn.addEventListener("click", () => startStudy(true));
els.retryAllBtn.addEventListener("click", () => startStudy(false));
els.cancelEditBtn.addEventListener("click", () => { resetCardForm(); els.statusMsg.textContent = "Modification annulée."; });

els.shuffleBtn.addEventListener("click", () => { shuffleMode = !shuffleMode; computeSessionOrder(); index = 0; renderStudy(); });
els.priorityBtn.addEventListener("click", () => { priorityMode = !priorityMode; computeSessionOrder(); index = 0; renderStudy(); });
els.reverseBtn.addEventListener("click", () => { reverseMode = !reverseMode; renderStudy(); });
els.hintBtn.addEventListener("click", () => {
  const c = getSessionCards()[index];
  if (!c?.hint) return;
  els.hintBox.textContent = `💡 ${c.hint}`;
  els.hintBox.classList.toggle("hidden");
});

els.card.addEventListener("click", () => els.card.classList.toggle("flipped"));

let touchStartX = 0;
els.card.addEventListener("touchstart", e => { touchStartX = e.changedTouches[0].clientX; }, { passive: true });
els.card.addEventListener("touchend", e => {
  const dx = e.changedTouches[0].clientX - touchStartX;
  if (Math.abs(dx) > 50) { index += dx < 0 ? 1 : -1; renderStudy(); }
}, { passive: true });

els.prevBtn.addEventListener("click", () => { index--; renderStudy(); });
els.nextBtn.addEventListener("click", () => { index++; renderStudy(); });
els.badBtn.addEventListener("click", () => answerCurrent(false));
els.goodBtn.addEventListener("click", () => answerCurrent(true));

els.resetScoresBtn.addEventListener("click", () => {
  if (!confirm("Réinitialiser les compteurs de ce sous-thème ?")) return;
  for (const c of subThemeCards()) { c.good = 0; c.bad = 0; }
  sessionGood = 0; sessionBad = 0; sessionWrongIds.clear();
  persist();
  renderStudy();
});

els.addForm.addEventListener("submit", e => {
  e.preventDefault();
  const theme = els.cardTheme.value.trim() || "Général";
  const subTheme = els.cardSubTheme.value.trim();
  const front = els.frontInput.value.trim();
  const back = els.backInput.value.trim();
  const hint = els.hintInput.value.trim();
  if (!subTheme || !front || !back) return;

  if (!state.tree[theme]) state.tree[theme] = [];
  if (!state.tree[theme].includes(subTheme)) state.tree[theme].push(subTheme);

  if (editingCardId) {
    const card = state.cards.find(c => c.id === editingCardId);
    if (card) Object.assign(card, { theme, subTheme, front, back, hint });
    els.statusMsg.textContent = "Carte modifiée.";
  } else {
    state.cards.push({ id: String(Date.now()), theme, subTheme, front, back, hint, good: 0, bad: 0 });
    els.statusMsg.textContent = "Carte ajoutée.";
  }

  currentTheme = theme;
  currentSubTheme = subTheme;
  persist();
  resetCardForm();
  showView("overview");
});

els.exportClipBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(state, null, 2));
    els.statusMsg.textContent = "JSON copié dans le presse-papiers.";
  } catch {
    els.statusMsg.textContent = "Copie impossible sur ce navigateur.";
  }
});

els.exportFileBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `flashcards-${todayKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  els.statusMsg.textContent = "Fichier .json téléchargé.";
});

document.addEventListener("keydown", e => {
  if (currentView !== "study") return;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (e.code === "Space") { e.preventDefault(); els.card.classList.toggle("flipped"); }
  if (e.key === "ArrowLeft") { index--; renderStudy(); }
  if (e.key === "ArrowRight") { index++; renderStudy(); }
  if (e.key === "1") answerCurrent(false);
  if (e.key === "2") answerCurrent(true);
});

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

showView("menu");