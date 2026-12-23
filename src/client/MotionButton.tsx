import { toggleMotion, useMotionOn } from "./animated.ts";

/** Prende y apaga las animaciones. */
export function MotionButton() {
  const on = useMotionOn();
  const label = on ? "Apagar las animaciones" : "Prender las animaciones";
  return (
    <button className="soft" aria-label={label} title={label} onClick={toggleMotion}>
      <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x={9} y={6} width={12} height={12} rx={3} /><circle cx={15} cy={12} r={1.4} fill="currentColor" /><path d="M2 8 H5 M1 12 H5 M2 16 H5" />
        {!on && <path d="M3 3 L21 21" stroke="#b3261e" strokeWidth={2.8} />}
      </svg>
      <span>Animar</span>
    </button>
  );
}
