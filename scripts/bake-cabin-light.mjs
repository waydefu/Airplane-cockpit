#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Traces how the light of the windows reaches the flat panels of the flight deck, straight and after up to three reflections:
// public/assets/a320/cabin-light.webp and .json, read by src/materials.mjs. Computed from the GPL-2.0 model in this
// repository; no photograph, scan or third-party texture is an input.
//
//   A320_TOOLS=/dir/with/node_modules node scripts/bake-cabin-light.mjs [--out DIR] [--threads 4] [--rays 192]
//
// Run it again after every change of cockpit.opt.glb and of PANELS in src/cabin-light-logic.mjs. The result does not depend on
// the number of threads. Tools: Node 22, meshoptimizer 1.3.0 (MIT), sharp 0.35.6 (Apache-2.0).
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {Worker, isMainThread, parentPort, workerData} from "node:worker_threads";
import {WINDOWS} from "../src/materials-logic.mjs";
import {PANELS, PICTURE, TEXEL, MOST, SAME_WAY} from "../src/cabin-light-logic.mjs";

// The last panel, the glareshield, is so close to the windows that it needs four times the rays.
const LIFT = 0.0012; // metres: rays start this far above a panel, over the sheets that lie on others in the model
const COARSE = 4; // reflected light is soft: every so many points each way are enough
const BOUNCES = 3,
  INSIDE = 256; // reflections, paths of each such point
const SOFT = [0.055, 0.06]; // metres of blur: of the reflected light, and of what the eye gets used to
const SHARE = 0.008; // metres of blur of the share of the sky
const STEPS = [15, 127, 127]; // of the three channels; fewer make a smaller file, and the smooth reading hides them
const SPILL = 5; // points: how far the light of a plate goes on past its edge, for the smooth reading there
const PLATE = 0.0015; // square metres: smaller pieces are buttons and labels, which keep the light of their corners
const TOP_COLOUR = 0.8,
  OUT = 4; // straight from the sky, straight from the ground, reflected from the sky, reflected from the ground
