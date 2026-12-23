// SPDX-License-Identifier: GPL-2.0-only
// What lies around Songshan: National Freeway 1 with its viaducts, streets, bridges, the Keelung River, its parks and how high
// the houses of each quarter are. Pure data and rules, in the runway frame of src/airport-logic.mjs, metres.
//
// The lines were read from open government data and simplified: good to about 5 m for the motorway, 10 m for river, flood
// line and streets. CREDITS names every data set with the statement its licence asks for; without it there is no licence.
// Heights marked 示意 are our own choice: no open data gives them. Not for navigation.

/** Metres above the sea of the ground that the scene of the airport calls 0. */
export const APRON = 4.13;

// ---- National Freeway 1 (國道1號): the main line has two carriageways, beside it runs one viaduct on each side
const MAIN_NORTH = [[-3000, -792], [-2750, -789], [-2450, -766], [-2300, -745], [-2000, -685], [-1600, -573], [-1200, -427], [-900, -309], [-750, -270], [-600, -268],
  [-50, -362], [50, -370], [1600, -391], [1700, -381], [1850, -348], [2100, -262], [2200, -237], [2300, -221], [2500, -218], [2850, -236], [3000, -237], [3200, -228],
  [3400, -208], [3550, -185], [3750, -144], [3900, -106], [4050, -59], [4400, 72], [5000, 318]];
const MAIN_SOUTH = [[-3000, -771], [-2800, -774], [-2450, -743], [-2200, -707], [-1950, -659], [-1700, -588], [-1500, -519], [-1000, -328], [-850, -279], [-750, -256],
  [-600, -255], [-100, -342], [50, -356], [1600, -380], [1750, -359], [1850, -334], [2100, -248], [2200, -223], [2300, -207], [2500, -205], [2800, -222], [3000, -224],
  [3150, -220], [3400, -196], [3600, -163], [3800, -120], [4050, -46], [4200, 7], [5000, 334]];
const VIADUCT_NORTH = [[-3000, -816], [-2800, -816], [-2600, -805], [-2400, -783], [-2200, -750], [-2050, -719], [-1800, -654], [-1600, -589], [-1150, -427],
  [-1050, -397], [-950, -381], [-700, -362], [-500, -334], [-350, -330], [-100, -370], [100, -384], [1550, -407], [1750, -387], [1850, -362], [2150, -263],
  [2300, -236], [2450, -232], [2850, -253], [3000, -253], [3150, -247], [3400, -223], [3750, -159], [4050, -77], [4250, -5], [5000, 298]];
const VIADUCT_SOUTH = [[-3000, -748], [-2800, -746], [-2500, -728], [-2150, -683], [-1950, -642], [-1700, -569], [-1550, -510], [-1300, -399], [-1200, -371],
  [-1100, -358], [-750, -351], [-200, -275], [550, -268], [1100, -284], [1500, -307], [1800, -308], [1900, -293], [2150, -220], [2300, -194], [2500, -193],
  [2850, -209], [3000, -210], [3200, -204], [3450, -175], [3800, -105], [4050, -31], [5000, 349]];
/** Road surface of the main line, metres above the sea, good to about 1 m: heights of the hundred-metre posts less 22.9 m, which is
 * by how much they lie above the official heights of the ground on the embankments. */
const MAIN_HEIGHT = [[-3019, 10.3], [-2720, 9.1], [-2520, 10.3], [-1833, 21.1], [-1737, 22.3], [-1547, 22.9], [-892, 15.5], [-796, 13.3], [-498, 9.1], [-203, 7.1],
  [-5, 8.8], [195, 11.7], [1792, 8.8], [2174, 10.6], [2472, 9.6], [2671, 9.8], [3271, 14.2], [3764, 12.1], [4240, 12.3], [4982, 17.2], [5075, 18.5]];
/** Where the main line stands on piers instead of an embankment. That it does so west of u -950 and east of 4300 is an estimate. */
const ON_PIERS = [[-3000, -950], [-650, -550], [0, 1040], [2200, 3560], [4300, 5000]];
/** 示意: about 15 m where nothing asks for more. West of u -1100 the southern viaduct passes above the main line and so has to be higher. */
const SOUTH_HEIGHT = [[-3000, 16], [-2000, 23], [-1500, 27], [-1100, 25], [-750, 19], [-400, 15], [4000, 15], [5000, 21]];
const NORTH_HEIGHT = [[-3000, 16], [-2000, 22], [-1500, 24.5], [-900, 20], [-450, 15], [4000, 15], [5000, 21]];

