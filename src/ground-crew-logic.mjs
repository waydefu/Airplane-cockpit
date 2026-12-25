// SPDX-License-Identifier: GPL-2.0-only
// The ground crew: who is there, where each person stands and what the body does. Pure rules, no three.js.
// Everything follows from the aircraft state; only breathing-like idle movement uses the free-running clock.
// Places are our own arrangement (示意). What the marshaller does is in marshaller-logic.mjs.
import {serviceById} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {BAG_SECONDS} from "./load-logic.mjs";
import {VEHICLES, placeVehicle} from "./ground-layout.mjs";
import {makePath, travelled, within} from "./ground-path-logic.mjs";
import {MARSHALLER, P, POSES, between, engineOffered, hold, idle, signal} from "./marshaller-logic.mjs";

export {POSES, engineOffered};

const STRIDE = 1.44; // metres per walk cycle of eight poses
const RAD = Math.PI / 180;

const person = (id, name, text, details) => ({id, name, text, tint: 0, height: 1, ...details});
// turns: the directions towards the baggage cart and towards the belt.
const handler = (id, service, path, tint, height, turns) =>
  person(id, "裝載員", "把行李從行李車搬上輸送帶；裝載時不會走近引擎進氣口。", {service, path, tint, height, turns, work: "load"});
const driver = (id, vehicle, tint) =>
  person(id, "牽引車駕駛", "駕駛行李牽引車，走劃定的路線並與飛機保持距離。", {
    service: VEHICLES[vehicle].service,
    seat: {vehicle, at: [-0.35, 0.52, 0]},
    tint
  });

/**
 * path: poses [x, z, heading] from the resting to the working place; seat: rides on a vehicle.
 * work: what the person does there. tint 0–3 picks the clothing, height scales the body (1 = 1.74 m).
 */
export const CREW = Object.freeze([
  person("headset", "耳機員", "用有線耳機與駕駛艙通話，確認引擎周圍淨空後才同意啟動。", {
    path: [
      [-3.5, 2.6, -20],
      [1.2, 6.5, 20]
    ],
    work: "inspect"
  }),
  // Beyond the road at the noses, where vehicles drive: x -7.7 to -15.7.
  person("marshaller", "地面指揮員", "站在機長看得到的位置，用手勢告訴機組可以啟動哪一具引擎。", {
    path: [MARSHALLER.place, [-17.1, 3.2, -11]],
    work: "signal",
    wands: true,
    tint: 1,
    height: MARSHALLER.height
  }),
  person("gpuMan", "電源車人員", "接上或拔除機頭下方的外部電源線。", {
    path: [
      [-3.3, -4.5, 120],
      [-1.7, -1.9, 45],
      [-0.22, -0.38, 40]
    ],
    work: "plug",
    tint: 2,
    height: 0.97
  }),
  person("stairsMan", "登機梯人員", "確認登機梯靠妥、護欄關好，才讓人上下。", {
    service: "stairs",
    path: [
      [2.4, 22.4, -60],
      [5.3, 17.8, -88],
      [4.9, 11.3, 250]
    ],
    work: "stand",
    height: 0.96,
    tint: 1
  }),
  handler(
    "handlerForward",
    "loadForward",
    [
      [-6.8, -12.6, 10],
      [0, -10.9, 0],
      [7, -11.9, 180]
    ],
    0,
    1.01,
    [242, 114]
  ),
  person("operatorForward", "裝載機操作員", "控制輸送帶的高度和速度，靠近機身時慢慢對準貨艙門。", {
    service: "loadForward",
    path: [
      [8.4, -22, 100],
      [8.6, -14, 80],
      [7.35, -7.6, 170]
    ],
    work: "operate",
    tint: 3,
    height: 0.98
  }),
  handler(
    "handlerAft",
    "loadAft",
    [
      [27, -23.4, 180],
      [24.6, -17.4, 90],
      [21.9, -10.7, 90]
    ],
    2,
    0.99,
    [272, 135]
  ),
  person("operatorAft", "裝載機操作員", "控制輸送帶的高度和速度，靠近機身時慢慢對準貨艙門。", {
    service: "loadAft",
    path: [
      [24.9, -14.6, 170],
      [23.4, -11, 100],
      [21.9, -7.4, 170]
    ],
    work: "operate",
    tint: 1,
    height: 1.02
  }),
  driver("driverForward", "tractorForward", 0),
  driver("driverAft", "tractorAft", 3),
  person("fueller", "加油員", "接好接地線與油管後才開始加油，並全程看著油量。", {
    service: "fuelling",
    path: [
      [19.6, -25.2, 100],
      [15.6, -14.8, 60],
      [14.6, -10.6, 40]
    ],
    work: "hose",
    tint: 2,
    height: 1.02
  }),
  person("caterer", "空廚人員", "在升降平台上把餐車推進右前門。", {
    service: "catering",
    seat: {vehicle: "catering", at: [2.2, 0, 0.1], platform: true},
    work: "platform",
    tint: 3
  })
]);
const PATHS = new Map(CREW.filter(m => m.path).map(m => [m.id, makePath(m.path)]));

