import "./style.css";
import { categories, type Animal, type Category } from "./animals";
import { fetchPhotos, preloadImage, type AnimalPhoto } from "./api";
import { acceptedNames, checkAnswer, hintFor, pickDistractors, shuffle, type Difficulty, type Mode } from "./quiz";

const QUESTIONS_PER_GAME = 10;
const OPTIONS = 4;
const MODE_KEY = "animal-quiz:mode";
const DIFFICULTY_KEY = "animal-quiz:difficulty";

const DIFFICULTIES: { value: Difficulty; label: string; text: string }[] = [
  { value: "facil", label: "Fácil", text: "Una alternativa parecida y las demás del mismo tipo (aves con aves, mamíferos con mamíferos…)" },
  { value: "normal", label: "Normal", text: "Todas las alternativas se parecen: felinos con felinos, ciervos con ciervos…" },
  { value: "dificil", label: "Difícil", text: "Parientes cercanos: especies del mismo género o familia" },
];

interface Question {
  animal: Animal;
  photo: AnimalPhoto;
  options: Animal[];
}

interface Answer {
  question: Question;
  correct: boolean;
  points: number;
  given: string;
}

interface Game {
  mode: Mode;
  difficulty: Difficulty;
  category: Category;
  questions: Question[];
  index: number;
  answers: Answer[];
}

type Child = Node | string | null | undefined | false;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | (() => void) | undefined> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "onclick" && typeof value === "function") el.addEventListener("click", value);
    else if (key === "class" && typeof value === "string") el.className = value;
    else if (typeof value === "string") el.setAttribute(key, value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child);
  }
  return el;
}

const app = document.querySelector<HTMLDivElement>("#app")!;
let keyHandler: ((e: KeyboardEvent) => void) | undefined;

function setKeyHandler(handler: ((e: KeyboardEvent) => void) | undefined): void {
  if (keyHandler) document.removeEventListener("keydown", keyHandler);
  keyHandler = handler;
  if (handler) document.addEventListener("keydown", handler);
}

function render(...nodes: Node[]): void {
  setKeyHandler(undefined);
  app.replaceChildren(...nodes);
  window.scrollTo({ top: 0 });
}

function loadMode(): Mode {
  const fromHash = location.hash.replace("#", "");
  if (fromHash === "alternativas" || fromHash === "texto") return fromHash;
  const stored = localStorage.getItem(MODE_KEY);
  return stored === "texto" ? "texto" : "alternativas";
}

function loadDifficulty(): Difficulty {
  const stored = localStorage.getItem(DIFFICULTY_KEY);
  return DIFFICULTIES.some((d) => d.value === stored) ? (stored as Difficulty) : "normal";
}

function saveMode(mode: Mode): void {
  localStorage.setItem(MODE_KEY, mode);
  if (currentScreen() === "home") history.replaceState({ screen: "home" }, "", `#${mode}`);
}

// ---------- Navegación con el botón Atrás del navegador ----------
// El historial tiene una entrada para el inicio y otra para la partida (preguntas y resultados).
// Atrás desde una partida vuelve al inicio.

type Screen = "home" | "game";

/** Cambia con cada navegación; una carga que termina tarde no debe mostrar nada si el usuario ya salió. */
let navToken = 0;

function currentScreen(): Screen {
  const state: unknown = history.state;
  return typeof state === "object" && state !== null && (state as { screen?: unknown }).screen === "game" ? "game" : "home";
}

/** Vuelve al inicio pasando por el historial, para que Atrás y los botones de la app coincidan. */
function goHome(): void {
  if (currentScreen() === "game") history.back();
  else showHome();
}

window.addEventListener("popstate", () => {
  navToken++;
  // Adelante hacia una partida que ya se dejó: no se puede restaurar, así que se vuelve al inicio
  // sin agregar entradas al historial (Atrás desde el inicio sigue saliendo de la app).
  if (currentScreen() === "game") {
    history.back();
    return;
  }
  showHome();
});

function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ",");
}

// ---------- Pantalla de inicio ----------

