import { test } from "node:test";
import assert from "node:assert/strict";
import { createRandom, makePlayers, playRandom, TestMatch } from "@boardgames/testing";
import { botMove } from "./bot.ts";
import { isSet, symbolOf, tradeValue } from "./cards.ts";
import game, { compareDice, income, ownedBy, type Move, type State, type View } from "./game.ts";
import type { Logic } from "./host.ts";
import { COUNTRIES, COUNTRY_IDS, CONTINENTS, CONTINENT_IDS, countriesOf, type ContinentId } from "./map.ts";
import { COLORS, goalParts, isDone, OBJECTIVE_IDS, occupyText } from "./objectives.ts";

type M = TestMatch<State, Move, View>;

const match = (players = 3, options = {}): M => new TestMatch(game, { players: makePlayers(players, COLORS), seed: "s", options });
function patch(m: M, f: (s: State) => void) {
  const s = m.state;
  f(s);
  m.setState(s);
}
/** Tira los dados que falten, cada uno los suyos. */
function roll(m: M) {
  while (m.state.phase === "dados") m.play(m.state.roll!.waiting[0]!, { type: "tirar" });
}
/** Coloca todo en un turno y avisa que terminó. */
function put(m: M, p: string, puts: Record<string, number>) {
  for (const id of Object.keys(puts)) m.play(p, { type: "colocar", country: id, n: puts[id]! });
  m.play(p, { type: "listo" });
}
/** El admin (que juega de `player`, o mira con null) hace algo, como lo pasa el host 0.4.3. */
function admin(m: M, fn: "move" | "remove", player: string | null, move?: Move) {
  const ctx = { players: m.players, options: m.options, admin: true, random: createRandom(`${m.seq}-${JSON.stringify(m.state.log)}`) };
  const rules = game as Logic<State, Move, View>;
  const r = fn === "remove" ? rules.remove(m.state, player!, ctx) : rules.move(m.state, player as string, move!, ctx);
  if (r.ok) {
    // Como el host: el estado viaja en JSON, y nadie que salió puede tener que jugar.
    m.setState(JSON.parse(JSON.stringify(r.state)));
    assert.ok(m.active().every((p) => !m.state.out.includes(p)), `le toca a uno que salió: ${m.active()} (${m.state.phase})`);
    assert.ok(m.isOver() || m.active().length > 0);
  }
  return r;
}
const remove = (m: M, p: string) => assert.ok(admin(m, "remove", p).ok);

/**
 * Partida de 4 en el turno de ataque de p1, que tiene los países indicados. p3
 * tiene Japón, Java y Madagascar; el resto va mitad a p2 y mitad a p4 (nadie
 * llega a 30). Los objetivos no se cumplen solos.
 */
function battle(p1: Record<string, number>): M {
  const m = match(4);
  patch(m, (s) => {
    COUNTRY_IDS.forEach((id, i) => {
      s.owner[id] = i % 2 ? "p2" : "p4";
      s.armies[id] = 1;
    });
    for (const id of ["japon", "java", "madagascar"]) s.owner[id] = "p3";
    for (const id of Object.keys(p1)) {
      s.owner[id] = "p1";
      s.armies[id] = p1[id]!;
    }
    s.phase = "atacar";
    s.lap = 1;
    s.turn = s.starter = "p1";
    s.free = 0;
    for (const p of s.order) s.goal[p] = { kind: "cantidad", n: 50 };
  });
  return m;
}
/** Ataca hasta conquistar, reponiendo el origen para que no dependa de los dados. */
function conquer(m: M, player: string, from: string, to: string, left = 10) {
  for (let i = 0; i < 200; i++) {
    patch(m, (s) => { s.armies[from] = left; s.armies[to] = 1; });
    m.play(player, { type: "atacar", from, to });
    roll(m);
    if (m.state.owner[to] === player) return;
  }
  throw new Error("no conquistó");
}

