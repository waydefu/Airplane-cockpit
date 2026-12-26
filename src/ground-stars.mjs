// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the ground crew for lamp-stars.mjs: light wands, and the beacons and headlights of the vehicles. Reads where they are
// from the models and follows them the way the vertex shaders do. Pure numbers, no three.js.
import {LAMP_KINDS} from "./ground-lamps-logic.mjs";
import {APRON_Y} from "./ground-layout.mjs";

const ORANGE = [1, .27, .04], AMBER = [1, .5, .08], WHITE = [1, .95, .85];
const ALONG = 5, WAND_LAMP = 4, HEADLIGHT = 0, BEACON = 3; // the wand: its number in the attribute `surface` of the person; the others: kinds of LAMP_KINDS
/** Kind of the lamp with this number in `surface`, -1 for none. */
const kindOf = lamp => lamp ? (lamp - 1) % LAMP_KINDS : -1;

/** The two ends of a stick: the corners farthest from each other, or nearly. corners: [x, y, z] of each. */
function endsOf(corners) {
  const far = from => corners.reduce((best, c) => Math.hypot(...c.map((v, k) => v - from[k])) > Math.hypot(...best.map((v, k) => v - from[k])) ? c : best, from);
  const one = far(corners[0]);
  return [one, far(one)];
}
/** Middle of each group of corners: keyOf(i) names the group of corner i, or null. Returns {key: [x, y, z]} as the shader reads them. */
function middles(position, count, keyOf) {
  const sums = {};
  for (let i = 0; i < count; i++) {
    const key = keyOf(i);
    if (key === null) continue;
    const s = sums[key] ||= {low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9]};
    for (let k = 0; k < 3; k++) {
      const v = position.array[i * position.itemSize + k];
      s.low[k] = Math.min(s.low[k], v); s.high[k] = Math.max(s.high[k], v);
    }
  }
  const unit = position.normalized ? 32767 : 1;
  return Object.fromEntries(Object.entries(sums).map(([key, {low, high}]) => [key, low.map((v, k) => (v + high[k]) / 2 / unit)]));
}

/**
 * A row of stars along both wands of everybody in `crew` who has wands. source: the geometry of the person in ground.glb; poses: numbers of its table, four for each of
 * the three rows of a bone. follow() puts them where the hands are; dark: see darkness() in lamp-stars-logic.mjs. By day the wands are switched off.
 */
export function createWandStars({source, poses, bones, scale, crew}) {
  const {position, _joint: joint, _surface: surface} = source.attributes;
  const sticks = {}, unit = position.normalized ? 32767 : 1;
  for (let i = 0; i < position.count; i++) if (joint.array[i * joint.itemSize + 3] && surface.array[i * surface.itemSize + 2] === WAND_LAMP)
    (sticks[joint.array[i * joint.itemSize]] ||= []).push([0, 1, 2].map(k => position.array[i * position.itemSize + k] / unit * scale));
  // The whole tube shines, so there is a row of lamps along it, close enough to run into one line of light.
  const hands = Object.entries(sticks).flatMap(([bone, corners]) => {
    const [a, b] = endsOf(corners);
    return Array.from({length: ALONG}, (_, i) => ({bone: Number(bone), at: a.map((v, k) => v + (b[k] - v) * (i + .5) / ALONG)}));
  });
  const holders = crew.flatMap((member, i) => member.wands ? hands.map(hand => ({i, hand, height: member.height})) : []);
  const stars = holders.map(() => ({at: [0, 0, 0], to: null, colour: ORANGE, glow: .62, size: .42, rays: 0, lens: .05, level: 0, owner: null})); // the body that holds them does hide them
  const p = [0, 0, 0];
  return {
    stars,
    follow(spots, dark) {
      holders.forEach(({i, hand: {bone, at}, height}, n) => {
        const spot = spots[i], star = stars[n];
        star.level = spot.visible ? dark : 0;
        for (let r = 0; r < 3; r++) {
          const row = pose => {const o = (pose * bones * 3 + bone * 3 + r) * 4; return poses[o] * at[0] + poses[o + 1] * at[1] + poses[o + 2] * at[2] + poses[o + 3];};
          p[r] = (row(spot.a) * (1 - spot.mix) + row(spot.b) * spot.mix) * height;
        }
        const h = spot.heading * Math.PI / 180, c = Math.cos(h), s = Math.sin(h);
        star.at[0] = spot.x + c * p[0] - s * p[2]; star.at[1] = APRON_Y + spot.y + p[1]; star.at[2] = spot.z + s * p[0] + c * p[2];
      });
    }
  };
}

/**
 * Beacons and headlights of the vehicles. geometry, places: of ground-vehicles.mjs, two vectors for each part; lamps: how bright each lamp is, as
 * the material has it. ownerOf(part): the box that carries it, or null where nothing is drawn.
 */
export function createVehicleStars({geometry, places, lamps, scale, ownerOf}) {
  const {position, surface, part} = geometry.attributes;
  const found = middles(position, position.count, i => {
    const lamp = surface.array[i * surface.itemSize + 2];
    if (kindOf(lamp) !== HEADLIGHT && kindOf(lamp) !== BEACON) return null;
    return part.array[i] + "/" + lamp + "/" + (kindOf(lamp) === HEADLIGHT ? Math.sign(position.array[i * position.itemSize + 2]) : 0);
  });
  const list = Object.entries(found).map(([key, at]) => {
    const [part, lamp] = key.split("/").map(Number), front = kindOf(lamp) === HEADLIGHT;
    return {part, lamp: lamp - 1, front, at: at.map(v => v * scale), star: front
      ? {at: [0, 0, 0], to: [1, 0, 0], colour: WHITE, glow: .5, size: .35, rays: .1, lens: .07, level: 0, owner: null}
      : {at: [0, 0, 0], to: null, colour: AMBER, glow: .7, size: .45, rays: .1, lens: .06, level: 0, owner: null}};
  });
  return {
    stars: list.map(({star}) => star),
    follow(dark) {
      for (const {part, lamp, front, at: [x, y, z], star} of list) {
        const o = part * 8, c = Math.cos(places[o + 4]), s = Math.sin(places[o + 4]), h = Math.cos(places[o + 3]), i = Math.sin(places[o + 3]), size = places[o + 5];
        const along = (c * x - s * y) * size, up = (s * x + c * y) * size, side = z * size;
        star.at[0] = places[o] + h * along - i * side; star.at[1] = places[o + 1] + up; star.at[2] = places[o + 2] + i * along + h * side;
        star.owner = ownerOf(part);
        const bright = lamps[lamp];
        star.level = size && star.owner ? Math.min(1, Math.max(bright.x, bright.y, bright.z) * (front ? .6 * dark : .4)) : 0;
        if (front) {star.to[0] = h; star.to[2] = i;}
      }
    }
  };
}
