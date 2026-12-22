import { useEffect, useRef, useState } from "react";
import { useAnimatedGame } from "@boardgames/react";
import { LazyMotion, domAnimation } from "motion/react";
import { isSet, tradeValue } from "../logic/cards.ts";
import { attackDice, movable, ownedBy, placedSoFar, toPlace, type Move, type View } from "../logic/game.ts";
import { areNeighbors, CONTINENTS, CONTINENT_IDS, COUNTRIES, countriesOf } from "../logic/map.ts";
import { Banner } from "./Banner.tsx";
import { THROW, VERDICT } from "./BattleDice.tsx";
import { Board } from "./Board.tsx";
import { CountryCard } from "./Card.tsx";
import { DrawCard, ShowCard, TradeCards } from "./CardScenes.tsx";
import { CONTINENT_COLORS, PLAYER_COLORS } from "./colors.ts";
import { Controls, EMPTY, type Selection } from "./Controls.tsx";
import { DiceScene } from "./DiceScene.tsx";
import { focusOf, planEffect, type Effect } from "./effects.ts";
import { HEIGHT, SHAPES, WIDTH } from "./map.ts";
import { DropTroops, Landing, March } from "./MapMoves.tsx";
import { ObjectiveCard } from "./Objective.tsx";
import { play, startSound } from "./sound/audio.ts";
import { cuesOf, placingCues } from "./sound/cues.ts";
import { SoundButtons } from "./sound/SoundButtons.tsx";
import { Victory } from "./Victory.tsx";

export function App() {
  // Una jugada puede encadenar dados y marcha: más margen que los 6 s de siempre.
  const g = useAnimatedGame<View, Move, Effect>(planEffect, { timeoutMs: 12000 });
  return (
    <LazyMotion features={domAnimation} strict>
      {g.ready && g.view ? <Game g={g} v={g.view} /> : <p className="pad">Cargando…</p>}
    </LazyMotion>
  );
}

/** Países que se pueden tocar en este momento. */
function pickable(v: View, me: string, sel: Selection): Set<string> {
  const mine = ownedBy(v, me);
  if (v.phase === "inicio" || v.phase === "incorporar") return new Set(placedSoFar(v) < toPlace(v) ? mine : []);
  const { from } = sel;
  if (v.phase === "atacar") {
    const enemies = (id: string) => COUNTRIES[id]!.borders.filter((b) => v.owner[b] !== me);
    return new Set([...mine.filter((id) => attackDice(v.armies[id]!) > 0 && enemies(id).length > 0), ...(from ? enemies(from) : [])]);
  }
  if (v.phase === "reagrupar") {
    const friends = (id: string) => COUNTRIES[id]!.borders.filter((b) => v.owner[b] === me);
    return new Set([...mine.filter((id) => movable(v, id) > 0 && friends(id).length > 0), ...(from ? friends(from) : [])]);
  }
  return new Set();
}

