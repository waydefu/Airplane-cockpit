// SPDX-License-Identifier: GPL-2.0-only
// One body for the whole ground crew. Original work: a loft around fifteen bones, dressed by the atlas. Poses: poses.mjs.
// Frame: facing +x, +y up, +z to the right. Height 1.74 m in work boots, without the helmet.
import {REGIONS, SIZE, SUIT} from "./atlas.mjs";
import {add, cross, scale, sub, unit} from "./mesh.mjs";
import {LAMP} from "./vehicle-kit.mjs";

export const BONES = [
  "pelvis",
  "chest",
  "head",
  "armL",
  "foreL",
  "handL",
  "armR",
  "foreR",
  "handR",
  "thighL",
  "shinL",
  "footL",
  "thighR",
  "shinR",
  "footR"
];
export const B = Object.fromEntries(BONES.map((name, i) => [name, i]));
export const side = {L: -1, R: 1};
export const REST = {
  waist: [0, 1.02, 0],
  neck: [0, 1.46, 0],
  ...Object.fromEntries(
    ["L", "R"].flatMap(k => {
      const s = side[k];
      return [
        ["shoulder" + k, [0, 1.405, s * 0.185]],
        ["elbow" + k, [-0.015, 1.12, s * 0.225]],
        ["wrist" + k, [0.02, 0.875, s * 0.235]],
        ["hip" + k, [0, 0.89, s * 0.092]],
        ["knee" + k, [0.012, 0.49, s * 0.098]],
        ["ankle" + k, [-0.01, 0.09, s * 0.102]]
      ];
    })
  )
};

