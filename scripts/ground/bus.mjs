// SPDX-License-Identifier: GPL-2.0-only
// The bus that takes passengers over the apron, inside and out: doors that open, seats, poles, the driver, lamps, what is on the roof.
// Walls and windows are in bus-shell.mjs. Two meshes: what is solid, and the panes. Parts are moved by src/bus.mjs.
import {createMesh} from "./mesh.mjs";
import {LAMP, beacon, dark, steel, steering} from "./vehicle-kit.mjs";
import {BUS_SHAPE, LOOK, WALL, patch, shell} from "./bus-shell.mjs";

const L = BUS_SHAPE.length / 2, W = BUS_SHAPE.width / 2, {floor: FLOOR, doors: DOORS, half: HALF, sill: STEP, head: HEAD, axles: AXLES} = BUS_SHAPE;
/** Lamp numbers beyond those of the other vehicles. inside: everything that the light in the bus falls on, and no sun; tubes: that light itself; side: amber marks. */
export const BUS_LAMP = Object.freeze({...LAMP, inside: 5, tubes: 6, side: 7});
/** Numbers of the moving parts: the body, the axles, then for the left side and the right one each door with its rear and its front leaf. */
export const BUS_PARTS = Object.freeze(["body", "axle1", "axle2", ...["L", "R"].flatMap(side => DOORS.flatMap((_, i) => ["A", "B"].map(leaf => "leaf" + side + i + leaf)))]);

const lit = style => ({...style, lamp: BUS_LAMP.inside});
const IN = {
  floor: lit({colour: [.2, .25, .31], rough: .8}), wall: lit({colour: [.62, .65, .67], rough: .7}), kick: lit({colour: [.26, .3, .35], rough: .8}), pillar: lit({colour: [.2, .21, .23], rough: .6}),
  ceiling: lit({colour: [.74, .75, .75], rough: .8}), pole: lit({colour: [.86, .7, .16], rough: .35}), bar: lit({colour: [.66, .68, .7], rough: .3}), seat: lit({rough: .8, colour: [.75, .95, 1.25].map(v => Math.min(1, v))}),
  cloth: lit({colour: [.8, .84, .16], rough: .9}), skin: lit({colour: [.76, .57, .44], rough: .6}), hair: lit({colour: [.07, .06, .06], rough: .8}), strap: lit({colour: [.9, .9, .88], rough: .6})
};
const plain = style => ({...style, bevel: 0}), bar = {caps: false, sides: 5};
/** A picture of the sheet or a plain colour on a wall. end: [x or z] that faces out: "front", "back", "left", "right". */
function sign(m, face, [a0, a1], [y0, y1], region, style) {
  const at = {front: a => [L + .006, 0, -a], back: a => [-L - .006, 0, a], right: a => [a, 0, W + .006], left: a => [-a, 0, -W - .006]}[face];
  m.plate([[a0, y0], [a1, y0], [a1, y1], [a0, y1]].map(([a, y]) => {const [x, , z] = at(a); return [x, y, z];}), region, style);
}