test("el mapa: 50 países, 6 continentes y límites simétricos", () => {
  assert.equal(COUNTRY_IDS.length, 50);
  const sizes: Record<ContinentId, number> = { ams: 6, amn: 10, eur: 9, asi: 15, afr: 6, oce: 4 };
  for (const k of CONTINENT_IDS) assert.equal(countriesOf(k).length, sizes[k]);
  for (const a of COUNTRY_IDS)
    for (const b of COUNTRIES[a]!.borders) {
      assert.ok(COUNTRIES[b], `${a} limita con ${b}, que no existe`);
      assert.ok(COUNTRIES[b]!.borders.includes(a), `${a} limita con ${b} pero no al revés`);
    }
});

test("dados: ejemplos del reglamento, el empate es del defensor", () => {
  assert.deepEqual(compareDice([6, 4, 2], [5, 4]), { attackLoss: 1, defenseLoss: 1 });
  assert.deepEqual(compareDice([5, 3], [6, 2, 1]), { attackLoss: 1, defenseLoss: 1 });
  assert.deepEqual(compareDice([3], [3, 1]), { attackLoss: 1, defenseLoss: 0 });
});

test("canjes: valores y combinaciones", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(tradeValue), [4, 7, 10, 15, 20, 25, 30]);
  const of = (s: string) => COUNTRY_IDS.filter((id) => symbolOf(id) === s);
  const [g, c, b] = [of("globo"), of("canon"), of("galeon")];
  assert.deepEqual([g.length, c.length, b.length], [17, 17, 16]);
  assert.ok(isSet([g[0]!, g[1]!, g[2]!]));
  assert.ok(isSet([g[0]!, c[0]!, b[0]!]));
  assert.ok(!isSet([g[0]!, g[1]!, b[0]!]));
  assert.ok(isSet([g[0]!, g[1]!, "comodin1"]));
  assert.ok(isSet([g[0]!, c[0]!, "comodin1"]));
  assert.ok(isSet([g[0]!, "comodin1", "comodin2"]));
});

test("preparación: reparte todo, 5 y después 3 por turnos, y sortea quién empieza", () => {
  const m = match(4);
  const counts = m.state.order.map((p) => ownedBy(m.state, p).length).sort();
  assert.deepEqual(counts, [12, 12, 13, 13]);
  assert.equal(m.state.deck.length, 52);
  for (const n of [5, 3])
    for (const p of ["p1", "p2", "p3", "p4"]) {
      const at = ownedBy(m.state, p)[0]!;
      const other = COUNTRY_IDS.find((id) => m.state.owner[id] !== p)!;
      m.reject(p, { type: "colocar", country: at, n: n + 1 }, "colocar");
      m.reject(p, { type: "colocar", country: other, n: 1 }, "colocar");
      m.play(p, { type: "colocar", country: at, n: n - 1 });
      m.reject(p, { type: "listo" }, "colocar");
      put(m, p, { [at]: 1 });
    }
  assert.deepEqual(m.active(), ["p1", "p2", "p3", "p4"]);
  roll(m);
  const s = m.state;
  assert.equal(s.phase, "atacar");
  assert.equal(s.turn, s.starter);
  assert.deepEqual(s.events.at(-1), { type: "empieza", player: s.turn });
  assert.equal(COUNTRY_IDS.reduce((a, id) => a + s.armies[id]!, 0), 50 + 4 * 8);
});

test("atacar: límites, 2 ejércitos como mínimo y cantidad de dados", () => {
  const m = battle({ argentina: 1, egipto: 4, alaska: 2 });
  m.reject("p2", { type: "atacar", from: "brasil", to: "argentina" }, "turno");
  m.reject("p1", { type: "atacar", from: "argentina", to: "chile" }, "ejercitos");
  m.reject("p1", { type: "atacar", from: "egipto", to: "brasil" }, "limite");
  m.reject("p1", { type: "atacar", from: "brasil", to: "peru" }, "pais");
  m.reject("p1", { type: "atacar", from: "argentina", to: "argentina" }, "pais");
  m.reject("p1", { type: "atacar", from: "egipto", to: "__proto__" }, "pais");
  patch(m, (s) => { s.armies.polonia = 5; });
  m.play("p1", { type: "atacar", from: "egipto", to: "polonia" });
  roll(m);
  const e = m.state.events[1]!;
  assert.ok(e.type === "ataque");
  assert.deepEqual([e.attack.length, e.defense.length], [3, 3]);
  assert.equal(e.attackLoss + e.defenseLoss, 3);
  assert.equal(m.state.armies.egipto, 4 - e.attackLoss);
  patch(m, (s) => { s.armies.kamchatka = 2; });
  m.play("p1", { type: "atacar", from: "alaska", to: "kamchatka" });
  roll(m);
  const f = m.state.events[1]!;
  assert.ok(f.type === "ataque");
  assert.deepEqual([f.attack.length, f.defense.length], [1, 2]);
});

