// SPDX-License-Identifier: GPL-2.0-only
// Draws all equipment with one draw call. Every moving part has a number; the vertex shader reads where that part is.
// Which vehicle uses which model is in ground-layout.mjs; what the parts do is in POSE; bags, chocks, ladder and trolley are in ground-tools.mjs.
import * as THREE from "three";
import {createOutsideMaterial, createShadowMaterial} from "./outside-material.mjs";
import {FIXED_SCALE, assemble} from "./ground-assemble.mjs";
import {createShare} from "./ground-ease-logic.mjs";
import {createGlow} from "./ground-glow.mjs";
import {LAMP_KINDS, lampsOf} from "./ground-lamps-logic.mjs";
import {APRON_Y, VEHICLES, VEHICLE_IDS, placeVehicle} from "./ground-layout.mjs";
import {createVehicleStars} from "./ground-stars.mjs";
import {TOOLS, createTools} from "./ground-tools.mjs";
import {curtainOpen} from "./ground-tools-logic.mjs";
import {darkness} from "./lamp-stars-logic.mjs";

const RAD = Math.PI / 180;
const BRIDGE_SLIDE = 2.05, // metres the bridge of the catering truck moves out
  CURTAIN_SLIDE = 0.95; // and the curtain of a baggage cart
/** What a vehicle does that must not leap when its crew is sent away. */
const LIFTS = ["raise", "bridge"];
/** Names of the parts that are taken away, and whether each is gone in a state of ground-shown-logic.mjs. */
const GOES = {
  away: s => s.ground.startClearance || s.leaving,
  cones: s => s.leaving,
  chocks: s => !s.chocks
};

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
      out.x = -BRIDGE_SLIDE * (1 - v.bridge);
    } else if (name === "armA" || name === "armB") {
      out.y = (scissor.joint + floor - 0.12) / 2;
      out.pitch = Math.asin((floor - 0.12 - scissor.joint) / scissor.arm) * (name === "armA" ? 1 : -1);
    }
  },
  loader(name, v, {conveyor}, out) {
    if (name === "conveyor") out.pitch = conveyor.low + (conveyor.high - conveyor.low) * v.raise;
  },
  cart(name, v, _, out) {
    if (name === "curtain") out.x = -CURTAIN_SLIDE * v.open;
  }
};

/** source: geometry of "equipment" in ground.glb; map: its picture sheet; uniforms: light shared by the outside views; stars: see lamp-stars.mjs. */
export function createVehicles({source, map, uniforms, stars = null}) {
  const {geometry, parts} = assemble(source, source.userData.models, TOOLS),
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
  const lamps = Array.from({length: LAMP_KINDS * VEHICLE_IDS.length}, () => new THREE.Vector3());
  const material = createOutsideMaterial({map, surface: true, vertexColors: true, lamps, vertex}, uniforms),
    shadowMaterial = createShadowMaterial({vertex});
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "ground:equipment";
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = true;
  mesh.userData.shadowMaterial = shadowMaterial;

  const spots = VEHICLE_IDS.map(() => ({x: 0, z: 0, heading: 0, raise: 0, docked: 0, bridge: 0, open: 0, moving: false})),
    rolled = new Float64Array(VEHICLE_IDS.length);
  const first = VEHICLE_IDS.map(id => parts.findIndex(p => p.vehicle === id)),
    last = VEHICLE_IDS.map(id => parts.findLastIndex(p => p.vehicle === id));
  const lifts = VEHICLE_IDS.map(() => Object.fromEntries(LIFTS.map(name => [name, createShare()])));
  const docks = VEHICLE_IDS.map(createShare);
  const shift = {x: 0, y: 0, pitch: 0},
    lights = VEHICLE_IDS.map(() => ({head: 0, tail: 0, work: 0, beacon: 0})),
    glow = createGlow(VEHICLE_IDS, uniforms);
  mesh.add(glow.object);
  parts.forEach((_, i) => {
    P[i * 8 + 1] = APRON_Y;
    P[i * 8 + 5] = 1;
  });
  const tools = createTools({P, first: parts.findIndex(p => p.model === TOOLS[0]), shapes, spots});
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

  /** One vehicle with all its parts; true when it looks different from before. dt: seconds since then. */
  function moveVehicle(i, shown, dt, blink, night) {
    const id = VEHICLE_IDS[i],
      lasts = dt * (shown.pace || 1),
      v = spots[i],
      stay = shown.ground.services[VEHICLES[id].service],
      {x, z, raise, docked, bridge, open} = v;
    placeVehicle(id, stay, v, dock => docks[i].follow(dock, lasts));
    v.open = curtainOpen(id, stay);
    for (const name of LIFTS) v[name] = lifts[i][name].follow(v[name], lasts);
    const driven = v.x !== x || v.z !== z,
      busy = placed && (driven || raise !== v.raise || docked !== v.docked || bridge !== v.bridge || open !== v.open),
      ahead = (v.x - x) * Math.cos(v.heading * RAD) + (v.z - z) * Math.sin(v.heading * RAD);
    const relit = shine(i, lampsOf(id, stay, {driven: driven && placed, back: ahead < -1e-4, lifting: busy && !driven}, lights[i]), blink, night);
    if (!busy && placed) return relit;
    if (busy) {
      moving = true;
      rolled[i] += ahead;
    }
    for (let k = first[i]; k <= last[i]; k++) movePart(k, v, rolled[i]);
    return true;
  }
  /** Lights the lamps of a vehicle; true when one of them looks different. */
  function shine(i, {head, tail, work, beacon}, blink, night) {
    const at = i * LAMP_KINDS;
    const set = (k, r, g, b) => {
      const lamp = lamps[at + k],
        other = Math.abs(lamp.x - r) > 1e-3 || Math.abs(lamp.y - g) > 1e-3;
      lamp.set(r, g, b);
      return other;
    };
    const h = 0.05 + head * (0.5 + 1.6 * night),
      t = 0.1 + tail * (0.5 + 0.9 * night),
      w = 0.05 + work * (0.15 + 1.1 * night),
      f = beacon * blink;
    const any = [set(0, h, h, h), set(1, t, 0.12 * t, 0.1 * t), set(2, w, w, w * 0.92), set(3, 3 * f, 1.6 * f, 0.3 * f)];
    return any.includes(true);
  }

  return {
    object: mesh,
    places: spots,
    /** What a camera must stay out of, see clampOutside(). */
    boxes,
    /** Moves everything to the shown state after dt seconds; true when a picture has to be drawn. people: see ground-people.mjs; they carry things. */
    update(shown, dt, blink, night, people) {
      let changed = !placed;
      moving = false;
      for (let i = 0; i < VEHICLE_IDS.length; i++) if (moveVehicle(i, shown, dt, blink * (1.2 + 3 * night), night)) changed = true;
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
      if (tools.update(shown, people)) changed = true;
      const dark = darkness(uniforms);
      if (changed || dark !== lit) {
        dazzle.follow(dark);
        glow.update(spots, lights, Math.min(1, blink), dark);
      }
      lit = dark;
      return changed;
    },
    /** True while any vehicle drives, lifts or docks. */
    get moving() {
      return moving;
    },
    dispose() {
      stars?.remove(dazzle.stars);
      glow.dispose();
      geometry.dispose();
      material.dispose();
      shadowMaterial.dispose();
    }
  };
}