function inside(m) {
  const cab = 4.45, back = -L + WALL, x0 = back, x1 = L - .62, wall = W - WALL;
  patch(m, [[x0, FLOOR, -wall], [x1, FLOOR, -wall], [x1, FLOOR, wall], [x0, FLOOR, wall]], [0, 1, 0], IN.floor);
  patch(m, [[x0, 2.6, -wall], [x1 - .1, 2.6, -wall], [x1 - .1, 2.6, wall], [x0, 2.6, wall]], [0, -1, 0], IN.ceiling);
  for (const z of [-.62, .62]) patch(m, [[-6.3, 2.592, z - .07], [4.1, 2.592, z - .07], [4.1, 2.592, z + .07], [-6.3, 2.592, z + .07]], [0, -1, 0], {colour: [1, 1, 1], rough: .5, lamp: BUS_LAMP.tubes});
  const gaps = [x0, ...[...DOORS].reverse().flatMap(x => [x - HALF, x + HALF]), 5.9];
  for (const s of [-1, 1]) {
    const face = (a, b, y0, y1, style, z = wall) => patch(m, [[a, y0, s * z], [b, y0, s * z], [b, y1, s * z], [a, y1, s * z]], [0, 0, -s], style);
    face(x0, x1, HEAD - .08, 2.6, IN.ceiling);
    for (let i = 0; i < gaps.length; i += 2) {
      face(gaps[i], gaps[i + 1], FLOOR, .62, IN.kick, wall - .03);
      face(gaps[i], gaps[i + 1], .62, 1.28, IN.wall);
      // The posts between the panes and beside the doors.
      const posts = i === 0 ? [[gaps[0], gaps[1]]] : [[gaps[i], gaps[i] + .1], [gaps[i + 1] - .1, gaps[i + 1]], ...i === 6 ? [[3, 3.14], [4.38, 4.64]] : []];
      for (const [a, b] of posts) face(a, b, 1.28, HEAD - .08, IN.pillar);
      if (i && i < 6) m.tube([[gaps[i] + .15, 1.12, s * (wall - .09)], [gaps[i + 1] - .15, 1.12, s * (wall - .09)]], .016, {...IN.bar, ...bar});
    }
    for (const x of DOORS) {
      // The frame of the opening, and a yellow edge where one steps down.
      for (const [e, n] of [[-HALF, 1], [HALF, -1]]) patch(m, [[x + e, STEP, s * W], [x + e, HEAD, s * W], [x + e, HEAD, s * wall], [x + e, STEP, s * wall]], [n, 0, 0], LOOK.rubber);
      patch(m, [[x - HALF, HEAD, s * W], [x + HALF, HEAD, s * W], [x + HALF, HEAD, s * wall], [x - HALF, HEAD, s * wall]], [0, -1, 0], LOOK.rubber);
      patch(m, [[x - HALF, STEP, s * W], [x + HALF, STEP, s * W], [x + HALF, FLOOR + .004, s * (wall - .06)], [x - HALF, FLOOR + .004, s * (wall - .06)]], [0, 1, 0], {colour: [.9, .7, .1], rough: .7});
      for (const e of [-HALF - .08, HALF + .08]) m.tube([[x + e, FLOOR, s * (wall - .1)], [x + e, 2.6, s * (wall - .1)]], .024, {...IN.pole, ...bar});
    }
    // The housings of the wheels, open towards the arch.
    for (const [x, r] of AXLES) m.box([x - r - .16, x + r + .16], [FLOOR, 2 * r + .14], s > 0 ? [W - .66, wall] : [-wall, -W + .66], {...plain(IN.wall), faces: {[s > 0 ? "right" : "left"]: false, bottom: false}});
    m.tube([[-5.8, 2.12, s * .5], [3.2, 2.12, s * .5]], .017, {...IN.bar, ...bar});
    for (let k = 0; k < 9; k++) m.box([-5.4 + k * 1.02, -5.27 + k * 1.02], [1.9, 2.1], [s * .5 - .008, s * .5 + .008], plain(IN.strap));
    for (const x of [-4, -.8, 2.4]) m.tube([[x, FLOOR, s * .5], [x, 2.6, s * .5]], .02, {...IN.pole, ...bar});
  }
  // Seats: a bench at the back, two on each side at the front; the box over the engine, and the low wall behind the driver.
  const seat = (x, z, turn) => {
    const [dx, dz] = turn ? [.22, .2] : [.21, .22];
    m.box([x - dx, x + dx], [.68, .78], [z - dz, z + dz], {...plain(IN.seat), faces: {all: "seat"}}).box([x - dx, x - dx + .09], [.78, 1.28], [z - dz, z + dz], {...plain(IN.seat), faces: {all: "seat"}});
  };
  for (let k = 0; k < 6; k++) seat(-L + .36, -1.14 + k * .456);
  m.box([-L + .1, -L + .55], [FLOOR, .68], [-1.38, 1.38], plain(IN.kick)).box([3.68, cab], [FLOOR, 1.12], [-wall, wall], plain(IN.wall)).box([cab - .06, cab], [1.12, 1.45], [-wall, wall], plain(IN.pillar));
  // Where the driver sits, on the left.
  m.box([cab, 6.35], [FLOOR, .62], [-wall + .02, wall - .02], plain(IN.kick)).box([6.02, 6.62], [.62, 1.16], [-1.2, 1.2], plain(IN.pillar));
  m.box([5.02, 5.5], [.86, .98], [-1, -.52], plain(IN.pillar)).box([4.94, 5.06], [.98, 1.72], [-1, -.52], plain(IN.pillar));
  steering(m, 5.98, 1.32, -.76);
  m.tube([[5.2, 1, -.76], [5.18, 1.3, -.76], [5.2, 1.52, -.76]], [.17, .2, .13], {...IN.cloth, sides: 7}).tube([[5.21, 1.52, -.76], [5.22, 1.6, -.76]], .055, {...IN.skin, ...bar})
    .tube([[5.24, 1.6, -.76], [5.25, 1.7, -.76], [5.23, 1.8, -.76]], [.075, .1, .07], {...IN.skin, sides: 7}).tube([[5.2, 1.72, -.76], [5.2, 1.83, -.76]], [.108, .07], {...IN.hair, sides: 7})
    .tube([[5.28, .98, -.85], [5.72, .94, -.88]], .075, {...IN.hair, ...bar}).tube([[5.28, .98, -.67], [5.72, .94, -.64]], .075, {...IN.hair, ...bar});
  for (const s of [-1, 1]) m.tube([[5.2, 1.45, -.76 + s * .2], [5.42, 1.2, -.76 + s * .25], [5.86, 1.34, -.76 + s * .16]], [.055, .05, .035], {...IN.cloth, ...bar});
}

