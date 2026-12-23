// SPDX-License-Identifier: GPL-2.0-only
// What stands and lies around the aprons of Taipei Songshan, for scripts/build-terrain.mjs and the tests only: the page does not
// load this file. Pure data in the runway frame of src/airport-logic.mjs, metres; where the aircraft and the vehicles go is there.
//
// source  "eAIP"       published by the CAA, RCSS AD 2.8 and 2.12
//         "chart"      measured on the CAA aerodrome chart in force, good to about 1 m for buildings and 2 m for the fence
//         "plan 2016"  measured on the layout plan of the airport from October 2016, good to about 2 m, corners of small things 3 m.
//                      Used for places only: roads, kerbs and forecourt, which the chart does not draw
//         "示意"        our own choice. Heights and looks of all buildings are 示意, and so is what is not named here
// Not for navigation.
import {OBSTACLES, POINTS, toRunwayFrame} from "../src/airport-logic.mjs";

const RAD = Math.PI / 180;
const from = (source, rows) => Object.freeze(rows.map(row => Object.freeze({...row, source})));
const at = id => [POINTS[id].u, POINTS[id].v];

/**
 * The stands that have no place in our procedures. Nose wheels as published; the headings, in degrees like those of BRIDGE_STANDS,
 * are read from the chart. lane: the taxilane from which the line leads to the stand.
 */
const [NORTH, SOUTH] = [-93.6, 86.4];
export const OTHER_STANDS = Object.freeze([
  ["3", "250354.00N 1213319.80E", 73.3, "E"], ["3A", "250354.00N 1213320.50E", 73.3, "E"], ["3B", "250353.67N 1213319.10E", 73.3, "E"],
  ["12", "250353.30N 1213258.99E", 86.7, "W"], ["71", "250400.39N 1213316.17E", -90, "E"],
  ["21", "250359.84N 1213304.05E", NORTH, "W"], ["22", "250359.77N 1213302.47E", NORTH, "W"], ["23", "250359.72N 1213300.84E", NORTH, "W"],
  ["24", "250359.68N 1213259.22E", NORTH, "W"], ["25", "250359.64N 1213257.60E", NORTH, "W"], ["26", "250359.62N 1213255.44E", NORTH, "W"],
  ["27", "250359.58N 1213253.99E", NORTH, "W"], ["28", "250359.55N 1213252.55E", NORTH, "W"],
  ["31", "250400.70N 1213303.31E", SOUTH, "N2"], ["32", "250400.66N 1213301.86E", SOUTH, "N2"], ["33", "250400.63N 1213300.42E", SOUTH, "N2"],
  ["34", "250400.59N 1213258.97E", SOUTH, "N2"], ["35", "250400.55N 1213257.53E", SOUTH, "N2"], ["36", "250400.49N 1213255.41E", SOUTH, "N2"],
  ["37", "250400.46N 1213253.96E", SOUTH, "N2"], ["38", "250400.67N 1213252.65E", SOUTH, "N2"],
  ["41", "250404.69N 1213303.51E", NORTH, "N2"], ["42", "250404.65N 1213302.76E", NORTH, "N2"], ["43", "250404.87N 1213301.63E", NORTH, "N2"],
  ["44", "250404.83N 1213300.19E", NORTH, "N2"], ["45", "250404.84N 1213258.71E", NORTH, "N2"], ["46", "250404.80N 1213257.19E", NORTH, "N2"],
  ["47", "250404.96N 1213255.18E", NORTH, "N2"], ["48", "250404.93N 1213253.85E", NORTH, "N2"]
].map(([id, position, degrees, lane]) => Object.freeze({id, ...toRunwayFrame(position), heading: degrees * RAD, lane, source: "eAIP"})));
/** Helicopter stands: the middle of the circle, and the pad they are reached from. */
export const HELICOPTER_STANDS = Object.freeze([
  ["51", "250403.45N 1213249.37E"], ["52", "250402.54N 1213249.39E"], ["53", "250401.45N 1213248.87E"], ["54", "250400.97N 1213247.70E"],
  ["55", "250401.39N 1213246.51E"], ["56", "250402.45N 1213245.92E"], ["57", "250403.36N 1213245.89E"]
].map(([id, position]) => Object.freeze({id, ...toRunwayFrame(position), radius: 8, source: "eAIP"})));
export const HELIPAD = Object.freeze({u: 706.4, v: 192.8, width: 27, source: "chart"});

