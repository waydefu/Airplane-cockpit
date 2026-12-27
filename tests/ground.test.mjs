// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {run as pass} from "./aircraft-kit.mjs";
import {advance, initialState, operate, operateDoor, requestService} from "../src/sim.mjs";
import {groundBusy, startBlockedBy} from "../src/ground-logic.mjs";
import {SERVICES, serviceById} from "../src/ground-services.mjs";
import {changeLoad, LOADS} from "../src/load-logic.mjs";
import {AIRCRAFT_BOXES, APRON_Y, CONES, VEHICLES, VEHICLE_IDS, inDangerArea, placeVehicle, vehiclesOf} from "../src/ground-layout.mjs";
import {onItsWay, phaseSeconds} from "../src/ground-time-logic.mjs";
import {TIMES} from "../src/timing-logic.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {parkedLimits} from "../src/time-logic.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {POSES} from "../src/person-pose-logic.mjs";
import {makePath, travelled} from "../src/ground-path-logic.mjs";
import {totalFuel} from "../src/fuel-logic.mjs";
import {doorStatus, serviceStatus} from "../src/ground-panel-logic.mjs";
import {createShown} from "../src/ground-shown-logic.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";

const RAD = Math.PI / 180, STEP = .25;
/** id: the service that will be called; the passengers need stairs first. */
const ready = id => { const s = initialState(); s.externalPower = true; advance(s, STEP); if (id === "boarding") { requestService(s, "stairs"); run(s, phaseIs("stairs", "active")); } return s; };
/** Runs until `until(s)` holds; fails after `limit` seconds. */
function run(s, until, limit = 1200) {
  let t = 0;
  while (!until(s)) { advance(s, STEP); t += STEP; assert.ok(t < limit, "still waiting: " + JSON.stringify(s.ground.services)); }
  return t;
}
const progressOf = (s, id) => s.ground.services[id].progress;
const phaseIs = (id, phase) => s => s.ground.services[id]?.phase === phase, gone = id => s => !s.ground.services[id];