test("conquistar: pasan de 1 a 3 y siempre queda 1", () => {
  const m = battle({ argentina: 10 });
  conquer(m, "p1", "argentina", "chile");
  assert.equal(m.state.phase, "ocupar");
  m.reject("p1", { type: "atacar", from: "argentina", to: "brasil" }, "fase");
  m.reject("p1", { type: "ocupar", n: 4 }, "cantidad");
  m.reject("p1", { type: "ocupar", n: 0 }, "cantidad");
  const before = m.state.armies.argentina!;
  m.play("p1", { type: "ocupar", n: 3 });
  assert.equal(m.state.armies.chile, 3);
  assert.equal(m.state.armies.argentina, before - 2);
  // Con 2 ejércitos en el origen solo puede pasar 1: no pregunta.
  conquer(m, "p1", "argentina", "uruguay", 2);
  assert.equal(m.state.phase, "atacar");
  assert.deepEqual([m.state.armies.argentina, m.state.armies.uruguay], [1, 1]);
});

test("ataque: cada uno tira sus dados, en cualquier orden, y nadie tira por otro", () => {
  const m = battle({ argentina: 9 });
  patch(m, (s) => { s.owner.brasil = "p2"; s.armies.brasil = 9; });
  m.play("p1", { type: "atacar", from: "argentina", to: "brasil" });
  assert.deepEqual(m.active(), ["p1", "p2"]);
  assert.deepEqual(m.state.roll!.count, { p1: 3, p2: 3 });
  m.reject("p1", { type: "atacar", from: "argentina", to: "brasil" }, "fase");
  m.reject("p1", { type: "terminar" }, "fase");
  m.reject("p3", { type: "tirar" }, "dados");
  m.play("p2", { type: "tirar" });
  m.reject("p2", { type: "tirar" }, "dados");
  assert.equal(m.state.armies.argentina! + m.state.armies.brasil!, 18);
  const mine = m.state.roll!.dice.p2;
  // El que ya tiró y el que no juega el ataque no pueden tirar por el que falta.
  for (const p of ["p2", "p3"]) m.reject(p, { type: "tirar", player: "p1" }, "admin");
  assert.deepEqual(m.active(), ["p1"]);
  m.play("p1", { type: "tirar" });
  const s = m.state;
  assert.deepEqual([s.phase, s.roll, s.armies.argentina! + s.armies.brasil!], ["atacar", null, 15]);
  const [thrown, e] = s.events;
  assert.ok(thrown!.type === "tirada" && thrown!.player === "p1");
  assert.ok(e!.type === "ataque" && e!.defense.join() === mine!.join());
});

test("quién empieza: tiran todos y los empatados vuelven a tirar", () => {
  let ties = 0;
  for (let i = 0; i < 20; i++) {
    const m: M = new TestMatch(game, { players: makePlayers(4, COLORS), seed: "d" + i, options: {} });
    while (m.state.phase === "inicio") put(m, m.state.turn, { [ownedBy(m.state, m.state.turn)[0]!]: m.state.free });
    while (m.state.phase === "dados") {
      const waiting = m.state.roll!.waiting;
      for (const p of waiting) m.play(p, { type: "tirar" });
      const e = m.state.events;
      const dice = e.find((x) => x.type === "tirada")!.roll.dice;
      const max = Math.max(...waiting.map((p) => dice[p]![0]!));
      const best = waiting.filter((p) => dice[p]![0] === max);
      if (best.length > 1) {
        ties++;
        assert.deepEqual(m.state.roll!.waiting, best);
      } else assert.deepEqual([m.state.phase, m.state.turn, m.state.starter], ["atacar", best[0], best[0]]);
    }
  }
  assert.ok(ties > 0);
});

