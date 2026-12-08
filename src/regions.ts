/**
 * Regiones de cada animal, para que en una categoría geográfica las alternativas sean de la misma región
 * y ningún nombre delate su origen («africano», «de Sumatra», «europeo»…).
 */
import { categories, type Animal } from "./animals";
import { lookalikeRegionCodes } from "./lookalikes";

export type Region = "chile" | "sudamerica" | "africa" | "asia-oceania" | "norte";

const ALL: Region[] = ["chile", "sudamerica", "africa", "asia-oceania", "norte"];

const CODES: Record<string, Region[]> = {
  cl: ["chile"],
  sa: ["sudamerica"],
  af: ["africa"],
  as: ["asia-oceania"],
  no: ["norte"],
  all: ALL,
};

/** Categorías geográficas y la región que representan. */
const CATEGORY_REGION: Record<string, Region> = {
  chile: "chile",
  sudamerica: "sudamerica",
  africa: "africa",
  "asia-oceania": "asia-oceania",
  norte: "norte",
};

/**
 * Regiones de los animales del juego que no salen de su categoría:
 * los de categorías no geográficas (aves, océanos, reptiles, granja) y los que viven en varias regiones.
 */
const QUIZ_REGIONS: Record<string, string> = {
  // Animales de categorías geográficas que también viven en otras regiones
  "Puma concolor": "sa no",
  "Panthera pardus": "as",
  "Lama glama": "cl",
  "Vicugna pacos": "cl",
  "Vulpes vulpes": "as af",
  "Canis lupus": "as",
  "Ursus arctos": "as",
  "Cervus elaphus": "as af",
  "Alces alces": "as",
  "Rangifer tarandus": "as",
  // Aves del mundo
  "Haliaeetus leucocephalus": "no",
  "Bubo bubo": "no as",
  "Tyto alba": "all",
  "Phoenicopterus roseus": "af no as",
  "Pavo cristatus": "as",
  "Pelecanus occidentalis": "no sa",
  "Archilochus colubris": "no",
  "Apteryx mantelli": "as",
  "Cacatua galerita": "as",
  "Erithacus rubecula": "no",
  "Alcedo atthis": "no as af",
  "Ciconia ciconia": "no af",
  "Balearica regulorum": "af",
  "Fratercula arctica": "no",
  "Falco peregrinus": "all",
  "Cygnus olor": "no as",
  "Ardea cinerea": "no af as",
  "Dromaius novaehollandiae": "as",
  "Cardinalis cardinalis": "no",
  // Reptiles y anfibios
  "Chamaeleo calyptratus": "as",
  "Iguana iguana": "sa",
  "Ophiophagus hannah": "as",
  "Malayopython reticulatus": "as",
  "Eublepharis macularius": "as",
  "Ambystoma mexicanum": "no",
  "Agalychnis callidryas": "sa",
  "Bufo bufo": "no",
  "Salamandra salamandra": "no",
  "Crocodylus porosus": "as",
  "Alligator mississippiensis": "no",
  "Crotalus atrox": "no",
  "Heloderma suspectum": "no",
  "Sphenodon punctatus": "as",
  "Testudo graeca": "no af",
  "Pogona vitticeps": "as",
  // Océanos
  "Megaptera novaeangliae": "all",
  "Balaenoptera musculus": "all",
  "Orcinus orca": "all",
  "Tursiops truncatus": "all",
  "Carcharodon carcharias": "all",
  "Rhincodon typus": "all",
  "Octopus vulgaris": "no af",
  "Chelonia mydas": "all",
  "Amphiprion ocellaris": "as",
  "Hippocampus kuda": "as",
  "Mobula birostris": "all",
  "Asterias rubens": "no",
  "Aurelia aurita": "all",
  "Odobenus rosmarus": "no",
  "Phoca vitulina": "no",
  "Enhydra lutris": "no",
  "Trichechus manatus": "sa no",
  "Xiphias gladius": "all",
  "Monodon monoceros": "no",
  "Arothron hispidus": "as af",
  // Granja y mascotas: los domésticos no cuentan como fauna de ninguna región
  "Meleagris gallopavo": "no",
  "Cavia porcellus": "sa",
};

function parse(codes: string | undefined): Region[] {
  return (codes ?? "").split(/\s+/).flatMap((c) => CODES[c] ?? []);
}

const regionIndex = new Map<string, Set<Region>>();
function addRegions(scientific: string, regions: Region[]): void {
  const set = regionIndex.get(scientific) ?? new Set<Region>();
  for (const r of regions) set.add(r);
  regionIndex.set(scientific, set);
}
for (const [scientific, codes] of Object.entries(lookalikeRegionCodes)) addRegions(scientific, parse(codes));
for (const [scientific, codes] of Object.entries(QUIZ_REGIONS)) addRegions(scientific, parse(codes));
for (const category of categories) {
  const region = CATEGORY_REGION[category.id];
  if (region) for (const animal of category.animals) addRegions(animal.scientific, [region]);
}

export function regionsOf(animal: Animal): Set<Region> {
  return regionIndex.get(animal.scientific) ?? new Set();
}

/**
 * Regiones aceptadas para las alternativas de una categoría, o undefined si la categoría no es geográfica.
 * En Sudamérica también valen los animales de Chile.
 */
export function allowedRegions(categoryId: string): Set<Region> | undefined {
  const region = CATEGORY_REGION[categoryId];
  if (!region) return undefined;
  return new Set(region === "sudamerica" ? ["sudamerica", "chile"] : [region]);
}

/** Regiones vecinas: si no alcanzan las alternativas locales, se prefieren antes que las del resto del mundo. */
export function nearRegions(categoryId: string): Set<Region> | undefined {
  return categoryId === "chile" ? new Set<Region>(["sudamerica"]) : undefined;
}

function plain(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/** Palabras del nombre que delatan de dónde es el animal. */
const CUES: [RegExp, Region[]][] = [
  [/\bchilen[oa]\b|\bjuan fernandez\b|\barica\b/, ["chile"]],
  [/\bandin[oa]\b|\bpatagoni(c[oa]|a)\b|\bmagallan|\baustral\b|\bpuna\b/, ["chile", "sudamerica"]],
  [/\bargentin|\bperuan|\bbrasile|\bamazon|\bgalapagos\b|\bchaco\b|\bpampa|\borinoco\b|\bneotropical\b|\bcentroamerican/, ["sudamerica"]],
  [/\bafrican|\bnilo\b|\betiope\b|\bdel cabo\b|\bmadagascar\b/, ["africa"]],
  [
    /\basiatic|\bchin[oa]\b|\bjapones|\bindi[oa]\b|\bmalay|\bsumatra\b|\bjava\b|\bborneo\b|\bbengala\b|\bamur\b|\bmongolia\b|\btasmania\b|\baustralian|\bganges\b|\btibetan|\bkomodo\b/,
    ["asia-oceania"],
  ],
  [/\beurope|\biberic|\bcanadiense\b|\bcalifornia\b|\bartic|\balpin|\bboreal\b|\bnorteamerican|\brocosas\b|\bpolar\b/, ["norte"]],
  [/\bamerican[oa]\b/, ["norte", "sudamerica"]],
];

/** Regiones que sugiere el nombre, o undefined si el nombre no dice nada del origen. */
export function cueRegions(name: string): Set<Region> | undefined {
  const text = plain(name);
  const found = CUES.filter(([re]) => re.test(text)).flatMap(([, regions]) => regions);
  return found.length > 0 ? new Set(found) : undefined;
}

export function intersects<T>(a: Set<T>, b: Set<T>): boolean {
  for (const x of a) if (b.has(x)) return true;
  return false;
}
