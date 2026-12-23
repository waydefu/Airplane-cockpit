// SPDX-License-Identifier: GPL-2.0-only
// Taipei Songshan (RCSS) on the ground: the only table of positions for scenery, tow route, airport chart and tests. Pure data.
//
// Runway frame, metres: u from the threshold of runway 10 along the runway, v to its right (south). Directions: radians,
// 0 = along runway 10, positive clockwise seen from above. World coordinates of the scenery: x = u, z = v.
//
// source  "eAIP"   position published by the CAA, RCSS AD 2.8, 2.10 and 2.12 with the table of taxiway centre-line points.
//                  The same in the issues in force on 2026-10-29 and 2026-12-24.
//         "chart"  measured on the CAA aerodrome chart, fitted to the published points; good to about 3 m
//         "plan 2016"  measured on the layout plan of the airport from October 2016, fitted like the chart; good to about 2 m
//         "示意"    our own choice
// Not for navigation.
const RAD = Math.PI / 180;

/** "ddmmss.ssN dddmmss.ssE", as published, to [latitude, longitude] in degrees. */
export function parsePosition(text) {
  const m = /^(\d\d)(\d\d)([\d.]+)N (\d{3})(\d\d)([\d.]+)E$/.exec(text);
  if (!m) throw Error("not a position: " + text);
  return [+m[1] + m[2] / 60 + m[3] / 3600, +m[4] + m[5] / 60 + m[6] / 3600];
}
const THRESHOLD_10 = parsePosition("250412.18N 1213222.64E"), THRESHOLD_28 = parsePosition("250408.89N 1213355.53E");
// Metres per degree at the airport on the WGS 84 ellipsoid.
const [NORTH, EAST] = (() => {
  const a = 6378137, e2 = .00669438, w = 1 - e2 * Math.sin(THRESHOLD_10[0] * RAD) ** 2;
  return [a * (1 - e2) / w ** 1.5 * RAD, a / Math.sqrt(w) * Math.cos(THRESHOLD_10[0] * RAD) * RAD];
})();
export const METRES_PER_DEGREE = Object.freeze({north: NORTH, east: EAST});
const eastNorth = ([lat, lon]) => [(lon - THRESHOLD_10[1]) * EAST, (lat - THRESHOLD_10[0]) * NORTH];
const [ALONG_EAST, ALONG_NORTH] = (() => {
  const [e, n] = eastNorth(THRESHOLD_28), length = Math.hypot(e, n);
  return [e / length, n / length];
})();
/** A published position in the runway frame. */
export function toRunwayFrame(text) {
  const [e, n] = eastNorth(parsePosition(text));
  return {u: e * ALONG_EAST + n * ALONG_NORTH, v: e * ALONG_NORTH - n * ALONG_EAST};
}
/** The other way: a place in the runway frame to [latitude, longitude] in degrees. */
export function fromRunwayFrame([u, v]) {
  return [THRESHOLD_10[0] + (u * ALONG_NORTH - v * ALONG_EAST) / NORTH, THRESHOLD_10[1] + (u * ALONG_EAST + v * ALONG_NORTH) / EAST];
}
const published = (id, at, more) => Object.freeze({id, ...toRunwayFrame(at), at, source: "eAIP", ...more});
const measured = (id, u, v, more) => Object.freeze({id, u, v, source: "chart", ...more});
const byId = rows => Object.freeze(Object.fromEntries(rows.map(row => [row.id, row])));

export const RUNWAY = Object.freeze({
  id: "10", trueBearing: 92.22, length: 2605, width: 60, elevation: 13 * .3048,
  takeoffRun: 2605, accelerateStop: 2656,   // declared distances; the stopway is 51 m long
  minimumClimb: .07,                        // of the published departures of runway 10, up to 4000 ft
  source: "eAIP"
});
/** Degrees true, 0–360, for a direction in the runway frame. */
export const trueBearing = direction => ((RUNWAY.trueBearing + direction / RAD) % 360 + 360) % 360;

/** Metres; N1 is a taxiway beside the open apron 3. */
export const TAXIWAY_WIDTH = Object.freeze({N1: 30, CC: 23, W: 23});

