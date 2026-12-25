// SPDX-License-Identifier: GPL-2.0-only
// The light of the aircraft's own lamps on all that is around it: as strong as real lamps at real distances, fixed to the aircraft, so that
// from the rotation on it goes along with the lamps without a jump, and the same for every kind of surface.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {fit} from "../src/aircraft-fit.mjs";
import {at} from "../src/aircraft-gear.mjs";
import {AIRCRAFT_STARS} from "../src/aircraft-stars-logic.mjs";
import {aircraftAt} from "../src/depart-script-logic.mjs";
import {STAND} from "../src/environment-logic.mjs";
import {noseLegDown} from "../src/exterior-lights-logic.mjs";
import {starLook} from "../src/lamp-stars-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {poseMatrix, poseOf} from "../src/pose-logic.mjs";
import {BEAMS, LAMPS_AT, PER_LUX, SENT_BACK, SHIP_LIGHT, darkFor, lightAt, luxAt, shown} from "../src/ship-light-logic.mjs";

const GROUND = STAND.groundY, RAD = Math.PI / 180, UP = [0, 1, 0], BACK = [1, 0, 0], ALL = [1, 1, 1, 1];
const only = name => BEAMS.map(b => +(b.name === name));
const near = (actual, wanted, within, what = "") => assert.ok(Math.abs(actual - wanted) <= within, what + " " + actual + " instead of " + wanted);
const pose = (more = {}) => ({u: 1451, v: 0, height: 0, heading: 0, pitch: 0, roll: 0, ...more});
const turnedBack = (m, d) => [0, 1, 2].map(i => m[i * 4] * d[0] + m[i * 4 + 1] * d[1] + m[i * 4 + 2] * d[2]);
/** Light on level ground at a place of the scene, in lux, for an aircraft in this pose: as the shader finds it. */
const onGround = (m, [x, z], on) => luxAt(turnedBack(m, [x - m[12], GROUND - m[13], z - m[14]]), turnedBack(m, UP), on);
/** A place on the ground so far ahead of the aircraft and to its left. */
const ahead = (m, far, left = 0) => [m[12] - far * m[0] + left * m[8], m[14] - far * m[2] + left * m[10]];