function showHome(): void {
  let mode = loadMode();
  history.replaceState({ screen: "home" }, "", `#${mode}`);

  const modeButton = (value: Mode, title: string, text: string): HTMLButtonElement => {
    const btn = h(
      "button",
      { class: "mode-card", type: "button", "aria-pressed": String(mode === value) },
      h("strong", {}, title),
      h("span", {}, text),
    );
    btn.addEventListener("click", () => {
      mode = value;
      saveMode(mode);
      for (const b of modes.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === btn));
      difficultySection.hidden = mode !== "alternativas";
    });
    return btn;
  };

  const modes = h(
    "div",
    { class: "modes", role: "group", "aria-label": "Modo de juego" },
    modeButton("alternativas", "🔘 Alternativas", "Elige entre 4 opciones"),
    modeButton("texto", "⌨️ Texto libre", "Escribe el nombre del animal"),
  );

  let difficulty = loadDifficulty();
  const difficultyText = h("p", { class: "muted small difficulty-text" });
  const difficultyButtons = DIFFICULTIES.map((d) => {
    const btn = h("button", { type: "button", "aria-pressed": String(d.value === difficulty) }, d.label);
    btn.addEventListener("click", () => {
      difficulty = d.value;
      localStorage.setItem(DIFFICULTY_KEY, difficulty);
      difficultyButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(DIFFICULTIES[i]!.value === difficulty)));
      difficultyText.textContent = d.text;
    });
    return btn;
  });
  difficultyText.textContent = DIFFICULTIES.find((d) => d.value === difficulty)!.text;
  const difficultySection = h(
    "div",
    { class: "difficulty" },
    h("div", { class: "segmented", role: "group", "aria-label": "Dificultad de las alternativas" }, h("span", { class: "muted" }, "Dificultad:"), ...difficultyButtons),
    difficultyText,
  );
  difficultySection.hidden = mode !== "alternativas";

  const categoryButton = (cat: Category): HTMLElement =>
    h(
      "button",
      { class: "category", type: "button", onclick: () => void startGame(mode, cat) },
      h("span", { class: "emoji", "aria-hidden": "true" }, cat.emoji),
      h("strong", {}, cat.name),
      h("span", { class: "muted" }, cat.description),
      h("span", { class: "count" }, `${cat.animals.length} animales`),
    );
  const grid = h(
    "div",
    {},
    h("h3", { class: "group-title" }, "Por región"),
    h("div", { class: "categories" }, ...categories.filter((c) => c.group === "region").map(categoryButton)),
    h("h3", { class: "group-title" }, "Por tipo de animal"),
    h("div", { class: "categories" }, ...categories.filter((c) => c.group === "tipo").map(categoryButton)),
  );

  render(
    h(
      "header",
      { class: "hero" },
      h("h1", {}, "¿Qué animal es?"),
      h("p", { class: "muted" }, "Mira la foto y adivina el nombre del animal."),
    ),
    h("section", {}, h("h2", {}, "1. Elige el modo"), modes, difficultySection),
    h("section", {}, h("h2", {}, "2. Elige una categoría"), grid),
    footer(),
  );
}

function footer(): HTMLElement {
  return h(
    "footer",
    { class: "muted small" },
    "Fotos de ",
    h("a", { href: "https://www.inaturalist.org", target: "_blank", rel: "noopener" }, "iNaturalist"),
    " (con respaldo de Wikipedia). Cada foto muestra a su autor y licencia.",
  );
}

// ---------- Carga ----------

function showLoading(text: string): void {
  render(h("div", { class: "loading" }, h("div", { class: "spinner", "aria-hidden": "true" }), h("p", {}, text)));
}

function showError(message: string, retry: () => void): void {
  render(
    h(
      "div",
      { class: "panel center" },
      h("h2", {}, "😿 Algo salió mal"),
      h("p", {}, message),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "primary", type: "button", onclick: retry }, "Reintentar"),
        h("button", { type: "button", onclick: goHome }, "Volver al inicio"),
      ),
    ),
  );
}

// ---------- Animales vistos ----------

const SEEN_KEY = "animal-quiz:seen:v1";
/** Cuántos animales recientes se recuerdan para no repetirlos (más que cualquier categoría). */
const SEEN_LIMIT = 1000;

function loadSeen(): string[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(data) ? data.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Guarda los animales de esta partida al final de la lista (los más recientes). */
function rememberSeen(animals: Animal[]): void {
  const now = new Set(animals.map((a) => a.scientific));
  const seen = [...loadSeen().filter((s) => !now.has(s)), ...now].slice(-SEEN_LIMIT);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // Sin almacenamiento disponible: solo se pierde el recuerdo.
  }
}

/**
 * Baraja los animales con los nunca vistos primero y luego los vistos hace más tiempo,
 * para que no se repitan hasta haber pasado por toda la categoría.
 */
function freshFirst(animals: Animal[]): Animal[] {
  const order = new Map(loadSeen().map((s, i) => [s, i]));
  const unseen = shuffle(animals.filter((a) => !order.has(a.scientific)));
  const seen = shuffle(animals.filter((a) => order.has(a.scientific))).sort((a, b) => order.get(a.scientific)! - order.get(b.scientific)!);
  return [...unseen, ...seen];
}

