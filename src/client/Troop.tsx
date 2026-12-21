import { inkOn, PLAYER_COLORS } from "./colors.ts";

/** Una ficha de ejércitos centrada en (0, 0), con su cantidad. */
export function Troop({ color, n, r = 13 }: { color: string; n: number | string; r?: number }) {
  const fill = PLAYER_COLORS[color]!;
  return (
    <g>
      <ellipse cx={0} cy={r * 0.55} rx={r * 1.05} ry={r * 0.7} fill="#0004" />
      <circle cy={r * 0.22} r={r} fill={fill} stroke="#0009" strokeWidth={1.4} />
      <circle cy={r * 0.22} r={r} fill="#0003" />
      <circle r={r} fill={fill} stroke="#000a" strokeWidth={1.4} />
      <circle r={r * 0.78} fill="none" stroke={inkOn(color)} strokeOpacity={0.35} strokeWidth={1} />
      <text className="troop-n" y={r * 0.37} fontSize={r * 1.08} textAnchor="middle" fill={inkOn(color)}>{n}</text>
    </g>
  );
}