/** Value of a line of [u, value] at u; beyond its ends the nearest one. */
export function valueAt(line, u) {
  for (let i = 1; i < line.length; i++) if (u <= line[i][0]) {
    const [[a, x], [b, y]] = [line[i - 1], line[i]];
    return x + (y - x) * Math.max(0, Math.min(1, (u - a) / (b - a)));
  }
  return line.at(-1)[1];
}
const steps = (...lists) => [...new Set(lists.flat().map(([u]) => Math.min(5000, Math.max(-3000, u))))].sort((a, b) => a - b);
/** One of the two carriageways at u, or the middle between them. */
const MAIN = steps(MAIN_NORTH, MAIN_SOUTH).map(u => [u, (valueAt(MAIN_NORTH, u) + valueAt(MAIN_SOUTH, u)) / 2]);
const road = (id, width, line, height, more) => Object.freeze({id, width, line: line.map(([u, v]) => [u, v]), height: u => valueAt(height, u), ...more});
/** Widths: 28 m and 11 m are estimates from the distance of the lines and the crest of the embankment. */
export const MOTORWAY = Object.freeze({
  main: road("main", 28, MAIN, MAIN_HEIGHT, {deep: 1.6, onPiers: u => ON_PIERS.some(([a, b]) => u >= a && u <= b)}),
  south: road("south", 11, VIADUCT_SOUTH, SOUTH_HEIGHT, {deep: 2, onPiers: () => true}),
  north: road("north", 11, VIADUCT_NORTH, NORTH_HEIGHT, {deep: 2, onPiers: () => true}),
  heightSource: "示意", parapet: 1.1, lamp: 12, embankmentSlope: 1.6   // all 示意: no open data
});

