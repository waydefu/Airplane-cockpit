// SPDX-License-Identifier: GPL-2.0-only
// The shapes of a passenger, with a trolley case and a backpack. Original work, made of few faces, because many people are seen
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
