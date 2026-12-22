// SPDX-License-Identifier: GPL-2.0-only
// What lies under the pointer at the stand: a box around every vehicle, person, cone and chock.
import * as THREE from "three";
import {APRON_Y, CHOCKS, CONES, CONES_TAKEN_AWAY, VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {CREW} from "./ground-crew-logic.mjs";

const CONE = {name: "三角錐", text: "圍出翼尖、引擎和機尾的安全範圍，車輛不可越過。"};
const CHOCK = {name: "輪擋", text: "擋在輪胎前後，飛機停好後才不會滑動。"};
const RAD = Math.PI / 180,
  UP = new THREE.Vector3(0, 1, 0);

/** Distance along the ray to an upright box, Infinity when it misses. size: length, height, width. */
const local = new THREE.Ray(),
  box = new THREE.Box3(),
  hit = new THREE.Vector3();
function distanceTo(ray, x, z, heading, size, raised = 0) {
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

/** vehicles and people: from ground-vehicles and ground-people; cleared: the stand is ready for a start. Returns {distance, name, text} or null. */
export function pickGround(ray, vehicles, people, cleared) {
  let distance = Infinity,
    found = null;
  const offer = (d, thing) => {
    if (d < distance) {
      distance = d;
      found = thing;
    }
  };
  VEHICLE_IDS.forEach((id, i) => {
    const v = vehicles.places[i],
      [length, width, height] = VEHICLES[id].size;
    offer(distanceTo(ray, v.x, v.z, v.heading, [length, height, width]), VEHICLES[id]);
  });
  CREW.forEach((member, i) => {
    const s = people.spots[i];
    if (s.visible) offer(distanceTo(ray, s.x, s.z, s.heading, [0.6, member.seat ? 1.4 : 1.85, 0.6], s.y), member);
  });
  for (const cone of CONES) if (!cleared || !CONES_TAKEN_AWAY.includes(cone)) offer(distanceTo(ray, ...cone, 0, [0.36, 0.75, 0.36]), CONE);
  for (const c of CHOCKS) offer(distanceTo(ray, c.x - c.facing * 0.12, c.z, 0, [0.3, 0.2, c.width]), CHOCK);
  return found && {distance, name: found.name, text: found.text};
}