function outside(m) {
  // On the roof: air conditioning, hatches, aerial and the amber lamp.
  const unit = {...LOOK.white, bevel: .06};
  m.box([-4.7, -1.5], [2.88, 3.08], [-.82, .82], {...unit, faces: {top: "louver"}}).box([4.35, 5.5], [2.88, 3.04], [-.62, .62], {...unit, faces: {top: "louver"}});
  for (const x of [-5.7, 1.2]) m.box([x - .4, x + .4], [2.89, 2.94], [-.36, .36], {...LOOK.seam, bevel: .015});
  beacon(m, 5.86, 2.88, .4);
  m.tube([[5.75, 2.88, -.7], [5.5, 3.1, -.72]], .008, {...dark, ...bar});
  // Front: lamps in dark housings, air intake, wipers, mirrors on long arms.
  for (const s of [-1, 1]) {
    m.box([L - .06, L + .004], [.5, .76], s > 0 ? [.6, 1.06] : [-1.06, -.6], {...LOOK.black, bevel: .02});
    const y = [.55, .71];
    sign(m, "front", s > 0 ? [-.8, -.64] : [.64, .8], y, "lampClear", {rough: .12, lamp: BUS_LAMP.head});
    sign(m, "front", s > 0 ? [-.98, -.83] : [.83, .98], y, "lampClear", {rough: .12, lamp: BUS_LAMP.head});
    m.tube([[L - .3, 2.5, s * 1.32], [L + .12, 2.52, s * 1.5], [L + .22, 2.28, s * 1.58]], .028, {...LOOK.rubber, sides: 6}).box([L + .14, L + .24], [1.82, 2.3], s > 0 ? [1.46, 1.7] : [-1.7, -1.46], {...LOOK.rubber, bevel: .035});
    m.plate((s > 0 ? [[1.68, 0], [1.48, 0], [1.48, 1], [1.68, 1]] : [[-1.48, 0], [-1.68, 0], [-1.68, 1], [-1.48, 1]]).map(([z, up]) => [L + .137, up ? 2.26 : 1.86, z]).reverse(), "glass", {rough: .05, metal: .6, colour: [1, 1, 1]});
    m.tube([[L - .02, 1.15, s * .18], [L - .16, 1.5, s * .55], [L - .27, 1.82, s * .86]], .013, {...LOOK.rubber, ...bar});
  }
  for (const s of [-1, 1]) {
    sign(m, "front", s > 0 ? [-1.05, -.6] : [.6, 1.05], [.79, .83], "lampAmber", {rough: .25, lamp: BUS_LAMP.side});
    sign(m, "front", s > 0 ? [-.86, -.74] : [.74, .86], [.29, .37], "lampClear", {rough: .2});
  }
  sign(m, "front", [-.95, .95], [.43, .442], "paint", LOOK.seam); sign(m, "front", [-.56, .56], [.855, .875], "paint", {colour: [.7, .71, .72], rough: .25, metal: .8});
  sign(m, "front", [-.56, .56], [.5, .84], "louver", {colour: [.32, .33, .34], rough: .6}); sign(m, "front", [-.26, .26], [.27, .4], "plate", {rough: .4});
  // Back: lamps one above the other, plate, a flap, reflectors.
  for (const s of [-1, 1]) {
    const z = s > 0 ? [1.08, 1.3] : [-1.3, -1.08];
    [["lampRed", BUS_LAMP.tail], ["lampRed", BUS_LAMP.tail], ["lampAmber", BUS_LAMP.side]].forEach(([region, lamp], k) => sign(m, "back", z, [.5 + k * .16, .64 + k * .16], region, {rough: .2, lamp}));
    sign(m, "back", s > 0 ? [.55, 1.02] : [-1.02, -.55], [.47, .53], "reflector", {rough: .3});
  }
  sign(m, "back", [-.26, .26], [.62, .78], "plate", {rough: .4}); sign(m, "back", [-.75, .75], [.26, .4], "hazard", {rough: .6});
  const edge = (face, a, b, y0, y1, t = .012) => {for (const [p, q] of [[[a, b], [y0, y0 + t]], [[a, b], [y1 - t, y1]], [[a, a + t], [y0, y1]], [[b - t, b], [y0, y1]]]) sign(m, face, p, q, "paint", LOOK.seam);};
  for (const face of ["left", "right"]) {
    const x = v => face === "right" ? v : -v, span = (a, b) => face === "right" ? [a, b] : [-b, -a];
    edge(face, ...span(4.52, 5.84), .44, 1.2); sign(m, face, span(4.62, 4.8), [1.03, 1.07], "paint", dark);                      // the driver's door
    edge(face, ...span(3.78, 4.3), .5, .86);                                                                                     // a flap beside the engine
    for (const at of [-6.55, -4.75 + .2, -1.56 + .72, 1.9, 4.2]) sign(m, face, [x(at) - .06, x(at) + .06], [.66, .71], "lampAmber", {rough: .25, lamp: BUS_LAMP.side});
    for (const at of [-1.2, -.5, 1.75, 6.1]) sign(m, face, [x(at) - .16, x(at) + .16], [.45, .51], "reflector", {rough: .3});
  }
}

