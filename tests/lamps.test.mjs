// SPDX-License-Identifier: GPL-2.0-only
// What the lamps look like: the dazzle, what hides it, the windows of the cabin and the light wands.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {AIRCRAFT_STARS, placeOfLamp} from "../src/aircraft-stars-logic.mjs";
import {LAMP, LAMPS} from "../src/aircraft-lamps.mjs";
import {lampLevels} from "../src/aircraft-logic.mjs";
import {MODEL, PLACES, SIGHT} from "../src/lamp-sight-data.mjs";
import {SIDE, fold, freeBeyondAircraft, freeOfAircraft, freeOfBoxes, packCell, packRuns, readRuns, unfold} from "../src/lamp-sight-logic.mjs";
import {darkness, starLook} from "../src/lamp-stars-logic.mjs";
import {createWandStars} from "../src/ground-stars.mjs";
import {blindByte, blindOf, writeBlinds} from "../src/cabin-windows-logic.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {POSES} from "../src/person-pose-logic.mjs";
import {MARSHALLER, crewTakenOver} from "../src/marshaller-logic.mjs";
import {TUG_PEOPLE} from "../src/tug-people-logic.mjs";
import {WAND_ENDS, createWandLamps, wandLamps} from "../src/wand-lamps-logic.mjs";
import {STAND, runwayPose} from "../src/environment-logic.mjs";
import {VEHICLES, createTraffic, createTrafficBoxes} from "../src/traffic-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {B, REST, buildWand} from "../scripts/ground/people.mjs";
import {POSE_SHAPES, poseMatrices} from "../scripts/ground/poses.mjs";