test("colocar de a uno: se ve al momento y se puede sacar hasta decir listo", () => {
  const m = battle({ argentina: 1, chile: 1 });
  patch(m, (s) => { Object.assign(s, { phase: "incorporar", free: 4, bonus: {} }); });
  m.play("p1", { type: "colocar", country: "argentina", n: 1 });
  assert.deepEqual([m.view("p3").armies.argentina, m.view("p3").placed], [2, { argentina: 1 }]);
  m.reject("p1", { type: "colocar", country: "argentina", n: -2 }, "colocar");
  m.reject("p1", { type: "colocar", country: "chile", n: -1 }, "colocar");
  m.reject("p1", { type: "colocar", country: "argentina", n: 0 }, "colocar");
  m.play("p1", { type: "colocar", country: "argentina", n: -1 });
  put(m, "p1", { chile: 4 });
  assert.deepEqual([m.state.armies.argentina, m.state.armies.chile, m.state.placed, m.state.turn], [1, 5, {}, "p2"]);
});

test("reagrupar: a un limítrofe propio, sin cadenas, y no se ataca más", () => {
  const m = battle({ argentina: 5, chile: 1, peru: 3, alaska: 3 });
  m.play("p1", { type: "reagrupar", from: "argentina", to: "chile", n: 4 });
  m.reject("p1", { type: "atacar", from: "chile", to: "australia" }, "fase");
  // Chile tenía 1: lo que recibe no lo habilita a mover.
  m.reject("p1", { type: "reagrupar", from: "chile", to: "peru", n: 1 }, "cantidad");
  m.reject("p1", { type: "reagrupar", from: "chile", to: "argentina", n: 1 }, "cantidad");
  // Perú tenía 3: salen 2, y esos tampoco siguen.
  m.play("p1", { type: "reagrupar", from: "peru", to: "chile", n: 2 });
  m.reject("p1", { type: "reagrupar", from: "chile", to: "peru", n: 1 }, "cantidad");
  m.reject("p1", { type: "reagrupar", from: "peru", to: "alaska", n: 1 }, "limite");
  m.play("p1", { type: "terminar" });
  assert.equal(m.state.turn, "p2");
});

test("tarjetas: una por turno si conquistó, y 2 ejércitos si el país es propio", () => {
  const m = battle({ argentina: 10 });
  patch(m, (s) => { s.deck = ["chile"].concat(s.deck.filter((c) => c !== "chile")); });
  conquer(m, "p1", "argentina", "chile");
  m.play("p1", { type: "ocupar", n: 1 });
  m.play("p1", { type: "terminar" });
  assert.equal(m.state.phase, "tarjeta");
  assert.equal(m.view("p1").me!.drawn, "chile");
  assert.deepEqual(m.view("p2").events, [{ type: "robar", player: "p1", card: null }]);
  m.play("p1", { type: "usar", card: "chile" });
  assert.equal(m.state.armies.chile, 3);
  assert.deepEqual(m.state.hands.p1, [{ id: "chile", used: true }]);
  assert.equal(m.state.turn, "p2");
  // Sin conquistar no hay tarjeta.
  m.play("p2", { type: "terminar" });
  assert.equal(m.state.turn, "p3");
  m.play("p3", { type: "terminar" }).play("p4", { type: "terminar" });
  assert.equal(m.state.phase, "incorporar");
  m.reject("p1", { type: "usar", card: "chile" }, "tarjeta");
});

test("incorporar: mitad de los países, mínimo opcional y bonus dentro del continente", () => {
  const m = battle({ australia: 1, borneo: 1, java: 1, sumatra: 1, chile: 1 });
  assert.deepEqual(income(m.state, "p1"), { free: 3, bonus: { oce: CONTINENTS.oce.bonus } });
  patch(m, (s) => { s.rules.minThree = false; });
  assert.equal(income(m.state, "p1").free, 2);
  for (const p of ["p1", "p2", "p3", "p4"]) m.play(p, { type: "terminar" });
  m.reject("p1", { type: "colocar", country: "chile", n: 3 }, "colocar");
  m.play("p1", { type: "colocar", country: "chile", n: 2 });
  m.reject("p1", { type: "colocar", country: "chile", n: 1 }, "colocar");
  m.play("p1", { type: "colocar", country: "chile", n: -1 });
  put(m, "p1", { java: 3 });
  assert.equal(m.state.turn, "p2");
});

