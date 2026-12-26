// SPDX-License-Identifier: GPL-2.0-only
// Where everything stands around the parked aircraft, and which areas are dangerous. Pure data and geometry, no three.js.
// World metres: +x aft, +y up, +z left. The apron is y = -4. x = distance from the nose - 2.33.
//
// Positions of doors and service points: Airbus A320 Aircraft Characteristics (document in docs/REFERENCES.zh-TW.md).
// Vehicle sizes, waiting places, ways and people's places are our own arrangement of its open-stand layout: 示意.
//
// Before the nose a service road crosses, from x = -7.7 to -15.7 (ROADS.nose in airport-logic.mjs), and other vehicles drive there
// (traffic-logic.mjs). So all that waits for its turn stands on this side of it, and only the tractor beyond it: before the
// push-back it comes across to the nose wheel. Nothing stops on the road. tests/traffic.test.mjs checks that.
import {STAND} from "./environment-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {timed} from "./ground-time-logic.mjs";
import {makePath, travelled, within} from "./ground-path-logic.mjs";

export const APRON_Y = STAND.groundY;
const RAD = Math.PI / 180;

// ---- danger areas at ground idle, LEAP-1A: Airbus Aircraft Characteristics figure 6-3-1-991-013.
// Lip of the inlet, end of the primary nozzle, axis and outer edge of the cowl; the model has the same places.
export const ENGINE = Object.freeze({inletX: 8.81, nozzleX: 13.28, z: 5.75, outerZ: 7.05});
export const DANGER = Object.freeze({intakeRadius: 2.9, intakeAft: 1, exhaustLength: 38.7, exhaustAngle: 15});

/** Is a point (with `margin` metres around it) in the danger area of engine 0 (left) or 1 (right)? */
export function inDangerArea(engine, x, z, margin = 0) {
  const side = engine ? -z : z; // engine 1 is mirrored
  const dx = x - ENGINE.inletX;
  if (dx <= DANGER.intakeAft + margin && Math.hypot(dx, side - ENGINE.z) <= DANGER.intakeRadius + margin) return true;
  if (side < -margin || x < ENGINE.inletX - margin || x > ENGINE.nozzleX + DANGER.exhaustLength + margin) return false;
  // Nobody between the engines, and nobody in the jet that widens behind the nozzle.
  const outer = ENGINE.outerZ + Math.max(0, x - ENGINE.nozzleX) * Math.tan(DANGER.exhaustAngle * RAD);
  return side <= (x < ENGINE.nozzleX ? ENGINE.outerZ : outer) + margin;
}

// ---- vehicles
// model: its shape in ground.glb, made by scripts/ground/vehicles.mjs. size: length, width, height while driving;
// raisedBy: metres it grows at the aircraft. The vehicle drives along `path`; its last `reach` metres bring it to the aircraft.
// `trail` metres behind the leading unit of a train. Times are windows [from, to] in seconds of the phase; they belong to what the
// crew does then, see ground-duties-logic.mjs:
//   drive (to `reach` metres before the end), raise (platform or conveyor), dock (the last metres, slowly), bridge (of the catering truck).
// A train goes home by driving on; everything else drives back out the way it came, guided by its crew.
const LOADER = [8.2, 1.9, 1.9],
  CART = [2.9, 1.5, 1.9],
  TRACTOR = [2.9, 1.4, 1.9];
const loader = (service, path) => ({
  service,
  model: "loader",
  size: LOADER,
  raisedBy: 1,
  path,
  reach: 2.6,
  arriving: {drive: [0, 10.5], raise: [44, 58]},
  active: {dock: [1, 8.5]}, // once the cargo door is open
  leaving: {dock: [25.5, 32], raise: [38, 50], drive: [80, 90]}
});
// A train drives one closed loop: from its waiting place to the stop beside the loader and on, back to where it began.
// `before`: the piece of the loop that leads to the waiting place; the carts stand on it while the train waits.
const train = (service, before, into, out) => ({
  service,
  path: [...before, ...into, ...out, ...before],
  homeAfter: before.length - 1,
  stopAfter: before.length + into.length - 1,
  reach: 0,
  arriving: {drive: [5.7, 19]},
  leaving: {drive: [71, 89]}
});
const FORWARD_TRAIN = train(
  "loadForward",
  [
    [-1.9, -28.8, 180],
    [-6.5, -24.2, 90],
    [-6.5, -19.6, 90]
  ],
  [
    [-1.8, -13.6, 8],
    [2.2, -12.4, 0],
    [6.4, -16.6, 270],
    [6.4, -17.4, 270]
  ],
  [
    [6.4, -23, 270],
    [0.6, -28.8, 180]
  ]
);
const AFT_TRAIN = train(
  "loadAft",
  [
    [42, -21.6, 180],
    [32, -21.6, 180]
  ],
  [
    [25.2, -21.4, 180],
    [20.7, -16.9, 90],
    [25.2, -12.5, 0],
    [28.6, -12.5, 0]
  ],
  [
    [41, -12.5, 0],
    [45.5, -17, 270]
  ]
);

