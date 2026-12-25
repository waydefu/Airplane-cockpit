// SPDX-License-Identifier: GPL-2.0-only
// Colours, lamp numbers and the details most vehicles share: mudguards, cabs, seats, rails, lights.

export const YELLOW = [0.93, 0.66, 0.1],
  WHITE = [0.93, 0.94, 0.93],
  DARK = [0.12, 0.13, 0.14],
  STEEL = [0.62, 0.64, 0.65],
  BLUE = [0.12, 0.3, 0.46],
  GREEN = [0.2, 0.42, 0.34],
  RED = [0.66, 0.1, 0.07];
export const paint = (colour, more) => ({colour, rough: 0.38, ...more}),
  dark = {colour: DARK, rough: 0.75},
  steel = {colour: STEEL, rough: 0.4, metal: 0.75},
  rubber = {colour: [0.07, 0.07, 0.075], rough: 0.9};
/** Lamp numbers: 1 headlights, 2 tail lights, 3 instrument panels and work lamps, 4 the warning beacon of this vehicle. */
export const LAMP = Object.freeze({head: 1, tail: 2, panel: 3, beacon: 4});

export function lights(m, front, back, y, half, tailY = y, tailHalf = half) {
  for (const s of [-1, 1]) {
    m.box([front - 0.03, front + 0.03], [y - 0.08, y + 0.08], [s * half - 0.1, s * half + 0.1], {
      faces: {all: "lampClear"},
      rough: 0.15,
      lamp: LAMP.head,
      bevel: 0.015
    });
    m.box([back - 0.025, back + 0.025], [tailY - 0.06, tailY + 0.06], [s * tailHalf - 0.1, s * tailHalf + 0.1], {
      faces: {all: "lampRed"},
      rough: 0.25,
      lamp: LAMP.tail,
      bevel: 0.012
    });
  }
}
export const beacon = (m, x, y, z) =>
  m
    .tube(
      [
        [x, y, z],
        [x, y + 0.05, z]
      ],
      0.07,
      {...dark, sides: 8}
    )
    .tube(
      [
        [x, y + 0.05, z],
        [x, y + 0.14, z],
        [x, y + 0.17, z]
      ],
      [0.055, 0.05, 0.02],
      {region: "lampAmber", rough: 0.2, lamp: LAMP.beacon, sides: 8}
    );
export function rail(m, points, height, style = {colour: YELLOW, rough: 0.45}, r = 0.02) {
  const up = (p, h) => [p[0], p[1] + h, p[2]];
  m.tube(
    points.map(p => up(p, height)),
    r,
    style
  ).tube(
    points.map(p => up(p, height * 0.52)),
    r * 0.8,
    style
  );
  points.forEach(p => m.tube([p, up(p, height)], r, style));
}
export const chair = (m, x, y, z) =>
  m
    .box([x - 0.22, x + 0.22], [y - 0.1, y], [z - 0.23, z + 0.23], {faces: {all: "seat"}, rough: 0.7, bevel: 0.04})
    .box([x - 0.3, x - 0.2], [y - 0.04, y + 0.48], [z - 0.23, z + 0.23], {faces: {all: "seat"}, rough: 0.7, bevel: 0.04});
export const steering = (m, x, y, z) =>
  m
    .tube(
      [
        [x + 0.22, y - 0.32, z],
        [x, y, z]
      ],
      0.02,
      dark
    )
    .tube(
      Array.from({length: 11}, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return [x + Math.cos(a) * 0.1, y + Math.cos(a) * 0.12, z + Math.sin(a) * 0.17];
      }),
      0.014,
      {...dark, caps: false, sides: 5}
    );

export function cab(m, [x0, x1], [y0, y1], half, colour) {
  // Windscreen slope and bonnet edge; the picture of the front carries the glass.
  const h = y1 - y0,
    outline = [
      [x0, y0],
      [x1, y0],
      [x1, y0 + h * 0.46],
      [x1 - 0.22, y1 - 0.06],
      [x1 - 0.34, y1],
      [x0, y1]
    ];
  m.prism(outline, [-half, half], {
    ...paint(colour),
    side: "truckSide",
    edges: ["paint", ["truckFront", [0, 0.52, 1, 1]], ["truckFront", [0, 0.03, 1, 0.52]], "paint", "paint", "paint"],
    bevel: 0.06
  });
  m.plate(
    [
      [x0 - 0.006, y0 + h * 0.52, -half * 0.62],
      [x0 - 0.006, y0 + h * 0.52, half * 0.62],
      [x0 - 0.006, y1 - 0.22, half * 0.62],
      [x0 - 0.006, y1 - 0.22, -half * 0.62]
    ],
    "glass",
    {rough: 0.08}
  ); // rear window
  for (const s of [-1, 1])
    m.tube(
      [
        [x1 - 0.2, y0 + h * 0.72, s * half],
        [x1 - 0.02, y0 + h * 0.74, s * (half + 0.17)]
      ],
      0.015,
      dark
    ).box([x1 - 0.06, x1], [y0 + h * 0.5, y0 + h * 0.86], [s * (half + 0.19) - 0.09, s * (half + 0.19) + 0.09], {...dark, bevel: 0.03});
}
export const chassis = (m, x0, x1, y, half) => {
  for (const s of [-1, 1]) m.box([x0, x1], [y - 0.1, y + 0.1], [s * 0.42 - 0.05, s * 0.42 + 0.05], dark);
  m.box([x0, x0 + 0.1], [y - 0.16, y + 0.06], [-half, half], {faces: {back: "hazard"}, rough: 0.6});
};
/** An arched guard over each wheel of an axle at x with radius r. */
export function mudguard(m, x, r, half) {
  const arc = (radius, from, to) =>
    Array.from({length: 7}, (_, i) => {
      const a = (from + ((to - from) * i) / 6) * Math.PI;
      return [x + Math.cos(a) * radius, r + Math.sin(a) * radius];
    });
  const outline = [...arc(r + 0.13, 0.04, 0.96), ...arc(r + 0.09, 0.96, 0.04)];
  for (const s of [-1, 1]) m.prism(outline, s > 0 ? [half - 0.32, half] : [-half, -half + 0.32], {...dark, bevel: 0.006});
}
