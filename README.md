# ¿Qué animal es? 🦙

Juego web para adivinar animales a partir de fotos reales.

- **Dos modos:** *Alternativas* (4 opciones; teclas 1–4; dificultad fácil, normal o difícil) y *Texto libre* (escribes el nombre; tolera tildes, artículos y pequeños errores de ortografía, con pista opcional que vale medio punto).
- **Categorías:** Chile autóctono, Sudamérica, África, Asia y Oceanía, Bosques y hielos del norte, Océanos, Aves del mundo, Reptiles y anfibios, Granja y mascotas, y Todas.
- **Fotos:** se descargan en el navegador desde la [API de iNaturalist](https://api.inaturalist.org/v1/docs/) (gratis, sin clave). Si una especie no tiene foto, se usa el resumen de Wikipedia. Cada foto muestra su autor y licencia.

## Desarrollo

Requiere Node.js 20.19+ o 22.12+.

```sh
npm install
npm run dev       # servidor local
npm run build     # verifica tipos y genera dist/
npm run preview   # sirve dist/
```

## Alternativas incorrectas

Se eligen según qué tan parecido es cada animal al correcto (`src/quiz.ts`, `similarity`): mismo grupo visual (+5), misma familia (+3), mismo orden (+2), misma clase (+1), mismo género (+1), y +1 si es de la misma categoría. La clasificación está en `src/taxonomy.ts`; el *grupo visual* junta animales que se confunden aunque no sean parientes (coipo, castor y nutrias; pingüinos y frailecillo; felinos grandes y pequeños por separado).

Como algunos grupos tienen pocos animales en el juego, `src/lookalikes.ts` agrega unas 300 especies parecidas que **solo aparecen como alternativas** (por ejemplo, Taruca, Muntíaco y Chital para los ciervos).

- **Fácil:** una alternativa parecida y las demás del mismo tipo (aves con aves…).
- **Normal:** las tres del mismo grupo visual.
- **Difícil:** las más cercanas: mismo género o familia primero.

Nunca se muestran juntos dos animales que harían la pregunta ambigua: si un nombre es alias del otro (Chungungo, «nutria marina», y Nutria marina) o si un nombre es el otro con un apellido (Cebra y Cebra de Grévy).

## Agregar animales

Edita `src/animals.ts`. Cada animal necesita su nombre en español, su nombre científico (para buscar la foto) y, opcionalmente, otros nombres aceptados en `aliases`. Si el género es nuevo, agrégalo en `src/taxonomy.ts`. Para sumar alternativas parecidas, agrégalas en `src/lookalikes.ts`.

## Publicación

El sitio se publica en GitHub Pages con una GitHub Action en cada push a `main` (`.github/workflows/deploy.yml`). En *Settings → Pages → Build and deployment → Source* debe estar seleccionado **GitHub Actions**.
