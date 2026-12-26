// SPDX-License-Identifier: GPL-2.0-only
// The equipment around the aircraft, modelled from basic shapes. Original designs: they show how such vehicles work and
// copy no manufacturer. Sizes are typical ones (示意); the heights of doors come from the aircraft itself.
// Part names are read by src/ground-vehicles.mjs, which moves them.
import {createMesh} from "./mesh.mjs";
import {
  YELLOW,
  WHITE,
  STEEL,
  GREEN,
  RED,
  paint,
  dark,
  steel,
  rubber,
  LAMP,
  lights,
  beacon,
  rail,
  chair,
  steering,
  cab,
  chassis,
  mudguard
} from "./vehicle-kit.mjs";
import {CONVEYOR, SCISSOR, STAIRS_SLIDE, catering, loader, stairs} from "./vehicles-at-doors.mjs";

function gpu() {
  const m = createMesh();
  m.box([-1.45, 1.35], [0.42, 1.72], [-0.78, 0.78], {
    ...paint(WHITE),
    bevel: 0.05,
    faces: {left: "gpuSide", right: "gpuSide", front: "louver", back: "louver"}
  });
  m.box([-1.5, 1.4], [0.32, 0.44], [-0.8, 0.8], dark);
  m.box([-1.3, -0.2], [1.72, 1.78], [-0.6, 0.6], {...dark, faces: {top: "grating"}}).tube(
    [
      [0.9, 1.7, 0.4],
      [0.9, 1.92, 0.4],
      [1.02, 1.98, 0.4]
    ],
    0.045,
    steel
  );
  m.plate(
    [
      [0.55, 1.0, 0.79],
      [1.2, 1.0, 0.79],
      [1.2, 1.5, 0.79],
      [0.55, 1.5, 0.79]
    ],
    "gauges",
    {rough: 0.4, lamp: LAMP.panel}
  );
  beacon(m, -0.9, 1.76, -0.4);
  // Drawbar, folded up, and the hanger of the cable.
  m.tube(
    [
      [1.35, 0.4, 0.25],
      [2.0, 0.62, 0]
    ],
    0.03,
    dark
  ).tube(
    [
      [1.35, 0.4, -0.25],
      [2.0, 0.62, 0],
      [2.0, 1.1, 0]
    ],
    0.03,
    dark
  );
  for (const [x, z] of [
    [1.42, -0.35],
    [1.42, 0.1]
  ])
    m.tube(
      [
        [x, 1.28, z],
        [x + 0.2, 1.28, z]
      ],
      0.03,
      steel
    );
  for (let i = 0; i < 3; i++)
    m.tube(
      Array.from({length: 13}, (_, k) => {
        const a = (k / 12) * Math.PI * 2;
        return [1.49 + i * 0.05, 0.98 + Math.cos(a) * 0.3, -0.12 + Math.sin(a) * 0.34];
      }),
      0.028,
      {...rubber, caps: false, sides: 5}
    );
  m.axle("axle1", 0.85, 0.29, 0.2, 1.62, {region: "wheelSmall", sides: 14}).axle("axle2", -1, 0.29, 0.2, 1.62, {
    region: "wheelSmall",
    sides: 14
  });
  return m;
}

