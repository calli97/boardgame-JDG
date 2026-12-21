import { symbolOf, type Symbol } from "../logic/cards.ts";
import { COUNTRIES } from "../logic/map.ts";
import { CONTINENT_COLORS } from "./colors.ts";
import { SHAPES } from "./map.ts";

export const SYMBOL_NAMES: Record<Symbol, string> = { globo: "globo", canon: "cañón", galeon: "galeón", comodin: "comodín" };
export const cardName = (id: string): string => COUNTRIES[id]?.name ?? "Comodín";

/** Dibujo del símbolo en un cuadro de 40x40 centrado en (0, 0). */
export function SymbolIcon({ symbol }: { symbol: Symbol }) {
  if (symbol === "globo")
    return (
      <g fill="none" stroke="#1b5e86" strokeWidth={2.2}>
        <circle r={13} cy={-2} fill="#cfe8f5" />
        <ellipse rx={5.5} ry={13} cy={-2} />
        <path d="M-13 -2H13M-11 -9H11M-11 5H11" />
        <path d="M-8 17H8M0 11V17" strokeLinecap="round" />
      </g>
    );
  if (symbol === "canon")
    return (
      <g stroke="#3b2b20" strokeWidth={2} strokeLinejoin="round">
        <path d="M-13 2 L11 -13 L16 -5 L-7 11 Q-15 11 -13 2Z" fill="#6d7278" />
        <path d="M-12 12 L4 4" strokeWidth={5} stroke="#8a4b2a" />
        <circle cx={-1} cy={9} r={7.5} fill="#8a4b2a" />
        <path d="M-1 1.5V16.5M-8.5 9H6.5" />
      </g>
    );
  if (symbol === "galeon")
    return (
      <g stroke="#3b2b20" strokeWidth={2} strokeLinejoin="round">
        <path d="M-16 5 H16 L10 15 H-10 Z" fill="#8a4b2a" />
        <path d="M-6 5V-15M6 5V-12" />
        <path d="M-6 -14 Q4 -8 -6 2 Q-16 -2 -13 -7Z M6 -11 Q15 -6 6 2Z" fill="#fffaf0" />
      </g>
    );
  return <path d="M0 -16 L4.5 -5 L16 -5 L7 3 L10.5 15 L0 8 L-10.5 15 L-7 3 L-16 -5 L-4.5 -5 Z" fill="#f2b51d" stroke="#8a5a00" strokeWidth={2} strokeLinejoin="round" />;
}

export function CountryCard({ id, used = false }: { id: string; used?: boolean }) {
  const symbol = symbolOf(id);
  const country = COUNTRIES[id];
  const box = SHAPES[id]?.box;
  const color = country ? CONTINENT_COLORS[country.continent] : "#8a5a00";
  return (
    <svg className="card-face" viewBox="0 0 120 170" role="img" aria-label={`${cardName(id)}, ${SYMBOL_NAMES[symbol]}${used ? ", ya usada" : ""}`}>
      <rect x={1.5} y={1.5} width={117} height={167} rx={10} fill="#fffaf0" stroke="#5b4a36" strokeWidth={2} />
      <rect x={8} y={8} width={104} height={24} rx={5} fill={color} />
      <text x={60} y={25} textAnchor="middle" className="card-name">{cardName(id)}</text>
      {box ? (
        <svg x={12} y={38} width={96} height={72} viewBox={`${box[0] - 6} ${box[1] - 6} ${box[2] + 12} ${box[3] + 12}`}>
          <path d={SHAPES[id]!.d} fill={color} fillOpacity={0.45} stroke={color} strokeWidth={2} fillRule="evenodd" />
        </svg>
      ) : (
        <g transform="translate(60 74)">
          {(["globo", "canon", "galeon"] as const).map((s, i) => <g key={s} transform={`translate(${(i - 1) * 33} 0) scale(.85)`}><SymbolIcon symbol={s} /></g>)}
        </g>
      )}
      <g transform="translate(60 138) scale(1.25)"><SymbolIcon symbol={symbol} /></g>
      {used && <text x={106} y={160} textAnchor="end" className="card-used">+2 ✓</text>}
    </svg>
  );
}

export function CardBack() {
  return (
    <svg className="card-face" viewBox="0 0 120 170" aria-hidden="true">
      <rect x={1.5} y={1.5} width={117} height={167} rx={10} fill="#7b2d26" stroke="#42140f" strokeWidth={2} />
      <rect x={10} y={10} width={100} height={150} rx={6} fill="none" stroke="#e6c27a" strokeWidth={2} />
      <g fill="none" stroke="#e6c27a" strokeWidth={2}>
        <circle cx={60} cy={85} r={30} />
        <ellipse cx={60} cy={85} rx={12} ry={30} />
        <path d="M30 85H90M34 70H86M34 100H86" />
      </g>
    </svg>
  );
}
