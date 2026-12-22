import { test } from "node:test";
import assert from "node:assert/strict";
import { makePlayers, TestMatch } from "@boardgames/testing";
import { botMove } from "../logic/bot.ts";
import game, { type Move, type State, type View } from "../logic/game.ts";
import { COLORS } from "../logic/objectives.ts";
import { planEffect } from "./effects.ts";

test("en partidas enteras cada jugada con sucesos se anima, y nadie ve la tarjeta que robó otro", () => {
  const seen = new Set<string>();
  for (const seed of ["fx", "fy", "fz"]) {
    const m = new TestMatch<State, Move, View>(game, { players: makePlayers(4, COLORS), seed: seed });
    for (let i = 0; i < 20000 && !m.isOver(); i++) {
      const p = m.active()[0]!;
      const before = { mine: m.view(p), other: m.view(null) };
      m.play(p, botMove(before.mine, p, m.random));
      const steps = planEffect(before.other, m.view(null));
      const s = m.state;
      // Colocar se ve en el mapa sin animación que frene, y repetir un ataque no se anuncia otra vez.
      if (s.events.some((e) => e.type !== "colocar" && e.type !== "anuncio")) assert.ok(steps);
      if (s.events.some((e) => e.type === "colocar")) assert.equal(steps, null);
      const notices = (steps ?? []).flatMap((x) => (x.type === "cartel" ? [x.notice] : []));
      for (const n of notices) seen.add("cartel " + n.kind);
      // Cada turno que empieza tiene su cartel.
      if (s.turn !== before.other.turn && s.phase !== "fin" && s.phase !== "dados") {
        const last = notices.at(-1)!;
        assert.ok(last.kind === "turno" && last.player === s.turn);
      }
      for (const s of steps ?? []) {
        seen.add(s.type);
        if (s.type === "robar") assert.equal(s.event.card, null);
        if (s.type === "dados" && s.event.conquered) assert.equal(steps![steps!.indexOf(s) + 1]!.type, "marcha");
      }
      const own = planEffect(before.mine, m.view(p))?.find((s) => s.type === "robar");
      if (own?.type === "robar") assert.ok(own.event.card);
    }
    assert.ok(m.isOver());
  }
  for (const t of ["tirada", "ronda", "cartel turno", "cartel etapa", "cartel ataque", "cartel eliminado", "dados", "marcha", "colocar", "robar", "usar", "canje", "victoria"]) assert.ok(seen.has(t), "no pasó: " + t);
});
