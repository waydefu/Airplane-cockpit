// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createOncePerPress} from "../src/once-per-press.mjs";

const page = () => {
  const target = new EventTarget(), first = createOncePerPress(target);
  return {first, send(type, values = {}) {
    const event = new Event(type);
    for (const [name, value] of Object.entries(values)) Object.defineProperty(event, name, {value});
    target.dispatchEvent(event);
  }};
};
test("a refusal is told once while a finger stays down, and again with the next press", () => {
  const {first, send} = page();
  send("pointerdown"); assert.ok(first()); assert.ok(!first());
  send("click", {detail: 1}); assert.ok(!first(), "the end of the same press");
  send("pointerdown"); assert.ok(first());
});
test("a key that is held down repeats itself, a screen reader only clicks", () => {
  const {first, send} = page(), key = repeat => { send("keydown", {repeat}); send("click", {detail: 0}); };
  key(false); assert.ok(first()); key(true); assert.ok(!first()); key(true); assert.ok(!first()); key(false); assert.ok(first());
  send("click", {detail: 0}); assert.ok(first()); send("click", {detail: 0}); assert.ok(first());
  key(true); assert.ok(!first()); send("pointerdown"); assert.ok(first(), "the finger after the key");
});
test("a wheel begins anew after a pause", () => {
  const {first, send} = page(), roll = timeStamp => { send("wheel", {timeStamp}); return first(); };
  assert.deepEqual([1000, 1100, 1450, 1800, 2300].map(roll), [true, false, false, false, true]);
});