function tug() {
  const m = createMesh();
  m.prism(
    [
      [-3.55, 0.32],
      [1.55, 0.32],
      [1.7, 0.5],
      [1.7, 0.98],
      [1.5, 1.16],
      [-3.35, 1.16],
      [-3.55, 0.98]
    ],
    [-1.32, 1.32],
    {
      ...paint(YELLOW),
      side: "tugSide",
      edges: ["paint", "paint", ["tugFront", [0, 0, 1, 1]], "paint", "tread", "paint", "tugFront"],
      bevel: 0.07
    }
  );
  m.box([-3.62, 1.76], [0.28, 0.4], [-1.36, 1.36], {...dark, faces: {front: "hazard", back: "hazard"}});
  // Cabin on the left, open deck on the right with the engine hood behind.
  m.prism(
    [
      [-1.5, 1.16],
      [0.45, 1.16],
      [0.45, 1.5],
      [0.18, 2.08],
      [-1.4, 2.08],
      [-1.5, 1.95]
    ],
    [-1.2, 0.1],
    {
      ...paint(WHITE),
      side: "truckSide",
      sidePiece: [0.18, 0.08, 0.8, 0.75],
      edges: [
        "paint",
        "paint",
        ["truckFront", [0.04, 0.06, 0.96, 0.5]],
        "paint",
        ["truckFront", [0.04, 0.06, 0.96, 0.5]],
        ["truckFront", [0.04, 0.06, 0.96, 0.5]]
      ],
      bevel: 0.05
    }
  );
  m.box([-3.2, -1.7], [1.16, 1.42], [-1.1, 1.1], {...paint(YELLOW), bevel: 0.06, faces: {top: "louver", back: "louver"}}).box(
    [-1.4, 0.4],
    [1.16, 1.3],
    [0.3, 1.2],
    {...dark, faces: {top: "tread"}}
  );
  rail(
    m,
    [
      [0.4, 1.3, 0.3],
      [0.4, 1.3, 1.18],
      [-1.4, 1.3, 1.18]
    ],
    0.75
  );
  m.box([-1.62, -1.46], [1.2, 1.62], [0.45, 0.62], {faces: {all: "extinguisher"}, rough: 0.35, bevel: 0.05});
  beacon(m, -0.9, 2.08, -0.55);
  lights(m, 1.72, -3.57, 0.8, 0.95);
  // Tow bar with its little wheels and the shear pin head.
  m.tube(
    [
      [1.76, 0.5, 0],
      [3.35, 0.38, 0]
    ],
    0.055,
    paint(RED)
  )
    .box([3.3, 3.72], [0.3, 0.46], [-0.16, 0.16], {...steel, bevel: 0.03})
    .tube(
      [
        [3.6, 0.38, -0.3],
        [3.6, 0.38, 0.3]
      ],
      0.03,
      steel
    )
    .tube(
      [
        [2.6, 0.44, 0],
        [2.6, 0.16, 0]
      ],
      0.03,
      dark
    );
  for (const s of [-1, 1]) m.wheel([2.6, 0.13, s * 0.14], 0.13, 0.09, s, {region: "wheelSmall", sides: 10});
  m.axle("axle1", 0.85, 0.46, 0.36, 2.62).axle("axle2", -2.55, 0.46, 0.36, 2.62);
  return m;
}

function bags(m, x, y, z, rows) {
  const looks = ["bagA", "bagB", "bagC"];
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < 2; k++) {
      const region = looks[(i * 2 + k) % 3],
        w = 0.62 + 0.1 * ((i + k) % 2);
      m.box([x + i * 0.74 - w / 2, x + i * 0.74 + w / 2], [y + k * 0.3, y + k * 0.3 + 0.27], [z - 0.3, z + 0.28 + 0.04 * k], {
        rough: 0.7,
        bevel: 0.045,
        faces: {all: region}
      });
    }
}
function cart() {
  const m = createMesh();
  m.box([-1.4, 1.4], [0.42, 0.54], [-0.72, 0.72], {...paint(GREEN), faces: {top: "tread"}}).box([-1.4, 1.4], [1.78, 1.84], [-0.74, 0.74], {
    rough: 0.6,
    faces: {top: ["canvas", [0, 0, 1, 0.7]]},
    colour: [0.8, 0.84, 0.86]
  });
  for (const px of [-1.37, 1.37])
    for (const s of [-1, 1])
      m.tube(
        [
          [px, 0.5, s * 0.69],
          [px, 1.8, s * 0.69]
        ],
        0.025,
        steel
      );
  for (const px of [-1.38, 1.38])
    m.box([px - 0.012, px + 0.012], [0.54, 1.78], [-0.68, 0.68], {rough: 0.6, bevel: 0, faces: {all: "canvas"}});
  // Curtains: one side closed, the other half open.
  m.box([-1.36, 1.36], [0.6, 1.78], [-0.725, -0.7], {rough: 0.65, bevel: 0, faces: {all: "canvas"}})
    .box([-1.36, -0.35], [0.6, 1.78], [0.7, 0.725], {rough: 0.65, bevel: 0, faces: {all: "canvas"}})
    .box([1.05, 1.36], [0.6, 1.78], [0.69, 0.735], {rough: 0.65, bevel: 0, faces: {all: ["canvas", [0, 0, 0.5, 1]]}});
  bags(m, -0.75, 0.55, 0.1, 3);
  bags(m, 0.73, 1.15, 0.1, 1);
  m.tube(
    [
      [1.4, 0.4, 0.3],
      [1.78, 0.36, 0]
    ],
    0.025,
    dark
  ).tube(
    [
      [1.4, 0.4, -0.3],
      [1.78, 0.36, 0],
      [1.86, 0.36, 0]
    ],
    0.025,
    dark
  );
  for (const s of [-1, 1])
    m.box([-1.43, -1.4], [0.44, 0.5], [s * 0.5 - 0.12, s * 0.5 + 0.12], {faces: {all: "reflector"}, bevel: 0, rough: 0.3});
  m.axle("axle1", 0.95, 0.2, 0.11, 1.3, {region: "wheelSmall", sides: 12}).axle("axle2", -0.95, 0.2, 0.11, 1.3, {
    region: "wheelSmall",
    sides: 12
  });
  // The curtain that the handler pushes open; it slides behind the one beside it.
  m.part("curtain");
  m.box([-0.4, 1.1], [0.6, 1.78], [0.675, 0.697], {rough: 0.65, bevel: 0, faces: {all: ["canvas", [0.1, 0, 0.9, 1]]}});
  return m;
}

