import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTINENT_IDS, COUNTRIES, COUNTRY_IDS } from "../logic/map.ts";
import { COASTS, EXITS, LAND_LIMITS, SEA_LINES, SHAPES, TOUCHING, AROUND } from "./map.ts";

test("en el dibujo solo se tocan países que limitan, y los demás límites tienen línea punteada", () => {
  for (const pair of TOUCHING) {
    const [a, b] = pair.split("-") as [string, string];
    assert.ok(COUNTRIES[a]!.borders.includes(b), `${pair} se tocan pero no limitan`);
  }
  for (const a of COUNTRY_IDS)
    for (const b of COUNTRIES[a]!.borders) {
      const pair = [a, b].sort().join("-");
      const around = AROUND.some((p) => p.includes(a) && p.includes(b));
      assert.ok(!around || !SEA_LINES.some((l) => l.id === pair), `${pair} cruza todo el mapa`);
      assert.ok(around || TOUCHING.has(pair) || SEA_LINES.some((l) => l.id === pair), `falta unir ${pair}`);
    }
});

/** Si una horizontal desde el punto cruza el contorno una cantidad impar de veces. */
function inside([x, y]: [number, number], d: string): boolean {
  let odd = false;
  for (const ring of d.split("Z").filter(Boolean)) {
    const pts = ring.slice(1).split("L").map((p) => p.split(" ").map(Number) as [number, number]);
    pts.forEach(([ax, ay], i) => {
      const [bx, by] = pts[(i + 1) % pts.length]!;
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
    });
  }
  return odd;
}

test("cada país tiene contorno y su ficha cae adentro", () => {
  for (const id of COUNTRY_IDS) {
    const { d, center } = SHAPES[id]!;
    assert.match(d, /^M.*Z$/);
    assert.ok(!d.includes("NaN"));
    assert.ok(inside(center, d), `la ficha de ${id} cae afuera`);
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

test("cada continente tiene su costa, y los que se tocan por tierra, su límite", () => {
  assert.deepEqual(COASTS.map((c) => c.continent).sort(), [...CONTINENT_IDS].sort());
  const byLand = new Set<string>();
  for (const pair of TOUCHING) {
    const [a, b] = pair.split("-").map((id) => COUNTRIES[id]!.continent) as [string, string];
    if (a !== b) byLand.add([a, b].sort().join("-"));
  }
  assert.deepEqual(LAND_LIMITS.map((l) => [...l.between].sort().join("-")).sort(), [...byLand].sort());
});
