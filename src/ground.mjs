// SPDX-License-Identifier: GPL-2.0-only
// The ground crew and its equipment as seen from outside. Loaded on first use of an outside view.
// Reads the state and draws it; the rules are in ground-logic, ground-layout and ground-crew-logic.
import * as THREE from "three";
import {BUS} from "./bus-logic.mjs";
import {createBuses} from "./bus.mjs";
import {CREW} from "./ground-crew-logic.mjs";
import {createGroundCables} from "./ground-cables.mjs";
import {createShade} from "./ground-lines.mjs";
import {VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {createPeople, poseTable} from "./ground-people.mjs";
import {pickGround} from "./ground-pick.mjs";
import {createPassengers} from "./passengers.mjs";
import {busOpen} from "./passenger-logic.mjs";
import {createShown} from "./ground-shown-logic.mjs";
import {createGroundTug} from "./ground-tug.mjs";
import {TAKEN_OVER} from "./tug-people-logic.mjs";
import {createVehicles} from "./ground-vehicles.mjs";
import {download, readList, PRIORITY} from "./download.mjs";
import {pixelsOnGpu, setAnisotropy} from "./gpu-only.mjs";
import {picturesOf} from "./picture-levels.mjs";

const BASE = new URL("../public/assets/ground/", import.meta.url);
const ANISOTROPY = {low: 1, medium: 2, high: 8};

/** pictures: see textures.mjs. ship: the frame of the aircraft, see viewer-pose.mjs. */
export function createGround({renderer, tier = "medium", uniforms, pictures, ship, stars}) {
  const object = new THREE.Group(),
    shown = createShown();
  object.name = "ground";
  object.matrixAutoUpdate = false;
  let vehicles = null,
    people = null,
    passengers = null,
    buses = null,
    table = null, // the poses of the passengers
    cables = null,
    shade = null,
    map = null,
    body = null,
    tug = null,
    machine = null; // module tug.mjs, once the aircraft may leave
  let bytes = 0,
    clock = 0,
    motion = true,
    wasNight = -1,
    dirty = true,
    disposed = false,
    connected = false,
    standing = [], // everybody with a shade below the feet
    parked = []; // every vehicle with one

  /** Takes a mesh out of the file: its geometry with the data the build script stored beside it. */
  function geometryOf(gltf, name) {
    const mesh = gltf.scene.getObjectByName(name);
    mesh.geometry.userData = mesh.userData;
    map = mesh.material.map;
    mesh.material.dispose();
    return mesh.geometry;
  }

  async function load({signal, onProgress} = {}) {
    const lists = await Promise.all(["ground.json", "bus.json"].map(name => readList(new URL(name, BASE), signal)));
    const [file, small] = lists.map(({asset}) => ({url: new URL(asset.file, BASE), bytes: asset.bytes, sha256: asset.sha256, what: "地勤素材"}));
    bytes = file.bytes + small.bytes;
    const [data, busData] = await Promise.all([file, small].map(one => download(one.url, {...one, priority: PRIORITY.asked, signal, onProgress})));
    const {gltf: bus} = await pictures.model(busData.buffer, BASE.href), {gltf, missing} = await pictures.model(data.buffer, BASE.href);
    const [solid, panes] = ["bus", "panes"].map(name => geometryOf(bus, name));
    const equipment = geometryOf(gltf, "equipment");
    body = geometryOf(gltf, "person");
    if (missing || disposed || signal?.aborted) {
      for (const geometry of [equipment, body, solid, panes]) geometry.dispose();
      map?.dispose();
      if (missing && !disposed) throw missing;
      return;
    }
    vehicles = createVehicles({source: equipment, map, uniforms, stars});
    people = createPeople({source: body, map, uniforms, stars, hidden: (i, now) => now.takenOver && TAKEN_OVER.includes(CREW[i].id)});
    cables = createGroundCables({uniforms, vehicles, people});
    table = poseTable(body.userData);
    passengers = createPassengers({table, uniforms});
    buses = createBuses({solid, panes, map, uniforms});
    parked = [...vehicles.places, ...buses.places];
    shade = createShade(CREW.length + passengers.spots.length, uniforms, [...VEHICLE_IDS.map(id => VEHICLES[id].size), ...buses.places.map(() => BUS.size)], i => i < VEHICLE_IDS.length ? 0 : BUS.size[2] - .2);
    standing = [...people.spots, ...passengers.spots];
    object.add(vehicles.object, people.object, passengers.object, buses.object, cables.object, shade.object);
    api.leave(machine);
    api.setTier(tier);
    pixelsOnGpu(map);
    pictures.levels.add("outside", file, picturesOf(gltf, [map]));
    dirty = true;
  }

  const api = {
    object,
    /** Size of the download, 0 until it is known. */
    get bytes() {
      return bytes;
    },
    load,
    /** Vehicles a camera must stay out of, or undefined while loading; see clampOutside(). */
    get boxes() {
      return vehicles && [...vehicles.boxes, ...buses.boxes, ...tug ? [tug.box] : []];
    },
    /** The people as boxes that may stand in front of a lamp. */
    get bodies() {
      return tug ? [...people.bodies, ...tug.bodies] : people?.bodies || [];
    },
    /** True while a vehicle drives or lifts or somebody walks: the shared shadow map is then out of date. */
    get moving() {
      return !!vehicles && (vehicles.moving || people.walking || !!tug?.moving);
    },
    setState(state) {
      shown.state.ownTug = !!tug;
      shown.set(state);
      tug?.setState(state);
      connected = !!state.externalConnected;
      dirty = true;
    },
    /** Moves everything on by dt seconds; true when a new picture is needed. Does not allocate. outlook: what is in view. */
    update(dt, _height, outlook) {
      if (!vehicles) return false;
      shown.advance(dt);
      if (motion) clock = (clock + dt) % 100000;
      const night = uniforms.night.value,
        blink = motion ? Math.max(0, Math.sin(clock * 8) - 0.6) * 2.5 : 0.4;
      const walked = people.update(shown.state, clock, night, outlook), boarded = passengers.update(shown.state, outlook),
        opened = buses.update(busOpen(shown.state.ground.services.boarding), motion ? dt * shown.state.pace : 0);
      const drove = vehicles.update(shown.state, motion ? dt : 0, blink, night, people),
        pushed = !!tug?.update(dt, clock, blink, night, outlook);
      const changed = drove || pushed || opened || dirty || night !== wasNight;
      if (changed || walked || boarded) {
        cables.update(shown.state.ground.services, connected, shown.state.takenOver ? tug.lead : null);
        shade.update(parked, standing, shown.state.ownTug ? i => VEHICLE_IDS[i] === "tug" : undefined);
      }
      dirty = false;
      wasNight = night;
      return changed || (walked && people.seen) || (boarded && passengers.seen);
    },
    /** The aircraft leaves: module, tug.mjs, brings the tractor that can push. */
    leave(module) {
      machine = module;
      if (!machine || !vehicles || tug) return;
      tug = createGroundTug({module: machine, source: body, map, uniforms, ship, stars});
      object.add(tug.object);
      dirty = true;
    },
    /** For "reduced motion": the crew stands still; vehicles that are called still come and go. */
    setAmbientMotion(on) {
      motion = !!on;
      dirty = true;
    },
    setTier(id) {
      tier = id;
      if (map) setAnisotropy(renderer, map, Math.min(renderer.capabilities.getMaxAnisotropy(), ANISOTROPY[tier] || 1));
    },
    /** What the pointer is on: {distance, name, text} or null. */
    pick(raycaster) {
      return vehicles && object.visible ? pickGround(raycaster.ray, vehicles, people, passengers, shown.state, tug) : null;
    },
    dispose() {
      disposed = true;
      pictures.levels.remove([map]);
      for (const part of [vehicles, people, passengers, buses, table, cables, shade, tug]) part?.dispose();
      map?.dispose();
      object.clear();
      vehicles = tug = null;
    }
  };
  return api;
}
