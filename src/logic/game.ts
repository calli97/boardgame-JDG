// Juego de guerra. Ver README para las reglas tal como están implementadas.
// Corre en el host con goja: dados, mazo y sorteos salen de ctx.random.
import { accept, defineGame, nextPlayer, reject, seatOrder, sum, type MoveResult, type PlayerID, type Random } from "@boardgames/logic";
import { isAdmin, type Logic, type Status } from "./host.ts";
import { isSet, JOKERS, tradeValue } from "./cards.ts";
import { areNeighbors, CONTINENTS, CONTINENT_IDS, COUNTRIES, COUNTRY_IDS, countriesOf, isCountry, type ContinentId } from "./map.ts";
import { COLORS, COMMON_GOAL, goalParts, isDone, OBJECTIVE_IDS, occupyText, type Goal, type GoalPart } from "./objectives.ts";

/** Ejércitos de las dos colocaciones iniciales. */
export const INITIAL = [5, 3];
/** Ejércitos que da una tarjeta de un país propio. */
export const CARD_BONUS = 2;

export type Phase =
  | "inicio" // colocación inicial (5 y después 3)
  | "dados" // hay dados por tirar: ver `roll`
  | "atacar"
  | "ocupar" // recién conquistó: elige cuántos ejércitos pasan
  | "reagrupar"
  | "tarjeta" // robó: si es de un país propio puede usarla ahora
  | "incorporar"
  | "fin";

export interface HandCard {
  id: string;
  /** Ya dio sus 2 ejércitos. */
  used: boolean;
}

/** Una tirada en curso: cada uno tira los suyos cuando quiere. */
export interface Roll {
  /** Para ver quién empieza, o en un ataque. */
  kind: "inicio" | "ataque";
  /** Cuántos dados tira cada uno. */
  count: Record<PlayerID, number>;
  /** Los que todavía no tiraron. */
  waiting: PlayerID[];
  /** Lo que ya salió, de mayor a menor. */
  dice: Record<PlayerID, number[]>;
  attack: { player: PlayerID; defender: PlayerID; from: string; to: string } | null;
}

/** Lo que pasó en la última jugada, en orden. La UI lo anima. */
export type GameEvent =
  /** Puso ejércitos en un país o, con `n` negativo, los sacó. */
  | { type: "colocar"; player: PlayerID; country: string; n: number }
  | { type: "anuncio"; player: PlayerID; defender: PlayerID; from: string; to: string }
  /** Alguien tiró sus dados. */
  | { type: "tirada"; player: PlayerID; dice: number[]; roll: Roll }
  /** Empate al ver quién empieza: vuelven a tirar esos. */
  | { type: "desempate"; players: PlayerID[] }
  | { type: "empieza"; player: PlayerID }
  /** El admin lo sacó de la partida. */
  | { type: "afuera"; player: PlayerID }
  | {
      type: "ataque"; player: PlayerID; defender: PlayerID; from: string; to: string;
      /** Dados ordenados de mayor a menor. */
      attack: number[]; defense: number[]; attackLoss: number; defenseLoss: number;
      conquered: boolean; eliminated: boolean;
    }
  | { type: "mover"; player: PlayerID; from: string; to: string; n: number }
  /** `card` es null para los demás: solo la ve quien la robó. */
  | { type: "robar"; player: PlayerID; card: string | null }
  | { type: "usar"; player: PlayerID; card: string }
  | { type: "canje"; player: PlayerID; cards: string[]; armies: number };

export interface Rules {
  minThree: boolean;
  mustTrade: boolean;
  noRival: "derecha" | "24";
}

export interface State {
  order: PlayerID[];
  color: Record<PlayerID, string>;
  owner: Record<string, PlayerID>;
  armies: Record<string, number>;
  phase: Phase;
  turn: PlayerID;
  /** Quién abre las dos rondas de esta vuelta. */
  starter: PlayerID;
  /** Cada vuelta son una ronda de ataque y una de incorporación. 0 = preparación. */
  lap: number;
  /** Colocación inicial en curso: índice en INITIAL. */
  initial: number;
  /** Ejércitos por poner en este turno: libres y atados a un continente. */
  free: number;
  bonus: Partial<Record<ContinentId, number>>;
  /** Lo que ya puso en este turno: hasta que dice "listo" lo puede sacar. */
  placed: Record<string, number>;
  roll: Roll | null;
  /** Conquistó algo en este turno: al terminar roba. */
  conquered: boolean;
  pending: { from: string; to: string; max: number } | null;
  /** Ejércitos que llegaron a cada país en este reagrupamiento (no se mueven otra vez). */
  arrived: Record<string, number>;
  drawn: string | null;
  deck: string[];
  hands: Record<PlayerID, HandCard[]>;
  trades: Record<PlayerID, number>;
  objective: Record<PlayerID, string>;
  goal: Record<PlayerID, Goal>;
  /** Eliminados, en orden, y quién los eliminó. */
  out: PlayerID[];
  /** De los que están en `out`, los que sacó el admin: sus países siguen en el mapa. Falta en partidas de la 0.3. */
  gone?: PlayerID[];
  killer: Record<PlayerID, PlayerID>;
  winner: PlayerID | null;
  /** "solo": no quedó nadie más en juego. */
  winBy: "objetivo" | "comun" | "solo" | null;
  rules: Rules;
  events: GameEvent[];
  log: string[];
}