export const VEHICLES = Object.freeze({
  // name and text are shown when someone points at it
  stairs: {
    name: "登機梯",
    text: "上段樓梯沿著斜面滑出，讓平台對齊機門門檻。靠向機門前側的護欄較短，因為機門往前開。",
    service: "stairs",
    model: "stairs",
    size: [8.6, 2.3, 4.6],
    reach: 1.6,
    path: [
      [-3.2, 21.4, 0],
      [2.68, 13, -90],
      [2.68, 6.32, -90]
    ],
    arriving: {drive: [0, 19], raise: [22, 34], dock: [36, 43]}, // it stops for a moment before the last metres
    leaving: {dock: [41, 47], raise: [48, 60], drive: [67, 90]}
  },
  catering: {
    name: "空廚車",
    text: "剪式升降架把整個車廂抬到機門高度，前方的踏板再伸到門檻。",
    service: "catering",
    model: "catering",
    size: [8.4, 2.5, 3.9],
    raisedBy: 2.3,
    reach: 1.6,
    path: [
      [-3.3, -33.5, 0],
      [2.68, -25.5, 90],
      [2.68, -6.45, 90]
    ],
    arriving: {drive: [0, 15], dock: [17, 23], raise: [50, 78], bridge: [84, 91]},
    leaving: {bridge: [10, 16], raise: [18, 44], dock: [62, 67], drive: [69, 90]}
  },
  loaderForward: {
    name: "輸送帶裝載機",
    text: "輸送帶抬到貨艙門檻的高度，行李一件一件送進貨艙。",
    ...loader("loadForward", [
      [13.6, -29.4, 180],
      [5.84, -20, 90],
      [5.84, -5.2, 90]
    ])
  },
  loaderAft: {
    name: "輸送帶裝載機",
    text: "輸送帶抬到貨艙門檻的高度，行李一件一件送進貨艙。",
    ...loader("loadAft", [
      // outside the way of the right wing, which passes here in the push-back, and beyond the baggage train
      [33.4, -25.4, 180],
      [30.5, -25.4, 180],
      [26.2, -22.6, 135],
      [20.36, -13, 90],
      [20.36, -5.2, 90]
    ])
  },
  tractorForward: {name: "行李牽引車", text: "拖著行李車隊在停機坪上行駛。", ...FORWARD_TRAIN, model: "tractor", size: TRACTOR, trail: 0},
  cartForward: {name: "行李車", text: "有遮雨簾的拖車，裝著要上機的行李。", ...FORWARD_TRAIN, model: "cart", size: CART, trail: 3.3},
  tractorAft: {name: "行李牽引車", text: "拖著行李車隊在停機坪上行駛。", ...AFT_TRAIN, model: "tractor", size: TRACTOR, trail: 0},
  cartAft1: {name: "行李車", text: "有遮雨簾的拖車，裝著要上機的行李。", ...AFT_TRAIN, model: "cart", size: CART, trail: 3.3},
  cartAft2: {name: "行李車", text: "有遮雨簾的拖車，裝著要上機的行李。", ...AFT_TRAIN, model: "cart", size: CART, trail: 6.6},
  fuelTruck: {
    name: "加油車",
    text: "裝載 Jet A-1 航空燃油，經由軟管接到右機翼下的加油口。",
    service: "fuelling",
    model: "fuelTruck",
    size: [8.4, 2.5, 3.1],
    reach: 0,
    path: [
      [23.6, -26.2, 135],
      [11.4, -14, 135]
    ],
    arriving: {drive: [0, 18]},
    leaving: {drive: [130, 150]}
  },
  // Always there and never moving.
  gpu: {
    name: "外部電源車",
    text: "供應 115 V、400 Hz 交流電，讓飛機不必開 APU 也有電。",
    model: "gpu",
    size: [3.4, 1.7, 1.9],
    path: [
      [-5.6, -4.7, 200],
      [-5.7, -4.72, 200]
    ]
  },
  tug: {
    name: "航機拖車",
    text: "用拖桿接上前起落架，把飛機推離停機位。按「開始後推」後才會開過來。",
    model: "tug",
    size: [7.4, 2.8, 2.2],
    path: [
      [-19.86, -8.4, 90],
      [-19.86, -8.3, 90]
    ]
  }
});
export const VEHICLE_IDS = Object.freeze(Object.keys(VEHICLES));

const PATHS = new Map(VEHICLE_IDS.map(id => [id, makePath(VEHICLES[id].path)]));
/** Metres of a train's loop before its waiting place. */
const HOMES = new Map(
  VEHICLE_IDS.map(id => [id, VEHICLES[id].stopAfter ? makePath(VEHICLES[id].path.slice(0, VEHICLES[id].homeAfter + 1)).total : 0])
);
const STOPS = new Map(
  VEHICLE_IDS.map(id => {
    const {path, stopAfter, reach = 0} = VEHICLES[id];
    return [id, stopAfter ? makePath(path.slice(0, stopAfter + 1)).total : PATHS.get(id).total - reach];
  })
);

