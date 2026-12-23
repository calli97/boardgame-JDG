// Contornos del mapa a partir de grid.ts. Cada frontera entre dos países se
// calcula una sola vez y la usan los dos, así que encajan sin huecos.
import { COUNTRIES, COUNTRY_IDS, type ContinentId } from "../logic/map.ts";
import { GRID, LEGEND } from "./grid.ts";

export type Point = [number, number];
/** Lado de cada letra del dibujo, en unidades del SVG. */
const CELL = 24;
const ROWS = GRID.length;
const COLS = GRID[0]!.length;
export const WIDTH = COLS * CELL;
export const HEIGHT = ROWS * CELL;

export const cellAt = (x: number, y: number): string | null => LEGEND[GRID[y]?.[x] ?? "."] ?? null;

const cellsOf: Record<string, Point[]> = {};
for (const id of COUNTRY_IDS) cellsOf[id] = [];
GRID.forEach((row, y) => [...row].forEach((_, x) => cellAt(x, y) && cellsOf[cellAt(x, y)!]!.push([x, y])));

/** Número fijo entre -1 y 1 para cada vértice: la costa irregular es siempre la misma. */
function noise(x: number, y: number, salt: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}
const jitter = ([x, y]: Point): Point => [(x + noise(x, y, 1) * 0.24) * CELL, (y + noise(x, y, 2) * 0.24) * CELL];

/** Redondea una línea dejando fijos los extremos (Chaikin). */
function smooth(line: Point[], closed: boolean): Point[] {
  let pts = line;
  for (let round = 0; round < 3; round++) {
    const out: Point[] = closed ? [] : [pts[0]!];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i]!, pts[i + 1]!];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    out.push(closed ? out[0]! : pts[pts.length - 1]!);
    pts = out;
  }
  return pts;
}

interface Arc {
  /** Países a cada lado; null es mar. */
  sides: [string | null, string | null];
  start: string;
  end: string;
  line: Point[];
}

function buildArcs(): Arc[] {
  const key = (p: Point) => p.join(",");
  interface Edge { a: Point; b: Point; pair: string; sides: [string | null, string | null] }
  const at = new Map<string, Edge[]>();
  const edges: Edge[] = [];
  const add = (a: Point, b: Point, s: string | null, t: string | null) => {
    if (s === t) return;
    const e: Edge = { a, b, sides: [s, t], pair: [s ?? "", t ?? ""].sort().join("|") };
    edges.push(e);
    for (const p of [a, b]) at.set(key(p), [...(at.get(key(p)) ?? []), e]);
  };
  for (let y = 0; y <= ROWS; y++)
    for (let x = 0; x <= COLS; x++) {
      add([x, y], [x + 1, y], cellAt(x, y - 1), cellAt(x, y));
      add([x, y], [x, y + 1], cellAt(x - 1, y), cellAt(x, y));
    }
  const used = new Set<Edge>();
  const isJunction = (p: Point) => at.get(key(p))!.length !== 2;
  const follow = (first: Edge, from: Point): Arc => {
    const pts = [from];
    let edge: Edge | undefined = first;
    let p = from;
    while (edge) {
      used.add(edge);
      p = key(edge.a) === key(p) ? edge.b : edge.a;
      pts.push(p);
      edge = isJunction(p) ? undefined : at.get(key(p))!.find((e) => !used.has(e));
    }
    const closed = key(from) === key(p) && !isJunction(p);
    return { sides: first.sides, start: key(from), end: key(p), line: smooth(pts.map(jitter), closed) };
  };
  const arcs: Arc[] = [];
  for (const e of edges) for (const p of [e.a, e.b]) if (!used.has(e) && isJunction(p)) arcs.push(follow(e, p));
  for (const e of edges) if (!used.has(e)) arcs.push(follow(e, e.a)); // islas de un solo país
  return arcs;
}