/** Points of the centre lines between apron 3 and runway 10. */
export const POINTS = byId([
  published("N1/CC", "250404.58N 1213306.38E"),
  published("N1", "250404.27N 1213317.06E"),
  published("CC", "250403.63N 1213306.44E"),
  // The table prints 250003.02N, which is 7.4 km away from both taxiways: a slip for 250403.02N.
  published("N2/CC", "250403.02N 1213306.48E", {printed: "250003.02N 1213306.48E"}),
  published("W/CC", "250356.67N 1213307.22E"),
  published("N2/W", "250356.33N 1213250.99E"),
  published("W/RWY", "250412.17N 1213223.13E"),
  // The published points "W" and "WH/W" lie 7 m south of the line, edges and lights that the chart draws; W follows the chart.
  published("W", "250400.28N 1213243.55E"),
  published("WH/W", "250400.54N 1213243.09E"),
  measured("W bend", 805, 459),             // beside N2
  measured("W jog east", 643, 367),
  measured("W jog west", 539.8, 289.1),
  measured("W parallel", 201.7, 98.1),      // from here W runs beside the runway
  measured("W corner", 13.3, 98.1)
]);

/** Runway-holding position on W: the edge of the marking that is farther from the runway. */
export const HOLDING_POSITION = Object.freeze({id: "W", from: [263, 92.2], to: [232.4, 160], source: "chart"});

const SOUTH = 90 * RAD, NORTHWARD = -90 * RAD;
const stand = (id, at, heading, boarding, more) => published(id, at, {heading, headingSource: "chart", boarding, ...more});
/**
 * Where the nose wheel stops, and which way the nose points. Ours is 88; the others matter for the room beside us.
 * boarding: "bridge" or "apron"; the chart draws bridges at stands 4 to 11 only. What the tractor needs to know, 示意:
 * serviceRoad, v of the northern and the southern edge of the road along the apron, and tugPark, where it stands afterwards.
 */
export const STANDS = byId([
  stand("86", "250401.36N 1213315.10E", SOUTH, "apron"), stand("87", "250401.42N 1213313.46E", SOUTH, "apron"),
  stand("88", "250401.47N 1213311.92E", SOUTH, "apron", {serviceRoad: [211.5, 222.5], tugPark: {u: 1398, v: 236}}),
  stand("89", "250401.53N 1213310.36E", SOUTH, "apron"), stand("90", "250401.57N 1213308.81E", SOUTH, "apron"),
  stand("72", "250400.22N 1213314.55E", NORTHWARD, "apron"), stand("73", "250400.39N 1213312.54E", NORTHWARD, "apron"),
  stand("74", "250400.46N 1213309.89E", NORTHWARD, "apron")
]);
export const OUR_STAND = STANDS["88"];
/**
 * The tractor that pushes back from a stand: "cradle", without a tow bar, where there is a bridge, otherwise "bar". 示意: which
 * one Songshan uses is not published. Nothing else decides this.
 */
export const tugKindOf = ({boarding}) => boarding === "bridge" ? "cradle" : "bar";

/**
 * Stands in front of the terminal, nose to the building: 4 to 11 have passenger bridges, 3 and 12 have none.
 * Positions are published like those above. The headings are read from the chart, 183.5 to 184 degrees on the compass.
 */
/*
 * TERMINAL and BRIDGES, and the hangars and the tower in scripts/build-terrain.mjs, were read from the drawing of the chart with
 * the thresholds as the only fixed points, and then moved by u -2.5, v -0.3: before that, the lines of stands 5, 6, 10 and 11 lie 2.2
 * to 2.6 m east of the published points. The front corner beside stand 4 reads u 1516.1, v 566.8 and stands here as 1513.6, 566.5.
 * Stand 4 is an exception: the chart draws its line 11 m east of its published point. The published point is kept, its bridge fits it.
 */