// ---- streets, bridges and the underpass
/** [name, width, line] */
export const STREETS = Object.freeze([
  ["濱江街", 40, [[2241, -165], [1729, -309], [461, -267], [-293, -269], [-377, -250]]],
  ["撫遠街（跑道東端）", 40, [[2290, -160], [2752, -164], [2880, -108], [2906, -13], [2872, 269]]],
  ["塔悠路", 40, [[2862, 311], [3181, 1930]]],
  ["復興北路", 38, [[514, 2463], [530, 2435], [520, 1711], [491, 448], [474, 394]]],
  ["敦化北路", 70, [[1031, 2361], [1004, 1285], [1074, 1077], [1157, 937], [1178, 843], [1219, 817]]],
  ["民族東路", 23, [[-1655, 243], [233, 215], [375, 294], [470, 383], [516, 395], [1082, 861]]],
  ["民權東路", 37, [[2892, 611], [1833, 811], [1247, 892], [469, 842], [-1140, 867]]],
  ["民權東路六段", 30, [[3951, 211], [4074, 162], [4125, 119], [4176, 114], [4236, 78], [4240, 55], [4501, -25], [4513, -44], [4811, -78], [5567, -72],
    [5981, 114], [6165, 104], [6300, -43]]],
  ["民權東路六段", 30, [[6497, -387], [6531, -404], [6608, -536], [6608, -581]]],
  ["建國北路（高架橋在上）", 69, [[-628, 10], [-633, 257], [-428, 406], [-379, 417], [-375, 447], [-245, 575], [-216, 965], [-234, 1215], [-211, 1908], [-228, 1943]]],
  ["松江路", 40, [[-558, 2696], [-573, 2658], [-626, 323], [-644, 289]]],
  ["新生北路", 40, [[-1525, -317], [-1435, -214], [-1259, -138], [-1182, -10], [-1153, 1795], [-1142, 1955], [-1113, 2011]]],
  ["民生東路", 31, [[-175, 1356], [961, 1331], [2988, 1083]]],
  ["南京東路", 40, [[3157, 1959], [-165, 2008]]],
  ["光復北路", 21, [[1549, 869], [1704, 1629], [1789, 1768], [1864, 1955], [1922, 2001], [1928, 2332]]],
  ["富錦街", 18, [[1155, 1023], [1275, 1068], [1398, 1068]]],
  ["富錦街", 12, [[1599, 1015], [2628, 891], [2777, 780], [2823, 644]]],
  ["松山機場道路", 26, [[1161, 800], [1161, 701], [1346, 698], [1346, 755], [1376, 798], [1251, 808]]],
  ["北安路", 30, [[-1349, -450], [-1308, -522], [-1273, -687], [-1155, -790], [-1085, -823], [-923, -858], [-116, -851], [-97, -1014], [-74, -1036],
    [736, -1120], [810, -1183], [858, -1264], [955, -1721], [1045, -1797], [1308, -1779], [1608, -1675], [1756, -1665], [1824, -1700]]],
  ["明水路", 27, [[-82, -846], [1058, -847], [1151, -873], [1220, -960], [1220, -1107], [1105, -1438], [1092, -1664], [1167, -1745], [1273, -1758]]],
  ["樂群一路", 16, [[2901, -902], [2825, -899], [2506, -771], [2414, -764], [2224, -766], [1769, -851], [1163, -847]]],
  ["堤頂大道", 40, [[2036, -1677], [2103, -1618], [2266, -1262], [2433, -1078], [2516, -1034], [3102, -875], [3248, -676], [3248, -635]]],
  ["堤頂大道", 39, [[3367, -410], [3381, -38], [3315, 183], [3312, 352], [3492, 1384], [3553, 1413], [3559, 1449], [3636, 1499], [3779, 1524]]],
  ["舊宗路", 33, [[4275, 1240], [4244, 1240], [4203, 1146], [3575, 303], [3547, 208], [3532, -259], [3467, -363], [3414, -374], [3384, -474], [3363, -477],
    [3290, -607]]],
  ["瑞光路", 20, [[2535, -1287], [3517, -847], [3859, -644], [4010, -533], [4475, -82], [4484, -43]]],
  ["行善路", 30, [[4170, 1070], [4492, 771], [4572, 625], [4607, 605], [4659, 410], [4659, 247]]]
]);
/** Two street flyovers with one lane each, on both sides of the southern viaduct. Their height is 示意. */
export const FLYOVERS = Object.freeze({name: "濱江跨越橋", width: 5.5, height: 10, lines: [[[126, -279], [637, -282]], [[126, -263], [635, -259]]]});
/** deck: metres above the sea along the bridge, as [share of its length, height], 示意. 大直橋 passes below the motorway; its pylon is not drawn, because no height is published. */
export const BRIDGES = Object.freeze([
  {name: "大直橋", width: 39, line: [[460, -342], [458.4, -412], [446, -959]], deck: [[0, 4.6], [.11, 5], [.35, 12], [.65, 13], [1, 6]]},
  {name: "民權大橋", width: 25, line: [[2786, 631], [3758, 275]], deck: [[0, 5], [.2, 12], [.65, 12.5], [1, 6]]}
]);
/** 復興北路 below the runway: ramps from the street down to the two portals. The southern one is set back by 10 m, as much as its place is uncertain, to the outside of the fence. */
export const UNDERPASS = Object.freeze({name: "復興北路車行地下道", width: 22, ramps: [[[474, 394], [482.5, 336.5]], [[463, -243], [467, -163]]]});