function Game({ g, v }: { g: ReturnType<typeof useAnimatedGame<View, Move, Effect>>; v: View }) {
  const me = g.me;
  const colorOf = (p: string) => v.color[p]!;
  const nameOf = g.nameOf;

  // Lo elegido vale para un turno y una fase: al cambiar, se borra.
  const key = `${v.lap}/${v.turn}/${v.phase}/${v.phase === "inicio" ? v.free : ""}`;
  const [stored, setStored] = useState({ key, sel: EMPTY });
  const raw = stored.key === key ? stored.sel : EMPTY;
  const set = (s: Partial<Selection>) => setStored({ key, sel: { ...raw, ...s } });
  // Después de un ataque o un movimiento lo elegido puede dejar de servir.
  const canPick = g.myTurn && !g.busy;
  const placing = v.phase === "inicio" || v.phase === "incorporar";
  const fromOk = raw.from !== null && v.owner[raw.from] === me && (v.phase === "atacar" ? attackDice(v.armies[raw.from]!) > 0 : v.phase === "reagrupar" && movable(v, raw.from) > 0);
  const from = fromOk ? raw.from : null;
  const toOk = from && raw.to && areNeighbors(from, raw.to) && (v.owner[raw.to] === me) === (v.phase === "reagrupar");
  const sel: Selection = { ...raw, from, to: toOk ? raw.to : null };
  // Colocando se toca rápido: no hace falta esperar la respuesta de cada ejército.
  const can = me && (placing ? g.myTurn && g.animation === null : canPick) ? pickable(v, me, sel) : new Set<string>();

  const pick = (id: string) => {
    if (placing) return void g.sendMove({ type: "colocar", country: id, n: Math.min(sel.step, toPlace(v) - placedSoFar(v)) });
    if (id === from) return set({ from: null, to: null, n: null });
    const target = from && areNeighbors(from, id) && (v.phase === "atacar" ? v.owner[id] !== me : id !== sel.to);
    // Al reagrupar, tocar un vecino lo elige como destino; tocarlo otra vez lo hace origen.
    if (target) return set({ from, to: id, n: null });
    if (v.phase === "atacar" ? attackDice(v.armies[id]!) > 0 : movable(v, id) > 0) set({ from: id, to: null, n: null });
  };

  // Pasos de la animación en curso.
  const anim = g.animation;
  const [progress, setProgress] = useState({ id: 0, i: 0 });
  const index = anim && progress.id === anim.id ? progress.i : 0;
  const step = anim ? anim.effect[index] : undefined;
  const onEnd = () => {
    if (!anim) return;
    if (index + 1 < anim.effect.length) setProgress({ id: anim.id, i: index + 1 });
    else anim.done();
  };
  const stepKey = anim ? `${anim.id}-${index}` : "";

  // En pantallas chicas el mapa se desplaza: llevarlo adonde pasa algo.
  const wrap = useRef<HTMLDivElement>(null);
  const landed = placing && !step ? v.events.find((e) => e.type === "colocar") : undefined;
  const focus = step ? focusOf(step) : landed && landed.player !== me ? landed.country : null;
  useEffect(() => {
    const el = wrap.current;
    if (!el || !focus || el.scrollWidth <= el.clientWidth) return;
    const [x, y] = SHAPES[focus]!.center;
    el.scrollTo({ left: (x / WIDTH) * el.scrollWidth - el.clientWidth / 2, top: (y / HEIGHT) * el.scrollHeight - el.clientHeight / 2, behavior: "smooth" });
  }, [focus, stepKey]);

  useEffect(startSound, []);
  useEffect(() => (step ? play(cuesOf(step, me)) : undefined), [stepKey]);
  // Lo que se coloca no pasa por los pasos: suena cuando cambia lo puesto.
  const puts = placing && !step ? JSON.stringify([key, v.placed]) : "";
  useEffect(() => {
    if (puts) play(placingCues(v.events));
  }, [puts]);

  const hand = v.me?.hand ?? [];
  const [chosen, setChosen] = useState<string[]>([]);
  const picks = chosen.filter((c) => hand.some((h) => h.id === c));
  const trading = canPick && v.phase === "incorporar";
  const [showGoal, setShowGoal] = useState(true);
  const text = (line: string) => line.replace(/\{([^}]+)\}/g, (_, p: string) => nameOf(p));

  const notice = step?.type === "cartel" ? step.notice : null;
  // El cartel de un ataque marca los dos países en el mapa.
  const shown = notice?.kind === "ataque" ? notice.event : null;

  // La mesa de los dados sigue puesta entre una tirada y la otra.
  const diceStep = step?.type === "tirada" || step?.type === "dados" || step?.type === "ronda" ? step : null;
  const roll = !anim && v.phase === "dados" ? v.roll : !diceStep ? null : diceStep.type === "tirada" ? diceStep.event.roll : diceStep.roll;
  const diceSeconds = !diceStep ? null : diceStep.type === "tirada" ? THROW : diceStep.type === "dados" ? VERDICT : 2;

  return (
    <main>
      <ul className="players">
        {v.order.map((p) => (
          <li key={p} className={(v.turn === p && v.phase !== "fin" && v.roll?.kind !== "inicio" ? "turn" : "") + (v.out.includes(p) ? " out" : "")}>
            <span className="dot" style={{ background: PLAYER_COLORS[colorOf(p)] }} />
            <span className="who">{nameOf(p)}{p === me ? " (vos)" : ""}</span>
            <span className="small" title="países · tarjetas">{v.out.includes(p) ? "eliminado" : `${ownedBy(v, p).length} países · ${v.cardCount[p]} tarj.`}</span>
          </li>
        ))}
      </ul>

      <div className="table">
        <div className="play">
          <div className="board">
            <SoundButtons />
            <div className="map-frame">
              <div className="map-wrap" ref={wrap}>
                <Board map={step?.map ?? v} colorOf={colorOf} nameOf={nameOf} can={can} from={shown?.from ?? sel.from} to={shown?.to ?? sel.to} puts={v.placed} onPick={pick}>
                  {Object.keys(v.placed).map((id) => <Landing key={`${id}-${v.placed[id]}`} id={id} n={landed?.country === id ? landed.n : 0} color={colorOf(v.turn)} />)}
                  {step?.type === "marcha" && <March key={stepKey} from={step.from} to={step.to} n={step.n} color={colorOf(step.player)} onEnd={onEnd} />}
                  {step?.type === "colocar" && <DropTroops key={stepKey} puts={step.puts} color={colorOf(step.player)} onEnd={onEnd} />}
                </Board>
              </div>
              {roll && (
                <DiceScene
                  roll={roll} throwing={diceStep?.type === "tirada" ? diceStep.event.player : null} result={diceStep?.type === "dados" ? diceStep.event : null} round={diceStep?.type === "ronda" ? diceStep : null}
                  me={me} playing={me !== null && !v.out.includes(me)} busy={g.busy} nameOf={nameOf} colorOf={colorOf}
                  onThrow={(player) => g.sendMove(player ? { type: "tirar", player } : { type: "tirar" })} seconds={diceSeconds} stepKey={stepKey} onEnd={onEnd}
                />
              )}
              {notice && <Banner key={stepKey} notice={notice} me={me} nameOf={nameOf} colorOf={colorOf} onEnd={onEnd} />}
              {step?.type === "robar" && <DrawCard key={stepKey} event={step.event} name={nameOf(step.event.player)} mine={step.event.player === me} onEnd={onEnd} />}
              {step?.type === "usar" && <ShowCard key={stepKey} event={step.event} name={nameOf(step.event.player)} onEnd={onEnd} />}
              {step?.type === "canje" && <TradeCards key={stepKey} event={step.event} name={nameOf(step.event.player)} onEnd={onEnd} />}
              {step?.type === "victoria" && anim?.next.reveal && (
                <Victory key={stepKey} name={nameOf(step.player)} color={colorOf(step.player)} objective={anim.next.reveal[step.player]!} common={anim.next.winBy === "comun"} onEnd={onEnd} />
              )}
            </div>
          </div>
          {/* En el festejo y con los dados en la mesa se mira arriba: que no los tape. */}
          <section className={"controls" + (step?.type === "victoria" || roll ? " still" : "")} aria-live="polite">
            {step?.type === "victoria" ? <p className="hint">Terminó la partida: ganó {nameOf(step.player)}.</p> : <Controls g={g} v={v} sel={sel} set={set} />}
            {g.lastError && <p className="error">{g.lastError.message}</p>}
          </section>
        </div>

        <aside>
          {v.reveal ? (
            <section>
              <h2>Objetivos</h2>
              {v.order.map((p) => <ObjectiveCard key={p} o={v.reveal![p]!} owner={nameOf(p) + (p === v.winner ? " 🏆" : "")} />)}
            </section>
          ) : v.me && (
            <section>
              <h2>Tu objetivo <button className="link" onClick={() => setShowGoal(!showGoal)}>{showGoal ? "ocultar" : "ver"}</button></h2>
              {showGoal && <ObjectiveCard o={v.me.objective} />}
              <p className="small">O el común: ocupar 30 países{me ? ` (tenés ${ownedBy(v, me).length})` : ""}.</p>
            </section>
          )}
          {v.me && (
            <section>
              <h2>Tus tarjetas ({hand.length})</h2>
              {hand.length === 0 && <p className="small">Conquistá al menos un país en tu turno para levantar una.</p>}
              <div className="hand">
                {hand.map((c) => {
                  const usable = trading && !c.used && v.owner[c.id] === me;
                  return (
                    <div key={c.id}>
                      <button
                        className={"card" + (picks.includes(c.id) ? " on" : "")} disabled={!trading} aria-pressed={picks.includes(c.id)}
                        onClick={() => setChosen(picks.includes(c.id) ? picks.filter((x) => x !== c.id) : [...picks, c.id].slice(-3))}
                      >
                        <CountryCard id={c.id} used={c.used} />
                      </button>
                      {usable && <button className="soft tiny" onClick={() => g.sendMove({ type: "usar", card: c.id })}>+2 ahí</button>}
                    </div>
                  );
                })}
              </div>
              {trading && hand.length >= 3 && (
                <button disabled={!isSet(picks)} onClick={() => g.sendMove({ type: "canjear", cards: picks })}>
                  {isSet(picks) ? `Canjear por ${tradeValue(v.trades[me!]! + 1)}` : "Elegí 3 iguales o 3 distintas"}
                </button>
              )}
            </section>
          )}
          <section>
            <h2>Continentes</h2>
            <ul className="continents">
              {CONTINENT_IDS.map((k) => {
                const all = countriesOf(k);
                const holder = v.order.find((p) => all.every((id) => v.owner[id] === p));
                return (
                  <li key={k}>
                    <span className="bar" style={{ background: CONTINENT_COLORS[k] }} />
                    <span className="who">{CONTINENTS[k].name} <b>+{CONTINENTS[k].bonus}</b></span>
                    <span className="small">{holder ? nameOf(holder) : me ? `${all.filter((id) => v.owner[id] === me).length}/${all.length}` : all.length}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h2>Últimas jugadas</h2>
            <ol className="log">{v.log.slice(-8).reverse().map((l, i) => <li key={v.log.length - i + l}>{text(l)}</li>)}</ol>
          </section>
        </aside>
      </div>
    </main>
  );
}
