// SPDX-License-Identifier: GPL-2.0-only
// The crew at work: everything in the right order, in time with the vehicles and the doors, nobody leaps, and nobody stands about for minutes.
import test from "node:test";
import assert from "node:assert/strict";
import {advance, initialState, requestService} from "../src/sim.mjs";
import {CARRIERS, LAST_BAGS, bagsOf, carry, inHands, loadingSeconds, onBelt} from "../src/bag-work-logic.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {CHOCKED, DUTIES} from "../src/ground-duties-logic.mjs";
import {createEase, createShare} from "../src/ground-ease-logic.mjs";
import {LIT_APRON, lampsOf} from "../src/ground-lamps-logic.mjs";
import {VEHICLES, VEHICLE_IDS, inDangerArea, placeVehicle, vehiclesOf} from "../src/ground-layout.mjs";
import {SERVICES, serviceById} from "../src/ground-services.mjs";
import {createShown} from "../src/ground-shown-logic.mjs";
import {phaseSeconds} from "../src/ground-time-logic.mjs";
import {curtainOpen, gone, isChocked, ladderAt, linesAt, plugAt} from "../src/ground-tools-logic.mjs";
import {BAG_SECONDS} from "../src/load-logic.mjs";
import {POSES} from "../src/person-pose-logic.mjs";

const RAD = Math.PI / 180, ALL = ["stairs", "loadForward", "loadAft", "fuelling", "catering"];
const stay = (service, phase, seconds, more = {}) => ({phase, seconds, progress: seconds / phaseSeconds(serviceById(service), {phase}), next: "", docked: phase !== "arriving", ...more});
const crewState = services => ({ground: {services, startClearance: false}, engines: [{phase: "off"}, {phase: "off"}]});
const mark = (who, phase, name) => DUTIES[who][phase].marks[name];

