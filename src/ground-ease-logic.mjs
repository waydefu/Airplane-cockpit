// SPDX-License-Identifier: GPL-2.0-only
// When a crew is sent away in the middle of its work the rules skip what is left of it. The picture must not leap then: vehicles let down what they had
// lifted, and people walk the rest of their way. Pure rules, no three.js.
import {P, easeInto, walkPose} from "./person-pose-logic.mjs";

const LOWERS = .22, LEAP = .35; // of the whole way: in a second; more than it ever moves between two pictures
/** Something from 0 to 1 that does not leap. follow(is, dt) returns what is shown; dt: seconds since the last one, 0 when nothing moves by itself. */
export function createShare() {
  let before = null, off = 0;
  return {follow(is, dt) {
    if (before !== null && dt && Math.abs(is - before) > LEAP) off += before - is;
    before = is;
    off = dt ? Math.sign(off) * Math.max(0, Math.abs(off) - LOWERS * dt) : 0;
    return is + off;
  }};
}

const LEAPS = 1.6, HURRIES = 3, FAR = 30; // metres; m/s; metres: more than anybody walks between two pictures, however long that is; more than anybody walks in such a case
const PACE = 1.7;            // m/s
/** For each of `count` people: where they were, and how far they still are from where they should be. */
export function createEase(count) {
  const people = Array.from({length: count}, () => ({known: false, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, whole: 0, left: 0}));
  /** dt: seconds of the visit since the last picture, more in fast time; spot: as placePerson() has written it; it is changed while that person is on the way there. */
  return function ease(i, spot, dt, height) {
    const p = people[i], jump = Math.hypot(spot.x - p.x, spot.z - p.z);
    if (p.known && spot.visible && dt && jump > Math.max(LEAPS, HURRIES * dt) && jump < FAR) {
      const dx = p.x + p.dx - spot.x, dz = p.z + p.dz - spot.z;
      Object.assign(p, {dx, dz, dy: p.y + p.dy - spot.y, whole: Math.hypot(dx, dz)});
      p.left = p.whole;
    }
    Object.assign(p, {known: spot.visible, x: spot.x, y: spot.y, z: spot.z});
    if (!spot.visible || !dt) p.left = 0;
    if (p.left > 0) {
      p.left = Math.max(0, p.left - PACE * dt);
      const share = p.left / p.whole;
      spot.x += p.dx * share;
      spot.z += p.dz * share;
      spot.y += p.dy * Math.max(0, share * 2 - 1);
      if (p.left > 0) {
        const pose = spot.a;
        spot.heading = Math.atan2(-p.dz, -p.dx) * 180 / Math.PI;
        walkPose(spot, p.whole - p.left, height);
        easeInto(spot, pose === P.sit ? P.stand : pose, Math.min(p.left, p.whole - p.left) / .3);
        spot.arms = -1;
        spot.armed = 0;
        return;
      }
    }
    p.dx = p.dy = p.dz = 0;
  };
}
