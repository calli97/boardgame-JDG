// El motor de sonido. La música va en un <audio>, que la baja de a poco; los
// efectos, en Web Audio, para que caigan justo con la animación y se encimen.
// Los dos pasan por un volumen de Web Audio: en el iPhone el del <audio> es fijo.
//
// El navegador no deja sonar nada hasta el primer toque o tecla: la música
// arranca ahí. El juego corre sin acceso al almacenamiento del navegador, así
// que al recargar todo vuelve a estar prendido y al máximo.
import { useSyncExternalStore } from "react";
import first from "./musica/campana.mp3?url";
import second from "./musica/aldea.mp3?url";
import type { Cue, Sound } from "./cues.ts";

const PIECES = [first, second];

export interface Channel {
  /** Suena, o va a sonar apenas se pueda. */
  on: boolean;
  /** De 0 a 1; apagado, el que vuelve al prenderlo. */
  volume: number;
}
export interface SoundState {
  music: Channel;
  effects: Channel;
  /** Falta el primer toque. */
  blocked: boolean;
}
let state: SoundState = { music: { on: true, volume: 1 }, effects: { on: true, volume: 1 }, blocked: true };
const listeners = new Set<() => void>();
function update(change: Partial<SoundState>) {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
}

let player: HTMLAudioElement | null = null;
let piece = 0;
let context: AudioContext | null = null;
let outputs: Record<"music" | "effects", GainNode> | null = null;
const buffers = new Map<string, AudioBuffer>();

/** El oído no es lineal: al cuadrado, la mitad de la barra suena a la mitad. */
const gainOf = ({ on, volume }: Channel) => (on ? volume ** 2 : 0);

function playMusic() {
  if (!context || !outputs) return;
  if (!player) {
    player = new Audio();
    // El juego corre en un origen propio: sin esto, Web Audio recibe silencio.
    player.crossOrigin = "anonymous";
    player.src = PIECES[piece]!;
    context.createMediaElementSource(player).connect(outputs.music);
    player.addEventListener("ended", () => {
      piece = (piece + 1) % PIECES.length;
      player!.src = PIECES[piece]!;
      playMusic();
    });
  }
  if (!state.music.on || document.hidden) return;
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
    outputs = { music: context.createGain(), effects: context.createGain() };
    for (const channel of ["music", "effects"] as const) {
      outputs[channel].gain.value = gainOf(state[channel]);
      outputs[channel].connect(context.destination);
    }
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
    if (!(e.target instanceof Element && e.target.closest(".sound button"))) unlock();
  };
  events.forEach((n) => document.addEventListener(n, onTouch, true));
  document.addEventListener("visibilitychange", onHide);
  return () => {
    events.forEach((n) => document.removeEventListener(n, onTouch, true));
    document.removeEventListener("visibilitychange", onHide);
    player?.pause();
  };
}

function setChannel(name: "music" | "effects", channel: Channel) {
  update({ [name]: channel });
  if (channel.on) unlock();
  else if (name === "music") player?.pause();
  // De a poco, para que no haga un clic al mover la barra.
  if (context) outputs?.[name].gain.setTargetAtTime(gainOf(channel), context.currentTime, 0.02);
}

export function toggleMusic() {
  // Todavía no sonaba: el toque la arranca en vez de apagarla.
  setChannel("music", { ...state.music, on: state.blocked || !state.music.on });
}

export function toggleEffects() {
  setChannel("effects", { ...state.effects, on: !state.effects.on });
}

/** Mover la barra prende; llevarla a cero apaga, y el botón vuelve a un volumen que se oiga. */
export function setVolume(name: "music" | "effects", volume: number) {
  setChannel(name, volume > 0 ? { on: true, volume } : { on: false, volume: Math.max(state[name].volume, 0.3) });
}

/** Programa los sonidos de un paso. Devuelve cómo cancelar los que no empezaron. */
export function play(cues: Cue[]): () => void {
  if (!context || !outputs || context.state !== "running" || !state.effects.on) return () => {};
  const now = context.currentTime;
  const planned: { start: number; node: AudioBufferSourceNode }[] = [];
  for (const { sound, at, gain = 1 } of cues) {
    const buffer = buffers.get(sound satisfies Sound);
    if (!buffer) continue;
    const node = context.createBufferSource();
    node.buffer = buffer;
    const level = context.createGain();
    level.gain.value = gain;
    node.connect(level).connect(outputs.effects);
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
