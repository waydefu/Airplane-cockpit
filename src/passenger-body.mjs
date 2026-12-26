// SPDX-License-Identifier: GPL-2.0-only
// The shapes of a passenger, with a trolley case and a backpack, and of the bus. Original work, made of few faces, because many people are seen
// at once from some distance. Pure numbers, no three.js. The body hangs on the bones and moves with the poses of the ground crew
// (scripts/ground/people.mjs); tests/passengers.test.mjs compares BONE and the joints below with that file.
// Frame: facing +x, +y up, +z to the right; metres.

/** The numbers of the bones that are used here. */
export const BONE = Object.freeze({pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, handL: 5, armR: 6, foreR: 7, handR: 8, thighL: 9, shinL: 10, footL: 11, thighR: 12, shinR: 13, footR: 14});
/** Joints on the right side; the left one is mirrored. */
export const JOINT = Object.freeze({shoulder: [0, 1.405, .185], elbow: [-.015, 1.12, .225], wrist: [.02, .875, .235], hip: [0, .89, .092], knee: [.012, .49, .098], ankle: [-.01, .09, .102]});
/** What a face belongs to: the colours come from PALETTE of passenger-logic.mjs in this order. */
export const PART = Object.freeze({skin: 0, hair: 1, top: 2, legs: 3, bag: 4, shoes: 5});
/** Which things are only there for some: the body, the trolley case, the backpack. */
export const KIND = Object.freeze({body: 0, trolley: 1, backpack: 2});

function shape() {
  const out = {position: [], normal: [], shade: [], tag: [], joint: [], index: []}; // tag: part, kind; joint: bone, bone, share of the first
  const point = (p, n, part, kind, [a, b = a, share = 1], shade = 1) => {
    const l = Math.hypot(...n) || 1;
    out.position.push(...p); out.normal.push(...n.map(v => v / l)); out.shade.push(shade);
    out.tag.push(part, kind); out.joint.push(a, b, share);
    return out.position.length / 3 - 1;
  };
  /** Rings [x, y, z, half depth, half width, bones, shade] from the top down, closed at both ends when `closed`. */
  function loft(rings, sides, part, closed = true) {
    const rows = rings.map(([x, y, z, depth, width, bones, shade]) => Array.from({length: sides}, (_, k) => {
      const t = (k + .5) / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      return point([x + c * depth, y, z + s * width], [c / depth, 0, s / width], part, KIND.body, bones, shade);
    }));
    for (let i = 1; i < rows.length; i++) for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      out.index.push(rows[i - 1][k], rows[i - 1][j], rows[i][j], rows[i - 1][k], rows[i][j], rows[i][k]);
    }
    if (!closed) return;
    const [x, y, z, , , bones, shade] = rings[0], top = point([x, y + .008, z], [0, 1, 0], part, KIND.body, bones, shade);
    for (let k = 0; k < sides; k++) out.index.push(top, rows[0][(k + 1) % sides], rows[0][k]);
  }
  /** An upright box from corner a to corner b. */
  function box(a, b, part, kind, bones, shade = 1) {
    for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const n = [0, 0, 0], u = (axis + 1) % 3, v = (axis + 2) % 3;
      n[axis] = sign;
      const ids = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => {
        const p = [0, 0, 0];
        p[axis] = sign > 0 ? b[axis] : a[axis]; p[u] = i ? b[u] : a[u]; p[v] = j ? b[v] : a[v];
        return point(p, n, part, kind, bones, axis === 1 && sign < 0 ? shade * .6 : shade);
      });
      if (sign < 0) ids.reverse();
      out.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
  }
  return {out, loft, box};
}

