// Compila el juego a dist/:
//   dist/boardgame.json   copia del manifest
//   dist/logic.js         reglas en un solo archivo IIFE ES2017 (corre en goja)
//   dist/client/          UI (Vite)
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const manifest = JSON.parse(readFileSync("boardgame.json", "utf8"));
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");

await build({
  entryPoints: ["src/logic/game.ts"],
  bundle: true,
  format: "iife",
  target: "es2017",
  platform: "neutral",
  outfile: "dist/" + manifest.logic,
  legalComments: "none",
  logLevel: "warning",
});

execFileSync("npx", ["vite", "build", "--logLevel", "warn"], { stdio: "inherit" });
copyFileSync("boardgame.json", "dist/boardgame.json");
execFileSync(process.execPath, ["scripts/check-logic.mjs", "dist/" + manifest.logic], { stdio: "inherit" });
console.log("listo: dist/");
