import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { makePlayers, TestMatch } from "@boardgames/testing";
import { botMove } from "../../logic/bot.ts";
import game, { type Move, type State, type View } from "../../logic/game.ts";
import { COLORS } from "../../logic/objectives.ts";
import { planEffect } from "../effects.ts";
import { cuesOf, placingCues, type Cue } from "./cues.ts";

const read = (dir: string) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith(".mp3"));

test("en partidas enteras cada paso suena, y se usan todos los efectos que hay", () => {
  const files = new Set(read("./efectos/").map((f) => f.replace(".mp3", "")));
  const used = new Set<string>();
  const check = (cues: Cue[]) => {
    for (const c of cues) {
      assert.ok(files.has(c.sound), "falta el archivo de " + c.sound);
      assert.ok(c.at >= 0 && c.at < 5);
      used.add(c.sound);
    }
  };
  for (const seed of ["fx", "fy", "fz", "ga", "gb"]) {
    const m = new TestMatch<State, Move, View>(game, { players: makePlayers(4, COLORS), seed });
    for (let i = 0; i < 20000 && !m.isOver(); i++) {
      const p = m.active()[0]!;
      const before = m.view(p);
      m.play(p, botMove(before, p, m.random));
      const after = m.view(p);
      const steps = planEffect(before, after);
      for (const s of steps ?? []) {
        const cues = cuesOf(s, p);
        assert.ok(cues.length > 0, "sin sonido: " + s.type);
        check(cues);
      }
      if (!steps) check(placingCues(after.events));
    }
  }
  assert.deepEqual([...files].filter((f) => !used.has(f)), []);
});

test("los mp3 de la música llevan cabecera ID3: el host reconoce el tipo por ella", () => {
  for (const f of read("./musica/")) assert.equal(readFileSync(new URL("./musica/" + f, import.meta.url)).subarray(0, 3).toString(), "ID3");
});