test("every service comes, works and leaves, and says so", () => {
  for (const service of SERVICES) {
    const s = ready(service.id);
    if (service.id === "power") { s.externalPower = false; requestService(s, "power"); run(s, gone("power")); assert.equal(s.externalConnected, false); requestService(s, "power"); run(s, phaseIs("power", "active")); assert.equal(s.externalConnected, true); continue; }
    assert.match(requestService(s, service.id), /[\u4e00-\u9fff]/);
    assert.ok(groundBusy(s));
    run(s, phaseIs(service.id, "active"));
    if (service.stays) { run(s, () => !groundBusy(s)); requestService(s, service.id); }
    run(s, gone(service.id));
    assert.ok(service.help && service.crew && service.label && service.zone);
    for (const phase of ["arriving", "active", "leaving"]) assert.ok(service.seconds[phase] > 0 && typeof service.texts[phase] === "string");
  }
});
test("doors open for a service and close before or after it, never while a vehicle is in the way", () => {
  const s = ready(); requestService(s, "stairs"); requestService(s, "loadForward");
  run(s, phaseIs("stairs", "active")); assert.ok(s.doors.L1 >= .98);
  run(s, phaseIs("loadForward", "active")); assert.ok(s.doors.cargoFwd >= .98);
  requestService(s, "stairs"); run(s, phaseIs("stairs", "leaving")); assert.ok(s.doors.L1 <= .02);
  run(s, phaseIs("loadForward", "leaving")); assert.ok(s.doors.cargoFwd > .9, "the loader backs away first");
  run(s, x => x.ground.services.loadForward.progress * 90 > 34); assert.ok(s.doors.cargoFwd > .9);
  run(s, x => x.doors.cargoFwd === 0);
});
test("no engine may be started while fuel is taken on, on neither side", () => {
  const s = ready(); requestService(s, "fuelling"); run(s, phaseIs("fuelling", "active"));
  for (const engine of [0, 1]) assert.match(startBlockedBy(s, engine), /加油尚未結束/);
  run(s, gone("fuelling")); assert.equal(startBlockedBy(s, 0) + startBlockedBy(s, 1), "");
});
test("cargo doors need AC power; the crew waits and says why", () => {
  const s = initialState(); s.externalPower = false; requestService(s, "loadAft");
  run(s, x => x.ground.services.loadAft.next === "active"); for (let i = 0; i < 200; i++) advance(s, STEP);
  assert.equal(s.ground.services.loadAft.phase, "waiting"); assert.match(s.ground.services.loadAft.wait, /交流電/);
  s.externalPower = true; run(s, phaseIs("loadAft", "active"));
});
test("fuelling raises the real quantity and stops when the tanks are full", () => {
  const s = ready(), before = totalFuel(s); requestService(s, "fuelling"); run(s, gone("fuelling"));
  assert.ok(Math.abs(totalFuel(s) - before - Math.min(LOADS.fuel.usual, 19050.9 - before)) < 30, totalFuel(s) - before + " kg");
  assert.match(requestService(s, "fuelling"), /請先增加預定加油/); s.fuel.kg = [6000, 5000, 6000];
  for (let i = 0; i < 5; i++) changeLoad(s, "fuel", 1);
  requestService(s, "fuelling"); run(s, gone("fuelling")); assert.match(requestService(s, "fuelling"), /滿/); assert.ok(totalFuel(s) > 19050 && s.load.aboard.fuel < 7100);
});
test("the power cable cannot be pulled while the aircraft uses it", () => {
  const s = ready(); assert.match(requestService(s, "power"), /EXT PWR/); assert.equal(s.ground.services.power.phase, "active");
  assert.equal(serviceStatus(s, "power").text, "外部電源供電中"); s.externalPower = false; assert.match(serviceStatus(s, "power").text, /可以按 EXT PWR/); s.externalPower = true;
});
test("a service in the danger area blocks that engine, and a turning engine keeps the crew away", () => {
  const s = ready(); requestService(s, "loadForward"); assert.ok(startBlockedBy(s, 1)); assert.equal(startBlockedBy(s, 0), "");
  run(s, gone("loadForward")); assert.equal(startBlockedBy(s, 1), "");
  s.engines[1].phase = "idle"; s.engines[1].n1 = 19; s.engines[1].n2 = 60;
  assert.match(requestService(s, "loadAft"), /二號引擎/); assert.equal(s.ground.services.loadAft, undefined);
});
test("sending a vehicle away on its arrival makes it turn round, not vanish", () => {
  const s = ready(); requestService(s, "catering"); run(s, x => x.ground.services.catering.progress > .05 && x.ground.services.catering.phase === "arriving");
  requestService(s, "catering"); run(s, phaseIs("catering", "leaving")); run(s, gone("catering")); assert.equal(s.doorTargets.R1, 0);
});
test("a door cannot be shut under a crew that waits for it: they would wait for ever", () => {
  const s = ready(); requestService(s, "loadForward"); run(s, x => x.ground.services.loadForward.next === "active");
  assert.match(operateDoor(s, "cargoFwd"), /正在等前貨艙門打開/); assert.equal(s.doorTargets.cargoFwd, 1); run(s, phaseIs("loadForward", "active"));
});
test("the clearance sends everyone away, closes the doors and ends with the next service", () => {
  const s = ready(); requestService(s, "stairs"); requestService(s, "loadAft"); run(s, phaseIs("loadAft", "active")); operateDoor(s, "R4");
  requestService(s, "clearance"); run(s, x => x.ground.startClearance);
  assert.ok(Object.values(s.doors).every(d => d === 0)); assert.deepEqual(Object.keys(s.ground.services).filter(id => id !== "clearance"), ["power"]);
  run(s, gone("clearance")); requestService(s, "stairs"); assert.equal(s.ground.startClearance, false);
});
test("the services that block an engine are exactly those that stand in its danger area", () => {
  const spot = {};
  for (const service of SERVICES) {
    const stay = {phase: "active", progress: .5, next: "", docked: true}, blocked = new Set();
    for (const id of vehiclesOf(service.id)) for (const [x, z] of footprint(placeVehicle(id, stay, spot), VEHICLES[id].size)) for (const engine of [0, 1]) if (inDangerArea(engine, x, z)) blocked.add(engine);
    assert.deepEqual([...blocked], [...service.blocks], service.id);
  }
});

