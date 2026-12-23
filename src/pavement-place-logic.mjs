// SPDX-License-Identifier: GPL-2.0-only
// Brings the pavement of pavement-logic.mjs into the scene, ready for the graphics processor, and says which baked ground and
// which baked lamps it takes the place of. Pure rules; pavement.mjs draws it.
import {OUR_STAND} from "./airport-logic.mjs";
import {STAND} from "./environment-logic.mjs";
import {BAKED_GROUND, LONGEST, layoutPavement, pavementMesh} from "./pavement-logic.mjs";
import {sceneYaw, toScene} from "./scene-frame-logic.mjs";

const BLUE = [25, 76, 255, 255], GREEN = [20, 255, 107, 255]; // as scripts/build-terrain.mjs has them
const SIZE = {blue: 1.05, green: .7}, FIXED = 0;
const spot = [0, 0];

/**
 * Whether the baked ground picture was made around the flight deck on our stand. Only then one of its circles may be drawn, see
 * BAKED_GROUND; an older picture has its own taxiways, which nobody has built.
 */
export function bakedGroundFits() {
  const [x, z] = toScene(BAKED_GROUND.u, BAKED_GROUND.v, spot);
  return Math.hypot(x, z) < 1 && Math.abs(sceneYaw(OUR_STAND.heading)) < .01;
}

/** Halves the longest side until none is longer than LONGEST; neighbours halve a side they share at the same point. */
function smallFaces(position, apron, index) {
  const middles = new Map(), out = [], left = [];
  for (let i = index.length - 3; i >= 0; i -= 3) left.push([index[i], index[i + 1], index[i + 2]]);
  const long = (a, b) => Math.hypot(position[3 * a] - position[3 * b], position[3 * a + 2] - position[3 * b + 2]);
  while (left.length) {
    const [a, b, c] = left.pop(), sides = [long(a, b), long(b, c), long(c, a)], most = Math.max(...sides);
    if (most <= LONGEST) {out.push(a, b, c); continue;}
    const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][sides.indexOf(most)], key = Math.min(p, q) + " " + Math.max(p, q);
    let m = middles.get(key);
    if (m === undefined) {
      m = apron.push(apron[p]) - 1;
      for (let k = 0; k < 3; k++) position.push((position[3 * p + k] + position[3 * q + k]) / 2);
      middles.set(key, m);
    }
    left.push([m, q, r], [p, m, r]);
  }
  return Uint16Array.from(out);
}

/**
 * surface {position [x, y, z], apron: 1 for the concrete of the aprons, index}: areas lie over each other at one height, and
 * a corner that two kinds of them share is there twice. paint {position [x, z], line, index}, see pavementMesh().
 */
export function placePavement(layout = layoutPavement()) {
  const {surface, paint, lamps} = pavementMesh(layout), index = Uint16Array.from(surface.index);
  const position = [...surface.position], apron = new Array(position.length / 3).fill(0);
  let k = 0;
  const twins = new Map(), used = new Set();
  // The faces of the areas come first, in this order; then the slope, which has the colour of grass.
  const ranges = layout.areas.map(area => ({concrete: !!area.apron, from: k, to: k += 3 * area.faces.length}));
  for (const {concrete, from, to} of ranges) if (!concrete) for (let i = from; i < to; i++) used.add(index[i]);
  for (let i = k; i < index.length; i++) used.add(index[i]);
  for (const {concrete, from, to} of ranges) if (concrete) for (let i = from; i < to; i++) {
    const old = index[i];
    if (used.has(old) && !twins.has(old)) twins.set(old, position.push(...position.slice(3 * old, 3 * old + 3)) / 3 - 1);
    index[i] = twins.get(old) ?? old;
    apron[index[i]] = 1;
  }
  const faces = smallFaces(position, apron, index);
  for (let i = 0; i < position.length; i += 3) {
    toScene(position[i], position[i + 2], spot);
    position[i] = spot[0]; position[i + 1] += STAND.groundY; position[i + 2] = spot[1];
  }
  const flat = new Float32Array(paint.position.length);
  for (let i = 0; i < flat.length; i += 2) flat.set(toScene(paint.position[i], paint.position[i + 1], spot), i);
  return {
    surface: {position: Float32Array.from(position), apron: Uint8Array.from(apron, x => x * 255), index: faces},
    paint: {position: flat, line: paint.line, index: paint.index}, lamps
  };
}

/** The lamps beside and in the taxiways that the old airport file invents. The ones of the runway stay. */
const invented = (color, info, i) => [BLUE, GREEN].some(lamp => lamp.every((c, k) => k > 2 || Math.abs(c - color[4 * i + k]) < 2)) &&
  (color[4 * i + 2] === BLUE[2] || Math.abs(info[3 * i] - SIZE.green) < .01);
/** The baked lamps without the invented ones, and ours: {position, color, info} as in the airport file. */
export function joinLamps(baked, {position, blue}) {
  const out = {position: [], color: [], info: []};
  for (let i = 0; i < baked.info.length / 3; i++) if (!invented(baked.color, baked.info, i)) {
    out.position.push(...baked.position.slice(3 * i, 3 * i + 3));
    out.color.push(...baked.color.slice(4 * i, 4 * i + 4));
    out.info.push(...baked.info.slice(3 * i, 3 * i + 3));
  }
  for (let i = 0; i < position.length / 3; i++) {
    toScene(position[3 * i], position[3 * i + 2], spot);
    out.position.push(spot[0], STAND.groundY + position[3 * i + 1], spot[1]);
    out.color.push(...(i < blue ? BLUE : GREEN));
    out.info.push(i < blue ? SIZE.blue : SIZE.green, FIXED, 0);
  }
  return {position: Float32Array.from(out.position), color: Uint8Array.from(out.color), info: Float32Array.from(out.info)};
}
