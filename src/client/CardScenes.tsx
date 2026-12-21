// Animaciones con tarjetas: levantar del mazo, mostrar para sumar 2, canjear y
// dar vuelta el objetivo del que gana.
import * as m from "motion/react-m";
import type { GameEvent, ObjectiveView } from "../logic/game.ts";
import { CardBack, cardName, CountryCard } from "./Card.tsx";
import { ObjectiveCard } from "./Objective.tsx";

type Of<T extends GameEvent["type"]> = Extract<GameEvent, { type: T }>;

/** Levanta la tarjeta de arriba del mazo. Quien la roba la ve darse vuelta; el resto, el dorso. */
export function DrawCard({ event, name, mine, onEnd }: { event: Of<"robar">; name: string; mine: boolean; onEnd: () => void }) {
  const card = event.card;
  const duration = card ? 2.6 : 1.8;
  return (
    <m.div className="scene cards-scene" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration, times: [0, 0.08, 0.93, 1] }} onAnimationComplete={onEnd}>
      <div className="deck">
        {[3, 2, 1, 0].map((i) => <div key={i} className="card-pos" style={{ transform: `translate(${-i * 2}px, ${i * 2}px)` }}><CardBack /></div>)}
        <m.div
          className="card-pos lifted" initial={{ y: 0, x: 0, rotate: 0, scale: 1 }}
          animate={card ? { y: [0, -46, -20, -20, 170], x: [0, 60, 150, 150, 150], rotate: [0, -7, 0, 0, 0], scale: [1, 1.1, 1.25, 1.25, 0.7] } : { y: [0, -46, -160], x: [0, 60, 150], rotate: [0, -7, 12], scale: [1, 1.1, 0.7] }}
          transition={{ duration: duration * 0.9, delay: duration * 0.08, times: card ? [0, 0.18, 0.36, 0.82, 1] : [0, 0.4, 1], ease: "easeInOut" }}
        >
          <m.div className="flip" initial={{ rotateY: 0 }} animate={{ rotateY: card ? 180 : 0 }} transition={{ delay: duration * 0.26, duration: 0.45 }}>
            <div className="flip-side"><CardBack /></div>
            {card && <div className="flip-side flip-front"><CountryCard id={card} /></div>}
          </m.div>
        </m.div>
      </div>
      <p className="scene-head">{mine && card ? `Sacaste ${cardName(card)}` : `${name} levanta una tarjeta`}</p>
    </m.div>
  );
}

export function ShowCard({ event, name, onEnd }: { event: Of<"usar">; name: string; onEnd: () => void }) {
  return (
    <m.div className="scene cards-scene" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 1.5, times: [0, 0.12, 0.88, 1] }} onAnimationComplete={onEnd}>
      <m.div className="card-big" initial={{ y: 90, rotate: -14, scale: 0.6 }} animate={{ y: 0, rotate: 0, scale: 1 }} transition={{ duration: 0.4, ease: "easeOut" }}>
        <CountryCard id={event.card} />
      </m.div>
      <p className="scene-head">{name} suma 2 ejércitos en {cardName(event.card)}</p>
    </m.div>
  );
}

export function TradeCards({ event, name, onEnd }: { event: Of<"canje">; name: string; onEnd: () => void }) {
  return (
    <m.div className="scene cards-scene" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }} transition={{ duration: 3, times: [0, 0.07, 0.93, 1] }} onAnimationComplete={onEnd}>
      <div className="trade">
        {event.cards.map((c, i) => (
          <m.div
            key={c} className="card-big" initial={{ y: 160, opacity: 0, rotate: (i - 1) * 16 }}
            animate={{ y: [160, 0, 0, 0], x: ["0%", "0%", "0%", `${(1 - i) * 105}%`], opacity: [0, 1, 1, 0], rotate: [(i - 1) * 16, (i - 1) * 5, (i - 1) * 5, 0], scale: [0.7, 1, 1, 0.5] }}
            transition={{ delay: i * 0.12, duration: 1.7, times: [0, 0.25, 0.75, 1], ease: "easeInOut" }}
          >
            <CountryCard id={c} />
          </m.div>
        ))}
        <m.div className="trade-n" initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.35, 1], opacity: 1 }} transition={{ delay: 1.65, duration: 0.4 }}>+{event.armies}</m.div>
      </div>
      <p className="scene-head">{name} canjea por {event.armies} ejércitos</p>
    </m.div>
  );
}

export function Victory({ name, objective, common, onEnd }: { name: string; objective: ObjectiveView; common: boolean; onEnd: () => void }) {
  return (
    <m.div className="scene cards-scene" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      <p className="scene-head big">🏆 Ganó {name}</p>
      <m.div className="objective-flip" initial={{ rotateY: 180, scale: 0.7 }} animate={{ rotateY: 0, scale: 1 }} transition={{ delay: 0.5, duration: 0.7 }}>
        <ObjectiveCard o={objective} />
      </m.div>
      <p className="scene-head">{common ? "Ocupó 30 países" : "Cumplió su objetivo secreto"}</p>
      <m.i initial={{ opacity: 0 }} animate={{ opacity: 0.01 }} transition={{ duration: 3.6 }} onAnimationComplete={onEnd} />
    </m.div>
  );
}
