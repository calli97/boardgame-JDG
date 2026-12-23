// useAnimatedGame del SDK, con dos diferencias: anima aunque el sistema pida
// "reducir movimiento" (un escritorio remoto lo pide solo, sin que nadie lo
// elija), y con la ventana oculta espera en vez de saltear (drawing.ts). Para
// jugar sin animaciones está el botón "Animar".
import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimationQueue, gameClient, useGame, type AnimationPlan, type UseAnimatedGame } from "@boardgames/react";

let on = true;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export const useMotionOn = () => useSyncExternalStore(subscribe, () => on);
export function toggleMotion() {
  on = !on;
  listeners.forEach((fn) => fn());
}

/** Tope de una animación, contando lo que espere con la ventana tapada. */
const TIMEOUT = 5 * 60000;

/** `plan` se toma del primer render. */
export function useAnimated<V, M, E>(plan: AnimationPlan<V, E>): UseAnimatedGame<V, M, E> {
  const client = gameClient<V, M>();
  const live = useGame<V, M>();
  const [queue] = useState(() => new AnimationQueue<V, E>(client.snapshot, plan, { timeoutMs: TIMEOUT, skip: () => !on }));
  useEffect(() => {
    const push = () => queue.push(client.snapshot);
    push(); // lo que haya llegado antes de suscribirse
    const offs = [client.subscribe(push), subscribe(() => !on && queue.flush())];
    return () => {
      offs.forEach((off) => off());
      queue.flush(); // sin timers sueltos
    };
  }, [client, queue]);
  const { shown, animation } = useSyncExternalStore((fn) => queue.subscribe(fn), () => queue.state);
  const { view, seq, me, status } = shown;
  useEffect(() => {
    if (view !== null) client.shown(seq);
  }, [client, view, seq]);
  const myTurn = me !== null && status?.phase === "playing" && status.activePlayers.includes(me);
  return { ...live, ...shown, myTurn, busy: live.busy || animation !== null, animation };
}
