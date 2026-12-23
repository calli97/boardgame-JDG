import { memo, type ReactNode } from "react";
import { COUNTRIES, COUNTRY_IDS } from "../logic/map.ts";
import { CONTINENT_COLORS, PLAYER_COLORS } from "./colors.ts";
import type { MapState } from "./effects.ts";
import { COASTS, EXITS, HEIGHT, PAD, SEA_LINES, SHAPES, WIDTH } from "./map.ts";
import { Troop } from "./Troop.tsx";

const Sea = memo(function Sea() {
  return (
    <>
      <rect x={-PAD} width={WIDTH + 2 * PAD} height={HEIGHT} fill="#a9cfe0" />
      {COASTS.map((c, i) => <path key={i} d={c.d} fill="none" stroke="#d5eaf2" strokeWidth={13} strokeLinejoin="round" />)}
      {SEA_LINES.map((l) => <line key={l.id} x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]} stroke="#24566e" strokeWidth={2.2} strokeDasharray="2 6" strokeLinecap="round" />)}
    </>
  );
});
/** Dónde sigue el camino que se corta en el borde: una flechita y el país del otro lado. */
const Exits = memo(function Exits() {
  return (
    <g className="exits" pointerEvents="none">
      {EXITS.map(({ from, side, y, to }) => {
        const left = side === "izquierda";
        return (
          <g key={from} transform={`translate(${left ? 5 - PAD : WIDTH + PAD - 5} ${y})`} textAnchor={left ? "start" : "end"}>
            <path d={left ? "M9 -6 L0 0 L9 6 Z" : "M-9 -6 L0 0 L-9 6 Z"} />
            {to.map((id, i) => <text key={id} y={i ? 18 : -10}>{COUNTRIES[id]!.name}</text>)}
          </g>
        );
      })}
    </g>
  );
});
const Coasts = memo(function Coasts() {
  return <g pointerEvents="none">{COASTS.map((c, i) => <path key={i} d={c.d} fill="none" stroke={CONTINENT_COLORS[c.continent]} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />)}</g>;
});

export interface BoardProps {
  map: MapState;
  colorOf: (player: string) => string;
  nameOf: (player: string) => string;
  /** Países que se pueden tocar ahora. */
  can: ReadonlySet<string>;
  from: string | null;
  to: string | null;
  /** Ejércitos que se pusieron en este turno: llevan una marca. */
  puts: Record<string, number>;
  onPick: (id: string) => void;
  /** Animaciones, encima de todo. */
  children?: ReactNode;
}

export function Board({ map, colorOf, nameOf, can, from, to, puts, onPick, children }: BoardProps) {
  return (
    <svg className="map" viewBox={`${-PAD} 0 ${WIDTH + 2 * PAD} ${HEIGHT}`} role="group" aria-label="Mapa">
      <Sea />
      {COUNTRY_IDS.map((id) => {
        const owner = map.owner[id]!;
        const active = can.has(id);
        const cls = "country" + (active ? " can" : "") + (id === from ? " from" : "") + (id === to ? " to" : "");
        const label = `${COUNTRIES[id]!.name}, de ${nameOf(owner)}, ${map.armies[id]} ejércitos`;
        return (
          <path
            key={id} className={cls} d={SHAPES[id]!.d} fillRule="evenodd" fill={PLAYER_COLORS[colorOf(owner)]}
            role="button" aria-label={label} aria-disabled={!active} tabIndex={active ? 0 : -1}
            onClick={() => active && onPick(id)}
            onKeyDown={(e) => {
              if (!active || (e.key !== "Enter" && e.key !== " ")) return;
              e.preventDefault();
              onPick(id);
            }}
          />
        );
      })}
      <Coasts />
      <Exits />
      <g pointerEvents="none">
        {[from, to].map((id, i) => id && <path key={i} d={SHAPES[id]!.d} className={i ? "mark to" : "mark from"} />)}
        {COUNTRY_IDS.map((id) => {
          const [x, y] = SHAPES[id]!.center;
          const n = map.armies[id]!;
          return (
            <g key={id} transform={`translate(${x} ${y - 4})`}>
              <text className="country-name" y={28} textAnchor="middle">{COUNTRIES[id]!.name}</text>
              {n > 0 && <Troop color={colorOf(map.owner[id]!)} n={n} />}
              {puts[id] ? (
                <g transform="translate(15 -12)">
                  <circle r={10} fill="#1f6f5c" stroke="#fff" strokeWidth={1.5} />
                  <text className="troop-n" y={4} fontSize={11} textAnchor="middle" fill="#fff">+{puts[id]}</text>
                </g>
              ) : null}
            </g>
          );
        })}
      </g>
      <g pointerEvents="none">{children}</g>
    </svg>
  );
}
