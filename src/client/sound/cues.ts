// Qué suena en cada paso de la animación, y a los cuántos segundos. Los tiempos
// son los de cada escena: si cambia una animación, cambia acá.
import type { GameEvent } from "../../logic/game.ts";
import type { Step } from "../effects.ts";
import { marchTiming } from "../map.ts";

export type Sound =
  | "vaso" | "dado1" | "dado2" | "dado3" | "espadas1" | "espadas2" | "espadas3" | "conquista" | "rechazo"
  | "ataque" | "colocacion" | "turno" | "miTurno" | "etapa" | "eliminado" | "paso1" | "paso2" | "tropa" | "carta" | "monedas" | "victoria";

export interface Cue {
  sound: Sound;
  /** Segundos desde que empieza el paso. */
  at: number;
  gain?: number;
}

const DICE = ["dado1", "dado2", "dado3"] as const;
const SWORDS = ["espadas1", "espadas2", "espadas3"] as const;

function noticeCues(n: Extract<Step, { type: "cartel" }>["notice"], me: string | null): Cue[] {
  switch (n.kind) {
    case "turno":
    case "etapa": {
      const mine = n.kind === "turno" && n.player === me;
      const placing = n.stage === "inicio" || n.stage === "incorporar";
      return [
        ...(mine ? [{ sound: "miTurno", at: 0 } as const] : []),
        ...(placing ? [{ sound: "colocacion", at: mine ? 0.7 : 0, gain: mine ? 1 : 0.7 } as const] : []),
        ...(!mine && !placing ? [{ sound: n.kind, at: 0 } as const] : []),
      ];
    }
    case "ataque":
      return [{ sound: "ataque", at: 0 }];
    case "afuera":
    case "eliminado":
      return [{ sound: "eliminado", at: 0 }];
  }
}

export function cuesOf(step: Step, me: string | null): Cue[] {
  switch (step.type) {
    case "cartel":
      return noticeCues(step.notice, me);
    case "tirada": {
      const { roll, player } = step.event;
      const dice = roll.dice[player]!.length;
      if (roll.kind !== "ataque") return [{ sound: "dado1", at: 0.3 }];
      // El vaso, y cada dado cuando toca la mesa.
      return [{ sound: "vaso", at: 0 }, ...Array.from({ length: dice }, (_, i) => ({ sound: DICE[i % 3]!, at: 0.72 + i * 0.05, gain: 0.85 }))];
    }
    case "dados": {
      const e = step.event;
      const pairs = Math.min(e.attack.length, e.defense.length);
      return [
        ...Array.from({ length: pairs }, (_, i) => ({ sound: SWORDS[i % 3]!, at: 0.1 + i * 0.15 })),
        { sound: e.conquered ? "conquista" : "rechazo", at: 0.65 },
      ];
    }
    case "ronda":
      return [{ sound: step.why === "empieza" ? "conquista" : "turno", at: 0.1 }];
    case "marcha": {
      const { duration, hops } = marchTiming(step.from, step.to);
      return Array.from({ length: hops }, (_, i) => ({ sound: i % 2 ? "paso2" : "paso1", at: ((i + 0.9) * duration) / hops }));
    }
    case "colocar":
      return Object.keys(step.puts).map((_, i, all) => ({ sound: "tropa", at: i * Math.min(0.14, 1 / all.length) + 0.34 }));
    case "robar":
      return [{ sound: "carta", at: 0.2 }, ...(step.event.card ? [{ sound: "carta", at: 0.6 } as const] : [])];
    case "usar":
      return [{ sound: "carta", at: 0 }];
    case "canje":
      return [...[0, 0.12, 0.24].map((at) => ({ sound: "carta", at }) as const), { sound: "monedas", at: 1.65 }];
    case "victoria":
      return [{ sound: "victoria", at: 0.1 }];
  }
}

/** Lo que se acaba de poner en el mapa, que no pasa por los pasos: cae con `Landing`. */
export function placingCues(events: GameEvent[]): Cue[] {
  return events.flatMap((e): Cue[] => (e.type === "colocar" && e.n > 0 ? [{ sound: "tropa", at: 0.27 }] : []));
}
