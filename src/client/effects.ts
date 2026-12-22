// Qué animar en cada jugada. Una jugada puede tener varios pasos (los dados y
// después la tropa que entra), y cada paso dice cómo se ve el mapa mientras dura.
import { CARD_BONUS, toPlace, type GameEvent, type Roll, type View } from "../logic/game.ts";

export interface MapState {
  owner: Record<string, string>;
  armies: Record<string, number>;
}
type Of<T extends GameEvent["type"]> = Extract<GameEvent, { type: T }>;
/** Las etapas que se anuncian. Tirar los dados u ocupar son parte de la que está en curso. */
export type Stage = "sorteo" | "inicio" | "incorporar" | "atacar" | "reagrupar" | "tarjeta";
/** Un cartel grande sobre el mapa, que ven todos. */
export type Notice =
  /** `armies`: los que tiene para poner. */
  | { kind: "turno" | "etapa"; player: string; stage: Stage; armies: number }
  | { kind: "ataque"; event: Of<"anuncio"> }
  | { kind: "eliminado"; player: string; by: string };
export type Step = { map: MapState } & (
  | { type: "cartel"; notice: Notice }
  | { type: "tirada"; event: Of<"tirada"> }
  /** Se comparan los dados del ataque. */
  | { type: "dados"; event: Of<"ataque">; roll: Roll }
  /** Se ve quién sacó el más alto. */
  | { type: "ronda"; roll: Roll; why: "desempate" | "empieza"; players: string[] }
  | { type: "marcha"; player: string; from: string; to: string; n: number }
  | { type: "colocar"; player: string; puts: Record<string, number> }
  | { type: "robar"; event: Of<"robar"> }
  | { type: "usar"; event: Of<"usar"> }
  | { type: "canje"; event: Of<"canje"> }
  | { type: "victoria"; player: string }
);
export type Effect = Step[];

export function stageOf(v: View): Stage {
  if (v.phase === "dados") return v.lap ? "atacar" : "sorteo";
  return v.phase === "ocupar" || v.phase === "fin" ? "atacar" : v.phase;
}

/** El cartel del turno o la etapa que empieza con esta jugada, si empieza alguna. */
function noticeOf(prev: View, next: View): Notice | null {
  const [from, stage] = [stageOf(prev), stageOf(next)];
  const same = prev.lap === next.lap && prev.initial === next.initial && prev.turn === next.turn;
  if (next.phase === "fin" || stage === "sorteo" || (same && from === stage)) return null;
  // La animación de levantar la tarjeta ya lo cuenta.
  if (stage === "tarjeta" && next.events.some((e) => e.type === "robar")) return null;
  // Las dos rondas de una vuelta las abre el mismo: la de incorporar es otro turno.
  const turn = !same || from === "sorteo" || stage === "incorporar";
  return { kind: turn ? "turno" : "etapa", player: next.turn, stage, armies: toPlace(next) };
}

export function planEffect(prev: View, next: View): Effect | null {
  const before: MapState = { owner: prev.owner, armies: prev.armies };
  const after: MapState = { owner: next.owner, armies: next.armies };
  const steps: Step[] = [];
  let roll: Roll | null = null;
  for (const e of next.events) {
    switch (e.type) {
      case "anuncio": {
        // Insistir con el mismo ataque no lo anuncia otra vez: van directo a los dados.
        const last = prev.events.find((x) => x.type === "ataque");
        const again = last && last.player === e.player && last.defender === e.defender && last.from === e.from && last.to === e.to;
        if (!again) steps.push({ type: "cartel", notice: { kind: "ataque", event: e }, map: before });
        break;
      }
      case "tirada":
        roll = e.roll;
        steps.push({ type: "tirada", event: e, map: before });
        break;
      case "desempate":
        steps.push({ type: "ronda", roll: roll!, why: "desempate", players: e.players, map: before });
        break;
      case "empieza":
        steps.push({ type: "ronda", roll: roll!, why: "empieza", players: [e.player], map: before });
        break;
      case "ataque":
        steps.push({ type: "dados", event: e, roll: roll!, map: before });
        if (e.conquered) {
          // El país queda vacío hasta que entra la primera tropa.
          const map = { owner: prev.owner, armies: { ...next.armies, [e.to]: 0 } };
          steps.push({ type: "marcha", player: e.player, from: e.from, to: e.to, n: 1, map });
        }
        if (e.eliminated) steps.push({ type: "cartel", notice: { kind: "eliminado", player: e.defender, by: e.player }, map: after });
        break;
      case "mover":
        steps.push({ type: "marcha", player: e.player, from: e.from, to: e.to, n: e.n, map: { ...before, armies: { ...prev.armies, [e.from]: next.armies[e.from]! } } });
        break;
      case "robar":
        steps.push({ type: "robar", event: e, map: after });
        break;
      case "usar":
        steps.push({ type: "usar", event: e, map: before }, { type: "colocar", player: e.player, puts: { [e.card]: CARD_BONUS }, map: before });
        break;
      case "canje":
        steps.push({ type: "canje", event: e, map: after });
        break;
    }
  }
  // Colocar no pasa por acá: se ve en el mapa al momento, sin frenar a quien juega.
  const begins = noticeOf(prev, next);
  if (begins) steps.push({ type: "cartel", notice: begins, map: after });
  if (next.winner && !prev.winner) steps.push({ type: "victoria", player: next.winner, map: after });
  return steps.length ? steps : null;
}

/** País en el que pasa el paso, para llevar el mapa hasta ahí en pantallas chicas. */
export function focusOf(step: Step): string | null {
  if (step.type === "marcha") return step.to;
  if (step.type === "cartel") return step.notice.kind === "ataque" ? step.notice.event.to : null;
  if (step.type === "dados") return step.event.to;
  if (step.type === "colocar") return Object.keys(step.puts)[0] ?? null;
  return null;
}
