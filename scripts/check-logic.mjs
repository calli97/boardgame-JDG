// Carga el logic.js compilado como lo carga el host (mismo prelude y mismo
// puente, en un contexto aislado de Node) y prueba setup, view y status con
// las opciones por defecto, para cada cantidad de jugadores permitida.
//
// No es goja: para la prueba exacta, con el host compilado,
//   bgh validate dist
import { loadLogicFile, TestMatch, makePlayers } from "@boardgames/testing";
import { readFileSync } from "node:fs";

const file = process.argv[2] ?? "dist/logic.js";
const manifest = JSON.parse(readFileSync("boardgame.json", "utf8"));
const options = {};
for (const o of manifest.options ?? []) options[o.id] = o.default;
for (let n = manifest.players.min; n <= manifest.players.max; n++) {
  const m = new TestMatch(loadLogicFile(file), { players: makePlayers(n, manifest.colors), options, seed: "check-" + n });
  m.status();
  for (const p of [...m.players.map((p) => p.id), null]) m.view(p);
}
console.log(`${file}: carga y arranca con ${manifest.players.min} a ${manifest.players.max} jugadores`);
