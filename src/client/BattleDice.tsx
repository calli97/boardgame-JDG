// El ataque: una mano de cada lado sacude su vaso, tira los dados, y quedan
// ordenados en pares para ver quién pierde en cada uno.
import { useEffect, useState } from "react";
import * as m from "motion/react-m";
import type { GameEvent } from "../logic/game.ts";
import { PLAYER_COLORS } from "./colors.ts";
import { DieFace } from "./Die.tsx";

const DURATION = 2.7;
/** Momentos (0..1): los dados salen del vaso, quedan quietos, y se comparan. */
const OUT = 0.33;
const REST = 0.56;
const PIVOT = { transformBox: "view-box", originX: "0px", originY: "0px" } as const;
const SKIN = "#f2c29b";
const SKIN_LINE = "#a86f48";

/** Mano con vaso. El (0, 0) es el agarre; la boca del vaso mira hacia arriba. */
export function CupHand({ sleeve }: { sleeve: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M52 -22 L104 -26 L104 34 L52 28 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth={2.5} />
      <path d="M96 -36 L420 -56 L420 66 L96 44 Q90 4 96 -36 Z" fill={sleeve} stroke="#0006" strokeWidth={2.5} />
      <path d="M96 -36 Q90 4 96 44 L112 45 Q106 4 112 -37 Z" fill="#fff" stroke="#0004" strokeWidth={2} />
      <path d="M66 -30 Q20 -44 6 -20 L8 40 Q40 52 66 34 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth={2.5} />
      <path d="M-46 -62 L-34 58 Q0 70 34 58 L46 -62 Z" fill="#8a4b2a" stroke="#4b2614" strokeWidth={3} />
      <path d="M-46 -62 L-34 58 Q-24 62 -16 63 L-24 -56 Z" fill="#fff" opacity={0.14} />
      <ellipse cx={0} cy={-62} rx={46} ry={13} fill="#3a1c0e" stroke="#4b2614" strokeWidth={3} />
      <path d="M-46 -62 A46 13 0 0 0 46 -62" fill="none" stroke="#b06a3f" strokeWidth={4} />
      {[-26, -7, 12, 30].map((y, i) => (
        <rect key={y} x={-14 + Math.abs(i - 1) * 5} y={y} width={76 - Math.abs(i - 1) * 5} height={19} rx={9.5} fill={SKIN} stroke={SKIN_LINE} strokeWidth={2.5} />
      ))}
      <path d="M57 -22 L78 -22 L78 28 L57 40 Z" fill={SKIN} />
    </g>
  );
}

/** Cara que se ve: cambia mientras rueda y termina en la que salió. */
export function useRollingFace(roll: number, stopAt: number): number {
  const [n, setN] = useState((roll % 6) + 1);
  useEffect(() => {
    const spin = setInterval(() => setN((x) => (x % 6) + 1), 80);
    const stop = setTimeout(() => {
      clearInterval(spin);
      setN(roll);
    }, stopAt * 1000);
    return () => {
      clearInterval(spin);
      clearTimeout(stop);
    };
  }, [roll, stopAt]);
  return n;
}

const rowY = (i: number) => 92 + i * 74;

function RollingDie({ roll, row, lost, kind }: { roll: number; row: number; lost: boolean | null; kind: "ataque" | "defensa" }) {
  const face = useRollingFace(roll, DURATION * (REST - 0.05));
  const y = rowY(row);
  return (
    <>
      <m.g
        style={PIVOT}
        initial={{ x: 128, y: 96, rotate: 0, scale: 0.6, opacity: 0 }}
        animate={{
          x: [128, 128, 96, 70, 52, 52], y: [96, 96, y + 26, y - 14, y + 4, y],
          rotate: [0, 0, -200 - row * 60, -380 - row * 40, -540, -720], scale: [0.6, 0.7, 1, 1, 1, 1], opacity: [0, 1, 1, 1, 1, 1],
        }}
        transition={{ duration: DURATION * (REST - OUT), delay: DURATION * OUT, times: [0, 0.03, 0.4, 0.6, 0.82, 1], ease: "linear" }}
      >
        <m.g initial={{ opacity: 1 }} animate={{ opacity: lost ? 0.35 : 1 }} transition={{ delay: DURATION * (REST + 0.06 + row * 0.06), duration: 0.2 }}>
          <DieFace n={face} kind={kind} />
        </m.g>
      </m.g>
      {lost !== null && !lost && (
        <m.rect
          x={52 - 36} y={y - 36} width={72} height={75} rx={16} fill="none" stroke="#1d8a4a" strokeWidth={5}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: DURATION * (REST + 0.06 + row * 0.06), duration: 0.2 }}
        />
      )}
    </>
  );
}