export type Move =
  /** Pone `n` ejércitos en un país; negativo, saca de los que puso en este turno. */
  | { type: "colocar"; country: string; n: number }
  /** Terminó de colocar. */
  | { type: "listo" }
  /** Tirar los dados propios. Con `player`, los de otro: solo puede el admin. */
  | { type: "tirar"; player?: PlayerID }
  | { type: "atacar"; from: string; to: string }
  | { type: "ocupar"; n: number }
  /** Mover en reagrupamiento; el primero cierra los ataques. */
  | { type: "reagrupar"; from: string; to: string; n: number }
  /** Terminar los ataques y pasar a reagrupar. */
  | { type: "finAtaque" }
  | { type: "terminar" }
  | { type: "usar"; card: string }
  | { type: "canjear"; cards: string[] };

export interface ObjectiveView {
  text: string;
  /** Aclaración cuando la tarjeta se convirtió en otro objetivo. */
  note: string | null;
  parts: GoalPart[];
}

export interface View {
  order: PlayerID[];
  color: Record<PlayerID, string>;
  owner: Record<string, PlayerID>;
  armies: Record<string, number>;
  phase: Phase;
  turn: PlayerID;
  starter: PlayerID;
  lap: number;
  initial: number;
  free: number;
  bonus: Partial<Record<ContinentId, number>>;
  placed: Record<string, number>;
  roll: Roll | null;
  conquered: boolean;
  pending: State["pending"];
  arrived: Record<string, number>;
  cardCount: Record<PlayerID, number>;
  trades: Record<PlayerID, number>;
  deckCount: number;
  out: PlayerID[];
  gone: PlayerID[];
  /** Quien mira es el admin. */
  admin: boolean;
  winner: PlayerID | null;
  winBy: State["winBy"];
  rules: Rules;
  events: GameEvent[];
  log: string[];
  /** Solo para quien mira. */
  me: { hand: HandCard[]; drawn: string | null; objective: ObjectiveView } | null;
  /** Objetivos de todos, al terminar la partida. */
  reveal: Record<PlayerID, ObjectiveView> | null;
}

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const isCount = (n: unknown): n is number => typeof n === "number" && n % 1 === 0 && n >= 1;
const countryName = (id: string) => COUNTRIES[id]!.name;

export const ownedBy = (s: Pick<State, "owner">, p: PlayerID): string[] => COUNTRY_IDS.filter((id) => s.owner[id] === p);
const alive = (s: State) => (id: PlayerID) => s.out.indexOf(id) < 0;

export const attackDice = (armies: number): number => Math.max(0, Math.min(3, armies - 1));
export const defenseDice = (armies: number): number => Math.min(3, armies);

/**
 * Ejércitos que se pueden sacar de un país en el reagrupamiento: los que tenía
 * al empezar, menos el que queda. Los que llegan no se mueven otra vez ni
 * reemplazan al que tiene que quedar.
 */
export function movable(s: Pick<State, "armies" | "arrived">, id: string): number {
  const n = s.armies[id]!;
  return Math.max(0, n - 1 - (s.arrived[id] ?? 0));
}

/** Compara las tiradas ya ordenadas; el empate es del defensor. */
export function compareDice(attack: readonly number[], defense: readonly number[]): { attackLoss: number; defenseLoss: number } {
  let attackLoss = 0;
  let defenseLoss = 0;
  for (let i = 0; i < Math.min(attack.length, defense.length); i++) {
    if (attack[i]! > defense[i]!) defenseLoss++;
    else attackLoss++;
  }
  return { attackLoss, defenseLoss };
}

/** Lo que recibe un jugador al incorporar, sin contar canjes. */
export function income(s: Pick<State, "owner" | "rules">, p: PlayerID): { free: number; bonus: Partial<Record<ContinentId, number>> } {
  const half = Math.floor(ownedBy(s, p).length / 2);
  const bonus: Partial<Record<ContinentId, number>> = {};
  for (const k of CONTINENT_IDS) if (countriesOf(k).every((id) => s.owner[id] === p)) bonus[k] = CONTINENTS[k].bonus;
  return { free: s.rules.minThree ? Math.max(3, half) : half, bonus };
}