test("the lamps are where the model has them", () => {
  for (const [name, object, x, z] of [["wing", "LightWing", -2.20, -1.72], ["nose", "NLGFitting", -13.60, -2.31]])
    fit(object, at(x, 0, z)).slice(0, 2).forEach((v, i) => near(LAMPS_AT[name][i], v, .02, name));
});
test("they are as strong as real ones: with the square of the distance on what stands upright, far less on level ground", () => {
  const from = LAMPS_AT.wing, down = Math.tan(BEAMS[2].down * RAD), upright = far => luxAt([from[0] - far, from[1] - far * down, 0], BACK, only("landing")) / 2;
  for (const [far, lux] of [[30, 780], [100, 70], [187, 20]]) near(upright(far), lux, lux * .04, "one landing light at " + far + " m");
  const m = poseMatrix(pose(), []);
  near(onGround(m, ahead(m, 100 - from[0]), only("landing")) / 2, 1.5, .5, "on the ground");
  for (const name of ["landing", "takeoff"]) assert.ok(BEAMS.find(b => b.name === name).peak > 5 * BEAMS.find(b => b.name === "taxi").peak);
  near(20 * PER_LUX, .25, 1e-9);
});
test("the ground is lit as far as 200 to 300 metres, without a patch, an edge or a hole", () => {
  const m = poseMatrix(pose(), []); let was = null, falling = false;
  for (let far = 4; far <= 300; far++) {
    const now = shown(onGround(m, ahead(m, far), ALL));
    if (was !== null) {assert.ok(Math.abs(now - was) < .13, "an edge at " + far); if (now < was) falling = true; else assert.ok(!falling || now - was < 1e-9, "a second patch at " + far);}
    was = now;
  }
  assert.ok(shown(onGround(m, ahead(m, 200), ALL)) > .2 && was > .1, "dark too soon"); assert.ok(shown(onGround(m, ahead(m, 15), ALL)) < 2, "burnt out on concrete");
  // On asphalt, dark as it is, the beam has to show at least as well as the brightness set by eye before there were real numbers: 1 / (1 + r² / 22000).
  for (const far of [40, 100, 180]) assert.ok(SENT_BACK * shown(onGround(m, ahead(m, far), only("landing"))) > 1 / (1 + (far + LAMPS_AT.wing[0]) ** 2 / 22000), "too dim on the runway at " + far);
  // To the side it fades softly as well.
  for (let left = 0, last = null; left < 60; left++) {const now = shown(onGround(m, ahead(m, 40, left), only("landing"))); if (last !== null) assert.ok(Math.abs(now - last) < .12 && now <= last + 1e-9); last = now;}
});
test("people, vehicles and walls are lit on the side of the aircraft only, and by the turn-off lights to both sides", () => {
  const person = [-25, -3, 0]; assert.ok(shown(luxAt(person, BACK, only("taxi"))) > .8); assert.equal(luxAt(person, [-1, 0, 0], ALL), 0, "the side turned away");
  for (const side of [1, -1]) {
    const aside = [-12, -3, 14 * side], way = [.7, 0, -.7 * side];
    assert.ok(luxAt(aside, way, only("turnoff")) > 5 * luxAt(aside, way, only("taxi")));
  }
  assert.equal(luxAt(person, BACK, [0, 0, 0, 0]), 0);
});
test("wherever the aircraft stands and points, the light around it is the same", () => {
  const m0 = poseMatrix(pose(), []);
  for (const heading of [1.1, -2.5]) for (const u of [30, 1800]) {
    const m = poseMatrix(pose({u, v: u / 9, heading}), []);
    for (const [far, left] of [[14, 0], [60, 12], [200, -30]]) near(onGround(m, ahead(m, far, left), ALL) / onGround(m0, ahead(m0, far, left), ALL), 1, 1e-6);
  }
});
test("in the take-off the light goes up with the nose, without a jump when the wheels leave the ground", () => {
  // All that the shaders add up: the beams, what the lit ground throws back, and the beacon. Close by as well, under the nose and under the belly.
  const s = aircraftAt("roll100"), m = [], step = 1 / 50, rolling = {}, before = {}; let most = 0, brightest = 0;
  while (s.motion.height < 60) {
    advanceMotion(s, step); poseMatrix(poseOf(s.motion), m);
    for (const far of [-12.5, 0, 4, 9, 14, 20, 100, 300]) {
      const [x, z] = ahead(m, far), now = lightAt(m, [x, GROUND, z], UP, ALL, 1); if (far > 0) brightest = Math.max(brightest, now);
      if (s.motion.pitch === 0) rolling[far] = now;
      if (far in before) most = Math.max(most, Math.abs(now - before[far]));
      before[far] = now;
    }
  }
  assert.ok(most < .12, "a jump of " + most); assert.ok(brightest < 2, "burnt out: " + brightest); assert.ok(before[20] < .3 * rolling[20], "the nose is up: little is left close by");
});
test("the lit ground lights the belly from below while it is near, never the ground itself, and nothing once the aircraft has climbed", () => {
  const scene = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]), chin = [1.5, -2, 0], DOWN = [-.7, -.7, 0];
  const bounced = m => {const n = [0, 1, 2].map(i => m[i] * DOWN[0] + m[i + 4] * DOWN[1]); return lightAt(m, scene(m, chin), n, ALL) - shown(luxAt(chin, DOWN, ALL));};
  const at = more => poseMatrix(pose(more), []);
  assert.ok(bounced(at()) > .1, "nothing comes back on the runway");
  let was = Infinity; for (const height of [0, 2, 4, 6, 8, 10, 12, 15]) {const now = bounced(at({height})); assert.ok(now <= was, "more at " + height); was = now;}
  for (const height of [15, 40, 610]) for (const pitch of [0, 8, 14]) assert.equal(bounced(at({height, pitch: pitch * RAD})), 0, "ground light at " + height + " m");
  // Level ground, also half a metre lower beside the runway, gets the beams alone in any attitude.
  for (const pitch of [0, .7, 3.4, 8]) for (const low of [0, .5]) for (const far of [2, 9, 15]) {const m = at({pitch: pitch * RAD}), [x, z] = ahead(m, far), p = [x, GROUND - low, z];
    near(lightAt(m, p, UP, ALL), shown(luxAt(turnedBack(m, p.map((v, i) => v - m[12 + i])), turnedBack(m, UP), ALL)), 1e-9, "the ground lights itself at " + pitch);}
});
test("behind the aircraft it is dark, at any distance and in any attitude", () => {
  for (const height of [0, 5, 60]) for (const pitch of [0, 8, 14]) for (const roll of [-20, 0, 20]) {
    const m = poseMatrix(pose({height, pitch: pitch * RAD, roll: roll * RAD}), []);
    for (const far of [-60, -170, -2500]) for (const left of [-20, 0, 20]) {const lux = onGround(m, ahead(m, far, left), ALL); assert.ok(lux === 0, "light behind: " + [height, pitch, roll, far, lux]);}
  }
});
test("by day lamps light nothing, at dawn they do", () => {
  assert.equal(darkFor(.02), 1); assert.equal(darkFor(1.2), 0); assert.ok(darkFor(.25) > .5); assert.equal(shown(0), 0);
});
test("the shaders hold the same lamps, and each kind of surface asks for their light", () => {
  for (const {peak} of BEAMS) assert.ok(SHIP_LIGHT.includes((peak * PER_LUX).toFixed(5)));
  const read = name => fs.readFileSync(new URL("../src/" + name + ".mjs", import.meta.url), "utf8");
  for (const [name, shaders] of [["pavement", 1], ["environment-shaders", 3], ["land-shaders", 1], ["outside-material", 1]]) {
    assert.equal(read(name).match(/\$\{SHIP_LIGHT\}/g).length, shaders, name); assert.ok(read(name).match(/shipLight\(/g).length >= shaders, name);
  }
});
test("who stands in the beam is blinded, some ten degrees beside it no longer", () => {
  const landing = AIRCRAFT_STARS.find(s => s.lamp === "landingLeft"), pitch = Math.asin(-landing.to[1]) / RAD; near(pitch, BEAMS[2].down, 1e-6, "star and light do not agree");
  const look = degrees => starLook({level: 1, ...landing}, {cosine: Math.cos(degrees * RAD), distance: 60, dark: 1, haze: 0, width: 1280, height: 720, focal: 1100}, {});
  const [middle, edge, off, side] = [0, 10, 20, 60].map(look);
  assert.ok(middle.halo > 1.4 * edge.halo && middle.glow > 1.4 * edge.glow && middle.reach > 1.4 * edge.reach);
  assert.ok(edge.rays > off.rays && off.rays > side.rays && side.rays < .03 && side.halo < .3 * middle.halo);
});
test("the lamps on the nose leg go dark as soon as it moves, those of the wing stay", () => {
  const s = aircraftAt("rotate");
  assert.equal(noseLegDown(s), true);
  s.airframe.gear[0] = .98; assert.equal(noseLegDown(s), false);
  assert.equal(noseLegDown({}), true, "an aircraft that never moved");
});