/** Un lado de la mesa: el centro es x = 0 y la mano entra desde x positivo. */
function Side({ dice, other, sleeve, kind }: { dice: number[]; other: number[]; sleeve: string; kind: "ataque" | "defensa" }) {
  const pairs = Math.min(dice.length, other.length);
  const lost = (i: number) => (i >= pairs ? null : kind === "ataque" ? dice[i]! <= other[i]! : dice[i]! < other[i]!);
  return (
    <>
      {dice.map((d, i) => <RollingDie key={i} roll={d} row={i} lost={lost(i)} kind={kind} />)}
      <m.g
        style={PIVOT} initial={{ x: 420, y: 90, rotate: 0 }}
        animate={{
          x: [420, 180, 168, 192, 168, 192, 180, 180, 180, 460],
          y: [90, 150, 132, 160, 132, 160, 146, 128, 128, 60],
          rotate: [0, 0, -12, 10, -12, 10, 0, -112, -112, -60],
        }}
        transition={{ duration: DURATION, times: [0, 0.08, 0.13, 0.17, 0.21, 0.25, 0.28, OUT, 0.4, 0.54], ease: "easeInOut" }}
      >
        <CupHand sleeve={sleeve} />
      </m.g>
    </>
  );
}

const losses = (n: number) => (n === 0 ? "no pierde nada" : `pierde ${n}`);

export interface BattleDiceProps {
  event: Extract<GameEvent, { type: "ataque" }>;
  attacker: string;
  defender: string;
  from: string;
  to: string;
  colorOf: (player: string) => string;
  onEnd: () => void;
}

export function BattleDice({ event: e, attacker, defender, from, to, colorOf, onEnd }: BattleDiceProps) {
  const verdict = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { delay: DURATION * (REST + 0.2), duration: 0.2 } };
  return (
    <m.div
      className="scene" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: [0, 1, 1, 0], scale: [0.94, 1, 1, 0.98] }}
      transition={{ duration: DURATION, times: [0, 0.05, 0.95, 1] }} onAnimationComplete={onEnd}
    >
      <svg viewBox="-300 0 600 340" role="img" aria-label={`${attacker} atacó ${to} desde ${from}: ${e.attack.join(", ")} contra ${e.defense.join(", ")}`}>
        <g transform="scale(-1 1)"><Side dice={e.attack} other={e.defense} sleeve={PLAYER_COLORS[colorOf(e.player)]!} kind="ataque" /></g>
        <Side dice={e.defense} other={e.attack} sleeve={PLAYER_COLORS[colorOf(e.defender)]!} kind="defensa" />
        {/* Después de las manos: en pantallas chicas pasan por encima de los nombres. */}
        <text className="scene-title" x={-285} y={26}>{from}</text>
        <text className="scene-sub" x={-285} y={45}>{attacker}</text>
        <text className="scene-title" x={285} y={26} textAnchor="end">{to}</text>
        <text className="scene-sub" x={285} y={45} textAnchor="end">{defender}</text>
        <text className="scene-vs" y={32} textAnchor="middle">⚔</text>
        <m.g {...verdict}>
          <text className="scene-title" x={-285} y={322}>{losses(e.attackLoss)}</text>
          <text className="scene-title" x={285} y={322} textAnchor="end">{e.eliminated ? "¡eliminado!" : e.conquered ? "¡país conquistado!" : losses(e.defenseLoss)}</text>
        </m.g>
      </svg>
    </m.div>
  );
}

function StarterDie({ roll, wins }: { roll: number; wins: boolean }) {
  const face = useRollingFace(roll, 1.3);
  return (
    <m.svg
      viewBox="-36 -36 72 76" width={54} aria-hidden="true"
      initial={{ rotate: 0, y: -60, opacity: 0 }} animate={{ rotate: [0, 260, 540, 720], y: [-60, 0, -18, 0], opacity: 1, scale: wins ? [1, 1, 1, 1.25] : 1 }}
      transition={{ duration: 1.4, ease: "easeOut" }}
    >
      <DieFace n={face} kind={wins ? "ataque" : "defensa"} />
    </m.svg>
  );
}

/** El sorteo de quién empieza: un dado por jugador; si empatan, tiran de nuevo. */
export function StarterDraw({ event, nameOf, onEnd }: { event: Extract<GameEvent, { type: "sorteo" }>; nameOf: (p: string) => string; onEnd: () => void }) {
  const lastOf = (p: string) => event.rolls.filter((r) => r.player === p);
  const players = [...new Set(event.rolls.map((r) => r.player))];
  return (
    <m.div className="scene" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 3.4, times: [0, 0.06, 0.95, 1] }} onAnimationComplete={onEnd}>
      <p className="scene-head">¿Quién empieza?</p>
      <div className="starter">
        {players.map((p) => (
          <div key={p}>
            <div className="starter-dice">{lastOf(p).map((r, i) => <StarterDie key={i} roll={r.die} wins={p === event.first} />)}</div>
            <span>{nameOf(p)}</span>
          </div>
        ))}
      </div>
      <m.p className="scene-head" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.7 }}>Empieza {nameOf(event.first)}</m.p>
    </m.div>
  );
}
