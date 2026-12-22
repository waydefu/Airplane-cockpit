// SPDX-License-Identifier: GPL-2.0-only
// A small modelling kit: chamfered boxes, extruded outlines, tubes and wheels with places in the atlas.
// Local frame of a vehicle: +x forward, +y up from the ground, +z to its right. Triangles are counter-clockwise from outside.
import {REGIONS, SIZE} from "./atlas.mjs";

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => {
  const l = Math.hypot(...a) || 1;
  return scale(a, 1 / l);
};
const INSET = 2.5; // pixels kept free inside a place, so that smaller mip levels do not show the neighbour
const PIXELS_PER_METRE = 110; // of plain paint
let seed = 1;
const random = () => {
  seed = Math.imul(seed, 48271) % 2147483647;
  return (seed & 0xffffff) / 0x1000000;
};

/** Atlas position for u, v (0–1, v downwards) in a place; `part` = [u0, v0, u1, v1] uses only a piece of it. */
function look(region, [u0, v0, u1, v1] = [0, 0, 1, 1]) {
  const [x, y, w, h] = REGIONS[region];
  return (u, v) => [
    (x + INSET + (w - 2 * INSET) * (u0 + (u1 - u0) * u)) / SIZE,
    (y + INSET + (h - 2 * INSET) * (v0 + (v1 - v0) * v)) / SIZE
  ];
}
function paintWindow(width, height) {
  const w = Math.min(0.9, (width * PIXELS_PER_METRE) / 640),
    h = Math.min(0.9, (height * PIXELS_PER_METRE) / 640),
    u = random() * (1 - w),
    v = random() * (1 - h);
  return [u, v, u + w, v + h];
}