test("canje: suma ejércitos, vuelve al mazo y sube con cada uno", () => {
  const m = battle({ argentina: 1, chile: 1 });
  const g = COUNTRY_IDS.filter((id) => symbolOf(id) === "globo").slice(0, 6);
  patch(m, (s) => {
    s.hands.p1 = g.map((id) => ({ id, used: false }));
    s.deck = s.deck.filter((c) => !g.includes(c));
    s.rules.mustTrade = true;
  });
  m.reject("p1", { type: "canjear", cards: g.slice(0, 3) }, "fase");
  for (const p of ["p1", "p2", "p3", "p4"]) m.play(p, { type: "terminar" });
  m.reject("p1", { type: "colocar", country: "chile", n: 3 }, "canje");
  m.reject("p1", { type: "canjear", cards: [g[0]!, g[0]!, g[1]!] }, "canje");
  m.play("p1", { type: "canjear", cards: g.slice(0, 3) });
  m.play("p1", { type: "canjear", cards: g.slice(3) });
  assert.equal(m.state.free, 3 + 4 + 7);
  assert.equal(m.state.deck.length, 52);
  put(m, "p1", { chile: 14 });
});

test("el que abre cambia en cada vuelta y abre las dos rondas", () => {
  const m = match(4);
  const rng = { int: () => 0 };
  const openers: string[] = [];
  let last = "";
  for (let i = 0; i < 400 && openers.length < 8; i++) {
    roll(m);
    const v = m.view(m.state.turn);
    const key = v.lap + (v.phase === "incorporar" ? "i" : "a");
    if (v.phase !== "inicio" && key !== last) {
      openers.push(v.turn);
      last = key;
    }
    m.play(v.turn, v.phase === "atacar" ? { type: "terminar" } : botMove(v, v.turn, rng));
  }
  const first = Number(openers[0]!.slice(1)) - 1;
  assert.deepEqual(openers, [0, 0, 1, 1, 2, 2, 3, 3].map((i) => "p" + (((first + i) % 4) + 1)));
});

test("eliminar: hereda las tarjetas, gana si era su objetivo, y a otros les pasa a 24", () => {
  const setup = (goal: string) => {
    const m = battle({ china: 10 });
    patch(m, (s) => {
      s.owner.java = s.owner.madagascar = "p2"; // a p3 le queda solo Japón
      s.hands.p3 = [{ id: "chile", used: true }];
      s.goal[goal] = { kind: "destruir", player: "p3" };
    });
    conquer(m, "p1", "china", "japon");
    return m;
  };
  const won = setup("p1");
  assert.equal(won.state.winner, "p1");
  const st = won.status();
  assert.ok(st.phase === "over");
  assert.equal(st.label, "Cumplió su objetivo secreto");
  assert.deepEqual([st.ranking[0], st.ranking[st.ranking.length - 1]], [["p1"], ["p3"]]);
  assert.equal(Object.keys(won.view("p2").reveal!).length, 4);

  // p2 tenía que destruir a p3: le pasa a 24 países, y las tarjetas van a p1.
  const other = setup("p2");
  assert.equal(other.state.winner, ownedBy(other.state, "p2").length >= 24 ? "p2" : null);
  assert.deepEqual(other.state.goal.p2, { kind: "cantidad", n: 24 });
  assert.deepEqual(other.state.hands.p1, [{ id: "chile", used: true }]);
});

test("un jugador eliminado no vuelve a jugar", () => {
  const m = battle({ china: 10, ...Object.fromEntries(COUNTRY_IDS.slice(0, 22).map((id) => [id, 1])) });
  patch(m, (s) => { s.owner.java = s.owner.madagascar = "p2"; });
  conquer(m, "p1", "china", "japon");
  assert.equal(m.state.winner, null);
  assert.deepEqual(m.state.out, ["p3"]);
  m.play("p1", { type: "ocupar", n: 1 }).play("p1", { type: "terminar" }).play("p1", { type: "terminar" });
  m.play("p2", { type: "terminar" }).play("p4", { type: "terminar" });
  assert.deepEqual([m.state.phase, m.state.turn], ["incorporar", "p1"]);
});