const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what || ""} ${a} is not ${b}`);
const starAt = (name, side = 0) => {const i = AIRCRAFT_STARS.findIndex(s => s.lamp === name && (!side || Math.sign(s.at[2]) === side)); return {...AIRCRAFT_STARS[i], cells: readRuns(SIGHT[i])};};
const freeFrom = (star, eye) => freeOfAircraft(star.cells, ...eye.map((v, k) => v - star.at[k]));
const look = (star, more) => starLook({level: 1, ...star}, {cosine: 1, distance: 30, dark: 1, haze: 0, width: 1280, height: 720, focal: 1100, ...more}, {});

test("the table of what hides a lamp belongs to this model and to these places", () => {
  const model = fs.readFileSync(new URL("../public/assets/aircraft/aircraft.glb", import.meta.url));
  assert.equal(createHash("sha256").update(model).digest("hex"), MODEL, "run scripts/bake-lamp-sight.mjs again");
  assert.equal(createHash("sha256").update(JSON.stringify(AIRCRAFT_STARS.map(({lamp, at}) => [lamp, at]))).digest("hex"), PLACES, "run scripts/bake-lamp-sight.mjs again");
  assert.equal(SIGHT.length, AIRCRAFT_STARS.length);
  for (const {lamp} of AIRCRAFT_STARS) assert.ok(lamp === "logo" || LAMPS.includes(lamp), lamp);
});
test("directions fold into the square and back, and runs of cells keep every byte", () => {
  const at = [0, 0], back = [0, 0, 0];
  for (let i = 0; i < 500; i++) {
    const y = 1 - (2 * (i + .5)) / 500, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = [r * Math.cos(a), y, r * Math.sin(a)];
    fold(...d, at); assert.ok(at.every(v => v >= 0 && v <= 1)); unfold(...at, back); d.forEach((v, k) => near(v, back[k], 1e-9));
  }
  const cells = Uint8Array.from({length: SIDE * SIDE}, (_, i) => (i < 900 ? 240 : (i * 7) % 5 ? 3 : packCell(.5, 2)));
  assert.deepEqual(readRuns(Buffer.from(packRuns(cells)).toString("base64")), cells);
  assert.throws(() => readRuns(Buffer.from([1, 2]).toString("base64")), /damaged/);
});
test("the aircraft hides its own lamps: whole, not at all, and softly in between", () => {
  const left = starAt("landingLeft"), right = starAt("landingRight");
  for (const star of [left, right]) {assert.ok(freeFrom(star, [-40, -2, 0]) > .9); assert.equal(freeFrom(star, [14, 12, 0]), 0, "seen through the wing");}
  // From beside the nose only one of the two is there, the other is behind the belly: that is so and no mistake.
  const eye = [-40, -2, 5]; assert.ok(freeFrom(left, eye) > .9); assert.ok(freeFrom(right, eye) < .1);
  near(freeFrom(right, [-40, -2, -5]), freeFrom(left, eye), .15, "left and right");
  // An eye before what hides the lamp still sees it.
  for (const side of [1, -1]) {const logo = starAt("logo", side), over = [30, 9, side * 14]; assert.ok(freeFrom(logo, over) > .9); assert.ok(freeFrom(logo, [30, 6, side * -25]) < .1, "through the fin");}
  // No jump: a slow walk around the nose changes a star step by step.
  let was = null, most = 0;
  for (let a = -1.4; a <= 1.4; a += .002) {const free = freeFrom(left, [left.at[0] - 25 * Math.cos(a), -2.5, 25 * Math.sin(a)]); if (was !== null) most = Math.max(most, Math.abs(free - was)); was = free;}
  assert.ok(most < .2, "jumps by " + most);
});
test("vehicles and people hide lamps, but not those they carry", () => {
  const box = {place: {x: 0, z: 0, heading: 30, raise: 0}, size: [4, 2, 2]}, y = STAND.groundY + 1;
  assert.equal(freeOfBoxes([-10, y, 0], [10, y, 0], [box]), 0); assert.equal(freeOfBoxes([-10, y, 0], [10, y, 0], [box], box), 1);
  assert.equal(freeOfBoxes([-10, y, 0], [10, y, 0], [{...box, hidden: true}]), 1);
  assert.equal(freeOfBoxes([-10, y + 3, 0], [10, y + 3, 0], [box]), 1); assert.equal(freeOfBoxes([-10, y, 9], [10, y, 9], [box]), 1);
  let was = 1; for (let h = 1.6; h > 0; h -= .01) {const free = freeOfBoxes([-10, STAND.groundY + 1 + h, 0], [10, STAND.groundY + 1 + h, 0], [box]); assert.ok(free <= was + 1e-9 && was - free < .2); was = free;}
  assert.equal(freeBeyondAircraft([10, -3, 20], [10, 0, -30]), 0, "through the fuselage"); assert.equal(freeBeyondAircraft([-20, -3, 20], [-20, 0, -30]), 1);
});
test("a lorry that drives past hides the lamps behind it, and is where it is drawn", () => {
  const traffic = createTraffic(), passing = createTrafficBoxes(traffic), pose = [0, 0, 0], uvh = [0, 0, 0]; let hidden = 0, free = 0;
  for (let t = 0; t < 600; t++) {
    traffic.move(1); const boxes = passing.follow(); assert.equal(boxes.length, VEHICLES.length);
    const lamp = placeOfLamp("takeoff"), eye = [-26, -2.4, 14], seen = freeOfBoxes(lamp, eye, boxes); if (seen === 0) hidden++; if (seen === 1) free++;
    boxes.forEach(({place}, i) => {
      // As the shader of the scenery turns a model: the ends of the vehicle lie on the long axis of its box.
      const {front, back} = VEHICLES[i], [x, z] = runwayPose(traffic.place(i, uvh), pose), c = Math.cos(place.heading * Math.PI / 180), s = Math.sin(place.heading * Math.PI / 180);
      near(place.x - c * (front + back) / 2, x, .01); near(place.z - s * (front + back) / 2, z, .01);
    });
  }
  assert.ok(hidden > 0 && free > 500, hidden + " " + free);
});
test("a star goes with direction, distance and daylight", () => {
  const landing = starAt("landingLeft"), ahead = look(landing), W = 1280;
  assert.ok(ahead.streak * 2 > .08 * W && ahead.streak * 2 < .40 * W, "streak " + ahead.streak); assert.ok(ahead.core < .012 * W && ahead.halo > 4 * ahead.core);
  const aside = look(landing, {cosine: .3}), behind = look(landing, {cosine: -.5});
  assert.ok(aside.rays < .05 && aside.streak === 0 && aside.glow < ahead.glow); assert.equal(behind.glow, 0);
  const day = look(landing, {dark: 0}); assert.ok(day.glow < .35 * ahead.glow && day.rays < .1 * ahead.rays && day.glow > 0);
  assert.ok(look(landing, {distance: 300}).reach < ahead.reach); assert.ok(look(landing, {distance: 300, haze: .01}).glow < .1 * ahead.glow);
  assert.equal(starLook({...landing, level: 0}, {cosine: 1, distance: 30, dark: 1, haze: 0, width: W, height: 720, focal: 1100}, {}).glow, 0, "a lamp that is off");
  const strength = name => {const s = look(starAt(name)); return s.rays * s.reach;};
  for (const name of ["landingLeft", "takeoff"]) for (const less of ["taxi", "strobe"]) assert.ok(strength(name) > strength(less));
  for (const name of ["taxi", "strobe"]) for (const less of ["navRed", "navGreen", "navWhite", "beaconTop", "logo"]) assert.ok(strength(name) > 2 * strength(less), less);
  // Upright on a phone a star is no speck and does not fill the picture either.
  const phone = look(landing, {width: 786, height: 1702, focal: 2000}); assert.ok(phone.reach > .05 * 786 && phone.streak < .5 * 786);
  const light = (sky, sun, longer = 1) => darkness({skyColor: {value: {y: sky}}, sunColor: {value: {y: sun}}, longer: {value: longer}});
  assert.equal(light(.8, 0, 2), light(.4, 0), "a longer exposure is no brighter day: in rain lamps are seen as before");
  assert.equal(light(.02, 0), 1); assert.equal(light(.8, 2), 0); assert.ok(light(.3, 0) > .2 && light(.3, 0) < .9);
});
test("some blinds of the cabin are down, always the same ones, and each window has one", () => {
  const windows = Array.from({length: 40}, (_, i) => 3 + i * .533), corners = windows.flatMap(x => [1.8, -1.8].flatMap(z => [[x - .1, .6, z], [x + .1, .6, z], [x, .3, z]]));
  const bytes = new Array(corners.length + 1).fill(0), found = writeBlinds(corners.length + 1, i => corners[i] || [0, 0, 0], i => i < corners.length, (i, byte) => {bytes[i] = byte;});
  assert.equal(found.length, 80); assert.equal(bytes.at(-1), 0, "what is no window stays as it is");
  for (let i = 0; i < corners.length; i += 3) assert.ok(bytes[i] === bytes[i + 1] && bytes[i] === bytes[i + 2] && bytes[i] >= 128);
  const down = found.map(([x, left]) => blindOf(x, left)); assert.ok(down.filter(d => d === 1).length >= 2); assert.ok(down.filter(d => d === 0).length > 40);
  assert.equal(blindByte(0), 128); assert.equal(blindByte(1), 255);
});
test("the cabin can be lit by half", () => {
  const levels = cabin => lampLevels({}, {cabin, cockpit: 0, calm: true, noseGear: true}, 0, new Float32Array(LAMPS.length))[LAMP.cabin - 1];
  assert.equal(levels(0), 0); assert.equal(levels(.5), .5); assert.equal(levels(1), 1);
});
test("the marshaller and both wing walkers carry light wands, nobody else does", () => {
  assert.deepEqual(CREW.filter(m => m.wands).map(m => m.id), ["marshaller"]);
  assert.equal(TUG_PEOPLE.filter(m => m.wands).length, 2); for (const m of TUG_PEOPLE) assert.equal(!!m.wands, m.name === "翼尖觀測員", m.id);
});
test("from the seats the wands are where the marshaller holds them", () => {
  assert.equal(CREW[MARSHALLER.index].id, "marshaller"); assert.equal(CREW[MARSHALLER.index].height, MARSHALLER.height);
  const s = initialState(), spot = {}, used = new Set();
  for (const [clearance, start, running] of [[null, false, -1], [{phase: "active", progress: .5}, false, -1], [null, true, -1], [null, true, 1], [null, true, 2]]) {
    const state = structuredClone(s); state.ground.services.clearance = clearance || undefined; state.ground.startClearance = start; state.engineMode = 1;
    if (running > 0) for (const e of running === 2 ? [0, 1] : [1]) Object.assign(state.engines[e], {phase: "running", n1: 20, n2: 60});
    for (let clock = 0; clock < 60; clock += .2) {
      placePerson(MARSHALLER.index, state, clock, spot); used.add(POSES[spot.a]).add(POSES[spot.b]);
      near(spot.x, MARSHALLER.place[0], .01); near(spot.z, MARSHALLER.place[1], .01); near(Math.cos(((spot.heading - MARSHALLER.place[2]) * Math.PI) / 180), 1, 1e-6);
    }
  }
  assert.ok(used.has("circle0") || used.has("across0")); for (const name of used) assert.ok(WAND_ENDS[name], "no wands for the pose " + name);
  // The numbers are those of the model: middle of the lower ring and the tip, moved by the bones of each pose.
  for (const [name, hands] of Object.entries(WAND_ENDS)) ["L", "R"].forEach((k, hand) => {
    const mesh = {position: [], normal: [], uv: [], color: [], surface: [], joint: [], index: []}; buildWand(mesh, k);
    const m = poseMatrices(POSE_SHAPES[name])[B["hand" + k]];
    [2, 4].forEach((ring, end) => {
      const q = [0, 1, 2].map(c => {const v = [0, 1, 2, 3].map(j => mesh.position[(ring * 5 + j) * 3 + c]); return (Math.min(...v) + Math.max(...v)) / 2;});
      for (let r = 0; r < 3; r++) near(m[r * 4] * q[0] + m[r * 4 + 1] * q[1] + m[r * 4 + 2] * q[2] + m[r * 4 + 3], hands[hand][end][r], .011, name + k);
    });
  });
  assert.ok(REST.wristL);
  const lamps = wandLamps({a: 0, b: 0, mix: 0}, []); for (let i = 0; i < lamps.length; i += 3) assert.ok(Math.hypot(lamps[i] - MARSHALLER.place[0], lamps[i + 2] - MARSHALLER.place[1]) < 1 && lamps[i + 1] > STAND.groundY + .4 && lamps[i + 1] < STAND.groundY + 1);
});
test("wands cost a picture only while they are lit, in view and moving", () => {
  let state = initialState(); const wands = createWandLamps(() => state), base = {position: new Float32Array(6), color: new Uint8Array(8), info: new Float32Array(6)}, lit = wands.join(base);
  assert.equal(lit.position.length / 3, lit.color.length / 4); assert.equal(lit.info.length, lit.position.length);
  const attribute = {array: lit.position, setUsage() {return this;}}; wands.attach(attribute);
  const seen = {eye: [0, 0, 0], pixels: 1000, sees: () => true}, pictures = (seconds, ...how) => {let n = 0; for (let t = 0; t < seconds; t += 1 / 60) n += wands.update(1 / 60, ...how); return n;};
  assert.equal(pictures(2, false, true, seen), 0, "by day"); assert.ok(lit.position.slice(6).every(v => v < -900));
  assert.equal(pictures(2, true, false, seen), 1, "lit once, and calm"); assert.ok(lit.position[7] > -10);
  state.ground.startClearance = true; state.engineMode = 1;
  assert.ok(pictures(2, true, true, seen) > 20, "he signals"); assert.ok(pictures(2, true, true, seen) <= 61, "at most 30 a second");
  assert.equal(pictures(2, true, true, {...seen, sees: () => false}), 0, "behind a wall"); pictures(.1, true, false, seen); assert.equal(pictures(2, true, false, seen), 0, "reduced motion");
  state.departure = {stage: "pushback"}; assert.ok(crewTakenOver(state.departure) && !crewTakenOver({stage: "clearing"}));
  assert.equal(pictures(1, true, true, seen), 1, "he goes with the tractor"); assert.ok(lit.position.slice(6).every(v => v < -900)); assert.equal(pictures(1, true, true, seen), 0);
  assert.equal(createWandLamps(null).update(1, true, true, null), false);
});
test("the wands are lit for the pilots exactly when they are lit from outside, and fog does not blow them up", () => {
  const read = name => fs.readFileSync(new URL("../src/" + name + ".mjs", import.meta.url), "utf8"), scenery = read("environment"), points = /export const POINT_VS=[^]*?`;/.exec(read("environment-shaders"))[0];
  // One number for both: how dark it is by the light of the sky and the sun, and not whether the lamps of the airport are on, which they are in any rain.
  assert.match(scenery, /wands\.update\(step,!outsideUniforms&&beams\.dark\.value>\.02,/); assert.match(scenery, /uDark:beams\.dark/);
  const wands = createWandLamps(() => initialState()), lit = wands.join({position: new Float32Array(3), color: new Uint8Array(4), info: new Float32Array(3)}), kind = lit.info[4];
  assert.equal(kind, 7); assert.match(points, /if\(k>6\.5\)on=uDark;/); assert.match(points, /uHaze\*\(1\.-wand\)/);
});
test("a vehicle that is gone hides no lamp", () => {
  const box = {place: {x: -20, z: 0, heading: 0}, size: [7.4, 2.8, 2.2], raisedBy: 0}, from = [-14, -2.5, 0], eye = [-28, -2.5, 0];
  assert.equal(freeOfBoxes(from, eye, [box]), 0); assert.equal(freeOfBoxes(from, eye, [{...box, hidden: true}]), 1);
  const vehicles = fs.readFileSync(new URL("../src/ground-vehicles.mjs", import.meta.url), "utf8");
  assert.match(vehicles, /boxes\[oldTug\]\.hidden = shown\.ownTug;/);
});
test("a light wand shines all along its tube, from close by and from afar", () => {
  const mesh = {position: [], normal: [], uv: [], color: [], surface: [], joint: [], index: []}; buildWand(mesh, "L"); buildWand(mesh, "R");
  const attribute = (array, itemSize) => ({array, itemSize, count: array.length / itemSize}), count = mesh.position.length / 3, wide = name => mesh[name].length / count;
  const source = {attributes: {position: attribute(mesh.position, 3), _joint: attribute(mesh.joint, wide("joint")), _surface: attribute(mesh.surface, wide("surface"))}};
  const names = Object.keys(POSE_SHAPES), poses = names.flatMap(name => poseMatrices(POSE_SHAPES[name]).flatMap(m => m.slice(0, 12))), bones = poses.length / names.length / 12;
  const made = createWandStars({source, poses, bones, scale: 1, crew: [{height: 1, wands: true}]});
  const spot = {visible: true, a: 0, b: 0, mix: 0, heading: 0, x: 0, y: 0, z: 0}; made.follow([spot], 1);
  const each = made.stars.length / 2, apart = (a, b) => Math.hypot(...a.at.map((v, k) => v - b.at[k]));
  for (const wand of [made.stars.slice(0, each), made.stars.slice(each)]) {
    assert.ok(apart(wand[0], wand.at(-1)) > .2, "only a point: " + apart(wand[0], wand.at(-1)));
    for (let i = 1; i < each; i++) {
      assert.ok(apart(wand[i - 1], wand[i]) < 2 * wand[i].lens, "a gap in the line");
      for (const distance of [5, 40, 150]) assert.ok(look(wand[i], {distance}).core > .4 * apart(wand[i - 1], wand[i]) * 1100 / distance, "beads at " + distance + " m");
    }
  }
  assert.ok(made.stars.every(s => s.rays === 0 && s.level === 1)); spot.visible = false; made.follow([spot], 1); assert.ok(made.stars.every(s => s.level === 0));
});
test("the floodlights of the aprons do not go along to the runway", () => {
  const text = fs.readFileSync(new URL("../src/outside-material.mjs", import.meta.url), "utf8"), shader = text.slice(text.indexOf("const FRAGMENT"));
  assert.equal(shader.match(/\bfloodColor\b/g).length, 2, "the uniform and the one place that weakens it");
  assert.match(shader, /lampColor=floodColor\*vFlood;groundColor=groundSky\+groundLamp\*vFlood;/);
});
test("the lamps of the wing tips stay red on the left and green on the right", () => {
  const red = starAt("navRed"), green = starAt("navGreen");
  assert.ok(red.at[2] > 0 && green.at[2] < 0, "red is on the left");
  assert.ok(red.colour[0] > 5 * Math.max(red.colour[1], red.colour[2]) && green.colour[1] > 2.5 * Math.max(green.colour[0], green.colour[2]));
  for (const star of [red, green]) for (const distance of [3, 30, 300]) assert.equal(look(star, {distance}).rays, 0, "with rays the core turns white");
  // The lens itself: more light than this comes out white on the screen.
  const text = fs.readFileSync(new URL("../src/aircraft-lights.mjs", import.meta.url), "utf8");
  for (const name of ["navRed:\\[RED", "navGreen:\\[GREEN"]) assert.ok(Number(text.match(new RegExp(name + ",([\\d.]+)\\]"))[1]) <= 1.3, name);
});
