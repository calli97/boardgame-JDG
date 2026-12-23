import { test } from "node:test";
import assert from "node:assert/strict";
import { COUNTRIES, COUNTRY_IDS } from "../logic/map.ts";
import { cellAt, EXITS, SEA_LINES, SHAPES, TOUCHING, AROUND } from "./map.ts";

test("en el dibujo solo se tocan países que limitan, y los demás límites tienen línea punteada", () => {
  for (const pair of TOUCHING) {
    const [a, b] = pair.split("-") as [string, string];
    assert.ok(COUNTRIES[a]!.borders.includes(b), `${pair} se tocan pero no limitan`);
  }
  for (const a of COUNTRY_IDS)
    for (const b of COUNTRIES[a]!.borders) {
      const pair = [a, b].sort().join("-");
      const around = AROUND.some((p) => p.includes(a) && p.includes(b));
      assert.ok(around || TOUCHING.has(pair) || SEA_LINES.some((l) => l.id === pair), `falta unir ${pair}`);
    }
});

test("cada país tiene contorno y su ficha cae adentro", () => {
  for (const id of COUNTRY_IDS) {
    const { d, center } = SHAPES[id]!;
    assert.match(d, /^M.*Z$/);
    assert.ok(!d.includes("NaN"));
    assert.equal(cellAt(Math.floor(center[0] / 24 - 0.01), Math.floor(center[1] / 24 - 0.01)), id);
  }
});

test("cada salto de un borde al otro tiene su cartel en las dos puntas, sobre el mar", () => {
  for (const [west, east] of AROUND) {
    assert.ok(EXITS.some((e) => e.from === west && e.side === "izquierda" && e.to.includes(east)), `${west} no dice ${east}`);
    assert.ok(EXITS.some((e) => e.from === east && e.side === "derecha" && e.to.includes(west)), `${east} no dice ${west}`);
  }
  // Entran dos nombres por salida: uno arriba de la línea y otro abajo.
  for (const e of EXITS) assert.ok(e.to.length <= 2, e.from);
});
