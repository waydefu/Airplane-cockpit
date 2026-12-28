// SPDX-License-Identifier: GPL-2.0-only
// The lawn of the airfield ends at the fence of the airport: how far it reaches (src/airport-fence-logic.mjs), against the fence and the pavement.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {FENCES, LAWN, PALE_END, fenceAt, lawnAt, lawnLimits} from "../src/airport-fence-logic.mjs";
import {drawnGround, layoutPavement, roomAt} from "../src/pavement-logic.mjs";
import {GROUNDS} from "../scripts/airport-plan.mjs";

const within = ([u, v], line) => line.reduce((odd, [a, b], i) => {
  const [c, d] = line[(i + 1) % line.length];
  return (b > v) !== (d > v) && u < (c - a) * (v - b) / (d - b) + a ? !odd : odd;
}, false);
const toSegment = ([u, v], [a, b], [c, d]) => {
  const t = Math.max(0, Math.min(1, ((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
  return Math.hypot(u - a - t * (c - a), v - b - t * (d - b));
};
const toFence = p => Math.min(...FENCES.flatMap(({line}) => line.slice(1).map((q, i) => toSegment(p, line[i], q))));
// The box without houses with the forty metres in which it ends: nowhere else can there be a lawn.
const BOX = {u: [-240, 2845], v: [-220, 520]};

test("no lawn lies outside the fence", () => {
  let outside = 0, whole = 0;
  for (let u = BOX.u[0]; u <= BOX.u[1]; u += 3) for (let v = BOX.v[0]; v <= BOX.v[1]; v += 3) {
    const lawn = lawnAt(u, v);
    if (within([u, v], GROUNDS)) { whole += lawn === 1; continue; }
    outside++;
    assert.ok(lawn < .02, `${lawn} of a lawn at ${u}, ${v}, ${toFence([u, v])} m outside`);
  }
  assert.ok(outside > 20000 && whole > 100000, `${outside} ${whole}`);
});
test("within the fence nearly everything is lawn, and it ends softly", () => {
  let lost = 0, all = 0, steepest = 0;
  for (let u = -80; u < 2780; u += 3) for (let v = -178; v < 478; v += 3) {
    steepest = Math.max(steepest, Math.abs(lawnAt(u + .5, v) - lawnAt(u, v)), Math.abs(lawnAt(u, v + .5) - lawnAt(u, v)));
    const pale = Math.abs(u - PALE_END.u) < PALE_END.half[0] + PALE_END.soft && Math.abs(v - PALE_END.v) < PALE_END.half[1] + PALE_END.soft;
    if (!pale && within([u, v], GROUNDS) && toFence([u, v]) > LAWN.soft + 3) { all++; lost += lawnAt(u, v) < .99; }
  }
  assert.ok(lost < .03 * all, `${lost} of ${all} places without a lawn`); assert.ok(steepest < .15, `${steepest} in half a metre`);
});
test("beside the pavement that our aircraft uses it is whole, so that the strip along its edge goes on", () => {
  const layout = layoutPavement(), ground = drawnGround(layout);
  for (const {points} of ground.edge) for (const [u, v] of points) {
    if (v > 480 || v < 31 && u > PALE_END.u - PALE_END.half[0] - PALE_END.soft) continue;
    assert.ok(lawnAt(u, v) > .99, `${lawnAt(u, v)} at ${u}, ${v}`);
  }
  assert.ok(roomAt(ground, 500, 100) < 0 && lawnAt(500, 100) === 1);
});
test("the shader reads the same limits, two at a time and without a look more", () => {
  const line = lawnLimits(), text = readFileSync(new URL("../src/land-shaders.mjs", import.meta.url), "utf8"), lawn = text.slice(text.indexOf("const LAWN_ON="), text.indexOf("export const LAND_FS="));
  assert.equal(line.length, 2 * LAWN.count); assert.ok(LAWN.from + LAWN.step * (LAWN.count - 1) >= 2842, "to the end of the box");
  assert.doesNotMatch(lawn, /texture/); assert.match(lawn, /mix\(uLawn\[i\],uLawn\[i\+1\],fract\(at\)\)/);
  assert.match(readFileSync(new URL("../src/land.mjs", import.meta.url), "utf8"), /uLawn:value\(lawnLimits\(\)\)/);
  assert.equal(fenceAt(300, 1) > 200, true); assert.equal(fenceAt(300, -1), -149);
});