const bridgeStand = (id, at, degrees) => Object.freeze({...stand(id, at, degrees * RAD), boarding: "bridge"});
export const BRIDGE_STANDS = byId([
  bridgeStand("4", "250353.20N 1213314.93E", 86.4), bridgeStand("5", "250352.87N 1213312.79E", 86.3),
  bridgeStand("6", "250352.77N 1213310.34E", 86.4), bridgeStand("7", "250352.71N 1213307.87E", 86.2),
  bridgeStand("8", "250352.69N 1213305.64E", 86.4), bridgeStand("9", "250352.94N 1213303.83E", 86.6),
  bridgeStand("10", "250353.06N 1213301.81E", 86.6), bridgeStand("11", "250352.98N 1213300.36E", 86.7)
]);

/**
 * The terminal from west to east, as straight pieces of its front towards the apron. from, to: the ends of the front [u, v];
 * depth: metres from there to the back, which is a straight line here; the westernmost 14 m of terminal 1 are 8 m shorter on the chart.
 * The front is slanted: v 591 in the west, 587 before stand 9, 567 beside stand 4.
 */
export const TERMINAL = Object.freeze([
  {id: "terminal 2 west", from: [1022.5, 604.6], to: [1066.1, 601.6], depth: 71.5},
  {id: "terminal 2", from: [1066.1, 591.1], to: [1146.6, 585.5], depth: 82},
  {id: "terminal 1", from: [1145.4, 588.3], to: [1367.8, 574.8], depth: 87},
  {id: "terminal 1 east", from: [1367.8, 574.8], to: [1494.2, 567.6], depth: 30.5},
  {id: "terminal 1 end", from: [1494.2, 567.6], to: [1513.6, 566.5], depth: 7.6}
].map(row => Object.freeze({...row, source: "chart"})));
/** Where the wall of the terminal stands at u: its v, or null beside the building. */
export function terminalFront(u) {
  let front = null;
  for (const {from: [a, b], to: [c, d]} of TERMINAL) {
    if (u < a || u > c) continue;
    const v = b + (d - b) * (u - a) / (c - a);
    if (front === null || v < front) front = v;
  }
  return front;
}
/**
 * Bridges. The fixed part is a corridor, 6 m wide, from the wall (root) to its tip. arms: the movable parts from their
 * turning point to the head, as the chart draws them; where they stand while no aircraft is there is not published.
 * As drawn, an arm at stands 5, 6 and 7 is too close to the wing of an A320: whoever puts an aircraft there has to fold it back.
 */
export const BRIDGES = byId([
  ["4", [1510.7, 567.1], [1509.5, 544.1], [[[1504.7, 545.3], [1497.2, 528.1]]]],
  ["5", [1456.4, 569.9], [1454.8, 547.1], [[[1454.2, 544.9], [1440.3, 526.9]], [[1449.8, 548.7], [1441.1, 538.8]]]],
  ["6", [1390.6, 573.9], [1389.4, 550.9], [[[1388.4, 548.7], [1371.4, 533.8]], [[1384.2, 552.4], [1371.7, 545.7]]]],
  ["7", [1320.8, 577.8], [1319.6, 555.2], [[[1318.6, 553], [1302, 538.4]], [[1314.5, 556.8], [1302.2, 549.9]]]],
  ["8", [1259.8, 581.8], [1258.6, 558.8], [[[1253.6, 560.2], [1240, 551.5]]]],
  ["9", [1206.7, 585.3], [1205.3, 562.4], [[[1200.7, 563], [1188.2, 543.5]]]],
  ["10", [1145.6, 588.9], [1144.4, 565.9], [[[1140.1, 566.5], [1131.5, 544.7]]]],
  ["11", [1106, 590.5], [1104.4, 567.9], [[[1100, 568.9], [1090.7, 547.5]]]]
].map(([id, root, tip, arms]) => Object.freeze({id, root, tip, arms, width: 6, source: "chart"})));

/**
 * Service roads of the aprons: width and [u, v] along the middle. The chart draws none, and no newer drawing than the plan of 2016
 * was found; the vehicle rules of 2020 name the inner road, where vehicles may be 3.1 m high, the outer road and the road beside stand 12.
 * A push-back from stand 88 crosses none of them. The road at its nose is where the vehicles pass that serve the stand.
 */
