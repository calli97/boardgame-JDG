import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// La UI se sirve en /games/OWNER/REPO/VERSION/client/: rutas relativas.
export default defineConfig({
  root: "src/client",
  base: "./",
  plugins: [react()],
  build: { outDir: "../../dist/client", emptyOutDir: true, target: "es2020", assetsInlineLimit: 0 },
});