export function createMesh() {
  const parts = [];
  let part;
  const mesh = {
    parts,
    /** Following shapes belong to this moving part. `origin` is the point it turns about. */
    part(name, origin = [0, 0, 0]) {
      part = parts.find(p => p.name === name);
      if (!part) parts.push((part = {name, origin, position: [], normal: [], uv: [], color: [], surface: [], index: []}));
      return mesh;
    },
    vertex(p, n, uv, style) {
      const {colour = [1, 1, 1], rough = 0.5, metal = 0, lamp = 0} = style;
      part.position.push(...sub(p, part.origin));
      part.normal.push(...n);
      part.uv.push(...uv);
      part.color.push(...colour);
      part.surface.push(rough, metal, lamp);
      return part.position.length / 3 - 1;
    },
    face(...corners) {
      for (let i = 2; i < corners.length; i++) part.index.push(corners[0], corners[i - 1], corners[i]);
      return mesh;
    },

    /** x, y, z: [from, to]. faces: {top, bottom, front, back, left, right, sides, all: place or [place, piece]}, false leaves one out. */
    box(x, y, z, style = {}) {
      const {bevel = 0.02, faces = {}, at = null} = style;
      const lo = [x[0], y[0], z[0]],
        hi = [x[1], y[1], z[1]],
        b = Math.min(bevel, (hi[0] - lo[0]) / 2.5, (hi[1] - lo[1]) / 2.5, (hi[2] - lo[2]) / 2.5);
      const place = at || (p => p),
        turn = at ? n => unit(sub(at(n), at([0, 0, 0]))) : n => n;
      const corner = new Map();
      for (let axis = 0; axis < 3; axis++)
        for (const side of [0, 1]) {
          const name = [
            ["back", "front"],
            ["bottom", "top"],
            ["left", "right"]
          ][axis][side];
          const wanted = faces[name] ?? (axis !== 1 ? faces.sides : undefined) ?? faces.all ?? "paint";
          const [a, c] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1]; // horizontal and vertical direction of the picture
          const size = [hi[a] - lo[a], hi[c] - lo[c]];
          const [region, piece] = Array.isArray(wanted) ? wanted : [wanted || "paint"],
            uv = look(region, piece || (region === "paint" ? paintWindow(...size) : undefined));
          const n = [0, 0, 0];
          n[axis] = side ? 1 : -1;
          const ids = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1]
          ].map(([s, t]) => {
            const p = [0, 0, 0];
            p[axis] = side ? hi[axis] : lo[axis];
            p[a] = s ? hi[a] - b : lo[a] + b;
            p[c] = t ? hi[c] - b : lo[c] + b;
            // Pictures read from left to right for someone who looks at the face from outside.
            const mirrored = axis === 0 ? side === 1 : axis === 2 ? side === 0 : false;
            const id = mesh.vertex(place(p), turn(n), uv(mirrored ? 1 - s : s, axis === 1 ? t : 1 - t), style);
            const key = [0, 1, 2].map(k => (k === axis ? side : k === a ? s : t)).join("");
            corner.set(name + key, id);
            return id;
          });
          const flip = dot(cross(axisVector(a), axisVector(c)), n) < 0;
          if (wanted !== false) mesh.face(...(flip ? ids.reverse() : ids));
        }
      if (b > 0.004) chamfers(mesh, corner);
      return mesh;
    },

    /** An outline [[x, y], …] (counter-clockwise seen from the right, +z) extruded from z[0] to z[1]; edges: place per edge. */
    prism(outline, z, style = {}) {
      const {bevel = 0.03, edges = [], side = "paint", sidePiece = null, smooth = false} = style,
        n = outline.length;
      const xs = outline.map(p => p[0]),
        ys = outline.map(p => p[1]),
        x0 = Math.min(...xs),
        y0 = Math.min(...ys),
        w = Math.max(...xs) - x0,
        h = Math.max(...ys) - y0;
      const normals = outline.map((p, i) => {
        const q = outline[(i + 1) % n];
        return unit([q[1] - p[1], p[0] - q[0], 0]);
      });
      const rim = [];
      outline.forEach((p, i) => {
        const q = outline[(i + 1) % n],
          length = Math.hypot(q[0] - p[0], q[1] - p[1]),
          wanted = edges[i] ?? "paint";
        const [region, piece] = Array.isArray(wanted) ? wanted : [wanted || "paint"],
          uv = look(region, piece || (region === "paint" ? paintWindow(z[1] - z[0], length) : undefined));
        const na = smooth ? unit(add(normals[i], normals[(i + n - 1) % n])) : normals[i],
          nb = smooth ? unit(add(normals[i], normals[(i + 1) % n])) : normals[i];
        const v = (c, zz, m, u, t) => mesh.vertex([c[0], c[1], zz], m, uv(u, t), style),
          upper = normals[i][0] >= 0;
        const ids = [
          v(p, z[1] - bevel, na, 0, upper ? 1 : 0),
          v(q, z[1] - bevel, nb, 0, upper ? 0 : 1),
          v(q, z[0] + bevel, nb, 1, upper ? 0 : 1),
          v(p, z[0] + bevel, na, 1, upper ? 1 : 0)
        ];
        rim.push(ids);
        if (wanted !== false) mesh.face(ids[0], ids[3], ids[2], ids[1]);
      });
      const uv = look(side, sidePiece || (side === "paint" ? paintWindow(w, h) : undefined));
      for (const right of [1, 0]) {
        const inner = outline.map((p, i) => {
          const a = normals[(i + n - 1) % n],
            b = normals[i],
            m = unit(add(a, b)),
            s = bevel / Math.max(0.4, dot(m, b));
          return [p[0] - m[0] * s, p[1] - m[1] * s];
        });
        const ids = inner.map(p =>
          mesh.vertex(
            [p[0], p[1], z[right]],
            [0, 0, right ? 1 : -1],
            uv(right ? (p[0] - x0) / w : 1 - (p[0] - x0) / w, 1 - (p[1] - y0) / h),
            style
          )
        );
        for (const [a, b, c] of triangulate(inner)) right ? mesh.face(ids[a], ids[b], ids[c]) : mesh.face(ids[a], ids[c], ids[b]);
        outline.forEach((_, i) => {
          // chamfer towards the edge faces
          const j = (i + 1) % n,
            r = rim[i];
          if (edges[i] !== false) right ? mesh.face(r[0], r[1], ids[j], ids[i]) : mesh.face(r[3], ids[i], ids[j], r[2]);
        });
      }
      return mesh;
    },

    /** A round bar through the given points. */
    tube(points, radius, style = {}) {
      const {sides = 6, caps = true, region = "paint", repeat = 1} = style,
        uv = look(region),
        rings = [];
      let length = 0;
      points.forEach((p, i) => {
        const before = points[i - 1] || p,
          after = points[i + 1] || p,
          along = unit(sub(after, before));
        const helper = Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
          a = unit(cross(helper, along)),
          b = cross(along, a);
        if (i) length += Math.hypot(...sub(p, before));
        const r = Array.isArray(radius) ? radius[i] : radius,
          ring = [];
        for (let k = 0; k <= sides; k++) {
          const t = (k / sides) * Math.PI * 2,
            n = add(scale(a, Math.cos(t)), scale(b, Math.sin(t)));
          ring.push(mesh.vertex(add(p, scale(n, r)), n, uv(k / sides, (length * repeat) % 1), style));
        }
        rings.push(ring);
        if (caps && (i === 0 || i === points.length - 1)) {
          const n = scale(along, i ? 1 : -1),
            centre = mesh.vertex(p, n, uv(0.5, 0.5), style);
          const edge = ring.map((_, k) => {
            const t = (k / sides) * Math.PI * 2;
            return mesh.vertex(
              add(p, scale(add(scale(a, Math.cos(t)), scale(b, Math.sin(t))), r)),
              n,
              uv(0.5 + 0.5 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)),
              style
            );
          });
          for (let k = 0; k < sides; k++) i ? mesh.face(centre, edge[k], edge[k + 1]) : mesh.face(centre, edge[k + 1], edge[k]);
        }
      });
      for (let i = 1; i < rings.length; i++)
        for (let k = 0; k < sides; k++) mesh.face(rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k]);
      return mesh;
    },

    /** A tyre with its rim; the axle runs along z. `outer` is the visible side: 1 right, -1 left. */
    wheel([x, y, z], radius, width, outer, {region = "wheel", sides = 18} = {}) {
      const tyre = look("tyre"),
        disc = look(region),
        style = {rough: 0.85},
        h = width / 2,
        shoulder = radius * 0.1;
      const profile = [
          [-h, radius - shoulder * 1.6, -0.8],
          [-h + shoulder, radius, -0.25],
          [h - shoulder, radius, 0.25],
          [h, radius - shoulder * 1.6, 0.8]
        ],
        rings = [];
      for (const [dz, r, tilt] of profile) {
        const ring = [];
        for (let k = 0; k <= sides; k++) {
          const t = (k / sides) * Math.PI * 2,
            c = Math.cos(t),
            s = Math.sin(t),
            q = Math.sqrt(1 - tilt * tilt);
          ring.push(
            mesh.vertex(
              [x + c * r, y + s * r, z + dz],
              [c * q, s * q, tilt],
              tyre(0.5 + dz / width, ((k / sides) * 3) % 1 || (k ? 1 : 0)),
              style
            )
          );
        }
        rings.push(ring);
      }
      for (let i = 1; i < 4; i++)
        for (let k = 0; k < sides; k++) mesh.face(rings[i - 1][k], rings[i - 1][k + 1], rings[i][k + 1], rings[i][k]);
      for (const side of [-1, 1]) {
        const flat = {rough: 0.55, metal: side === outer ? 0.3 : 0, colour: side === outer ? [1, 1, 1] : [0.25, 0.25, 0.25]},
          r = radius - shoulder * 1.6;
        const centre = mesh.vertex([x, y, z + side * h * 0.72], [0, 0, side], disc(0.5, 0.5), flat);
        const ring = Array.from({length: sides + 1}, (_, k) => {
          const t = (k / sides) * Math.PI * 2;
          return mesh.vertex(
            [x + Math.cos(t) * r, y + Math.sin(t) * r, z + side * h],
            [Math.cos(t) * 0.3, Math.sin(t) * 0.3, side * 0.95],
            disc(0.5 + Math.cos(t) * 0.49, 0.5 + Math.sin(t) * 0.49),
            flat
          );
        });
        for (let k = 0; k < sides; k++) side > 0 ? mesh.face(centre, ring[k], ring[k + 1]) : mesh.face(centre, ring[k + 1], ring[k]);
      }
      return mesh;
    },
    /** Two wheels on one axle; `track` is the distance between the outer sides. */
    axle(name, x, radius, width, track, options) {
      mesh.part(name, [x, radius, 0]);
      for (const side of [1, -1]) mesh.wheel([x, radius, (side * (track - width)) / 2], radius, width, side, options);
      return mesh;
    },
    /** A picture that lies flat in front of a surface: four corners, counter-clockwise from the lower left. */
    plate(corners, region, style = {}) {
      const uv = look(region, style.piece),
        n = unit(cross(sub(corners[1], corners[0]), sub(corners[3], corners[0])));
      const ids = corners.map((p, i) => mesh.vertex(p, n, uv(i === 1 || i === 2 ? 1 : 0, i < 2 ? 1 : 0), style));
      return mesh.face(...ids);
    }
  };
  return mesh.part("body");
}

