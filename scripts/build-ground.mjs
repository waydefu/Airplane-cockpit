#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Builds the ground equipment and crew: public/assets/ground/ground.glb, ground.json and NOTICE.txt.
// Everything is modelled, painted and posed by the scripts in scripts/ground/; there is no other source material.
//
//   A320_TOOLS=/dir/with/node_modules KTX_BIN=/path/to/ktx A320_CACHE=/dir node scripts/build-ground.mjs [--draft]
//
// Tools and versions as in scripts/optimize-assets.mjs. Takes about a minute. --draft must not be committed.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath, pathToFileURL} from "node:url";
import {createGlb} from "./aircraft/glb.mjs";
import {SIZE, paintAtlas} from "./ground/atlas.mjs";
import {bakeOpenness} from "./ground/openness.mjs";
import {MODELS, SHAPES} from "./ground/vehicles.mjs";
import {BONES, buildPerson, buildWand} from "./ground/people.mjs";
import {POSE_SHAPES, poseMatrices} from "./ground/poses.mjs";
import {POSES} from "../src/ground-crew-logic.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))),
  OUT = path.join(ROOT, "public/assets/ground"),
  DRAFT = process.argv.includes("--draft");
if (!process.env.A320_TOOLS) throw new Error("Set A320_TOOLS to a directory containing node_modules");
const require = createRequire(path.join(path.resolve(process.env.A320_TOOLS), "index.js"));
const KTX = process.env.KTX_BIN || "ktx",
  CACHE = process.env.A320_CACHE || path.join(os.tmpdir(), "a320-ground-cache");
const {MeshoptEncoder} = await import(pathToFileURL(require.resolve("meshoptimizer")).href),
  sharp = require("sharp");
await MeshoptEncoder.ready;
fs.mkdirSync(CACHE, {recursive: true});
fs.mkdirSync(OUT, {recursive: true});
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

/** The files the assets are made from; tests/ground.test.mjs compares the hash, so a forgotten rebuild is noticed. */
export const SOURCES = [
  "scripts/build-ground.mjs",
  "scripts/ground/atlas.mjs",
  "scripts/ground/mesh.mjs",
  "scripts/ground/openness.mjs",
  "scripts/ground/people.mjs",
  "scripts/ground/poses.mjs",
  "scripts/ground/vehicle-kit.mjs",
  "scripts/ground/vehicles-at-doors.mjs",
  "scripts/ground/vehicles.mjs"
];
const sourceSha256 = sha256(SOURCES.map(name => fs.readFileSync(path.join(ROOT, name), "utf8")).join("\0"));

// ---- smooth random numbers for the wear of the paint
const hash = (x, y, s) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
function noise(x, y, octaves, seed) {
  let sum = 0,
    weight = 0.5,
    total = 0;
  for (let i = 0; i < octaves; i++) {
    const a = Math.floor(x),
      b = Math.floor(y),
      f = x - a,
      g = y - b,
      u = f * f * (3 - 2 * f),
      v = g * g * (3 - 2 * g),
      s = seed + i * 17;
    const top = hash(a, b, s) * (1 - u) + hash(a + 1, b, s) * u,
      low = hash(a, b + 1, s) * (1 - u) + hash(a + 1, b + 1, s) * u;
    sum += weight * (top * (1 - v) + low * v);
    total += weight;
    x = x * 2.03 + 13.7;
    y = y * 2.03 - 7.1;
    weight *= 0.5;
  }
  return sum / total;
}
async function atlas() {
  const pixels = await paintAtlas(sharp, noise),
    cli = [
      "create",
      "--format",
      "R8G8B8_SRGB",
      "--assign-tf",
      "srgb",
      "--assign-primaries",
      "bt709",
      "--generate-mipmap",
      "--testrun",
      "--encode",
      "basis-lz",
      "--clevel",
      DRAFT ? "0" : "2",
      "--qlevel",
      DRAFT ? "128" : "230"
    ];
  const cached = path.join(CACHE, sha256(JSON.stringify([sha256(pixels), cli])).slice(0, 24) + ".ktx2"),
    png = path.join(CACHE, "ground.png");
  await sharp(pixels, {raw: {width: SIZE, height: SIZE, channels: 4}})
    .removeAlpha()
    .png({compressionLevel: 3})
    .toFile(png);
  if (!fs.existsSync(cached)) {
    execFileSync(KTX, [...cli, png, cached + ".tmp"], {
      stdio: "inherit",
      env: {...process.env, LD_LIBRARY_PATH: [path.join(path.dirname(KTX), "../lib"), process.env.LD_LIBRARY_PATH || ""].join(":")}
    });
    fs.renameSync(cached + ".tmp", cached);
  }
  return fs.readFileSync(cached);
}

// ---- geometry: all equipment in one mesh, all of a person in a second one
const RANGE = 8.5; // metres from the origin of a part
const POSITION_STEP = RANGE / 32767,
  linear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
const glb = createGlb({MeshoptEncoder, generator: "Airplane-cockpit scripts/build-ground.mjs"}),
  {gltf} = glb;
gltf.materials.push({name: "ground", pbrMetallicRoughness: {baseColorTexture: {index: glb.texture(await atlas(), "ground")}}});