/** {position, normal, shade, tag, joint, index} as plain arrays. */
export function passengerBody() {
  const {out, loft, box} = shape(), B = BONE, {skin, hair, top, legs, bag, shoes} = PART;
  // Jacket, neck, face, hair.
  loft([[-.01, 1.47, 0, .07, .1, [B.chest], .9], [-.005, 1.41, 0, .1, .19, [B.chest]], [.005, 1.27, 0, .13, .195, [B.chest]],
    [.002, 1.08, 0, .118, .165, [B.chest, B.pelvis, .6]], [-.004, .9, 0, .128, .18, [B.pelvis]], [-.004, .84, 0, .126, .178, [B.pelvis], .7]], 8, top);
  loft([[.01, 1.56, 0, .052, .052, [B.head], .75], [0, 1.44, 0, .056, .058, [B.chest], .75]], 6, skin, false);
  loft([[.004, 1.71, 0, .088, .068, [B.head]], [.01, 1.63, 0, .096, .074, [B.head]], [.02, 1.555, 0, .08, .06, [B.head]],
    [.032, 1.505, 0, .045, .036, [B.head], .8]], 8, skin);
  loft([[-.008, 1.765, 0, .05, .045, [B.head]], [-.012, 1.735, 0, .092, .08, [B.head]], [-.022, 1.68, 0, .097, .088, [B.head]],
    [-.05, 1.58, 0, .066, .08, [B.head], .8], [-.055, 1.52, 0, .045, .06, [B.head], .6]], 8, hair);
  for (const side of ["L", "R"]) {
    const m = side === "L" ? -1 : 1, at = (joint, up = 0, x = 0) => [JOINT[joint][0] + x, JOINT[joint][1] + up, JOINT[joint][2] * m];
    const arm = B["arm" + side], fore = B["fore" + side], hand = B["hand" + side];
    const thigh = B["thigh" + side], shin = B["shin" + side], foot = B["foot" + side];
    loft([[...at("shoulder", .035), .05, .045, [arm, B.chest, .6]], [...at("shoulder", -.05), .062, .056, [arm]],
      [...at("elbow"), .05, .048, [arm, fore, .5]], [...at("wrist", .02), .038, .036, [fore], .85]], 5, top);
    loft([[...at("wrist", .02), .032, .024, [hand]], [...at("wrist", -.07, .01), .042, .022, [hand]], [...at("wrist", -.14, .012), .024, .014, [hand]]], 5, skin);
    loft([[...at("hip", .03), .1, .085, [B.pelvis, thigh, .6], .8], [...at("hip", -.12), .098, .088, [thigh], .9],
      [...at("knee"), .066, .062, [thigh, shin, .5]], [...at("knee", -.14), .066, .06, [shin]], [...at("ankle", .01), .05, .046, [shin], .85]], 6, legs, false);
    box([-.09, 0, JOINT.ankle[2] * m - .043], [.17, .085, JOINT.ankle[2] * m + .043], shoes, KIND.body, [foot]);
  }
  // The trolley case stands on the ground at the origin; the picture puts it behind or beside the person.
  box([-.12, .05, -.19], [.12, .6, .19], bag, KIND.trolley, [0]);
  box([-.1, .6, -.1], [-.085, .98, -.085], shoes, KIND.trolley, [0]);
  box([-.1, .6, .085], [-.085, .98, .1], shoes, KIND.trolley, [0]);
  box([-.105, .97, -.1], [-.08, .995, .1], shoes, KIND.trolley, [0]);
  box([-.29, 1.0, -.14], [-.12, 1.43, .14], bag, KIND.backpack, [B.chest]);
  return out;
}

