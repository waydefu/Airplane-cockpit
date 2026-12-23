// SPDX-License-Identifier: GPL-2.0-only
// Taipei Songshan (RCSS) on the ground: the only table of positions for scenery, tow route, airport chart and tests. Pure data.
//
// Runway frame, metres: u from the threshold of runway 10 along the runway, v to its right (south). Directions: radians,
// 0 = along runway 10, positive clockwise seen from above. World coordinates of the scenery: x = u, z = v.
//
// source  "eAIP"   position published by the CAA, RCSS AD 2.8, 2.10 and 2.12 with the table of taxiway centre-line points.
//                  The same in the issues in force on 2026-10-29 and 2026-12-24.
//         "chart"  measured on the CAA aerodrome chart, fitted to the published points; good to about 3 m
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
 * boarding: "bridge" or "apron"; the chart draws bridges at stands 4 to 11 only.
 * What the tractor needs to know: noseRoad, v of the northern and the southern edge of the road between the noses of 86 to 90
 * and of 72 to 74, from which ground vehicles come (measured on the airport's layout plan of 2016, good to 2 m), and tugPark,
 * where the middle of the tractor stands beside that road after its work, 示意. Behind this stand there is no road.
 */
export const STANDS = byId([
  stand("86", "250401.36N 1213315.10E", SOUTH, "apron"), stand("87", "250401.42N 1213313.46E", SOUTH, "apron"),
  stand("88", "250401.47N 1213311.92E", SOUTH, "apron", {noseRoad: [286, 294], tugPark: {u: 1379, v: 298.2}}),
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

/** What stands closest to the tow route: buildings as boxes [u from, u to, v from, v to], the fence as a line. */
export const OBSTACLES = Object.freeze([
  {id: "building beside W", box: [725.9, 776.3, 475.9, 511.6]},
  {id: "fire station", box: [810.9, 926.4, 503.4, 521.6]},
  {id: "hangar", box: [927.6, 995.8, 505, 545.1]},
  {id: "terminal piers", box: [1089.9, 1455.1, 526.7, 570]},
  {id: "fence", line: [[755.3, 557.3], [731.1, 502.1], [697.4, 462.4], [621.2, 451.2], [591.8, 433.7], [576.8, 387.3],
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
