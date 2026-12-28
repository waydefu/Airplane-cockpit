// SPDX-License-Identifier: GPL-2.0-only
// What lies under the pointer at the stand: a box around every vehicle, person, cone and chock.
import * as THREE from "three";
import {APRON_Y, CHOCKS, CONES, CONES_TAKEN_AWAY, VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {CREW} from "./ground-crew-logic.mjs";
import {BUS, BUS_THING} from "./bus-logic.mjs";
import {PASSENGER} from "./passenger-logic.mjs";

const CONE = {name: "三角錐", text: "圍出翼尖、引擎和機尾的安全範圍，車輛不可越過。"};
const CHOCK = {name: "輪擋", text: "擋在輪胎前後，飛機停好後才不會滑動。"};
const RAD = Math.PI / 180,
  UP = new THREE.Vector3(0, 1, 0);

/** Distance along the ray to an upright box, Infinity when it misses. size: length, height, width. */
const local = new THREE.Ray(),
  box = new THREE.Box3(),
  hit = new THREE.Vector3();
export function distanceTo(ray, x, z, heading, size, raised = 0) {
  local.copy(ray);
  local.origin.x -= x;
  local.origin.y -= APRON_Y;
  local.origin.z -= z;
  local.origin.applyAxisAngle(UP, heading * RAD);
  local.direction.applyAxisAngle(UP, heading * RAD);
  box.min.set(-size[0] / 2, raised, -size[2] / 2);
  box.max.set(size[0] / 2, raised + size[1], size[2] / 2);
  return local.intersectBox(box, hit) ? hit.distanceTo(local.origin) : Infinity;
}

/** vehicles, people and passengers: from ground-vehicles, ground-people and passengers; shown: see ground-shown-logic.mjs; tug: see ground-tug.mjs. Returns {distance, name, text} or null. */
export function pickGround(ray, vehicles, people, passengers, shown, tug = null) {
  let distance = Infinity,
    found = null;
  const offer = (d, thing) => {
    if (d < distance) {
      distance = d;
      found = thing;
    }
  };
  VEHICLE_IDS.forEach((id, i) => {
    if (id === "tug" && shown.ownTug) return;
    const v = vehicles.places[i],
      [length, width, height] = VEHICLES[id].size;
    offer(distanceTo(ray, v.x, v.z, v.heading, [length, height, width]), VEHICLES[id]);
  });
  CREW.forEach((member, i) => {
    const s = people.spots[i];
    if (s.visible) offer(distanceTo(ray, s.x, s.z, s.heading, [0.6, member.seat ? 1.4 : 1.85, 0.6], s.y), member);
  });
  for (const s of passengers.spots) if (s.visible) offer(distanceTo(ray, s.x, s.z, s.heading, [0.6, 1.8 * s.looks.height, 0.6], s.y), PASSENGER);
  offer(distanceTo(ray, BUS.x, BUS.z, BUS.heading, [BUS.size[0], BUS.size[2], BUS.size[1]]), BUS_THING);
  const cones = shown.leaving ? [] : shown.ground.startClearance ? CONES.filter(cone => !CONES_TAKEN_AWAY.includes(cone)) : CONES;
  for (const cone of cones) offer(distanceTo(ray, ...cone, 0, [0.36, 0.75, 0.36]), CONE);
  tug?.pick(ray, distanceTo, offer);
  if (shown.chocks) for (const c of CHOCKS) offer(distanceTo(ray, c.x - c.facing * 0.12, c.z, 0, [0.3, 0.2, c.width]), CHOCK);
  return found && {distance, name: found.name, text: found.text};
}