const radical = (i, base) => {
  let f = 1,
    r = 0;
  while (i) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
};
const hash = i => {
  let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  size = a => Math.hypot(...a);

/** The windows of both sides as triangles {a,e,f,n,area,upto}: upto is the running sum of the areas. */
export function windowTriangles() {
  const out = [];
  let upto = 0;
  for (const side of [1, -1])
    for (const w of WINDOWS)
      for (let i = 2; i < w.length; i++) {
        const [a, b, c] = [w[0], w[i - 1], w[i]].map(([x, y, z]) => [x, y, z * side]),
          e = minus(b, a),
          f = minus(c, a),
          n = cross(e, f),
          area = size(n) / 2;
        upto += area;
        out.push({a, e, f, n: n.map(v => v / (2 * area)), upto});
      }
  return out;
}
/** Light from one point of the windows on a surface at p with the normal n, a share of the most possible; adds to out[at] what is sky, to out[at+1] what is ground. */
function fromWindow({traceScene, throughWindow, scene, windows}, px, py, pz, nx, ny, nz, u, v, w, pose, scale, most, out, at, hit) {
  const total = windows.at(-1).upto;
  u *= total;
  let k = 0;
  while (k < windows.length - 1 && windows[k].upto < u) k++;
  const {a, e, f, n} = windows[k],
    r = Math.sqrt(v),
    s = r * (1 - w),
    t = r * w;
  let dx = a[0] + e[0] * s + f[0] * t - px,
    dy = a[1] + e[1] * s + f[1] * t - py,
    dz = a[2] + e[2] * s + f[2] * t - pz;
  const far = dx * dx + dy * dy + dz * dz,
    l = Math.sqrt(far);
  dx /= l;
  dy /= l;
  dz /= l;
  const facing = dx * nx + dy * ny + dz * nz;
  if (facing <= 0 || !throughWindow(px, py, pz, dx, dy, dz) || traceScene(scene, px, py, pz, dx, dy, dz, pose, hit)) return;
  const light = Math.min(most, (total * facing * Math.abs(dx * n[0] + dy * n[1] + dz * n[2])) / (Math.PI * far)) * scale;
  const y = Math.max(0, Math.min(1, (dy + 0.02) / 0.08)),
    sky = y * y * (3 - 2 * y);
  out[at] += light * sky;
  out[at + 1] += light * (1 - sky);
}
function work(tools, {points, normals, colours, turns, rays: usual, near, coarse, from, to, out}) {
  const {scene, traceScene} = tools,
    hit = {},
    POSES = 8;
  for (let i = from; i < to; i++) {
    const o = i * 3,
      nx = normals[o],
      ny = normals[o + 1],
      nz = normals[o + 2];
    if (!nx && !ny && !nz) continue;
    const rays = usual * (i >= near ? 4 : 1),
      px = points[o] + nx * LIFT,
      py = points[o + 1] + ny * LIFT,
      pz = points[o + 2] + nz * LIFT,
      a = hash(i * 3),
      b = hash(i * 3 + 1),
      c = hash(i * 3 + 2);
    for (let r = 0; r < rays; r++)
      fromWindow(
        tools,
        px,
        py,
        pz,
        nx,
        ny,
        nz,
        (r + a) / rays,
        (r * 0.7548776662 + b) % 1,
        (r * 0.569840291 + c) % 1,
        r % POSES,
        1 / rays,
        1e9,
        out,
        i * OUT,
        hit
      );
    if (!coarse[i]) continue;
    for (let r = 0; r < INSIDE; r++) {
      let x = px,
        y = py,
        z = pz,
        mx = nx,
        my = ny,
        mz = nz,
        left = 1 / INSIDE;
      const pose = r % POSES;
      for (let k = 0; k < BOUNCES; k++) {
        const u = k ? hash(i * 977 + r * 31 + k * 7) : (r + a) / INSIDE,
          v = k ? hash(i * 991 + r * 37 + k * 11) : (radical(r, 2) + b) % 1,
          q = Math.sqrt(u),
          phi = v * Math.PI * 2,
          lx = q * Math.cos(phi),
          ly = q * Math.sin(phi),
          lz = Math.sqrt(Math.max(0, 1 - u));
        const s = mz >= 0 ? 1 : -1,
          g = -1 / (s + mz),
          h = mx * my * g,
          dx = lx * (1 + s * mx * mx * g) + ly * h + lz * mx,
          dy = lx * s * h + ly * (s + my * my * g) + lz * my,
          dz = -lx * s * mx - ly * my + lz * mz;
        if (!traceScene(scene, x, y, z, dx, dy, dz, pose, hit)) break;
        const own = colours[hit.mover + 1];
        left *= own.level[hit.id];
        x += dx * hit.t;
        y += dy * hit.t;
        z += dz * hit.t;
        mx = own.normal[hit.id * 3];
        my = own.normal[hit.id * 3 + 1];
        mz = own.normal[hit.id * 3 + 2];
        if (hit.mover >= 0) {
          const m = turns[hit.mover][pose];
          [mx, my, mz] = [m[0] * mx + m[3] * my + m[6] * mz, m[1] * mx + m[4] * my + m[7] * mz, m[2] * mx + m[5] * my + m[8] * mz];
        }
        if (mx * dx + my * dy + mz * dz > 0) {
          mx = -mx;
          my = -my;
          mz = -mz;
        }
        x += mx * 0.0004;
        y += my * 0.0004;
        z += mz * 0.0004;
        fromWindow(
          tools,
          x,
          y,
          z,
          mx,
          my,
          mz,
          hash(i * 1009 + r * 41 + k * 13),
          hash(i * 1013 + r * 43 + k * 17),
          hash(i * 1019 + r * 47 + k * 19),
          pose,
          left,
          0.6,
          out,
          i * OUT + 2,
          hit
        );
      }
    }
  }
}
if (!isMainThread && workerData?.cabin) {
  const {traceScene, throughWindow} = await import("./bake-surface.mjs"),
    tools = {scene: workerData.scene, windows: windowTriangles(), traceScene, throughWindow};
  parentPort.on("message", ({from, to}) => {
    work(tools, {...workerData, from, to});
    parentPort.postMessage(from);
  });
}

/**
 * Which surface a panel shows at each point of the picture: positions and normals, zero where there is none.
 * Triangles that touch and face the same way are one plate, however thin and bent they are; small plates do not count.
 */
export function plates({corners, panel}) {
  const {
      normal: m,
      axis,
      from,
      size: [W, H],
      low,
      high
    } = panel,
    lift = axis ? 0 : 1,
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    list = [],
    place = new Map(),
    up = [];
  const root = a => {
    while (up[a] !== a) a = up[a] = up[up[a]];
    return a;
  };
  for (let i = 0; i < corners.length; i += 9) {
    const t = [0, 3, 6].map(k => [corners[i + k], corners[i + k + 1], corners[i + k + 2]]),
      n = cross(minus(t[1], t[0]), minus(t[2], t[0])),
      l = size(n);
    if (l < 1e-10) continue;
    const face = n.map(v => v / l),
      mid = [0, 1, 2].map(k => (t[0][k] + t[1][k] + t[2][k]) / 3),
      h = dot(mid, m);
    if (dot(face, m) <= SAME_WAY || h <= low || h >= high) continue;
    const u = t.map(c => (c[2] - from[0]) / TEXEL),
      v = t.map(c => (c[axis] - from[1]) / TEXEL);
    if (Math.max(...u) < 0 || Math.min(...u) > W || Math.max(...v) < 0 || Math.min(...v) > H) continue;
    const id = list.length;
    up.push(id);
    list.push({t, face, u, v, area: l / 2});
    for (const c of t) {
      const key = c.map(x => Math.round(x * 1e4)).join(),
        other = place.get(key);
      if (other === undefined) place.set(key, id);
      else up[root(id)] = root(other);
    }
  }
  const whole = new Float64Array(list.length);
  list.forEach((x, i) => {
    whole[root(i)] += x.area;
  });
  const points = new Float32Array(W * H * 3),
    normals = new Float32Array(W * H * 3),
    height = new Float32Array(W * H).fill(-9);
  list.forEach(({t, face, u, v}, i) => {
    if (whole[root(i)] < PLATE) return;
    const d = (u[1] - u[0]) * (v[2] - v[0]) - (v[1] - v[0]) * (u[2] - u[0]);
    if (Math.abs(d) < 1e-9) return;
    for (let y = Math.max(0, Math.floor(Math.min(...v) - 0.5)); y < Math.min(H, Math.ceil(Math.max(...v) + 0.5)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(...u) - 0.5)); x < Math.min(W, Math.ceil(Math.max(...u) + 0.5)); x++) {
        const a = ((u[1] - x - 0.5) * (v[2] - y - 0.5) - (v[1] - y - 0.5) * (u[2] - x - 0.5)) / d,
          b = ((u[2] - x - 0.5) * (v[0] - y - 0.5) - (v[2] - y - 0.5) * (u[0] - x - 0.5)) / d,
          c = 1 - a - b;
        if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
        const p = [0, 0, from[0] + (x + 0.5) * TEXEL];
        p[axis] = from[1] + (y + 0.5) * TEXEL;
        p[lift] = a * t[0][lift] + b * t[1][lift] + c * t[2][lift];
        const h = dot(p, m),
          o = y * W + x;
        if (h <= height[o]) continue;
        height[o] = h;
        points.set(p, o * 3);
        normals.set(face, o * 3);
      }
  });
  return {points, normals, height};
}
/** Gaussian blur of W times H values, sigma in points, over those with a weight only. */
export function soften(values, weight, W, H, sigma) {
  const R = Math.ceil(sigma * 3),
    k = Float64Array.from({length: R + 1}, (_, i) => Math.exp((-i * i) / (2 * sigma * sigma)));
  let a = Float64Array.from(values, (v, i) => v * weight[i]),
    b = Float64Array.from(weight);
  for (const [n, m, step, line] of [
    [W, H, 1, W],
    [H, W, W, 1]
  ]) {
    const c = new Float64Array(a.length),
      e = new Float64Array(a.length);
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        let s = 0,
          w = 0;
        for (let q = Math.max(0, i - R); q <= Math.min(n - 1, i + R); q++) {
          const g = k[Math.abs(q - i)],
            o = j * line + q * step;
          s += g * a[o];
          w += g * b[o];
        }
        c[j * line + i * step] = s;
        e[j * line + i * step] = w;
      }
    a = c;
    b = e;
  }
  return Float32Array.from(a, (v, i) => (b[i] > 1e-9 ? v / b[i] : 0));
}
/** Takes the grain of the tracing out and leaves edges alone: an average over near points, the less the more they differ. */
export function quiet(values, W, H, reach = 2, step = 0.03) {
  let x = Float32Array.from(values);
  const R = 3;
  for (let pass = 0; pass < 2; pass++) {
    const y = new Float32Array(x.length);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        let s = 0,
          w = 0;
        for (let b = Math.max(0, j - R); b <= Math.min(H - 1, j + R); b++)
          for (let a = Math.max(0, i - R); a <= Math.min(W - 1, i + R); a++) {
            const v = x[b * W + a],
              d = (v - x[o]) / step,
              g = Math.exp(-((a - i) ** 2 + (b - j) ** 2) / (2 * reach * reach) - (d * d) / 2);
            s += g * v;
            w += g;
          }
        y[o] = s / w;
      }
    x = y;
  }
  return x;
}
/** Gives points without a weight the values of the nearest one that has it, going outwards step by step, up to SPILL points. */
function fillFrom(good, W, H, ...fields) {
  let edge = [];
  const done = Uint8Array.from(good);
  for (let i = 0; i < W * H; i++) if (done[i]) edge.push(i);
  for (let step = 0; step < SPILL && edge.length; step++) {
    const next = [];
    for (const i of edge) {
      const x = i % W;
      for (const [j, ok] of [
        [i - 1, x > 0],
        [i + 1, x < W - 1],
        [i - W, i >= W],
        [i + W, i < W * (H - 1)]
      ])
        if (ok && !done[j]) {
          done[j] = 1;
          for (const f of fields) f[j] = f[i];
          next.push(j);
        }
    }
    edge = next;
  }
}