// ---- the Keelung River (基隆河) and the land that belongs to it
const RIVER = [[[-455, -820], [350, -795], [375, -775], [430, -785], [460, -750], [480, -770], [750, -780], [890, -750], [1290, -745], [1390, -710], [1425, -725],
  [1465, -700], [1570, -695], [1600, -670], [1675, -665], [1700, -635], [1755, -645], [2140, -440], [2175, -450], [2195, -430], [2310, -435], [2445, -505],
  [2845, -790], [3020, -805], [3080, -780], [3195, -645], [3325, -300], [3275, -230], [3320, -180], [3305, -150], [3325, -135], [3290, 45], [3250, 100], [3205, 260],
  [3100, 425], [3105, 515], [3080, 540], [3105, 570], [3135, 720], [3175, 760], [3200, 870], [3295, 1070], [3285, 1120], [3340, 1325], [3300, 1380], [3345, 1455],
  [3350, 1660], [3400, 1775], [3465, 1840], [3680, 1840], [3710, 1810], [3820, 1805], [3850, 1775], [3935, 1775], [4010, 1725], [4245, 1690], [4340, 1630],
  [4425, 1625], [4680, 1535], [4965, 1355], [5270, 1030], [5300, 1040], [5300, 1135], [5240, 1175], [5090, 1370], [4965, 1475], [4825, 1545], [4760, 1605],
  [4455, 1700], [4365, 1785], [4385, 1810], [4370, 1830], [4270, 1740], [4155, 1805], [3960, 1830], [3925, 1860], [3870, 1850], [3630, 1925], [3605, 1955],
  [3565, 1925], [3435, 1930], [3290, 1820], [3245, 1755], [3225, 1515], [3275, 1445], [3215, 1375], [3220, 1280], [3190, 1250], [3175, 1085], [3120, 965], [3130, 935],
  [2985, 665], [3005, 590], [2970, 555], [2985, 435], [3130, 170], [3195, -15], [3210, -175], [3260, -220], [3205, -285], [3205, -370], [3160, -420], [3150, -510],
  [3045, -665], [2950, -710], [2875, -700], [2505, -370], [2305, -285], [2115, -290], [1820, -470], [1560, -565], [1305, -605], [1185, -615], [1140, -600], [930, -620],
  [900, -640], [485, -640], [455, -675], [400, -645], [230, -640], [185, -660], [140, -630], [85, -655], [55, -635], [-205, -640], [-230, -670], [-250, -650],
  [-350, -655], [-480, -650], [-585, -645], [-600, -625], [-705, -650], [-905, -645], [-1030, -600], [-1180, -420], [-1225, -465], [-1230, -630], [-1090, -765],
  [-970, -800], [-520, -795]],
  [[-2675, -1500], [-2560, -1490], [-2510, -1300], [-2465, -1220], [-2250, -1015], [-2110, -965], [-1985, -885], [-1895, -865], [-1815, -795],
  [-1675, -735], [-1565, -610], [-1580, -580], [-1460, -465], [-1475, -415], [-1335, -275], [-1185, -390], [-1145, -345], [-1160, -300], [-1200, -230], [-1235, -195],
  [-1295, -220], [-1330, -190], [-1410, -225], [-1480, -290], [-1490, -355], [-1595, -485], [-1590, -520], [-1700, -630], [-1830, -660], [-1920, -755], [-2035, -755],
  [-2240, -820], [-2395, -925], [-2535, -1090], [-2655, -1350]]];
/** Dike, wall or motorway that ends the land of the river, from west to east. How high its crest is, is not published. */
const FLOOD_SOUTH = [[-2790, -1503], [-2748, -1343], [-2683, -1192], [-2586, -1043], [-2470, -916], [-2247, -761], [-1809, -571], [-1840, -489], [-1779, -423],
  [-1743, -432], [-1768, -458], [-1694, -474], [-1654, -454], [-1629, -405], [-1568, -410], [-1540, -341], [-1462, -236], [-1288, -154], [-1216, -167], [-990, -292],
  [-950, -352], [-859, -325], [-855, -405], [-837, -427], [-814, -430], [-740, -414], [-734, -424], [-355, -420], [-219, -362], [-216, -343], [53, -380], [1583, -401],
  [1778, -375], [2097, -271], [2298, -234], [2924, -257], [2935, -93], [2893, 389], [2953, 692], [2990, 735], [3212, 1862], [3254, 1942], [3333, 1988], [3459, 1999],
  [3572, 1983], [4453, 1729], [4794, 1606], [5029, 1451], [5143, 1345], [5299, 1160]];
