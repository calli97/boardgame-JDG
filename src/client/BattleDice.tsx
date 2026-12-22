// Los dados. En el ataque hay un vaso de cada lado: cada uno tira los suyos y
// quedan ordenados en pares para ver quién pierde en cada uno.
import { useEffect, useState } from "react";
import * as m from "motion/react-m";
import { COUNTRIES } from "../logic/map.ts";
import type { GameEvent, Roll } from "../logic/game.ts";
import { PLAYER_COLORS } from "./colors.ts";
import { DieFace } from "./Die.tsx";

/** La tirada de un lado: sacude el vaso, los dados salen en OUT y quedan quietos en REST. */
export const THROW = 1.35;
const OUT = 0.5;
const REST = 1.2;
/** Lo que se mira el resultado. */
export const VERDICT = 1.7;
const PIVOT = { transformBox: "view-box", originX: "0px", originY: "0px" } as const;
const SKIN = "#f2c29b";
const SKIN_LINE = "#a86f48";

/** Mano con vaso. El (0, 0) es el agarre; la boca del vaso mira hacia arriba. */
export function CupHand({ sleeve }: { sleeve: string }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M52 -22 L104 -26 L104 34 L52 28 Z" fill={SKIN} stroke={SKIN_LINE} strokeWidth={2.5} />
      <path d="M96 -36 L900 -86 L900 98 L96 44 Q90 4 96 -36 Z" fill={sleeve} stroke="#0006" strokeWidth={2.5} />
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

/** Alto de cada fila: con 4 dados van más juntas. */
const rowY = (i: number, rows: number) => (rows > 3 ? 84 + i * 60 : 92 + i * 74);

function BattleDie({ roll, row, rows, rolling, lost, kind }: { roll: number; row: number; rows: number; rolling: boolean; lost?: boolean | null; kind: "ataque" | "defensa" }) {
  const face = useRollingFace(roll, rolling ? REST - 0.1 : 0);
  const y = rowY(row, rows);
  const size = rows > 3 ? 0.8 : 1;
  const compared = { delay: 0.1 + row * 0.15, duration: 0.2 };
  return (
    <>
      <m.g
        style={PIVOT}
        initial={rolling ? { x: 128, y: 96, rotate: 0, scale: 0.6, opacity: 0 } : false}
        animate={{
          x: [128, 128, 96, 70, 52, 52], y: [96, 96, y + 26, y - 14, y + 4, y],
          rotate: [0, 0, -200 - row * 60, -380 - row * 40, -540, -720], scale: [0.6, 0.7, size, size, size, size], opacity: [0, 1, 1, 1, 1, 1],
        }}
        transition={rolling ? { duration: REST - OUT, delay: OUT, times: [0, 0.03, 0.4, 0.6, 0.82, 1], ease: "linear" } : { duration: 0 }}
      >
        <m.g animate={{ opacity: lost ? 0.35 : 1 }} transition={compared}>
          <DieFace n={rolling ? face : roll} kind={kind} />
        </m.g>
      </m.g>
      {lost === false && (
        <m.rect
          x={52 - 36 * size} y={y - 36 * size} width={72 * size} height={75 * size} rx={16} fill="none" stroke="#1d8a4a" strokeWidth={5}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={compared}
        />
      )}
    </>
  );
}

type SideState = "espera" | "tira" | "quieto";
interface SideProps {
  state: SideState;
  dice: number[];
  /** Filas de la mesa, y los dados del otro lado cuando se comparan. */
  rows: number;
  other: number[] | null;
  sleeve: string;
  kind: "ataque" | "defensa";
}

/** Un lado de la mesa: el centro es x = 0 y la mano entra desde x positivo. */
function Side({ state, dice, rows, other, sleeve, kind }: SideProps) {
  const lost = (i: number) => (!other || i >= Math.min(dice.length, other.length) ? null : kind === "ataque" ? dice[i]! <= other[i]! : dice[i]! < other[i]!);
  return (
    <>
      {dice.map((d, i) => <BattleDie key={i} roll={d} row={i} rows={rows} rolling={state === "tira"} lost={lost(i)} kind={kind} />)}
      {state === "espera" && (
        <m.g style={PIVOT} initial={{ x: 420, y: 90 }} animate={{ x: 170, y: 160 }} transition={{ duration: 0.3 }}>
          <g className="cup-waiting"><CupHand sleeve={sleeve} /></g>
        </m.g>
      )}
      {state === "tira" && (
        <m.g
          style={PIVOT} initial={{ x: 170, y: 160, rotate: 0 }}
          animate={{ x: [170, 158, 186, 158, 186, 175, 175, 175, 460], y: [160, 134, 164, 134, 164, 146, 128, 128, 60], rotate: [0, -12, 10, -12, 10, 0, -112, -112, -60] }}
          transition={{ duration: THROW, times: [0, 0.07, 0.14, 0.21, 0.28, 0.32, OUT / THROW, 0.5, 0.75], ease: "easeInOut" }}
        >
          <CupHand sleeve={sleeve} />
        </m.g>
      )}
    </>
  );
}

const losses = (n: number) => (n === 0 ? "no pierde nada" : `pierde ${n}`);
const diceText = (n: number) => (n === 1 ? "1 dado" : `${n} dados`);

export interface BattleDiceProps {
  roll: Roll;
  /** Quién está tirando en este momento. */
  throwing: string | null;
  /** Cuando ya tiraron los dos: quién perdió qué. */
  result: Extract<GameEvent, { type: "ataque" }> | null;
  nameOf: (player: string) => string;
  colorOf: (player: string) => string;
}

export function BattleDice({ roll, throwing, result: e, nameOf, colorOf }: BattleDiceProps) {
  const { player, defender, from, to } = roll.attack!;
  const rows = Math.max(roll.count[player]!, roll.count[defender]!);
  const side = (p: string, kind: "ataque" | "defensa") => {
    const dice = roll.dice[p] ?? [];
    const state = p === throwing ? "tira" : dice.length ? "quieto" : "espera";
    return <Side key={p + state} state={state} dice={dice} rows={rows} other={e ? (p === player ? e.defense : e.attack) : null} sleeve={PLAYER_COLORS[colorOf(p)]!} kind={kind} />;
  };
  const show = (p: string) => (roll.dice[p] && p !== throwing ? roll.dice[p]!.join(", ") : "falta tirar");
  const name = (id: string) => COUNTRIES[id]!.name;
  return (
    <svg viewBox="-300 0 600 340" role="img" aria-label={`${nameOf(player)} ataca ${name(to)} desde ${name(from)}: ${show(player)} contra ${show(defender)}`}>
      <g transform="scale(-1 1)">{side(player, "ataque")}</g>
      {side(defender, "defensa")}
      {/* Encima de las manos, que al volcar el vaso pasan por ahí. */}
      <text className="scene-title" x={-285} y={24}>{name(from)}</text>
      <text className="scene-sub" x={-285} y={47}>{nameOf(player)} · {diceText(roll.count[player]!)}</text>
      <text className="scene-title" x={285} y={24} textAnchor="end">{name(to)}</text>
      <text className="scene-sub" x={285} y={47} textAnchor="end">{nameOf(defender)} · {diceText(roll.count[defender]!)}</text>
      <text className="scene-vs" y={32} textAnchor="middle">⚔</text>
      {e && (
        <m.g initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, duration: 0.2 }}>
          <text className="scene-title" x={-285} y={328}>{losses(e.attackLoss)}</text>
          <text className="scene-title" x={285} y={328} textAnchor="end">{e.eliminated ? "¡eliminado!" : e.conquered ? "¡país conquistado!" : losses(e.defenseLoss)}</text>
        </m.g>
      )}
    </svg>
  );
}

