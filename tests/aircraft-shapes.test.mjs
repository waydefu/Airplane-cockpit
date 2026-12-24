// SPDX-License-Identifier: GPL-2.0-only
// What scripts/aircraft/ cuts out of the upstream model and adds to it.
import test from "node:test";
import assert from "node:assert/strict";
import {makeCharts} from "../scripts/aircraft/atlas.mjs";
import {kindOfChart} from "../scripts/aircraft/model.mjs";
import {cutCowls} from "../scripts/aircraft/cowls.mjs";
import {mend} from "../scripts/aircraft/mend.mjs";
import {seals} from "../scripts/aircraft/seals.mjs";
import {createSeams, outline, rings} from "../scripts/aircraft/seams.mjs";
import {circle, cross, facing, length, loft, minus, paintOf, pipe, rod, solid, split} from "../scripts/aircraft/shapes.mjs";
import {noise} from "../scripts/aircraft/wear.mjs";
import {FREE, wellFittings} from "../scripts/aircraft/wells.mjs";
import {COWL, around} from "../src/access-parts.mjs";
import {AIRCRAFT_PARTS, FILE_STEP} from "../src/aircraft-parts.mjs";

const GREY = paintOf([100, 100, 100], [.5, 0], "test");
const area = list => list.reduce((s, {corners: [a, b, c]}) => {
  const u = minus(b.p, a.p), v = minus(c.p, a.p);
  return s + Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
}, 0);
/** Every edge belongs to two faces that run along it in opposite directions, or the surface has a hole. */
function assertClosed(list, what) {
  const seen = new Map(), key = p => p.map(x => Math.round(x * 1e5)).join();
  for (const t of list) for (let k = 0; k < 3; k++) {
    const id = key(t.corners[k].p) + ">" + key(t.corners[(k + 1) % 3].p);
    assert.ok(!seen.has(id), what + ": two faces on the same side"); seen.set(id, true);
  }
  for (const id of seen.keys()) assert.ok(seen.has(id.split(">").reverse().join(">")), what + " is open at " + id);
}

