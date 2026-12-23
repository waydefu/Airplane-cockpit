// SPDX-License-Identifier: GPL-2.0-only
// Builds what stands around the airport and has to be seen from everywhere, also from the runway and after take-off: the
// motorway with its viaducts, two flyovers, two bridges, the ramps of the underpass and the low houses between the fence and
// the motorway. Few faces: from the airport all of it is 250 m away or more. Positions: scripts/surroundings.mjs.
import {APRON, BRIDGES, FLYOVERS, MOTORWAY, QUARTERS, UNDERPASS, distanceTo, mayBuild, valueAt} from "./surroundings.mjs";

const lerp = (a, b, t) => a + (b - a) * t;
const DOWN = -3;                                 // everything reaches below the ground, which is not the same in every layer
const PIERS_EVERY = 100, VIADUCT_PIERS_EVERY = 170;

/** Places along a line [u, v] with their distance from its beginning, no two farther apart than `most`; `also`: further distances. */
function walk(line, most, also = []) {
  let s = 0;
  const at = line.map(([u, v], i) => [u, v, i ? s += Math.hypot(u - line[i - 1][0], v - line[i - 1][1]) : 0]), out = [];
  const place = d => {
    const i = Math.max(1, at.findIndex(p => p[2] >= d - 1e-9)), [a, b] = [at[i - 1], at[i]], t = (d - a[2]) / (b[2] - a[2]);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), d];
  };
  const wanted = [...at.map(p => p[2]), ...also].sort((a, b) => a - b).filter((d, i, all) => !i || d - all[i - 1] > 1e-6);
  wanted.forEach((d, i) => {
    if (i) for (let k = 1, n = Math.ceil((d - wanted[i - 1]) / most); k < n; k++) out.push(place(lerp(wanted[i - 1], d, k / n)));
    out.push(place(d));
  });
  return {places: out, length: s, place};
}

