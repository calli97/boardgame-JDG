// El motor de sonido. La música va en un <audio>, que la baja de a poco; los
// efectos, en Web Audio, para que caigan justo con la animación y se encimen.
//
// El navegador no deja sonar nada hasta el primer toque o tecla: la música
// arranca ahí. El juego corre sin acceso al almacenamiento del navegador, así
// que lo que se apaga vuelve a estar prendido al recargar.
import { useSyncExternalStore } from "react";
import first from "./musica/campana.mp3?url";
import second from "./musica/aldea.mp3?url";
import type { Cue, Sound } from "./cues.ts";

const PIECES = [first, second];

export interface SoundState {
  /** Suena, o va a sonar apenas se pueda. */
  music: boolean;
  effects: boolean;
  /** Falta el primer toque. */
  blocked: boolean;
}
let state: SoundState = { music: true, effects: true, blocked: true };
const listeners = new Set<() => void>();
function update(change: Partial<SoundState>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

let player: HTMLAudioElement | null = null;
let piece = 0;
let context: AudioContext | null = null;
let output: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();

function playMusic() {
  if (!player) {
    player = new Audio(PIECES[piece]);
    player.addEventListener("ended", () => {
      piece = (piece + 1) % PIECES.length;
      player!.src = PIECES[piece]!;
      playMusic();
    });
  }
  if (!state.music || document.hidden) return;
  // Se rechaza si falta el primer toque (se reintenta en el que sigue) o si se apagó mientras cargaba.
  player.play().then(() => update({ blocked: false }), () => {});
}

async function loadEffects(ctx: AudioContext) {
  const { default: files } = await import("./files.ts");
  await Promise.all(
    Object.entries(files).map(async ([name, url]) => {
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
      buffers.set(name, await ctx.decodeAudioData(bytes.buffer));
    }),
  );
}

/** Con cada toque: arranca lo que el navegador tenía frenado. */
function unlock() {
  if (!context) {
    context = new AudioContext();
    output = context.createGain();
    output.gain.value = state.effects ? 1 : 0;
    output.connect(context.destination);
    loadEffects(context).catch((e) => console.error("efectos de sonido:", e));
  }
  if (context.state !== "running" && !document.hidden) context.resume().catch(() => {});
  if (!player || player.paused) playMusic();
}

/** Prepara el sonido; devuelve cómo apagarlo todo. */
export function startSound(): () => void {
  const onHide = () => {
    if (!context) return;
    if (document.hidden) {
      player?.pause();
      context.suspend().catch(() => {});
    } else unlock();
  };
  // En la fase de captura: el botón de la música ve primero si ya sonaba.
  const events = ["click", "keydown"] as const;
  const onTouch = (e: Event) => {
    if (!(e.target instanceof Element && e.target.closest(".sound"))) unlock();
  };
  events.forEach((n) => document.addEventListener(n, onTouch, true));
  document.addEventListener("visibilitychange", onHide);
  return () => {
    events.forEach((n) => document.removeEventListener(n, onTouch, true));
    document.removeEventListener("visibilitychange", onHide);
    player?.pause();
  };
}

export function toggleMusic() {
  // Todavía no sonaba: el toque la arranca en vez de apagarla.
  const music = state.blocked || !state.music;
  update({ music });
  if (music) unlock();
  else player?.pause();
}

export function toggleEffects() {
  update({ effects: !state.effects });
  if (state.effects) unlock();
  if (output) output.gain.value = state.effects ? 1 : 0;
}

/** Programa los sonidos de un paso. Devuelve cómo cancelar los que no empezaron. */
export function play(cues: Cue[]): () => void {
  if (!context || !output || context.state !== "running" || !state.effects) return () => {};
  const now = context.currentTime;
  const planned: { start: number; node: AudioBufferSourceNode }[] = [];
  for (const { sound, at, gain = 1 } of cues) {
    const buffer = buffers.get(sound satisfies Sound);
    if (!buffer) continue;
    const node = context.createBufferSource();
    node.buffer = buffer;
    const level = context.createGain();
    level.gain.value = gain;
    node.connect(level).connect(output);
    node.start(now + at);
    planned.push({ start: now + at, node });
  }
  return () => planned.forEach((p) => p.start > context!.currentTime && p.node.stop());
}

export const useSound = (): SoundState =>
  useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => state);