const spot = [0, 0, 0];
/** The share of a window that has gone by; it begins and ends slowly. */
const share = (stay, window) => (window ? travelled(within(stay.seconds, window)) : 0);
/** What one vehicle does now: writes {x, z, heading, raise, docked, bridge: 0-1, moving} and returns it; no allocation. */
export function placeVehicle(id, visit, out, eased = is => is) {
  const vehicle = VEHICLES[id],
    stay = visit && vehicle.service && timed(serviceById(vehicle.service), visit),
    path = PATHS.get(id),
    stop = STOPS.get(id),
    home = HOMES.get(id),
    finish = vehicle.stopAfter ? path.total : home;
  let distance = home,
    raise = 0,
    dock = 0,
    bridge = 0,
    moving = false;
  const phase = stay ? stay.phase : "",
    times = vehicle[phase];
  if (phase === "arriving") {
    distance = home + (stop - home) * share(stay, times.drive);
    raise = share(stay, times.raise);
    dock = share(stay, times.dock);
    bridge = share(stay, times.bridge);
    moving = stay.seconds > times.drive[0] && stay.seconds < times.drive[1];
  } else if (phase === "active" || (phase === "waiting" && stay.next !== "arriving")) {
    distance = stop;
    // Sent away before anything was connected: nothing is lifted. A loader drives up only when the cargo door is open.
    raise = bridge = stay.docked || stay.next === "active" ? 1 : 0;
    dock = !vehicle.active ? raise : !stay.docked ? 0 : phase === "active" ? share(stay, vehicle.active.dock) : 1;
  } else if (phase === "leaving") {
    distance = stop + (finish - stop) * share(stay, times.drive);
    if (stay.docked) {
      raise = 1 - share(stay, times.raise);
      dock = 1 - share(stay, times.dock);
      bridge = 1 - share(stay, times.bridge);
    }
    moving = stay.seconds > times.drive[0] && stay.seconds < times.drive[1];
  }
  dock = eased(dock);
  path.at(distance + (vehicle.reach || 0) * dock - (vehicle.trail || 0), spot);
  out.x = spot[0];
  out.z = spot[1];
  out.heading = spot[2];
  out.raise = raise;
  out.docked = dock;
  out.bridge = bridge;
  out.moving = moving;
  return out;
}
export const vehiclesOf = service => VEHICLE_IDS.filter(id => VEHICLES[id].service === service);

// ---- things that never move
/** Wheel chocks: in front of and behind each tyre pair. Wheel centres from the model. */
export const CHOCKS = Object.freeze(
  [
    [2.74, 0, 0.4, 0.46],
    [15.38, 3.8, 0.59, 1.34],
    [15.38, -3.8, 0.59, 1.34]
  ].flatMap(([x, z, r, width]) =>
    [
      [x - r, z, width, 1],
      [x + r, z, width, -1]
    ].map(([cx, cz, w, facing]) => Object.freeze({x: cx, z: cz, width: w, facing}))
  )
);
/** Cones mark the outline that vehicles must keep clear of. */
export const CONES = Object.freeze(
  [
    [-4.6, 0],
    [9, 9.1],
    [9, -9.1],
    [18.9, 18.7],
    [18.9, -18.7],
    [36.4, 0],
    [33.4, 7.4],
    [33.4, -7.4]
  ].map(Object.freeze)
);
/** Cones in a danger area: the crew takes them away before an engine may start. */
export const CONES_TAKEN_AWAY = Object.freeze(CONES.filter(([x, z]) => inDangerArea(0, x, z) || inDangerArea(1, x, z)));

// ---- outline of the aircraft for the collision test: boxes [x0, x1, y0, y1, z0, z1] in world metres, from the GPL model
export const AIRCRAFT_BOXES = Object.freeze([
  [-2.33, -0.4, -1.9, 0.5, -0.9, 0.9],
  [-0.4, 1.2, -2.3, 1.4, -1.6, 1.6],
  [1.2, 27, -2.0, 2, -1.98, 1.98],
  [27, 35.3, -1.2, 2.2, -1.5, 1.5],
  [1.8, 3.5, -4, -2, -0.5, 0.5],
  ...[1, -1].flatMap(s => {
    const box = (x0, x1, y0, y1, a, b) => [x0, x1, y0, y1, Math.min(s * a, s * b), Math.max(s * a, s * b)];
    return [
      box(8.8, 14.4, -3.5, -1, 4.45, 7.08),
      box(14.75, 16, -4, -1.5, 3.05, 4.5), // engine, main gear
      box(10.4, 17.4, -1.7, -0.5, 1.9, 4.2),
      box(12.4, 17.6, -1.2, 0, 4.2, 8),
      box(14.4, 18.8, -0.8, 0.3, 8, 12.2),
      box(16.6, 20.6, -0.5, 0.7, 12.2, 16.4),
      box(18.6, 21.6, -0.1, 2.6, 16.4, 17.95),
      box(29.4, 34.2, 0.3, 1.8, 0, 6.3)
    ];
  })
]);
