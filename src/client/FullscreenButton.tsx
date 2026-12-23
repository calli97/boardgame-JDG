import { useFullscreen } from "./screen.ts";

/** El botón de pantalla completa, arriba de los de sonido. */
export function FullscreenButton() {
  const { on, toggle } = useFullscreen();
  if (!toggle) return null;
  const label = on ? "Salir de la pantalla completa" : "Ver el mapa en pantalla completa";
  return (
    <button className="soft fullscreen" aria-label={label} title={label} onClick={toggle}>
      <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={on ? "M9 4 V9 H4 M15 4 V9 H20 M9 20 V15 H4 M15 20 V15 H20" : "M4 9 V4 H9 M20 9 V4 H15 M4 15 V20 H9 M20 15 V20 H15"} />
      </svg>
      <span>{on ? "Salir" : "Pantalla"}</span>
    </button>
  );
}