test("the panel always says what happens and what a press would do", () => {
  for (const {id, texts} of SERVICES) if (id !== "power") {
    const s = ready(id);
    assert.equal(serviceStatus(s, id).action, id === "boarding" ? "可以登機" : "呼叫"); requestService(s, id);
    run(s, x => { const now = serviceStatus(x, id); assert.ok(now.text, id); return !x.ground.services[id] || x.ground.services[id].phase === "active"; });
    assert.ok(serviceStatus(s, id).text.startsWith(id === "clearance" && !s.ground.services[id] ? "飛機四周" : texts.active), id);
    if (id === "stairs") { assert.equal(serviceStatus(s, id).action, "請登機梯離開"); requestService(s, id); }
    run(s, gone(id));
    if (id === "clearance") assert.equal(serviceStatus(s, id).text, "飛機四周已淨空");
  }
  const s = ready();
  for (const id of DOOR_IDS) { assert.deepEqual(doorStatus(s, id), {text: "已關閉", action: "開啟", tone: ""}); operateDoor(s, id); assert.equal(doorStatus(s, id).text, "開啟中"); }
});
test("the picture follows the simulator evenly and never runs away from it", () => {
  const s = ready(), shown = createShown(); requestService(s, "stairs"); let before = 0;
  for (let step = 0; step < 40; step++) {
    advance(s, STEP); shown.set(s);
    for (let frame = 0; frame < 15; frame++) {
      shown.advance(1 / 60); const stay = shown.state.ground.services.stairs;
      if (stay.phase !== "arriving") continue;
      assert.ok(stay.progress >= before - .02 && stay.progress - before < .02, "jump"); before = stay.progress;
      assert.ok(Math.abs(stay.progress - progressOf(s, "stairs")) * 120 < .6);
    }
  }
  for (let i = 0; i < 600; i++) shown.advance(1 / 60);
  assert.ok((shown.state.ground.services.stairs.progress - progressOf(s, "stairs")) * 120 < .31, "waits when the simulator pauses");
});
test("in fast time the picture goes on evenly too, and is back in real time with it", () => {
  const s = ready(), shown = createShown(); requestService(s, "stairs"); advance(s, STEP); shown.set(s);
  const way = factor => {
    const steps = [];
    for (let report = 0; report < 8; report++) {
      for (let i = 0; i < factor; i++) advance(s, STEP);
      shown.set(s);
      for (let frame = 0; frame < 15; frame++) { const from = shown.state.ground.services.stairs.progress; shown.advance(1 / 60); steps.push((shown.state.ground.services.stairs.progress - from) * 120); }
    }
    assert.ok(phaseIs("stairs", "arriving")(s));
    return steps;
  };
  way(1); const quick = way(4), [first, ...fast] = [quick.slice(0, 15), ...[way(1).slice(60)]];
  for (const step of quick.slice(60)) assert.ok(step > 3 / 60 && step < 5 / 60, "four times as fast in every picture, not in leaps: " + step * 60);
  assert.ok(Math.max(...first) < 8 / 60, "no leap when it begins: " + Math.max(...first));
  assert.ok(Math.max(...fast[0]) < 1.6 / 60, "real time again");
});
test("the rules do not depend on the picture or the page", () => {
  for (const name of ["ground-logic", "ground-services", "ground-layout", "ground-crew-logic", "ground-path-logic", "ground-shown-logic", "ground-panel-logic", "ground-duties-logic", "duty-logic", "bag-work-logic", "boarding-logic", "ground-lamps-logic", "ground-ease-logic", "ground-tools-logic", "person-pose-logic"])
    assert.doesNotMatch(fs.readFileSync(new URL("../src/" + name + ".mjs", import.meta.url), "utf8"), /from "three|document\.|window\./, name);
});

// ---- the time of a visit
test("a visit takes as long as it really does, most of it beside the aircraft", () => {
  const T = name => TIMES[name].value, whole = {fuelling: T("fuelArrive") + T("fuelWork") + T("fuelLeave"), catering: T("cateringArrive") + 4 * T("cateringTrolley") + T("cateringLeave"),
    loadForward: T("cargoArrive") + 62 * 5.5 + T("cargoLeave"), loadAft: T("cargoArrive") + 82 * 5.5 + T("cargoLeave"), boarding: 144 * 5 + T("lastSeatingAndCount")};
  for (const [id, seconds] of Object.entries(whole)) { const s = ready(id); requestService(s, id); const took = run(s, gone(id)); assert.ok(took >= seconds && took < seconds + (id === "boarding" ? 75 : 45), // the first one has to walk there
    id + " took " + took); }
});
test("the countdown of a visit is known from the start, runs with the time and ends at zero", () => {
  for (const {id} of SERVICES) if (id !== "power") {
    const s = ready(id); requestService(s, id); advance(s, STEP); const row = () => runningProcedures(s).find(one => one.id === id);
    let last = row().left, share = 0, seconds = 0; const first = last;
    while (row()) {
      const {left, share: now} = row(); assert.ok(left <= last + STEP, `${id} ${last} → ${left}`); assert.ok(now >= share - .02 && now <= 1); last = left; share = now;
      advance(s, STEP); seconds += STEP; assert.ok(seconds < 1200);
    }
    assert.ok(last < 3, id + " ended with " + last + " s left"); assert.ok(Math.abs(first - seconds) < 8, `${id} promised ${first}, took ${seconds}`);
  }
});
test("the vehicles drive and people walk through a whole visit at their usual pace, as the picture shows it", () => {
  const spot = {}, before = new Map();
  for (const service of SERVICES) if (service.id !== "clearance" && service.id !== "boarding") { // the passengers: passengers.test.mjs
    const s = ready(), shown = createShown(), ids = vehiclesOf(service.id), people = CREW.flatMap((m, i) => m.service === service.id ? [i] : []); before.clear();
    if (service.id === "power") s.externalPower = false;
    requestService(s, service.id); let moving = 0, resting = 0;
    for (let t = 0; t < 1200 && s.ground.services[service.id]; t += STEP) {
      advance(s, STEP); shown.set(s); let any = false;
      for (let frame = 0; frame < 5; frame++) {
        shown.advance(.05);
        const go = (key, at, limit) => { const was = before.get(key); if (was) { const v = Math.hypot(at.x - was[0], at.z - was[1]) / .05; assert.ok(v < limit, `${key} ${v.toFixed(1)} m/s`); any ||= v > .05; } before.set(key, [at.x, at.z]); };
        for (const id of ids) go(id, placeVehicle(id, shown.state.ground.services[service.id], spot), 7 * 1.3);
        for (const i of people) { placePerson(i, shown.state, 0, spot); if (!spot.visible) before.delete(CREW[i].id); else go(CREW[i].id, spot, (POSES[spot.a] === "sit" ? 7 : 1.7) * 1.3); } // the picture may catch up a little; whoever sits is driven
      }
      if (any) moving += STEP; else resting += STEP;
    }
    assert.ok(moving > 5, service.id + " moves for " + moving + " s"); if (!service.stays) assert.ok(resting > 30, resting + " s"); // people are at work now, not only the vehicles
  }
});
test("the road is only taken while a vehicle drives, and never by two of one zone", () => {
  const s = ready(), ids = ["fuelling", "catering", "loadForward"], zone = ids.map(serviceById); for (const id of ids) requestService(s, id);
  let seconds = 0, together = 0;
  while (ids.some(id => s.ground.services[id])) {
    advance(s, STEP); seconds += STEP; assert.ok(seconds < 1300);
    const driving = zone.filter(service => onItsWay(service, s.ground.services[service.id])); assert.ok(driving.length <= 1, driving.map(({id}) => id).join());
    if (ids.filter(id => s.ground.services[id]?.phase === "arriving").length > 1) together++;
  }
  assert.ok(together > 0, "one is connected while the next drives up"); assert.ok(seconds < 700, "all of it in " + seconds + " s");
});
test("whoever is sent away before anything is connected goes at once, without packing", () => {
  const s = ready(); requestService(s, "fuelling"); pass(s, 5); requestService(s, "fuelling"); assert.ok(run(s, gone("fuelling")) < 45, "it drives up in 18 s and turns round");
  requestService(s, "fuelling"); pass(s, 60); requestService(s, "fuelling"); assert.ok(run(s, gone("fuelling")) < 32, "back to the vehicle and away");
  s.externalPower = false; requestService(s, "power"); run(s, gone("power")); requestService(s, "power"); pass(s, 3); requestService(s, "power"); assert.ok(run(s, gone("power")) < 30); assert.equal(s.externalConnected, false);
});
test("seen from outside only what drives slows fast time down", () => {
  const s = ready(); requestService(s, "fuelling"); pass(s, 5); const why = () => parkedLimits(s, {running: [1], outside: true}).map(limit => limit.why);
  assert.deepEqual(why(), ["vehicles"]); pass(s, 60); assert.deepEqual(why(), []);
});

// ---- geometry
function corners(p, [length, width], inset = 0) {
  const c = Math.cos(p.heading * RAD), s = Math.sin(p.heading * RAD), l = length / 2 - inset, w = width / 2 - inset;
  return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([x, z]) => [p.x + x * c - z * s, p.z + x * s + z * c]);
}
function footprint(p, [length, width]) {
  const c = Math.cos(p.heading * RAD), s = Math.sin(p.heading * RAD), out = [];
  for (let i = 0; i <= 20; i++) for (let k = 0; k <= 8; k++) { const x = (i / 20 - .5) * length, z = (k / 8 - .5) * width; out.push([p.x + x * c - z * s, p.z + x * s + z * c]); }
  return out;
}
/** Do two convex outlines overlap? Separating axes. */
function overlap(a, b) {
  for (const [p, q] of [[a, b], [b, a]]) for (let i = 0; i < p.length; i++) {
    const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length], nx = z1 - z0, nz = x0 - x1, along = r => r.map(([x, z]) => x * nx + z * nz);
    const A = along(p), B = along(q);
    if (Math.max(...A) <= Math.min(...B) || Math.max(...B) <= Math.min(...A)) return false;
  }
  return true;
}
const PHASES = [["arriving", false], ["active", true], ["leaving", true], ["leaving", false]];
function* visits() {
  for (const service of SERVICES) {
    const ids = vehiclesOf(service.id); if (!ids.length) continue;
    for (const [phase, docked] of PHASES) for (let k = 0; k <= 120; k++) yield {service, ids, stay: {phase, progress: k / 120, next: "", docked}};
  }
}
// The front of a docked vehicle belongs close to the skin; its overhang there (platform, conveyor) is not solid ground equipment.
const REACHES = {stairs: 2.2, catering: 2.2, loaderForward: 2.6, loaderAft: 2.6};
function body(id, p) {
  const [length, width, height] = VEHICLES[id].size, front = REACHES[id] || 0, c = Math.cos(p.heading * RAD), s = Math.sin(p.heading * RAD);
  return {outline: corners({x: p.x - front / 2 * c, z: p.z - front / 2 * s, heading: p.heading}, [length - front, width]), top: APRON_Y + height};
}
test("no vehicle touches the aircraft on its way or at its place", () => {
  const spot = {};
  for (const {ids, stay} of visits()) for (const id of ids) {
    const {outline, top} = body(id, placeVehicle(id, stay, spot));
    for (const [x0, x1, y0, , z0, z1] of AIRCRAFT_BOXES) if (y0 < top) assert.ok(!overlap(outline, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]), `${id} ${stay.phase} ${stay.progress.toFixed(2)} at ${x0},${z0}`);
  }
});
test("vehicles do not touch cones or each other, whatever else is parked at the stand", () => {
  const spot = {}, other = {}, wrong = new Set(), at = {phase: "active", progress: .5, next: "", docked: true};
  for (const {service, ids, stay} of visits()) for (const id of ids) {
    const mine = corners(placeVehicle(id, stay, spot), VEHICLES[id].size, .05), bx = spot.x, bz = spot.z;
    for (const [x, z] of CONES) if (overlap(mine, [[x - .18, z - .18], [x + .18, z - .18], [x + .18, z + .18], [x - .18, z + .18]])) wrong.add(id + " hits the cone at " + x + "," + z);
    for (const o of VEHICLE_IDS) {
      if (o === id || VEHICLES[o].service === service.id && ids.indexOf(o) < ids.indexOf(id)) continue;
      for (const state of VEHICLES[o].service === service.id ? [stay] : [null, at]) {
        placeVehicle(o, state, other);
        if (Math.hypot(other.x - bx, other.z - bz) > 12) continue;
        if (overlap(mine, corners(other, VEHICLES[o].size, .05))) wrong.add(`${id} (${stay.phase} ${stay.progress.toFixed(1)}) hits ${o} ${state ? "working" : "waiting"}`);
      }
    }
  }
  assert.deepEqual([...wrong], []);
});
test("vehicles keep a walking to slow driving pace and move without jumps", () => {
  const a = {}, b = {};
  for (const service of SERVICES) for (const id of vehiclesOf(service.id)) for (const phase of ["arriving", "leaving"]) {
    let fastest = 0; const seconds = service.seconds[phase], n = 1200;
    for (let k = 0; k < n; k++) { placeVehicle(id, {phase, progress: k / n, next: "", docked: true}, a); placeVehicle(id, {phase, progress: (k + 1) / n, next: "", docked: true}, b); fastest = Math.max(fastest, Math.hypot(a.x - b.x, a.z - b.z) / (seconds / n)); }
    assert.ok(fastest < 7, `${id} ${phase} ${fastest.toFixed(1)} m/s`); // 25 km/h
    placeVehicle(id, {phase, progress: phase === "leaving" ? 1 : 0, next: "", docked: true}, a); placeVehicle(id, null, b);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < .01, id + " does not end where it waits");
  }
});
test("paths follow their poses and their headings", () => {
  const p = makePath([[0, 0, 0], [5, 5, 90]]), out = [0, 0, 0];
  p.at(0, out); assert.ok(Math.hypot(...out) < 1e-6); p.at(p.total, out); assert.ok(Math.hypot(out[0] - 5, out[1] - 5) < 1e-6 && Math.abs(out[2] - 90) < 1e-6);
  assert.ok(Math.abs(p.total - Math.PI * 2.5) < .02, "a quarter turn is nearly an arc"); p.at(-2, out); assert.ok(Math.abs(out[0] + 2) < 1e-6);
  assert.equal(travelled(0), 0); assert.equal(travelled(1), 1); assert.ok(Math.abs(travelled(.5) - .5) < 1e-9);
});

