import type { Animal } from "./animals";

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

/** Elige alternativas incorrectas, preferentemente de la misma categoría y sin nombres repetidos. */
export function pickDistractors(answer: Animal, pool: Animal[], fallbackPool: Animal[], count: number): Animal[] {
  const used = new Set([normalize(answer.name)]);
  const out: Animal[] = [];
  for (const candidate of [...shuffle(pool), ...shuffle(fallbackPool)]) {
    if (out.length >= count) break;
    const key = normalize(candidate.name);
    if (candidate.scientific === answer.scientific || used.has(key)) continue;
    used.add(key);
    out.push(candidate);
  }
  return out;
}

export function hintFor(name: string): string {
  return name
    .split(" ")
    .map((word) => (word.length <= 2 ? word : word[0] + "·".repeat(word.length - 1)))
    .join("  ");
}