// ---- the body
export function buildPerson() {
  const out = {position: [], normal: [], uv: [], color: [], surface: [], joint: [], index: []};
  const [SX, SY] = REGIONS.suit0;
  const at = (name, u, v) => {
    const [x, y, w, h] = SUIT[name];
    return [(SX + x + 2 + (w - 4) * u) / SIZE, (SY + y + 2 + (h - 4) * v) / SIZE];
  };
  const vertex = (p, n, uv, bones, {rough = 0.8, metal = 0, lamp = 0} = {}) => {
    const [a, b = a, w = 1] = bones;
    out.position.push(...p);
    out.normal.push(...n);
    out.uv.push(...uv);
    out.color.push(1, 1, 1);
    out.surface.push(rough, metal, lamp);
    out.joint.push(a, b, w);
    return out.position.length / 3 - 1;
  };
  const tri = (...ids) => out.index.push(...ids);
  /** rings: {c: centre, r: [half depth, half width], bones, v, axis}; the sections stand across `axis`. */
  function loft(rings, sides, place, {closeStart = false, closeEnd = false, style, front = 0, square = 1} = {}) {
    const grid = rings.map(({c, r, bones, v, tilt = 0}, i) => {
      const before = rings[i - 1] || rings[i],
        after = rings[i + 1] || rings[i],
        along = unit(sub(after.c, before.c));
      const x = unit(sub([1, 0, 0], scale(along, along[0]))),
        z = cross(x, along); // z points to the person's right when going down
      const slope = (after.r[0] + after.r[1] - before.r[0] - before.r[1]) / 2 / (Math.hypot(...sub(after.c, before.c)) || 1);
      return Array.from({length: sides + 1}, (_, k) => {
        const t = front + (k / sides) * Math.PI * 2,
          cx = Math.cos(t),
          cz = Math.sin(t),
          ex = Math.sign(cx) * Math.abs(cx) ** square,
          ez = Math.sign(cz) * Math.abs(cz) ** square;
        const p = add(c, add(scale(x, ex * r[0]), add(scale(z, ez * r[1]), [0, tilt * cx, 0])));
        return vertex(
          p,
          unit(sub(add(scale(x, cx / r[0]), scale(z, cz / r[1])), scale(along, slope / Math.max(r[0], r[1])))),
          at(place, k / sides, v),
          bones,
          style
        );
      });
    });
    for (let i = 1; i < grid.length; i++)
      for (let k = 0; k < sides; k++) {
        tri(grid[i - 1][k], grid[i][k], grid[i][k + 1]);
        tri(grid[i - 1][k], grid[i][k + 1], grid[i - 1][k + 1]);
      }
    const close = (ring, r, first) => {
      const n = unit(first ? sub(rings[0].c, rings[1].c) : sub(rings.at(-1).c, rings.at(-2).c)),
        centre = vertex(add(r.c, scale(n, Math.min(...r.r) * 0.35)), n, at(place, 0.5, r.v), r.bones, style);
      for (let k = 0; k < sides; k++) first ? tri(centre, ring[k], ring[k + 1]) : tri(centre, ring[k + 1], ring[k]);
    };
    if (closeStart) close(grid[0], rings[0], true);
    if (closeEnd) close(grid.at(-1), rings.at(-1), false);
  }
  const mid = (a, b, t) => add(scale(a, 1 - t), scale(b, t));

  // Trunk from the neck down; the front of the vest (zip) is where the picture begins and ends.
  loft(
    [
      {c: [-0.012, 1.485, 0], r: [0.062, 0.07], bones: [B.chest], v: 0.0},
      {c: [-0.012, 1.445, 0], r: [0.08, 0.15], bones: [B.chest], v: 0.1},
      {c: [-0.006, 1.395, 0], r: [0.108, 0.19], bones: [B.chest], v: 0.22},
      {c: [0.004, 1.29, 0], r: [0.132, 0.192], bones: [B.chest], v: 0.42},
      {c: [0.004, 1.17, 0], r: [0.128, 0.18], bones: [B.chest], v: 0.62},
      {c: [0.0, 1.06, 0], r: [0.124, 0.176], bones: [B.chest, B.pelvis, 0.6], v: 0.78},
      {c: [-0.004, 0.95, 0], r: [0.128, 0.184], bones: [B.pelvis], v: 0.9},
      {c: [-0.004, 0.87, 0], r: [0.122, 0.18], bones: [B.pelvis], v: 0.985}
    ],
    14,
    "torso",
    {closeEnd: true, square: 0.86}
  );
  loft(
    [
      {c: [0.012, 1.535, 0], r: [0.052, 0.052], bones: [B.head], v: 0.3},
      {c: [0, 1.45, 0], r: [0.056, 0.058], bones: [B.chest], v: 0.7}
    ],
    8,
    "skin"
  );

  for (const k of ["L", "R"]) {
    const s = side[k],
      S = REST["shoulder" + k],
      E = REST["elbow" + k],
      W = REST["wrist" + k],
      H = REST["hip" + k],
      K = REST["knee" + k],
      A = REST["ankle" + k];
    const arm = B["arm" + k],
      fore = B["fore" + k],
      hand = B["hand" + k],
      thigh = B["thigh" + k],
      shin = B["shin" + k],
      foot = B["foot" + k];
    loft(
      [
        {c: add(S, [0, 0.05, -s * 0.028]), r: [0.036, 0.034], bones: [B.chest, arm, 0.6], v: 0.0},
        {c: add(S, [0, 0.012, 0]), r: [0.064, 0.056], bones: [arm, B.chest, 0.65], v: 0.08},
        {c: mid(S, E, 0.3), r: [0.061, 0.056], bones: [arm], v: 0.24},
        {c: mid(S, E, 0.85), r: [0.05, 0.048], bones: [arm, fore, 0.85], v: 0.47},
        {c: mid(E, W, 0.05), r: [0.048, 0.047], bones: [arm, fore, 0.5], v: 0.55},
        {c: mid(E, W, 0.2), r: [0.049, 0.046], bones: [fore, arm, 0.85], v: 0.63},
        {c: mid(E, W, 0.95), r: [0.04, 0.036], bones: [fore], v: 0.97},
        {c: mid(E, W, 0.97), r: [0.028, 0.026], bones: [fore], v: 0.99}
      ],
      8,
      "arm",
      {closeStart: true}
    );
    // Gloved hand with slightly bent fingers and a thumb in front.
    loft(
      [
        {c: add(W, [0, 0.03, 0]), r: [0.03, 0.024], bones: [hand, fore, 0.6], v: 0.1},
        {c: add(W, [0.006, -0.045, 0]), r: [0.044, 0.02], bones: [hand], v: 0.4},
        {c: add(W, [0.012, -0.1, -s * 0.008]), r: [0.04, 0.018], bones: [hand], v: 0.7},
        {c: add(W, [0.012, -0.155, -s * 0.03]), r: [0.03, 0.013], bones: [hand], v: 0.95}
      ],
      6,
      "glove",
      {closeEnd: true}
    );
    loft(
      [
        {c: add(W, [0.034, -0.025, -s * 0.004]), r: [0.014, 0.015], bones: [hand], v: 0.2},
        {c: add(W, [0.062, -0.095, -s * 0.016]), r: [0.011, 0.012], bones: [hand], v: 0.8}
      ],
      5,
      "glove",
      {closeEnd: true}
    );
    loft(
      [
        {c: add(H, [-0.004, 0.035, -s * 0.01]), r: [0.104, 0.08], bones: [B.pelvis, thigh, 0.7], v: 0.0},
        {c: add(H, [-0.002, -0.04, 0]), r: [0.104, 0.091], bones: [thigh, B.pelvis, 0.75], v: 0.1},
        {c: mid(H, K, 0.5), r: [0.082, 0.077], bones: [thigh], v: 0.28},
        {c: mid(H, K, 0.92), r: [0.066, 0.062], bones: [thigh, shin, 0.8], v: 0.44},
        {c: mid(K, A, 0.06), r: [0.065, 0.061], bones: [thigh, shin, 0.4], v: 0.5},
        {c: mid(K, A, 0.35), r: [0.066, 0.06], bones: [shin], v: 0.66},
        {c: mid(K, A, 0.93), r: [0.062, 0.056], bones: [shin], v: 0.96},
        {c: mid(K, A, 0.95), r: [0.045, 0.042], bones: [shin], v: 0.985}
      ],
      10,
      "leg"
    );
    boot(A, foot);
  }
  function boot(A, foot) {
    // Sections from heel to toe: [x, height, half width, sole width].
    const rings = [
      [-0.085, 0.07, 0.03, 0.032],
      [-0.06, 0.115, 0.038, 0.038],
      [0.015, 0.125, 0.042, 0.041],
      [0.08, 0.082, 0.046, 0.046],
      [0.145, 0.066, 0.045, 0.046],
      [0.185, 0.04, 0.026, 0.03]
    ].map(([x, h, w, sole]) => {
      const shape = [
        [-sole, 0.0],
        [-sole, 0.022],
        [-w, 0.03],
        [-w * 0.8, h * 0.75],
        [-w * 0.3, h],
        [w * 0.3, h],
        [w * 0.8, h * 0.75],
        [w, 0.03],
        [sole, 0.022],
        [sole, 0.0]
      ];
      return shape.map(([z, y]) =>
        vertex(
          [A[0] + x, y, A[2] + z],
          unit([x > 0.13 ? 0.5 : x < -0.07 ? -0.8 : 0, y > 0.03 ? 0.5 + y * 4 : -0.1, z * 22]),
          at("boot", (x + 0.1) / 0.3, y < 0.025 ? 0.97 : 0.8 - y * 5),
          [foot],
          {rough: 0.55}
        )
      );
    });
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < 9; k++) {
        tri(rings[i - 1][k], rings[i][k + 1], rings[i][k]);
        tri(rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1]);
      }
    for (const [ring, last] of [
      [rings[0], false],
      [rings.at(-1), true]
    ])
      for (let k = 1; k < 9; k++) last ? tri(ring[0], ring[k], ring[k + 1]) : tri(ring[0], ring[k + 1], ring[k]);
  }

  // Head: the picture of the face has the nose in the middle, so the loft begins at the back.
  const head = [B.head];
  loft(
    [
      {c: [0.0, 1.752, 0], r: [0.05, 0.042], bones: head, v: 0.0},
      {c: [0.0, 1.72, 0], r: [0.086, 0.068], bones: head, v: 0.08},
      {c: [0.002, 1.665, 0], r: [0.099, 0.078], bones: head, v: 0.27},
      {c: [0.006, 1.61, 0], r: [0.098, 0.076], bones: head, v: 0.5},
      {c: [0.014, 1.555, 0], r: [0.086, 0.067], bones: head, v: 0.74},
      {c: [0.026, 1.515, 0], r: [0.062, 0.046], bones: head, v: 0.92},
      {c: [0.03, 1.5, 0], r: [0.04, 0.028], bones: head, v: 0.99}
    ],
    12,
    "face",
    {closeEnd: true, front: Math.PI, style: {rough: 0.6}}
  );
  const nose = [
    [0.098, 1.625, 0],
    [0.099, 1.578, -0.017],
    [0.099, 1.578, 0.017],
    [0.128, 1.585, 0],
    [0.1, 1.572, 0]
  ].map((p, i) => vertex(p, unit([1, i === 4 ? -1 : 0.2, p[2] * 30]), at("skin", 0.3 + i * 0.1, 0.4), head, {rough: 0.6}));
  tri(nose[0], nose[3], nose[1]);
  tri(nose[0], nose[2], nose[3]);
  tri(nose[1], nose[3], nose[4]);
  tri(nose[4], nose[3], nose[2]);
  loft(
    [
      {c: [-0.004, 1.822, 0], r: [0.028, 0.024], bones: head, v: 0.0},
      {c: [-0.003, 1.8, 0], r: [0.088, 0.075], bones: head, v: 0.3},
      {c: [0, 1.722, 0], r: [0.126, 0.106], bones: head, v: 0.7},
      {c: [0.004, 1.69, 0], r: [0.13, 0.108], bones: head, v: 0.92},
      {c: [0.004, 1.69, 0], r: [0.112, 0.092], bones: head, v: 0.99}
    ],
    12,
    "helmet",
    {closeStart: true, style: {rough: 0.3}}
  );
  // Peak of the helmet.
  const peak = [-1, -0.5, 0, 0.5, 1].map(t => [
    [0.128 * Math.cos(t * 0.95) + 0.004, 1.694, Math.sin(t * 0.95) * 0.108],
    [0.128 * Math.cos(t * 0.95) + 0.05 * Math.cos(t * 1.4), 1.678, Math.sin(t * 0.95) * 0.112]
  ]);
  for (const up of [1, -1]) {
    const ids = peak.map(pair =>
      pair.map((p, j) =>
        vertex([p[0], p[1] - (up < 0 ? 0.005 : 0), p[2]], [0.15, up, 0], at("helmet", 0.5, j ? 0.95 : 0.8), head, {rough: 0.3})
      )
    );
    for (let i = 1; i < 5; i++) {
      const q = [ids[i - 1][0], ids[i][0], ids[i][1], ids[i - 1][1]];
      if (up < 0) q.reverse();
      tri(q[0], q[1], q[2]);
      tri(q[0], q[2], q[3]);
    }
  }
  for (const s of [-1, 1]) {
    // hearing protection
    const ring = [0.07, 0.098, 0.112].map((z, i) =>
      Array.from({length: 9}, (_, k) => {
        const t = (k / 8) * Math.PI * 2,
          r = [0.04, 0.04, 0.028][i];
        return vertex(
          [Math.cos(t) * r * 0.82, 1.615 + Math.sin(t) * r, s * z],
          unit([Math.cos(t), Math.sin(t), s * [0, 0.6, 2][i]]),
          at("muff", 0.5 + 0.45 * Math.cos(t) * [1, 0.9, 0.5][i], 0.5 + 0.45 * Math.sin(t) * [1, 0.9, 0.5][i]),
          head,
          {rough: 0.5}
        );
      })
    );
    const centre = vertex([0, 1.615, s * 0.114], [0, 0, s], at("muff", 0.5, 0.5), head, {rough: 0.5});
    for (let i = 1; i < 3; i++)
      for (let k = 0; k < 8; k++) {
        const q = [ring[i - 1][k], ring[i - 1][k + 1], ring[i][k + 1], ring[i][k]];
        if (s < 0) q.reverse();
        tri(q[0], q[1], q[2]);
        tri(q[0], q[2], q[3]);
      }
    for (let k = 0; k < 8; k++) s > 0 ? tri(centre, ring[2][k], ring[2][k + 1]) : tri(centre, ring[2][k + 1], ring[2][k]);
  }
  return out;
}
/** The marshaller's light wand, held in one hand: its own small mesh on the same bones. */
export function buildWand(person, k) {
  const hand = B["hand" + k],
    W = REST["wrist" + k],
    from = add(W, [0.03, -0.085, 0]),
    start = person.position.length / 3,
    [SX, SY] = REGIONS.suit0,
    [x, y, w, h] = SUIT.wand;
  [
    [-0.1, 0.013],
    [0.0, 0.013],
    [0.02, 0.021],
    [0.3, 0.018],
    [0.31, 0.0]
  ].forEach(([d, r], i) => {
    for (let j = 0; j <= 4; j++) {
      const t = (j / 4) * Math.PI * 2;
      person.position.push(
        from[0] + d * 0.4 + Math.cos(t) * r * 0.92,
        from[1] - d * 0.92 + Math.cos(t) * r * 0.4,
        from[2] - Math.sin(t) * r
      );
      person.normal.push(Math.cos(t) * 0.92, Math.cos(t) * 0.4, -Math.sin(t));
      person.uv.push((SX + x + w / 2) / SIZE, (SY + y + h / 2) / SIZE);
      person.color.push(...(i < 2 ? [0.1, 0.1, 0.1] : [1, 1, 1]));
      person.surface.push(0.35, 0, i < 2 ? 0 : LAMP.beacon);
      person.joint.push(hand, hand, 1);
    }
    if (i)
      for (let j = 0; j < 4; j++) {
        const a = start + (i - 1) * 5 + j,
          b = a + 5;
        person.index.push(a, a + 1, b + 1, a, b + 1, b);
      }
  });
}
