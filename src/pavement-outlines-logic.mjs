// SPDX-License-Identifier: GPL-2.0-only
// The concrete that our own way does not need, but which is there: apron 2, and the aprons east of apron 3, with the grass within them.
// The service roads lie on it. pavement-logic.mjs draws it with the rest, scripts/build-terrain.mjs has it in the baked pictures.
// Pure data in the runway frame of airport-logic.mjs, metres; "chart" is measured on the CAA aerodrome chart, good to about 3 m.

/** Concrete of apron 2 and of the stands for helicopters, up to the middle of CC and W. Chart. */
export const APRON_2 = Object.freeze([[608.6, 232], [697.6, 226], [700, 206.3], [692.9, 206.3], [692.9, 179.3], [719.9, 179.3],
  [719.9, 206.3], [713, 206.3], [728, 223], [768, 221], [766, 182], [896.6, 172], [930, 171], [1073, 171],
  [1216, 160], [1234, 186], [1239, 234], [1267, 428], [812.9, 456.5], [790, 448], [643, 366], [600, 325], [593, 275]].map(Object.freeze));
/** Grass within apron 3, north of E, to both sides of the road that crosses it. That it is grass is 示意. */
export const ISLANDS = Object.freeze([
  {id: "west of the link", outline: [[1540, 302], [1605, 302], [1611, 309], [1621, 343], [1560, 362], [1546, 352], [1540, 340]], source: "chart"},
  {id: "east of the link", outline: [[1622, 303], [1686, 303], [1689, 323], [1636, 340]], source: "chart"}
].map(Object.freeze));
/** The masts of apron 3 that stand in these islands; MASTS in scripts/build-terrain.mjs has them all. 示意, like the ground around their feet. */
export const ISLAND_MASTS = Object.freeze([[1567.5, 344], [1652, 316]].map(Object.freeze));

const [WEST, EAST] = ISLANDS.map(island => island.outline);
const pad = ([u, v], i) => ({id: "foot of mast " + i, apron: true, middle: [u, v], rim: [0, 1, 2, 3].map(k =>
  [u + 2.6 * Math.cos(k * Math.PI / 2), v + 2.6 * Math.sin(k * Math.PI / 2)])});
/**
 * Areas for the table of pavement-logic.mjs, whose corners can all be seen from `middle`. The stands 3, 3A and 3B are published at u 1603 to 1642, and the
 * taxilane E goes on to EH: how far the concrete reaches beyond them is 示意. It ends along EH in the east.
 */
export const APRON_SHAPES = Object.freeze([
  // Without the square of the helicopter pad and without corners that change less than a metre; three corners go on under CC and W, the
  // last one farther west, where the chart has the end of WH: so no thin wedge of grass is left between apron and taxiway.
  {id: "apron 2", apron: true, middle: [930, 331], rim: [APRON_2[0], ...APRON_2.slice(8, 12), APRON_2[13], [1228, 159], APRON_2[16], [1285, 426],
    APRON_2[18], APRON_2[20], [570, 312], APRON_2[22]]},
  {id: "beside stand 12", apron: true, middle: [980, 445], rim: [[945, 425], [1010, 425], [1004, 505], [968, 455]]},
  {id: "apron 3 beyond the stands", apron: true, middle: [1650, 240], rim: [[1536, 192], [1784, 192], [1811, 233], [1820, 271], EAST[1], EAST[0], WEST[1], [1536, 302]]},
  {id: "between the islands", apron: true, middle: [1621, 318], rim: [WEST[1], EAST[0], EAST[3], WEST[3], WEST[2]]},
  {id: "end of E", apron: true, middle: [1740, 310], rim: [EAST[1], [1820, 271], [1790, 322], EAST[2]]},
  {id: "apron 1 beyond stand 4", apron: true, middle: [1600, 440], rim: [[1536, 352], WEST[5], WEST[4], WEST[3], EAST[3], EAST[2], [1790, 322],
    [1778, 400], [1740, 478], [1620, 524], [1541, 532]]},
  ...ISLAND_MASTS.map(pad)
]);
