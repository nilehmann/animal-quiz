# ¿Qué animal es?

Juego web para adivinar animales a partir de fotos reales.

- **Alternativas:** 4 opciones por foto (teclas 1–4), con dificultad fácil, normal o difícil.
- **Interfaz:** pensada primero para el celular: alternativas grandes al alcance del pulgar, respuesta en una hoja al pie con la especie correcta, su clase y dónde vive, barra de progreso por pregunta e íconos de [Lucide](https://lucide.dev) (sin emoji). Respeta el modo oscuro y la opción de reducir movimiento.
- **Animales por ronda:** 5, 10, 20 o 30, elegidos al azar dentro de la categoría.
- **Categorías por región:** Chile autóctono, Sudamérica, África, Asia y Oceanía, Bosques y hielos del norte, y Océanos.
- **Categorías por tipo de animal:** Mamíferos, Aves, Reptiles, Anfibios, Peces, Insectos e invertebrados, Granja y mascotas, y Todas (unos 770 animales).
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

Se eligen según qué tan parecido es cada animal al correcto (`src/quiz.ts`, `similarity`): mismo grupo visual (+5) o grupo amplio (+3), misma familia (+3), mismo orden (+2), misma clase (+1), mismo género (+1), y +1 si es de la misma categoría.

La clasificación está en `src/taxonomy.ts`. El *grupo visual* junta animales que se confunden a simple vista aunque no sean parientes (coipo, castor y nutrias; pingüinos y frailecillo) y separa los que, aun siendo parientes, se distinguen de inmediato: felinos grandes y pequeños, ballenas y delfines, koalas y canguros, tucanes y pájaros pequeños, medusas, pulpos y estrellas de mar, etc. Cada grupo fino tiene un *grupo amplio* (elefante → paquidermo, delfín → cetáceo) que sirve de respaldo.

Además de los animales elegidos a mano en `src/animals.ts`, `src/lookalikes.ts` tiene unas 580 especies agrupadas por parecido (por ejemplo, Taruca, Muntíaco y Chital para los ciervos), cada una con las regiones donde vive. Estas especies también se preguntan: entran a la categoría de su región (salvo si su nombre delata otra región) y a la de su tipo de animal. Las categorías por tipo se arman solas según la clase de cada especie (`src/taxonomy.ts`).

Las alternativas se buscan en este orden (en las categorías no geográficas, todas las especies cuentan como «de la región»):

1. Mismo grupo visual y de la región de la categoría.
2. Mismo grupo visual de una región vecina (para Chile, Sudamérica).
3. Mismo grupo visual de otras regiones. Que se vean parecidos importa más que la región: si la respuesta fuera el único elefante entre rinocerontes, se adivinaría sin saber nada.
4. Parientes de la región (misma familia o grupo amplio).
5. Mismo grupo amplio de una región vecina y luego de cualquier región.

En las categorías geográficas nunca se muestra un nombre que delate otra región («africano», «europeo», «de Sumatra», «argentina»…). Los animales domésticos no cuentan como fauna de ninguna región.

- **Fácil:** una alternativa parecida y las demás del mismo tipo (aves con aves…).
- **Normal:** al azar dentro de cada paso del orden anterior, favoreciendo a los más parecidos.
- **Difícil:** siempre los más parecidos de cada paso.

Nunca se muestran juntos dos animales que harían la pregunta ambigua: si un nombre es alias del otro (Chungungo, «nutria marina», y Nutria marina) o si un nombre es el otro con un apellido (Cebra y Cebra de Grévy).

## Agregar animales

Edita `src/animals.ts`. Cada animal necesita su nombre en español, su nombre científico (para buscar la foto) y, opcionalmente, otros nombres en `aliases` (sirven para no mostrar juntas alternativas ambiguas). Si el género es nuevo, agrégalo en `src/taxonomy.ts`. Para que el juego encuentre la foto correcta, agrega el número de la especie en iNaturalist a `src/inat-ids.ts` (es el número de la dirección `inaturalist.org/taxa/<número>`). Si falta, el juego busca la especie por nombre científico y solo acepta esa especie exacta o un sinónimo, nunca otra del mismo género. La forma más fácil de sumar animales es agregarlos a un grupo de `src/lookalikes.ts`: así aparecen como pregunta y como alternativa de los animales parecidos.

## Publicación

El sitio se publica en GitHub Pages con una GitHub Action en cada push a `main` (`.github/workflows/deploy.yml`). En *Settings → Pages → Build and deployment → Source* debe estar seleccionado **GitHub Actions**.