test("a duty fits into its phase, and whoever has a vehicle sits in it when it drives", () => {
  for (const {id, service, seat} of CREW) if (service && DUTIES[id]) {
    const {seconds, way} = serviceById(service), {arriving, leaving} = DUTIES[id];
    for (const [phase, one] of [["arriving", arriving], ["leaving", leaving]]) if (one) for (const [name, at] of Object.entries(one.marks)) assert.ok(at >= 0 && at <= seconds[phase], `${id} ${phase} ${name} ${at}`);
    if (!seat) continue;
    const p = {};
    for (const [phase, [from, to]] of Object.entries(way)) for (let t = from; t < to; t += .5) {
      // The loader waits for the door before it drives up to the aircraft; the tractors stop first.
      placePerson(CREW.findIndex(m => m.id === id), crewState({[service]: stay(service, phase, t)}), 0, p);
      assert.ok(!p.visible || POSES[p.a] === "sit", `${id} is on foot while his vehicle drives, ${phase} ${t}`);
    }
  }
});
test("the doors and covers open when a hand is on them", () => {
  for (const [who, service] of [["stairsMan", "stairs"], ["handlerForward", "loadForward"], ["handlerAft", "loadAft"], ["fueller", "fuelling"], ["caterer", "catering"]])
    assert.ok(Math.abs(mark(who, "arriving", "opens") - serviceById(service).opensAt) < 3.5, `${who} ${mark(who, "arriving", "opens")} ${serviceById(service).opensAt}`);
  for (const [who, service] of [["handlerForward", "loadForward"], ["handlerAft", "loadAft"]]) assert.ok(Math.abs(mark(who, "leaving", "shuts") - serviceById(service).shutsAt) < 3.5, who);
  const off = serviceById("fuelling").shutsAt - mark("fueller", "leaving", "hoseOff"); assert.ok(off > 0 && off < 3, "the covers shut once the hose is off, while he is still up there");
});
test("the cargo door begins to open within a minute of the call", () => {
  for (const [id, door] of [["loadForward", "cargoFwd"], ["loadAft", "cargoAft"]]) {
    const s = initialState(); s.externalPower = true; requestService(s, id); let t = 0; while (!(s.doors[door] > .02)) {advance(s, .25); t += .25; assert.ok(t < 60, id);}
    assert.ok(s.ground.services[id].phase === "arriving", "while they get ready, not after it");
  }
});
test("first the chocks, then the work; the chocks go last", () => {
  assert.ok(CHOCKED.stairs.put[1] < mark("stairsMan", "arriving", "opens")); assert.ok(CHOCKED.fuelTruck.put[1] < mark("fueller", "arriving", "wireOn"));
  const {arriving: IN, leaving: OUT} = DUTIES.fueller;
  assert.ok(IN.marks.wireOn < IN.marks.ladderSet && IN.marks.ladderSet < IN.marks.hoseOn, "bonding wire before the hose"); assert.ok(OUT.marks.hoseOff < OUT.marks.wireOff && OUT.marks.wireOff < CHOCKED.fuelTruck.away, "and off after it");
  for (const id of Object.keys(CHOCKED)) {
    const {service} = VEHICLES[id], {seconds, way} = serviceById(service);
    assert.ok(CHOCKED[id].away < way.leaving[0], id + " drives off without chocks");
    for (const [phase, whole] of [["arriving", seconds.arriving], ["active", 100], ["leaving", seconds.leaving]]) for (let t = 0; t < whole; t += .25) {
      const now = stay(service, phase, t), then = stay(service, phase, t + .25); if (!isChocked(id, now) || !isChocked(id, then)) continue;
      const a = {...placeVehicle(id, now, {})}, b = placeVehicle(id, then, {}); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6, `${id} rolls over its chocks, ${phase} ${t}`);
    }
  }
});
test("the things in their hands: hose, wire, ladder and plug come out and go back, each once", () => {
  const course = (service, what) => {
    const seen = [];
    for (const phase of ["arriving", "active", "leaving"]) for (let t = 0, whole = phaseSeconds(serviceById(service), {phase}); t <= whole; t += .25) {const now = what(stay(service, phase, t, {docked: phase === "leaving" || phase === "active"})); if (seen.at(-1) !== now) seen.push(now);}
    return seen;
  };
  assert.deepEqual(course("fuelling", now => linesAt(now, {}).wire), ["", "carried", "on", "carried", ""]); assert.deepEqual(course("fuelling", now => linesAt(now, {}).hose), ["", "carried", "on", "carried", "back", ""]);
  assert.deepEqual(course("fuelling", ladderAt), ["stowed", "carried", "used", "carried", "stowed"]); assert.deepEqual(course("power", plugAt), ["", "carried", "on", "carried", ""]);
  for (const id of ["cartForward", "cartAft1", "cartAft2"]) {const open = course(VEHICLES[id].service, now => Math.round(curtainOpen(id, now))); assert.deepEqual(open, [0, 1, 0], id);}
  assert.equal(gone(undefined, "arriving", 0), false); assert.equal(gone({phase: "leaving", docked: false, seconds: 50}, "arriving", 0), false, "nothing was connected");
});
test("bags are carried one by one, in time with the number on board", () => {
  for (const service of Object.keys(CARRIERS)) {
    const {lead} = serviceById(service), whole = phaseSeconds(serviceById(service), {phase: "active"}), now = seconds => loadingSeconds(service, stay(service, "active", seconds));
    assert.equal(now(lead - 1), 0); assert.ok(Math.abs(now(whole) / BAG_SECONDS - bagsOf(service, stay(service, "active", 0))) < 1); assert.equal(loadingSeconds(service, stay(service, "leaving", LAST_BAGS + 1)), 0);
    assert.ok(inHands < onBelt(service) && onBelt(service) < BAG_SECONDS * CARRIERS[service].length, "he is back at the cart before his next one");
    // Two carriers never walk through each other.
    const a = {}, b = {}, [first, second] = CARRIERS[service]; if (!second) continue;
    for (let t = lead - 3; t < whole + LAST_BAGS; t += .1) {
      const s = crewState({[service]: t < whole ? stay(service, "active", t) : stay(service, "leaving", t - whole)}); placePerson(CREW.findIndex(m => m.id === first), s, 0, a); placePerson(CREW.findIndex(m => m.id === second), s, 0, b);
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .5, `${first} and ${second} at ${t.toFixed(1)}: ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)}`);
    }
  }
});
test("whoever carries is back where the next round begins when it begins", () => {
  for (const [service, crew] of Object.entries(CARRIERS)) crew.forEach((who, i) => {
    const round = crew.length * BAG_SECONDS, at = seconds => {const out = {}; assert.ok(carry(service, who, i * BAG_SECONDS + seconds, 40, 1.75, out)); return out;}, ends = at(round * 3 - 1e-9), begins = at(round * 3 + 1e-9);
    assert.ok(Math.hypot(ends.x - begins.x, ends.z - begins.z) < 1e-7, `${who}: ${Math.hypot(ends.x - begins.x, ends.z - begins.z)} m`);
  });
});
test("over a whole turnaround nobody leaps, spins, walks through a vehicle or stands about", () => {
  const s = initialState(); s.externalPower = true; advance(s, .25); const shown = createShown(); for (const id of ALL) requestService(s, id);
  const last = CREW.map(() => null), still = CREW.map(() => 0), longest = CREW.map(() => 0), out = {}, spot = {}, through = new Set(), STEP = .1; let t = 0;
  for (; t < 900 && ALL.some(id => id !== "stairs" && s.ground.services[id]); t += STEP) {
    advance(s, STEP); shown.set(s); shown.advance(STEP);
    CREW.forEach(({id, service}, i) => {
      placePerson(i, shown.state, t, out); const was = last[i], where = `${id} at ${t.toFixed(1)}, ${POSES[out.a]}`, sits = POSES[out.a] === "sit";
      for (const value of [out.x, out.y, out.z, out.heading, out.mix]) assert.ok(Number.isFinite(value), where); assert.ok(POSES[out.a] && POSES[out.b], where);
      if (was?.visible && out.visible) {
        assert.ok(Math.hypot(out.x - was.x, out.y - was.y, out.z - was.z) < (sits ? 1 : .3), where + " leaps");
        const turned = Math.abs(((out.heading - was.heading) % 360 + 540) % 360 - 180); assert.ok(turned < 40, `${where} turns ${turned.toFixed(0)}°`);
        const idles = Math.hypot(out.x - was.x, out.z - was.z) < .005 && out.a === was.a && out.b === was.b && ["stand", "shift", "look"].includes(POSES[out.a]) && out.mix === was.mix;
        still[i] = idles && s.ground.services[service] ? still[i] + STEP : 0; longest[i] = Math.max(longest[i], still[i]);
      }
      last[i] = {...out};
      if (out.visible && !sits && out.y < .1 && Math.round(t / STEP) % 5 === 0) for (const vehicle of VEHICLE_IDS) {
        const {service: owner, size: [length, width]} = VEHICLES[vehicle], p = placeVehicle(vehicle, owner && shown.state.ground.services[owner], spot);
        const c = Math.cos(p.heading * RAD), k = Math.sin(p.heading * RAD), x = out.x - p.x, z = out.z - p.z;
        // A hand at its panel, a foot under its overhang: only the inner part of the outline counts.
        if (Math.abs(x * c + z * k) < length / 2 - .5 && Math.abs(z * c - x * k) < width / 2 - .25) through.add(`${id} in ${vehicle}, ${shown.state.ground.services[service]?.phase} ${shown.state.ground.services[service]?.seconds.toFixed(0)}`);
      }
    });
  }
  assert.deepEqual([...through], []);
  assert.ok(t > 400 && t < 800, "all of it in " + t.toFixed(0) + " s");
  CREW.forEach(({id}, i) => assert.ok(longest[i] < 25, `${id} stands still for ${longest[i].toFixed(0)} s`));
});
test("nobody whose service does not hold an engine back works in the danger area", () => {
  const out = {};
  for (const {id, blocks, stops, seconds} of SERVICES) if (!stops && id !== "clearance") for (const phase of ["arriving", "active", "leaving"]) for (let t = 0; t < Math.min(120, seconds[phase]); t += .5)
    CREW.forEach((m, i) => {if (m.service !== id) return; placePerson(i, crewState({[id]: stay(id, phase, t)}), t, out); if (out.visible && POSES[out.a] !== "sit") for (const engine of [0, 1]) if (!blocks.includes(engine)) assert.ok(!inDangerArea(engine, out.x, out.z), `${m.id} ${phase} ${t}`);});
});
test("lights: head and tail lights on the road, the beacon while something moves, work lamps while the crew works", () => {
  const out = {}, moves = {driven: true, back: false, lifting: false}, rests = {driven: false, back: false, lifting: false};
  for (const id of vehiclesOf("fuelling")) {
    assert.deepEqual({...lampsOf(id, null, rests, out)}, {head: 0, tail: 0, work: 0, beacon: 0}, "nobody is in it");
    lampsOf(id, stay("fuelling", "arriving", 5), moves, out); assert.deepEqual([out.head, out.tail, out.beacon], [1, 1, 1]);
    lampsOf(id, stay("fuelling", "arriving", 5), {...moves, back: true}, out); assert.ok(out.tail > 1, "brighter when it backs");
    lampsOf(id, stay("fuelling", "active", 50), rests, out); assert.deepEqual([out.head, out.tail, out.work, out.beacon], [0, 0, 1, 0]);
    lampsOf(id, stay("fuelling", "leaving", serviceById("fuelling").way.leaving[0] + 2), moves, out); assert.deepEqual([out.head, out.work], [1, 0]);
  }
  lampsOf("catering", stay("catering", "arriving", 80), {...rests, lifting: true}, out); assert.equal(out.beacon, 1, "the box goes up");
});
test("the light on the apron lies before the headlights and where the crew works", () => {
  for (const id of VEHICLE_IDS) for (const {kind, ahead, side, long, wide} of LIT_APRON[id] || []) {
    assert.ok(["head", "work", "beacon"].includes(kind) && long > 1 && wide > 1, id); if (kind === "head") assert.ok(side === 0 && ahead - long > VEHICLES[id].size[0] / 2 - .5, id + ": not below the vehicle");
  }
  // Whoever stands at the reel, at the belt or at the foot of the stairs stands in light.
  const p = {};
  for (const [who, vehicle] of [["stairsMan", "stairs"], ["operatorAft", "loaderAft"], ["fueller", "fuelTruck"]]) {
    const {service} = VEHICLES[vehicle], now = stay(service, "active", 100), v = placeVehicle(vehicle, now, {}), c = Math.cos(v.heading * RAD), s = Math.sin(v.heading * RAD);
    placePerson(CREW.findIndex(m => m.id === who), crewState({[service]: now}), 0, p); const x = p.x - v.x, z = p.z - v.z;
    assert.ok(LIT_APRON[vehicle].some(({kind, ahead, side, long, wide}) => kind === "work" && Math.hypot((x * c + z * s - ahead) / long, (z * c - x * s - side) / wide) < .95), who);
  }
});
test("a visit that is ended in the middle: nothing leaps in the picture", () => {
  const share = createShare(); share.follow(1, .02); const shown = share.follow(0, .02); assert.ok(shown > .95); let now = shown;
  for (let i = 0; i < 400; i++) {const next = share.follow(0, .02); assert.ok(next <= now && now - next < .02); now = next;} assert.equal(now, 0);
  const ease = createEase(1), at = (x, z) => ({x, y: 0, z, heading: 0, visible: true, a: 0, b: 0, mix: 0, arms: -1, armed: 0});
  ease(0, at(0, 0), .02, 1); let before = 0;
  for (let i = 0; i < 400; i++) {const spot = at(8, 0); ease(0, spot, .02, 1); assert.ok(spot.x >= before && spot.x - before < .05, "he walks"); before = spot.x;} assert.ok(Math.abs(before - 8) < 1e-9);
  const still = createEase(1); still(0, at(0, 0), 0, 1); const spot = at(8, 0); still(0, spot, 0, 1); assert.equal(spot.x, 8, "reduced motion: at once");
});
/** A visit that really runs in the simulator until `when`, and the picture of it. */
const until = (s, when, most = 2000) => { for (let i = 0; i < most * 4; i++) { if (when(s)) return i / 4; advance(s, .25); } return -1; };
const onPower = () => { const s = initialState(); s.externalPower = true; advance(s, 3); return s; };
test("the curtains of the carts stay open until the handler pulls them, in the picture too", () => {
  const s = onPower(), shown = createShown(); requestService(s, "loadAft"); until(s, x => x.ground.services.loadAft.phase === "leaving"); shown.set(s);
  const visit = shown.state.ground.services.loadAft; assert.equal(visit.phase, "leaving"); assert.equal(curtainOpen("cartAft1", visit), 1); assert.equal(curtainOpen("cartAft2", visit), 1);
});
test("a hold that is sent away before a bag was taken up loads none, and later no more than were taken up", () => {
  for (const after of [2, 20, 40]) {
    const s = onPower(); requestService(s, "loadAft"); until(s, x => x.ground.services.loadAft.phase === "active"); advance(s, after); requestService(s, "loadAft");
    const visit = s.ground.services.loadAft; assert.equal(visit.phase, "leaving"); assert.equal(loadingSeconds("loadAft", {...visit, seconds: 3}), 0, after);
    assert.ok(until(s, x => !x.ground.services.loadAft) > 0); assert.equal(s.load.aboard.bagsAft, 0); until(s, x => x.doors.cargoAft === 0, 60); assert.equal(s.doors.cargoAft, 0);
  }
  const s = onPower(); requestService(s, "loadAft"); until(s, x => x.ground.services.loadAft.phase === "active"); for (let i = 0; i < 400; i++) advance(s, .25);
  const before = s.ground.services.loadAft.progress * phaseSeconds(serviceById("loadAft"), s.ground.services.loadAft) - serviceById("loadAft").lead; requestService(s, "loadAft");
  const visit = {...s.ground.services.loadAft, seconds: 0}; assert.ok(Math.abs(loadingSeconds("loadAft", visit) - before) < 1e-6); assert.equal(bagsOf("loadAft", visit), Math.ceil(before / BAG_SECONDS));
});
test("a vehicle that is sent away does not leap, and in fast time walking is not taken for a leap", () => {
  const share = createShare(), place = (docked, dt) => placeVehicle("stairs", {...stay("stairs", docked ? "waiting" : "leaving", 0), next: docked ? "active" : "", docked}, {}, dock => share.follow(dock, dt));
  const at = place(true, .03), then = place(false, .03); assert.ok(Math.hypot(at.x - then.x, at.z - then.z) < .05);
  const ease = createEase(1), spot = x => ({x, y: 0, z: 0, heading: 0, visible: true, a: 0, b: 0, mix: 0, arms: -1, armed: 0});
  ease(0, spot(0), 1.6, 1); const walks = spot(1.4 * 1.6); ease(0, walks, 1.6, 1); assert.equal(walks.x, 1.4 * 1.6);
});
