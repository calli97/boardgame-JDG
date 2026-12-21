// Objetivos secretos y cuánto falta para cumplirlos.
import { CONTINENTS, CONTINENT_IDS, COUNTRIES, COUNTRY_IDS, areNeighbors, countriesOf, type ContinentId } from "./map.ts";

export const COLORS = ["blanco", "negro", "rojo", "azul", "amarillo", "verde"];
/** Países del objetivo común. */
export const COMMON_GOAL = 30;

type Needs = Partial<Record<ContinentId, number>>;

/** Países que pide cada objetivo de ocupación, por continente. */
export const OCCUPY: Readonly<Record<string, { needs: Needs; triple?: boolean }>> = {
  o1: { needs: { afr: 6, amn: 5, eur: 4 } },
  o2: { needs: { ams: 6, eur: 7 }, triple: true },
  o3: { needs: { asi: 15, ams: 2 } },
  o4: { needs: { eur: 9, asi: 4, ams: 2 } },
  o5: { needs: { amn: 10, oce: 2, asi: 4 } },
  o6: { needs: { oce: 2, afr: 2, ams: 2, eur: 3, amn: 4, asi: 3 } },
  o7: { needs: { oce: 4, amn: 10, eur: 2 } },
  o8: { needs: { ams: 6, afr: 6, asi: 4 } },
  o9: { needs: { oce: 4, afr: 6, amn: 5 } },
};
export const OBJECTIVE_IDS = Object.keys(OCCUPY).concat(COLORS.map((c) => "destruir-" + c));

/**
 * El objetivo que vale para un jugador: el de la tarjeta, o en lo que se
 * convirtió (destruir a otro jugador, u ocupar 24 países).
 */
export type Goal =
  | { kind: "ocupar"; id: string }
  | { kind: "destruir"; player: string }
  | { kind: "cantidad"; n: number };

export interface GoalPart {
  text: string;
  have: number;
  need: number;
}

/** Tres países que se limitan entre sí, los tres con los tres. */
const TRIPLES: string[][] = [];
for (const a of COUNTRY_IDS)
  for (const b of COUNTRIES[a]!.borders)
    for (const c of COUNTRIES[b]!.borders) if (a < b && b < c && areNeighbors(a, c)) TRIPLES.push([a, b, c]);

/**
 * Objetivo 2: el trío va aparte de América del Sur (que ya hay que tenerla
 * entera) y de los 7 países de Europa. Devuelve cuántos países del mejor trío
 * posible ya son propios.
 */
function bestTriple(mine: (id: string) => boolean): number {
  const europe = countriesOf("eur").filter(mine).length;
  let best = 0;
  for (const t of TRIPLES) {
    if (t.some((id) => COUNTRIES[id]!.continent === "ams")) continue;
    const have = t.filter(mine);
    const fromEurope = have.filter((id) => COUNTRIES[id]!.continent === "eur").length;
    // Los de Europa cuentan solo si sobran después de separar los 7.
    const spare = Math.max(0, europe - 7);
    best = Math.max(best, have.length - Math.max(0, fromEurope - spare));
  }
  return best;
}

export function goalParts(goal: Goal, mine: (id: string) => boolean, destroyed: boolean): GoalPart[] {
  if (goal.kind === "destruir") return [{ text: "Sacarle su último país", have: destroyed ? 1 : 0, need: 1 }];
  if (goal.kind === "cantidad") return [{ text: "Países", have: Math.min(goal.n, COUNTRY_IDS.filter(mine).length), need: goal.n }];
  const o = OCCUPY[goal.id]!;
  const parts: GoalPart[] = [];
  for (const k of CONTINENT_IDS) {
    const need = o.needs[k];
    if (need) parts.push({ text: CONTINENTS[k].name, have: Math.min(need, countriesOf(k).filter(mine).length), need });
  }
  if (o.triple) parts.push({ text: "Otros 3 limítrofes entre sí", have: bestTriple(mine), need: 3 });
  return parts;
}

export const isDone = (parts: readonly GoalPart[]): boolean => parts.every((p) => p.have >= p.need);

/** Texto de un objetivo de ocupación, como en la tarjeta. */
export function occupyText(id: string): string {
  const o = OCCUPY[id]!;
  const parts: string[] = [];
  for (const k of CONTINENT_IDS) {
    const n = o.needs[k];
    if (n && n === countriesOf(k).length) parts.unshift(CONTINENTS[k].name);
    else if (n) parts.push(`${n} países de ${CONTINENTS[k].name}`);
  }
  if (o.triple) parts.push("3 países limítrofes entre sí en cualquier otro lugar del mapa");
  return "Ocupar " + parts.slice(0, -1).join(", ") + " y " + parts[parts.length - 1]! + ".";
}
