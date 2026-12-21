// Juego de guerra. Ver README para las reglas tal como están implementadas.
// Corre en el host con goja: dados, mazo y sorteos salen de ctx.random.
import { accept, defineGame, nextPlayer, reject, seatOrder, sum, type GameStatus, type MoveResult, type PlayerID, type Random } from "@boardgames/logic";
import { isSet, JOKERS, tradeValue } from "./cards.ts";
import { areNeighbors, CONTINENTS, CONTINENT_IDS, COUNTRIES, COUNTRY_IDS, countriesOf, isCountry, type ContinentId } from "./map.ts";
import { COLORS, COMMON_GOAL, goalParts, isDone, OBJECTIVE_IDS, occupyText, type Goal, type GoalPart } from "./objectives.ts";

/** Ejércitos de las dos colocaciones iniciales. */
export const INITIAL = [5, 3];
/** Ejércitos que da una tarjeta de un país propio. */
export const CARD_BONUS = 2;

export type Phase =
  | "inicio" // colocación inicial (5 y después 3)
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

/** Lo que pasó en la última jugada, en orden. La UI lo anima. */
export type GameEvent =
  | { type: "colocar"; player: PlayerID; puts: Record<string, number> }
  | { type: "sorteo"; rolls: { player: PlayerID; die: number }[]; first: PlayerID }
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
  killer: Record<PlayerID, PlayerID>;
  winner: PlayerID | null;
  winBy: "objetivo" | "comun" | null;
  rules: Rules;
  events: GameEvent[];
  log: string[];
}

export type Move =
  /** Pone todos los ejércitos del turno de una vez. */
  | { type: "colocar"; puts: Record<string, number> }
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
  free: number;
  bonus: Partial<Record<ContinentId, number>>;
  conquered: boolean;
  pending: State["pending"];
  arrived: Record<string, number>;
  cardCount: Record<PlayerID, number>;
  trades: Record<PlayerID, number>;
  deckCount: number;
  out: PlayerID[];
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

