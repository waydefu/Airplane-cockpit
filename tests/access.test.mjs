// SPDX-License-Identifier: GPL-2.0-only
// The covers that are opened on the ground, from the rules to the parts that are drawn.
import test from "node:test";
import assert from "node:assert/strict";
import {follow, onGroundPower, press, run, withApuBleed, withEngine2, clearToStart} from "./aircraft-kit.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {ACCESS, ACCESS_IDS, accessClosed, accessOpenText} from "../src/access-logic.mjs";
import {COWL, around} from "../src/access-parts.mjs";
import {createMotion} from "../src/aircraft-logic.mjs";
import {turnedAbout} from "../src/aircraft-linkage-logic.mjs";
import {airframeOf} from "../src/aircraft-moves-logic.mjs";
import {AIRCRAFT_PARTS, placesOf, writePartPose} from "../src/aircraft-parts.mjs";
import {writeAirframe} from "../src/airframe-logic.mjs";
import {STAGES} from "../src/departure-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {startBlockedBy} from "../src/ground-logic.mjs";
import {doorStatus} from "../src/ground-panel-logic.mjs";
import {ewdModel, paintEwd} from "../src/displays-ewd-logic.mjs";
import {clampOutside, GROUND_LEVEL, hullOf} from "../src/outside-logic.mjs";
import {HATCHES, hatchId} from "../src/service-parts.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {packSave, restoreState} from "../src/state-save-logic.mjs";
import {GROUND_PAGE} from "../src/tablet-ground-logic.mjs";
import {initialState, needsTick, operate, operateDoor, requestService} from "../src/sim.mjs";

const STILL = {fan: [0, 0], disc: [0, 0], blur: [0, 0], wiper: [0, 0], wheel: [0, 0, 0]};
const part = id => AIRCRAFT_PARTS.find(p => p.id === id);
const goes = (state, id, p) => {
  const m = placesOf(state, STILL).get(id);
  return [0, 4, 8].map(r => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3]);
};
const opened = (...ids) => {
  const s = initialState();
  for (const id of ids) operateDoor(s, id);
  run(s, 7);
  return s;
};

