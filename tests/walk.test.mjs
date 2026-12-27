// SPDX-License-Identifier: GPL-2.0-only
// The walk-round: where it stops, what it says there, and when it is offered.
import test from "node:test";
import assert from "node:assert/strict";
import {ACCESS_IDS, operateAccess} from "../src/access-logic.mjs";
import {createBeginning} from "../src/begin-state-logic.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {CREW, placePerson} from "../src/ground-crew-logic.mjs";
import {placeVehicle, VEHICLE_IDS, VEHICLES} from "../src/ground-layout.mjs";
import {createShown} from "../src/ground-shown-logic.mjs";
import {nextStep} from "../src/guide.mjs";
import {fitPose, GROUND_LEVEL, HULL} from "../src/outside-logic.mjs";
import {BUS, PASSENGERS_SHOWN, placePassenger} from "../src/passenger-logic.mjs";
import {runningProcedures} from "../src/procedures-logic.mjs";
import {adjustFcu, advance, initialState, operate, operateDoor, requestService, selectPosition} from "../src/sim.mjs";
import {isOutside, outsideViews, writeOutsidePose} from "../src/views-outside.mjs";
import {views} from "../src/views.mjs";
import {hasTime} from "../src/waiting.mjs";
import {STOP_COUNT, stopOf, stopText, viewAt} from "../src/walk-logic.mjs";
import {WALK} from "../src/walk-views.mjs";

const SHAPES = [[393, 851], [360, 640], [851, 393], [1280, 800]];
const near = (p, q) => Math.hypot(...p.map((x, i) => x - q[i]));
const toHull = p => Math.min(...HULL.map(([a, b, radius]) => {
  const d = b.map((x, i) => x - a[i]), k = Math.max(0, Math.min(1, p.reduce((s, x, i) => s + (x - a[i]) * d[i], 0) / d.reduce((s, x) => s + x * x, 0)));
  return near(p, a.map((x, i) => x + d[i] * k)) - radius;
}));
const inBox = (p, {place, size, raisedBy = 0}, room) => {
  const h = place.heading * Math.PI / 180, c = Math.cos(h), s = Math.sin(h), x = p[0] - place.x, z = p[2] - place.z;
  return Math.abs(x * c + z * s) < size[0] / 2 + room && Math.abs(z * c - x * s) < size[1] / 2 + room && p[1] < GROUND_LEVEL + size[2] + raisedBy * (place.raise ?? 1) + room;
};
/** A whole preparation, every step of the guide pressed soon; look(s, shown, t) is called twice in every second of it. */
function play(look, seconds = 1700) {
  const s = initialState(), shown = createShown();
  let rest = 5, keep = -1;
  for (let t = 0; t < seconds; t += .5) {
    const step = nextStep(s, keep);
    keep = step?.index ?? -1;
    if (step && !step.waiting && (rest -= .5) <= 0) {
      rest = 6;
      if (step.service) requestService(s, step.service);
      else if (step.id === "alt-sel") adjustFcu(s, "altitude", 1000);
      else if (step.position !== undefined && step.position !== null) selectPosition(s, step.id, step.position);
      else operate(s, step.id);
    }
    advance(s, .5);
    shown.set(s);
    look(s, shown.state, t, step);
  }
  return s;
}
const cameras = SHAPES.flatMap(([w, h]) => WALK.map(view => ({name: view.id + " " + w + "x" + h, view, pose: fitPose(view, w / h, []), aspect: w / h})));

test("every stop is a view of the outside, only the walk leads there, and it comes to rest where it was meant to", () => {
  assert.equal(STOP_COUNT, WALK.length);
  WALK.forEach(({id}, at) => {
    assert.ok(isOutside(id) && !(id in views), id);
    assert.ok(!Object.keys(outsideViews).includes(id), id + " is in the picker");
    assert.equal(stopOf(id), at);
    assert.equal(viewAt(at), id);
    const out = [];
    writeOutsidePose(out, id, 1.6);
    assert.ok(near(out.slice(0, 3), WALK[at].p) < .01, id + ": the camera is moved away");
  });
  assert.equal(stopOf("outFrontLeft"), -1);
});
test("nobody stands in the aircraft, in the ground, or in the way of a vehicle that works or drives", () => {
  for (const {name, view, pose} of cameras) {
    const p = pose.slice(0, 3), distance = near(p, pose.slice(3, 6));
    assert.ok(toHull(p) > .5, name + " is in the aircraft");
    assert.ok(p[1] >= GROUND_LEVEL + .79, name + " is in the ground");
    assert.ok(distance > view.orbit.min && distance < view.orbit.max, name + ": " + distance);
    assert.ok(p[0] > -7.5 || p[0] < -16, name + " is on the service road at the nose, see ground-layout.mjs");
    assert.ok(!inBox(p, {place: BUS, size: BUS.size}, .3), name + " is in the bus");
    for (const id of VEHICLE_IDS) for (const phase of ["arriving", "active", "leaving"]) for (let progress = 0; progress <= 1; progress += .005) {
      const {service, size, raisedBy} = VEHICLES[id];
      if (service) assert.ok(!inBox(p, {place: placeVehicle(id, {phase, progress, docked: phase !== "arriving"}, {}), size, raisedBy}, .4), `${name}: ${id} ${phase} ${progress.toFixed(2)}`);
    }
  }
});
test("nobody of the ground crew and no passenger stands before the camera for long", () => {
  const out = {colours: []}, before = cameras.map(() => 0);
  let looks = 0;
  play((s, shown, t) => {
    looks++;
    const look = () => {
      if (out.visible) cameras.forEach(({pose: p}, i) => {if (Math.hypot(out.x - p[0], out.z - p[2]) < 1) before[i]++;});
    };
    for (let i = 0; i < CREW.length; i++) {placePerson(i, shown, t, out); look();}
    for (let i = 0; i < PASSENGERS_SHOWN; i++) {placePassenger(i, shown, out); look();}
  });
  cameras.forEach(({name}, i) => assert.ok(before[i] / looks < .01, `${name}: somebody is before the camera for ${(before[i] / 2).toFixed(0)} s`));
});

