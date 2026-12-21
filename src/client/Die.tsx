const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

/** Cara de un dado centrada en (0, 0), de 60 de lado. Rojo ataca, azul defiende. */
export function DieFace({ n, kind }: { n: number; kind: "ataque" | "defensa" }) {
  const [face, side, line] = kind === "ataque" ? ["#d8453a", "#8f231b", "#5e1510"] : ["#3f78d6", "#214a93", "#142f60"];
  return (
    <g>
      <rect x={-30} y={-25} width={60} height={60} rx={12} fill={side} />
      <rect x={-30} y={-30} width={60} height={60} rx={12} fill={face} stroke={line} strokeWidth={2} />
      {PIPS[n]!.map(([x, y], i) => <circle key={i} cx={x * 15} cy={y * 15} r={6} fill="#fff" />)}
    </g>
  );
}
