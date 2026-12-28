// SPDX-License-Identifier: GPL-2.0-only
// The passengers: as many as were chosen, at a walking pace, clear of vehicles, crew and cones, and in step with the number on board.
import test from "node:test";
import assert from "node:assert/strict";
import {advance, initialState, requestService} from "../src/sim.mjs";
import {APRON_Y, CONES, VEHICLES, inDangerArea, placeVehicle, vehiclesOf} from "../src/ground-layout.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {SERVICES, serviceById} from "../src/ground-services.mjs";
import {phaseSeconds} from "../src/ground-time-logic.mjs";
import {PASSENGER_SECONDS} from "../src/load-logic.mjs";
import {GROUP, inAt, outAt, peopleOut} from "../src/boarding-logic.mjs";
import {BUS, floorAt} from "../src/bus-logic.mjs";
import {PALETTE, PASSENGERS_SHOWN, STAIRS_LENGTH, STEPS, bodyHeight, busOpen, leftInQueue, leftToGo, looksOf, placeInQueue, placePassenger} from "../src/passenger-logic.mjs";
import {P, POSES, STEP_RISE, STEP_RUN} from "../src/person-pose-logic.mjs";
import {B, REST} from "../scripts/ground/people.mjs";
import {STAIRS_STEPS, stairs} from "../scripts/ground/vehicles-at-doors.mjs";
import {BONE, JOINT, KIND, PART, passengerBody} from "../src/passenger-body.mjs";

const RAD = Math.PI / 180, service = serviceById("boarding");
const state = (amount = 144) => {
  const s = initialState(), stay = {phase: "active", progress: 0, next: "", wait: "", cancel: false, docked: true, amount};
  s.ground.services.boarding = stay;
  s.ground.services.stairs = {...stay, amount: 0, progress: 1};
  return {s, at: seconds => {stay.progress = seconds / phaseSeconds(service, stay); return s;}, whole: phaseSeconds(service, stay)};
};
const seenAt = s => Array.from({length: PASSENGERS_SHOWN}, (_, i) => placePassenger(i, s, {})).filter(p => p.visible);
const boxHas = (place, [length, width], x, z, room) => {
  const c = Math.cos(place.heading * RAD), s = Math.sin(place.heading * RAD), u = (x - place.x) * c + (z - place.z) * s, v = (z - place.z) * c - (x - place.x) * s;
  return Math.abs(u) < length / 2 + room && Math.abs(v) < width / 2 + room;
};

