import "./style.css";
import { categories, type Animal, type Category } from "./animals";
import { fetchPhotos, preloadImage, type AnimalPhoto } from "./api";
import { pickDistractors, shuffle, type Difficulty } from "./quiz";

const OPTIONS = 4;
const DIFFICULTY_KEY = "animal-quiz:difficulty";
const ROUND_SIZE_KEY = "animal-quiz:round-size";
/** Animales por ronda que se pueden elegir. */
const ROUND_SIZES = [5, 10, 20, 30];
const DEFAULT_ROUND_SIZE = 10;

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
  given: string;
}

interface Game {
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

function loadRoundSize(): number {
  const stored = Number(localStorage.getItem(ROUND_SIZE_KEY));
  return ROUND_SIZES.includes(stored) ? stored : DEFAULT_ROUND_SIZE;
}

function loadDifficulty(): Difficulty {
  const stored = localStorage.getItem(DIFFICULTY_KEY);
  return DIFFICULTIES.some((d) => d.value === stored) ? (stored as Difficulty) : "normal";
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

// ---------- Pantalla de inicio ----------

function showHome(): void {
  history.replaceState({ screen: "home" }, "", "#inicio");

  let difficulty = loadDifficulty();
  const difficultyText = h("p", { class: "muted small" });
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

  let roundSize = loadRoundSize();
  const sizeButtons = ROUND_SIZES.map((n) => {
    const btn = h("button", { type: "button", "aria-pressed": String(n === roundSize) }, String(n));
    btn.addEventListener("click", () => {
      roundSize = n;
      localStorage.setItem(ROUND_SIZE_KEY, String(n));
      sizeButtons.forEach((b, i) => b.setAttribute("aria-pressed", String(ROUND_SIZES[i] === roundSize)));
    });
    return btn;
  });
  const sizeSection = h(
    "div",
    { class: "difficulty" },
    h("div", { class: "segmented", role: "group", "aria-label": "Animales por ronda" }, h("span", { class: "muted" }, "Animales por ronda:"), ...sizeButtons),
  );

  const categoryButton = (cat: Category): HTMLElement =>
    h(
      "button",
      { class: "category", type: "button", onclick: () => void startGame(cat) },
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
    h("section", {}, h("h2", {}, "1. Configura la partida"), difficultySection, sizeSection),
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

async function startGame(category: Category): Promise<void> {
  const difficulty = loadDifficulty();
  const roundSize = loadRoundSize();
  const token = ++navToken;
  if (currentScreen() === "home") history.pushState({ screen: "game" }, "", "#jugar");
  showLoading("Buscando fotos de animales…");
  const allAnimals = categories.find((c) => c.id === "todas")?.animals ?? category.animals;
  // Se piden algunas extra por si alguna especie no tiene foto.
  const candidates = shuffle(category.animals).slice(0, roundSize + Math.max(3, Math.ceil(roundSize / 4)));

  let photos: Map<Animal, AnimalPhoto>;
  try {
    photos = await fetchPhotos(candidates);
  } catch {
    photos = new Map();
  }
  if (token !== navToken) return;

  const chosen = candidates.filter((a) => photos.has(a)).slice(0, roundSize);
  if (chosen.length === 0) {
    showError("No se pudieron descargar las fotos. Revisa tu conexión a internet.", () => void startGame(category));
    return;
  }

  const questions: Question[] = chosen.map((animal) => ({
    animal,
    photo: photos.get(animal)!,
    options: shuffle([animal, ...pickDistractors(animal, category, allAnimals, OPTIONS - 1, difficulty)]),
  }));

  // Espera solo la primera foto; el resto se descarga en segundo plano.
  await preloadImage(questions[0]!.photo).catch(() => undefined);
  if (token !== navToken) return;
  for (const q of questions.slice(1)) void preloadImage(q.photo).catch(() => undefined);

  showQuestion({ difficulty, category, questions, index: 0, answers: [] });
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
  const score = game.answers.filter((a) => a.correct).length;

  const top = h(
    "div",
    { class: "topbar" },
    h("button", { class: "link", type: "button", onclick: goHome }, "← Salir"),
    h("span", { class: "muted" }, `${game.category.emoji} ${game.category.name}`),
    h("span", { class: "score" }, `${score} pts`),
  );

  const progress = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(game.questions.length), "aria-valuenow": String(game.index) });
  progress.style.setProperty("--value", String(game.index / game.questions.length));

  const feedback = h("div", { class: "feedback", "aria-live": "polite" });
  const body = h("div", { class: "answer-area" });

  const finish = (correct: boolean, given: string, title: string): void => {
    game.answers.push({ question, correct, given });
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
    finish(correct, option.name, correct ? "✅ ¡Correcto!" : "❌ No era ese");
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => choose(i)));
  body.append(h("div", { class: "options" }, ...buttons));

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
  // Después de render(), que limpia el manejador anterior.
  setKeyHandler((e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= buttons.length) choose(n - 1);
  });
}

// ---------- Resultados ----------

function showResults(game: Game): void {
  const total = game.questions.length;
  const score = game.answers.filter((a) => a.correct).length;
  const ratio = score / total;
  const message =
    ratio === 1 ? "🏆 ¡Perfecto! Eres un experto en fauna." : ratio >= 0.7 ? "🎉 ¡Muy bien!" : ratio >= 0.4 ? "👍 Nada mal, sigue practicando." : "🌱 ¡A seguir aprendiendo!";

  render(
    h(
      "div",
      { class: "panel center" },
      h("h2", {}, message),
      h("p", { class: "big" }, `${score} / ${total}`),
      h("p", { class: "muted" }, `${game.category.emoji} ${game.category.name} · Dificultad ${DIFFICULTIES.find((d) => d.value === game.difficulty)!.label.toLowerCase()}`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "primary", type: "button", onclick: () => void startGame(game.category) }, "Jugar de nuevo"),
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
            !a.correct ? h("div", { class: "small" }, `Tu respuesta: ${a.given}`) : null,
          ),
        ),
      ),
    ),
  );
}

showHome();
