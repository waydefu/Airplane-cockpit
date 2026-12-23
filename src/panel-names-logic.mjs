// SPDX-License-Identifier: GPL-2.0-only
// What a tap says about parts that show something or look as if they could be pressed, but are no controls. Everything
// without an entry gets the general sentence of the viewer. Pure tables.
import {displayKind} from "./interaction.mjs";
import {paneHit} from "./glass-logic.mjs";

const DISPLAY_TEXT = {
  PFD: "主飛行顯示器（PFD）：姿態、速度、高度與航向。青色是選定的目標，不是實際狀態",
  ND: "導航顯示器（ND）：目前只有航向，航路與地圖尚未實作",
  EWD: "引擎與警告顯示器（E/WD）：引擎參數與提示",
  ECAM: "系統顯示器（SD）：用中央操縱台的 ECAM 按鍵換頁",
  MCDU: "MCDU 顯示幕：FMGS 等功能尚未實作"
};
/** Panels with keys that do nothing yet: the area as four corners, see glass-logic.mjs. */
const area = (x0, y0, x1, y1, left, right) => [[x0, y0, left], [x0, y0, right], [x1, y1, right], [x1, y1, left]];
const AREAS = [
  {text: "MCDU 按鍵尚未實作，無法輸入", corners: area(-.3574, -.0675, -.254, -.0845, .2387, .123)},
  {text: "MCDU 按鍵尚未實作，無法輸入", corners: area(-.3574, -.0675, -.254, -.0845, -.126, -.242)},
  {text: "無線電面板（RMP 1）尚未實作。「塔台」面板的無線電是預錄示範", corners: area(-.232, -.0913, -.160, -.1032, .2397, .1253)},
  {text: "無線電面板（RMP 2）尚未實作。「塔台」面板的無線電是預錄示範", corners: area(-.232, -.0913, -.160, -.1032, -.1253, -.2397)},
  {text: "音訊面板（ACP 1）尚未實作，音量請到「設定」調整", corners: area(-.153, -.1043, -.084, -.1157, .2385, .1264)},
  {text: "音訊面板（ACP 2）尚未實作，音量請到「設定」調整", corners: area(-.153, -.1043, -.084, -.1157, -.1264, -.2385)},
  {text: "應答機與防撞系統面板（ATC/TCAS）尚未實作", corners: area(-.0235, -.1257, .021, -.133, -.126, -.2435)},
  {text: "氣象雷達面板尚未實作", corners: area(-.020, -.1263, .027, -.134, .2351, .1301)}
];

/** name: what the picker calls the part under the finger; origin, direction: the line of sight. "" if there is nothing to add. */
export function partText(name, origin, direction) {
  if (displayKind[name]) return DISPLAY_TEXT[displayKind[name]];
  return AREAS.find(({corners}) => paneHit(origin, direction, corners))?.text || "";
}