function tractor() {
  const m = createMesh();
  m.prism(
    [
      [-1.36, 0.3],
      [1.36, 0.3],
      [1.42, 0.46],
      [1.38, 0.92],
      [1.26, 1.0],
      [0.34, 1.06],
      [0.24, 0.5],
      [-0.62, 0.5],
      [-0.66, 0.84],
      [-1.36, 0.84]
    ],
    [-0.64, 0.64],
    {
      ...paint(YELLOW),
      side: "tractorSide",
      edges: ["paint", "paint", ["tugFront", [0.1, 0, 0.9, 0.62]], "paint", "paint", "paint", "tread", "paint", "tread", "paint"],
      bevel: 0.045
    }
  );
  m.box([-1.42, 1.44], [0.26, 0.36], [-0.46, 0.46], {...dark, faces: {front: "hazard", back: "hazard"}});
  chair(m, -0.36, 0.84, 0);
  m.box([-0.6, -0.12], [0.5, 0.74], [-0.24, 0.24], dark);
  steering(m, 0.12, 1.12, 0);
  m.plate(
    [
      [0.33, 0.84, 0.3],
      [0.33, 0.84, -0.3],
      [0.36, 1.05, -0.3],
      [0.36, 1.05, 0.3]
    ],
    "gauges",
    {rough: 0.4, lamp: LAMP.panel, piece: [0, 0, 1, 0.7]}
  );
  for (const s of [-1, 1])
    m.tube(
      [
        [-0.72, 0.84, s * 0.56],
        [-0.66, 1.86, s * 0.56]
      ],
      0.025,
      dark
    ).tube(
      [
        [0.5, 1.04, s * 0.56],
        [0.38, 1.86, s * 0.56]
      ],
      0.025,
      dark
    );
  m.box([-0.82, 0.52], [1.86, 1.92], [-0.62, 0.62], {...paint(WHITE), bevel: 0.025});
  beacon(m, -0.6, 1.92, 0);
  lights(m, 1.42, -1.42, 0.62, 0.46);
  m.plate(
    [
      [-1.37, 0.52, -0.25],
      [-1.37, 0.52, 0.25],
      [-1.37, 0.76, 0.25],
      [-1.37, 0.76, -0.25]
    ],
    "plate",
    {rough: 0.4}
  ).tube(
    [
      [-1.42, 0.4, 0],
      [-1.6, 0.4, 0]
    ],
    0.03,
    steel
  );
  m.axle("axle1", 0.92, 0.29, 0.2, 1.36, {region: "wheelSmall", sides: 14}).axle("axle2", -0.92, 0.29, 0.22, 1.38, {
    region: "wheelSmall",
    sides: 14
  });
  return m;
}

