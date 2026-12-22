// SPDX-License-Identifier: GPL-2.0-only
// The poses of the ground crew. Hands and feet are given as points; elbows and knees follow. Frame: see people.mjs.
import {add, cross, dot, scale, sub, unit} from "./mesh.mjs";
import {B, REST, side} from "./people.mjs";

const RAD = Math.PI / 180;
const FEET = {L: [0, 0.09, -0.105, 0], R: [0, 0.09, 0.105, 0]},
  ARMS = {L: [0.05, 0.885, -0.25], R: [0.05, 0.885, 0.25]};
/**
 * Start signal: the right hand circles at head height, the left arm is raised and points to his left or, across, to his
 * right. The wands must stay apart: crossed they mean "stop".
 */
const circle = (i, across) => {
  const a = (i * Math.PI) / 2;
  return {
    hands: {
      R: [0.16 + Math.cos(a) * 0.1, 1.72, (across ? 0.54 : 0.36) + Math.sin(a) * 0.1],
      L: across ? [0.3, 1.92, -0.05] : [0.22, 1.88, -0.46]
    },
    head: [-4, across ? 18 : -18]
  };
};
function walk(i) {
  const foot = phase => {
    // one leg: on the ground for 60 % of the cycle, then swinging forward
    const t = ((phase % 1) + 1) % 1;
    if (t < 0.6) {
      const u = t / 0.6;
      return [
        0.4 - 0.864 * u,
        0.09 + (u > 0.7 ? ((u - 0.7) / 0.3) * 0.085 : 0),
        u < 0.15 ? 14 * (1 - u / 0.15) : u > 0.7 ? (-32 * (u - 0.7)) / 0.3 : 0
      ];
    }
    const u = (t - 0.6) / 0.4,
      e = u * u * (3 - 2 * u);
    return [-0.464 + 0.864 * e, 0.175 + Math.sin(u * Math.PI) * 0.055 - 0.085 * u, -32 + 46 * e];
  };
  const p = i / 8,
    L = foot(p),
    R = foot(p + 0.5),
    swing = Math.cos(p * Math.PI * 2);
  return {
    hip: [0, -0.028 + 0.016 * Math.cos(p * Math.PI * 4 + Math.PI), 0],
    chest: [4, 7 * swing, 0],
    feet: {L: [L[0] - 0.02, L[1], -0.085, L[2]], R: [R[0] - 0.02, R[1], 0.085, R[2]]},
    hands: {L: [0.05 - 0.2 * swing, 0.92 + 0.03 * Math.abs(swing), -0.26], R: [0.05 + 0.2 * swing, 0.92 + 0.03 * Math.abs(swing), 0.26]}
  };
}
/** hip: shift of the pelvis; chest: [pitch, yaw, roll] degrees; head: [pitch, yaw]. Names as in POSES of ground-crew-logic.mjs. */
export const POSE_SHAPES = {
  stand: {},
  shift: {
    hip: [0, -0.012, 0.035],
    chest: [1, 8, 2],
    head: [0, 14],
    hands: {L: [0.05, 0.885, -0.24], R: [0.075, 1.04, 0.225]},
    feet: {L: [0.05, 0.09, -0.14, 0], R: [-0.02, 0.09, 0.1, 0]}
  },
  talk: {hands: {R: [0.1, 1.56, 0.165], L: [0.24, 1.1, -0.12]}, head: [4, -10]},
  ...Object.fromEntries(Array.from({length: 8}, (_, i) => ["walk" + i, walk(i)])),
  sit: {
    hip: [0, -0.45, 0],
    chest: [5, 0, 0],
    hands: {L: [0.42, 0.68, -0.15], R: [0.42, 0.68, 0.15]},
    feet: {L: [0.44, 0.09, -0.15, 10], R: [0.44, 0.09, 0.15, 10]}
  },
  grab: {
    hip: [-0.1, -0.13, 0],
    chest: [42, 0, 0],
    head: [-16, 0],
    hands: {L: [0.52, 0.7, -0.24], R: [0.52, 0.7, 0.24]},
    feet: {L: [0.1, 0.09, -0.16, 0], R: [-0.1, 0.09, 0.16, 0]}
  },
  carry: {
    hip: [0, -0.02, 0],
    chest: [-5, 0, 0],
    hands: {L: [0.33, 1.0, -0.21], R: [0.33, 1.0, 0.21]},
    feet: {L: [0.05, 0.09, -0.13, 0], R: [-0.07, 0.09, 0.13, 0]}
  },
  place: {
    hip: [-0.05, -0.06, 0],
    chest: [22, 0, 0],
    head: [-6, 0],
    hands: {L: [0.54, 0.97, -0.23], R: [0.54, 0.97, 0.23]},
    feet: {L: [0.1, 0.09, -0.14, 0], R: [-0.1, 0.09, 0.14, 0]}
  },
  operate: {chest: [6, 0, 0], head: [12, -8], hands: {R: [0.42, 1.12, 0.12], L: [0.05, 0.885, -0.25]}},
  circle0: circle(0, false),
  circle1: circle(1, false),
  circle2: circle(2, false),
  circle3: circle(3, false),
  across0: circle(0, true),
  across1: circle(1, true),
  across2: circle(2, true),
  across3: circle(3, true),
  thumb: {hands: {R: [0.3, 1.45, 0.46]}},
  reach: {
    chest: [-6, 0, 0],
    head: [-34, 0],
    hands: {L: [0.34, 1.8, -0.07], R: [0.36, 1.83, 0.07]},
    feet: {L: [0.1, 0.09, -0.12, 0], R: [-0.12, 0.09, 0.12, 0]}
  },
  look: {chest: [2, -14, 0], head: [2, -34], hands: {L: [0.05, 0.885, -0.24], R: [0.05, 0.885, 0.25]}},
  hold: {head: [-14, 10], hands: {R: [0.3, 1.18, 0.12], L: [0.27, 1.12, -0.1]}}
};

