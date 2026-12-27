// SPDX-License-Identifier: GPL-2.0-only
// Where the walk-round stops: around the aircraft clockwise from the left of the nose, the way it is done (docs/REFERENCES.zh-TW.md section 17).
// Which places are left out and from where the camera looks is our own choice, 示意. Frame and fields as in views-outside.mjs: p camera, t what it
// looks at, f field of view; tall: the same for a phone held upright, where the card of walk.mjs covers the lower part of the picture.
//
// Every place is free of the aircraft and of all vehicles at work, and what the captain looks at is not hidden by them: tests/walk.test.mjs.
const stop = (id, title, p, t, f, tall, orbit = {min: 1.5, max: 14}) => Object.freeze({
  id, title, place: "outside", p: Object.freeze(p), t: Object.freeze(t), f,
  orbit: Object.freeze(orbit), radius: .5, // the subject is near: no moving back until the whole aircraft is in the picture
  tall: Object.freeze({p: Object.freeze(tall[0]), t: Object.freeze(tall[1])})
});
export const WALK = Object.freeze([
  stop("walkNose", "機鼻", [-5.4, -2.2, 4.6], [-.4, -1, .5], 45, [[-6, -2.3, 5.2], [.1, -1.7, .7]]),
  stop("walkNoseGear", "前起落架", [-.9, -3.1, 2.7], [2.7, -3.4, 0], 50, [[-1.5, -3.1, 2.7], [2.7, -3.6, 0]]),
  stop("walkForwardHold", "右前機身", [8.9, -2.3, -8.6], [5.2, -1.3, -2], 56, [[8.9, -2.3, -8.8], [5.4, -2, -2]]),
  stop("walkEngine2", "2 號引擎", [8, -2.9, -10.2], [10, -2.7, -5.9], 55, [[8, -2.9, -10.4], [9.9, -3.1, -5.9]]),
  stop("walkRightWing", "右翼", [17.8, -2.9, -15.4], [13.6, -.8, -10.4], 60, [[17.8, -2.9, -15.8], [13.6, -1.6, -10.6]]),
  stop("walkRightGear", "右主起落架", [17.6, -3.1, -8.2], [15.4, -3.6, -3.4], 50, [[17.6, -3.1, -8.4], [15.4, -4, -3.4]]),
  stop("walkAftHold", "右後機身", [26.6, -2.4, -7.9], [21, -1.4, -2], 54, [[26.6, -2.4, -7.9], [21, -2.2, -2]]),
  stop("walkTail", "機尾與 APU", [40.5, -2.4, -8.5], [33, .8, 0], 52, [[41, -2.4, -9.5], [33, -.4, 0]]),
  stop("walkLeftGear", "左主起落架", [17.8, -3.1, 8.2], [15.4, -3.6, 3.4], 50, [[17.8, -3.1, 8.6], [15.4, -4, 3.4]]),
  stop("walkLeftWing", "左翼", [24.5, .4, 16.8], [17.2, -.7, 8.6], 55, [[25, .6, 18], [17.2, -2, 8.6]]),
  stop("walkEngine1", "1 號引擎", [6.4, -2.9, 10.4], [10.2, -2.3, 5.9], 48, [[6.4, -2.9, 10.8], [10.2, -3, 5.9]]),
  // Back at the front, with the whole aircraft in the picture. Only a phone held upright has to look across the service road for that.
  stop("walkWhole", "繞完一圈", [-6.9, -1, 14], [4.5, -1.4, 0], 50, [[-22, 2.6, 39.2], [-3.3, -4, 19.4]], {min: 8, max: 58})
]);
/** {id: view}, for the table of outside views. */
export const WALK_VIEWS = Object.freeze(Object.fromEntries(WALK.map(view => [view.id, view])));