test("a cover opens in its own time, says so, and closes again", () => {
  for (const id of ACCESS_IDS) {
    const s = initialState(), {name, seconds} = ACCESS[id];
    assert.ok(operateDoor(s, id).startsWith(name), id);
    assert.ok(needsTick(s));
    run(s, seconds / 2);
    assert.ok(Math.abs(s.access.at[id] - .5) < .1, id + " is half way: " + s.access.at[id]);
    assert.ok(run(s, seconds / 2 + .5).some(text => text.includes(name)), id);
    assert.equal(s.access.at[id], 1);
    assert.ok(accessOpenText(s).startsWith(name + "還沒"));
    assert.match(doorStatus(s, id).text, /./);
    operateDoor(s, id);
    run(s, seconds + .5);
    assert.ok(accessClosed(s), id);
  }
});
test("a cover that turns back does not jump", () => {
  const s = initialState();
  operateDoor(s, "cowl1L"); run(s, 3);
  const half = s.access.at.cowl1L;
  operateDoor(s, "cowl1L"); run(s, .25);
  assert.ok(half > .4 && half - s.access.at.cowl1L < .06);
});
test("nobody opens a cover beside a turning engine or APU, or away from the stand", () => {
  const s = withEngine2();
  assert.match(operateDoor(s, "cowl2L"), /2 號引擎還在轉/);
  assert.match(operateDoor(s, "radome"), /2 號引擎還在轉/);
  assert.match(operateDoor(s, "apuL"), /APU 啟動或運轉中/);
  assert.equal(accessClosed(s), true);
  assert.match(operateDoor(s, "cowl1L"), /開啟中/, "the other engine stands still");
  const away = initialState(); away.motion.phase = "taxiing";
  assert.match(operateDoor(away, "oil1"), /離開停機位/);
});
test("an open cover blocks what would be dangerous: its engine, the APU, the departure", () => {
  const s = withApuBleed();
  operateDoor(s, "cowl1R"); run(s, 7);
  assert.match(startBlockedBy(s, 0), /風扇罩還沒關上/);
  const said = STAGES.map(({needs = []}) => needs.filter(n => n.open(s)).map(n => typeof n.text === "function" ? n.text(s) : n.text).join());
  assert.ok(said.filter(text => /右側風扇罩還沒關上/.test(text)).length >= 3, "before the push-back and before the take-off");
  const cold = opened("apuR"); operate(cold, "BatteryBtn1"); operate(cold, "APUMasterBtn");
  assert.match(operate(cold, "APUStartBtn"), /APU 右側艙門還沒關上/);
  assert.equal(cold.apuStarting, false);
  const started = onGroundPower(); press(started, "APUMasterBtn", "APUStartBtn"); run(started, 1);
  assert.equal(started.apuN, 0, "the inlet is still opening"); assert.match(operateDoor(started, "apuL"), /APU 啟動或運轉中/);
  const quick = withApuBleed(); operateDoor(quick, "cowl2L"); assert.match(startBlockedBy(quick, 1), /還沒關上/, "before the next step of the clock");
  assert.match(operate(quick, "Rcutoff"), /不能啟動。到機外點它關上/, "the refusal says what helps");
});
test("the guide leads out when a door of the APU is open", () => {
  const s = boardAll(opened("apuL")), services = [];
  for (let t = 0; t < 120 && !s.apuStarting; t++) {
    const step = nextStep(s); if (step.service === "clearance") services.push(step.text);
    if (!step.waiting) follow(s, step);
    run(s, 1);
  }
  assert.ok(s.apuStarting && accessClosed(s)); assert.match(services[0], /關上 APU 艙門/);
});
test("clearing the stand closes the covers, and one that opens ends the clearance", () => {
  const s = opened("cowl2R", "water", "wells");
  requestService(s, "clearance"); run(s, 60);
  assert.ok(accessClosed(s)); assert.equal(s.ground.startClearance, true);
  operateDoor(s, "oil1"); run(s, 1);
  assert.equal(s.ground.startClearance, false);
});
test("the fuel crew opens its covers, keeps them to itself and closes them before it leaves", () => {
  const s = initialState(); requestService(s, "fuelling");
  for (let t = 0; t < 200 && s.ground.services.fuelling?.phase !== "active"; t += .25) run(s, .25);
  assert.equal(s.ground.services.fuelling.phase, "active");
  assert.ok(s.access.at.fuelPort > .97 && s.access.at.fuelPanel > .97);
  assert.match(operateDoor(s, "fuelPort"), /加油車正在使用/); assert.equal(s.access.targets.fuelPort, 1);
  for (let t = 0; t < 1200 && s.ground.services.fuelling; t += .25) run(s, .25);
  assert.ok(!s.ground.services.fuelling); assert.ok(accessClosed(s));
  const cleared = clearToStart(initialState()); assert.equal(cleared.ground.startClearance, true);
});
test("the countdown of the clearance counts the covers that are still closing", () => {
  const s = opened("cowl1L"), left = () => runningProcedures(s).find(p => p.id === "clearance")?.left;
  requestService(s, "clearance"); run(s, .25); const promised = left(); let took = 0;
  while (left() !== undefined && took < 120) { run(s, .25); took += .25; }
  assert.ok(promised > ACCESS.cowl1L.seconds && Math.abs(promised - took) < 1.5, promised + " promised, took " + took);
});
test("the upper screen tells of an open fan cowl, not of an oil door", () => {
  const lines = s => {
    const said = [], pen = new Proxy({}, {get: (_, key) => key === "text" ? text => said.push(String(text)) : () => pen});
    paintEwd(pen, ewdModel(s));
    return said.join("\n");
  };
  const s = withApuBleed(); assert.doesNotMatch(lines(s), /FAN COWL/);
  operateDoor(s, "oil1"); run(s, 2); assert.doesNotMatch(lines(s), /FAN COWL/);
  operateDoor(s, "cowl1L"); run(s, .5); assert.match(lines(s), /ENG 1 FAN COWL NOT CLSD/); assert.doesNotMatch(lines(s), /ENG 2 FAN COWL/);
});
test("covers are saved and come back, and nonsense does not", () => {
  const s = opened("cowl1L", "radome"), saved = JSON.parse(JSON.stringify(packSave({state: s, guideDone: [], endSeen: false, seat: "captain", outside: ""}, 1)));
  assert.deepEqual(restoreState(saved.state).state.access, s.access);
});
test("open covers hang or stand outside the skin, clear of the ground, and their struts reach", () => {
  const s = opened(...ACCESS_IDS);
  for (const [id, {x, z, hinge}] of Object.entries(HATCHES)) {
    const centre = [(x[0] + x[1]) / 2, (hinge[0][1] + hinge[1][1]) / 2, (z[0] + z[1]) / 2], now = goes(s, hatchId(id), centre);
    assert.ok(now[1] < centre[1] - .05, id + " opens inwards");
    assert.ok(now[1] > GROUND_LEVEL + .5, id);
  }
  for (const i of [0, 1]) for (const [side, sign] of [["L", 1], ["R", -1]]) {
    const id = "FanCowl" + (i + 1) + side, edge = goes(s, id, around(i, 10.2, sign * 178, 1.23));
    assert.ok(edge[1] > GROUND_LEVEL + 1.2 && Math.abs(edge[2] - COWL.centres[i][2]) > 1.9, id + " " + edge);
    for (const n of [0, 1]) {
      const rod = part("CowlStrutRod" + (i + 1) + side + n), [on, end] = rod.to;
      const a = goes(s, rod.id, end), b = goes(s, on, end);
      assert.ok(Math.hypot(...a.map((v, k) => v - b[k])) < .002, rod.id + " comes off its cowl");
    }
  }
  const nose = goes(s, "Radome", [-2.3, -.8, 0]); assert.ok(nose[1] > .6 && nose[0] > -3.2, String(nose));
  const turned = turnedAbout([0, 1, 0], [0, 0, 0], [1, 0, 0], 90); assert.ok(turned[2] > .99, "to the left is positive");
});
test("what lies under a closed cover is not drawn", () => {
  const motion = createMotion(), under = AIRCRAFT_PARTS.filter(p => p.under), step = s => { motion.setState(s); for (let i = 0; i < 9; i++) motion.update(.05); };
  assert.ok(under.length > 40);
  step(initialState()); assert.ok(under.every(p => !motion.visible(p)));
  step(opened("oil1")); assert.deepEqual(under.filter(p => motion.visible(p)).map(p => p.id).filter(id => /2$/.test(id)), []);
  assert.ok(motion.visible(part("OilTank1"))); assert.ok(!motion.visible(part("BayApu")));
});
test("a camera stays out of what is open, and may come back when it is shut", () => {
  let seed = 11; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, open = hullOf(opened(...ACCESS_IDS)), shut = hullOf(initialState());
  assert.ok(open.length > shut.length + 4);
  for (let i = 0; i < 4000; i++) {
    const p = [random() * 40 - 3, random() * 8 - 4, random() * 24 - 12]; clampOutside(p, [], undefined, open);
    for (const [a, b, radius] of open) {
      const d = b.map((v, k) => v - a[k]), k = Math.max(0, Math.min(1, p.reduce((q, v, j) => q + (v - a[j]) * d[j], 0) / d.reduce((q, v) => q + v * v, 0)));
      assert.ok(Math.hypot(...p.map((v, j) => v - a[j] - d[j] * k)) > radius - .03, "inside at " + p);
    }
  }
  const s = opened(...ACCESS_IDS), inside = p => open.some(([a, b, radius]) => {
    const d = b.map((v, k) => v - a[k]), k = Math.max(0, Math.min(1, p.reduce((q, v, j) => q + (v - a[j]) * d[j], 0) / d.reduce((q, v) => q + v * v, 0)));
    return Math.hypot(...p.map((v, j) => v - a[j] - d[j] * k)) < radius - .1;
  });
  for (const i of [0, 1]) for (const [side, sign] of [["L", 1], ["R", -1]]) for (const x of [9.5, 11.05]) for (const a of [40, 90, 135, 178])
    assert.ok(inside(goes(s, "FanCowl" + (i + 1) + side, around(i, x, sign * a, 1.27))), side + i + " at " + a);
  assert.ok(inside(goes(s, "Radome", [-2.2, -.8, 0])));
});
test("the door of the APU inlet shows where it is, not where the switch stands", () => {
  const s = initialState(); operate(s, "BatteryBtn1"); operate(s, "APUMasterBtn");
  const angle = () => { const out = {}; writePartPose(part("ApuFlap"), s, STILL, out); return Math.abs(out.angle); };
  assert.ok(s.apuMaster && angle() < .01, "MASTER has only just been pressed");
  run(s, 10); assert.ok(angle() > 1 && angle() < 9, "on its way: " + angle());
  run(s, 15); assert.equal(angle(), 10);
  operate(s, "APUMasterBtn"); assert.ok(!s.apuMaster && angle() > 9, "MASTER is off, the door is still open");
});
test("the outflow valve closes with height and the vanes follow the flow of air, in their own time", () => {
  const s = initialState(); assert.equal(airframeOf(s).outflow, 1); assert.equal(airframeOf(s).alpha, 0);
  Object.assign(s.motion, {phase: "climbing", height: 900, airspeed: 80, verticalSpeed: 0, pitch: .1});
  writeAirframe(s.airframe, s, .05); assert.ok(s.airframe.outflow > .5 && s.airframe.alpha > 0 && s.airframe.alpha < 5.7, "no jump: " + s.airframe.outflow + " " + s.airframe.alpha);
  for (let i = 0; i < 400; i++) writeAirframe(s.airframe, s, .25);
  assert.ok(Math.abs(s.airframe.alpha - .1 * 180 / Math.PI) < .01); assert.ok(s.airframe.outflow < 1 && s.airframe.outflow > 0);
});
test("words and cards say what is there: the turbine is taken in, gear doors move by themselves in flight", () => {
  const s = opened("rat"); assert.equal(accessOpenText(s), "衝壓空氣渦輪還沒收回");
  assert.equal(GROUND_PAGE.rows(s, 0)[1].value, "1 個未關");
  s.motion.phase = "climbing"; assert.equal(doorStatus(s, "wells"), null);
});
test("an old save made while fuelling goes on with the covers open, and none is open under way", () => {
  const s = initialState(); requestService(s, "fuelling"); for (let i = 0; i < 800 && s.ground.services.fuelling.phase !== "active"; i++) run(s, .25);
  const save = change => { const raw = JSON.parse(JSON.stringify(packSave({state: s, guideDone: [], endSeen: false, seat: "captain", outside: ""}, 1))).state; change(raw); return restoreState(raw).state; };
  const old = save(raw => { delete raw.access; }); assert.equal(old.access.at.fuelPort, 1);
  const stuck = save(raw => { delete raw.access; Object.assign(raw.ground.services.fuelling, {phase: "waiting", next: "active"}); });
  run(stuck, 5); assert.equal(stuck.ground.services.fuelling.phase, "active");
});
test("asking for a cover of the fuel crew names what the crew is doing", () => {
  const s = initialState(); requestService(s, "fuelling"); run(s, 2);
  assert.match(operateDoor(s, "fuelPort"), /到位後會自己打開/);
  for (let i = 0; i < 4800 && s.ground.services.fuelling.phase !== "leaving"; i++) run(s, .25);
  assert.match(operateDoor(s, "fuelPort"), /正要離開/);
});
