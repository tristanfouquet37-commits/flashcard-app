import { todayKey } from "./storage.js";

export function renderRichText(el, text) {
  if (!window.katex || !text.includes("$")) {
    el.textContent = text;
    return;
  }
  const parts = text.split(/(\$[^$]+\$)/g);
  el.innerHTML = "";
  for (const part of parts) {
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      const span = document.createElement("span");
      try {
        katex.render(part.slice(1, -1), span, { throwOnError: false });
        el.appendChild(span);
      } catch {
        el.appendChild(document.createTextNode(part));
      }
    } else if (part) {
      el.appendChild(document.createTextNode(part));
    }
  }
}

export function renderGoal(els, state) {
  const today = todayKey();
  if (state.goal.day !== today) {
    state.goal.day = today;
    state.goal.count = 0;
  }
  const pct = Math.min(100, Math.round((state.goal.count / state.goal.target) * 100));
  els.goalText.textContent = `Objectif du jour : ${state.goal.count} / ${state.goal.target}`;
  els.goalFill.style.width = `${pct}%`;
}

export function renderMenu(els, state, callbacks) {
  renderGoal(els, state);
  els.menuList.innerHTML = "";

  for (const theme of Object.keys(state.tree)) {
    const block = document.createElement("div");
    block.className = "theme-block";

    const topRow = document.createElement("div");
    topRow.className = "theme-row";

    const tLabel = document.createElement("div");
    tLabel.className = "theme-title";
    tLabel.textContent = theme;
    callbacks.bindContext(tLabel, { type: "theme", theme });

    const addSubBtn = document.createElement("button");
    addSubBtn.type = "button";
    addSubBtn.textContent = "+ Sous-thème";
    addSubBtn.addEventListener("click", () => callbacks.onAddSubTheme(theme));

    topRow.append(tLabel, addSubBtn);
    block.appendChild(topRow);

    const subs = state.tree[theme] || [];
    if (subs.length) {
      const subList = document.createElement("div");
      subList.className = "sub-list";
      for (const sub of subs) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "sub-chip";
        const hist = state.history[`${theme}::${sub}`];
        chip.innerHTML = hist
          ? `${sub} <span class="sub-meta">${hist.pct}% • ${hist.date.slice(5)}</span>`
          : sub;
        chip.addEventListener("click", () => callbacks.onOpenSubTheme(theme, sub));
        callbacks.bindContext(chip, { type: "sub", theme, subTheme: sub });
        subList.appendChild(chip);
      }
      block.appendChild(subList);
    } else {
      const emptySub = document.createElement("p");
      emptySub.className = "muted";
      emptySub.style.paddingLeft = "10px";
      emptySub.textContent = "Aucun sous-thème.";
      block.appendChild(emptySub);
    }

    els.menuList.appendChild(block);
  }
}

export function renderOverview(els, cards, path, isEditing, currentTheme, currentSubTheme, bindContext) {
  els.overviewPath.textContent = path;
  if (!isEditing) {
    els.cardTheme.value = currentTheme;
    els.cardSubTheme.value = currentSubTheme;
  }
  els.overviewCount.textContent = `${cards.length} carte(s) dans ce sous-thème`;
  els.overviewList.innerHTML = "";

  if (!cards.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "Aucune carte pour le moment. Utilise « + Ajouter une carte » ci-dessus.";
    els.overviewList.appendChild(empty);
    return;
  }

  for (const c of cards) {
    const item = document.createElement("article");
    item.className = "overview-item";
    bindContext(item, { type: "card", id: c.id });

    const meta = document.createElement("div");
    meta.className = "overview-meta";
    meta.innerHTML = `<span>${c.theme} › ${c.subTheme}</span><span>✓ ${c.good}  ✕ ${c.bad}</span>`;

    const q = document.createElement("div");
    q.className = "overview-q";
    renderRichText(q, c.front);

    const a = document.createElement("div");
    a.className = "overview-a";
    renderRichText(a, c.back);

    item.append(meta, q, a);
    if (c.hint) {
      const h = document.createElement("div");
      h.className = "overview-hint";
      h.textContent = `💡 ${c.hint}`;
      item.appendChild(h);
    }
    els.overviewList.appendChild(item);
  }
}