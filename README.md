# ¿Qué animal es? 🦙

Juego web para adivinar animales a partir de fotos reales.

- **Dos modos:** *Alternativas* (4 opciones; teclas 1–4) y *Texto libre* (escribes el nombre; tolera tildes, artículos y pequeños errores de ortografía, con pista opcional que vale medio punto).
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

## Agregar animales

Edita `src/animals.ts`. Cada animal necesita su nombre en español, su nombre científico (para buscar la foto) y, opcionalmente, otros nombres aceptados en `aliases`.

## Publicación

El sitio se publica en GitHub Pages con una GitHub Action en cada push a `main` (`.github/workflows/deploy.yml`). En *Settings → Pages → Build and deployment → Source* debe estar seleccionado **GitHub Actions**.
