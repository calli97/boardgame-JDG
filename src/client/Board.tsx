import { memo, type ReactNode } from "react";
import { CONTINENT_IDS, CONTINENTS, COUNTRIES, COUNTRY_IDS } from "../logic/map.ts";
import { CONTINENT_COLORS, MAP_COLORS } from "./colors.ts";
import type { MapState } from "./effects.ts";
import { COASTS, COMPASS, CONTINENT_LABELS, EXITS, FRONTIERS, HEIGHT, LAND_LIMITS, MOUNTAINS, PAD, SEA_LINES, SHAPES, WIDTH } from "./map.ts";
import background from "./mapa/fondo.webp?url";
import shade from "./mapa/sombra.webp?url";
import { Troop } from "./Troop.tsx";

const PAPER = "#f7ebcb";
const lines = { fill: "none", strokeLinejoin: "round", strokeLinecap: "round" } as const;
const picture = { x: -PAD, width: WIDTH + 2 * PAD, height: HEIGHT, preserveAspectRatio: "none" } as const;

const Compass = memo(function Compass() {
  const points = (length: number, width: number, turn: number) =>
    [0, 90, 180, 270].map((a) => (
      <g key={a} transform={`rotate(${a + turn})`}>
        <path d={`M0 ${-length}L${width} ${-width}L0 0Z`} fill="#7a4a24" />
        <path d={`M0 ${-length}L${-width} ${-width}L0 0Z`} />
      </g>
    ));
  return (
    <g transform={`translate(${COMPASS[0]} ${COMPASS[1]})`} stroke="#5a4326" fill="#efe0b9">
      <circle r={30} fill="none" />
      <circle r={26} fill="none" strokeWidth={0.6} />
      {points(28, 5, 45)}
      {points(44, 7, 0)}
      <text className="continent-name" y={-49} textAnchor="middle" fontSize={13} stroke="none" fill="#5a4326">N</text>
    </g>
  );
});

const Sea = memo(function Sea() {
  return (
    <>
      <image href={background} {...picture} />
      <Compass />
      <g stroke="#5a4326" strokeWidth={2.6} strokeDasharray="1 6" strokeLinecap="round">
        {SEA_LINES.map((l) => <line key={l.id} x1={l.from[0]} y1={l.from[1]} x2={l.to[0]} y2={l.to[1]} />)}
      </g>
      {COASTS.map((c) => <path key={c.continent} d={c.d} {...lines} stroke={CONTINENT_COLORS[c.continent]} strokeWidth={13} strokeOpacity={0.34} />)}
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
/** Lo que va encima de los colores: sombra, montañas, fronteras y límites de continentes. */
const Relief = memo(function Relief() {
  return (
    <g pointerEvents="none">
      <image href={shade} {...picture} />
      <path d={MOUNTAINS} stroke="#3b2a18" strokeOpacity={0.7} fill="#f3e2b6" fillOpacity={0.55} strokeLinejoin="round" />
      <path d={FRONTIERS} {...lines} stroke="#3b2a18" strokeWidth={1.5} strokeOpacity={0.7} />
      {COASTS.map((c) => (
        <g key={c.continent} {...lines} strokeLinecap="butt">
          <path d={c.d} stroke={CONTINENT_COLORS[c.continent]} strokeWidth={5} />
          <path d={c.d} stroke={PAPER} strokeWidth={1.6} strokeDasharray="7 6" />
        </g>
      ))}
      {/* Por tierra, la línea alterna los colores de los dos continentes. */}
      {LAND_LIMITS.map(({ between: [a, b], d }) => (
        <g key={a + b} {...lines}>
          <path d={d} stroke={PAPER} strokeWidth={12} />
          <path d={d} stroke={CONTINENT_COLORS[a]} strokeWidth={8} strokeLinecap="butt" />
          <path d={d} stroke={CONTINENT_COLORS[b]} strokeWidth={8} strokeLinecap="butt" strokeDasharray="12 12" />
        </g>
      ))}
    </g>
  );
});
const ContinentNames = memo(function ContinentNames() {
  return (
    <g pointerEvents="none" textAnchor="middle">
      {CONTINENT_IDS.map((id) => {
        const { at: [x, y], lines: name } = CONTINENT_LABELS[id];
        const bonus = `+${CONTINENTS[id].bonus}`;
        return (
          <text key={id} className="continent-name" fill={CONTINENT_COLORS[id]} fontSize={17}>
            {(name.length > 1 ? [...name, bonus] : [`${name[0]} ${bonus}`]).map((part, i) => <tspan key={i} x={x} y={y + i * 19}>{part}</tspan>)}
          </text>
        );
      })}
    </g>
  );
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
            key={id} className={cls} d={SHAPES[id]!.d} fillRule="evenodd" fill={MAP_COLORS[colorOf(owner)]}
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
      <Relief />
      <ContinentNames />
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
