// SPDX-License-Identifier: GPL-2.0-only
// The motorway, the river and what else lies around the airport, as they are baked, against numbers read off the sources a second time.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {APRON, BRIDGES, CREDITS, FLYOVERS, MOTORWAY, STREETS, UNDERPASS, distanceTo, highestLand, inside, inFloodLand, mayBuild, toMotorway, toStreet, toWater, valueAt} from "../scripts/surroundings.mjs";
import {buildSurroundings, motorwayLamps} from "../scripts/surroundings-mesh.mjs";
import {Mesh, R, buildAirport} from "../scripts/build-terrain.mjs";
import {GROUNDS} from "../scripts/airport-plan.mjs";
import {sceneToRunway} from "../src/environment-logic.mjs";

const read = name => fs.readFileSync(new URL("../" + name, import.meta.url), "utf8");
const near = (a, b, limit, what) => assert.ok(Math.abs(a - b) <= limit, `${what}: ${a} is not ${b} ± ${limit}`);
const none = {pos: [], nrm: [], uv: [], idx: []}, mesh = new Mesh();
buildAirport(mesh, new Mesh(), [none, none]);
/** Faces of the surroundings: corners as [u, v, metres above the sea], which way they face, the picture they wear. */
const faces = [];
for (let t = 0; t < mesh.i.length; t += 3) if (mesh.groups[t / 3] === 4) {
  const v = [0, 1, 2].map(k => mesh.v[mesh.i[t + k]]), p = v.map(q => [...sceneToRunway(q), q[2] + APRON]), [a, b, c] = v;
  // b points to the right of a and z up: seen from its front a face turns the other way than on paper.
  const normal = [(b[2] - a[2]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[2] - a[2]), (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]), (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])];
  const x = (a[6] + b[6] + c[6]) / 3 * 2048, y = (a[7] + b[7] + c[7]) / 3 * 1152, wears = Object.keys(R).find(k => x >= R[k][0] && x <= R[k][0] + R[k][2] && y >= R[k][1] && y <= R[k][1] + R[k][3]);
  faces.push({p, normal, wears});
}
/** Heights of the faces of one picture that lie over a place. */
function over(u, v, wears) {
  const out = [];
  for (const {p: [a, b, c], wears: w} of faces) {
    if (w !== wears) continue;
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(d) < 1e-6) continue;
    const s = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / d, t = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / d;
    if (s >= 0 && t >= 0 && s + t <= 1) out.push(s * a[2] + t * b[2] + (1 - s - t) * c[2]);
  }
  return out;
}
/** Middle and height of a road across the line u = const. */
function across(u, wears, from, to) {
  const hits = []; for (let v = from; v <= to; v += .5) for (const z of over(u, v, wears)) hits.push([v, z]);
  return hits.length ? {v: (hits[0][0] + hits.at(-1)[0]) / 2, width: hits.at(-1)[0] - hits[0][0], z: hits.reduce((s, h) => s + h[1], 0) / hits.length} : null;
}

