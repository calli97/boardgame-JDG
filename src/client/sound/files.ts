// Los efectos, adentro del código: el host no deja que un juego pida archivos
// con fetch. Se carga aparte, para no demorar el arranque.
import type { Sound } from "./cues.ts";

const found = import.meta.glob<string>("./efectos/*.mp3", { query: "?inline", import: "default", eager: true });
export default Object.fromEntries(Object.entries(found).map(([path, url]) => [path.slice("./efectos/".length, -".mp3".length), url])) as Record<Sound, string>;