export const ROADS = byId([
  ["nose", 8, [[1296, 290.4], [1500, 290], [1613, 290]]],
  ["outer", 8, [[1006, 495], [1021, 494], [1100, 489.5], [1160, 485.5], [1240, 480], [1300, 475.5], [1380, 469], [1440, 464.5], [1470, 461.5], [1490, 458.5], [1540, 444],
    [1600, 425.5], [1640, 413.5]]],
  ["inner", 9, [[1014, 574.3], [1021, 574], [1059, 573], [1077, 582], [1097, 581.4], [1142, 578.8], [1180, 576.2], [1240, 572.5], [1300, 569.5], [1350, 566.3], [1400, 563],
    [1450, 560], [1500, 556.8], [1520, 551], [1537, 544], [1570, 531], [1620, 516]]],
  ["link over E", 11.5, [[1611.5, 291], [1615, 304], [1625, 341], [1634, 374], [1642, 398], [1645, 412]]],
  ["east of 4", 7, [[1531, 449], [1531, 470], [1533, 500], [1535, 530], [1537, 544]]],
  ["beside 12", 8, [[952, 176], [952, 210], [954.5, 250], [957.5, 300], [960, 336], [962, 400], [966, 425], [975, 443], [992, 466], [1002, 482], [1008, 500],
    [1011, 520], [1013.5, 560], [1015.5, 620], [1017.5, 675]]],
  ["west of CC", 8, [[1155, 170.5], [1172, 176], [1182, 210], [1188, 250], [1195.5, 300], [1204.5, 360], [1210, 400], [1217, 440], [1221, 478]]],
  ["north of 41", 7.5, [[860, 178], [900, 176.5], [1000, 175], [1100, 174], [1155, 170.5]]],
  ["behind 21", 8, [[757, 348], [850, 341], [900, 338.5], [960, 334.5], [1050, 329], [1150, 323.5], [1198, 320]]]
].map(([id, width, line]) => Object.freeze({id, width, line, source: "plan 2016"})));

/** What stands closest to the tow route: buildings as boxes [u from, u to, v from, v to], the fence as a line. */
export const OBSTACLES = Object.freeze([
  {id: "building beside W", box: [725.9, 776.3, 475.9, 511.6]},
  {id: "fire station", box: [810.9, 926.4, 503.4, 521.6]},
  {id: "hangar", box: [927.6, 995.8, 505, 545.1]},
  {id: "terminal piers", box: [1089.9, 1513.6, 526.7, 591.1]},
  {id: "fence", line: [[786, 572], [746, 553], [736, 538], [735, 515], [727, 488], [707, 467], [682, 451], [677, 458], [665, 453], [617, 447], [580, 421], [590, 393],
    [460.9, 320.9], [386.7, 282.8], [306.9, 235.9], [237.9, 198.1], [188.7, 194.1], [88.3, 165.5], [63.3, 147.6], [-52.6, 144.7]]}
].map(row => Object.freeze({...row, source: "chart"})));

const obstacle = (name, feet, at) => published(name, at, {top: feet * .3048});
/** Published obstacles under the take-off path of runway 10; top in metres above sea level. */
export const DEPARTURE_OBSTACLES = Object.freeze([
  obstacle("camera", 35, "250406.09N 1213404.96E"), obstacle("tree", 42, "250410.72N 1213407.19E"),
  obstacle("bridge", 58, "250403.23N 1213419.87E"), obstacle("spotlight", 94, "250409.90N 1213429.89E"),
  obstacle("rod 1", 103, "250402.25N 1213433.12E"), obstacle("rod 2", 104, "250404.01N 1213440.10E"),
  obstacle("rod 3", 135, "250403.25N 1213447.92E"), obstacle("rod 4", 207, "250412.73N 1213533.23E"),
  obstacle("rod 5", 240, "250413.65N 1213552.14E"), obstacle("tower 1", 316, "250355.76N 1213607.78E"),
  obstacle("tower 2", 344, "250357.42N 1213622.40E"), obstacle("rod 6", 470, "250428.19N 1213814.46E"),
  obstacle("building", 624, "250343.95N 1213856.33E")
]);