// ---- people
const crewState = (services = {}, more = {}) => ({ground: {services, startClearance: false, ...more}, engines: [{phase: "off"}, {phase: "off"}]});
test("nobody stands or walks in a danger area while an engine may turn", () => {
  const p = {};
  for (const services of [{}, {power: {phase: "active", progress: 1, docked: true}}, {stairs: {phase: "active", progress: 1, docked: true}}, {catering: {phase: "active", progress: .5, docked: true}}, {fuelling: {phase: "active", progress: .5, docked: true}}])
    for (let clock = 0; clock < 14; clock += .5) CREW.forEach((m, i) => { placePerson(i, crewState(services), clock, p); if (p.visible) for (const engine of [0, 1]) if (!(services.fuelling && m.id === "fueller")) assert.ok(!inDangerArea(engine, p.x, p.z, .3), m.id + " at " + p.x.toFixed(1) + "," + p.z.toFixed(1)); });
  const start = crewState({}, {startClearance: true}); CREW.forEach((m, i) => { placePerson(i, start, 1, p); for (const engine of [0, 1]) assert.ok(!inDangerArea(engine, p.x, p.z, 1)); });
});
test("people walk at a human pace and never leave their path in one leap", () => {
  const a = {}, b = {};
  CREW.forEach((m, i) => {
    const id = m.service; if (!id) return;
    for (const phase of ["arriving", "leaving"]) for (let k = 0, n = 1200; k < n; k++) {
      const service = serviceById(id), seconds = service.seconds[phase], at = q => crewState({[id]: {phase, progress: q, next: "", docked: true}});
      placePerson(i, at(k / n), 0, a); placePerson(i, at((k + 1) / n), 0, b); if (!a.visible || !b.visible || POSES[a.a] === "sit" || POSES[b.a] === "sit") continue; // he drives
      const v = Math.hypot(a.x - b.x, a.z - b.z) / (seconds / n); if (seconds > 1) assert.ok(v < 1.7, `${m.id} ${phase} ${v.toFixed(1)} m/s`);
    }
  });
});
test("the marshaller shows engine two first, then engine one, but only to a crew that prepares a start at the stand", () => {
  const i = CREW.findIndex(m => m.id === "marshaller"), p = {}, s = crewState({}, {startClearance: true}), name = () => POSES[p.a];
  placePerson(i, s, 1, p); assert.match(name(), /thumb|stand/, "a clear stand is no permission to start"); s.engineMode = 1;
  placePerson(i, s, 1, p); assert.match(name(), /^circle/); s.engines[1].phase = "lit"; placePerson(i, s, 1, p); assert.match(name(), /thumb|stand/, "no signal while an engine starts"); s.engines[1].phase = "idle"; placePerson(i, s, 1, p); assert.match(name(), /^across/);
  s.engines[0].phase = "idle"; placePerson(i, s, 1, p); assert.match(name(), /thumb|stand/);
});
test("once the aircraft is leaving nobody signals a start from the stand: that is the work of the headset person", () => {
  const i = CREW.findIndex(m => m.id === "marshaller"), p = {}, shown = createShown(), s = {...initialState(), engineMode: 1}, seen = stage => {s.departure.stage = stage; s.ground.startClearance = true; shown.set(s); return [s, shown.state].map(state => {placePerson(i, state, 1, p); return /^circle|^across/.test(POSES[p.a]);});};
  assert.deepEqual(seen("parked"), [true, true]); for (const stage of ["coupling", "pushback", "pushed", "afterStart", "taxi"]) assert.deepEqual(seen(stage), [false, false], stage);
});

