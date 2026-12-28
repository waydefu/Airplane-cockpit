// SPDX-License-Identifier: GPL-2.0-only
// The bus of the passengers: its model, how its doors open, its lamps, and what it may cost.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {BUS_LAMP, BUS_PARTS, busModel} from "../scripts/ground/bus.mjs";
import {BUS_SHAPE, WALL} from "../scripts/ground/bus-shell.mjs";
import {BUS, LAMP_COUNT, busLamps, floorAt, leafAt} from "../src/bus-logic.mjs";
import {unpackGlb} from "../src/ktx2-logic.mjs";

const asset = new URL("../public/assets/ground/", import.meta.url), read = name => fs.readFileSync(new URL(name, asset)), sha256 = data => createHash("sha256").update(data).digest("hex");
const {solid, panes} = busModel(), triangles = mesh => mesh.parts.reduce((sum, part) => sum + part.index.length / 3, 0);
/** What the pictures may cost was written down before the model was made. */
const MOST = {triangles: 6000, bytes: 45000};

test("the file was built from the present sources, belongs to its list and stays inside the budget", async () => {
  const json = JSON.parse(read("bus.json")), glb = read("bus.glb");
  assert.equal(glb.length, json.asset.bytes); assert.equal(sha256(glb), json.asset.sha256); assert.equal(json.asset.file, "bus.glb");
  assert.equal(sha256(json.sources.map(name => fs.readFileSync(new URL("../" + name, import.meta.url), "utf8")).join("\0")), json.sourceSha256, "run scripts/build-bus.mjs again");
  assert.ok(glb.length <= MOST.bytes, glb.length + " bytes"); assert.equal(json.solid.triangles, triangles(solid)); assert.equal(json.panes.triangles, triangles(panes));
  assert.ok(triangles(solid) + triangles(panes) <= MOST.triangles);
  const file = Buffer.from((await unpackGlb(new Uint8Array(glb))).buffer), {nodes, images} = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
  assert.equal(images?.length || 0, 0, "it uses the sheet of ground.glb");
  assert.deepEqual(nodes.map(node => node.name), ["bus", "panes"]); assert.deepEqual(nodes[0].extras.shape, BUS_SHAPE);
});
test("the model is as large as the rules take it to be, and people get off at doors it has", () => {
  assert.deepEqual([BUS_SHAPE.length, BUS_SHAPE.width, BUS_SHAPE.height], BUS.size); assert.equal(BUS.floor, BUS_SHAPE.floor); for (const x of BUS.doors) assert.ok(BUS_SHAPE.doors.includes(x));
  const points = solid.parts.flatMap(({position, origin}) => Array.from({length: position.length / 3}, (_, i) => [0, 1, 2].map(k => position[i * 3 + k] + origin[k])));
  const most = k => Math.max(...points.map(p => Math.abs(p[k]))); assert.ok(most(0) < BUS.size[0] / 2 + .3, "the mirrors stand out a little"); assert.ok(most(2) < BUS.size[1] / 2 + .25); assert.ok(most(1) <= BUS.size[2] + .01);
  assert.ok(Math.min(...points.map(p => p[1])) > -.001, "it stands on its wheels");
  assert.equal(LAMP_COUNT, Math.max(...Object.values(BUS_LAMP))); assert.deepEqual([...new Set([...solid.parts, ...panes.parts].map(part => part.name))].sort(), [...BUS_PARTS].sort());
});
test("every face of the model is whole and looks the way its corners say", () => {
  for (const [name, mesh] of [["solid", solid], ["panes", panes]]) for (const {name: part, position, normal, index} of mesh.parts) {
    assert.ok(position.every(Number.isFinite) && normal.every(Number.isFinite), name + " " + part); let wrong = 0;
    const at = (list, i) => list.slice(i * 3, i * 3 + 3);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map(k => at(position, k)), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
      const cross = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], n = [0, 1, 2].map(k => index.slice(i, i + 3).reduce((sum, v) => sum + normal[v * 3 + k], 0));
      if (cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] < -1e-6) wrong++;
    }
    assert.equal(wrong, 0, name + " " + part + ": faces turned inwards");
  }
});
test("a door opens into the bus: its leaves never reach outside, never through each other, and leave the way free", () => {
  const wide = BUS_SHAPE.half;
  for (let open = 0; open <= 1.0001; open += .05) for (const along of [0, wide / 2, wide]) for (const out of [0, -.046]) {
    const p = leafAt(along, out, open, wide); assert.ok(p.out < .001, "nobody outside is touched"); assert.ok(p.out > -wide - .05); assert.ok(p.along > -.001 && p.along < wide + .003, "the gap between two leaves"); 
  }
  const shut = leafAt(wide, 0, 0, wide), wideOpen = leafAt(wide, 0, 1, wide), inner = leafAt(0, 0, 1, wide);
  assert.equal(shut.along, wide); assert.ok(shut.out === 0); assert.ok(Math.abs(wideOpen.along) < 1e-9 && Math.abs(wideOpen.out) < 1e-9); assert.ok(Math.abs(inner.out + wide) < 1e-9);
  assert.ok(2 * wide - 2 * .05 > 1.2, "two people side by side get through"); assert.ok(WALL < .1);
});
test("whoever gets off comes down from its floor to the apron", () => {
  const side = BUS.z - BUS.size[1] / 2; assert.equal(floorAt(BUS.z), BUS.floor); assert.equal(floorAt(side - .5), 0);
  for (let z = side - 1; z < side + 1; z += .02) assert.ok(floorAt(z + .02) >= floorAt(z) && floorAt(z + .02) - floorAt(z) < .03);
});
test("lamps: at night there is light inside and at the sides, headlights and the beacon belong to the road", () => {
  const day = busLamps({dark: 0}, []), night = busLamps({dark: 1}, []), road = busLamps({dark: 1, drives: true, blink: 1}, []), at = (list, lamp) => list[(BUS_LAMP[lamp] - 1) * 3];
  assert.equal(day.length, LAMP_COUNT * 3); for (const lamp of ["inside", "tubes", "side"]) assert.ok(at(night, lamp) > at(day, lamp) * 3, lamp);
  assert.ok(at(road, "head") > 3 * at(night, "head")); assert.equal(at(night, "beacon"), 0); assert.ok(at(road, "beacon") > 1); assert.ok(at(road, "tail") > at(night, "tail"));
});