test("30 países ganan en medio del turno", () => {
  const ids = COUNTRY_IDS.filter((id) => id !== "china" && id !== "japon" && id !== "java").slice(0, 28);
  const m = battle({ ...Object.fromEntries(ids.map((id) => [id, 1])), china: 10 });
  conquer(m, "p1", "china", "japon");
  assert.equal(m.state.winBy, "comun");
  m.reject("p1", { type: "terminar" }, "terminado");
});

test("objetivos de ocupación", () => {
  const done = (id: string, own: string[]) => isDone(goalParts({ kind: "ocupar", id }, (c) => own.includes(c), false));
  const [ams, eur, afr] = [countriesOf("ams"), countriesOf("eur"), countriesOf("afr")];
  // El 2 pide el trío aparte: América del Sur sola no alcanza.
  assert.ok(!done("o2", [...ams, ...eur.slice(0, 7)]));
  assert.ok(done("o2", [...ams, ...eur.slice(0, 7), "alaska", "yukon", "oregon"]));
  assert.ok(!done("o2", [...ams, ...eur.slice(0, 7), "alaska", "oregon", "california"])); // en cadena
  assert.ok(done("o2", [...ams, ...eur, "turquia"])); // Polonia y Rusia sobran de los 7
  assert.ok(!done("o2", [...ams, ...eur.filter((c) => c !== "islandia"), "turquia"]));
  assert.ok(done("o1", [...afr, ...eur.slice(0, 4), ...countriesOf("amn").slice(0, 5)]));
  assert.equal(occupyText("o3"), "Ocupar Asia y 2 países de América del Sur.");
  assert.equal(OBJECTIVE_IDS.length, 15);
});

test("destruir un color que no juega o el propio", () => {
  const goals = (n: number, options = {}) => {
    const out: { p: string; card: string; goal: State["goal"][string] }[] = [];
    for (let i = 0; i < 40; i++) {
      const s = new TestMatch(game, { players: makePlayers(n, COLORS), seed: "o" + i, options }).state as State;
      for (const p of s.order) if (s.objective[p]!.startsWith("destruir-")) out.push({ p, card: s.objective[p]!, goal: s.goal[p]! });
    }
    return out;
  };
  const right: Record<string, string> = { p1: "p3", p2: "p1", p3: "p2" };
  const gone = (g: { p: string; card: string }) => !["blanco", "negro", "rojo"].includes(g.card.slice(9)) || COLORS[Number(g.p[1]) - 1] === g.card.slice(9);
  const a = goals(3).filter(gone);
  assert.ok(a.length > 5);
  for (const g of a) assert.deepEqual(g.goal, { kind: "destruir", player: right[g.p] });
  for (const g of goals(3, { sinRival: "24" }).filter(gone)) assert.deepEqual(g.goal, { kind: "cantidad", n: 24 });
  for (const g of goals(2, { sinRival: "24" })) assert.equal(g.goal.kind, "destruir");
});

for (const n of [2, 3, 4, 5, 6])
  test(`partidas al azar de ${n}: terminan, no filtran y son repetibles`, () => {
    for (let i = 0; i < 4; i++) {
      const m = playRandom<State, Move, View>(game, {
        players: makePlayers(n, COLORS), seed: `${n}-${i}`, maxMoves: 20000,
        options: { minimoTres: i % 2 === 0, canjeObligatorio: i > 1, sinRival: i % 2 ? "24" : "derecha" },
        choose: (v, p, _s, rng) => botMove(v, p, rng),
        after: (x) => {
          const s = x.state;
          assert.equal(s.deck.length + s.order.reduce((a, p) => a + s.hands[p]!.length, 0), 52);
          assert.ok(COUNTRY_IDS.every((id) => s.armies[id]! >= 1 && !s.out.includes(s.owner[id]!)));
          if (x.seq % 25 === 0 && s.phase !== "fin")
            for (const viewer of [...s.order, null]) {
              const v = x.view(viewer);
              assert.deepEqual(v.me?.hand, viewer ? s.hands[viewer] : undefined);
              assert.ok(!("deck" in v) && !("hands" in v) && !("goal" in v) && v.reveal === null);
            }
        },
      });
      if (i === 0) m.checkDeterministic(game);
    }
  });

