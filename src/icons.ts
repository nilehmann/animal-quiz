/** Íconos SVG de Lucide (https://lucide.dev). Solo se importan los que se usan. */
import {
  ArrowRight,
  Bird,
  Bug,
  Check,
  Droplets,
  Earth,
  Fish,
  LayoutGrid,
  MapPin,
  Panda,
  PawPrint,
  RotateCcw,
  Sun,
  Tractor,
  TreePine,
  TriangleAlert,
  Turtle,
  Waves,
  X,
  createElement,
  type IconNode,
} from "lucide";

const ICONS = {
  "arrow-right": ArrowRight,
  bird: Bird,
  bug: Bug,
  check: Check,
  droplets: Droplets,
  earth: Earth,
  fish: Fish,
  grid: LayoutGrid,
  "map-pin": MapPin,
  panda: Panda,
  paw: PawPrint,
  retry: RotateCcw,
  sun: Sun,
  tractor: Tractor,
  tree: TreePine,
  alert: TriangleAlert,
  turtle: Turtle,
  waves: Waves,
  x: X,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

/** Ícono decorativo (oculto para lectores de pantalla). */
export function icon(name: IconName, className = "icon"): SVGElement {
  return createElement(ICONS[name], { class: className, "aria-hidden": "true", width: "1em", height: "1em" });
}
