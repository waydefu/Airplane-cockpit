// SPDX-License-Identifier: GPL-2.0-only
// The ground crew and its equipment as seen from outside. Loaded on first use of an outside view.
// Reads the state and draws it; the rules are in ground-logic, ground-layout and ground-crew-logic.
import * as THREE from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {KTX2Loader} from "three/addons/loaders/KTX2Loader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {CREW} from "./ground-crew-logic.mjs";
import {createGroundCables} from "./ground-cables.mjs";
import {createShade} from "./ground-lines.mjs";
import {createPeople} from "./ground-people.mjs";
import {pickGround} from "./ground-pick.mjs";
import {createShown} from "./ground-shown-logic.mjs";
import {createVehicles} from "./ground-vehicles.mjs";
import {download, PRIORITY} from "./download.mjs";

const BASE = new URL("../public/assets/ground/", import.meta.url);
// Size and checksum of ground.glb. scripts/build-ground.mjs writes both lines; a test compares them.
export const GROUND_BYTES = 743692;
export const GROUND_SHA256 = "906fb0134ff8d6c0333d36645055c4b946f85a98ffd24aa523bbefcb766ccbb6";
const ANISOTROPY = {low: 1, medium: 2, high: 8};

export function createGround({renderer, tier = "medium", uniforms}) {
  const object = new THREE.Group(),
    shown = createShown();
  object.name = "ground";
  object.matrixAutoUpdate = false;
  let vehicles = null,
    people = null,
    cables = null,
    shade = null,
    map = null;
  let clock = 0,
    motion = true,
    wasNight = -1,
    dirty = true,
    disposed = false,
    connected = false;

  /** Takes a mesh out of the file: its geometry with the data the build script stored beside it. */
  function geometryOf(gltf, name) {
    const mesh = gltf.scene.getObjectByName(name);
    mesh.geometry.userData = mesh.userData;
    map = mesh.material.map;
    mesh.material.dispose();
    return mesh.geometry;
  }

  async function load({signal, onProgress} = {}) {
    const data = await download(new URL("ground.glb", BASE), {
      bytes: GROUND_BYTES,
      sha256: GROUND_SHA256,
      what: "地勤素材",
      priority: PRIORITY.outside,
      signal,
      onProgress
    });
    const basis = new URL("libs/basis/", import.meta.resolve("three/addons/")).href;
    const ktx2 = new KTX2Loader().setTranscoderPath(basis).setWorkerLimit(1).detectSupport(renderer);
    try {
      const gltf = await new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder).parseAsync(data.buffer, BASE.href);
      const equipment = geometryOf(gltf, "equipment"),
        body = geometryOf(gltf, "person");
      if (disposed || signal?.aborted) {
        equipment.dispose();
        body.dispose();
        map.dispose();
        return;
      }
      vehicles = createVehicles({source: equipment, map, uniforms});
      people = createPeople({source: body, map, uniforms});
      cables = createGroundCables({uniforms, vehicles, people});
      shade = createShade(CREW.length, uniforms);
      object.add(vehicles.object, people.object, cables.object, shade.object);
      api.setTier(tier);
      dirty = true;
    } finally {
      ktx2.dispose();
    }
  }

  const api = {
    object,
    bytes: GROUND_BYTES,
    load,
    /** Vehicles a camera must stay out of, or undefined while loading; see clampOutside(). */
    get boxes() {
      return vehicles?.boxes;
    },
    /** True while a vehicle drives or lifts or somebody walks: the shared shadow map is then out of date. */
    get moving() {
      return !!vehicles && (vehicles.moving || people.walking);
    },
    setState(state) {
      shown.set(state);
      connected = !!state.externalConnected;
      dirty = true;
    },
    /** Moves everything on by dt seconds; true when a new picture is needed. Does not allocate. */
    update(dt) {
      if (!vehicles) return false;
      shown.advance(dt);
      if (motion) clock = (clock + dt) % 100000;
      const night = uniforms.night.value,
        blink = motion ? Math.max(0, Math.sin(clock * 8) - 0.6) * 2.5 : 0.4;
      const walked = people.update(shown.state, clock, night);
      const drove = vehicles.update(shown.state, blink, night, people.holdBag);
      const changed = walked || drove || dirty || night !== wasNight;
      if (changed) {
        cables.update(shown.state.ground.services, connected);
        shade.update(vehicles.places, people.spots);
      }
      dirty = false;
      wasNight = night;
      return changed;
    },
    /** For "reduced motion": the crew stands still; vehicles that are called still come and go. */
    setAmbientMotion(on) {
      motion = !!on;
      dirty = true;
    },
    setTier(id) {
      tier = id;
      if (map) {
        map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), ANISOTROPY[tier] || 1);
        map.needsUpdate = true;
      }
    },
    /** What the pointer is on: {distance, name, text} or null. */
    pick(raycaster) {
      return vehicles && object.visible ? pickGround(raycaster.ray, vehicles, people, shown.state.ground.startClearance) : null;
    },
    dispose() {
      disposed = true;
      for (const part of [vehicles, people, cables, shade]) part?.dispose();
      map?.dispose();
      object.clear();
      vehicles = null;
    }
  };
  return api;
}
