// Tarjetas de país: una por país más dos comodines, y los canjes.
import { COUNTRY_IDS } from "./map.ts";

export type Symbol = "globo" | "canon" | "galeon" | "comodin";
export const JOKERS = ["comodin1", "comodin2"];

const SYMBOLS: Symbol[] = ["globo", "canon", "galeon"];

/** El reglamento no dice qué símbolo lleva cada país: van repartidos parejo (17, 17 y 16). */
export function symbolOf(card: string): Symbol {
  const i = COUNTRY_IDS.indexOf(card);
  return i < 0 ? "comodin" : SYMBOLS[i % 3]!;
}

/** Tres iguales o los tres distintos; el comodín vale por cualquiera. */
export function isSet(cards: readonly string[]): boolean {
  if (cards.length !== 3) return false;
  const kinds: Symbol[] = [];
  for (const c of cards) {
    const s = symbolOf(c);
    if (s !== "comodin" && kinds.indexOf(s) < 0) kinds.push(s);
  }
  const jokers = cards.filter((c) => symbolOf(c) === "comodin").length;
  return kinds.length <= 1 || kinds.length === 3 - jokers;
}

/** Un canje posible con esas tarjetas, o null. */
export function findSet(cards: readonly string[]): string[] | null {
  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++)
      for (let k = j + 1; k < cards.length; k++) {
        const set = [cards[i]!, cards[j]!, cards[k]!];
        if (isSet(set)) return set;
      }
  return null;
}

/** Ejércitos que da el canje número n (desde 1): 4, 7, 10, 15, 20, 25… */
export function tradeValue(n: number): number {
  return n <= 3 ? 1 + 3 * n : 5 * (n - 1);
}