async function main() {
  const {readCockpit} = await import("./bake-surface.mjs");
  const args = process.argv.slice(2),
    option = (name, fallback) => (args.includes("--" + name) ? args[args.indexOf("--" + name) + 1] : fallback);
  const RAYS = Number(option("rays", 192)),
    THREADS = Number(option("threads", 4)),
    started = Date.now(),
    say = (...x) => console.log(((Date.now() - started) / 1000).toFixed(1) + "s", ...x);
  const {ASSETS, modelHash, images, fixed, scene, origins} = await readCockpit(say),
    sharp = createRequire(path.join(path.resolve(process.env.A320_TOOLS), "index.js"))("sharp"),
    OUTDIR = path.resolve(option("out", ASSETS));
  // ---- how much each triangle reflects, and which way it faces
  const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    WEIGHTS = [
      [1 / 3, 1 / 3, 1 / 3],
      [0.6, 0.2, 0.2],
      [0.2, 0.6, 0.2],
      [0.2, 0.2, 0.6],
      [0.45, 0.45, 0.1],
      [0.1, 0.45, 0.45],
      [0.45, 0.1, 0.45]
    ];
  const colours = [-1, ...scene.movers.map(m => m.id)].map(id => {
    const list = origins.get(id),
      level = new Float32Array(list.length),
      normal = new Float32Array(list.length * 3);
    list.forEach(([p, i], k) => {
      const t = [p.index[i], p.index[i + 1], p.index[i + 2]],
        [a, b, c] = t.map(v => [...p.position.subarray(v * 3, v * 3 + 3)]),
        n = cross(minus(b, a), minus(c, a)),
        l = size(n) || 1,
        im = images[p.texture];
      let sum = 0;
      for (const w of WEIGHTS) {
        let rgb = p.colour ? [...p.colour.subarray(t[0] * 4, t[0] * 4 + 3)] : p.factor;
        if (im) {
          const wrap = (x, m) => ((Math.floor(x * m) % m) + m) % m,
            at =
              (wrap(
                t.reduce((s, v, j) => s + p.uv[v * 2 + 1] * w[j], 0),
                im.h
              ) *
                im.w +
                wrap(
                  t.reduce((s, v, j) => s + p.uv[v * 2] * w[j], 0),
                  im.w
                )) *
              4;
          rgb = [0, 1, 2].map(j => lin(im.data[at + j] / 255));
        }
        sum += rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
      }
      const g = sum / WEIGHTS.length;
      level[k] = Math.min(TOP_COLOUR, g * (1 - 0.36 * g * g));
      normal.set(
        n.map(v => v / l),
        k * 3
      );
    });
    return {level, normal};
  });
  const turns = scene.movers.map(m =>
    Array.from({length: 8}, (_, i) => {
      // as posesOf() in bake-surface.mjs
      const a = ((m.from + ((m.to - m.from) * (i + 0.5)) / 8) * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a),
        t = 1 - c,
        [x, y, z] = m.axis;
      return [
        t * x * x + c,
        t * x * y - s * z,
        t * x * z + s * y,
        t * x * y + s * z,
        t * y * y + c,
        t * y * z - s * x,
        t * x * z - s * y,
        t * y * z + s * x,
        t * z * z + c
      ];
    })
  );
  // ---- all panels in one row of points
  const corners = Float32Array.from(fixed),
    made = PANELS.map(panel => ({panel, ...plates({corners, panel})})),
    N = made.reduce((n, p) => n + p.height.length, 0);
  const shared = n => new Float32Array(new SharedArrayBuffer(n * 4)),
    points = shared(N * 3),
    normals = shared(N * 3),
    out = shared(N * OUT),
    coarse = new Uint8Array(N);
  let first = 0;
  for (const p of made) {
    p.first = first;
    points.set(p.points, first * 3);
    normals.set(p.normals, first * 3);
    const [W] = p.panel.size;
    p.height.forEach((_, i) => {
      coarse[first + i] = (i % W) % COARSE === 1 && ((i / W) | 0) % COARSE === 1 ? 1 : 0;
    });
    first += p.height.length;
  }
  say(
    N,
    "points,",
    made.map(p => p.panel.name + " " + Math.round((100 * p.height.filter(h => h > -9).length) / p.height.length) + "%").join(", ")
  );
  const CHUNK = 1024,
    todo = Array.from({length: Math.ceil(N / CHUNK)}, (_, i) => i * CHUNK);
  await Promise.all(
    Array.from(
      {length: THREADS},
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(fileURLToPath(import.meta.url), {
            workerData: {cabin: true, scene, points, normals, colours, turns, rays: RAYS, near: made.at(-1).first, coarse, out}
          });
          const next = () => {
            if (!todo.length) {
              worker.terminate();
              resolve();
              return;
            }
            const from = todo.shift();
            worker.postMessage({from, to: Math.min(N, from + CHUNK)});
          };
          worker.on("message", next);
          worker.on("error", reject);
          next();
        })
    )
  );
  say("traced");
  // ---- the picture
  const {traceScene} = await import("./bake-surface.mjs"),
    rgb = Buffer.alloc(PICTURE[0] * PICTURE[1] * 3),
    hit = {},
    middle = {};
  for (const {panel, first, height} of made) {
    const [W, H] = panel.size,
      n = W * H,
      there = new Float32Array(n),
      light = new Float32Array(n),
      sky = new Float32Array(n),
      some = new Float32Array(n),
      bounced = [new Float32Array(n), new Float32Array(n)];
    for (let i = 0; i < n; i++) {
      if (height[i] <= -9) continue;
      const o = (first + i) * 3,
        [nx, ny, nz] = normals.subarray(o, o + 3);
      // Under a knob or a button, which is a shell without a floor: nobody sees that point, and its darkness must not leak out.
      there[i] =
        traceScene(scene, points[o] + nx * LIFT, points[o + 1] + ny * LIFT, points[o + 2] + nz * LIFT, nx, ny, nz, 0, hit) &&
        !hit.front &&
        hit.t < 0.05
          ? 0
          : 1;
      some[i] = there[i] * coarse[first + i];
      bounced.forEach((b, k) => {
        b[i] = out[(first + i) * OUT + 2 + k];
      });
    }
    const [high, deep] = bounced.map(b => soften(b, some, W, H, SOFT[0] / TEXEL));
    for (let i = 0; i < n; i++) {
      const s = out[(first + i) * OUT] + high[i],
        g = out[(first + i) * OUT + 1] + deep[i];
      light[i] = s + g;
      sky[i] = s / (s + g + 1e-9);
    }
    const used = soften(light, there, W, H, SOFT[1] / TEXEL),
      h = height.map(v => (v > -9 ? v : panel.low));
    middle[panel.name] = +light
      .filter((_, i) => there[i])
      .sort()
      .at(there.reduce((a, b) => a + b, 0) >> 1)
      .toFixed(4);
    for (let i = 0; i < n; i++)
      if (!there[i]) {
        light[i] = middle[panel.name];
        sky[i] = 0.5;
      } else light[i] *= Math.max(0.15, Math.min(1.6, light[i] / Math.max(1e-6, used[i])));
    fillFrom(there, W, H, light, sky);
    fillFrom(
      height.map(v => (v > -9 ? 1 : 0)),
      W,
      H,
      h
    );
    const root = quiet(
        light.map(v => Math.sqrt(v / MOST)),
        W,
        H
      ),
      share = soften(sky, new Float32Array(n).fill(1), W, H, SHARE / TEXEL);
    for (let i = 0; i < n; i++) {
      const o = ((panel.at[1] + ((i / W) | 0)) * PICTURE[0] + panel.at[0] + (i % W)) * 3,
        to = (v, steps) => Math.round((Math.round(Math.max(0, Math.min(1, v)) * steps) * 255) / steps);
      rgb[o] = to(share[i], STEPS[0]);
      rgb[o + 1] = to(root[i], STEPS[1]);
      rgb[o + 2] = to((h[i] - panel.low) / (panel.high - panel.low), STEPS[2]);
    }
  }
  // Without loss: an error of the height would take points out of their panel.
  const picture = await sharp(rgb, {raw: {width: PICTURE[0], height: PICTURE[1], channels: 3}})
    .webp({lossless: true, effort: 5})
    .toBuffer();
  fs.mkdirSync(OUTDIR, {recursive: true});
  fs.writeFileSync(path.join(OUTDIR, "cabin-light.webp"), picture);
  fs.writeFileSync(
    path.join(OUTDIR, "cabin-light.json"),
    JSON.stringify({
      version: 1,
      modelHash,
      sha256: createHash("sha256").update(picture).digest("hex"),
      bytes: picture.length,
      size: PICTURE,
      texelMetres: TEXEL,
      channels: [
        "share of the light that comes from the sky",
        "square root of the light over " + MOST,
        "height of the surface between low and high"
      ],
      raysPerPoint: RAYS,
      pathsInside: INSIDE,
      reflections: BOUNCES,
      middle,
      panels: PANELS,
      sources: [
        {what: "geometry and texture colours", from: "cockpit.opt.glb and cockpit.glb of this repository", licence: "GPL-2.0"},
        {
          what: "light",
          from: "computed by scripts/bake-cabin-light.mjs; no photograph, scan or third-party texture is an input",
          licence: "GPL-2.0-only"
        }
      ]
    }) + "\n"
  );
  say("wrote", picture.length, "bytes; middle", JSON.stringify(middle));
}
if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