/** Ejércitos que se pueden sacar de un país en el reagrupamiento. */
export function movable(s: Pick<State, "armies" | "arrived">, id: string): number {
  const n = s.armies[id]!;
  return Math.max(0, Math.min(n - 1, n - (s.arrived[id] ?? 0)));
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

/** Problema de una colocación, o null si está bien. La UI usa lo mismo antes de mandar. */
export function placementError(s: Pick<State, "owner" | "free" | "bonus">, p: PlayerID, puts: Record<string, number>): string | null {
  const ids = Object.keys(puts);
  for (const id of ids) {
    if (!isCountry(id) || s.owner[id] !== p) return "solo podés poner ejércitos en países tuyos";
    if (!isCount(puts[id])) return "cantidad inválida";
  }
  const total = s.free + sum(CONTINENT_IDS.map((k) => s.bonus[k] ?? 0));
  const placed = sum(ids.map((id) => puts[id]!));
  if (placed > total) return `tenés ${total} ejércitos para poner`;
  // Alcanza con que en cada continente completo quede al menos su bonus.
  for (const k of CONTINENT_IDS) {
    const need = s.bonus[k] ?? 0;
    const here = sum(ids.filter((id) => COUNTRIES[id]!.continent === k).map((id) => puts[id]!));
    if (here < need && total - placed < need - here) return `${need} de los ejércitos van en ${CONTINENTS[k].name}`;
  }
  if (placed < total) return `te faltan poner ${total - placed}`;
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
  for (const p of [s.turn].concat(s.order.filter((x) => x !== s.turn))) {
    if (!alive(s)(p)) continue;
    const common = ownedBy(s, p).length >= COMMON_GOAL;
    if (!common && !isDone(parts(s, p))) continue;
    const winBy = isDone(parts(s, p)) ? "objetivo" : "comun";
    const line = winBy === "objetivo" ? "cumplió su objetivo y ganó" : `ocupó ${COMMON_GOAL} países y ganó`;
    return { ...s, phase: "fin", winner: p, winBy, pending: null, log: addLog(s, `${at(p)} ${line}`) };
  }
  return s;
}

const CLEAN = { free: 0, bonus: {}, conquered: false, pending: null, arrived: {}, drawn: null };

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

/** Sortea quién empieza: el dado más alto; los empatados vuelven a tirar. */
function drawStarter(order: PlayerID[], random: Random): { rolls: { player: PlayerID; die: number }[]; first: PlayerID } {
  const rolls: { player: PlayerID; die: number }[] = [];
  let tied = order;
  for (let round = 0; tied.length > 1 && round < 50; round++) {
    const dice = tied.map((player) => ({ player, die: random.die(6) }));
    rolls.push(...dice);
    const max = Math.max(...dice.map((d) => d.die));
    tied = dice.filter((d) => d.die === max).map((d) => d.player);
  }
  return { rolls, first: tied[0]! };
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

function place(s: State, puts: Record<string, number>): Record<string, number> {
  const armies = { ...s.armies };
  for (const id of Object.keys(puts)) armies[id] = armies[id]! + puts[id]!;
  return armies;
}

function moveArmies(s: State, from: string, to: string, n: number): Record<string, number> {
  return { ...s.armies, [from]: s.armies[from]! - n, [to]: s.armies[to]! + n };
}

function attack(s: State, player: PlayerID, from: string, to: string, random: Random): MoveResult<State> {
  if (!isCountry(from) || !isCountry(to)) return reject("pais", "país inválido");
  if (s.owner[from] !== player) return reject("pais", "tenés que atacar desde un país tuyo");
  if (s.owner[to] === player) return reject("pais", "ese país ya es tuyo");
  if (!areNeighbors(from, to)) return reject("limite", `${countryName(from)} no limita con ${countryName(to)}`);
  if (s.armies[from]! < 2) return reject("ejercitos", "para atacar hacen falta al menos 2 ejércitos");

  const defender = s.owner[to]!;
  const roll = (n: number) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push(random.die(6));
    return out.sort((a, b) => b - a);
  };
  const a = roll(attackDice(s.armies[from]!));
  const d = roll(defenseDice(s.armies[to]!));
  const { attackLoss, defenseLoss } = compareDice(a, d);
  const armies = { ...s.armies, [from]: s.armies[from]! - attackLoss, [to]: s.armies[to]! - defenseLoss };
  const conquered = armies[to] === 0;
  const event = { type: "ataque" as const, player, defender, from, to, attack: a, defense: d, attackLoss, defenseLoss, conquered, eliminated: false };
  const text = `${at(player)} atacó ${countryName(to)} desde ${countryName(from)}: ${a.join("-")} contra ${d.join("-")}`;
  if (!conquered) return accept({ ...s, armies, events: [event], log: addLog(s, text) });

  // Pasa 1 ejército ya; si puede pasar más, lo elige en la fase "ocupar".
  const max = Math.min(3, armies[from]! - 1);
  armies[from] = armies[from]! - 1;
  armies[to] = 1;
  let next: State = {
    ...s, armies, owner: { ...s.owner, [to]: player }, conquered: true, events: [event],
    phase: max > 1 ? "ocupar" : "atacar", pending: max > 1 ? { from, to, max } : null,
    log: addLog(s, text, `${at(player)} conquistó ${countryName(to)}`),
  };
  if (ownedBy(next, defender).length === 0) next = eliminate(next, defender, player);
  return accept(checkWin(next));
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

export default defineGame<State, Move, View>({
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
      hands, trades, objective, goal, out: [], killer: {}, winner: null, winBy: null, rules, events: [], log: [],
    };
  },

  move(s0, player, m, ctx) {
    if (!m || typeof m !== "object") return reject("jugada", "jugada inválida");
    if (s0.phase === "fin") return reject("terminado", "la partida terminó");
    if (player !== s0.turn) return reject("turno", "no es tu turno");
    const s: State = { ...s0, events: [] };
    const wrongPhase = () => reject("fase", "ahora no podés hacer eso");

    switch (m.type) {
      case "colocar": {
        if (s.phase !== "inicio" && s.phase !== "incorporar") return wrongPhase();
        if (!m.puts || typeof m.puts !== "object" || Array.isArray(m.puts)) return reject("jugada", "jugada inválida");
        if (s.phase === "incorporar" && s.rules.mustTrade && s.hands[player]!.length >= 5) return reject("canje", "con 5 tarjetas o más primero tenés que canjear");
        const err = placementError(s, player, m.puts);
        if (err) return reject("colocar", err);
        const puts: Record<string, number> = {};
        for (const id of COUNTRY_IDS) if (has(m.puts, id)) puts[id] = m.puts[id]!;
        const total = sum(Object.keys(puts).map((id) => puts[id]!));
        const where = Object.keys(puts).map((id) => `${countryName(id)} +${puts[id]}`).join(", ");
        const next: State = {
          ...s, armies: place(s, puts), events: total ? [{ type: "colocar", player, puts }] : [],
          log: total ? addLog(s, `${at(player)} puso ${total}: ${where}`) : s.log,
        };
        if (s.phase === "incorporar") return accept(endIncome(next));
        const i = s.order.indexOf(player) + 1;
        if (i < s.order.length) return accept({ ...next, turn: s.order[i]! });
        if (s.initial + 1 < INITIAL.length) return accept({ ...next, turn: s.order[0]!, initial: s.initial + 1, free: INITIAL[s.initial + 1]! });
        const { rolls, first } = drawStarter(s.order, ctx.random);
        return accept<State>({
          ...next, ...CLEAN, phase: "atacar", turn: first, starter: first, lap: 1,
          events: next.events.concat([{ type: "sorteo", rolls, first }]),
          log: addLog(next, `${at(first)} sacó el dado más alto y empieza`, "Vuelta 1: ronda de ataque"),
        });
      }

      case "atacar":
        if (s.phase !== "atacar") return s.phase === "ocupar" ? reject("fase", "primero decidí cuántos ejércitos pasan") : wrongPhase();
        return attack(s, player, m.from, m.to, ctx.random);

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
          ...s, armies: place(s, { [held.id]: CARD_BONUS }),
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

  view(s, viewer) {
    const cardCount: Record<PlayerID, number> = {};
    for (const p of s.order) cardCount[p] = s.hands[p]!.length;
    let reveal: Record<PlayerID, ObjectiveView> | null = null;
    if (s.phase === "fin") {
      reveal = {};
      for (const p of s.order) reveal[p] = objectiveView(s, p);
    }
    return {
      order: s.order, color: s.color, owner: s.owner, armies: s.armies, phase: s.phase, turn: s.turn, starter: s.starter, lap: s.lap,
      free: s.free, bonus: s.bonus, conquered: s.conquered, pending: s.pending, arrived: s.arrived,
      cardCount, trades: s.trades, deckCount: s.deck.length, out: s.out, winner: s.winner, winBy: s.winBy, rules: s.rules, log: s.log,
      events: s.events.map((e) => (e.type === "robar" && e.player !== viewer ? { ...e, card: null } : e)),
      me: viewer !== null && has(s.hands, viewer)
        ? { hand: s.hands[viewer]!, drawn: viewer === s.turn ? s.drawn : null, objective: objectiveView(s, viewer) }
        : null,
      reveal,
    };
  },

  status(s): GameStatus {
    if (s.phase === "fin") {
      const rest = s.order.filter((p) => p !== s.winner && alive(s)(p)).sort((a, b) => ownedBy(s, b).length - ownedBy(s, a).length);
      const ranking: PlayerID[][] = [[s.winner!]];
      for (const p of rest) {
        const prev = ranking[ranking.length - 1]!;
        if (prev[0] !== s.winner && ownedBy(s, prev[0]!).length === ownedBy(s, p).length) prev.push(p);
        else ranking.push([p]);
      }
      for (const p of s.out.slice().reverse()) ranking.push([p]);
      return { phase: "over", ranking, label: s.winBy === "objetivo" ? "Cumplió su objetivo secreto" : `Ocupó ${COMMON_GOAL} países` };
    }
    const label =
      s.phase === "inicio" ? `Preparación: poner ${s.free} ejércitos` : `Vuelta ${s.lap}: ${s.phase === "incorporar" ? "incorporación" : "ataque"}`;
    return { phase: "playing", activePlayers: [s.turn], label };
  },
});
