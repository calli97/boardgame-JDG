// Festejo del final: sube la bandera del que gana, saltan sus tropas, se da
// vuelta su objetivo y cae papel picado.
import { useEffect, useRef } from "react";
import * as m from "motion/react-m";
import type { ObjectiveView, View } from "../logic/game.ts";
import { inkOn, PLAYER_COLORS } from "./colors.ts";
import { ObjectiveCard } from "./Objective.tsx";
import { Troop } from "./Troop.tsx";

/** Lo que dura todo el festejo, en segundos. */
const DURATION = 5;
const TROOPS = [-96, -62, -28, 28, 62, 96];
const PAPERS = ["#d0392f", "#2f6fcf", "#f2c230", "#2c9a50", "#a03a78", "#f08a24"];

/** Reparte los papelitos de 0 a 1 sin azar: siempre caen igual. */
const spread = (i: number, k: number) => (i * k) % 1;

function Flag({ color }: { color: string }) {
  return (
    <svg className="flag" viewBox="-130 -120 260 150" aria-hidden>
      <rect x={-3} y={-112} width={6} height={130} rx={3} fill="#7a4a24" stroke="#3b2210" />
      <circle cy={-114} r={5} fill="#e6b93c" />
      <m.g initial={{ y: 78 }} animate={{ y: 0 }} transition={{ delay: 0.35, duration: 1.1, ease: "easeOut" }}>
        <m.g style={{ originX: 0, originY: 0.5 }} animate={{ skewY: [0, 5, -4, 5, -3, 0], scaleX: [1, 0.94, 1, 0.95, 1] }} transition={{ duration: DURATION }}>
          <path d="M3 -106 Q28 -118 52 -106 T100 -106 V-54 Q76 -42 52 -54 T3 -54 Z" fill={PLAYER_COLORS[color]} stroke="#0009" strokeWidth={2} />
          <path d="M52 -98 L57 -86 L70 -85 L60 -77 L63 -64 L52 -71 L41 -64 L44 -77 L34 -85 L47 -86 Z" fill={inkOn(color)} opacity={0.85} />
        </m.g>
      </m.g>
      {TROOPS.map((x, i) => (
        <g key={x} transform={`translate(${x} 8)`}>
          <m.g animate={{ y: [0, -20, 0] }} transition={{ delay: 0.5 + i * 0.09, duration: 0.45, repeat: 7 }}>
            <Troop color={color} n="★" r={14} />
          </m.g>
        </g>
      ))}
    </svg>
  );
}

function Confetti() {
  return (
    <div className="confetti">
      {Array.from({ length: 60 }, (_, i) => (
        <m.i
          key={i} style={{ left: `${spread(i, 0.618) * 100}%`, background: PAPERS[i % PAPERS.length] }}
          initial={{ top: "-6%", rotate: 0, x: 0 }} animate={{ top: "106%", rotate: 360 + spread(i, 0.37) * 720, x: [0, 18, -14, 10] }}
          transition={{ delay: 0.3 + spread(i, 0.271) * 1.9, duration: 1.8 + spread(i, 0.443) * 1.1, ease: "linear" }}
        />
      ))}
    </div>
  );
}

type VictoryProps = { name: string; color: string; objective: ObjectiveView; by: NonNullable<View["winBy"]>; onEnd: () => void };

export function Victory({ name, color, objective, by, onEnd }: VictoryProps) {
  // El host agrega el resultado arriba y corre el juego para abajo: volver a centrarlo.
  // Con llaves y sin devolver nada: en Chrome nuevo scrollIntoView da una promesa,
  // y si el efecto la devuelve React falla al desmontar.
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scene.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);
  return (
    <m.div ref={scene} className="scene cards-scene victory" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: DURATION, times: [0, 0.06, 0.94, 1] }} onAnimationComplete={onEnd}>
      <Flag color={color} />
      <m.p className="scene-head big" initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} transition={{ delay: 0.7, duration: 0.5 }}>🏆 Ganó {name}</m.p>
      <p className="scene-head">{by === "solo" ? "No quedan rivales en juego" : by === "comun" ? "Ocupó 30 países" : "Cumplió su objetivo secreto"}</p>
      <m.div className="objective-flip" initial={{ rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 1.3, duration: 0.7 }}>
        <ObjectiveCard o={objective} />
      </m.div>
      <Confetti />
    </m.div>
  );
}
