// El mapa en unidades del SVG. Los contornos los genera scripts/mapa/mapa.py en
// mapa/trazado.ts; acá están los caminos entre países y los carteles.
import type { ContinentId } from "../logic/map.ts";
import { BRIDGES, PAD, SHAPES, WIDTH } from "./mapa/trazado.ts";

export { COASTS, FRONTIERS, HEIGHT, LAND_LIMITS, MOUNTAINS, PAD, SHAPES, TOUCHING, WIDTH } from "./mapa/trazado.ts";

export type Point = [number, number];
export interface Shape {
  d: string;
  /** Donde van las fichas. */
  center: Point;
  /** Recuadro [x, y, ancho, alto], para dibujar el país solo en su tarjeta. */
  box: [number, number, number, number];
}
export interface Bridge {
  id: string;
  from: Point;
  to: Point;
}

/** Dónde va el nombre de cada continente, en el mar. */
export const CONTINENT_LABELS: Record<ContinentId, { at: Point; lines: string[] }> = {
  amn: { at: [392, 262], lines: ["AMÉRICA", "DEL NORTE"] },
  ams: { at: [100, 462], lines: ["AMÉRICA", "DEL SUR"] },
  eur: { at: [650, 48], lines: ["EUROPA"] },
  asi: { at: [862, 510], lines: ["ASIA"] },
  afr: { at: [505, 610], lines: ["ÁFRICA"] },
  oce: { at: [868, 650], lines: ["OCEANÍA"] },
};
/** La rosa de los vientos. */
export const COMPASS: Point = [1140, 350];

/** Los que se unen dando la vuelta al mundo: [sale por la izquierda, sale por la derecha]. */
export const AROUND: [string, string][] = [["alaska", "kamchatka"], ["chile", "australia"]];
const isAround = (a: string, b: string) => AROUND.some((p) => p.includes(a) && p.includes(b));

/** Líneas punteadas de los límites marítimos. Los que dan la vuelta salen por los costados. */
export const SEA_LINES: Bridge[] = BRIDGES.filter(({ id }) => !isAround(...(id.split("-") as [string, string])));
/** Las salidas por los costados: de qué país salen, a qué altura y a cuáles llevan del otro lado. */
export const EXITS: { from: string; side: "izquierda" | "derecha"; y: number; to: string[] }[] = [];
const addExit = (from: string, side: "izquierda" | "derecha", to: string) => {
  const known = EXITS.find((e) => e.from === from);
  if (known) return void known.to.push(to);
  const [x, y] = SHAPES[from]!.center;
  EXITS.push({ from, side, y, to: [to] });
  SEA_LINES.push({ id: `${from}-borde`, from: [x, y], to: [side === "izquierda" ? -PAD : WIDTH + PAD, y] });
};
for (const [west, east] of AROUND) {
  addExit(west, "izquierda", east);
  addExit(east, "derecha", west);
}

/** Camino de una tropa entre dos limítrofes; `jump` indica que sale por un borde y entra por el otro. */
export function route(from: string, to: string): { points: Point[]; jump: boolean } {
  const [a, b] = [SHAPES[from]!.center, SHAPES[to]!.center];
  if (!isAround(from, to)) return { points: [a, b], jump: false };
  const west = AROUND.some((p) => p[0] === from);
  return { points: [a, [west ? -PAD - 20 : WIDTH + PAD + 20, a[1]], [west ? WIDTH + PAD + 20 : -PAD - 20, b[1]], b], jump: true };
}

/** Cuánto tarda una tropa en ese camino y cuántos saltitos da. */
export function marchTiming(from: string, to: string): { duration: number; hops: number } {
  const { points: p, jump } = route(from, to);
  const length = Math.hypot(p[1]![0] - p[0]![0], p[1]![1] - p[0]![1]) + (jump ? Math.hypot(p[3]![0] - p[2]![0], p[3]![1] - p[2]![1]) : 0);
  const duration = Math.min(1.5, Math.max(0.7, length / 170));
  return { duration, hops: Math.max(2, Math.round(duration / 0.22)) };
}