// ---- bags on the belt: one every BAG_SECONDS, so that the handler's hands and the bag meet
export {BAG_SECONDS};
const loadingTime = (service, stay) => phaseSeconds(serviceById(service), stay, "active");
/** How long bags are loaded into the hold of this service; the loader drives up first. */
export const loadingLasts = (service, stay) => loadingTime(service, stay) - serviceById(service).lead;
/** Seconds the crew has been loading, from the state of the visit. */
export const loadingSeconds = (service, stay) =>
  stay?.phase === "active" && stay.docked ? Math.max(0, stay.progress * loadingTime(service, stay) - serviceById(service).lead) : 0;

// ---- what the body does; each writes out.a, out.b (pose numbers) and out.mix (0–1 from a to b)
function sequence(out, t, steps) {
  // steps: [seconds, pose] in rising order; the last pose leads back into the first of the next round
  for (let i = steps.length - 1; i >= 0; i--)
    if (t >= steps[i][0]) {
      const next = steps[i + 1];
      if (next) between(out, steps[i][1], next[1], travelled(within(t, [Math.max(steps[i][0], next[0] - 0.55), next[0]])));
      else hold(out, steps[i][1]);
      return;
    }
}
const LIFT = [
  [0, P.stand],
  [0.7, P.grab],
  [1.3, P.grab],
  [2, P.carry],
  [2.9, P.carry],
  [3.5, P.place],
  [4, P.place],
  [4.7, P.stand]
];
// The handler takes the bag on one side and lays it down on the other.
const liftTurn = t => (t < 1.6 ? 0 : t < 2.8 ? travelled((t - 1.6) / 1.2) : t < 4 ? 1 : 1 - travelled(Math.min(1, t - 4)));

const spot = [0, 0, 0],
  vehicleSpot = {};

function ride(member, stay, out) {
  const {vehicle, at, platform} = member.seat;
  placeVehicle(vehicle, stay, vehicleSpot);
  const c = Math.cos(vehicleSpot.heading * RAD),
    s = Math.sin(vehicleSpot.heading * RAD);
  out.x = vehicleSpot.x + at[0] * c - at[2] * s;
  out.z = vehicleSpot.z + at[0] * s + at[2] * c;
  out.heading = vehicleSpot.heading;
  out.y = at[1];
  if (platform) {
    // stands on the raised platform; before that the caterer sits in the closed cab
    out.visible = !!stay && stay.phase === "active";
    out.y = CATERING_FLOOR;
  } else hold(out, P.sit);
}
export const CATERING_FLOOR = 3.38; // metres above the apron: sill of door 1, Aircraft Characteristics

