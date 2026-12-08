import { defineConfig } from "vite";

// Rutas relativas: funciona tanto en https://<usuario>.github.io/animal-quiz/ como en local.
export default defineConfig({
  base: "./",
});