/** One leaf of a door, shut. It turns inwards into the bus, along the side of the opening, see leafAt() in src/bus-logic.mjs. */
function leaf(m, glass, name, x0, x1, s) {
  m.part(name); glass.part(name);
  const z = s * (W - .012), back = s * (W - .046), wide = .055, panel = .66, top = HEAD - .012, low = STEP + .012;
  const both = (a, b, y0, y1, outer, inner, into = m) => {
    patch(into, [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], [0, 0, s], outer);
    patch(into, [[a, y0, back], [b, y0, back], [b, y1, back], [a, y1, back]], [0, 0, -s], inner);
  };
  both(x0, x0 + wide, low, top, LOOK.rubber, IN.pillar); both(x1 - wide, x1, low, top, LOOK.rubber, IN.pillar);
  both(x0 + wide, x1 - wide, top - wide, top, LOOK.rubber, IN.pillar); both(x0 + wide, x1 - wide, low, panel, LOOK.white, IN.wall); both(x0 + wide, x1 - wide, panel, panel + .03, LOOK.rubber, IN.pillar);
  both(x0 + wide, x1 - wide, panel + .03, top - wide, LOOK.black, LOOK.black, glass);
  for (const [x, n] of [[x0, -1], [x1, 1]]) patch(m, [[x, low, z], [x, top, z], [x, top, back], [x, low, back]], [n, 0, 0], LOOK.rubber);
  m.tube([[x0 + .09, 1.12, back - s * .05], [x1 - .09, 1.12, back - s * .05]], .015, {...IN.pole, ...bar});
}

/** {solid, panes}: meshes of mesh.mjs. */
export function busModel() {
  const m = createMesh(), glass = createMesh();
  shell(m, glass); inside(m); outside(m);
  AXLES.forEach(([x, r], i) => m.axle("axle" + (i + 1), x, r, .3, BUS_SHAPE.width - .1, {sides: 20}));
  for (const [side, s] of [["L", -1], ["R", 1]]) DOORS.forEach((x, i) => {
    leaf(m, glass, "leaf" + side + i + "A", x - HALF + .004, x - .003, s); leaf(m, glass, "leaf" + side + i + "B", x + .003, x + HALF - .004, s);
  });
  return {solid: m, panes: glass};
}