/** Ejércitos que hay para poner en este turno, con los que ya puso. */
export const toPlace = (s: Pick<State, "free" | "bonus">): number => s.free + sum(CONTINENT_IDS.map((k) => s.bonus[k] ?? 0));
export const placedSoFar = (s: Pick<State, "placed">): number => sum(Object.keys(s.placed).map((id) => s.placed[id]!));

/** Por qué no se pueden poner `n` ejércitos más en ese país, o null. */
export function placementError(s: Pick<State, "owner" | "free" | "bonus" | "placed">, p: PlayerID, id: string, n: number): string | null {
  if (!isCountry(id) || s.owner[id] !== p) return "solo podés poner ejércitos en países tuyos";
  const left = toPlace(s) - placedSoFar(s) - n;
  if (left < 0) return `te quedan ${left + n} ejércitos para poner`;
  // Alcanza con que en cada continente completo quede al menos su bonus.
  let owed = 0;
  for (const k of CONTINENT_IDS) {
    const here = sum(Object.keys(s.placed).filter((x) => COUNTRIES[x]!.continent === k).map((x) => s.placed[x]!)) + (COUNTRIES[id]!.continent === k ? n : 0);
    owed += Math.max(0, (s.bonus[k] ?? 0) - here);
  }
  if (left < owed) return `los ${left + n} que quedan van en ${CONTINENT_IDS.filter((k) => s.bonus[k]).map((k) => CONTINENTS[k].name).join(" y ")}`;
  return null;
}

function addLog(s: State, ...lines: string[]): string[] {
  return s.log.concat(lines).slice(-30);
}

/** `{p1}` en el registro lo reemplaza la UI por el nombre. */
const at = (p: PlayerID) => `{${p}}`;

function parts(s: State, p: PlayerID): GoalPart[] {
  const g = s.goal[p]!;
  return goalParts(g, (id) => s.owner[id] === p, g.kind === "destruir" && s.killer[g.player] === p);
}

/** Cierra la partida si alguien cumplió. Primero mira al que juega. */
function checkWin(s: State): State {
  for (const p of !s.lap ? [] : [s.turn].concat(s.order.filter((x) => x !== s.turn))) {
    if (!alive(s)(p)) continue;
    const common = ownedBy(s, p).length >= COMMON_GOAL;
    if (!common && !isDone(parts(s, p))) continue;
    const winBy = isDone(parts(s, p)) ? "objetivo" : "comun";
    const line = winBy === "objetivo" ? "cumplió su objetivo y ganó" : `ocupó ${COMMON_GOAL} países y ganó`;
    return { ...s, phase: "fin", winner: p, winBy, pending: null, log: addLog(s, `${at(p)} ${line}`) };
  }
  const left = s.order.filter(alive(s));
  if (left.length > 1) return s;
  return { ...s, phase: "fin", winner: left[0]!, winBy: "solo", roll: null, pending: null, log: addLog(s, `${at(left[0]!)} quedó sin rivales y ganó`) };
}

const CLEAN = { free: 0, bonus: {}, placed: {}, roll: null, conquered: false, pending: null, arrived: {}, drawn: null };

function startIncome(s: State, p: PlayerID): State {
  return { ...s, ...CLEAN, ...income(s, p), phase: "incorporar", turn: p };
}

/** Siguiente jugador de la ronda, o null si ya jugaron todos desde `starter`. */
function nextInRound(s: State): PlayerID | null {
  const from = s.order.indexOf(s.starter);
  const n = s.order.length;
  const pos = (s.order.indexOf(s.turn) - from + n) % n;
  for (let i = pos + 1; i < n; i++) {
    const p = s.order[(from + i) % n]!;
    if (alive(s)(p)) return p;
  }
  return null;
}

/** Termina el turno de ataque: sigue el próximo o empieza la incorporación. */
function endAttack(s: State): State {
  const next = nextInRound(s);
  if (next) return { ...s, ...CLEAN, phase: "atacar", turn: next };
  const first = alive(s)(s.starter) ? s.starter : nextPlayer(s.order, s.starter, alive(s))!;
  return startIncome({ ...s, log: addLog(s, "Ronda de incorporación") }, first);
}

/** Termina el turno de incorporación: sigue el próximo o empieza otra vuelta. */
function endIncome(s: State): State {
  const next = nextInRound(s);
  if (next) return startIncome(s, next);
  const starter = nextPlayer(s.order, s.starter, alive(s))!;
  return { ...s, ...CLEAN, phase: "atacar", turn: starter, starter, lap: s.lap + 1, log: addLog(s, `Vuelta ${s.lap + 1}: ronda de ataque`) };
}