const rotation = (x, y, z) => {
  // columns are the images of the three axes; angles in degrees, first about y, then z, then x
  const [a, b, c] = [x, y, z].map(v => v * RAD),
    m = (p, q) => [0, 1, 2].map(i => [0, 1, 2].map(j => p[i][0] * q[0][j] + p[i][1] * q[1][j] + p[i][2] * q[2][j]));
  const X = [
      [1, 0, 0],
      [0, Math.cos(a), -Math.sin(a)],
      [0, Math.sin(a), Math.cos(a)]
    ],
    Y = [
      [Math.cos(b), 0, Math.sin(b)],
      [0, 1, 0],
      [-Math.sin(b), 0, Math.cos(b)]
    ],
    Z = [
      [Math.cos(c), -Math.sin(c), 0],
      [Math.sin(c), Math.cos(c), 0],
      [0, 0, 1]
    ];
  return m(Y, m(Z, X));
};
const turn = (m, p) => m.map(row => dot(row, p));
/** Rows of the 3 x 4 matrix that moves rest point `from` to `to` with rotation m. */
const matrix = (m, from, to) => m.map((row, i) => [...row, to[i] - dot(row, from)]);
/** Rotation that takes one direction (and roughly one side direction) to another. */
function between(a, sideA, b, sideB) {
  const frame = (d, s) => {
      const x = unit(d),
        z = unit(cross(x, s)),
        y = cross(z, x);
      return [x, y, z];
    },
    P = frame(a, sideA),
    Q = frame(b, sideB);
  return [0, 1, 2].map(i => [0, 1, 2].map(j => P[0][j] * Q[0][i] + P[1][j] * Q[1][i] + P[2][j] * Q[2][i]));
}
function limb(root, target, l1, l2, pole) {
  const d = sub(target, root),
    reach = Math.min(Math.hypot(...d), (l1 + l2) * 0.9985),
    along = unit(d),
    end = add(root, scale(along, reach));
  const x = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach),
    h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
    out = unit(sub(pole, scale(along, dot(pole, along))));
  return [add(root, add(scale(along, x), scale(out, h))), end];
}
/** 15 matrices of 12 numbers, in the order of BONES. */
export function poseMatrices(shape) {
  const {hip = [0, 0, 0], chest = [0, 0, 0], head = [0, 0], hands = {}, feet = {}} = shape,
    out = [];
  const pelvis = rotation(0, 0, -chest[0] * 0.25),
    centre = [0, 0.9, 0],
    atPelvis = p => add(add(turn(pelvis, sub(p, centre)), centre), hip);
  const spine = rotation(chest[2], -chest[1], -chest[0]),
    waist = atPelvis(REST.waist),
    atChest = p => add(turn(spine, sub(p, REST.waist)), waist),
    neck = atChest(REST.neck);
  const skull = rotation(0, -chest[1] * 0.3 - head[1], -chest[0] * 0.35 - head[0]);
  out[B.pelvis] = matrix(pelvis, centre, add(centre, hip));
  out[B.chest] = matrix(spine, REST.waist, waist);
  out[B.head] = matrix(skull, REST.neck, neck);
  for (const k of ["L", "R"]) {
    const s = side[k],
      r = name => REST[name + k],
      length = (a, b) => Math.hypot(...sub(b, a));
    const shoulder = atChest(r("shoulder")),
      target = hands[k] || ARMS[k],
      polar = target[1] > 1.3 ? [-0.35, -0.6, s * 0.8] : [-1, -0.15, s * 0.45];
    const [elbow, wrist] = limb(shoulder, target, length(r("shoulder"), r("elbow")), length(r("elbow"), r("wrist")), polar);
    const hinge = [0, 0, 1],
      bend = unit(cross(sub(elbow, shoulder), sub(wrist, elbow))),
      h = bend[2] < -0.2 ? scale(bend, -1) : Math.hypot(...bend) > 0.5 ? bend : hinge;
    const upper = between(sub(r("elbow"), r("shoulder")), hinge, sub(elbow, shoulder), h),
      lower = between(sub(r("wrist"), r("elbow")), hinge, sub(wrist, elbow), h);
    out[B["arm" + k]] = matrix(upper, r("shoulder"), shoulder);
    out[B["fore" + k]] = matrix(lower, r("elbow"), elbow);
    out[B["hand" + k]] = matrix(lower, r("wrist"), wrist);
    const top = atPelvis(r("hip")),
      foot = feet[k] || FEET[k],
      [knee, ankle] = limb(top, foot, length(r("hip"), r("knee")), length(r("knee"), r("ankle")), [1, 0.05, s * 0.12]);
    out[B["thigh" + k]] = matrix(between(sub(r("knee"), r("hip")), [0, 0, 1], sub(knee, top), [0, 0, 1]), r("hip"), top);
    out[B["shin" + k]] = matrix(between(sub(r("ankle"), r("knee")), [0, 0, 1], sub(ankle, knee), [0, 0, 1]), r("knee"), knee);
    out[B["foot" + k]] = matrix(rotation(0, 0, foot[3]), r("ankle"), ankle);
  }
  return out.map(m => m.flat());
}