const FLOOD_NORTH = [[-2443, -1593], [-2410, -1448], [-2363, -1331], [-2285, -1199], [-2188, -1070], [-2105, -1002], [-1880, -876], [-1630, -711], [-1521, -588],
  [-1434, -412], [-1373, -411], [-1341, -430], [-1294, -508], [-1293, -615], [-1280, -658], [-1148, -778], [-1065, -816], [-883, -852], [-684, -837], [-640, -846],
  [469, -819], [511, -832], [1050, -839], [1145, -857], [1752, -860], [2260, -769], [2502, -780], [2740, -874], [2862, -894], [2927, -892], [3064, -855], [3137, -797],
  [3266, -610], [3317, -512], [3347, -407], [3365, -67], [3294, 195], [3289, 294], [3328, 621], [3523, 1631], [3544, 1681], [3585, 1720], [3599, 1711], [3724, 1741],
  [3744, 1734], [3762, 1756], [4251, 1621], [4289, 1568], [4657, 1384], [4929, 1223], [5300, 906]];
const FLOOD_LAND = [...FLOOD_SOUTH, ...[...FLOOD_NORTH].reverse()];
const BANKS = RIVER.map(a => [...a, a[0]]), DIKES = [...FLOOD_LAND, FLOOD_LAND[0]];

/**
 * How high houses are: [quarter, u from, to, v from, to, typical height, that of the tallest tenth]. GHS-BUILT-H gives means of
 * about 90 m of ground, in which single towers vanish; the building permits have more of them in the new quarters.
 */
export const QUARTERS = Object.freeze([
  ["濱江街 south side", -400, 2300, -260, -170, 6, 8],
  ["濱江街 - motorway", 0, 1700, -365, -310, 5, 8],
  ["中山", -1600, -250, 230, 900, 15, 22],
  ["民權東路 復興北路", -100, 950, 480, 1500, 19, 27],
  ["敦化北路 east", 1250, 2300, 900, 1500, 13, 18],
  ["民生社區 富錦街", 1700, 2850, 720, 1500, 12, 18],
  ["east end 撫遠街", 2600, 2850, 300, 900, 9, 10],
  ["大直", -200, 1200, -1400, -850, 13, 24],
  ["大彎 樂群", 1200, 2900, -1450, -900, 23, 30],
  ["內湖 north of motorway", 3300, 5000, -1400, -250, 13, 19],
  ["內湖 south of motorway", 3500, 5000, 300, 1500, 14, 19]
]);
const USUAL = [12, 18];
/** [typical, tallest tenth] of the houses at a place. */
export function heightsAt(u, v) {
  const row = QUARTERS.find(([, u0, u1, v0, v1]) => u >= u0 && u <= u1 && v >= v0 && v <= v1);
  return row ? [row[5], row[6]] : USUAL;
}

// ---- rules
export const inside = (outline, u, v) => {
  let is = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [a, b] = outline[i], [c, d] = outline[j];
    if (b > v !== d > v && u < a + (v - b) * (c - a) / (d - b)) is = !is;
  }
  return is;
};
export function distanceTo(line, u, v) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [x, y] = line[i - 1], dx = line[i][0] - x, dy = line[i][1] - y, t = Math.max(0, Math.min(1, ((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy)));
    least = Math.min(least, Math.hypot(u - x - dx * t, v - y - dy * t));
  }
  return least;
}
/** Metres to the water, negative on it. */
export function toWater(u, v) {
  const far = Math.min(...BANKS.map(a => distanceTo(a, u, v)));
  return RIVER.some(a => inside(a, u, v)) ? -far : far;
}
/** Water, parks and all other land between the two flood lines: nobody builds a house there. */
export const inFloodLand = (u, v) => inside(FLOOD_LAND, u, v);
/** The nearest street, metres to its edge: negative on it. */
export function toStreet(u, v) {
  let least = Infinity;
  for (const [, width, line] of STREETS) least = Math.min(least, distanceTo(line, u, v) - width / 2);
  return least;
}
/** Metres to the edge of the nearest carriageway of the motorway or of a bridge, seen from above; the foot of an embankment counts. */
export function toMotorway(u, v) {
  const {main, south, north, embankmentSlope} = MOTORWAY;
  let least = Math.min(distanceTo(south.line, u, v) - south.width / 2, distanceTo(north.line, u, v) - north.width / 2);
  least = Math.min(least, distanceTo(main.line, u, v) - main.width / 2 - (main.onPiers(u) ? 0 : (main.height(u) - APRON) * embankmentSlope));
  for (const {width, line} of BRIDGES) least = Math.min(least, distanceTo(line, u, v) - width / 2);
  return least;
}
/** Whether a house may stand here as far as the surroundings go; the fence of the airport is another matter. */
export function mayBuild(u, v, room = 3) {
  // Most places are far from any edge: what holds in the middle of a square of 40 m then holds in all of it.
  const i = Math.floor(u / 40), j = Math.floor(v / 40), key = i * 65536 + j;
  let edge = EDGES.get(key);
  if (edge === undefined) {
    const x = i * 40 + 20, y = j * 40 + 20, dike = distanceTo(DIKES, x, y);
    EDGES.set(key, edge = Math.min(inFloodLand(x, y) ? -dike : dike, toWater(x, y) - 20, toStreet(x, y), toMotorway(x, y)));
  }
  if (edge > 29 + room) return true;
  if (edge < -29) return false;
  return !inFloodLand(u, v) && toStreet(u, v) > room && toMotorway(u, v) > room && toWater(u, v) > 20;
}
const EDGES = new Map();