/** Un dado para cada uno de `players`, para ver quién empieza. */
function starterRoll(players: PlayerID[]): Roll {
  const count: Record<PlayerID, number> = {};
  for (const p of players) count[p] = 1;
  return { kind: "inicio", count, waiting: players, dice: {}, attack: null };
}

/** Salen los dados de `p`. */
function throwDice(s: State, p: PlayerID, random: Random): State {
  const r = s.roll!;
  const dice: number[] = [];
  for (let i = 0; i < r.count[p]!; i++) dice.push(random.die(6));
  dice.sort((a, b) => b - a);
  const roll: Roll = { ...r, dice: { ...r.dice, [p]: dice }, waiting: r.waiting.filter((x) => x !== p) };
  return { ...s, roll, events: s.events.concat([{ type: "tirada", player: p, dice, roll }]) };
}

/** Si ya tiraron todos los que juegan, tiran los que salieron de la partida y se ve qué pasó. */
function settleRoll(s: State, random: Random): State {
  if (s.roll!.waiting.some(alive(s))) return s;
  let next = s;
  for (const p of s.roll!.waiting) next = throwDice(next, p, random);
  const roll = next.roll!;
  if (roll.attack) return resolveAttack({ ...next, phase: "atacar", roll: null }, roll);

  // Quién empieza: el dado más alto; los empatados vuelven a tirar.
  const players = s.order.filter((x) => has(roll.dice, x));
  const max = Math.max(...players.map((x) => roll.dice[x]![0]!));
  const tied = players.filter((x) => roll.dice[x]![0] === max);
  if (tied.length > 1) return { ...next, roll: starterRoll(tied), events: next.events.concat([{ type: "desempate", players: tied }]) };
  const first = tied[0]!;
  return {
    ...next, ...CLEAN, phase: "atacar", turn: first, starter: first, lap: 1, events: next.events.concat([{ type: "empieza", player: first }]),
    log: addLog(next, `${at(first)} sacó el dado más alto y empieza`, "Vuelta 1: ronda de ataque"),
  };
}

/** Convierte la tarjeta de objetivo en lo que vale para ese jugador. */
function goalFor(id: string, p: PlayerID, order: PlayerID[], color: Record<PlayerID, string>, rules: Rules): Goal {
  if (id.indexOf("destruir-") !== 0) return { kind: "ocupar", id };
  const target = order.filter((x) => color[x] === id.slice("destruir-".length))[0];
  if (target && target !== p) return { kind: "destruir", player: target };
  // De a 2 se arranca con 25 países: ocupar 24 ya estaría cumplido.
  if (rules.noRival === "24" && order.length > 2) return { kind: "cantidad", n: 24 };
  // El turno sigue en sentido horario: a la derecha está el que juega antes.
  return { kind: "destruir", player: nextPlayer(order, p, () => true, -1)! };
}

function objectiveView(s: State, p: PlayerID): ObjectiveView {
  const card = s.objective[p]!;
  const goal = s.goal[p]!;
  const destroy = card.indexOf("destruir-") === 0 ? card.slice("destruir-".length) : null;
  const text = destroy ? `Destruir al ejército ${destroy}.` : occupyText(card);
  let note: string | null = null;
  if (destroy && goal.kind === "cantidad") note = `Pasó a ser: ocupar ${goal.n} países.`;
  if (goal.kind === "destruir" && s.color[goal.player] !== destroy) note = `Pasó a ser: destruir al jugador de tu derecha, el ejército ${s.color[goal.player]}.`;
  return { text, note, parts: parts(s, p) };
}

/** Pone o saca ejércitos de a poco: queda a la vista de todos hasta que dice "listo". */
function put(s: State, p: PlayerID, id: string, n: number): MoveResult<State> {
  if (!isCountry(id) || typeof n !== "number" || n % 1 !== 0 || n === 0) return reject("colocar", "cantidad inválida");
  const now = has(s.placed, id) ? s.placed[id]! : 0;
  const err = n > 0 ? placementError(s, p, id, n) : now < -n ? "solo podés sacar los que pusiste en este turno" : null;
  if (err) return reject("colocar", err);
  const placed = { ...s.placed, [id]: now + n };
  if (!placed[id]) delete placed[id];
  return accept<State>({ ...s, placed, armies: { ...s.armies, [id]: s.armies[id]! + n }, events: [{ type: "colocar", player: p, country: id, n }] });
}