async function startGame(mode: Mode, category: Category): Promise<void> {
  const difficulty = loadDifficulty();
  const token = ++navToken;
  if (currentScreen() === "home") history.pushState({ screen: "game" }, "", "#jugar");
  showLoading("Buscando fotos de animales…");
  const allAnimals = categories.find((c) => c.id === "todas")?.animals ?? category.animals;
  // Primero los animales que no han salido hace poco; se piden algunos extra por si alguno no tiene foto.
  const candidates = freshFirst(category.animals).slice(0, QUESTIONS_PER_GAME + 3);

  let photos: Map<Animal, AnimalPhoto>;
  try {
    photos = await fetchPhotos(candidates);
  } catch {
    photos = new Map();
  }
  if (token !== navToken) return;

  const chosen = candidates.filter((a) => photos.has(a)).slice(0, QUESTIONS_PER_GAME);
  if (chosen.length === 0) {
    showError("No se pudieron descargar las fotos. Revisa tu conexión a internet.", () => void startGame(mode, category));
    return;
  }

  rememberSeen(chosen);
  const questions: Question[] = chosen.map((animal) => ({
    animal,
    photo: photos.get(animal)!,
    options: shuffle([animal, ...pickDistractors(animal, category, allAnimals, OPTIONS - 1, difficulty)]),
  }));

  // Espera solo la primera foto; el resto se descarga en segundo plano.
  await preloadImage(questions[0]!.photo).catch(() => undefined);
  if (token !== navToken) return;
  for (const q of questions.slice(1)) void preloadImage(q.photo).catch(() => undefined);

  showQuestion({ mode, difficulty, category, questions, index: 0, answers: [] });
}

// ---------- Pregunta ----------

function photoFigure(photo: AnimalPhoto): HTMLElement {
  const img = h("img", { src: photo.url, alt: "Foto del animal a adivinar", class: "photo" });
  img.addEventListener("error", () => {
    if (img.src !== photo.fallbackUrl) img.src = photo.fallbackUrl;
  });
  return h(
    "figure",
    { class: "photo-frame" },
    img,
    h(
      "figcaption",
      { class: "small" },
      `${photo.attribution} · `,
      h("a", { href: photo.sourceUrl, target: "_blank", rel: "noopener" }, photo.sourceName),
    ),
  );
}

function showQuestion(game: Game): void {
  const question = game.questions[game.index]!;
  const score = game.answers.reduce((sum, a) => sum + a.points, 0);

  const top = h(
    "div",
    { class: "topbar" },
    h("button", { class: "link", type: "button", onclick: goHome }, "← Salir"),
    h("span", { class: "muted" }, `${game.category.emoji} ${game.category.name}`),
    h("span", { class: "score" }, `${formatPoints(score)} pts`),
  );

  const progress = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(game.questions.length), "aria-valuenow": String(game.index) });
  progress.style.setProperty("--value", String(game.index / game.questions.length));

  const feedback = h("div", { class: "feedback", "aria-live": "polite" });
  const body = h("div", { class: "answer-area" });

  const finish = (correct: boolean, points: number, given: string, title: string): void => {
    game.answers.push({ question, correct, points, given });
    const isLast = game.index + 1 >= game.questions.length;
    const next = h(
      "button",
      { class: "primary", type: "button" },
      isLast ? "Ver resultados" : "Siguiente →",
    );
    const goNext = (): void => {
      if (isLast) showResults(game);
      else showQuestion({ ...game, index: game.index + 1 });
    };
    next.addEventListener("click", goNext);
    const common = question.photo.commonName;
    const showCommon = common && common.toLowerCase() !== question.animal.name.toLowerCase();
    feedback.className = `feedback ${correct ? "ok" : "bad"}`;
    feedback.replaceChildren(
      h("p", { class: "verdict" }, title),
      h(
        "p",
        {},
        "Es: ",
        h("strong", {}, question.animal.name),
        " ",
        h("em", { class: "muted" }, `(${question.animal.scientific})`),
      ),
    );
    if (showCommon) feedback.append(h("p", { class: "muted small" }, `En iNaturalist: ${common}`));
    feedback.append(next);
    next.focus();
    setKeyHandler((e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        goNext();
      }
    });
  };

  // Se activa después de render(), que limpia el manejador anterior.
  let initialKeys: ((e: KeyboardEvent) => void) | undefined;

  if (game.mode === "alternativas") {
    const buttons = question.options.map((option, i) =>
      h("button", { class: "option", type: "button", "data-key": String(i + 1) }, h("span", { class: "key" }, String(i + 1)), option.name),
    );
    const choose = (i: number): void => {
      const option = question.options[i];
      if (!option || buttons.some((b) => b.disabled)) return;
      const correct = option === question.animal;
      buttons.forEach((b, j) => {
        b.disabled = true;
        if (question.options[j] === question.animal) b.classList.add("right");
        else if (j === i) b.classList.add("wrong");
      });
      finish(correct, correct ? 1 : 0, option.name, correct ? "✅ ¡Correcto!" : "❌ No era ese");
    };
    buttons.forEach((b, i) => b.addEventListener("click", () => choose(i)));
    body.append(h("div", { class: "options" }, ...buttons));
    initialKeys = (e) => {
      const n = Number(e.key);
      if (n >= 1 && n <= buttons.length) choose(n - 1);
    };
  } else {
    let usedHint = false;
    const input = h("input", {
      type: "text",
      class: "answer-input",
      placeholder: "Escribe el nombre…",
      autocomplete: "off",
      autocapitalize: "none",
      spellcheck: "false",
      "aria-label": "Nombre del animal",
    });
    const hint = h("p", { class: "hint muted" });
    const submit = h("button", { class: "primary", type: "submit" }, "Responder");
    const hintBtn = h("button", { type: "button" }, "💡 Pista");
    const skipBtn = h("button", { type: "button" }, "No sé");
    const form = h("form", { class: "text-form" }, input, h("div", { class: "actions" }, submit, hintBtn, skipBtn), hint);

    const lock = (): void => {
      for (const el of [input, submit, hintBtn, skipBtn]) el.disabled = true;
    };
    hintBtn.addEventListener("click", () => {
      usedHint = true;
      hint.textContent = `Pista: ${hintFor(question.animal.name)}  (la pista vale medio punto)`;
      input.focus();
    });
    skipBtn.addEventListener("click", () => {
      lock();
      finish(false, 0, "", "🤷 Sin respuesta");
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = input.value.trim();
      if (!value) {
        input.focus();
        return;
      }
      const extra = question.photo.commonName ? [question.photo.commonName] : [];
      const result = checkAnswer(value, acceptedNames(question.animal, extra));
      lock();
      const points = result.kind === "wrong" ? 0 : usedHint ? 0.5 : 1;
      if (result.kind === "exact") finish(true, points, value, "✅ ¡Correcto!");
      else if (result.kind === "close") finish(true, points, value, `✅ ¡Correcto! (ojo con la ortografía: «${result.matched}»)`);
      else finish(false, 0, value, `❌ «${value}» no es correcto`);
    });
    body.append(form);
    queueMicrotask(() => input.focus());
  }

  render(
    top,
    progress,
    h(
      "main",
      { class: "question" },
      photoFigure(question.photo),
      h(
        "div",
        { class: "side" },
        h("p", { class: "muted" }, `Pregunta ${game.index + 1} de ${game.questions.length}`),
        h("h2", {}, "¿Qué animal es?"),
        body,
        feedback,
      ),
    ),
  );
  if (initialKeys) setKeyHandler(initialKeys);
}