test("everybody who was chosen walks in, one after the other, and nobody else", () => {
  for (const amount of [12, 36]) {
    const {at, whole} = state(amount), seen = new Set(), last = new Map();
    for (let t = 0; t < whole; t += .1) for (const p of seenAt(at(t))) {seen.add(p.person); last.set(p.person, t);}
    assert.deepEqual([...seen].sort((a, b) => a - b), [...Array(amount).keys()]);
    for (const [person, t] of last) assert.ok(Math.abs(t - inAt(person)) < .2, person + " goes in at " + t);
  }
});
test("they get off in groups through both doors, and nobody has to wait long at the stairs or finds an empty queue", () => {
  for (let group = 0; group < 12; group++) {
    const first = group * GROUP, outs = Array.from({length: GROUP}, (_, i) => outAt(first + i));
    assert.ok(outs.at(-1) - outs[0] < 10 && outs.every((t, i) => !i || t > outs[i - 1]), "a group within ten seconds"); if (group) assert.ok(outs[0] - outAt(first - 1) > 30, "then a pause");
  }
  for (let t = 0; t < 700; t += 1) {
    const {at} = state(), people = seenAt(at(t)), out = peopleOut(t); assert.ok(out <= 144 + GROUP); assert.ok(people.length <= PASSENGERS_SHOWN);
    if (t > 40 && t < 600) assert.ok(people.some(p => p.z < 10), "somebody is on the stairs at " + t);
  }
  const {at, whole} = state(36), open = Array.from({length: Math.floor(whole)}, (_, t) => busOpen(at(t).ground.services.boarding));
  for (let i = 0; i < 36; i++) assert.ok(open[Math.ceil(outAt(i))], "the door is open for number " + i); assert.equal(open.at(-1), false); assert.equal(busOpen(null), false);
});
test("the queue moves up one after the other, not all at once", () => {
  const starts = place => {for (let t = 0; t < PASSENGER_SECONDS; t += .02) if (leftInQueue((place) * PASSENGER_SECONDS - t) < placeInQueue(place) - .01) return t;};
  for (let place = 2; place < 14; place++) assert.ok(starts(place) > starts(place - 1) + .05, "place " + place);
  for (let place = 1; place < 16; place++) assert.ok(placeInQueue(place) - placeInQueue(place - 1) > .8 && placeInQueue(place) - placeInQueue(place - 1) < 2);
});
test("the number on board is that of the people who have gone through the door", () => {
  const s = initialState(); s.externalPower = true; requestService(s, "stairs");
  while (s.ground.services.stairs.phase !== "active") advance(s, .25);
  requestService(s, "boarding");
  while (s.ground.services.boarding.phase !== "active") advance(s, .25);
  for (let t = 0; t < 200; t += .25) {
    advance(s, .25);
    const next = Math.min(...seenAt(s).map(p => p.person));
    if (Number.isFinite(next)) assert.ok(Math.abs(s.load.aboard.passengers - next) <= 1.01, `${s.load.aboard.passengers} on board, number ${next} is next`);
  }
});
test("nobody jumps, runs or stands inside somebody else", () => {
  const {at} = state(), before = new Map(), STEP = .05;
  for (let t = 0; t < 260; t += STEP) {
    const people = seenAt(at(t));
    for (const p of people) {
      const was = before.get(p.person);
      if (was) assert.ok(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / STEP < 1.9, `number ${p.person} at ${t.toFixed(2)} s: ${(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / STEP).toFixed(2)} m/s`);
      before.set(p.person, {...p});
    }
    for (let i = 0; i < people.length; i++) for (let k = i + 1; k < people.length; k++) assert.ok(Math.hypot(people[i].x - people[k].x, people[i].z - people[k].z, people[i].y - people[k].y) > .55, `${people[i].person} and ${people[k].person} at ${t}`);
  }
});
test("the way is clear of cones, crew, engines and the bus itself", () => {
  const {at} = state(), crew = {};
  for (let t = 0; t < 260; t += .25) {
    const s = at(t);
    for (const p of seenAt(s)) {
      const where = `number ${p.person} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
      assert.ok(!inDangerArea(0, p.x, p.z) && !inDangerArea(1, p.x, p.z), where + ": engine");
      for (const [x, z] of CONES) assert.ok(Math.hypot(p.x - x, p.z - z) > .5, where + ": cone");
      if (!BUS.doors.some(ahead => Math.abs(BUS.x + ahead - p.x) < .8)) assert.ok(!boxHas(BUS, BUS.size, p.x, p.z, .15), where + ": bus"); // else in the open door
      CREW.forEach((member, i) => {
        placePerson(i, s, t, crew);
        if (crew.visible) assert.ok(Math.hypot(p.x - crew.x, p.z - crew.z) > .6 || p.y > 1, where + ": " + member.id);
      });
    }
  }
});
test("the bus is out of the way of every vehicle and of the aircraft", () => {
  const spot = {};
  for (const id of SERVICES.flatMap(one => vehiclesOf(one.id))) for (const phase of ["arriving", "active", "leaving"]) for (let k = 0; k <= 60; k++) {
    const p = placeVehicle(id, {phase, progress: k / 60, next: "", docked: phase === "active"}, spot), [length, width] = VEHICLES[id].size;
    for (let i = 0; i <= 10; i++) for (const side of [-.5, 0, .5]) {
      const u = (i / 10 - .5) * length, v = side * width, c = Math.cos(p.heading * RAD), s = Math.sin(p.heading * RAD);
      assert.ok(!boxHas(BUS, BUS.size, p.x + u * c - v * s, p.z + u * s + v * c, .4), `${id} ${phase} ${k}`);
    }
  }
  for (const [x, z] of CONES) assert.ok(!boxHas(BUS, BUS.size, x, z, .3));
});
test("they go up evenly to the door, and nobody ever goes back", () => {
  const {at} = state();
  for (let t = 40; t < 170; t += .1) for (const p of seenAt(at(t))) {
    if (p.z > 10.2) assert.equal(p.y, floorAt(p.z), "on the apron, or still on the floor of the bus"); else if (p.z < 9.6) assert.ok(p.y > 0 && p.y <= 3.42);
    if (p.z < 3) assert.ok(APRON_Y + p.y > -1);
  }
  for (const person of [0, 1, 7, 12, 23, 40]) for (let t = outAt(person), before = 99; t < inAt(person) + .1; t += .1) {const left = leftToGo(person, t); assert.ok(left <= before + 1e-9, person + " at " + t); before = left;}
  for (const person of [0, 5, 11, 12, 30]) assert.ok(leftToGo(person, inAt(person)) < 1e-6);
  assert.ok(STAIRS_LENGTH > 9 && STAIRS_LENGTH < 13);
});
test("those who wait stand flat on a step as it is modelled, and whoever climbs has a foot on one", async () => {
  assert.deepEqual({...STEPS}, {...STAIRS_STEPS}); assert.deepEqual([STEP_RISE, STEP_RUN], [STEPS.rise, STEPS.run]);
  const {top, floor, rise, run, count} = STAIRS_STEPS, z = ahead => VEHICLES.stairs.path.at(-1)[1] - ahead;
  for (let i = 1; i < count; i++) assert.ok(Math.abs(bodyHeight(z(top - (i + .5) * run)) - (floor - i * rise)) < 1e-6, "in the middle of step " + i);
  assert.ok(Math.abs(floor - (count - 1) * rise - rise) < 1e-9, "the lowest is one step above the apron");
  const {at} = state(); let standing = 0, climbing = 0;
  const {POSE_SHAPES} = await import("../scripts/ground/poses.mjs");
  for (let t = 40; t < 170; t += .5) for (const p of seenAt(at(t))) {
    const steps = (floor - p.y) / rise;
    if (p.a === p.b && p.y > .01 && p.y < floor - .01) {standing++; assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, "between two steps at " + p.z.toFixed(2));}
    if (!POSES[p.a].startsWith("climb") || !POSES[p.b].startsWith("climb")) continue;
    // The lower one of his feet, in the pose that counts more: its sole is on a step or, on the way from one to the next, above it.
    climbing++;
    const feet = Object.values(POSE_SHAPES[POSES[p.mix < .5 ? p.a : p.b]].feet), sole = Math.min(...feet.map(([, y]) => y)) - .09, under = steps * rise - sole;
    assert.ok(Math.abs(sole) < .3, "far from the steps: " + under);
  }
  assert.ok(standing > 50 && climbing > 20, standing + " " + climbing); assert.equal(P.climb0 > 0, true);
});
test("nothing of the stairs stands in the way from the apron to the platform", () => {
  const {top, floor, rise, run, count} = STAIRS_STEPS, foot = top - (count - 1) * run;
  for (const part of stairs().parts) for (let i = 0; i < part.position.length; i += 3) {
    const [x, y, z] = part.position.slice(i, i + 3).map((v, k) => v + part.origin[k]);
    if (Math.abs(z) > .84 || x > top - .05) continue;
    const step = x < foot - run ? 0 : floor - Math.max(0, Math.floor((top - x - .03) / run)) * rise;
    assert.ok(y <= step + .03, `${part.name}: ${[x, y, z].map(v => v.toFixed(2))} is above the step at ${step.toFixed(2)}`);
  }
});
test("people differ in height, clothes and baggage, and stay the same all the way", () => {
  const all = Array.from({length: 144}, (_, i) => ({...looksOf(i, {colours: []})})), distinct = new Set(all.map(p => p.colours.join()));
  assert.ok(distinct.size > 100, distinct.size + " different");
  assert.ok(Math.max(...all.map(p => p.height)) - Math.min(...all.map(p => p.height)) > .2);
  for (const bag of [0, 1, 2]) assert.ok(all.filter(p => p.bag === bag).length > 15, "bag " + bag);
  assert.deepEqual(looksOf(17), looksOf(17));
  Object.values(PALETTE).forEach((colours, i) => assert.ok(all.every(p => p.colours[i] < colours.length)));
});
test("nobody is seen before the stairs are there or after the last one is in", () => {
  const s = initialState(); assert.equal(seenAt(s).length, 0);
  for (const phase of ["arriving", "waiting", "leaving"]) {s.ground.services.boarding = {phase, progress: .5, next: "", amount: 144}; assert.equal(seenAt(s).length, 0);}
});
test("the body hangs on the bones of the ground crew", () => {
  for (const [name, number] of Object.entries(BONE)) assert.equal(B[name], number, name);
  for (const [name, at] of Object.entries(JOINT)) assert.deepEqual(at, REST[name + "R"], name);
});
test("the shapes are whole and small enough for a phone", () => {
  const person = passengerBody();
  for (const [name, shape, most] of [["person", person, 700]]) {
    const points = shape.position.length / 3;
    assert.ok(shape.position.every(Number.isFinite) && shape.normal.every(Number.isFinite), name);
    assert.equal(shape.normal.length, shape.position.length); assert.ok(Math.max(...shape.index) < points);
    assert.ok(shape.index.length / 3 <= most, name + " has " + shape.index.length / 3 + " triangles");
    // The faces look outwards: the winding agrees with the normals.
    const at = i => shape.position.slice(i * 3, i * 3 + 3), n = i => shape.normal.slice(i * 3, i * 3 + 3); let wrong = 0;
    for (let i = 0; i < shape.index.length; i += 3) {
      const [a, b, c] = shape.index.slice(i, i + 3).map(at), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = n(shape.index[i]);
      if (cross[0] * m[0] + cross[1] * m[1] + cross[2] * m[2] < -1e-9) wrong++;
    }
    assert.equal(wrong, 0, name + ": faces turned inwards");
  }
  assert.ok(person.position.filter((_, i) => i % 3 === 1).every(y => y > -.01 && y < 1.8));
  assert.equal(Object.keys(PART).length, 6); assert.equal(Object.keys(KIND).length, 3);
});