/** mesh: a Mesh of build-terrain.mjs. table(u, v): place in its frame. outside(u, v): not within the fence and clear of it. */
export function buildSurroundings(mesh, {table, outside, random}) {
  /** A band between two lines [a, b, z] of the same length. out: which way it faces. across: which part of its picture. */
  const band = (left, right, region, out, across = [0, 1]) => {
    const n = left.length, faces = [], sum = Array.from({length: n}, () => [0, 0, 0]);
    for (let i = 1; i < n; i++) {
      const [p, q, r] = [left[i - 1], left[i], right[i - 1]], e = q.map((x, k) => x - p[k]), f = r.map((x, k) => x - p[k]);
      let normal = [e[2] * f[1] - e[1] * f[2], e[0] * f[2] - e[2] * f[0], e[1] * f[0] - e[0] * f[1]];
      const l = Math.hypot(...normal) || 1, flip = normal[0] * out[i - 1][0] + normal[1] * out[i - 1][1] + normal[2] * out[i - 1][2] < 0;
      normal = normal.map(x => x / l * (flip ? -1 : 1));faces.push(flip);
      for (const j of [i - 1, i]) sum[j] = sum[j].map((x, k) => x + normal[k]);
    }
    mesh.at(0, 0);
    const id = left.map((p, i) => {
      const l = Math.hypot(...sum[i]) || 1, normal = sum[i].map(x => x / l), v = i % 2;                    // there and back again along the picture
      return [mesh.vert(p, normal, ...mesh.uvOf(region, across[0], v)), mesh.vert(right[i], normal, ...mesh.uvOf(region, across[1], v))];
    });
    faces.forEach((flip, i) => {
      const [[p, r], [q, s]] = [id[i], id[i + 1]];
      if (flip) { mesh.tri(p, r, s); mesh.tri(p, s, q); } else { mesh.tri(p, q, s); mesh.tri(p, s, r); }
    });
  };
  /** A road in the air or on an embankment. places: [u, v, z above the apron]. */
  const roadway = (places, {width, deep, surface, slope = 0, parapet = MOTORWAY.parapet, inner = true}) => {
    const P = places.map(([u, v, z]) => [...table(u, v), z]), n = P.length, half = width / 2;
    const side = P.map((_, i) => {
      const [a, b] = [P[Math.max(0, i - 1)], P[Math.min(n - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
    const line = (off, z) => P.map((p, i) => [p[0] + side[i][0] * (typeof off === "function" ? off(p) : off), p[1] + side[i][1] * (typeof off === "function" ? off(p) : off), typeof z === "function" ? z(p) : p[2] + z]);
    const up = P.map(() => [0, 0, 1]), down = P.map(() => [0, 0, -1]);
    band(line(-half, 0), line(half, 0), surface, up);
    for (const s of [-1, 1]) {
      const away = side.map(d => [d[0] * s, d[1] * s, 0]), back = away.map(d => d.map(x => -x));
      band(line(s * half, parapet), line(s * half, slope ? -.3 : -deep), "fascia", away);
      if (inner) band(line(s * (half - .3), parapet), line(s * (half - .3), 0), "fascia", back, [0, .3]);
      if (slope) band(line(s * half, -.3), line(p => s * (half + slope * (p[2] - DOWN)), () => DOWN), "slope", away.map(d => [d[0], d[1], .5]));
    }
    if (!slope) band(line(-half, -deep), line(half, -deep), "fascia", down, [.9, 1]);
  };
  /** An upright pier: its middle, half its size along and across the road, the direction of the road, and its top. */
  const pier = (u, v, x, y, dir, top) => {
    mesh.at(...table(u, v), dir);
    for (const [p, q] of [[[-x, y], [x, y]], [[x, -y], [-x, -y]], [[x, y], [x, -y]], [[-x, -y], [-x, y]]]) mesh.quad([...p, DOWN], [...q, DOWN], [...q, top], [...p, top], "fascia", 1, 1, [0, 0, .3, .7]);
  };
  const direction = (place, d) => { const [a, b] = [table(...place(d - 2)), table(...place(d + 2))]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };

  // --- the motorway: each stretch on an embankment or on piers is one piece
  const {main, south, north, embankmentSlope} = MOTORWAY;
  mesh.glow = 1;
  for (const {id, width, line, height, deep, onPiers} of [main, south, north]) {
    const path = walk(line, 420), at = u => { let lo = 0, hi = path.length; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (path.place(m)[0] < u) lo = m; else hi = m; } return lo; };
    const changes = [];
    for (let u = -2990; u < 5000; u += 10) if (onPiers(u) !== onPiers(u - 10)) changes.push(u - 5);
    const heights = [];                          // where the slope of the road changes
    for (let u = -2990; u < 4990; u += 10) if (Math.abs(height(u - 10) + height(u + 10) - 2 * height(u)) > .03) heights.push(u);
    const all = walk(line, 420, [...changes, ...heights.filter((u, i) => !i || u - heights[i - 1] > 15)].map(at)).places.filter((p, i, list) => !i || i === list.length - 1 || changes.some(u => Math.abs(p[0] - u) < 1) || p[2] - list[i - 1][2] > 18);
    let piece = [];
    const finish = pillars => { if (piece.length > 1) roadway(piece, {width, deep, surface: id === "main" ? "deck" : "viaductDeck", slope: pillars ? 0 : embankmentSlope, inner: id === "main"}); };
    for (let i = 0; i < all.length; i++) {
      const [u, v] = all[i], z = height(u) - APRON, next = all[i + 1];
      piece.push([u, v, z]);
      const now = i ? onPiers((u + all[i - 1][0]) / 2) : onPiers(u + 1), then = next && onPiers((u + next[0]) / 2);
      if (!next || then !== now) { finish(now); piece = [[u, v, z]]; }
    }
    for (let d = 30; d < path.length; d += id === "main" ? PIERS_EVERY : VIADUCT_PIERS_EVERY) {
      const [u, v] = path.place(d);
      if (!onPiers(u) || id !== "main" && distanceTo(main.line, u, v) < main.width / 2 + 2 || distanceTo(BRIDGES[0].line, u, v) < 22 && id === "main") continue;
      pier(u, v, 1.1, id === "main" ? 9 : 1.6, direction(path.place, d), height(u) - APRON - deep);
    }
  }
  // --- flyovers and bridges
  for (const line of FLYOVERS.lines) {
    const {places, length} = walk(line, 90);
    roadway(places.map(([u, v, d]) => [u, v, .2 + (FLYOVERS.height - APRON) * Math.min(1, 3.2 * Math.min(d, length - d) / length)]), {width: FLYOVERS.width, deep: 1.2, surface: "viaductDeck", parapet: 1, inner: false});
  }
  for (const {width, line, deck} of BRIDGES) {
    const {length, places, place} = walk(line, 180), z = d => valueAt(deck, d / length) - APRON;
    roadway(places.map(([u, v, d]) => [u, v, z(d)]), {width, deep: 2, surface: "deck"});
    for (let d = 90; d < length - 60; d += 75) if (z(d) > 3) pier(...place(d).slice(0, 2), 1.4, width * .3, direction(place, d), z(d) - 2);
  }
  // --- the two ramps of the underpass: walls round them, dark road on the ground that ends at a black portal
  for (const [from, to] of UNDERPASS.ramps) {
    const [a, b] = table(...from), [x, y] = table(...to), l = Math.hypot(x - a, y - b), half = UNDERPASS.width / 2;
    mesh.glow = .5; mesh.at(a, b, Math.atan2(y - b, x - a));
    mesh.quad([0, half, .35], [l, half, .35], [l, -half, .35], [0, -half, .35], "ramp", 1, 1);
    for (const s of [-1, 1]) mesh.box(0, l, s * half - .25, s * half + .25, DOWN, 1.3, {all: "fascia"});
    mesh.box(l, l + .8, -half, half, DOWN, 1.9, {all: "fascia"});
  }
  // --- low houses between the fence and the motorway, 示意: workshops, halls and a few houses with flats, as high as the quarter is
  const houses = [];
  for (const [name, u0, u1, v0, v1, typical, tall] of QUARTERS.slice(0, 2)) for (let u = Math.max(u0, name.includes("south") ? -350 : 0); u < u1;) {
    const w = 18 + random() * 34, d = Math.min(v1 - v0 - 2, 13 + random() * 14), v = lerp(v0 + d / 2, v1 - d / 2, random()), h = random() < .12 ? tall * 1.4 : typical * (.75 + .5 * random());
    const corners = [[u, v - d / 2], [u + w, v - d / 2], [u + w, v + d / 2], [u, v + d / 2]];
    if ([...corners, [u + w / 2, v - d / 2], [u + w / 2, v + d / 2]].every(p => mayBuild(...p, 2) && outside(...p))) {
      const wall = h > 7.5 ? "flats" : random() < .5 ? "cargoWall" : "hangarWall", k = random() < .5 ? 0 : .5, part = wall === "flats" ? [k, 0, k + .5, Math.min(1, h / 16)] : [0, 0, Math.min(1, w / 34), 1];
      mesh.glow = .5 + .5 * random(); mesh.at(...table(u, v - d / 2), 0);
      const quad = (p, q) => mesh.quad([...p, DOWN / 3], [...q, DOWN / 3], [...q, h], [...p, h], wall, 1, 1, part);
      quad([w, 0], [0, 0]); quad([0, d], [w, d]); quad([w, d], [w, 0]); quad([0, 0], [0, d]);
      mesh.quad([0, d, h], [w, d, h], [w, 0, h], [0, 0, h], random() < .4 ? [3 * 128 + 30, 1096, 60, 44] : "roof");
      houses.push({corners, height: h});
      u += w + 3 + random() * 22;
    } else u += 9;
  }
  return {houses};
}
/** Lamps in the middle of the motorway, [u, v, metres above the apron]. */
export function motorwayLamps(every = 55) {
  const {main, lamp} = MOTORWAY, {places} = walk(main.line, every);
  return places.map(([u, v]) => [u, v, main.height(u) - APRON + lamp]);
}
