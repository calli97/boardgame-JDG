// El tamaño del juego: cuánto marco le pide al host y la pantalla completa.
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

/** El borde del marco en el host (1px arriba y 1px abajo) cuenta dentro del alto que se pide. */
const FRAME_BORDER = 2;

/** Le pide al host un marco del alto de `ref`: así nada queda cortado ni con una barra adentro. */
export function useFrameHeight(ref: RefObject<HTMLElement | null>, resize: (height: number) => void) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = 0;
    const ask = () => {
      // En pantalla completa manda la pantalla, no el marco.
      if (document.fullscreenElement) return;
      const height = Math.ceil(el.getBoundingClientRect().height) + FRAME_BORDER;
      if (height !== last) resize((last = height));
    };
    const seen = new ResizeObserver(ask);
    seen.observe(el);
    document.addEventListener("fullscreenchange", ask);
    return () => {
      seen.disconnect();
      document.removeEventListener("fullscreenchange", ask);
    };
  }, []);
}

const onChange = (f: () => void) => {
  document.addEventListener("fullscreenchange", f);
  return () => document.removeEventListener("fullscreenchange", f);
};

/** `toggle` es null si el navegador o el host no dejan usar la pantalla completa. */
export function useFullscreen(): { on: boolean; toggle: (() => void) | null } {
  const on = useSyncExternalStore(onChange, () => document.fullscreenElement !== null);
  const [allowed, setAllowed] = useState(() => document.fullscreenEnabled === true);
  const toggle = () => {
    if (on) return void document.exitFullscreen().catch(() => {});
    document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(
      // En el celular el mapa entra mejor acostado; donde no se puede girar, queda como está.
      () => (screen.orientation as { lock?: (o: string) => Promise<void> }).lock?.("landscape").catch(() => {}),
      () => setAllowed(false),
    );
  };
  return { on, toggle: allowed ? toggle : null };
}
