import assert from "node:assert/strict";
import test from "node:test";
import { whenDrawn } from "./drawing.ts";

/** Una ventana de mentira: `draw(ms)` dibuja un cuadro `ms` después del anterior. */
function fakeWindow() {
  let now = 0;
  let next: ((time: number) => void) | null = null;
  const env = {
    focus: false,
    requestAnimationFrame: (fn: (time: number) => void) => ((next = fn), 1),
    cancelAnimationFrame: () => void (next = null),
    hasFocus: () => env.focus,
    draw(ms: number) {
      now += ms;
      const fn = next;
      next = null;
      fn?.(now);
    },
  };
  return env;
}

test("a la vista, arranca a los dos cuadros", () => {
  const w = fakeWindow();
  let n = 0;
  whenDrawn(() => n++, w);
  w.draw(16);
  assert.equal(n, 0);
  w.draw(16);
  assert.equal(n, 1);
  w.draw(16);
  assert.equal(n, 1);
});

test("tapada espera, y arranca cuando vuelve a dibujarse", () => {
  const w = fakeWindow();
  let n = 0;
  whenDrawn(() => n++, w);
  for (let i = 0; i < 20; i++) w.draw(333);
  assert.equal(n, 0);
  w.draw(16);
  assert.equal(n, 1);
});

test("con el foco adentro no espera nada, aunque dibuje lento", () => {
  const w = fakeWindow();
  let n = 0;
  whenDrawn(() => n++, w);
  w.draw(333);
  w.focus = true;
  w.draw(333);
  assert.equal(n, 1);
  whenDrawn(() => n++, w);
  assert.equal(n, 2);
});

test("cancelada, no arranca", () => {
  const w = fakeWindow();
  let n = 0;
  whenDrawn(() => n++, w)();
  w.draw(16);
  w.draw(16);
  assert.equal(n, 0);
});
