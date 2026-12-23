// La mesa de los dados. Queda puesta mientras falte tirar: cada uno tira los
// suyos con el botón (o tocando el vaso) y todos ven cada tirada.
import { useEffect, useRef, useState } from "react";
import * as m from "motion/react-m";
import type { GameEvent, Roll } from "../logic/game.ts";
import { BattleDice, RoundDice } from "./BattleDice.tsx";
import { useTimeout } from "./timing.ts";

/** Segundos que se espera a alguien antes de ofrecerle al admin tirar por él. */
const PATIENCE = 10;

export interface DiceSceneProps {
  roll: Roll;
  throwing: string | null;
  result: Extract<GameEvent, { type: "ataque" }> | null;
  /** Quiénes quedan marcados al terminar una ronda, y por qué. */
  round: { why: "desempate" | "empieza"; players: string[] } | null;
  me: string | null;
  /** Quien mira es el admin: puede tirar por el que no está. */
  admin: boolean;
  /** Los que salieron: sus dados se tiran solos. */
  out: string[];
  busy: boolean;
  nameOf: (player: string) => string;
  colorOf: (player: string) => string;
  onThrow: (player?: string) => void;
  /** Duración del paso en curso, o null si se espera a los jugadores. */
  seconds: number | null;
  stepKey: string;
  onEnd: () => void;
}

const list = (names: string[]) => (names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " y " + names.at(-1));
const TITLES = { inicio: "¿Quién empieza? El más alto", ataque: "" };

export function DiceScene({ roll, throwing, result, round, me, admin, out, busy, nameOf, colorOf, onThrow, seconds, stepKey, onEnd }: DiceSceneProps) {
  useTimeout(onEnd, seconds, stepKey);
  // Centrar la mesa en pantallas chicas: el botón está acá adentro.
  const scene = useRef<HTMLDivElement>(null);
  const mine = me !== null && seconds === null && roll.waiting.includes(me);
  useEffect(() => {
    if (mine) scene.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [mine]);

  const missing = roll.waiting.filter((p) => !out.includes(p));
  const waiting = missing.join();
  const [late, setLate] = useState("");
  useEffect(() => {
    setLate("");
    if (!admin) return;
    const t = setTimeout(() => setLate(waiting), PATIENCE * 1000);
    return () => clearTimeout(t);
  }, [waiting, admin]);

  const names = round ? list(round.players.map(nameOf)) : "";
  const verdict = round && { desempate: `Empate: tiran de nuevo ${names}`, empieza: `Empieza ${names}` }[round.why];
  return (
    <m.div ref={scene} className="scene dice-scene" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      {roll.kind === "ataque" ? (
        <BattleDice roll={roll} throwing={throwing} result={result} nameOf={nameOf} colorOf={colorOf} />
      ) : (
        <>
          <p className="scene-head big">{TITLES[roll.kind]}</p>
          <RoundDice roll={roll} throwing={throwing} marked={round?.players ?? []} nameOf={nameOf} colorOf={colorOf} />
        </>
      )}
      <div className="scene-action">
        {verdict ? <p className="scene-head">{verdict}</p>
          : seconds !== null ? null
          : mine ? <button className="throw" disabled={busy} onClick={() => onThrow()}>🎲 {roll.count[me]! > 1 ? "Tirar los dados" : "Tirar el dado"}</button>
          : (
            <>
              <p className="small">{missing.length > 1 ? "Faltan tirar" : "Falta tirar"}: {list(missing.map(nameOf))}</p>
              {admin && late === waiting && missing.map((p) => <button key={p} className="soft" disabled={busy} onClick={() => onThrow(p)}>Tirar por {nameOf(p)}</button>)}
            </>
          )}
      </div>
    </m.div>
  );
}
