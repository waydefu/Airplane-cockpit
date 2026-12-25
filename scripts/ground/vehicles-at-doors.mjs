// SPDX-License-Identifier: GPL-2.0-only
// The vehicles that drive up to a door and reach up to it: stairs, catering truck and conveyor belt loader.
import {createMesh} from "./mesh.mjs";
import {
  YELLOW,
  WHITE,
  STEEL,
  BLUE,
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

const RISE = 0.18,
  RUN = 0.3,
  STEP_Z = 0.88,
  CLEAR = 0.06; // the side pieces end this far above the apron
function flight(m, x, y, count, sideHeight) {
  // (x, y) is the edge of the highest step; steps go down towards -x.
  for (let i = 0; i < count; i++)
    m.box([x - (i + 1) * RUN, x - i * RUN + 0.02], [y - i * RISE - 0.05, y - i * RISE], [-STEP_Z, STEP_Z], {
      ...steel,
      bevel: 0.006,
      faces: {top: ["tread", [0, 0.3 * (i % 3), 1, 0.3 * (i % 3) + 0.3]], front: "paint"}
    }).box([x - i * RUN - 0.005, x - i * RUN + 0.012], [y - i * RISE - RISE, y - i * RISE - 0.04], [-STEP_Z, STEP_Z], {
      colour: [0.35, 0.37, 0.38],
      rough: 0.6,
      bevel: 0.002
    });
  const [ex, ey] = [x - count * RUN, y - count * RISE];
  for (const s of [-1, 1]) {
    const zz = s > 0 ? [STEP_Z, STEP_Z + 0.06] : [-STEP_Z - 0.06, -STEP_Z];
    m.prism(
      [
        [ex - 0.1, Math.max(CLEAR, ey - 0.16)],
        [ex + 0.1, Math.max(CLEAR, ey - 0.2)],
        [x + 0.05, y - 0.24],
        [x + 0.05, y + 0.1],
        [ex - 0.1, ey + 0.14]
      ],
      zz,
      {...paint(WHITE), bevel: 0.012}
    );
    const line = Array.from({length: Math.ceil(count / 3) + 1}, (_, i) => {
      const k = Math.min(count, i * 3);
      return [x - k * RUN, y - k * RISE + 0.1, s * (STEP_Z + 0.03)];
    });
    rail(m, line, sideHeight, {colour: STEEL, rough: 0.3, metal: 0.8});
  }
}
/** The upper flight slides by this much along the slope when it is raised; lowered it lies just above the lower one. */
export const STAIRS_SLIDE = Object.freeze([1.5, 0.87]),
  STAIRS_FLOOR = 3.42;
const UPPER = 11,
  LOWER = 8;
/**
 * The steps that people walk on, for src/passenger-logic.mjs; tests/passengers.test.mjs compares them. top: the edge of the platform,
 * metres ahead of the middle. Both flights are one row of equal steps down to one step above the apron, and nothing stands at the foot.
 */
export const STAIRS_STEPS = Object.freeze({top: 2.2, floor: STAIRS_FLOOR, rise: RISE, run: RUN, count: UPPER + LOWER});
export function stairs() {
  const m = createMesh(),
    [sx, sy] = STAIRS_SLIDE,
    BACK = -2.5; // the frame ends under the lower steps
  chassis(m, BACK, 3.55, 0.52, 0.86);
  cab(m, [1.95, 3.68], [0.42, 2.2], 1.02, WHITE);
  m.box([0.1, 1.86], [0.5, 0.72], [-1.0, 1.0], {...dark, faces: {top: "tread"}}).box([0.55, 1.8], [0.72, 1.32], [-0.8, 0.8], {
    ...paint(WHITE),
    faces: {left: "cabinet", right: "cabinet"}
  });
  flight(m, 2.2 - UPPER * RUN, STAIRS_FLOOR - UPPER * RISE, LOWER, 0.9);
  // A bumper on each side of the steps, never across them.
  for (const s of [-1, 1]) m.box([BACK - 0.05, BACK + 0.05], [0.34, 0.6], s > 0 ? [0.95, 1.17] : [-1.17, -0.95], {...dark, faces: {back: "hazard"}});
  for (const s of [-1, 1])
    m.tube(
      [
        [-2.3, 0.5, s * 0.7],
        [0.1, 1.94, s * 0.7]
      ],
      0.06,
      dark
    ).tube(
      [
        [-0.9, 0.5, s * 0.98],
        [-0.9, 1.2, s * 0.98]
      ],
      0.04,
      dark
    );
  lights(m, 3.7, BACK - 0.07, 0.78, 0.78, 0.5, 1.06);
  for (const [x, z] of [
    [3.1, 1.15],
    [3.1, -1.15],
    [-2.25, 1.15],
    [-2.25, -1.15]
  ])
    m.tube(
      [
        [x, 0.62, z],
        [x, 0.1, z]
      ],
      0.045,
      steel
    ).box([x - 0.13, x + 0.13], [0.03, 0.1], [z - 0.13, z + 0.13], dark);
  m.axle("axle1", 2.75, 0.4, 0.26, 2.02).axle("axle2", -1.65, 0.4, 0.26, 2.02);
  // Upper flight with the platform, modelled raised.
  m.part("upper");
  flight(m, 2.2, STAIRS_FLOOR, UPPER, 0.95);
  m.box([2.18, 4.28], [STAIRS_FLOOR - 0.14, STAIRS_FLOOR], [-1.05, 1.05], {
    ...paint(WHITE),
    faces: {top: "tread", left: "hazard", right: "hazard"}
  }).box([4.26, 4.36], [STAIRS_FLOOR - 0.16, STAIRS_FLOOR], [-1.0, 1.0], {...rubber, bevel: 0.03});
  const metal = {colour: STEEL, rough: 0.3, metal: 0.8};
  rail(
    m,
    [
      [2.2, STAIRS_FLOOR, 1.02],
      [3.2, STAIRS_FLOOR, 1.02],
      [4.22, STAIRS_FLOOR, 1.02]
    ],
    1.05,
    metal
  );
  rail(
    m,
    [
      [2.2, STAIRS_FLOOR, -1.02],
      [3.0, STAIRS_FLOOR, -1.02],
      [3.75, STAIRS_FLOOR, -1.02]
    ],
    1.05,
    metal
  ); // short: the door opens on this side
  // Glass-fibre side panels and the slanted rods that push the flight up.
  for (const [z, end] of [
    [1.0, 4.2],
    [-1.0, 3.7]
  ])
    m.box([2.25, end], [STAIRS_FLOOR + 0.08, STAIRS_FLOOR + 0.5], [z - 0.012, z + 0.012], paint(WHITE, {bevel: 0.004}));
  for (const s of [-1, 1])
    m.tube(
      [
        [1.6 - sx, 2.84 - sy, s * 0.7],
        [2.3, 3.26, s * 0.7]
      ],
      0.042,
      steel
    );
  for (const s of [-1, 1])
    m.box([2.1, 2.3], [STAIRS_FLOOR + 0.16, STAIRS_FLOOR + 0.24], [s * 0.97 - 0.03, s * 0.97 + 0.03], {
      faces: {all: "lampClear"},
      lamp: LAMP.panel,
      bevel: 0.01
    });
  beacon(m, 2.35, STAIRS_FLOOR + 1.04, -1.02);
  return m;
}

/** Scissor lift of the catering truck: length of an arm, height of its lower joint, height of the floor low and raised. */
export const SCISSOR = Object.freeze({arm: 4.3, joint: 0.92, low: 1.12, high: 3.4, x: -1.1});
export function catering() {
  const m = createMesh(),
    {arm, joint, high, x} = SCISSOR;
  chassis(m, -4.15, 4.0, 0.72, 1.15);
  cab(m, [2.35, 4.1], [0.45, 2.42], 1.16, WHITE);
  m.box([-4.1, 2.2], [0.8, joint - 0.02], [-1.1, 1.1], {...dark, faces: {top: "tread"}});
  for (const s of [-1, 1])
    m.box([-0.2, 1.1], [0.38, 0.8], [s * 0.95 - 0.16, s * 0.95 + 0.16], {...paint(WHITE), faces: {left: "cabinet", right: "cabinet"}}).box(
      [-1.7, -0.5],
      [0.4, 0.78],
      [s * 0.92 - 0.14, s * 0.92 + 0.14],
      steel
    );
  for (const [px, pz] of [
    [1.85, 1.1],
    [1.85, -1.1],
    [-3.9, 1.1],
    [-3.9, -1.1]
  ])
    m.tube(
      [
        [px, 0.8, pz],
        [px, 0.09, pz]
      ],
      0.06,
      steel
    ).box([px - 0.16, px + 0.16], [0.02, 0.09], [pz - 0.16, pz + 0.16], dark);
  lights(m, 4.12, -4.17, 0.82, 0.9);
  mudguard(m, -2.55, 0.46, 1.22);
  m.axle("axle1", 3.15, 0.46, 0.28, 2.3).axle("axle2", -2.55, 0.46, 0.34, 2.4);
  // The arms are modelled flat, centred on their crossing; ground-vehicles.mjs tilts them.
  for (const [name, z] of [
    ["armA", 0.72],
    ["armB", 0.6]
  ]) {
    m.part(name, [x, 0, 0]);
    for (const s of [-1, 1]) m.box([x - arm / 2, x + arm / 2], [-0.07, 0.07], [s * z - 0.045, s * z + 0.045], paint(YELLOW));
    m.tube(
      [
        [x - arm / 2, 0, -z],
        [x - arm / 2, 0, z]
      ],
      0.04,
      steel
    ).tube(
      [
        [x + arm / 2, 0, -z],
        [x + arm / 2, 0, z]
      ],
      0.04,
      steel
    );
  }
  // The box, modelled raised. Its front has a doorway.
  m.part("box");
  const top = high + 2.25,
    body = paint(WHITE, {bevel: 0.03});
  m.box([-4.2, 2.1], [high - 0.14, high], [-1.2, 1.2], {...dark, faces: {top: "tread"}}).box(
    [-4.2, 2.1],
    [top - 0.06, top],
    [-1.22, 1.22],
    body
  );
  for (const s of [-1, 1])
    m.box([-4.2, 2.1], [high, top - 0.06], s > 0 ? [1.16, 1.22] : [-1.22, -1.16], {
      ...body,
      faces: {left: s < 0 ? "boxSide" : "paint", right: s > 0 ? "boxSide" : "paint"}
    });
  m.box([-4.22, -4.16], [high, top - 0.06], [-1.18, 1.18], {...body, faces: {back: "boxDoor"}});
  for (const s of [-1, 1]) m.box([2.06, 2.1], [high, top - 0.06], s > 0 ? [0.5, 1.18] : [-1.18, -0.5], body);
  m.box([2.06, 2.1], [top - 0.3, top - 0.06], [-0.5, 0.5], body);
  for (const [cx, cz] of [
    [1.2, 0.85],
    [0.6, 0.85],
    [0, 0.85],
    [1.2, -0.85],
    [0.6, -0.85],
    [0, -0.85]
  ])
    m.box([cx - 0.27, cx + 0.27], [high + 0.06, high + 1.08], [cz - 0.16, cz + 0.16], {
      ...steel,
      rough: 0.35,
      faces: {left: "cabinet", right: "cabinet"}
    });
  m.box([1.5, 1.7], [top - 0.12, top - 0.07], [-0.3, 0.3], {faces: {all: "lampClear"}, lamp: LAMP.panel, bevel: 0.01});
  beacon(m, -3.8, top, 0);
  // The bridge slides out over the cab once the box is up.
  m.part("bridge");
  m.box([1.9, 4.2], [high - 0.12, high - 0.02], [-1.0, 1.0], {
    ...paint(YELLOW),
    faces: {top: "tread", left: "hazard", right: "hazard"}
  }).box([4.18, 4.27], [high - 0.14, high], [-0.95, 0.95], {...rubber, bevel: 0.03});
  rail(
    m,
    [
      [2.2, high, 0.98],
      [3.1, high, 0.98],
      [4.1, high, 0.98]
    ],
    1.0
  );
  rail(
    m,
    [
      [2.2, high, -0.98],
      [3.0, high, -0.98],
      [3.65, high, -0.98]
    ],
    1.0
  );
  return m;
}

/** Conveyor of the loader: its rear joint, its length, its slope when low and when raised (radians). */
export const CONVEYOR = Object.freeze({x: -4.0, y: 0.82, length: 8.1, low: 0.012, high: 0.137});
export function loader() {
  const m = createMesh(),
    {x, y, length} = CONVEYOR;
  m.prism(
    [
      [-2.75, 0.26],
      [2.6, 0.26],
      [2.72, 0.4],
      [2.72, 0.66],
      [2.6, 0.72],
      [-2.7, 0.72],
      [-2.82, 0.62],
      [-2.82, 0.36]
    ],
    [-0.62, 0.88],
    {...paint(BLUE), side: "loaderSide", edges: ["paint", "paint", ["tugFront", [0, 0, 1, 1]], "paint", "tread"], bevel: 0.04}
  );
  // Seat and controls on the left side, low enough to look along the belt.
  m.box([-0.6, 1.9], [0.3, 0.46], [-0.92, -0.6], {...dark, faces: {top: "tread"}});
  chair(m, 0.25, 0.78, -0.74);
  steering(m, 0.72, 1.08, -0.74);
  m.box([1.15, 1.35], [0.46, 1.0], [-0.9, -0.62], {...paint(BLUE), faces: {back: ["gauges", [0, 0, 1, 0.75]]}, lamp: 0});
  m.tube(
    [
      [1.5, 0.4, -0.86],
      [1.5, 1.9, -0.86]
    ],
    0.025,
    dark
  );
  beacon(m, 1.5, 1.88, -0.86);
  lights(m, 2.74, -2.84, 0.5, 0.55);
  m.tube(
    [
      [x + 0.6, 0.3, -0.35],
      [x + 1.2, 0.5, -0.35]
    ],
    0.05,
    dark
  ).tube(
    [
      [x + 0.6, 0.3, 0.35],
      [x + 1.2, 0.5, 0.35]
    ],
    0.05,
    dark
  );
  m.axle("axle1", 1.75, 0.32, 0.22, 1.62, {sides: 14}).axle("axle2", -1.75, 0.32, 0.22, 1.62, {sides: 14});
  m.part("conveyor", [x, y, 0]);
  for (const s of [-1, 1])
    m.box([x, x + length], [y - 0.12, y + 0.09], s > 0 ? [0.36, 0.43] : [-0.43, -0.36], paint(YELLOW)).box(
      [x + 0.1, x + length - 0.1],
      [y - 0.04, y + 0.02],
      s > 0 ? [0.43, 0.435] : [-0.435, -0.43],
      {...dark, bevel: 0}
    );
  for (let i = 0; i < 4; i++)
    m.box([x + (i * length) / 4, x + ((i + 1) * length) / 4], [y - 0.02, y + 0.02], [-0.36, 0.36], {
      rough: 0.85,
      bevel: 0.004,
      faces: {top: "belt", bottom: "belt"}
    });
  for (const end of [x + 0.02, x + length - 0.02])
    m.tube(
      [
        [end, y - 0.03, -0.36],
        [end, y - 0.03, 0.36]
      ],
      0.06,
      {...rubber, sides: 10}
    );
  for (const end of [x + length - 0.1])
    m.box([end, end + 0.2], [y - 0.14, y + 0.1], [-0.47, 0.47], {...rubber, bevel: 0.04, faces: {top: false}});
  rail(
    m,
    [
      [x + 3.6, y + 0.06, 0.44],
      [x + 4.9, y + 0.06, 0.44],
      [x + 6.2, y + 0.06, 0.44],
      [x + 7.4, y + 0.06, 0.44]
    ],
    0.55
  );
  m.box([x + 7.2, x + 7.32], [y + 0.55, y + 0.63], [0.38, 0.5], {faces: {all: "lampClear"}, lamp: LAMP.panel, bevel: 0.01});
  // Lifting arms below the belt.
  for (const s of [-1, 1])
    m.tube(
      [
        [x + 5.4, y - 0.1, s * 0.3],
        [x + 4.6, y - 0.42, s * 0.3]
      ],
      0.04,
      steel
    );
  return m;
}
