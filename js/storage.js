export const STORAGE_KEY = "flashcards_v4";

export function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export const DEFAULT_DATA = {
  tree: {
    "Maths": ["Analyse", "Trigonométrie"],
    "Espagnol": ["Connecteurs"]
  },
  cards: [
    { id: "1", theme: "Maths", subTheme: "Analyse", front: "Dérivée de $\\ln(x)$ sur $]0;+\\infty[$", back: "$\\frac{1}{x}$", hint: "Puissance -1", good: 0, bad: 0 },
    { id: "2", theme: "Maths", subTheme: "Analyse", front: "Dérivée de $e^x$", back: "$e^x$", hint: "Invariante", good: 0, bad: 0 },
    { id: "3", theme: "Maths", subTheme: "Trigonométrie", front: "$\\cos^2(x) + \\sin^2(x)$", back: "$1$", hint: "Identité fondamentale", good: 0, bad: 0 },
    { id: "4", theme: "Espagnol", subTheme: "Connecteurs", front: "« sin embargo »", back: "pourtant / néanmoins", hint: "Opposition", good: 0, bad: 0 }
  ],
  history: {},
  goal: { target: 20, day: todayKey(), count: 0 }
};

export function normalizeData(parsed) {
  const tree = parsed?.tree && typeof parsed.tree === "object" && Object.keys(parsed.tree).length
    ? parsed.tree
    : { "Général": [] };

  const cards = Array.isArray(parsed?.cards)
    ? parsed.cards
        .filter(c => c && typeof c.front === "string" && typeof c.back === "string")
        .map(c => ({
          id: String(c.id || crypto.randomUUID?.() || Math.random()),
          theme: String(c.theme || "Général"),
          subTheme: String(c.subTheme || ""),
          front: c.front,
          back: c.back,
          hint: String(c.hint || ""),
          good: Math.max(0, Number(c.good) || 0),
          bad: Math.max(0, Number(c.bad) || 0)
        }))
    : [];

  const history = parsed?.history && typeof parsed.history === "object" ? parsed.history : {};
  const today = todayKey();
  const rawGoal = parsed?.goal || {};
  const goal = {
    target: Math.max(1, Number(rawGoal.target) || 20),
    day: rawGoal.day === today ? today : today,
    count: rawGoal.day === today ? Math.max(0, Number(rawGoal.count) || 0) : 0
  };

  return { tree, cards, history, goal };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_DATA);
    return normalizeData(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}