test("el admin tira por otro, y nadie más", () => {
  const m = battle({ argentina: 9 });
  patch(m, (s) => { s.owner.brasil = "p2"; s.armies.brasil = 9; });
  assert.ok(!(m.status() as { adminMoves?: boolean }).adminMoves);
  m.play("p1", { type: "atacar", from: "argentina", to: "brasil" });
  assert.ok((m.status() as { adminMoves?: boolean }).adminMoves);
  const code = (r: ReturnType<typeof admin>) => (r.ok ? "ok" : r.error.code);
  // Si es parte del ataque, primero los suyos; y no puede tirar por quien no tira.
  assert.equal(code(admin(m, "move", "p1", { type: "tirar", player: "p2" })), "dados");
  assert.equal(code(admin(m, "move", "p3", { type: "tirar", player: "p4" })), "dados");
  assert.equal(code(admin(m, "move", null, { type: "tirar" })), "turno");
  assert.equal(code(admin(m, "move", null, { type: "terminar" })), "turno");
  // El admin puede no jugar.
  assert.equal(code(admin(m, "move", null, { type: "tirar", player: "p1" })), "ok");
  assert.ok(m.state.log.includes("El admin tiró los dados de {p1}"));
  assert.deepEqual(m.active(), ["p2"]);
  assert.equal(code(admin(m, "move", "p1", { type: "tirar", player: "p2" })), "ok");
  assert.equal(m.state.phase, "atacar");
  assert.equal(m.view("p1").admin, false);
});

test("sacar a un jugador: sus países quedan, sus tarjetas vuelven al mazo y se defiende solo", () => {
  const m = battle({ argentina: 9 });
  patch(m, (s) => {
    s.owner.brasil = "p2";
    s.armies.brasil = 9;
    s.hands.p2 = [{ id: s.deck.shift()!, used: false }];
    s.goal.p3 = { kind: "destruir", player: "p2" };
    delete s.gone; // guardada con una versión anterior
  });
  assert.deepEqual(m.view("p1").gone, []);
  const owner = m.state.owner;
  remove(m, "p2");
  const s = m.state;
  assert.deepEqual([s.owner, s.hands.p2, s.deck.length, s.goal.p3], [owner, [], 52, { kind: "cantidad", n: 24 }]);
  assert.deepEqual([s.phase, s.turn, s.gone, s.events], ["atacar", "p1", ["p2"], [{ type: "afuera", player: "p2" }]]);
  assert.ok(!admin(m, "remove", "p2").ok);
  // Sus dados salen junto con los del atacante.
  m.play("p1", { type: "atacar", from: "argentina", to: "brasil" });
  assert.deepEqual(m.active(), ["p1"]);
  assert.ok(!admin(m, "move", null, { type: "tirar", player: "p2" }).ok);
  m.play("p1", { type: "tirar" });
  assert.deepEqual(m.state.events.map((e) => e.type), ["tirada", "tirada", "ataque"]);
  // Perder el último país no lo elimina otra vez.
  patch(m, (s) => { for (const id of COUNTRY_IDS) if (id !== "brasil" && s.owner[id] === "p2") s.owner[id] = "p3"; });
  conquer(m, "p1", "argentina", "brasil");
  assert.deepEqual([m.state.out, m.state.killer.p2], [["p2"], undefined]);
});

test("sacar a uno en medio de un ataque", () => {
  const start = () => {
    const m = battle({ argentina: 9 });
    patch(m, (s) => { s.owner.brasil = "p2"; s.armies.brasil = 9; });
    return m.play("p1", { type: "atacar", from: "argentina", to: "brasil" });
  };
  // El que ataca: se cancela y pasa el turno.
  let m = start();
  m.play("p2", { type: "tirar" });
  remove(m, "p1");
  assert.deepEqual([m.state.phase, m.state.turn, m.state.roll, m.state.armies.argentina, m.state.armies.brasil], ["atacar", "p2", null, 9, 9]);
  // El que defiende: tira solo cuando ya tiró el otro.
  m = start();
  remove(m, "p2");
  assert.deepEqual([m.state.phase, m.active()], ["dados", ["p1"]]);
  m = start().play("p1", { type: "tirar" });
  remove(m, "p2");
  assert.equal(m.state.phase, "atacar");
  assert.equal(m.state.events.at(-1)!.type, "ataque");
  // Uno que no tiene nada que ver.
  m = start();
  remove(m, "p3");
  assert.deepEqual(m.active(), ["p1", "p2"]);
});