function fuelTruck() {
  const m = createMesh();
  chassis(m, -4.15, 4.0, 0.72, 1.18);
  cab(m, [2.35, 4.1], [0.45, 2.6], 1.18, WHITE);
  // Oval tank with flat ends, the pump cabinet and the working platform behind the cab.
  const oval = Array.from({length: 18}, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    return [
      Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.75 * 1.18,
      1.96 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.75 * 0.82
    ];
  });
  oval.forEach(([z, y], i) => {
    const [z2, y2] = oval[(i + 1) % 18];
    loftStrip(m, z, y, z2, y2, i, oval);
  });
  for (const [px, s] of [
    [1.32, 1],
    [-4.1, -1]
  ]) {
    const centre = m.vertex([px + s * 0.12, 1.96, 0], [s, 0, 0], [0.1, 0.1], paint(WHITE)),
      ring = oval.map(([z, y]) =>
        m.vertex([px, y, z], [s * 0.9, (y - 1.96) * 0.4, z * 0.3], [0.1 + z * 0.06, 0.1 - y * 0.05], paint(WHITE))
      );
    ring.forEach((id, i) => {
      const j = ring[(i + 1) % 18];
      s > 0 ? m.face(centre, j, id) : m.face(centre, id, j);
    });
  }
  for (const px of [-3.6, -1.4, 0.8]) m.box([px - 0.06, px + 0.06], [0.82, 1.3], [-0.9, 0.9], dark);
  for (const px of [-2.9, -1.0, 0.6])
    m.tube(
      [
        [px, 2.74, 0],
        [px, 2.86, 0]
      ],
      0.24,
      {...steel, sides: 12}
    );
  rail(
    m,
    [
      [-3.9, 2.7, 0.42],
      [-2.4, 2.72, 0.42],
      [-0.8, 2.72, 0.42],
      [0.9, 2.7, 0.42]
    ],
    0.3,
    {colour: STEEL, rough: 0.35, metal: 0.7},
    0.016
  );
  for (const s of [-1, 1]) {
    m.box([-1.55, 1.3], [0.42, 0.98], [s * 1.02 - 0.16, s * 1.02 + 0.16], {
      ...paint(WHITE),
      faces: {left: ["tankSide", [0, 0.72, 0.6, 1]], right: ["tankSide", [0, 0.72, 0.6, 1]]}
    });
    m.box([-4.1, 1.3], [1.02, 1.08], [s * 1.12 - 0.1, s * 1.12 + 0.1], {...dark, faces: {top: "tread"}});
  }
  m.box([1.44, 2.26], [0.5, 1.75], [-1.14, 1.14], {
    ...paint(WHITE),
    faces: {left: ["gauges", [0, 0, 1, 0.4]], right: ["gauges", [0, 0, 1, 0.4]], top: "tread"}
  })
    .tube(
      [
        [1.86, 1.35, 1.0],
        [1.86, 1.35, 1.24]
      ],
      0.3,
      {...rubber, region: "hose", sides: 16}
    )
    .tube(
      [
        [1.86, 1.35, 1.24],
        [1.86, 1.35, 1.27]
      ],
      0.1,
      {...steel, sides: 10}
    );
  m.box([2.05, 2.2], [1.75, 2.17], [0.75, 0.92], {faces: {all: "extinguisher"}, rough: 0.35, bevel: 0.05});
  beacon(m, 3.0, 2.6, 0);
  lights(m, 4.12, -4.17, 0.85, 0.92);
  m.plate(
    [
      [-4.17, 1.0, -0.3],
      [-4.17, 1.0, 0.3],
      [-4.17, 1.28, 0.3],
      [-4.17, 1.28, -0.3]
    ],
    "plate",
    {rough: 0.4}
  );
  mudguard(m, -2.05, 0.48, 1.24);
  mudguard(m, -3.15, 0.48, 1.24);
  m.axle("axle1", 3.2, 0.48, 0.28, 2.34).axle("axle2", -2.05, 0.48, 0.36, 2.44).axle("axle3", -3.15, 0.48, 0.36, 2.44);
  return m;
}
/** One strip of the tank skin. The lettering is spread over the upper half of each side. */
function loftStrip(m, z, y, z2, y2, i, oval) {
  const normal = k => {
    const a = oval[(k + 17) % 18],
      b = oval[(k + 1) % 18],
      dz = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dz, dy);
    return [0, -dz / l, dy / l];
  };
  const right = i < 4 || i > 13,
    x0 = -4.1,
    x1 = 1.32,
    sideways = Math.abs((z + z2) / 2) > 0.75,
    pixel = (u, v) => (sideways ? [(6 + 1140 * u) / 2048, (640 + 6 + 216 * v) / 2048] : [(20 + 500 * u) / 2048, (20 + 90 * v) / 2048]);
  const v = h => Math.max(0, Math.min(1, (2.62 - h) / 1.32)),
    corners = [
      [x0, y, z, i, 0],
      [x1, y, z, i, 1],
      [x1, y2, z2, i + 1, 1],
      [x0, y2, z2, i + 1, 0]
    ];
  const ids = corners.map(([px, py, pz, k, u]) =>
    m.vertex([px, py, pz], normal(k % 18), pixel(right ? u : 1 - u, v(py)), {colour: WHITE, rough: 0.28})
  );
  m.face(ids[0], ids[1], ids[2], ids[3]);
}