// ---- assets
const asset = new URL("../public/assets/ground/", import.meta.url), sha256 = b => createHash("sha256").update(b).digest("hex");
const modelJson = async () => {
  const glb = Buffer.from((await unpackGlb(new Uint8Array(fs.readFileSync(new URL("ground.glb", asset))))).buffer);
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
};
test("the assets were built from the present sources and stay inside the budget", () => {
  const json = JSON.parse(fs.readFileSync(new URL("ground.json", asset))), glb = fs.readFileSync(new URL("ground.glb", asset));
  assert.equal(json.draft, undefined); assert.equal(glb.length, json.asset.bytes); assert.equal(sha256(glb), json.asset.sha256);
  assert.equal(sha256(json.sources.map(name => fs.readFileSync(new URL("../" + name, import.meta.url), "utf8")).join("\0")), json.sourceSha256, "run scripts/build-ground.mjs again");
  assert.ok(glb.length < 1e6); assert.ok(json.person.triangles <= 1500); assert.ok(json.atlas.width <= 2048 && json.atlas.height <= 2048);
  assert.equal(json.asset.file, "ground.glb", "src/ground.mjs downloads the file named here");
  assert.match(fs.readFileSync(new URL("NOTICE.txt", asset), "utf8"), /GPL-2\.0-only/);
});
test("every vehicle has its model in the asset, and the aft hold, with more in it, takes longer", async () => {
  const json = await modelJson();
  const {models} = json.nodes.find(n => n.name === "equipment").extras;
  for (const id of VEHICLE_IDS) assert.ok(models[VEHICLES[id].model]?.length, id + ": no model " + VEHICLES[id].model);
  assert.deepEqual([serviceById("loadForward").seconds, serviceById("loadAft").seconds].map(t => [t.arriving, Math.round(t.active), t.leaving]), [[76, 383, 90], [76, 497, 90]]);
});
test("the pose table in the asset belongs to POSES", async () => {
  const json = await modelJson(), extras = json.nodes.find(n => n.name === "person").extras;
  assert.equal(extras.poses, POSES.length); assert.equal(Buffer.from(extras.matrices, "base64").length, extras.poses * extras.bones * 12 * 2);
});
test("an open door or a new vehicle ends the clearance, and a cancelled check never says the area is clear", () => {
  const cleared = initialState();
  requestService(cleared, "clearance");
  pass(cleared, 25);
  assert.equal(cleared.ground.startClearance, true);
  assert.match(requestService(cleared, "clearance"), /已經淨空/);
  operateDoor(cleared, "L1");
  pass(cleared, 1);
  assert.equal(cleared.ground.startClearance, false);

  const waiting = initialState();
  requestService(waiting, "stairs");
  pass(waiting, 25);
  requestService(waiting, "clearance");
  pass(waiting, 1);
  requestService(waiting, "catering");
  assert.equal(waiting.ground.services.clearance, undefined, "it would wait for ever");

  const cancelled = initialState();
  requestService(cancelled, "clearance");
  pass(cancelled, 5);
  requestService(cancelled, "clearance");
  const told = pass(cancelled, 30).join();
  assert.match(told, /已取消/);
  assert.doesNotMatch(told, /已淨空/);
  assert.equal(cancelled.ground.startClearance, false);
});
