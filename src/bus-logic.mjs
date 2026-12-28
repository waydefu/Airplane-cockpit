// SPDX-License-Identifier: GPL-2.0-only
// The bus that brings the passengers to the aircraft: where it stands, how its doors move and which of its lamps are lit. Pure rules, no three.js.
// Sizes: REFERENCES 20, as modelled in scripts/ground/bus-shell.mjs; place and lamps are our own arrangement, 示意.

/** It waits left of the stand. Middle, length, width, height; heading 0 = facing aft. doors: metres ahead of the middle, those through which people get off. */
export const BUS = Object.freeze({x: 3.05, z: 30, heading: 0, raise: 0, size: Object.freeze([13.9, 3, 3.1]), doors: Object.freeze([.75, -5.55]), floor: .3});
export const BUS_THING = Object.freeze({name: "接駁車", text: "載旅客從航廈到停機位，地板很低，兩側都有寬車門。旅客在登機梯靠妥、機門打開之後才下車。"});

const SIDE = BUS.z - BUS.size[1] / 2, STEP = .32; // m: its side towards the aircraft; the way in which somebody comes down from its floor
/** How high somebody stands who gets off: on the floor of the bus, then on the apron. */
export const floorAt = z => BUS.floor * Math.min(1, Math.max(0, (z - SIDE + STEP) / STEP));

/**
 * Where a point of a door leaf is. along: metres from the edge at the side of the opening, out: metres outwards from the wall, open: 0 to 1, wide: of the leaf.
 * The edge in the middle of the door slides along the wall, the other one goes into the bus: nobody who stands outside is touched. src/bus.mjs has the same in its shader.
 */
export function leafAt(along, out, open, wide) {
  const a = open * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  return {along: along * c - out * s, out: along * s + out * c - wide * s};
}
/** Seconds that the doors take to open or to shut, 示意. */
export const DOOR_SECONDS = 2.2;

/** Lamps in the order of BUS_LAMP in scripts/ground/bus.mjs: head, tail, panels, beacon, the light inside as it falls on things, its tubes, the marks at the sides. */
export const LAMP_COUNT = 7;
/** Writes red, green and blue of each lamp into out, 3 * LAMP_COUNT numbers. dark: 0 by day, 1 at night; drives: on the road; blink: how bright the beacon is now. */
export function busLamps({dark, drives = false, blink = 0}, out) {
  const head = .06 + (drives ? .6 + 1.9 * dark : .25 * dark), tail = .1 + (drives ? .5 : .3) * (.4 + dark), beacon = drives ? blink * (1.2 + 3 * dark) : 0, side = .08 + .9 * dark;
  const rows = [[head, head, head], [tail, .12 * tail, .1 * tail], [0, 0, 0], [3 * beacon, 1.6 * beacon, .3 * beacon],
    [.05 + .95 * dark, .05 + .93 * dark, .05 + .84 * dark], [.15 + 2.4 * dark, .15 + 2.35 * dark, .14 + 2.1 * dark], [side, .62 * side, .2 * side]];
  rows.forEach((row, i) => row.forEach((v, k) => {out[i * 3 + k] = v;}));
  return out;
}
