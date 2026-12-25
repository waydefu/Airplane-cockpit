// SPDX-License-Identifier: GPL-2.0-only
// Draws the tractor with its tow bar where tug-logic.mjs says: body, bar and wheels, three draw calls. Fetched with the
// departure; ground.mjs of the outside views puts it into the scene. The shapes are in tug-model.mjs.
import * as THREE from "three";
import {OUR_STAND} from "./airport-logic.mjs";
import {runwayPose} from "./environment-logic.mjs";
import {TUG} from "./tug-drive-logic.mjs";
import {newTugPlace, tugPlan} from "./tug-logic.mjs";
import {letters, towBar, tractorBody, wheel} from "./tug-model.mjs";

const NAMES = {tug: {name: "航機拖車", text: "用拖桿接上鼻輪，把飛機推離停機位。車型、塗裝和公司名都是示意。"}, bar: {name: "拖桿", text: "一端扣住鼻輪，一端插在拖車上；太用力時插銷會先斷，保護鼻輪。"}};
const RAISED = .17; // metres that the small wheels of the bar are lifted while it hangs between aircraft and tractor

/** apron: height of the ground. createMaterial, createShadowMaterial: of outside-material.mjs, with uniforms, the light it shares. */
export function createTug({uniforms, apron, createMaterial, createShadowMaterial}) {
  const plan = tugPlan(OUR_STAND), at = newTugPlace(plan.kind), object = new THREE.Group(), picture = letters(), spot = [0, 0, 0];
  const lamps = [0, 1, 2].map(() => new THREE.Vector3());
  const material = createMaterial({map: picture, surface: true, vertexColors: true, lamps}, uniforms), shadowMaterial = createShadowMaterial();
  const add = mesh => {
    mesh.castShadow = true; mesh.userData.shadowMaterial = shadowMaterial; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    return object.add(mesh), mesh;
  };
  const body = add(new THREE.Mesh(tractorBody(), material)), bar = add(new THREE.Mesh(towBar(), material)), wheels = add(new THREE.InstancedMesh(wheel(), material, 6));
  object.name = "ground:tug"; object.matrixAutoUpdate = false;
  const place = {x: 0, z: 0, heading: 0, raise: 0}, barPlace = {x: 0, z: 0, heading: 0};
  const turn = new THREE.Matrix4(), own = new THREE.Matrix4(), size = new THREE.Vector3();
  let before = "";

  /** Puts u, v, heading of the runway frame into the scene: degrees from +x towards +z, as all vehicles of the stand. */
  function toScene({u, v, heading}, out) {
    runwayPose([u, v, heading], spot);
    out.x = spot[0]; out.z = spot[1]; out.heading = 180 - spot[2] * 180 / Math.PI;
    return out;
  }
  const lay = (matrix, {x, z, heading}) => matrix.makeRotationY(-heading * Math.PI / 180).setPosition(x, apron, z);
  /** Wheel i on `parent`, at x, z with this radius, turned about its upright axis and rolled. */
  function putWheel(i, parent, x, y, z, radius, steer, rolled, width) {
    own.makeRotationY(-steer).multiply(turn.makeRotationZ(-rolled / radius)).scale(size.set(radius, radius, width)).setPosition(x, y, z).premultiply(parent);
    wheels.setMatrixAt(i, own);
  }
  return {
    object, place, bar: barPlace,
    /** What a camera must stay out of. */
    box: {place, size: [2 * TUG.hitch, TUG.width, TUG.height + .2], raisedBy: 0},
    /** How bright its beacon is now. */
    flash: lamps[2],
    /** Whether it needs the service road before the stand now, or will before long. */
    get needsRoad() {return at.needsRoad;},
    /** now: {stage, seconds, way}. blink, night: as for the other vehicles. True if it looks different from before. */
    update({stage, seconds, way}, blink, night) {
      plan.place(stage, seconds, way, at);
      toScene(at, place); toScene(at.bar, barPlace);
      lamps[2].set(3, 1.5, .2).multiplyScalar(at.beacon ? blink * (1.2 + 3 * night) : 0);
      const looks = [place.x, place.z, place.heading, barPlace.x, barPlace.z, barPlace.heading, at.bar.wheels, at.steer].map(x => x.toFixed(4)).join() + (at.beacon ? blink : "") + night;
      if (looks === before) return false;
      before = looks;
      lamps[0].setScalar(.05 + 1.6 * night); lamps[1].set(.1 + .9 * night, .02 + .06 * night, .02 + .04 * night);
      lay(body.matrix, place); lay(bar.matrix, barPlace);
      body.matrixWorldNeedsUpdate = bar.matrixWorldNeedsUpdate = true;
      for (let i = 0; i < 4; i++) {
        const front = i < 2, side = i % 2 ? -1 : 1;
        putWheel(i, body.matrix, (front ? 1 : -1) * TUG.wheelbase / 2, TUG.wheelRadius, side * TUG.track / 2, TUG.wheelRadius, front ? at.steer : at.rearSteer, at.rolled, TUG.wheelRadius);
      }
      for (const i of [4, 5]) putWheel(i, bar.matrix, TUG.bar - TUG.barWheels, TUG.barWheelRadius + RAISED * (1 - at.bar.wheels), i % 2 ? -.2 : .2, TUG.barWheelRadius, 0, at.bar.rolled, TUG.barWheelRadius);
      wheels.instanceMatrix.needsUpdate = true;
      return true;
    },
    /** offer(distance, thing) for what the ray meets; distanceTo: see ground-pick.mjs. */
    pick(ray, distanceTo, offer) {
      offer(distanceTo(ray, place.x, place.z, place.heading, [TUG.length, TUG.height, TUG.width]), NAMES.tug);
      const a = barPlace.heading * Math.PI / 180, half = TUG.bar / 2;
      offer(distanceTo(ray, barPlace.x + Math.cos(a) * half, barPlace.z + Math.sin(a) * half, barPlace.heading, [TUG.bar - 1, .65, .4]), NAMES.bar);
    },
    dispose() {
      for (const mesh of [body, bar, wheels]) mesh.geometry.dispose();
      wheels.dispose(); material.dispose(); shadowMaterial.dispose(); picture.dispose();
    }
  };
}