function cone() {
  const m = createMesh();
  m.box([-0.18, 0.18], [0, 0.045], [-0.18, 0.18], {colour: [0.2, 0.2, 0.2], rough: 0.8});
  return m.tube(
    [
      [0, 0.04, 0],
      [0, 0.72, 0]
    ],
    [0.135, 0.028],
    {region: "cone", sides: 12, rough: 0.6}
  );
}
/** One block, one metre wide, to be stretched to the width of the tyres; the slope faces -x (away from the wheel at +x). */
function chock() {
  const m = createMesh();
  m.prism(
    [
      [-0.24, 0.012],
      [0, 0.012],
      [0, 0.06],
      [-0.05, 0.17],
      [-0.12, 0.18],
      [-0.24, 0.06]
    ],
    [-0.5, 0.5],
    {...paint(YELLOW), bevel: 0.012, edges: ["paint", "paint", "hazard", "hazard", "hazard", "paint"], rough: 0.7}
  );
  return m.tube(
    [
      [-0.14, 0.1, 0.5],
      [-0.18, 0.03, 0.8],
      [-0.05, 0.02, 1.05]
    ],
    0.012,
    {...rubber, sides: 5}
  );
}
/** Two blocks on a rope, before and behind a wheel that would have a radius of 0.4 m and stands at the origin. */
function wheelChocks() {
  const m = createMesh();
  for (const s of [-1, 1])
    m.box([s * 0.47 - 0.14, s * 0.47 + 0.14], [0.01, 0.09], [-0.16, 0.16], {rough: 0.7, bevel: 0.02, faces: {all: "hazard"}}).box(
      [s * 0.49 - 0.08, s * 0.49 + 0.08],
      [0.08, 0.18],
      [-0.16, 0.16],
      {rough: 0.7, bevel: 0.03, faces: {all: "hazard"}}
    );
  return m.tube(
    [
      [-0.5, 0.05, 0.17],
      [-0.2, 0.02, 0.25],
      [0.2, 0.02, 0.25],
      [0.5, 0.05, 0.17]
    ],
    0.012,
    {...rubber, sides: 5}
  );
}
/** The step ladder of the fueller, facing +x: steps up to the platform, and a rail for the hands. */
function ladder() {
  const m = createMesh(),
    metal = {colour: STEEL, rough: 0.35, metal: 0.7, sides: 6},
    tread = {...steel, bevel: 0.004, faces: {top: "tread"}};
  for (const s of [-1, 1])
    m.tube(
      [
        [-0.45, 0.02, s * 0.27],
        [0, 1.4, s * 0.24],
        [0.02, 2.2, s * 0.24]
      ],
      0.022,
      metal
    )
      .tube(
        [
          [0.62, 0.02, s * 0.27],
          [0.4, 1.4, s * 0.24]
        ],
        0.022,
        metal
      )
      .tube(
        [
          [0.02, 2.2, s * 0.24],
          [0.42, 2.2, s * 0.24],
          [0.4, 1.4, s * 0.24]
        ],
        0.018,
        metal
      );
  for (let i = 0; i < 4; i++) m.box([-0.42 + i * 0.09, -0.22 + i * 0.09], [0.25 + i * 0.28, 0.28 + i * 0.28], [-0.25, 0.25], tread);
  return m.box([-0.06, 0.42], [1.37, 1.4], [-0.25, 0.25], tread);
}
/** A catering trolley, 1.03 m high, on four small wheels. */
function trolley() {
  const m = createMesh();
  m.box([-0.4, 0.4], [0.12, 1.03], [-0.15, 0.15], {...steel, rough: 0.35, bevel: 0.015, faces: {left: "cabinet", right: "cabinet"}})
    .box([-0.41, 0.41], [1.03, 1.05], [-0.155, 0.155], {...dark, bevel: 0.006})
    .box([-0.405, 0.405], [0.1, 0.13], [-0.155, 0.155], paint(RED, {bevel: 0.006}));
  for (const x of [-0.32, 0.32]) for (const s of [-1, 1]) m.box([x - 0.05, x + 0.05], [0, 0.1], [s * 0.12 - 0.018, s * 0.12 + 0.018], {...rubber, bevel: 0.01});
  return m;
}
const bag = region => () => createMesh().box([-0.36, 0.36], [0, 0.27], [-0.24, 0.24], {rough: 0.7, bevel: 0.05, faces: {all: region}});

/** Every model once; ground-vehicles.mjs says how often each is used. */
export const MODELS = Object.freeze({
  gpu,
  tug,
  stairs,
  catering,
  loader,
  cart,
  tractor,
  fuelTruck,
  cone,
  chock,
  wheelChocks,
  ladder,
  trolley,
  bagA: bag("bagA"),
  bagB: bag("bagB"),
  bagC: bag("bagC")
});

/** Measures the moving parts need; stored in ground.glb and used by src/ground-vehicles.mjs. */
export const SHAPES = Object.freeze({stairsSlide: STAIRS_SLIDE, scissor: SCISSOR, conveyor: CONVEYOR});