test("the motorway runs where the data have it, as high as its hundred-metre posts say", () => {
  const main = across(1302, "deck", -420, -330), south = across(1302, "viaductDeck", -330, -270), north = across(1302, "viaductDeck", -430, -398);
  near(main.v, -383, 10, "main line"); near(main.width, 28, 1.5, "its width"); near(main.z, 9.4, 1, "its surface");
  near(south.v, -297, 10, "southern viaduct"); near(south.z, 15, 1, "its surface"); near(north.v, -406, 10, "northern viaduct");
  for (const [u, v] of [[-500, -278], [500, -364], [2300, -214], [4175, 0]]) assert.ok(over(u, v, "deck").length, `no road at ${u}, ${v}`);
  near(across(-1547, "deck", -580, -500).z, 22.9, 1, "over the river in the west");
});
test("straight on from the runway the river comes first, then the motorway", () => {
  const wet = [], road = [];
  for (let u = 2700; u < 4700; u += 5) { if (toWater(u, 0) < 0) wet.push(u); if (over(u, 0, "deck").length) road.push(u); }
  near(wet[0], 3190, 15, "near bank"); near(wet.at(-1), 3295, 15, "far bank");
  assert.ok(road[0] > 4080 && road.at(-1) < 4290 && road.length > 10, `${road[0]} to ${road.at(-1)}`);
});
test("where the viaducts cross the main line they pass over it, and no pier stands on its road", () => {
  const {main, south, north} = MOTORWAY;
  for (const side of [south, north]) for (let u = -2990; u < 5000; u += 10) {
    const v = valueAt(side.line, u), apart = distanceTo(main.line, u, v);
    if (apart < main.width / 2 + side.width / 2 - 1) assert.ok(side.height(u) - side.deep - main.height(u) > 1.6 || apart > main.width / 2 + side.width / 2 - 4, `${side.id} at ${u}: ${(side.height(u) - main.height(u)).toFixed(1)} m above it, ${apart.toFixed(0)} m beside its middle`);
  }
  // A pier is what reaches from below the ground almost to a deck, upright and narrow.
  let piers = 0;
  for (const {p, normal, wears} of faces) {
    if (wears !== "fascia" || Math.abs(normal[2]) > 1e-6 || Math.min(...p.map(q => q[2])) > 1.2 || Math.max(...p.map(q => q[2])) < 7) continue;
    piers++;
    for (const [u, v, z] of p) if (z > main.height(u) + .5) assert.ok(distanceTo(main.line, u, v) > main.width / 2, `a pier on the road at ${u}, ${v}`);
  }
  assert.ok(piers > 400, `${piers} faces of piers`);
  // 大直橋 passes between the piers of the main line: none that is higher than its deck may stand on it.
  const [bridge] = BRIDGES, from = bridge.line[0][1], length = from - bridge.line.at(-1)[1], deck = v => valueAt(bridge.deck, (from - v) / length);
  for (const {p, normal, wears} of faces) {
    if (wears !== "fascia" || Math.abs(normal[2]) > 1e-6 || Math.min(...p.map(q => q[2])) > 1.2) continue;
    const top = Math.max(...p.map(q => q[2]));
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) for (let t = 0; t <= 1; t += .1) {
      const u = p[i][0] + (p[j][0] - p[i][0]) * t, v = p[i][1] + (p[j][1] - p[i][1]) * t;
      assert.ok(top < deck(v) || distanceTo(bridge.line, u, v) > bridge.width / 2, `a pier on ${bridge.name} at ${u.toFixed(0)}, ${v.toFixed(0)}`);
    }
  }
});
test("the motorway has no gap and no face that looks the wrong way", () => {
  for (const {id, line, height} of [MOTORWAY.main, MOTORWAY.south, MOTORWAY.north]) for (let u = -2990; u < 4990; u += 23) {
    const hits = over(u, valueAt(line, u), id === "main" ? "deck" : "viaductDeck");
    assert.ok(hits.some(z => Math.abs(z - height(u)) < .6), `${id} at ${u}: ${hits} instead of ${height(u)}`);
  }
  for (const {p, normal, wears} of faces) if (["deck", "viaductDeck", "slope", "roof"].includes(wears)) assert.ok(normal[2] > 0, `${wears} at ${p[0]} looks down`);
  for (const {p} of faces) for (const [u, v, z] of p) assert.ok(z > APRON - 3.01 && z < 32 && u > -3030 && u < 5030, `${u}, ${v}, ${z}`);
});
test("embankments reach the ground on both sides and lie on it, not within it", () => {
  for (const u of [-800, -300, 1500, 2000, 4000]) {
    const v = valueAt(MOTORWAY.main.line, u);
    for (const side of [-1, 1]) assert.ok([15, 17, 19].some(off => over(u, v + side * off, "slope").length), `no slope at ${u}`);
    assert.ok(highestLand(u, v) < MOTORWAY.main.height(u) - 2, `ground above the road at ${u}`);
  }
  assert.equal(highestLand(1300, 0), Infinity);
});
test("bridges, flyovers and the ramps of the underpass are there, clear of the airport", () => {
  assert.ok(over(452, -700, "deck").length, "大直橋"); assert.ok(over(3270, 455, "deck").length, "民權大橋");
  // 大直橋 goes below the motorway.
  const u = 457, v = valueAt(MOTORWAY.main.line, u), [low, high] = over(u, v, "deck").sort((a, b) => a - b);
  assert.ok(high - low > 4, `${low} below ${high}`);
  for (const line of FLYOVERS.lines) assert.ok(over(380, (line[0][1] + line[1][1]) / 2, "viaductDeck").length, FLYOVERS.name);
  for (const [from, to] of UNDERPASS.ramps) { assert.ok(over((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, "ramp").length); assert.ok(!inside(GROUNDS, ...from)); }
  for (const {p, wears} of faces) for (const q of p) if (wears !== "ramp" && q[2] > APRON + 2) assert.ok(!inside(GROUNDS, q[0], q[1]), `${wears} stands on the airport at ${q}`);
});
test("nobody may build in the river, between the dikes, on streets or on the motorway", () => {
  for (const [u, v] of [[1302, -670], [1302, -480], [3240, 0], [2300, -300], [1302, -297], [1302, -383], [453, -360], [1700, 1900], [3000, 640]]) {
    const where = [inFloodLand(u, v), toWater(u, v) < 0, toStreet(u, v) < 0, toMotorway(u, v) < 0];
    assert.equal(mayBuild(u, v), !where.some(Boolean) && Math.min(toStreet(u, v), toMotorway(u, v)) > 3, `${u}, ${v}`);
  }
  assert.ok(inFloodLand(1302, -480) && toWater(1302, -670) < 0 && toMotorway(1302, -383) < 0 && toStreet(1302, -297) < 0);
  assert.ok(mayBuild(-450, 800) && mayBuild(1760, 1400) && mayBuild(300, -1180));
  // The quick way in squares of 40 m says the same as every rule by itself.
  let some = 0;
  for (let i = 0; i < 6000; i++) {
    const u = -2600 + (i * 7919 % 7600) + .37, v = -1400 + (i * 104729 % 3300) + .61, plain = !inFloodLand(u, v) && toWater(u, v) > 20 && toStreet(u, v) > 3 && toMotorway(u, v) > 3;
    assert.equal(mayBuild(u, v), plain, `${u}, ${v}`); if (plain) some++;
  }
  assert.ok(some > 1500 && some < 5000);
});
test("the motorway is one piece that every view draws, and the picture of the city leaves room for it", () => {
  const page = read("src/environment.mjs"), baker = read("scripts/build-terrain.mjs");
  assert.match(page, /;runs\(ag,am,0,"airport4",\{\.\.\.all\("airport",g=>g===4\),cell:250,low:true\}\);/);
  // Nothing switches it off but the view: tests/draw-runs.test.mjs proves that no triangle in sight is left out.
  assert.equal(page.match(/airport4|g===4/g).length, 2);
  assert.match(baker, /if\(objects&&trace\(SN,[^\n]*M\.AROUND\)continue;/);
  assert.doesNotMatch(baker, /VIADUCT:|const RIVER/);                       // the sketches of the first scene
  assert.ok(faces.length > 3000 && faces.length < 4500, `${faces.length} triangles`);
  const lamps = motorwayLamps(); assert.ok(lamps.length > 120); for (const [u, , z] of lamps) near(z + APRON - MOTORWAY.main.height(u), 12, 1e-9, "a lamp");
  assert.ok(STREETS.length > 20 && BRIDGES.length === 2);
});
test("every data set is credited word for word, in the files, on the page and in the papers", () => {
  const plain = name => read(name).replace(/\s+/g, " "), places = ["public/assets/rcss/NOTICE.txt", "index.html", "docs/REFERENCES.zh-TW.md", "docs/LICENSE-REVIEW.zh-TW.md"].map(name => [name, plain(name)]);
  assert.deepEqual(CREDITS.filter(c => typeof c.id === "number").map(c => c.id).sort(), [121642, 121985, 128938, 128939, 143902, 145817, 151936, 156810, 178729, 73232, 95016].sort());
  for (const {id, attribution} of CREDITS) {
    if (typeof id === "number") assert.match(attribution, /^\S+ 20\d\d .+ 此開放資料依政府資料開放授權條款 \(Open Government Data License\) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https:\/\/data\.gov\.tw\/license$/);
    else assert.match(attribution, /CC BY 4\.0/);
    for (const [name, text] of places) assert.ok(text.includes(attribution), `${name} lacks the credit of ${id}`);
  }
  assert.doesNotMatch(JSON.stringify(CREDITS), /openstreetmap|osm|google|bing|軍/i);
});
