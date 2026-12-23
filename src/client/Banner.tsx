// Los carteles grandes sobre el mapa: de quién es el turno, qué etapa empieza,
// quién ataca a quién. Son cortos y dejan ver el mapa atrás.
import * as m from "motion/react-m";
import { COUNTRIES } from "../logic/map.ts";
import { inkOn, PLAYER_COLORS } from "./colors.ts";
import type { Notice, Stage } from "./effects.ts";
import { SHAPES } from "./map.ts";

const STAGES: Record<Stage, { icon: string; name: string }> = {
  sorteo: { icon: "🎲", name: "Quién empieza" },
  inicio: { icon: "🪖", name: "Colocación inicial" },
  incorporar: { icon: "🪖", name: "Incorporar ejércitos" },
  atacar: { icon: "⚔️", name: "Atacar" },
  reagrupar: { icon: "🚩", name: "Reagrupar" },
  tarjeta: { icon: "🎴", name: "Usar tarjetas" },
};
const SECONDS: Record<Notice["kind"], number> = { turno: 1.9, etapa: 1.2, ataque: 2.1, eliminado: 2, afuera: 2.2 };

interface Props {
  notice: Notice;
  me: string | null;
  nameOf: (player: string) => string;
  colorOf: (player: string) => string;
  onEnd: () => void;
}

/** La silueta de un país, del color de quien está ahí. */
function Country({ id, color }: { id: string; color: string }) {
  const [x, y, w, h] = SHAPES[id]!.box;
  return (
    <figure>
      <svg viewBox={`${x - 6} ${y - 6} ${w + 12} ${h + 12}`} aria-hidden="true"><path d={SHAPES[id]!.d} fill={PLAYER_COLORS[color]} stroke="#1c1a17" strokeWidth={2.5} strokeLinejoin="round" fillRule="evenodd" /></svg>
      <figcaption>{COUNTRIES[id]!.name}</figcaption>
    </figure>
  );
}

export function Banner({ notice: n, me, nameOf, colorOf, onEnd }: Props) {
  const seconds = SECONDS[n.kind];
  const color = colorOf(n.kind === "ataque" ? n.event.player : n.kind === "eliminado" ? n.by : n.player);
  const small = n.kind === "etapa";
  return (
    <m.div className="banner-layer" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: seconds, times: [0, 0.1, 0.88, 1] }} onAnimationComplete={onEnd}>
      <m.div
        className={"banner " + n.kind} style={{ background: PLAYER_COLORS[color], color: inkOn(color) }} role="status"
        initial={{ x: "-60%", scaleY: 0.4 }} animate={{ x: ["-60%", "0%", "0%", "50%"], scaleY: [0.4, 1, 1, 1] }} transition={{ duration: seconds, times: [0, 0.16, 0.86, 1], ease: "easeOut" }}
      >
        <m.div className="banner-body" initial={{ scale: 0.7 }} animate={{ scale: [0.7, small ? 1.04 : 1.12, 1] }} transition={{ duration: 0.45, delay: 0.1 }}>
          <Content n={n} me={me} nameOf={nameOf} colorOf={colorOf} />
        </m.div>
      </m.div>
    </m.div>
  );
}

function Content({ n, me, nameOf, colorOf }: Omit<Props, "notice" | "onEnd"> & { n: Notice }) {
  switch (n.kind) {
    case "turno":
    case "etapa": {
      const { icon, name } = STAGES[n.stage];
      const detail = name + (n.armies ? `: ${n.armies} para poner` : "");
      if (n.kind === "etapa") return <><b>{icon} {detail}</b><span>{nameOf(n.player)}</span></>;
      return <><b>{n.player === me ? "¡Tu turno!" : `Turno de ${nameOf(n.player)}`}</b><span>{icon} {detail}</span></>;
    }
    case "ataque": {
      const { player, defender, from, to } = n.event;
      return (
        <>
          <b>{nameOf(player)} ataca a {nameOf(defender)}</b>
          <div className="banner-map">
            <Country id={from} color={colorOf(player)} />
            <m.span className="banner-arrow" animate={{ x: [-8, 8, -4, 6, 0] }} transition={{ duration: 1.1 }}>⚔️ ➜</m.span>
            <Country id={to} color={colorOf(defender)} />
          </div>
        </>
      );
    }
    case "afuera":
      return <><b>🚪 {nameOf(n.player)} sale de la partida</b><span>Sus países quedan en el mapa y solo se defienden</span></>;
    case "eliminado":
      return <><b>💀 {nameOf(n.player)} queda afuera</b><span>{nameOf(n.by)} le sacó su último país</span></>;
  }
}