/** What a stop is about: points of the aircraft, see ground-layout.mjs and the tables of the model. */
const SUBJECTS = {
  walkNose: [[-1.6, -.5, .6], [2.7, .4, 1.9]], walkNoseGear: [[2.7, -3.6, 0]], walkForwardHold: [[5.2, -1.3, -1.9]], walkEngine2: [[8.9, -2.3, -5.75], [10.4, -3.3, -5.9]],
  walkRightWing: [[13.6, -.8, -10.4]], walkRightGear: [[15.4, -3.5, -3.8]], walkAftHold: [[21, -1.3, -1.9]], walkTail: [[35, 1.2, 0], [33.5, 4.5, 0]],
  walkLeftGear: [[15.4, -3.5, 3.8]], walkLeftWing: [[17.2, -.4, 10]], walkEngine1: [[8.9, -2.3, 5.75], [10.4, -3.3, 5.9]], walkWhole: [[-2.33, -.4, 0], [34.9, 7.9, 0]]
};
/** What stands right at the door that is looked at, and is named on the card: its box is larger than what is drawn of it. */
const AT_THE_DOOR = {walkNose: "stairs", walkForwardHold: "loaderForward", walkAftHold: "loaderAft"};
/** Where a pose shows a point: [x, y], -1 to 1 inside the picture. */
function seen([ex, ey, ez, tx, ty, tz, fov], aspect, p) {
  const unit = v => v.map(x => x / Math.hypot(...v)), dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const back = unit([ex - tx, ey - ty, ez - tz]), right = unit(cross([0, 1, 0], back)), up = cross(back, right), d = [p[0] - ex, p[1] - ey, p[2] - ez], tan = Math.tan(fov * Math.PI / 360);
  return [dot(d, right) / -dot(d, back) / tan / aspect, dot(d, up) / -dot(d, back) / tan];
}
test("what the captain looks at is in the picture, above the card on a phone, and no vehicle stands before it", () => {
  assert.deepEqual(Object.keys(SUBJECTS), WALK.map(({id}) => id));
  const hides = VEHICLE_IDS.filter(id => VEHICLES[id].service).map(id => {
    const {service, size, raisedBy} = VEHICLES[id];
    return {id, service, box: {place: placeVehicle(id, {phase: "active", progress: .5, docked: true}, {}), size, raisedBy}};
  });
  for (const {name, view: {id}, pose, aspect} of cameras) for (const point of SUBJECTS[id]) {
    const [x, y] = seen(pose, aspect, point);
    assert.ok(Math.abs(x) < 1 && y < 1 && y > (aspect < .5 ? -.32 : -1), `${name}: ${point} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    if (id === "walkWhole") continue; // the stairs belong to that picture
    for (const {id: vehicle, box} of hides) if (vehicle !== AT_THE_DOOR[id]) for (let k = 0; k < .97; k += .01) {
      assert.ok(!inBox(pose.slice(0, 3).map((v, i) => v + (point[i] - v) * k), box, 0), `${name}: ${vehicle} hides ${point}`);
    }
  }
});

const linesAt = (s, id) => Object.fromEntries(stopText(s, stopOf(id)).now.map(({what, how, open}) => [what, open ? how + "!" : how]));
test("each stop says one or two short sentences and what is there now", () => {
  for (let at = 0; at < STOP_COUNT; at++) {
    const {name, looks, now} = stopText(initialState(), at);
    assert.ok(name && looks.length <= 48 && looks.split("。").length <= 4, looks);
    assert.ok(now.length && now.every(({what, how}) => what && how && !/undefined|NaN/.test(what + how)), name);
    assert.doesNotMatch(looks + now.map(({what, how}) => what + how), /發動機|擋輪塊|輪檔|著陸燈/);
  }
});
test("the lines tell what is, not what should be", () => {
  const s = initialState();
  s.externalPower = true;
  assert.deepEqual(linesAt(s, "walkNoseGear"), {鼻輪輪擋: "前後都在", 外部電源線: s.externalConnected ? "接著，正在供電!" : "沒有接"});
  assert.equal(linesAt(s, "walkForwardHold")["前貨艙門"], "關著");
  operateDoor(s, "cargoFwd");
  advance(s, 1);
  assert.equal(linesAt(s, "walkForwardHold")["前貨艙門"], "正在打開!", "halfway it is neither open nor shut");
  advance(s, 120);
  assert.equal(linesAt(s, "walkForwardHold")["前貨艙門"], "開著!");
  assert.equal(linesAt(s, "walkEngine2")["風扇罩與滑油小門"], "都關著");
  operateAccess(s, "cowl2L");
  advance(s, 60);
  assert.match(linesAt(s, "walkEngine2")["風扇罩與滑油小門"], /開著!$/);
  assert.equal(linesAt(s, "walkEngine1")["風扇罩與滑油小門"], "都關著", "the other engine");
  const brake = s.parkingBrake;
  for (const set of [true, false]) {s.parkingBrake = set; assert.equal(linesAt(s, "walkLeftGear")["停留煞車"], set ? "設定著" : "沒有設定");}
  s.parkingBrake = brake;
  s.departure.chocks = false;
  for (const [id, what] of [["walkNoseGear", "鼻輪輪擋"], ["walkLeftGear", "左主輪輪擋"], ["walkRightGear", "右主輪輪擋"], ["walkWhole", "輪擋"]]) assert.equal(linesAt(s, id)[what], "已經拿走");
  assert.equal(linesAt(s, "walkTail").APU, "停著");
  assert.equal(linesAt(s, "walkEngine1")["風扇"], "停著");
});
test("the last stop sums up everything that is still open, also what no other stop shows", () => {
  for (const id of DOOR_IDS) {
    const s = initialState();
    s.doors[id] = s.doorTargets[id] = 1;
    assert.ok(linesAt(s, "walkWhole")["還沒關的門"]?.endsWith("!"), id);
  }
  for (const id of ACCESS_IDS) {
    const s = initialState();
    s.access.at[id] = s.access.targets[id] = 1;
    assert.ok(linesAt(s, "walkWhole")["還沒關的蓋子"]?.endsWith("!"), id);
  }
});
test("during a whole preparation the lines agree with the state, and the walk is offered only while the guide waits for long", () => {
  let offered = 0, looks = 0;
  play((s, shown, t, step) => {
    looks++;
    const wanted = step?.waiting ? step.waits : "", one = runningProcedures(s).find(({id}) => id === wanted);
    const is = hasTime(s, wanted);
    if (is) offered++;
    assert.equal(is, !!one && (one.left === null || one.left >= 60), "at " + t);
    if (t % 10) return;
    const fuel = linesAt(s, "walkRightWing")["加油車"], nose = linesAt(s, "walkNose");
    assert.equal(!!fuel, !!s.ground.services.fuelling, "at " + t);
    assert.equal(nose["左前登機門"]?.startsWith("關著"), s.doors.L1 === 0 && !s.doorTargets.L1, "at " + t);
    assert.equal("還在旁邊" in linesAt(s, "walkWhole"), ["stairs", "boarding", "loadForward", "loadAft", "catering", "fuelling"].some(id => s.ground.services[id]), "at " + t);
  });
  assert.ok(offered / looks > .5, "offered for " + offered / 2 + " s");
  const s = initialState();
  assert.equal(hasTime(s, ""), false, "a button is due");
  requestService(s, "stairs");
  assert.equal(hasTime(s, "fuelling"), false, "that does not run");
});
test("a flight that begins further on is told as it is there, and at the runway the walk is not offered", () => {
  const at = id => {const one = createBeginning(id); assert.ok(one.run()); return one.state;};
  const boarded = at("boarded"), push = at("push"), runway = at("runway");
  assert.deepEqual([linesAt(boarded, "walkNose")["左前登機門"], linesAt(boarded, "walkNose")["登機梯"]], ["開著!", "靠著機門!"]);
  assert.match(stopText(boarded, STOP_COUNT - 1).looks, /還要關好或離開/);
  assert.match(stopText(push, STOP_COUNT - 1).looks, /門和蓋子都關著，車輛都離開了/);
  assert.deepEqual(linesAt(push, "walkNoseGear"), {鼻輪輪擋: "前後都在", 外部電源線: "沒有接"});
  for (const {id} of runningProcedures(runway)) assert.equal(hasTime(runway, id), false, id);
  assert.equal(hasTime(runway, "clearance"), false);
});