/** La mesa cuando tira uno cada uno, para ver quién empieza. */
export function RoundDice({ roll, throwing, marked, nameOf, colorOf }: Pick<BattleDiceProps, "roll" | "throwing" | "nameOf" | "colorOf"> & { marked: string[] }) {
  return (
    <div className="starter">
      {Object.keys(roll.count).map((p) => {
        const die = roll.dice[p]?.[0];
        return (
          <div key={p}>
            <div className="starter-dice">
              {die === undefined ? (
                <svg className="cup-small" viewBox="-60 -85 210 165" aria-label="falta tirar"><g className="cup-waiting"><CupHand sleeve={PLAYER_COLORS[colorOf(p)]!} /></g></svg>
              ) : (
                <LooseDie key={p === throwing ? "tira" : "quieto"} roll={die} rolling={p === throwing} marked={marked.includes(p)} />
              )}
            </div>
            <span><i className="dot" style={{ background: PLAYER_COLORS[colorOf(p)] }} /> {nameOf(p)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Dado suelto: el marcado se agranda. */
function LooseDie({ roll, rolling, marked }: { roll: number; rolling: boolean; marked: boolean }) {
  const face = useRollingFace(roll, rolling ? 0.8 : 0);
  return (
    <m.svg
      viewBox="-36 -36 72 76" width={54} role="img" aria-label={String(roll)}
      initial={rolling ? { rotate: 0, y: -60, opacity: 0 } : false}
      animate={rolling ? { rotate: [0, 260, 540, 720], y: [-60, 0, -18, 0], opacity: 1 } : { rotate: 0, y: 0, opacity: 1, scale: marked ? [1, 1.35, 1.2] : 1 }}
      transition={{ duration: rolling ? 0.9 : 0.4, ease: "easeOut" }}
    >
      <DieFace n={rolling ? face : roll} kind={marked ? "ataque" : "defensa"} />
    </m.svg>
  );
}