/** Share of the way from the resting to the working place. */
function wayTo(member, stay) {
  if (!stay) return 0;
  if (stay.phase === "arriving") return travelled(within(stay.progress, [0.25, 1]));
  if (stay.phase === "leaving") return 1 - travelled(within(stay.progress, [0.1, 0.9]));
  return stay.next === "arriving" ? 0 : 1;
}
const WORK = {
  load(out, stay, clock, index) {
    const {service, turns: [toCart, toBelt]} = CREW[index],
      t = loadingSeconds(service, stay);
    if (!t || t > loadingLasts(service, stay) - BAG_SECONDS) {
      idle(out, clock, index);
      return;
    }
    const beat = t % BAG_SECONDS;
    sequence(out, beat, LIFT);
    out.heading = toCart + (toBelt - toCart) * liftTurn(beat);
  },
  operate(out, stay, clock, index) {
    idle(out, clock, index, P.operate, P.look);
  },
  hose(out, stay, clock, index) {
    idle(out, clock, index, P.hold, P.look);
  },
  stand(out, stay, clock, index) {
    idle(out, clock, index);
  },
  platform(out, stay, clock, index) {
    idle(out, clock, index, P.carry, P.stand);
  },
  inspect(out) {
    hold(out, P.look);
  },
  plug(out) {
    hold(out, P.reach);
  },
  signal() {}
};

/**
 * Writes what person `index` does into out = {x, y, z, heading, visible, a, b, mix}.
 * `clock` is a free-running time in seconds; stop it for "reduced motion". `power` is the visit of the power service.
 */
export function placePerson(index, s, clock, out) {
  const member = CREW[index],
    services = s.ground.services;
  out.visible = true;
  out.y = 0;
  hold(out, P.stand);
  const stay = services[member.service];
  if (member.seat) {
    ride(member, stay, out);
    if (member.seat.platform && out.visible) WORK.platform(out, stay, clock, index);
    return out;
  }
  const path = PATHS.get(member.id);
  let way = 0;
  if (member.work === "plug") {
    // Walks to the plug and back within the one phase.
    const power = services.power;
    if (power && (power.phase === "arriving" || power.phase === "leaving")) way = plugWay(power.progress);
  } else if (member.work === "inspect") {
    const clearance = services.clearance;
    if (clearance?.phase === "arriving") way = plugWay(clearance.progress);
  } else way = wayTo(member, stay);
  path.at(path.total * way, spot);
  out.x = spot[0];
  out.z = spot[1];
  out.heading = spot[2];
  if (way > 0 && way < 1) walk(out, member, path.total * way, stay || services[member.work === "plug" ? "power" : "clearance"], index);
  else if (way === 1) WORK[member.work](out, stay, clock, index);
  else rest(out, member, s, clock, index);
  return out;
}
/** There in the first part, at work in the middle, back at the end. */
export const plugWay = p => (p < 0.4 ? travelled(p / 0.4) : p < 0.6 ? 1 : 1 - travelled((p - 0.6) / 0.4));

const walkCycle = (distance, height) => (distance / (STRIDE * height)) * 8;
/** The body of somebody of this height who has walked `distance` metres. */
export function walkPose(out, distance, height) {
  const cycle = walkCycle(distance, height),
    step = Math.floor(cycle);
  between(out, P.walk0 + (step % 8), P.walk0 + ((step + 1) % 8), cycle - step);
}
function walk(out, member, distance, stay) {
  const back =
    (stay.phase === "leaving" && member.work !== "plug") || ((member.work === "plug" || member.work === "inspect") && stay.progress > 0.5);
  walkPose(out, distance, member.height);
  const cycle = walkCycle(distance, member.height),
    step = Math.floor(cycle),
    f = cycle - step;
  if (back) {
    out.heading += 180;
    between(out, P.walk0 + ((8 - (step % 8)) % 8), P.walk0 + ((15 - (step % 8)) % 8), f);
  }
}

function rest(out, member, s, clock, index) {
  if (member.work === "signal") {
    signal(out, s, clock, index);
  } else if (member.work === "inspect") {
    // Speaks to the cockpit while the crew prepares a start.
    if (s.ground.startClearance || s.ground.services.clearance) hold(out, P.talk);
    else idle(out, clock, index, P.stand, P.talk);
  } else idle(out, clock, index);
}