/** Terminó de colocar: sigue el próximo, o la etapa que viene. */
function donePlacing(s: State, player: PlayerID): State {
  const total = placedSoFar(s);
  const where = COUNTRY_IDS.filter((id) => s.placed[id]).map((id) => `${countryName(id)} +${s.placed[id]}`).join(", ");
  const next: State = { ...s, placed: {}, log: total ? addLog(s, `${at(player)} puso ${total}: ${where}`) : s.log };
  return afterPlacing(next, player);
}

function afterPlacing(s: State, player: PlayerID): State {
  if (s.phase === "incorporar") return endIncome(s);
  const playing = s.order.filter(alive(s));
  const next = playing.filter((p) => s.order.indexOf(p) > s.order.indexOf(player))[0];
  if (next) return { ...s, turn: next };
  if (s.initial + 1 < INITIAL.length) return { ...s, turn: playing[0]!, initial: s.initial + 1, free: INITIAL[s.initial + 1]! };
  return { ...s, ...CLEAN, phase: "dados", roll: starterRoll(playing) };
}

function moveArmies(s: State, from: string, to: string, n: number): Record<string, number> {
  return { ...s.armies, [from]: s.armies[from]! - n, [to]: s.armies[to]! + n };
}

function attack(s: State, player: PlayerID, from: string, to: string): MoveResult<State> {
  if (!isCountry(from) || !isCountry(to)) return reject("pais", "país inválido");
  if (s.owner[from] !== player) return reject("pais", "tenés que atacar desde un país tuyo");
  if (s.owner[to] === player) return reject("pais", "ese país ya es tuyo");
  if (!areNeighbors(from, to)) return reject("limite", `${countryName(from)} no limita con ${countryName(to)}`);
  if (s.armies[from]! < 2) return reject("ejercitos", "para atacar hacen falta al menos 2 ejércitos");

  const defender = s.owner[to]!;
  return accept<State>({
    ...s, phase: "dados", events: [{ type: "anuncio", player, defender, from, to }],
    roll: {
      kind: "ataque", waiting: [player, defender], dice: {}, attack: { player, defender, from, to },
      count: { [player]: attackDice(s.armies[from]!), [defender]: defenseDice(s.armies[to]!) },
    },
  });
}

function resolveAttack(s: State, r: Roll): State {
  const { player, defender, from, to } = r.attack!;
  const [a, d] = [r.dice[player]!, r.dice[defender]!];
  const { attackLoss, defenseLoss } = compareDice(a, d);
  const armies = { ...s.armies, [from]: s.armies[from]! - attackLoss, [to]: s.armies[to]! - defenseLoss };
  const conquered = armies[to] === 0;
  const event = { type: "ataque" as const, player, defender, from, to, attack: a, defense: d, attackLoss, defenseLoss, conquered, eliminated: false };
  const text = `${at(player)} atacó ${countryName(to)} desde ${countryName(from)}: ${a.join("-")} contra ${d.join("-")}`;
  if (!conquered) return { ...s, armies, events: s.events.concat([event]), log: addLog(s, text) };

  // Pasa 1 ejército ya; si puede pasar más, lo elige en la fase "ocupar".
  const max = Math.min(3, armies[from]! - 1);
  armies[from] = armies[from]! - 1;
  armies[to] = 1;
  let next: State = {
    ...s, armies, owner: { ...s.owner, [to]: player }, conquered: true, events: s.events.concat([event]),
    phase: max > 1 ? "ocupar" : "atacar", pending: max > 1 ? { from, to, max } : null,
    log: addLog(s, text, `${at(player)} conquistó ${countryName(to)}`),
  };
  if (alive(next)(defender) && ownedBy(next, defender).length === 0) next = eliminate(next, defender, player);
  return checkWin(next);
}

function eliminate(s: State, dead: PlayerID, by: PlayerID): State {
  const goal = { ...s.goal };
  // A quien tenía que destruirlo y no llegó, el objetivo le pasa a 24 países.
  for (const p of s.order) {
    const g = goal[p]!;
    if (g.kind === "destruir" && g.player === dead && p !== by) goal[p] = { kind: "cantidad", n: 24 };
  }
  const events = s.events.map((e) => (e.type === "ataque" ? { ...e, eliminated: true } : e));
  return {
    ...s, goal, events, out: s.out.concat([dead]), killer: { ...s.killer, [dead]: by },
    hands: { ...s.hands, [by]: s.hands[by]!.concat(s.hands[dead]!), [dead]: [] },
    log: addLog(s, `${at(by)} eliminó a ${at(dead)}`),
  };
}