function writeMesh(name, {position, normal, uv, color, surface, open, joint, index}, extras, propsFrom = Infinity) {
  const count = position.length / 3,
    P = new Int16Array(count * 4),
    N = new Int8Array(count * 4),
    T = new Uint16Array(count * 2),
    C = new Uint8Array(count * 4),
    S = new Uint8Array(count * 4),
    J = joint && new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const p = Math.round(position[i * 3 + k] / POSITION_STEP);
      if (Math.abs(p) > 32767) throw new Error(name + ": a point lies outside ±" + RANGE + " m");
      P[i * 4 + k] = p;
      N[i * 4 + k] = Math.round(normal[i * 3 + k] * 127);
      C[i * 4 + k] = byte(linear(color[i * 3 + k]));
    }
    T[i * 2] = Math.round(uv[i * 2] * 65535);
    T[i * 2 + 1] = Math.round(uv[i * 2 + 1] * 65535);
    S[i * 4] = byte(surface[i * 3]);
    S[i * 4 + 1] = byte(surface[i * 3 + 1]);
    S[i * 4 + 2] = surface[i * 3 + 2];
    S[i * 4 + 3] = byte(open[i]);
    if (J) {
      J[i * 4] = joint[i * 3];
      J[i * 4 + 1] = joint[i * 3 + 1];
      J[i * 4 + 2] = byte(joint[i * 3 + 2]);
      J[i * 4 + 3] = i >= propsFrom ? 1 : 0;
    }
  }
  C.forEach((_, i) => {
    if (i % 4 === 3) C[i] = 255;
  });
  const attributes = {
    POSITION: glb.accessor(P, 4, {normalized: true}),
    NORMAL: glb.accessor(N, 4, {normalized: true}),
    TEXCOORD_0: glb.accessor(T, 2, {normalized: true}),
    COLOR_0: glb.accessor(C, 4, {normalized: true}),
    _SURFACE: glb.accessor(S, 4, {normalized: true})
  };
  if (J) attributes._JOINT = glb.accessor(J, 4);
  gltf.meshes.push({
    name,
    primitives: [
      {attributes, indices: glb.accessor(count > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1, {index: true}), material: 0}
    ]
  });
  glb.node({name, mesh: gltf.meshes.length - 1, extras});
  return {triangles: index.length / 3, vertices: count};
}

const all = {position: [], normal: [], uv: [], color: [], surface: [], open: [], index: []},
  models = {},
  round = v => Math.round(v * 1e4) / 1e4;
for (const [name, build] of Object.entries(MODELS)) {
  const {parts} = build(),
    open = bakeOpenness(parts, {rays: DRAFT ? 24 : 96});
  models[name] = parts.map((part, k) => {
    const vertexStart = all.position.length / 3,
      indexStart = all.index.length;
    // Counted from the origin of the part, about which it turns.
    for (const key of ["position", "normal", "uv", "color", "surface"]) for (const v of part[key]) all[key].push(v);
    for (const v of open[k]) all.open.push(v);
    for (const v of part.index) all.index.push(v + vertexStart);
    return {
      name: part.name,
      origin: part.origin.map(round),
      vertices: [vertexStart, part.position.length / 3],
      indices: [indexStart, part.index.length]
    };
  });
}
const equipment = writeMesh("equipment", all, {scale: RANGE, shapes: SHAPES, models});

// Whoever carries no light wands hides the vertices marked by the last number of the joint.
const person = buildPerson(),
  bodyIndices = person.index.length,
  bodyVertices = person.position.length / 3;
for (const k of ["L", "R"]) buildWand(person, k);
if (POSES.join() !== Object.keys(POSE_SHAPES).join()) throw new Error("POSES in src/ground-crew-logic.mjs and POSE_SHAPES differ");
const matrices = new Int16Array(
  Object.values(POSE_SHAPES)
    .flatMap(shape => poseMatrices(shape).flat())
    .map(v => Math.round(v * 8192))
);
const crew = writeMesh(
  "person",
  {...person, open: bakeOpenness([{...person, origin: [0, 0, 0]}], {rays: DRAFT ? 24 : 96})[0]},
  {
    scale: RANGE,
    bones: BONES.length,
    poses: POSES.length,
    step: 1 / 8192,
    matrices: Buffer.from(matrices.buffer).toString("base64")
  },
  bodyVertices
);

const file = glb.finish();
fs.writeFileSync(path.join(OUT, "ground.glb"), file);
const report = {
  generator: "scripts/build-ground.mjs",
  draft: DRAFT || undefined,
  sourceSha256,
  sources: SOURCES,
  asset: {file: "ground.glb", bytes: file.length, sha256: sha256(file)},
  equipment,
  person: crew,
  atlas: {width: SIZE, height: SIZE}
};
fs.writeFileSync(path.join(OUT, "ground.json"), JSON.stringify(report, null, 1) + "\n");
// The page checks the download against these two lines.
const reader = path.join(ROOT, "src/ground.mjs");
fs.writeFileSync(
  reader,
  fs
    .readFileSync(reader, "utf8")
    .replace(/GROUND_BYTES = \d+;/, `GROUND_BYTES = ${file.length};`)
    .replace(/GROUND_SHA256 = "[0-9a-f]*";/, `GROUND_SHA256 = "${report.asset.sha256}";`)
);
fs.writeFileSync(
  path.join(OUT, "NOTICE.txt"),
  `地勤車輛、設備與人員（示意）
Ground equipment and crew (illustrative)

Files: ground.glb, ground.json. Generated by scripts/build-ground.mjs and scripts/ground/*.mjs.
Models, picture sheet, body and poses are original procedural work of this project, GPL-2.0-only.
Licence text: public/assets/a320/LICENSE.txt. The scripts are the complete corresponding source.
No manufacturer, handling company or airline is represented; sizes are typical ones, not a survey.
Lettering was rasterised with WenQuanYi Zen Hei (GPL-2.0 with font embedding exception) and
Liberation Sans (SIL Open Font License 1.1); the fonts themselves are not distributed.
`
);
console.log(JSON.stringify({bytes: file.length, equipment, crew, bodyTriangles: bodyIndices / 3}));
