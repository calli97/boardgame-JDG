// Jugador automático simple para los tests y las pruebas de la UI: elige
// mirando solo su vista, como un jugador de verdad.
import type { Random } from "@boardgames/logic";
import { findSet } from "./cards.ts";
import { attackDice, movable, type Move, type View } from "./game.ts";
import { CONTINENT_IDS, COUNTRIES, COUNTRY_IDS } from "./map.ts";

export function botMove(v: View, me: string, rng: Pick<Random, "int">): Move {
  const mine = COUNTRY_IDS.filter((id) => v.owner[id] === me);
  const enemies = (id: string) => COUNTRIES[id]!.borders.filter((b) => v.owner[b] !== me);
  const pick = <T>(xs: readonly T[]): T => xs[rng.int(xs.length)]!;

  switch (v.phase) {
    case "inicio":
    case "incorporar": {
      const hand = v.me!.hand;
      const set = findSet(hand.map((c) => c.id));
      if (set && v.phase === "incorporar") return { type: "canjear", cards: set };
      const usable = hand.find((c) => !c.used && v.owner[c.id] === me);
      if (usable && v.phase === "incorporar") return { type: "usar", card: usable.id };
      const puts: Record<string, number> = {};
      const put = (ids: string[], n: number) => {
        const border = ids.filter((id) => enemies(id).length > 0);
        const at = pick(border.length ? border : ids);
        if (n) puts[at] = (puts[at] ?? 0) + n;
      };
      for (const k of CONTINENT_IDS) if (v.bonus[k]) put(mine.filter((id) => COUNTRIES[id]!.continent === k), v.bonus[k]!);
      put(mine, v.free);
      return { type: "colocar", puts };
    }
    case "atacar": {
      const options = mine.flatMap((from) => enemies(from).map((to) => ({ from, to }))).filter(({ from, to }) => attackDice(v.armies[from]!) >= 2 && v.armies[from]! > v.armies[to]!);
      if (options.length) return { type: "atacar", ...pick(options) };
      return { type: "finAtaque" };
    }
    case "ocupar":
      return { type: "ocupar", n: v.pending!.max };
    case "reagrupar": {
      const inner = mine.filter((id) => movable(v, id) > 0 && enemies(id).length === 0);
      const from = inner[0];
      const to = from && COUNTRIES[from]!.borders.find((b) => enemies(b).length > 0);
      if (from && to) return { type: "reagrupar", from, to, n: movable(v, from) };
      return { type: "terminar" };
    }
    default: {
      const d = v.me!.drawn;
      return d && v.owner[d] === me ? { type: "usar", card: d } : { type: "terminar" };
    }
  }
}