/** El admin saca a `p`: sus países quedan en el mapa, y la partida sigue sin él. */
function removePlayer(s0: State, p: PlayerID, random: Random): State {
  const goal = { ...s0.goal };
  for (const q of s0.order) {
    const g = goal[q]!;
    if (g.kind === "destruir" && g.player === p) goal[q] = { kind: "cantidad", n: 24 };
  }
  const s: State = {
    ...s0, goal, out: s0.out.concat([p]), gone: (s0.gone ?? []).concat([p]), events: [{ type: "afuera", player: p }],
    deck: random.shuffle(s0.deck.concat(s0.hands[p]!.map((c) => c.id))), hands: { ...s0.hands, [p]: [] },
    log: addLog(s0, `${at(p)} salió de la partida: sus países quedan en el mapa`),
  };
  return checkWin(s.order.filter(alive(s)).length > 1 ? skipPlayer(s, p, random) : s);
}

/** Lo que `p` tenía que hacer ahora se saltea. */
function skipPlayer(s: State, p: PlayerID, random: Random): State {
  const r = s.roll;
  if (r && !r.attack) {
    const dice = { ...r.dice };
    delete dice[p];
    return settleRoll({ ...s, roll: { ...r, dice, waiting: r.waiting.filter((x) => x !== p) } }, random);
  }
  if (s.turn !== p) return r ? settleRoll(s, random) : s;
  return s.phase === "inicio" || s.phase === "incorporar" ? afterPlacing({ ...s, placed: {} }, p) : endAttack(s);
}