// ---------- Resultados ----------

function showResults(game: Game): void {
  const total = game.questions.length;
  const score = game.answers.reduce((sum, a) => sum + a.points, 0);
  const ratio = score / total;
  const message =
    ratio === 1 ? "🏆 ¡Perfecto! Eres un experto en fauna." : ratio >= 0.7 ? "🎉 ¡Muy bien!" : ratio >= 0.4 ? "👍 Nada mal, sigue practicando." : "🌱 ¡A seguir aprendiendo!";

  const otherMode: Mode = game.mode === "alternativas" ? "texto" : "alternativas";

  render(
    h(
      "div",
      { class: "panel center" },
      h("h2", {}, message),
      h("p", { class: "big" }, `${formatPoints(score)} / ${total}`),
      h("p", { class: "muted" }, `${game.category.emoji} ${game.category.name} · ${
          game.mode === "alternativas"
            ? `Alternativas (${DIFFICULTIES.find((d) => d.value === game.difficulty)!.label.toLowerCase()})`
            : "Texto libre"
        }`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "primary", type: "button", onclick: () => void startGame(game.mode, game.category) }, "Jugar de nuevo"),
        h(
          "button",
          {
            type: "button",
            onclick: () => {
              saveMode(otherMode);
              void startGame(otherMode, game.category);
            },
          },
          otherMode === "texto" ? "Probar con texto libre" : "Probar con alternativas",
        ),
        h("button", { type: "button", onclick: goHome }, "Cambiar categoría"),
      ),
    ),
    h(
      "ul",
      { class: "summary" },
      ...game.answers.map((a) =>
        h(
          "li",
          { class: a.correct ? "ok" : "bad" },
          h("img", { src: a.question.photo.fallbackUrl, alt: "", loading: "lazy" }),
          h(
            "div",
            {},
            h("strong", {}, `${a.correct ? "✅" : "❌"} ${a.question.animal.name}`),
            h("div", { class: "muted small" }, h("em", {}, a.question.animal.scientific)),
            !a.correct && a.given ? h("div", { class: "small" }, `Tu respuesta: ${a.given}`) : null,
          ),
        ),
      ),
    ),
  );
}

showHome();