/**
 * Highest that the ground may be at a place, metres above the sea: the heights of the country have the embankment of the main line
 * in them, as a ridge of up to 10.5 m on a grid of 20 m, and the mesh would stand in it. Beside the embankment it is 4 to 5 m.
 */
export function highestLand(u, v) {
  const {main} = MOTORWAY, far = distanceTo(main.line, u, v);
  return far > 150 ? Infinity : Math.min(4.6, main.height(u) - 3) + Math.max(0, far - 50) * .5;
}

// ---- credits
const statement = (provider, year, name) => `${provider} ${year} ${name} 此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。政府資料開放授權條款：https://data.gov.tw/license`;
const open = (id, provider, year, name, use) => Object.freeze({id, name, use, url: "https://data.gov.tw/dataset/" + id, attribution: statement(provider, year, name)});
const WORKS = "臺北市政府工務局新建工程處", RIVERS = "臺北市政府工務局水利工程處";
/** Everything above is made from these. The year is that of the version that was read. */
export const CREDITS = Object.freeze([
  open(73232, "內政部國土測繪中心", 2026, "國道及省道（含快速公路以上等級）道路中線 1151110", "國道 1 號主線與兩側高架橋的位置"),
  open(95016, "交通部高速公路局", 2024, "國道百公尺里程樁", "國道 1 號主線的路面高度，並核對位置"),
  open(178729, "內政部", 2026, "2026年版全臺灣20公尺網格數值地形模型DTM資料", "由里程樁高度換算路面高度"),
  open(156810, WORKS, 2025, "臺北市寬度超過8公尺道路GIS圖資 2025-09", "街道的位置與寬度"),
  open(145817, WORKS, 2026, "臺北市橋梁資訊", "橋梁的位置、長度與寬度"),
  open(128938, WORKS, 2026, "臺北市隧道資訊", "復興北路地下道"),
  open(128939, WORKS, 2026, "臺北市地下道資訊", "復興北路地下道"),
  open(121642, RIVERS, 2026, "臺北市河川區域線", "堤防以內的範圍"),
  open(143902, RIVERS, 2026, "臺北市河濱公園", "河濱公園的範圍"),
  open(121985, RIVERS, 2026, "臺北市堤防起迄點位資料集", "堤防以內的範圍"),
  open(151936, "臺北市建築管理工程處", 2026, "臺北市建築執照套繪圖", "新市區較高樓房的樓層數，抽樣"),
  Object.freeze({id: "worldcover", name: "ESA WorldCover 10 m 2021 v200 與 Sentinel-2 年度合成圖 2020、2021", use: "河岸線，以及鋪面、草地與河水的顏色", url: "https://esa-worldcover.org/en/data-access",
    attribution: "© ESA WorldCover project 2020, 2021 / Contains modified Copernicus Sentinel data (2020, 2021) processed by ESA WorldCover consortium. CC BY 4.0"}),
  Object.freeze({id: "ghs-built-h", name: "GHS-BUILT-H R2023A", use: "各區房屋的一般高度", url: "https://registry.opendata.aws/ghs-built-h/",
    attribution: "GHS-BUILT-H R2023A © European Union, European Commission, Joint Research Centre. CC BY 4.0"})
]);
