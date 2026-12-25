// SPDX-License-Identifier: GPL-2.0-only
// Draws all equipment with one draw call. Every moving part has a number; the vertex shader reads where that part is.
// Which vehicle uses which model is in ground-layout.mjs; what the parts do is in POSE.
import * as THREE from "three";
import {createOutsideMaterial, createShadowMaterial} from "./outside-material.mjs";
import {APRON_Y, CHOCKS, CONES, CONES_TAKEN_AWAY, VEHICLES, VEHICLE_IDS, placeVehicle} from "./ground-layout.mjs";
import {createVehicleStars} from "./ground-stars.mjs";
import {darkness} from "./lamp-stars-logic.mjs";
import {BAG_SECONDS, CREW, loadingLasts, loadingSeconds} from "./ground-crew-logic.mjs";

const RAD = Math.PI / 180;
const BRIDGE_SLIDE = 2.05; // metres the bridge of the catering truck moves out
const BAGS = ["bagA", "bagB", "bagC", "bagA"];
const bagLine = (vehicle, service, lifter) => ({
  vehicle: VEHICLE_IDS.indexOf(vehicle),
  service,
  person: CREW.findIndex(m => m.id === lifter)
});
const BAG_LINES = [bagLine("loaderForward", "loadForward", "handlerForward"), bagLine("loaderAft", "loadAft", "handlerAft")];
const BELT_SPEED = 0.75,
  BELT_RUN = 7.3; // m/s, metres on the belt
// Seconds after a bag's turn has come: in the hands, on the belt. They follow the pose sequence LIFT in ground-crew-logic.mjs.
const BAG_LIFTED = 1.0,
  BAG_ON_BELT = 3.7;
const FIXED_SCALE = 6; // chocks and cones reach further than the number range of a vehicle
/** Names of the parts that are taken away, and whether each is gone in a state of ground-shown-logic.mjs. */
const GOES = {
  away: s => s.ground.startClearance || s.leaving,
  cones: s => s.leaving,
  chocks: s => !s.chocks
};
const FIRST_BEACON = 3; // lamps: headlights, tail lights, panels, then one beacon for each vehicle

/**
 * How the parts of a model move: writes the shift (x, y) and the pitch of a part. `v` is what placeVehicle() returned,
 * `shapes` are the measures the model was built with (stored in ground.glb by scripts/ground/vehicles.mjs).
 */
const POSE = {
  stairs(name, v, {stairsSlide}, out) {
    if (name === "upper") {
      out.x = (v.raise - 1) * stairsSlide[0];
      out.y = (v.raise - 1) * stairsSlide[1];
    }
  },
  catering(name, v, {scissor}, out) {
    const floor = scissor.low + (scissor.high - scissor.low) * v.raise;
    if (name === "box") out.y = floor - scissor.high;
    else if (name === "bridge") {
      out.y = floor - scissor.high;
      out.x = -BRIDGE_SLIDE * (1 - Math.min(1, v.docked * 2));
    } else if (name === "armA" || name === "armB") {
      out.y = (scissor.joint + floor - 0.12) / 2;
      out.pitch = Math.asin((floor - 0.12 - scissor.joint) / scissor.arm) * (name === "armA" ? 1 : -1);
    }
  },
  loader(name, v, {conveyor}, out) {
    if (name === "conveyor") out.pitch = slope(conveyor, v);
  }
};

const slope = (conveyor, v) => conveyor.low + (conveyor.high - conveyor.low) * v.raise;

