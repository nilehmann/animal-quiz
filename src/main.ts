import "./style.css";
import { categories, type Animal, type Category } from "./animals";
import { fetchPhotos, preloadImage, type AnimalPhoto } from "./api";
import { icon } from "./icons";
import { pickDistractors, shuffle, type Difficulty } from "./quiz";
import { regionsOf, type Region } from "./regions";
import { taxonOf } from "./taxonomy";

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
  document.body.classList.remove("sheet-open");
  app.style.paddingBottom = "";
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
      h("span", { class: "category-icon", "data-group": cat.group }, icon(cat.icon)),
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
      h("span", { class: "result-icon bad" }, icon("alert")),
      h("h2", {}, "Algo salió mal"),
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

const CLASS_LABEL: Record<string, string> = {
  Mammalia: "Mamífero",
  Aves: "Ave",
  Reptilia: "Reptil",
  Amphibia: "Anfibio",
  Actinopterygii: "Pez",
  Chondrichthyes: "Pez cartilaginoso",
  Sarcopterygii: "Pez",
  Insecta: "Insecto",
  Arachnida: "Arácnido",
  Malacostraca: "Crustáceo",
  Gastropoda: "Molusco",
  Cephalopoda: "Molusco cefalópodo",
  Asteroidea: "Equinodermo",
  Ophiuroidea: "Equinodermo",
  Echinoidea: "Equinodermo",
  Scyphozoa: "Medusa",
  Hydrozoa: "Hidrozoo",
  Cubozoa: "Medusa",
};

const REGION_LABEL: Record<Region, string> = {
  chile: "Chile",
  sudamerica: "Sudamérica",
  africa: "África",
  "asia-oceania": "Asia/Oceanía",
  norte: "Norteamérica/Europa",
};

/** «Ave · Vive en Chile y Sudamérica»: un dato breve para aprender algo con cada respuesta. */
function animalFact(animal: Animal): string {
  const cls = CLASS_LABEL[taxonOf(animal.scientific)?.[0] ?? ""];
  const regions = [...regionsOf(animal)].map((r) => REGION_LABEL[r]);
  const where =
    regions.length === 0
      ? ""
      : regions.length >= 5
        ? "Vive en casi todo el mundo"
        : `Vive en ${regions.length === 1 ? regions[0] : `${regions.slice(0, -1).join(", ")} y ${regions.at(-1)}`}`;
  return [cls, where].filter(Boolean).join(" · ");
}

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

/** Barra de progreso con un segmento por pregunta: verde si acertó, rojo si falló. */
function progressBar(game: Game): HTMLElement {
  const bar = h("div", {
    class: "progress",
    role: "progressbar",
    "aria-label": "Progreso",
    "aria-valuemin": "0",
    "aria-valuemax": String(game.questions.length),
    "aria-valuenow": String(game.answers.length),
  });
  game.questions.forEach((_, i) => {
    const answer = game.answers[i];
    const state = answer ? (answer.correct ? "ok" : "bad") : i === game.index ? "current" : "";
    bar.append(h("span", { class: `segment ${state}` }));
  });
  return bar;
}

