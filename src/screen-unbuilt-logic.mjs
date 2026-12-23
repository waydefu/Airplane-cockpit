// SPDX-License-Identifier: GPL-2.0-only
// Windows whose system is not simulated. With power they say so in small dim letters instead of showing invented digits.
// To build one of them, give it a module of its own and take it out here.
import {hasAc} from "./electrical-logic.mjs";
import {COLORS as C} from "./displays-pen-logic.mjs";

/** `lines`: what the glass says. One picture may serve several places, see `places`. */
const unbuilt = (id, name, size, lines, places, tells) => ({
  id, on: true, name, size, places, unbuilt: true, lit: hasAc, fields: [],
  paint(p) {
    const [w, h] = size, step = h / (lines.length + 1), letters = Math.min(26, h * .5);
    lines.forEach((line, i) => p.zh(line, w / 2, step * (i + 1), letters, C.dim, "center"));
  },
  tell: () => tells || "尚未實作，沒有內容可顯示"
});
/** The same window on the other side of the flight deck. */
const mirror = ([a, b, c, d]) => [b, a, d, c].map(([x, y, z]) => [x, y, -z]);

const RMP_ACTIVE = [[-.2341, -.091, .2391], [-.2341, -.091, .1949], [-.2201, -.0934, .1949], [-.2201, -.0934, .2391]];
const RMP_STANDBY = [[-.2345, -.091, .1714], [-.2345, -.091, .1271], [-.2204, -.0934, .1271], [-.2204, -.0934, .1714]];
const QNH = [[-.3778, .5002, .2673], [-.3778, .5002, .2353], [-.3734, .4856, .2353], [-.3734, .4856, .2673]];
const DCDU = [[-.4991, .0402, .2213], [-.4991, .0402, .1265], [-.481, -.0204, .1265], [-.481, -.0204, .2213]];
const DCDU_RIGHT = [[-.4991, .0402, -.1384], [-.4991, .0402, -.2332], [-.481, -.0204, -.2332], [-.481, -.0204, -.1384]];

export const UNBUILT_SCREENS = [
  unbuilt("rmp", "無線電面板（RMP）", [128, 42], ["未實作"], [
    {painted: "RMP 1 ACTIVE", corners: RMP_ACTIVE}, {painted: "RMP 1 STBY", corners: RMP_STANDBY},
    {painted: "RMP 2 ACTIVE", corners: mirror(RMP_STANDBY)}, {painted: "RMP 2 STBY", corners: mirror(RMP_ACTIVE)}
  ], "調頻尚未實作。「塔台」面板的無線電是預錄示範"),
  unbuilt("qnh", "氣壓設定（QNH）", [112, 52], ["未實作"], [
    {painted: "EFIS 1", corners: QNH}, {painted: "EFIS 2", corners: mirror(QNH)}
  ], "氣壓設定尚未實作，高度以機場標高顯示"),
  unbuilt("dcdu", "資料鏈路顯示器（DCDU）", [192, 126], ["DCDU", "未實作"], [
    {part: "dcduScreenL", corners: DCDU}, {part: "dcduScreenR", corners: DCDU_RIGHT}
  ]),
  unbuilt("atc", "應答機（ATC）", [120, 72], ["未實作"], [
    {part: "atc_screen", corners: [[-.0235, -.1332, -.195], [-.0235, -.1332, -.2314], [-.0015, -.1369, -.2314], [-.0015, -.1369, -.195]]}
  ]),
  unbuilt("dme", "備用方位儀表（DDRMI）", [96, 36], ["未實作"], [
    {part: "ddrmi_dme1_screen", corners: [[-.531, .1344, .1713], [-.531, .1344, .1465], [-.5285, .1258, .1465], [-.5285, .1258, .1713]]},
    {part: "ddrmi_dme2_screen", corners: [[-.531, .1344, .1385], [-.531, .1344, .1137], [-.5285, .1258, .1137], [-.5285, .1258, .1385]]}
  ]),
  unbuilt("trim", "方向舵配平", [108, 40], ["未實作"], [
    {painted: "RUD TRIM", corners: [[.1026, -.1342, .0327], [.1026, -.1342, .0056], [.1125, -.1342, .0056], [.1125, -.1342, .0327]]}
  ])
];