const logic: Logic<State, Move, View> = {
  setup(ctx) {
    const n = ctx.players.length;
    if (n < 2 || n > 6) throw new Error("el juego de guerra es de 2 a 6 jugadores");
    const order = seatOrder(ctx.players);
    const o = ctx.options;
    const rules: Rules = {
      minThree: o.minimoTres === undefined ? true : !!o.minimoTres,
      mustTrade: !!o.canjeObligatorio,
      noRival: o.sinRival === "24" ? "24" : "derecha",
    };

    // Color elegido en la sala; al que no tenga (o lo repita) le toca uno libre.
    const color: Record<PlayerID, string> = {};
    const taken: string[] = [];
    for (const p of order) {
      const c = ctx.players.filter((x) => x.id === p)[0]!.color;
      if (c && COLORS.indexOf(c) >= 0 && taken.indexOf(c) < 0) {
        color[p] = c;
        taken.push(c);
      }
    }
    const spare = COLORS.filter((c) => taken.indexOf(c) < 0);
    for (const p of order) if (!color[p]) color[p] = spare.shift()!;

    // Se reparten todos los países; los que sobran van a jugadores sorteados.
    const owner: Record<string, PlayerID> = {};
    const armies: Record<string, number> = {};
    const lucky = ctx.random.shuffle(order);
    const even = COUNTRY_IDS.length - (COUNTRY_IDS.length % n);
    ctx.random.shuffle(COUNTRY_IDS).forEach((id, i) => {
      owner[id] = i < even ? order[i % n]! : lucky[i - even]!;
      armies[id] = 1;
    });

    // Objetivos: si el reparto ya cumple el que salió, se saca otra tarjeta.
    const objective: Record<PlayerID, string> = {};
    const goal: Record<PlayerID, Goal> = {};
    let cards = ctx.random.shuffle(OBJECTIVE_IDS);
    for (const p of order) {
      const id = cards.filter((x) => !isDone(goalParts(goalFor(x, p, order, color, rules), (k) => owner[k] === p, false)))[0]!;
      cards = cards.filter((x) => x !== id);
      objective[p] = id;
      goal[p] = goalFor(id, p, order, color, rules);
    }

    const hands: Record<PlayerID, HandCard[]> = {};
    const trades: Record<PlayerID, number> = {};
    for (const p of order) {
      hands[p] = [];
      trades[p] = 0;
    }
    return {
      order, color, owner, armies, phase: "inicio", turn: order[0]!, starter: order[0]!, lap: 0, initial: 0,
      ...CLEAN, free: INITIAL[0]!,
      deck: ctx.random.shuffle(COUNTRY_IDS.concat(JOKERS)),
      hands, trades, objective, goal, out: [], gone: [], killer: {}, winner: null, winBy: null, rules, events: [], log: [],
    };
  },

  move(s0, player, m, ctx) {
    if (!m || typeof m !== "object") return reject("jugada", "jugada inválida");
    if (s0.phase === "fin") return reject("terminado", "la partida terminó");
    const s: State = { ...s0, events: [] };
    if (m.type === "tirar") {
      if (s.phase !== "dados") return reject("fase", "ahora no hay que tirar los dados");
      const p = m.player === undefined ? player : m.player;
      if (p !== player) {
        if (!isAdmin(ctx)) return reject("admin", "solo el admin puede tirar por otro");
        if (s.roll!.waiting.indexOf(player) >= 0) return reject("dados", "primero tirá los tuyos");
      }
      if (s.order.indexOf(p) < 0 || !alive(s)(p)) return reject("turno", p === player ? "ya no estás en juego" : "ese jugador no está en juego");
      if (s.roll!.waiting.indexOf(p) < 0) return reject("dados", p === player ? "ahora no te toca tirar" : "ese jugador no tiene que tirar");
      return accept(settleRoll(throwDice(p === player ? s : { ...s, log: addLog(s, `El admin tiró los dados de ${at(p)}`) }, p, ctx.random), ctx.random));
    }
    if (player !== s.turn) return reject("turno", "no es tu turno");
    if (s.phase === "dados") return reject("fase", "primero hay que tirar los dados");
    const wrongPhase = () => reject("fase", "ahora no podés hacer eso");

    switch (m.type) {
      case "colocar":
      case "listo": {
        if (s.phase !== "inicio" && s.phase !== "incorporar") return wrongPhase();
        if (s.phase === "incorporar" && s.rules.mustTrade && s.hands[player]!.length >= 5) return reject("canje", "con 5 tarjetas o más primero tenés que canjear");
        if (m.type === "colocar") return put(s, player, m.country, m.n);
        const left = toPlace(s) - placedSoFar(s);
        return left ? reject("colocar", `te faltan poner ${left}`) : accept(donePlacing(s, player));
      }

      case "atacar":
        if (s.phase !== "atacar") return s.phase === "ocupar" ? reject("fase", "primero decidí cuántos ejércitos pasan") : wrongPhase();
        return attack(s, player, m.from, m.to);

      case "ocupar": {
        if (s.phase !== "ocupar" || !s.pending) return wrongPhase();
        const { from, to, max } = s.pending;
        if (!isCount(m.n) || m.n > max) return reject("cantidad", `podés pasar de 1 a ${max} ejércitos`);
        // El primero ya pasó al conquistar.
        const extra = m.n - 1;
        return accept<State>({
          ...s, phase: "atacar", pending: null, armies: moveArmies(s, from, to, extra),
          events: extra ? [{ type: "mover", player, from, to, n: extra }] : [],
        });
      }

      case "finAtaque":
        if (s.phase !== "atacar") return wrongPhase();
        return accept<State>({ ...s, phase: "reagrupar" });

      case "reagrupar": {
        if (s.phase !== "atacar" && s.phase !== "reagrupar") return wrongPhase();
        const { from, to, n } = m;
        if (!isCountry(from) || !isCountry(to) || s.owner[from] !== player || s.owner[to] !== player) return reject("pais", "solo entre países tuyos");
        if (!areNeighbors(from, to)) return reject("limite", `${countryName(from)} no limita con ${countryName(to)}`);
        const max = movable(s, from);
        if (!isCount(n) || n > max) return reject("cantidad", max ? `de ${countryName(from)} podés mover hasta ${max}` : `de ${countryName(from)} no podés mover más ejércitos`);
        return accept<State>({
          ...s, phase: "reagrupar", armies: moveArmies(s, from, to, n), arrived: { ...s.arrived, [to]: (s.arrived[to] ?? 0) + n },
          events: [{ type: "mover", player, from, to, n }], log: addLog(s, `${at(player)} movió ${n} de ${countryName(from)} a ${countryName(to)}`),
        });
      }

      case "terminar": {
        if (s.phase === "tarjeta") return accept(endAttack(s));
        if (s.phase !== "atacar" && s.phase !== "reagrupar") return wrongPhase();
        if (!s.conquered || s.deck.length === 0) return accept(endAttack(s));
        const card = s.deck[0]!;
        const next: State = {
          ...s, deck: s.deck.slice(1), drawn: card, hands: { ...s.hands, [player]: s.hands[player]!.concat([{ id: card, used: false }]) },
          events: [{ type: "robar", player, card }], log: addLog(s, `${at(player)} robó una tarjeta`),
        };
        // La fase es la misma sea cual sea la tarjeta: si no, los demás sabrían si es de un país propio.
        return accept<State>({ ...next, phase: "tarjeta" });
      }

      case "usar": {
        if (s.phase !== "tarjeta" && s.phase !== "incorporar") return wrongPhase();
        const held = s.hands[player]!.filter((c) => c.id === m.card)[0];
        if (!held || (s.phase === "tarjeta" && held.id !== s.drawn)) return reject("tarjeta", "no podés usar esa tarjeta");
        if (held.used) return reject("tarjeta", "esa tarjeta ya dio sus ejércitos");
        if (s.owner[held.id] !== player) return reject("tarjeta", "ese país no es tuyo");
        const next: State = {
          ...s, armies: { ...s.armies, [held.id]: s.armies[held.id]! + CARD_BONUS },
          hands: { ...s.hands, [player]: s.hands[player]!.map((c) => (c.id === held.id ? { id: c.id, used: true } : c)) },
          events: [{ type: "usar", player, card: held.id }], log: addLog(s, `${at(player)} mostró la tarjeta de ${countryName(held.id)} y sumó ${CARD_BONUS} ahí`),
        };
        return accept(s.phase === "tarjeta" ? endAttack(next) : next);
      }

      case "canjear": {
        if (s.phase !== "incorporar") return wrongPhase();
        const cards = m.cards;
        const hand = s.hands[player]!;
        if (!Array.isArray(cards) || cards.length !== 3 || cards.some((c, i) => cards.indexOf(c) !== i || !hand.some((h) => h.id === c))) return reject("canje", "elegí 3 tarjetas tuyas");
        if (!isSet(cards)) return reject("canje", "tienen que ser 3 símbolos iguales o 3 distintos");
        const times = s.trades[player]! + 1;
        const armies = tradeValue(times);
        return accept<State>({
          ...s, free: s.free + armies, trades: { ...s.trades, [player]: times },
          hands: { ...s.hands, [player]: hand.filter((h) => cards.indexOf(h.id) < 0) },
          deck: ctx.random.shuffle(s.deck.concat(cards)),
          events: [{ type: "canje", player, cards: cards.slice(), armies }], log: addLog(s, `${at(player)} hizo su canje n.º ${times}: ${armies} ejércitos`),
        });
      }
    }
    return reject("jugada", "jugada desconocida");
  },

  remove(s, player, ctx) {
    if (s.phase === "fin") return reject("terminado", "la partida terminó");
    if (s.order.indexOf(player) < 0 || !alive(s)(player)) return reject("jugador", "ya no está en juego");
    return accept(removePlayer(s, player, ctx.random));
  },

  view(s, viewer, ctx) {
    const cardCount: Record<PlayerID, number> = {};
    for (const p of s.order) cardCount[p] = s.hands[p]!.length;
    let reveal: Record<PlayerID, ObjectiveView> | null = null;
    if (s.phase === "fin") {
      reveal = {};
      for (const p of s.order) reveal[p] = objectiveView(s, p);
    }
    return {
      order: s.order, color: s.color, owner: s.owner, armies: s.armies, phase: s.phase, turn: s.turn, starter: s.starter, lap: s.lap,
      initial: s.initial, free: s.free, bonus: s.bonus, placed: s.placed, roll: s.roll, conquered: s.conquered, pending: s.pending, arrived: s.arrived,
      cardCount, trades: s.trades, deckCount: s.deck.length, out: s.out, gone: s.gone ?? [], admin: isAdmin(ctx), winner: s.winner, winBy: s.winBy, rules: s.rules, log: s.log,
      events: s.events.map((e) => (e.type === "robar" && e.player !== viewer ? { ...e, card: null } : e)),
      me: viewer !== null && has(s.hands, viewer)
        ? { hand: s.hands[viewer]!, drawn: viewer === s.turn ? s.drawn : null, objective: objectiveView(s, viewer) }
        : null,
      reveal,
    };
  },

  status(s): Status {
    if (s.phase === "fin") {
      const rest = s.order.filter((p) => p !== s.winner && alive(s)(p)).sort((a, b) => ownedBy(s, b).length - ownedBy(s, a).length);
      const ranking: PlayerID[][] = [[s.winner!]];
      for (const p of rest) {
        const prev = ranking[ranking.length - 1]!;
        if (prev[0] !== s.winner && ownedBy(s, prev[0]!).length === ownedBy(s, p).length) prev.push(p);
        else ranking.push([p]);
      }
      for (const p of s.out.slice().reverse()) ranking.push([p]);
      return { phase: "over", ranking, label: s.winBy === "solo" ? "Quedó sin rivales" : s.winBy === "objetivo" ? "Cumplió su objetivo secreto" : `Ocupó ${COMMON_GOAL} países` };
    }
    const label =
      s.lap === 0 && s.phase === "dados" ? "Preparación: quién empieza" : s.phase === "inicio" ? `Preparación: poner ${s.free} ejércitos` : `Vuelta ${s.lap}: ${s.phase === "incorporar" ? "incorporación" : "ataque"}`;
    return { phase: "playing", activePlayers: s.phase === "dados" ? s.roll!.waiting.filter(alive(s)) : [s.turn], adminMoves: s.phase === "dados", label };
  },
};

export default defineGame<State, Move, View>(logic);