function showQuestion(game: Game): void {
  const question = game.questions[game.index]!;
  const score = game.answers.filter((a) => a.correct).length;

  const progress = progressBar(game);
  const scoreText = h("span", { class: "score", "aria-label": "Aciertos" }, icon("check"), String(score));
  const top = h(
    "div",
    { class: "topbar" },
    h("button", { class: "icon-button", type: "button", "aria-label": "Salir", title: "Salir", onclick: goHome }, icon("x")),
    progress,
    scoreText,
  );

  const feedback = h("div", { class: "feedback", "aria-live": "polite" });

  const buttons = question.options.map((option, i) =>
    h("button", { class: "option", type: "button" }, h("span", { class: "key", "aria-hidden": "true" }, String(i + 1)), h("span", { class: "label" }, option.name)),
  );

  const finish = (chosen: Animal): void => {
    const correct = chosen === question.animal;
    game.answers.push({ question, correct, given: chosen.name });
    scoreText.lastChild!.textContent = String(score + (correct ? 1 : 0));
    progress.replaceWith(progressBar(game));

    const isLast = game.index + 1 >= game.questions.length;
    const next = h("button", { class: "primary wide", type: "button" }, isLast ? "Ver resultados" : "Continuar", icon("arrow-right"));
    const goNext = (): void => {
      if (isLast) showResults(game);
      else showQuestion({ ...game, index: game.index + 1 });
    };
    next.addEventListener("click", goNext);

    const common = question.photo.commonName;
    const showCommon = common && common.toLowerCase() !== question.animal.name.toLowerCase();
    const fact = animalFact(question.animal);
    feedback.className = `feedback ${correct ? "ok" : "bad"}`;
    feedback.replaceChildren(
      h("p", { class: "verdict" }, h("span", { class: "verdict-icon" }, icon(correct ? "check" : "x")), correct ? "¡Correcto!" : "Incorrecto"),
      h(
        "div",
        { class: "feedback-body" },
        !correct ? h("p", {}, "Tu respuesta: ", h("span", { class: "strike" }, chosen.name)) : null,
        h("p", {}, correct ? "" : "Era: ", h("strong", {}, question.animal.name), " ", h("em", { class: "muted" }, question.animal.scientific)),
        fact ? h("p", { class: "muted small" }, fact) : null,
        showCommon ? h("p", { class: "muted small" }, `En iNaturalist: ${common}`) : null,
      ),
      next,
    );
    document.body.classList.add("sheet-open");
    next.focus({ preventScroll: true });
    // En el celular la respuesta es una hoja fija al pie: se deja espacio de su alto y se desplaza
    // la página para que las alternativas (y cuál era la correcta) queden visibles sobre ella.
    if (getComputedStyle(feedback).position === "fixed") {
      app.style.paddingBottom = `${feedback.offsetHeight + 12}px`;
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    setKeyHandler((e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        goNext();
      }
    });
  };

  const choose = (i: number): void => {
    const option = question.options[i];
    if (!option || buttons.some((b) => b.disabled)) return;
    buttons.forEach((b, j) => {
      b.disabled = true;
      const isAnswer = question.options[j] === question.animal;
      if (isAnswer) {
        b.classList.add("right");
        b.append(h("span", { class: "mark" }, icon("check")));
      } else if (j === i) {
        b.classList.add("wrong");
        b.append(h("span", { class: "mark" }, icon("x")));
      }
    });
    finish(option);
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => choose(i)));

  render(
    top,
    h(
      "main",
      { class: "question" },
      photoFigure(question.photo),
      h(
        "div",
        { class: "side" },
        h("h2", {}, "¿Qué animal es?", h("span", { class: "muted counter" }, `${game.index + 1} / ${game.questions.length}`)),
        h("div", { class: "options" }, ...buttons),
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
  const message = ratio === 1 ? "¡Perfecto! Eres un experto en fauna." : ratio >= 0.7 ? "¡Muy bien!" : ratio >= 0.4 ? "Nada mal, sigue practicando." : "¡A seguir aprendiendo!";
  const difficulty = DIFFICULTIES.find((d) => d.value === game.difficulty)!.label.toLowerCase();

  const ring = h("div", { class: "score-ring", role: "img", "aria-label": `${score} de ${total} correctas` }, h("strong", {}, String(score)), h("span", { class: "muted" }, `de ${total}`));
  ring.style.setProperty("--ratio", String(ratio));

  render(
    h(
      "div",
      { class: "panel center" },
      ring,
      h("h2", {}, message),
      h("p", { class: "muted" }, `${game.category.name} · Dificultad ${difficulty}`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "primary", type: "button", onclick: () => void startGame(game.category) }, icon("retry"), "Jugar de nuevo"),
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
            h("strong", {}, a.question.animal.name),
            h("div", { class: "muted small" }, h("em", {}, a.question.animal.scientific)),
            !a.correct ? h("div", { class: "small" }, `Tu respuesta: ${a.given}`) : null,
          ),
          h("span", { class: `summary-mark ${a.correct ? "ok" : "bad"}`, "aria-label": a.correct ? "Correcta" : "Incorrecta" }, icon(a.correct ? "check" : "x")),
        ),
      ),
    ),
  );
}

showHome();