const axisVector = k => [k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0];
const FACE = [
  ["back", "front"],
  ["bottom", "top"],
  ["left", "right"]
];
function chamfers(mesh, corner) {
  const at = (axis, bits) => corner.get(FACE[axis][bits[axis]] + bits.join(""));
  for (let free = 0; free < 3; free++) {
    const a = (free + 1) % 3,
      b = (free + 2) % 3;
    for (const s of [0, 1])
      for (const t of [0, 1]) {
        const bits = end => {
          const o = [0, 0, 0];
          o[a] = s;
          o[b] = t;
          o[free] = end;
          return o;
        };
        const quad = [at(a, bits(0)), at(b, bits(0)), at(b, bits(1)), at(a, bits(1))];
        mesh.face(...(s === t ? quad : quad.reverse()));
      }
  }
  for (let k = 0; k < 8; k++) {
    const bits = [k & 1, (k >> 1) & 1, (k >> 2) & 1],
      tri = [at(0, bits), at(1, bits), at(2, bits)];
    mesh.face(...((bits[0] + bits[1] + bits[2]) % 2 ? tri : tri.reverse()));
  }
}

/** Ear clipping for a small simple outline, counter-clockwise. */
function triangulate(points) {
  const left = points.map((_, i) => i),
    out = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (left.length > 3) {
    const k = left.findIndex((_, i) => {
      const a = points[left[(i + left.length - 1) % left.length]],
        b = points[left[i]],
        c = points[left[(i + 1) % left.length]];
      if (area(a, b, c) <= 1e-9) return false;
      return !left.some(j => {
        const p = points[j];
        return p !== a && p !== b && p !== c && area(a, b, p) >= 0 && area(b, c, p) >= 0 && area(c, a, p) >= 0;
      });
    });
    const i = Math.max(0, k),
      n = left.length;
    out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]]);
    left.splice(i, 1);
  }
  return [...out, left];
}