test("sacar a uno en la preparación y en cada etapa de su turno", () => {
  let m = match(3);
  remove(m, "p1");
  assert.deepEqual([m.state.phase, m.state.turn, m.state.free], ["inicio", "p2", 5]);
  const fill = (p: string) => put(m, p, { [ownedBy(m.state, p)[0]!]: m.state.free });
  fill("p2");
  fill("p3");
  assert.deepEqual([m.state.turn, m.state.initial], ["p2", 1]);
  fill("p2");
  fill("p3");
  assert.deepEqual(m.active(), ["p2", "p3"]);
  m.play("p2", { type: "tirar" });

  m = battle({ argentina: 9 });
  patch(m, (s) => Object.assign(s, { phase: "dados", lap: 0, roll: { kind: "inicio", count: { p1: 1, p2: 1, p3: 1, p4: 1 }, waiting: ["p1"], dice: { p2: [3], p3: [5], p4: [1] }, attack: null } }));
  remove(m, "p1");
  assert.deepEqual([m.state.phase, m.state.lap, m.state.turn], ["atacar", 1, "p3"]);

  for (const phase of ["atacar", "ocupar", "reagrupar", "tarjeta"] as const) {
    m = battle({ argentina: 9, brasil: 1 });
    patch(m, (s) => Object.assign(s, { phase, conquered: true, pending: phase === "ocupar" ? { from: "argentina", to: "brasil", max: 3 } : null }));
    remove(m, "p1");
    assert.deepEqual([m.state.phase, m.state.turn, m.state.pending, m.state.hands.p1], ["atacar", "p2", null, []], phase);
  }
  // El último de la ronda de ataque, y el que está incorporando.
  m = battle({ argentina: 9 });
  patch(m, (s) => { s.turn = "p4"; });
  remove(m, "p4");
  assert.deepEqual([m.state.phase, m.state.turn], ["incorporar", "p1"]);
  remove(m, "p1");
  assert.deepEqual([m.state.phase, m.state.turn, m.state.free], ["incorporar", "p2", income(m.state, "p2").free]);
});

test("si queda uno solo en juego, gana", () => {
  const m = match(2);
  remove(m, "p2");
  assert.deepEqual([m.state.phase, m.state.winner, m.state.winBy], ["fin", "p1", "solo"]);
  assert.deepEqual(m.status(), { phase: "over", ranking: [["p1"], ["p2"]], label: "Quedó sin rivales" });
  assert.ok(!admin(m, "remove", "p1").ok);
});

for (const n of [2, 3, 4, 5, 6])
  test(`partidas al azar de ${n} sacando jugadores en cualquier momento: siguen y terminan`, () => {
    for (let i = 0; i < 12; i++) {
      const m: M = new TestMatch(game, { players: makePlayers(n, COLORS), seed: `sale-${n}-${i}` });
      const rng = createRandom(`${n}/${i}`);
      let next = rng.int([30, 200, 600][i % 3]!);
      let moves = 0;
      for (; !m.isOver() && moves < 20000; moves++) {
        if (moves === next) {
          const alive = m.state.order.filter((p) => !m.state.out.includes(p));
          remove(m, alive[rng.int(alive.length)]!);
          next += 1 + rng.int(300);
          assert.equal(m.state.deck.length + m.state.order.reduce((a, p) => a + m.state.hands[p]!.length, 0), 52);
          assert.ok(COUNTRY_IDS.every((id) => m.state.armies[id]! >= 1));
          continue;
        }
        const p = m.active()[0]!;
        m.play(p, botMove(m.view(p), p, rng));
        assert.ok(m.active().every((x) => !m.state.out.includes(x)), "le toca a uno que salió");
      }
      assert.ok(m.isOver(), `no terminó: ${m.state.phase} ${m.state.turn}`);
      assert.ok(!m.state.out.includes(m.state.winner!));
    }
  });