test("the lens in the right wing tip does not share the picture of the red one on the left", () => {
  const lens = (material, rgb, z) => ({
    object: "Wings", texture: null, colour: Object.assign(rgb, {material}),
    corners: [[0, 0], [.1, 0], [0, .1]].map(uv => ({p: [uv[0], uv[1], z], n: [0, 0, 1], uv}))
  });
  const charts = colours => makeCharts(colours.map((c, i) => lens(...c, i * 30)), () => 10, 2048).length;
  assert.equal(charts([["glass.red", [.8, 0, 0]], ["glass.green", [0, .8, 0]]]), 2);
  assert.equal(charts([["glass.red", [.8, 0, 0]], ["glass.red", [.8, 0, 0]]]), 1, "the same thing twice still costs one picture");
});
test("all blades of a fan share one picture, whatever part of each is hidden", () => {
  const face = (blade, k) => ({
    object: "FanLEAPL", texture: "engine-leap1a.png", colour: Object.assign([1, 1, 1], {material: "fan"}),
    corners: [[0, 0], [.1, k ? .1 : 0], [k ? 0 : .1, .1]].map(uv => ({p: [uv[0], uv[1], blade], n: [0, 0, 1], uv}))
  });
  const blades = [[face(0, 0), face(0, 1)], [face(1, 0)], [face(2, 0), face(2, 1)]], charts = makeCharts(blades.flat(), () => 10, 2048, kindOfChart);
  assert.ok(new Set(blades.flat().map(t => t.chart)).size < blades.length); assert.equal(Math.max(...charts.map(c => c.triangles.length)), 2);
});
test("bodies made by script are closed and look outwards", () => {
  const bodies = {
    rod: rod("x", GREY, [0, 0, 0], [1, .2, 0], [[0, .1], [.5, .2], [1, .1]], 9), upright: rod("x", GREY, [0, 0, 0], [0, .02, 0], [[0, .01], [1, .01]], 8),
    pipe: pipe("x", GREY, [[0, 0, 0], [.4, .1, 0], [.5, .5, .2]], .03),
    solid: solid("x", GREY, [0, 1].map(z => [[0, 0, z], [1, 0, z], [1, 1, z], [0, 1, z]]))
  };
  for (const [name, list] of Object.entries(bodies)) {
    assertClosed(list, name);
    for (const t of list) for (const c of t.corners) assert.ok(c.p.every(Number.isFinite) && Math.abs(length(c.n) - 1) < 1e-6, name);
    const volume = list.reduce((s, {corners: [a, b, c]}) => s + (a.p[0] * (b.p[1] * c.p[2] - b.p[2] * c.p[1]) - a.p[1] * (b.p[0] * c.p[2] - b.p[2] * c.p[0]) + a.p[2] * (b.p[0] * c.p[1] - b.p[1] * c.p[0])) / 6, 0);
    assert.ok(volume > 0, name + " is inside out");
  }
});
test("a cut loses nothing, and both sides meet at the same corners", () => {
  const sheet = facing(loft("x", GREY, [0, 1, 2].map(x => [0, .7, 1.6].map(z => [x, x * z * .1, z]))), () => [0, 1, 0]);
  const [low, high] = split(sheet, p => p[0] * .8 + p[2] - 1.3);
  assert.ok(Math.abs(area(low) + area(high) - area(sheet)) < 1e-9); assert.ok(low.length && high.length);
  assert.ok(low.every(t => t.corners.every(c => c.p[0] * .8 + c.p[2] - 1.3 < 1e-6)));
  const edge = list => new Set(list.flatMap(t => t.corners.map(c => c.p)).filter(p => Math.abs(p[0] * .8 + p[2] - 1.3) < 1e-9).map(String));
  assert.deepEqual([...edge(low)].sort(), [...edge(high)].sort());
});
test("the cowls are cut where the published lengths say, on both engines alike", () => {
  const ring = i => {
    const rows = Array.from({length: 48}, (_, k) => [9.0, 9.7, 10.4, 11.6].map(x => around(i, x, k * 7.5, 1.25)));
    return facing(loft("EngineLEAP" + "LR"[i], GREY, rows, {round: true}), t => minus(t.corners[0].p, [t.corners[0].p[0], ...COWL.centres[i].slice(1)]));
  };
  const all = [...ring(0), ...ring(1)], cut = cutCowls(all), of = id => cut.filter(t => t.object === id);
  assert.ok(Math.abs(area(cut) - area(all)) < 1e-6, "nothing is lost");
  for (const n of [1, 2]) {
    assert.ok(of("OilDoor" + n).length); assert.ok(area(of("OilDoor" + n)) > .1);
    for (const side of "LR") {
      const x = of("FanCowl" + n + side).flatMap(t => t.corners.map(c => c.p[0]));
      assert.ok(Math.abs(Math.min(...x) - COWL.front) < 1e-6 && Math.abs(Math.max(...x) - COWL.rear) < 1e-6);
    }
    assert.ok(Math.abs(area(of("FanCowl" + n + "L")) - area(of("FanCowl" + n + "R")) - area(of("OilDoor" + n))) < .01);
  }
  assert.ok(Math.abs(COWL.rear - COWL.front - 1.58) < .001, "Aircraft Characteristics 2-12-0");
});
test("the fittings in the wheel wells leave room for the retracted wheels", () => {
  const out = wellFittings(), inner = .30; // the wheels need z .41 and more
  for (const p of out.flatMap(t => t.corners.map(c => c.p)))
    assert.ok(p[0] < FREE.front[1] || p[0] > FREE.rear[0] || Math.abs(p[2]) < inner, "in the way of a wheel: " + p);
  assert.ok(FREE.front[1] < 14.31 && FREE.rear[0] > 15.63);
  assert.ok(out.length < 14000, "triangles " + out.length);
});
test("a door gets its gap and a band around it, on the skin only", () => {
  const door = object => facing(loft(object, GREY, [0, 1].map(x => [0, 2].map(y => [x, y, 0]))), () => [0, 0, 1]);
  const paint = createSeams(door("DoorL1"), []), at = (object, p) => { const c = [230, 230, 230]; paint({object}, p, c, .005); return c[0]; };
  assert.ok(at("Fuselage", [-.001, 1, 0]) < 110, "gap"); assert.ok(at("Fuselage", [-.03, 1, 0]) < 160, "band");
  assert.equal(at("Fuselage", [-.09, 1, 0]), 230); assert.equal(at("DoorL1", [.03, 1, 0]), 230);
  assert.equal(rings(outline(door("x")))[0].length, 4);
});
test("the wear is the same on every run", () => {
  assert.equal(noise(1.25, 2.5, 3.75), noise(1.25, 2.5, 3.75));
  let low = 1, high = 0; for (let i = 0; i < 3000; i++) { const v = noise(i * .37, i * .11, i * .73); low = Math.min(low, v); high = Math.max(high, v); }
  assert.ok(low >= 0 && high <= 1 && high - low > .8); assert.equal(circle([0, 0, 0], [1, 0, 0], 1, 5).length, 5);
});
test("next to a cut no corner is left in the middle of an edge", () => {
  const at = (x, z) => ({p: [x, 0, z], n: [0, 1, 0], uv: [x, z]}), face = (...corners) => ({object: "x", texture: "a.png", corners});
  const sheet = [face(at(0, 0), at(0, 1), at(1, 0)), face(at(1, 0), at(0, 1), at(1, 1))], [low, high] = split([sheet[0]], p => p[0] - .3), cut = [...low, ...high, sheet[1]];
  const whole = mend(cut, sheet), loose = list => {
    const points = list.flatMap(t => t.corners.map(c => c.p));
    return list.filter(t => t.corners.some(({p: a}, k) => { const b = t.corners[(k + 1) % 3].p, l = length(minus(b, a)); return points.some(p => length(minus(p, a)) > 1e-6 && length(minus(p, b)) > 1e-6 && length(minus(p, a)) + length(minus(p, b)) - l < 1e-9); })).length;
  };
  assert.equal(loose(cut), 1); assert.equal(loose(whole), 0); assert.ok(Math.abs(area(whole) - area(sheet)) < 1e-9);
  assert.equal(mend(sheet, sheet), sheet, "nothing was cut, nothing changes");
});
test("the wall behind the units stays on the engine when the cowls open", () => {
  const ring = (r, x) => a => around(0, x, a, r);
  const wall = Array.from({length: 24}, (_, k) => ({object: "EngineLEAPL", texture: "e.png", colour: [1, 1, 1], corners: [ring(1.24, 11.05)(k * 15), ring(1.24, 11.05)(k * 15 + 15), ring(1, 11.05)(k * 15)].map(p => ({p, n: [1, 0, 0], uv: [p[1], p[2]]}))}));
  assert.ok(cutCowls(wall).every(t => t.object === "EngineLEAPL"));
});
test("parts and the skin around them are on one grid, so that no light shows between", () => {
  for (const {id, pivot} of AIRCRAFT_PARTS) for (const x of pivot) assert.ok(Math.abs(x / FILE_STEP - Math.round(x / FILE_STEP)) < 1e-6, id);
});
test("a seal closes the joint around a cover from behind, on both sides of it", () => {
  const at = (x, z) => ({p: [x, 0, z], n: [0, 1, 0], uv: [x, z]}), lid = [[at(0, 0), at(0, 1), at(1, 0)], [at(1, 0), at(0, 1), at(1, 1)]].map(corners => ({object: "Lid", texture: "a.png", corners}));
  const strips = seals(lid, () => "Skin"), points = strips.flatMap(t => t.corners.map(c => c.p));
  assert.equal(strips.length, 8); assert.ok(strips.every(t => t.object === "Skin" && t.corners.every(c => c.p.every(Number.isFinite)) && cross(minus(t.corners[1].p, t.corners[0].p), minus(t.corners[2].p, t.corners[0].p))[1] > 0));
  assert.ok(points.every(p => p[1] < -.001 && p[1] > -.01), "under the skin, in front of the thickness of the lid");
  assert.ok(Math.min(...points.map(p => p[0])) < -.005 && Math.max(...points.map(p => p[0])) > 1.005 && points.some(p => p[0] > .01 && p[0] < .03));
  assert.equal(seals(lid, ([a, b]) => a[0] === 0 && b[0] === 0 && "Skin").length, 2);
});
