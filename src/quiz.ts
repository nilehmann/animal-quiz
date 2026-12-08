import type { Animal } from "./animals";
import { lookalikes } from "./lookalikes";
import { taxonOf } from "./taxonomy";

export type Mode = "alternativas" | "texto";

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const STOPWORDS = new Set(["el", "la", "los", "las", "un", "una", "unos", "unas"]);

/** Minúsculas, sin tildes ni signos, sin artículos al inicio. "¡El Pudú!" -> "pudu". */
export function normalize(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/ñ/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0001/g, "ñ")
    .replace(/[^a-zñ0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 1 && STOPWORDS.has(words[0]!)) words.shift();
  return words.join(" ");
}

/** Igual que normalize, pero además trata la ñ como n (para tolerar teclados sin ñ). */
function loose(text: string): string {
  return normalize(text).replace(/ñ/g, "n");
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

function allowedTypos(length: number): number {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return 2;
}

export type MatchResult = { kind: "exact"; matched: string } | { kind: "close"; matched: string } | { kind: "wrong" };

export function acceptedNames(animal: Animal, extra: string[] = []): string[] {
  return [animal.name, ...(animal.aliases ?? []), ...extra];
}

/** Compara una respuesta escrita con los nombres aceptados de un animal. */
export function checkAnswer(input: string, names: string[]): MatchResult {
  const guess = loose(input);
  if (!guess) return { kind: "wrong" };
  let best: { name: string; dist: number } | undefined;
  for (const name of names) {
    const target = loose(name);
    if (!target) continue;
    if (guess === target) return { kind: "exact", matched: name };
    const dist = levenshtein(guess, target);
    if (dist <= allowedTypos(target.length) && (!best || dist < best.dist)) best = { name, dist };
  }
  return best ? { kind: "close", matched: best.name } : { kind: "wrong" };
}

export type Difficulty = "facil" | "normal" | "dificil";

/**
 * Parecido entre dos animales: grupo visual, familia, orden, clase y género.
 * Mientras más alto, más fácil confundirlos.
 */
export function similarity(a: Animal, b: Animal): number {
  const ta = taxonOf(a.scientific);
  const tb = taxonOf(b.scientific);
  if (!ta || !tb) return 0;
  const [clsA, orderA, familyA, lookA] = ta;
  const [clsB, orderB, familyB, lookB] = tb;
  let score = 0;
  if (lookA === lookB) score += 5;
  if (familyA === familyB) score += 3;
  if (orderA === orderB) score += 2;
  if (clsA === clsB) score += 1;
  if (a.scientific.split(" ")[0] === b.scientific.split(" ")[0]) score += 1;
  return score;
}

/**
 * Dos animales no pueden aparecer juntos si la pregunta quedaría ambigua:
 * - un nombre de uno es el nombre principal del otro (Chungungo, alias «nutria marina», y Nutria marina);
 * - un nombre principal es el otro más un apellido (Cebra y Cebra de Grévy; Leopardo y Leopardo de Amur).
 */
export function ambiguous(a: Animal, b: Animal): boolean {
  const namesA = new Set(acceptedNames(a).map(normalize));
  const namesB = new Set(acceptedNames(b).map(normalize));
  const nameA = normalize(a.name);
  const nameB = normalize(b.name);
  return namesA.has(nameB) || namesB.has(nameA) || nameB.startsWith(nameA + " ") || nameA.startsWith(nameB + " ");
}

/** Toma `count` elementos al azar, con probabilidad proporcional a su peso. */
function weightedSample<T>(items: { item: T; weight: number }[], count: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const total = pool.reduce((sum, p) => sum + p.weight, 0);
    let r = Math.random() * total;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      r -= pool[i]!.weight;
      if (r <= 0) break;
    }
    out.push(pool[i]!.item);
    pool.splice(i, 1);
  }
  return out;
}

interface Candidate {
  animal: Animal;
  score: number;
  sameClass: boolean;
  sameLook: boolean;
}

function byScoreWithJitter(candidates: Candidate[], jitter: number): Candidate[] {
  return candidates
    .map((c) => ({ c, key: c.score + Math.random() * jitter }))
    .sort((x, y) => y.key - x.key)
    .map((x) => x.c);
}

/**
 * Elige alternativas incorrectas.
 * - facil: una muy parecida y el resto de la misma clase (ave con ave, mamífero con mamífero…).
 * - normal: todas del mismo grupo visual (felinos con felinos, ciervos con ciervos…),
 *   incluyendo especies parecidas que no tienen pregunta propia.
 * - dificil: las más cercanas: mismo género o familia primero.
 */
export function pickDistractors(
  answer: Animal,
  categoryPool: Animal[],
  allAnimals: Animal[],
  count: number,
  difficulty: Difficulty = "normal",
): Animal[] {
  const inCategory = new Set(categoryPool.map((a) => a.scientific));
  const answerLook = taxonOf(answer.scientific)?.[3];
  const source = difficulty === "facil" ? allAnimals : [...allAnimals, ...lookalikes];
  const seenNames = new Set<string>([normalize(answer.name)]);
  const seenSci = new Set<string>([answer.scientific]);
  const candidates: Candidate[] = [];
  for (const animal of shuffle(source)) {
    const key = normalize(animal.name);
    if (seenSci.has(animal.scientific) || seenNames.has(key) || ambiguous(answer, animal)) continue;
    seenNames.add(key);
    seenSci.add(animal.scientific);
    const sim = similarity(answer, animal);
    candidates.push({
      animal,
      // Un pequeño bono a los de la misma categoría: así la región no delata la respuesta.
      score: sim + (inCategory.has(animal.scientific) ? 1 : 0),
      sameClass: sim >= 1,
      sameLook: answerLook !== undefined && taxonOf(animal.scientific)?.[3] === answerLook,
    });
  }

  let picked: Candidate[];
  if (difficulty === "facil") {
    const sorted = byScoreWithJitter(candidates, 0);
    const closeOnes = sorted.filter((c) => c.score >= (sorted[0]?.score ?? 0) - 1);
    const first = closeOnes[Math.floor(Math.random() * closeOnes.length)];
    const rest = candidates.filter((c) => c !== first && c.sameClass);
    picked = [
      ...(first ? [first] : []),
      ...weightedSample(
        rest.map((c) => ({ item: c, weight: 1.5 ** c.score })),
        count - (first ? 1 : 0),
      ),
    ];
  } else if (difficulty === "normal") {
    const sameLook = candidates.filter((c) => c.sameLook);
    picked = weightedSample(
      sameLook.map((c) => ({ item: c, weight: 1.6 ** c.score })),
      count,
    );
  } else {
    picked = byScoreWithJitter(candidates, 1).slice(0, count);
  }

  // Las alternativas tampoco pueden ser ambiguas entre sí (Leopardo y Leopardo de Amur).
  const result: Candidate[] = [];
  const add = (c: Candidate): void => {
    if (result.length < count && !result.includes(c) && !result.some((r) => ambiguous(r.animal, c.animal))) result.push(c);
  };
  picked.forEach(add);
  // Si el grupo es muy pequeño, se completa con los más parecidos que queden.
  byScoreWithJitter(candidates, 1).forEach(add);
  return result.map((c) => c.animal);
}

export function hintFor(name: string): string {
  return name
    .split(" ")
    .map((word) => (word.length <= 2 ? word : word[0] + "·".repeat(word.length - 1)))
    .join("  ");
}
