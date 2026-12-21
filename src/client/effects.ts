// Qué animar en cada jugada. Una jugada puede tener varios pasos (los dados y
// después la tropa que entra), y cada paso dice cómo se ve el mapa mientras dura.
import type { GameEvent, View } from "../logic/game.ts";

export interface MapState {
  owner: Record<string, string>;
  armies: Record<string, number>;
}
type Of<T extends GameEvent["type"]> = Extract<GameEvent, { type: T }>;
export type Step = { map: MapState } & (
  | { type: "dados"; event: Of<"ataque"> }
  | { type: "marcha"; player: string; from: string; to: string; n: number }
  | { type: "colocar"; player: string; puts: Record<string, number> }
  | { type: "sorteo"; event: Of<"sorteo"> }
  | { type: "robar"; event: Of<"robar"> }
  | { type: "usar"; event: Of<"usar"> }
  | { type: "canje"; event: Of<"canje"> }
  | { type: "victoria"; player: string }
);
export type Effect = Step[];

export function planEffect(prev: View, next: View): Effect | null {
  const before: MapState = { owner: prev.owner, armies: prev.armies };
  const after: MapState = { owner: next.owner, armies: next.armies };
  const steps: Step[] = [];
  for (const e of next.events) {
    switch (e.type) {
      case "ataque":
        steps.push({ type: "dados", event: e, map: before });
        if (e.conquered) {
          // El país queda vacío hasta que entra la primera tropa.
          const map = { owner: prev.owner, armies: { ...next.armies, [e.to]: 0 } };
          steps.push({ type: "marcha", player: e.player, from: e.from, to: e.to, n: 1, map });
        }
        break;
      case "mover":
        steps.push({ type: "marcha", player: e.player, from: e.from, to: e.to, n: e.n, map: { ...before, armies: { ...prev.armies, [e.from]: next.armies[e.from]! } } });
        break;
      case "colocar":
        steps.push({ type: "colocar", player: e.player, puts: e.puts, map: before });
        break;
      case "sorteo":
        steps.push({ type: "sorteo", event: e, map: after });
        break;
      case "robar":
        steps.push({ type: "robar", event: e, map: after });
        break;
      case "usar":
        steps.push({ type: "usar", event: e, map: before }, { type: "colocar", player: e.player, puts: { [e.card]: 2 }, map: before });
        break;
      case "canje":
        steps.push({ type: "canje", event: e, map: after });
        break;
    }
  }
  if (next.winner && !prev.winner) steps.push({ type: "victoria", player: next.winner, map: after });
  return steps.length ? steps : null;
}

/** País en el que pasa el paso, para llevar el mapa hasta ahí en pantallas chicas. */
export function focusOf(step: Step): string | null {
  if (step.type === "marcha") return step.to;
  if (step.type === "dados") return step.event.to;
  if (step.type === "colocar") return Object.keys(step.puts)[0] ?? null;
  return null;
}