/** Centre lines beside those of our own way: only a line on the concrete, or, with a width (示意), a taxiway of its own. */
export const LANES = from("chart", [
  {id: "E", line: [at("W/CC"), [1308.6, 425], [1433.6, 415], [1454.6, 411], [1638.6, 357], [1760, 320]]},
  {id: "N2", line: [at("N2/CC"), [1207.6, 236], [971.6, 252], [838, 261.6], [818, 267], [806, 279], [802.6, 294], [806.6, 359], [811.6, 425], [817, 443], [835.6, 458]]},
  {id: "WH", width: 23, line: [[640, 363], [611, 340], [597, 313], [592.6, 275], [600.6, 203], [612, 164], [638.6, 124], [667, 101], [740, 60], [785, 34]]},
  {id: "CC north", width: 23, line: [at("N1/CC"), [1233, 132], [1232.7, 34]]},
  {id: "EH", width: 23, line: [[1625, 38], [1681, 72], [1712, 90], [1758, 140], [1800, 236], [1808, 270], [1780, 314]]},
  {id: "E1", width: 23, line: [[2039, 34], [2088, 57], [2122, 76], [2183, 111], [2246, 148], [2275, 168]]},
  {id: "E east", width: 23, line: [[1760, 320], [1953, 263], [2399, 130], [2447, 116], [2486, 108], [2561, 108], [2580, 99], [2590, 80], [2591, 34]]}
]);
/** Concrete of apron 2 and of the stands for helicopters, up to the middle of CC and W. */
export const APRON_2 = Object.freeze([[608.6, 232], [697.6, 226], [700, 206.3], [692.9, 206.3], [692.9, 179.3], [719.9, 179.3],
  [719.9, 206.3], [713, 206.3], [728, 223], [768, 221], [766, 182], [896.6, 172], [930, 171], [1073, 171],
  [1216, 160], [1234, 186], [1239, 234], [1267, 428], [812.9, 456.5], [790, 448], [643, 366], [600, 325], [593, 275]].map(Object.freeze));
/** Grass within apron 3, north of E, to both sides of the road that crosses it. That it is grass is 示意. */
export const ISLANDS = from("chart", [
  {id: "west of the link", outline: [[1540, 302], [1605, 302], [1611, 309], [1621, 343], [1560, 362], [1546, 352], [1540, 340]]},
  {id: "east of the link", outline: [[1622, 303], [1686, 303], [1689, 323], [1636, 340]]}
]);

/** Roads that none of our vehicles uses, [u, v] along the middle. */
export const ROADS_BESIDE = from("plan 2016", [
  {id: "north road west", width: 6, line: [[1073.5, -30], [1073.5, -125], [1068, -138], [1055, -142]]},
  {id: "road to the tower", width: 5.3, line: [[1190.5, -30], [1190.5, -178], [1196, -190], [1207, -200]]},
  {id: "north road east", width: 8, line: [[1528.5, -30], [1528.5, -250]]},
  {id: "behind the tower", width: 5, line: [[1330, -178], [1330, -250], [1515, -251]]},
  {id: "north-east loop", width: 5, line: [[1530, -94], [1650, -95], [1650, -166], [1532, -167]]},
  {id: "perimeter road north", width: 5.5, line: [[-108, -140.5], [100, -139.5], [200, -140.5], [350, -140.5], [380, -137], [411, -131.7],
    // Here the plan draws it up to 8 m farther north. The chart in force has a newer corner of the fence there, so it passes inside, 示意.
    [443, -135], [490, -135], [504, -142], [600, -143], [800, -141.5], [950, -140.5], [1055, -142]]},
  // Along the fence, whose line the plan and the chart agree on; good to 3 m only.
  {id: "perimeter road south", width: 8, line: [[-105, 100], [-85, 123.5], [-70, 133.5], [-50, 140], [60, 141], [100, 152], [200, 182.5], [240, 190], [300, 221], [400, 275],
    [500, 329], [600, 384], [700, 450]]}
]);

