// Al lado del mapa: la música y los efectos, cada uno con su botón y su barra de volumen.
import type { ReactNode } from "react";
import { setVolume, toggleEffects, toggleMusic, useSound, type Channel } from "./audio.ts";
import "./volumen.css";

function SoundButton({ on, name, onClick, children }: { on: boolean; name: string; onClick: () => void; children: ReactNode }) {
  const label = `${on ? "Apagar" : "Prender"} ${name === "Música" ? "la música" : "los efectos de sonido"}`;
  return (
    <button className="soft" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
        {!on && <path d="M3 3 L21 21" stroke="#b3261e" strokeWidth={2.8} />}
      </svg>
      <span>{name}</span>
    </button>
  );
}

function VolumeBar({ channel, label, onChange }: { channel: Channel; label: string; onChange: (volume: number) => void }) {
  const percent = channel.on ? Math.round(channel.volume * 100) : 0;
  return <input type="range" min={0} max={100} step={5} value={percent} aria-label={label} title={`${label}: ${percent}%`} onChange={(e) => onChange(Number(e.target.value) / 100)} />;
}

export function SoundButtons() {
  const { music, effects, blocked } = useSound();
  return (
    <div className="sound" role="group" aria-label="Sonido">
      <div className="volume">
        <SoundButton on={music.on && !blocked} name="Música" onClick={toggleMusic}>
          <path d="M9 18 V5 L20 3 V16" /><circle cx={6} cy={18} r={3} fill="currentColor" /><circle cx={17} cy={16} r={3} fill="currentColor" />
        </SoundButton>
        <VolumeBar channel={music} label="Volumen de la música" onChange={(volume) => setVolume("music", volume)} />
      </div>
      <div className="volume">
        <SoundButton on={effects.on} name="Efectos" onClick={toggleEffects}>
          <path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor" /><path d="M16.5 9 Q18.5 12 16.5 15 M19 6.5 Q23 12 19 17.5" />
        </SoundButton>
        <VolumeBar channel={effects} label="Volumen de los efectos" onChange={(volume) => setVolume("effects", volume)} />
      </div>
    </div>
  );
}