const WHITE = [.86, .87, .86], BAND = [.18, .42, .6], GLASS = [.03, .04, .05], BLACK = [.03, .03, .03];
const GREY = [.35, .36, .37], AMBER = [.8, .4, .05], RED = [.5, .04, .03], LAMP = [.9, .9, .85];
/** The bus of BUS in passenger-logic.mjs, standing at the origin: {position, normal, color, surface, index, doors: as much of index as is there while the doors are open}. surface: roughness, metalness, lamp (1: the light inside), openness. */
export function busBody({size: [length, width, height], doors}) {
  const out = {position: [], normal: [], color: [], surface: [], index: []}, L = length / 2, W = width / 2;
  const quad = (corners, n, colour, rough, open = 1) => { // through glass the light inside is seen
    const first = out.position.length / 3;
    corners.forEach((p, i) => {
      out.position.push(...p); out.normal.push(...n); out.color.push(...colour);
      out.surface.push(rough, 0, colour === GLASS ? 1 : 0, Array.isArray(open) ? open[i] : open);
    });
    out.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  /** A rectangle on a wall. side: 1 right, -1 left. */
  const onSide = (side, x0, x1, y0, y1, colour, rough = .35, out_ = 0, open = 1) =>
    quad((side > 0 ? [[x0, y0], [x0, y1], [x1, y1], [x1, y0]] : [[x1, y0], [x1, y1], [x0, y1], [x0, y0]])
      .map(([x, y]) => [x, y, side * (W + out_)]).reverse(), [0, 0, side], colour, rough, open);
  const onEnd = (end, z0, z1, y0, y1, colour, rough = .35, out_ = 0) =>
    quad((end > 0 ? [[z0, y0], [z0, y1], [z1, y1], [z1, y0]] : [[z1, y0], [z1, y1], [z0, y1], [z0, y0]])
      .map(([z, y]) => [end * (L + out_), y, z]), [end, 0, 0], colour, rough);
  const FLOOR = .32, SILL = 1.15, HEAD = 2.5;
  for (const side of [1, -1]) {
    onSide(side, -L, L, FLOOR, SILL, WHITE, .35, 0, [.55, .95, .95, .55]);
    onSide(side, -L, L, SILL, height, WHITE);
    onSide(side, -L, L, .82, 1.0, BAND, .35, .004);
    for (let x = -L + .35; x < L - .5; x += 1.5) {
      onSide(side, x, Math.min(L - .3, x + 1.38), SILL + .04, HEAD, GLASS, .08, .006);
      for (const seat of [.14, .82]) if (x + seat + .42 < L - .3) onSide(side, x + seat, x + seat + .42, SILL + .04, SILL + .46, BLACK, .5, .009); // seats, dark against the light inside
    }
    for (const x of [-4.7, 5.2]) for (let k = 0; k < 12; k++) { // wheels: a dark arch and the tyre in it
      const a = k / 12 * Math.PI * 2, b = (k + 1) / 12 * Math.PI * 2, r = .48, disc = (radius, colour, away) => {
        const points = [[x, r], [x + Math.cos(a) * radius, r + Math.sin(a) * radius], [x + Math.cos(b) * radius, r + Math.sin(b) * radius]]
          .map(([u, v]) => [u, Math.max(0, v), side * (W + away)]);
        if (side < 0) points.reverse();
        quad([...points, points[2]], [0, 0, side], colour, .8, .8);
      };
      disc(.47, BLACK, .012); disc(.24, GREY, .018);
    }
  }
  // On the side of the aircraft are the doors; while people get off they are open: one looks inside, with their leaves beside them.
  for (const x of doors) {
    onSide(-1, x - .68, x + .68, FLOOR + .06, HEAD, GLASS, .9, .02, .4);
    onSide(-1, x - .03, x + .03, FLOOR + .06, HEAD, BLACK, .5, .024); // the pole between the leaves
    for (const leaf of [-1, 1]) onSide(-1, x + leaf * .98 - .3, x + leaf * .98 + .3, FLOOR + .06, HEAD, GLASS, .1, .05);
  }
  for (const end of [1, -1]) {
    onEnd(end, -W, W, FLOOR, height, WHITE);
    onEnd(end, -W + .12, W - .12, 1.1, 2.55, GLASS, .08, .006);
    onEnd(end, -W + .15, -W + .5, .6, .78, end > 0 ? LAMP : RED, .2, .008);
    onEnd(end, W - .5, W - .15, .6, .78, end > 0 ? LAMP : RED, .2, .008);
    onEnd(end, -.5, .5, 2.66, 2.86, end > 0 ? AMBER : GREY, .4, .008);
  }
  quad([[-L, height, -W], [-L, height, W], [L, height, W], [L, height, -W]], [0, 1, 0], WHITE, .5);
  quad([[-3, height + .18, -.8], [-3, height + .18, .8], [1.5, height + .18, .8], [1.5, height + .18, -.8]], [0, 1, 0], GREY, .6);
  out.doors = out.index.length; // what follows is only there while they are shut
  for (const x of doors) {
    onSide(-1, x - 1.32, x - .68, FLOOR + .06, HEAD, WHITE, .35, .06);
    onSide(-1, x + .68, x + 1.32, FLOOR + .06, HEAD, WHITE, .35, .06);
    for (const leaf of [-1, 1]) onSide(-1, x + leaf * .34 - .31, x + leaf * .34 + .31, FLOOR + .06, HEAD, GLASS, .1, .055);
  }
  return out;
}