// ---- the fence: 9 ft on the chart, and 8 ft round the east end; metres
const [NINE_FEET, EIGHT_FEET] = [2.7, 2.4];
const beside = OBSTACLES.find(row => row.id === "fence").line;       // [786, 572] beside the tanks to [-53, 145]
export const FENCES = Object.freeze([
  {id: "north", source: "chart", height: NINE_FEET, line: [[-113, -148], [-75, -148], [-74, -159], [-40, -159], [-26, -153], [-25, -149], [447, -149], [447, -139], [486, -140], [486, -149],
    [920, -145.5], [1012, -152], [1022, -252], [1100, -256], [1240, -268], [1380, -279], [1450, -282], [1700, -286], [1700, -260], [1668, -220], [1660, -200], [1657, -172],
    [1661, -152], [2183, -152], [2217, -145], [2267, -137], [2333, -132], [2400, -129.5], [2500, -133], [2745, -142.5], [2785, -136]]},
  {id: "east", source: "chart", height: EIGHT_FEET, line: [[2785, -136], [2830, -112], [2860, -80], [2880, -40], [2884, 0], [2884.4, 23.8], [2881.7, 45.6], [2877.7, 75.7], [2863, 82.4],
    [2840.8, 88.4], [2821.4, 93.5], [2807.6, 98]]},
  // Beyond [2569, 230] our own line, 示意.
  {id: "south-east", source: "chart", height: NINE_FEET, line: [[2807.6, 98], [2760.6, 118], [2717.6, 136], [2669.6, 157], [2627.6, 176], [2584.6, 195], [2573.6, 214],
    [2568.6, 230], [2500, 250], [2382, 250]]},
  {id: "south-west", source: "chart", height: NINE_FEET, line: [[-113, -148], [-111, -60], [-109, 70], [-101, 92], [-113, 97], [-102, 115], [-80, 136], ...[...beside].reverse(), [793, 576],
    [798, 561], [835, 569], [885, 590], [905, 604], [930, 630], [1000, 678], [1040, 705], [1080, 735], [1100, 756], [1120, 778], [1135, 801], [1152, 827]]},
  {id: "south", source: "chart", height: NINE_FEET, line: [[1230, 870], [1340, 853.5], [1530, 824.5]]}
].map(row => Object.freeze(row)));
const fenceLine = id => FENCES.find(row => row.id === id).line;
/** What belongs to the airport: within the fence, and in the south-east within a line of our own, 示意. Outside begins the city. */
export const GROUNDS = Object.freeze([...fenceLine("north"), ...fenceLine("east").slice(1), ...fenceLine("south-east").slice(1), [2382, 690], [1700, 790],
  ...[...fenceLine("south")].reverse(), ...[...fenceLine("south-west")].reverse().slice(0, -1)]);

