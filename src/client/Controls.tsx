// El panel de abajo: qué puede hacer el que juega en cada fase.
import type { UseAnimatedGame } from "@boardgames/react";
import { CONTINENTS, CONTINENT_IDS, COUNTRIES } from "../logic/map.ts";
import { attackDice, defenseDice, movable, placementError, type Move, type View } from "../logic/game.ts";
import type { Effect } from "./effects.ts";

const name = (id: string) => COUNTRIES[id]!.name;
const armies = (n: number) => (n === 1 ? "1 ejército" : `${n} ejércitos`);

export interface Selection {
  from: string | null;
  to: string | null;
  puts: Record<string, number>;
  /** Ejércitos por toque al colocar. */
  step: number;
  /** Cuántos mover (null = el máximo). */
  n: number | null;
}
export const EMPTY: Selection = { from: null, to: null, puts: {}, step: 1, n: null };

export const totalOf = (v: View): number => CONTINENT_IDS.reduce((a, k) => a + (v.bonus[k] ?? 0), v.free);
export const placedOf = (puts: Record<string, number>): number => Object.values(puts).reduce((a, b) => a + b, 0);

function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="stepper">
      <button className="soft" aria-label="menos" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output>{value}</output>
      <button className="soft" aria-label="más" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}

interface Props {
  g: UseAnimatedGame<View, Move, Effect>;
  v: View;
  sel: Selection;
  set: (s: Partial<Selection>) => void;
}

export function Controls({ g, v, sel, set }: Props) {
  const send = (move: Move) => g.sendMove(move);
  if (v.phase === "fin") return <p className="hint">Terminó la partida: ganó {g.nameOf(v.winner!)}.</p>;
  if (!g.myTurn) return <p>Juega <b>{g.nameOf(v.turn)}</b>{g.me ? "" : " · estás mirando"}</p>;

  switch (v.phase) {
    case "inicio":
    case "incorporar": {
      const total = totalOf(v);
      const placed = placedOf(sel.puts);
      const error = placementError(v, g.me!, sel.puts);
      const mustTrade = v.phase === "incorporar" && v.rules.mustTrade && v.me!.hand.length >= 5;
      const bonus = CONTINENT_IDS.filter((k) => v.bonus[k]);
      return (
        <>
          <p className="hint">Tocá tus países para poner {armies(total)} · quedan {total - placed}</p>
          {bonus.map((k) => <p key={k} className="small">{v.bonus[k]} van en {CONTINENTS[k].name}, por tenerla completa.</p>)}
          {mustTrade && <p className="small">Con 5 tarjetas o más, primero tenés que canjear.</p>}
          {placed > 0 && (
            <div className="chips">
              {Object.keys(sel.puts).map((id) => (
                <button
                  key={id} className="chip" aria-label={`sacar uno de ${name(id)}`}
                  onClick={() => {
                    const puts = { ...sel.puts, [id]: sel.puts[id]! - 1 };
                    if (!puts[id]) delete puts[id];
                    set({ puts });
                  }}
                >
                  {name(id)} +{sel.puts[id]} ✕
                </button>
              ))}
            </div>
          )}
          <div className="row">
            <button disabled={g.busy || !!error || mustTrade} onClick={() => send({ type: "colocar", puts: sel.puts })}>Confirmar</button>
            <button className="soft" aria-pressed={sel.step === 5} onClick={() => set({ step: sel.step === 1 ? 5 : 1 })}>De a {sel.step}</button>
            {placed > 0 && <button className="soft" onClick={() => set({ puts: {} })}>Borrar</button>}
          </div>
          {placed === total && error && <p className="error">{error}</p>}
        </>
      );
    }

    case "atacar":
    case "reagrupar": {
      const { from, to } = sel;
      const regroup = v.phase === "reagrupar";
      const max = from ? movable(v, from) : 0;
      const n = Math.min(sel.n ?? max, max);
      return (
        <>
          {from && to ? (
            regroup ? (
              <div className="row">
                <span>{name(from)} → {name(to)}</span>
                <Stepper value={n} min={1} max={max} onChange={(x) => set({ n: x })} />
                <button disabled={g.busy} onClick={() => send({ type: "reagrupar", from, to, n })}>Mover {n}</button>
              </div>
            ) : (
              <div className="row">
                <button className="attack" disabled={g.busy} onClick={() => send({ type: "atacar", from, to })}>⚔ Atacar {name(to)} desde {name(from)}</button>
                <span className="small">{attackDice(v.armies[from]!)} contra {defenseDice(v.armies[to]!)} dados</span>
              </div>
            )
          ) : from ? (
            <p className="hint">{regroup ? `¿A qué país vecino tuyo pasan desde ${name(from)}?` : `¿A quién ataca ${name(from)}? Tocá un país vecino.`}</p>
          ) : (
            <p className="hint">{regroup ? "Reagrupá: tocá el país del que salen los ejércitos." : "Atacá: tocá un país tuyo con 2 ejércitos o más."}</p>
          )}
          <div className="row">
            {!regroup && <button className="soft" disabled={g.busy} onClick={() => send({ type: "finAtaque" })}>Pasar a reagrupar</button>}
            <button className={regroup ? "" : "soft"} disabled={g.busy} onClick={() => send({ type: "terminar" })}>
              {v.conquered && v.deckCount > 0 ? "Levantar tarjeta y terminar" : "Terminar turno"}
            </button>
          </div>
        </>
      );
    }

    case "ocupar": {
      const { to, max } = v.pending!;
      const n = Math.min(sel.n ?? max, max);
      return (
        <>
          <p className="hint">¡Conquistaste {name(to)}! ¿Cuántos ejércitos pasan?</p>
          <div className="row">
            {Array.from({ length: max }, (_, i) => i + 1).map((k) => (
              <button key={k} className={k === n ? "" : "soft"} disabled={g.busy} onClick={() => send({ type: "ocupar", n: k })}>{k}</button>
            ))}
          </div>
        </>
      );
    }

    case "tarjeta": {
      const card = v.me!.drawn!;
      const own = v.owner[card] === g.me;
      return (
        <>
          <p className="hint">Sacaste {COUNTRIES[card]?.name ?? "un comodín"}.{own ? " El país es tuyo." : ""}</p>
          <div className="row">
            {own && <button disabled={g.busy} onClick={() => send({ type: "usar", card })}>Mostrarla y poner 2 ejércitos ahí</button>}
            <button className={own ? "soft" : ""} disabled={g.busy} onClick={() => send({ type: "terminar" })}>{own ? "Guardarla y terminar" : "Terminar turno"}</button>
          </div>
        </>
      );
    }
  }
}