/** Puts the models of the fleet into one geometry; each vertex keeps the number of its part. */
function assemble(source, models) {
  const pieces = [],
    parts = [];
  const add = (model, vehicle, change = {}) => {
    for (const piece of models[model]) {
      if (!change.shared)
        parts.push({vehicle, model, name: piece.name, origin: piece.origin, radius: piece.name.startsWith("axle") ? piece.origin[1] : 0});
      pieces.push({piece, number: parts.length - 1, beacon: vehicle ? FIRST_BEACON + VEHICLE_IDS.indexOf(vehicle) + 1 : 0, ...change});
    }
  };
  VEHICLE_IDS.forEach(id => add(VEHICLES[id].model, id));
  for (let i = 0; i < BAG_LINES.length; i++) for (const model of BAGS) add(model, "");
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
  for (const {piece, number: part, beacon, place} of pieces) {
    const [start, count] = piece.vertices,
      [first, amount] = piece.indices;
    for (const [name, stored] of Object.entries(names)) {
      const size = from[stored].itemSize;
      to[name].set(from[stored].array.subarray(start * size, (start + count) * size), vertex * size);
    }
    number.fill(part, vertex, vertex + count);
    if (beacon)
      for (let i = vertex; i < vertex + count; i++) if (to.surface[i * 4 + 2] === FIRST_BEACON + 1) to.surface[i * 4 + 2] = beacon;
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

/** source: geometry of "equipment" in ground.glb; map: its picture sheet; uniforms: light shared by the outside views; stars: see lamp-stars.mjs. */
export function createVehicles({source, map, uniforms, stars = null}) {
  const {geometry, parts} = assemble(source, source.userData.models),
    {scale, shapes} = source.userData;
  // Two vectors per part: x, y, z, heading; pitch, size, 0, 0.
  const places = {value: new Float32Array(parts.length * 8)},
    P = places.value;
  const vertex = {
    uniforms: {places},
    pars: `attribute float part;uniform vec4 places[${parts.length * 2}];`,
    begin: `{int k=int(part+.5)*2;vec4 a=places[k],b=places[k+1];float c=cos(b.x),s=sin(b.x),h=cos(a.w),i=sin(a.w);
      transformed*=${scale.toFixed(3)}*b.y;transformed.xy=vec2(c*transformed.x-s*transformed.y,s*transformed.x+c*transformed.y);
      objectNormal.xy=vec2(c*objectNormal.x-s*objectNormal.y,s*objectNormal.x+c*objectNormal.y);
      transformed.xz=vec2(h*transformed.x-i*transformed.z,i*transformed.x+h*transformed.z);transformed+=a.xyz;
      objectNormal.xz=vec2(h*objectNormal.x-i*objectNormal.z,i*objectNormal.x+h*objectNormal.z);}`
  };
  const lamps = Array.from({length: FIRST_BEACON + VEHICLE_IDS.length}, () => new THREE.Vector3());
  const material = createOutsideMaterial({map, surface: true, vertexColors: true, lamps, vertex}, uniforms),
    shadowMaterial = createShadowMaterial({vertex});
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:equipment";
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = true;
  mesh.userData.shadowMaterial = shadowMaterial;

  const spots = VEHICLE_IDS.map(() => ({x: 0, z: 0, heading: 0, raise: 0, docked: 0, moving: false})),
    rolled = new Float64Array(VEHICLE_IDS.length);
  const first = VEHICLE_IDS.map(id => parts.findIndex(p => p.vehicle === id)),
    last = VEHICLE_IDS.map(id => parts.findLastIndex(p => p.vehicle === id));
  const firstBag = parts.findIndex(p => p.model === BAGS[0]),
    shift = {x: 0, y: 0, pitch: 0};
  parts.forEach((_, i) => {
    P[i * 8 + 1] = APRON_Y;
    P[i * 8 + 5] = 1;
  });
  for (let i = 0; i < BAGS.length * BAG_LINES.length; i++) P[(firstBag + i) * 8 + 5] = 0;
  const goes = Object.entries(GOES).map(([name, gone]) => ({gone, size: parts.findIndex(p => p.model === "fixed" && p.name === name) * 8 + 5}));
  const oldTug = VEHICLE_IDS.indexOf("tug");
  let placed = false,
    moving = false,
    lit = -1;

  function movePart(i, v, turned) {
    const part = parts[i],
      o = i * 8,
      c = Math.cos(v.heading * RAD),
      s = Math.sin(v.heading * RAD);
    shift.x = shift.y = 0;
    shift.pitch = part.radius ? -turned / part.radius : 0;
    POSE[part.model]?.(part.name, v, shapes, shift);
    const x = part.origin[0] + shift.x,
      z = part.origin[2];
    P[o] = v.x + x * c - z * s;
    P[o + 1] = APRON_Y + part.origin[1] + shift.y;
    P[o + 2] = v.z + x * s + z * c;
    P[o + 3] = v.heading * RAD;
    P[o + 4] = shift.pitch % (Math.PI * 2);
  }

  const boxes = VEHICLE_IDS.map((id, i) => ({place: spots[i], size: VEHICLES[id].size, raisedBy: VEHICLES[id].raisedBy || 0}));
  const dazzle = createVehicleStars({geometry, places: P, lamps, scale, ownerOf: part => boxes[VEHICLE_IDS.indexOf(parts[part].vehicle)] || null});
  stars?.add(dazzle.stars);

  /** One vehicle with all its parts; true when it looks different from before. */
  function moveVehicle(i, shown, brightness) {
    const id = VEHICLE_IDS[i],
      v = spots[i],
      beacon = lamps[FIRST_BEACON + i],
      x = v.x,
      z = v.z,
      raise = v.raise,
      docked = v.docked;
    placeVehicle(id, shown.ground.services[VEHICLES[id].service], v);
    const driven = v.x !== x || v.z !== z,
      busy = placed && (driven || raise !== v.raise || docked !== v.docked),
      wasLit = beacon.x > 0;
    beacon.set(3, 1.6, 0.3).multiplyScalar(busy ? brightness : 0);
    if (!busy && placed) return wasLit;
    if (busy) {
      moving = true;
      rolled[i] += (v.x - x) * Math.cos(v.heading * RAD) + (v.z - z) * Math.sin(v.heading * RAD);
    }
    for (let k = first[i]; k <= last[i]; k++) movePart(k, v, rolled[i]);
    return true;
  }

  /** Bags: one leaves the hands of the handler every BAG_SECONDS and rides up the belt. */
  function moveBags(shown, carriedBag) {
    let any = false;
    for (let n = 0; n < BAG_LINES.length * BAGS.length; n++) {
      const {vehicle, service, person} = BAG_LINES[Math.floor(n / BAGS.length)],
        k = n % BAGS.length,
        o = (firstBag + n) * 8;
      const t = loadingSeconds(service, shown.ground.services[service]),
        v = spots[vehicle];
      // Bag k is lifted at k, k + 4, … times BAG_SECONDS.
      const turn = Math.floor((t / BAG_SECONDS - k) / BAGS.length) * BAGS.length + k,
        age = t - turn * BAG_SECONDS,
        onBelt = (age - BAG_ON_BELT) * BELT_SPEED;
      const visible = t > 0 && turn >= 0 && age >= BAG_LIFTED && onBelt < BELT_RUN && (turn + 1) * BAG_SECONDS <= loadingLasts(service, shown.ground.services[service]);
      if (visible || P[o + 5] > 0) any = true;
      P[o + 5] = visible ? 1 : 0;
      if (!visible) continue;
      if (onBelt < 0) carriedBag(person, P, o);
      else layOnBelt(o, v, onBelt + 0.4);
    }
    return any;
  }
  function layOnBelt(o, v, d) {
    const {conveyor} = shapes,
      pitch = slope(conveyor, v),
      x = conveyor.x + d * Math.cos(pitch),
      c = Math.cos(v.heading * RAD),
      s = Math.sin(v.heading * RAD);
    P[o] = v.x + x * c;
    P[o + 1] = APRON_Y + conveyor.y + 0.02 + d * Math.sin(pitch);
    P[o + 2] = v.z + x * s;
    P[o + 3] = v.heading * RAD;
    P[o + 4] = pitch;
  }

  return {
    object: mesh,
    places: spots,
    /** What a camera must stay out of, see clampOutside(). */
    boxes,
    /** Moves everything to the shown state; true when a picture has to be drawn. `lift` places the bag in a person's hands. */
    update(shown, blink, night, lift) {
      let changed = !placed;
      moving = false;
      for (let i = 0; i < VEHICLE_IDS.length; i++) if (moveVehicle(i, shown, blink * (1.2 + 3 * night))) changed = true;
      placed = true;
      const resize = (at, size) => {
        if (P[at] !== size) {
          P[at] = size;
          changed = true;
        }
      };
      for (const {gone, size} of goes) resize(size, gone(shown) ? 0 : FIXED_SCALE);
      // The tractor that can push has a model of its own, see tug.mjs.
      for (let k = first[oldTug]; k <= last[oldTug]; k++) resize(k * 8 + 5, shown.ownTug ? 0 : 1);
      boxes[oldTug].hidden = shown.ownTug; // nor does it stand before a lamp any more
      if (moveBags(shown, lift)) changed = true;
      lamps[0].setScalar(0.05 + 1.6 * night);
      lamps[1].set(0.1 + 0.9 * night, 0.02 + 0.06 * night, 0.02 + 0.04 * night);
      lamps[2].setScalar(0.05 + 0.9 * night);
      const dark = darkness(uniforms);
      if (changed || dark !== lit) dazzle.follow(dark);
      lit = dark;
      return changed;
    },
    /** True while any vehicle drives, lifts or docks. */
    get moving() {
      return moving;
    },
    dispose() {
      stars?.remove(dazzle.stars);
      geometry.dispose();
      material.dispose();
      shadowMaterial.dispose();
    }
  };
}
