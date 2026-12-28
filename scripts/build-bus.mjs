#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Builds the bus for the passengers: public/assets/ground/bus.glb and bus.json. Its pictures are those of the sheet in ground.glb, so it has none of its
// own; after a change of scripts/ground/atlas.mjs both have to be built. Everything is modelled in scripts/ground/bus*.mjs; there is no other source material.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/build-bus.mjs
//
// Tools and versions as in scripts/build-ground.mjs, without KTX-Software. Takes a few seconds.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createGlb} from "./glb.mjs";
import {BUS_LAMP, BUS_PARTS, busModel} from "./ground/bus.mjs";
import {BUS_SHAPE} from "./ground/bus-shell.mjs";
import {bakeOpenness} from "./ground/openness.mjs";
import {RANGE, addMesh} from "./ground/write-mesh.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), OUT = path.join(ROOT, "public/assets/ground");
if (!process.env.A320_TOOLS) throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require = createRequire(path.join(path.resolve(process.env.A320_TOOLS), "index.js"));
const {MeshoptEncoder} = await import(pathToFileURL(require.resolve("meshoptimizer")).href);
await MeshoptEncoder.ready;
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
/** The files the bus is made from; tests/bus.test.mjs compares the hash, so a forgotten rebuild is noticed. */
const SOURCES = ["scripts/build-bus.mjs", "scripts/glb.mjs", "scripts/ground/atlas.mjs", "scripts/ground/bus-shell.mjs", "scripts/ground/bus.mjs", "scripts/ground/mesh.mjs",
  "scripts/ground/openness.mjs", "scripts/ground/vehicle-kit.mjs", "scripts/ground/write-mesh.mjs", "src/model-pack-logic.mjs"];

const glb = createGlb({MeshoptEncoder, generator: "Airplane-cockpit scripts/build-bus.mjs"});
glb.gltf.materials.push({name: "ground"});
const {solid, panes} = busModel();
/** All parts of a mesh one after the other; each keeps its number of BUS_PARTS. */
function write(name, parts, open, extras) {
  const all = {position: [], normal: [], uv: [], color: [], surface: [], open: [], joint: [], index: []};
  parts.forEach((part, k) => {
    const number = BUS_PARTS.indexOf(part.name), first = all.position.length / 3;
    if (number < 0) throw new Error("Unknown part of the bus: " + part.name);
    for (const key of ["position", "normal", "uv", "color", "surface"]) for (const v of part[key]) all[key].push(v);
    for (let i = 0; i < part.position.length / 3; i++) { all.open.push(open ? open[k][i] : 1); all.joint.push(number, 0, 0); }
    for (const v of part.index) all.index.push(v + first);
  });
  return addMesh(glb, name, all, extras);
}
const axles = solid.parts.filter(part => part.name.startsWith("axle")).map(part => part.origin);
const made = {solid: write("bus", solid.parts, bakeOpenness(solid.parts, {rays: 96}), {scale: RANGE, shape: BUS_SHAPE, axles, lamps: BUS_LAMP}), panes: write("panes", panes.parts, null, {})};
const file = await glb.finish();
fs.writeFileSync(path.join(OUT, "bus.glb"), file);
fs.writeFileSync(path.join(OUT, "bus.json"), JSON.stringify({
  generator: "scripts/build-bus.mjs", sourceSha256: sha256(SOURCES.map(name => fs.readFileSync(path.join(ROOT, name), "utf8")).join("\0")), sources: SOURCES,
  asset: {file: "bus.glb", bytes: file.length, sha256: sha256(file)}, ...made
}, null, 1) + "\n");
console.log(JSON.stringify({bytes: file.length, ...made}));
