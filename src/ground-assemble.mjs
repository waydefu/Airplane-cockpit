// SPDX-License-Identifier: GPL-2.0-only
// Puts all equipment of the ground crew into one geometry, so that it takes one draw call. Each vertex keeps the number of its part, and each
// lamp that of its vehicle. What moves the parts is in ground-vehicles.mjs and ground-tools.mjs.
import * as THREE from "three";
import {APRON_Y, CHOCKS, CONES, CONES_TAKEN_AWAY, VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {LAMP_KINDS} from "./ground-lamps-logic.mjs";

export const FIXED_SCALE = 6; // chocks and cones reach further than the number range of a vehicle

/** source, models: from ground.glb; tools: the models that no vehicle has, one part each. Returns {geometry, parts}. */
export function assemble(source, models, tools) {
  const pieces = [],
    parts = [];
  const add = (model, vehicle, change = {}) => {
    for (const piece of models[model]) {
      if (!change.shared)
        parts.push({vehicle, model, name: piece.name, origin: piece.origin, radius: piece.name.startsWith("axle") ? piece.origin[1] : 0});
      pieces.push({piece, number: parts.length - 1, lamps: vehicle ? VEHICLE_IDS.indexOf(vehicle) * LAMP_KINDS : -1, ...change});
    }
  };
  VEHICLE_IDS.forEach(id => add(VEHICLES[id].model, id));
  for (const model of tools) add(model, "");
  // Chocks and cones never move. What is taken away together shares one part: see GOES.
  const share = name => parts.push({vehicle: "", model: "fixed", name, origin: [0, 0, 0], radius: 0});
  const fixed = (model, x, z, turn, width = 1) => add(model, "", {shared: true, place: [x, z, turn, width]});
  const cones = list => list.forEach(([x, z]) => fixed("cone", x, z, (x * 7) % 3));
  share("away");
  cones(CONES_TAKEN_AWAY);
  share("cones");
  cones(CONES.filter(cone => !CONES_TAKEN_AWAY.includes(cone)));
  share("chocks");
  for (const chock of CHOCKS) fixed("chock", chock.x, chock.z, chock.facing > 0 ? 0 : Math.PI, chock.width);

  const vertices = pieces.reduce((sum, p) => sum + p.piece.vertices[1], 0),
    indices = pieces.reduce((sum, p) => sum + p.piece.indices[1], 0);
  const geometry = new THREE.BufferGeometry(),
    from = source.attributes,
    scale = source.userData.scale;
  const names = {position: "position", normal: "normal", uv: "uv", color: "color", surface: "_surface"},
    to = {};
  for (const [name, stored] of Object.entries(names)) {
    const a = from[stored];
    to[name] = new a.array.constructor(vertices * a.itemSize);
    geometry.setAttribute(name, new THREE.BufferAttribute(to[name], a.itemSize, a.normalized));
  }
  const number = new Uint8Array(vertices),
    index = new Uint16Array(indices);
  if (vertices > 65535) throw new Error("too many vertices for 16-bit indices");
  let vertex = 0,
    corner = 0;
  for (const {piece, number: part, lamps, place} of pieces) {
    const [start, count] = piece.vertices,
      [first, amount] = piece.indices;
    for (const [name, stored] of Object.entries(names)) {
      const size = from[stored].itemSize;
      to[name].set(from[stored].array.subarray(start * size, (start + count) * size), vertex * size);
    }
    number.fill(part, vertex, vertex + count);
    // Every vehicle has lamps of its own, so that one that is parked stays dark.
    if (lamps > 0) for (let i = vertex; i < vertex + count; i++) if (to.surface[i * 4 + 2]) to.surface[i * 4 + 2] += lamps;
    if (place)
      for (let i = vertex; i < vertex + count; i++) {
        const [x, z, turn, width] = place,
          c = Math.cos(turn),
          s = Math.sin(turn),
          P = to.position,
          N = to.normal,
          unit = 32767 / scale;
        const px = P[i * 4] / unit,
          pz = (P[i * 4 + 2] / unit) * width,
          nx = N[i * 4],
          nz = N[i * 4 + 2];
        // The fixed part reaches further than the number range of a vehicle: it is stored at a sixth of its size.
        P[i * 4] = ((px * c + pz * s + x) / FIXED_SCALE) * unit;
        P[i * 4 + 1] /= FIXED_SCALE;
        P[i * 4 + 2] = ((pz * c - px * s + z) / FIXED_SCALE) * unit;
        N[i * 4] = nx * c + nz * s;
        N[i * 4 + 2] = nz * c - nx * s;
      }
    for (let i = 0; i < amount; i++) index[corner + i] = source.index.array[first + i] - start + vertex;
    vertex += count;
    corner += amount;
  }
  geometry.setAttribute("part", new THREE.BufferAttribute(number, 1));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, APRON_Y, 0), 55);
  return {geometry, parts};
}