const ARCS = buildArcs();
const path = (pts: Point[], move = true) => pts.map((p, i) => `${i ? "L" : move ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");

function outline(id: string): string {
  const mine = ARCS.filter((a) => a.sides.includes(id));
  let d = "";
  while (mine.length) {
    const first = mine.shift()!;
    d += path(first.line);
    let end = first.end;
    while (end !== first.start) {
      const i = mine.findIndex((a) => a.start === end || a.end === end);
      const next = mine.splice(i, 1)[0]!;
      const forward = next.start === end;
      d += path(forward ? next.line : next.line.slice().reverse(), false);
      end = forward ? next.end : next.start;
    }
    d += "Z";
  }
  return d;
}

/** El punto más adentro del país: ahí van las fichas. */
function middle(id: string): Point {
  let best: Point = [0, 0];
  let score = -Infinity;
  const [xs, ys] = [cellsOf[id]!.map((c) => c[0]), cellsOf[id]!.map((c) => c[1])];
  const cx = xs.reduce((a, b) => a + b, 0) / xs.length + 0.5;
  const cy = ys.reduce((a, b) => a + b, 0) / ys.length + 0.5;
  for (const [x, y] of cellsOf[id]!)
    for (const p of [[x + 0.5, y + 0.5], [x, y + 0.5], [x + 0.5, y], [x, y]] as Point[]) {
      if (cellAt(Math.floor(p[0] - 0.01), Math.floor(p[1] - 0.01)) !== id) continue;
      let room = Infinity;
      for (let v = y - 4; v <= y + 4; v++)
        for (let u = x - 4; u <= x + 4; u++) {
          if (cellAt(u, v) === id) continue;
          const dx = Math.max(u - p[0], 0, p[0] - u - 1);
          const dy = Math.max(v - p[1], 0, p[1] - v - 1);
          room = Math.min(room, Math.hypot(dx * 0.8, dy)); // el nombre pide ancho
        }
      const s = Math.min(room, 1.6) - Math.hypot(p[0] - cx, p[1] - cy) * 0.12;
      if (s > score) [score, best] = [s, p];
    }
  return [best[0] * CELL, best[1] * CELL];
}

export interface Shape {
  d: string;
  center: Point;
  /** Recuadro [x, y, ancho, alto], para dibujar el país solo en su tarjeta. */
  box: [number, number, number, number];
}
export const SHAPES: Record<string, Shape> = {};
for (const id of COUNTRY_IDS) {
  const xs = cellsOf[id]!.map((c) => c[0]);
  const ys = cellsOf[id]!.map((c) => c[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  SHAPES[id] = { d: outline(id), center: middle(id), box: [x * CELL, y * CELL, (Math.max(...xs) - x + 1) * CELL, (Math.max(...ys) - y + 1) * CELL] };
}

/** Costas y fronteras entre continentes, por continente. */
export const COASTS: { continent: ContinentId; d: string }[] = [];
for (const a of ARCS) {
  const ks = [...new Set(a.sides.map((s) => (s ? COUNTRIES[s]!.continent : null)))];
  if (ks.length === 2) for (const k of ks) if (k) COASTS.push({ continent: k, d: path(a.line) });
}

/** Pares de países que se tocan en el dibujo. */
export const TOUCHING = new Set(ARCS.filter((a) => a.sides[0] && a.sides[1]).map((a) => [...a.sides].sort().join("-")));

/** Los que se unen dando la vuelta al mundo: [sale por la izquierda, sale por la derecha]. */
export const AROUND: [string, string][] = [["alaska", "kamchatka"], ["chile", "australia"]];
/** Mar de más a los costados: despega las costas del borde y deja lugar a los carteles de los saltos. */
export const PAD = 52;
const isAround = (a: string, b: string) => AROUND.some((p) => p.includes(a) && p.includes(b));

/** Líneas punteadas de los límites marítimos. */
export const SEA_LINES: { id: string; from: Point; to: Point }[] = [];
for (const a of COUNTRY_IDS)
  for (const b of COUNTRIES[a]!.borders) {
    if (a > b || TOUCHING.has(`${a}-${b}`) || isAround(a, b)) continue;
    let best: [Point, Point] | null = null;
    let score = Infinity;
    for (const p of cellsOf[a]!)
      for (const q of cellsOf[b]!) {
        const dist = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (dist >= score) continue;
        let blocked = 0;
        for (let t = 0; t <= 1; t += 0.05) {
          const c = cellAt(Math.floor(p[0] + 0.5 + (q[0] - p[0]) * t), Math.floor(p[1] + 0.5 + (q[1] - p[1]) * t));
          if (c && c !== a && c !== b) blocked++;
        }
        if (dist + blocked * 2 < score) [score, best] = [dist + blocked * 2, [p, q]];
      }
    const mid = (c: Point): Point => [(c[0] + 0.5) * CELL, (c[1] + 0.5) * CELL];
    SEA_LINES.push({ id: `${a}-${b}`, from: mid(best![0]), to: mid(best![1]) });
  }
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