// ---- buildings: height in metres, the kind of wall in the picture of build-terrain.mjs, outline
const building = (id, height, wall, outline, source = "chart") => Object.freeze({id, height, wall, outline, source});
export const BUILDINGS = Object.freeze([
  // south of W
  building("beside W", 7, "cargoWall", [[729.6, 476.4], [776.9, 501], [770.5, 512.1], [726.5, 487.5]]),
  building("fire station 1", 6, "cargoWall", [[811.4, 512.5], [834.8, 508.9], [835.9, 517.7], [812.6, 521.2]]),
  building("fire station 2", 8, "cargoWall", [[852.2, 510.1], [876.8, 507.4], [878, 518.9], [853.4, 521.2]]),
  building("fire station 3", 8, "cargoWall", [[878.7, 507.8], [897.8, 506.6], [899, 520.4], [879.1, 522]]),
  building("fire station 4", 7, "cargoWall", [[902.1, 506.2], [926.3, 503.8], [926.7, 508.9], [918.4, 516.9], [902.9, 518.1]]),
  building("fire station 5", 7, "hangarWall", [[927.9, 507.8], [945.3, 505.4], [951.3, 544.2], [935.8, 545.4], [932.3, 517]]),
  building("hangar", 14, "hangarDoor", [[950.5, 511.3], [993.7, 508.6], [996.1, 541.8], [952.9, 545]]),
  building("domestic cargo a", 8, "cargoWall", [[916, 558.1], [929.5, 554.5], [932.3, 608.4], [918.4, 609.2], [904.1, 596.9], [885.9, 586.2], [918, 585.5]]),
  building("domestic cargo b", 9, "cargoWall", [[938.2, 554.1], [966, 552.6], [968.7, 591.4], [983, 591.4], [983.8, 600.9], [973.5, 602], [973.5, 609.2], [941.8, 611.6], [938.6, 593.4]]),
  building("domestic cargo c", 9, "cargoWall", [[985.8, 554.1], [1001.2, 553.3], [1004.8, 598.9], [988.9, 600.5]]),
  building("domestic cargo d", 7, "cargoWall", [[973.6, 618], [984, 617.5], [986.5, 651], [995.7, 646], [995.7, 634], [1009.3, 633], [1011, 668.5], [998.5, 668.3], [975.9, 653.2]]),
  // north of the runway: the block at the foot of the tower and low buildings beside it
  building("tower base west", 9, "cargoWall", [[1167.5, -237.8], [1225.2, -237.8], [1225.2, -222], [1167.5, -222]]),
  building("tower base east", 9, "cargoWall", [[1225.2, -239.8], [1283.1, -239.8], [1283.1, -214.4], [1252.5, -214.4], [1252.5, -206.1], [1233.5, -206.1], [1233.5, -214.4], [1225.2, -214.4]]),
  building("north block", 12, "flats", [[1299.3, -243.4], [1325.1, -243.4], [1325.1, -216.8], [1299.3, -216.8]]),
  building("north west 1", 6, "hangarWall", [[1024.6, -249.3], [1053.2, -249.3], [1053.2, -238.6], [1024.6, -238.6]]),
  building("north west 2", 6, "hangarWall", [[1027.4, -220], [1059.9, -220], [1059.9, -208.1], [1027.4, -208.1]]),
  building("north west 3", 7, "cargoWall", [[1067.4, -237.8], [1138.8, -237.8], [1138.8, -224], [1088.4, -224], [1088.4, -209], [1067.4, -209]]),
  building("north row a", 8, "hangarWall", [[1251.7, -268], [1281.5, -268], [1281.5, -271.5], [1348.5, -271.5], [1348.5, -276.3], [1386.5, -276.3], [1386.5, -257.5], [1251.7, -257.3]]),
  building("north row b", 8, "hangarWall", [[1399.2, -270.7], [1421.8, -270.7], [1421.8, -257.6], [1399.2, -257.6]]),
  building("north row c", 8, "hangarWall", [[1443.6, -281.4], [1476.1, -281.4], [1476.1, -260], [1443.6, -260]]),
  building("north east 1", 7, "hangarWall", [[1560.1, -231.9], [1613.2, -231.9], [1613.2, -218.8], [1560.1, -218.8]]),
  building("north east 2", 7, "hangarWall", [[1559.3, -195.4], [1613.2, -195.4], [1613.2, -182.3], [1559.3, -182.3]]),
  building("north east 3", 6, "hangarWall", [[1537.5, -221.2], [1553.4, -221.2], [1553.4, -206.5], [1537.5, -206.5]]),
  // behind the terminal
  building("international cargo a", 9.5, "cargoWall", [[1444.8, 609.6], [1490.8, 606.5], [1489.2, 632.2], [1446.4, 635]]),
  building("international cargo b", 8, "cargoWall", [[1410.3, 621.1], [1446, 618.7], [1447.2, 637], [1411.1, 639]]),
  building("annex a", 6, "cargoWall", [[1027, 682.6], [1047.2, 681], [1050.8, 691.3], [1052, 703.2], [1047.2, 703.2], [1027.4, 688.9]]),
  building("annex b", 8, "flats", [[1051.2, 681.8], [1086.8, 679.8], [1089.2, 715.9], [1070.2, 717], [1052.4, 704.8]]),
  building("fan-shaped building", 7, "cargoWall", [[1231, 834], [1240, 843], [1258, 856], [1280, 860], [1303, 857], [1330, 842], [1318, 826], [1300, 836], [1280, 841], [1260, 838], [1242, 826]], "plan 2016"),
  building("east block", 10, "flats", [[1401, 775], [1410, 768], [1475, 765], [1479, 819], [1404, 826]], "plan 2016")
]);
/** Four round tanks beside the fire station, [u, v, radius]; height and contents are not stated. */
export const TANKS = Object.freeze({height: 6, source: "chart", places: [[829.5, 535.5, 6.2], [845, 532.5, 4.7], [835, 548.5, 4.7], [847, 545, 4.7]]});

/** The arrester bed behind runway 10. Along the runway as published; that it lies in the middle is 示意, the plan of 2016 draws -43 to 38. */
export const ARRESTER = Object.freeze({from: 2716, to: 2838.2, width: 69.1, height: .4, source: "eAIP"});

/** In front of the terminal towards the town. The road runs round the island; what the field within it is, is not stated. */
export const FORECOURT = Object.freeze({
  source: "plan 2016",
  island: [[1160, 727], [1161, 717], [1168, 713], [1365, 702], [1378, 705], [1387, 714], [1391, 775], [1385, 788], [1372, 793], [1200, 805], [1185, 803], [1172, 794], [1163, 776]],
  roadWidth: 10,                                                     // 14 in the west, 8 in the east
  blocks: [[[1101, 683], [1143, 680], [1146, 713], [1104, 718]], [[1102.5, 725], [1146, 722], [1148, 740], [1143, 749], [1109, 752]]],
  kerbs: [[13.5, 16.5], [25.5, 29]], kerbsAt: [1168, 1368]           // metres behind the back wall of terminal 1; between these u
});
