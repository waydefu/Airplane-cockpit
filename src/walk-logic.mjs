// SPDX-License-Identifier: GPL-2.0-only
// The words of the walk-round (walk.mjs): what the captain looks at where the walk stops, and what is there at this moment. Pure rules.
// The second part is read from the state of the aircraft and the ground crew, never from what should be: a door that stands open is said to be open.
// What this aircraft does not have, worn tyres for example, is named as missing (`none`), so that nobody takes silence for a finding.
// What is looked at where: docs/REFERENCES.zh-TW.md section 17. The choice and the words are ours, 示意.
import {ACCESS, ACCESS_IDS} from "./access-logic.mjs";
import {apuRunning} from "./apu-cycle-logic.mjs";
import {DOOR_IDS, DOORS} from "./doors-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {exteriorLighting} from "./exterior-lights-logic.mjs";
import {serviceById} from "./ground-services.mjs";
import {onItsWay} from "./ground-time-logic.mjs";
import {countText} from "./turnaround-logic.mjs";
import {WALK} from "./walk-views.mjs";

/** One line: what, how it is, and whether it still has to change before the aircraft may leave. */
const line = (what, how, open = false) => ({what, how, open});
const position = (at, target) => at !== target ? target ? "正在打開" : "正在關上" : at ? "開著" : "關著";
const doorAt = (s, id) => position(s.doors[id], s.doorTargets[id]);
const isOpen = (s, id) => s.doors[id] > 0 || s.doorTargets[id] > 0;
const door = (s, id) => line(DOORS[id].name, doorAt(s, id), isOpen(s, id));
const coverAt = (s, id) => position(s.access.at[id], s.access.targets[id]);
/** All covers of a place in one line; those that are not shut by name. */
function covers(s, what, ids) {
  const open = ids.filter(id => coverAt(s, id) !== "關著"), all = ids.length > 1 ? "都" : "", first = coverAt(s, ids[0]);
  const same = ids.every(id => coverAt(s, id) === first);
  return line(what, same ? all + first : open.map(id => ACCESS[id].name + coverAt(s, id)).join("、"), open.length > 0);
}

const WORK = {stairs: "靠著機門", fuelling: "正在加油", loadForward: "正在裝行李", loadAft: "正在裝行李", catering: "正在換餐車", boarding: "正在上機"};
/** Called, but not beside the aircraft yet: it waits until the road is free, or drives. */
const isComing = ({id, stay}) => stay.next === "arriving" || stay.phase === "arriving" && onItsWay(serviceById(id), stay);
/** A crew or its vehicle, or nothing if it has not been called. */
function crew(s, what, id) {
  const stay = s.ground.services[id];
  if (!stay) return [];
  const count = countText(s, id), {phase, next, wait} = stay, coming = isComing({id, stay});
  const how = phase === "active" ? WORK[id] + (count && " " + count)
    : coming ? phase === "arriving" ? "正在過來" : "還沒到"
      : phase === "arriving" ? "正在準備"
        : phase === "leaving" && id === "boarding" ? "正在入座"
          : phase === "leaving" && onItsWay(serviceById(id), stay) ? "正在開走"
            : phase === "leaving" || next === "leaving" ? "正在收拾離開" : wait || "在旁邊等";
  return [line(what, how, true)];
}
const chocks = (s, wheel) => line(wheel + "輪擋", s.departure.chocks ? "前後都在" : "已經拿走");
const brake = s => line("停留煞車", s.parkingBrake ? "設定著" : "沒有設定");
const lamp = (what, on) => line(what, on ? "亮著" : "沒亮");

function power(s) {
  const stay = s.ground.services.power;
  if (s.externalConnected) return line("外部電源線", s.externalPower ? "接著，正在供電" : "接著，沒有在用", true);
  return line("外部電源線", stay ? stay.phase === "leaving" ? "正在拔除" : "正在接上" : "沒有接", !!stay);
}
const engine = (s, i) => [
  line("風扇", engineTurning(s, i) ? "還在轉，不要靠近" : "停著"),
  covers(s, "風扇罩與滑油小門", ["cowl" + (i + 1) + "L", "cowl" + (i + 1) + "R", "oil" + (i + 1)])
];
const degrees = value => value ? "放出 " + Math.round(value) + " 度" : "收著";
/** The state has one figure for both sides. */
const surfaces = s => [
  line("縫翼／襟翼", s.slats || s.flaps ? degrees(s.slats) + "／" + degrees(s.flaps) : "都收著"),
  line("副翼", s.aileronDroop === 1 ? "往下垂，因為沒有液壓" : s.aileronDroop ? "正在動" : "平的")
];
function apu(s) {
  const running = apuRunning(s.apu);
  return line("APU", running ? s.apuAvailable ? "運轉中，排氣很燙" : "正在啟動" : s.apuN > 0 ? "正在停下來" : "停著");
}

/** looks: one or two short sentences. none: what a captain looks at and this aircraft does not have. note: said once for the whole walk. now(s): the lines. */
const STOPS = Object.freeze({
  walkNose: {
    looks: "看皮托管和靜壓孔有沒有堵住，雷達罩有沒有扣好。孔堵住，速度和高度就會錯。", none: "探頭的護套", note: "路線與說明是示意",
    now: s => [covers(s, "雷達罩", ["radome"]), covers(s, "氧氣補充口蓋", ["oxygen"]), door(s, "L1"), ...crew(s, "登機梯", "stairs"), ...crew(s, "旅客", "boarding")]
  },
  walkNoseGear: {
    looks: "看輪胎、減震柱和輪擋。插銷沒拔，起飛後輪子收不起來。", none: "安全插銷、胎紋磨損",
    now: s => [chocks(s, "鼻輪"), power(s)]
  },
  walkForwardHold: {
    looks: "看前貨艙門邊有沒有被裝載車撞凹，門關上時要和機身平齊。", none: "凹痕和刮痕",
    now: s => [door(s, "cargoFwd"), ...crew(s, "行李裝載機", "loadForward"), door(s, "R1"), ...crew(s, "空廚車", "catering")]
  },
  walkEngine2: {
    looks: "蹲下來看風扇罩的扣件，再看葉片有沒有缺口、進氣道有沒有異物。", none: "葉片缺口、進氣道異物",
    now: s => engine(s, 1)
  },
  walkRightWing: {
    looks: "看縫翼、襟翼、翼尖和機翼下面有沒有漏油。油從右翼的接頭加進去。", none: "漏油、結霜",
    now: s => [...surfaces(s), covers(s, "加油蓋子", ["fuelPort", "fuelPanel"]), ...crew(s, "加油車", "fuelling")]
  },
  walkRightGear: {
    looks: "看兩個輪胎、煞車和液壓管。煞車夾住時，才看得準還剩多厚。", none: "煞車厚度、胎紋磨損",
    now: s => [chocks(s, "右主輪"), brake(s), covers(s, "起落架艙門", ["wells"]), covers(s, "黃液壓面板蓋", ["hydYellow"])]
  },
  walkAftHold: {
    looks: "看後貨艙門和散裝艙門。沒關好，起飛後艙壓會不正常。", none: "凹痕和刮痕",
    now: s => [door(s, "cargoAft"), ...crew(s, "行李裝載機", "loadAft"), door(s, "cargoBulk")]
  },
  walkTail: {
    looks: "看機尾下面有沒有擦過地的痕跡，再看 APU 的艙門和排氣口。", none: "擦痕",
    now: s => [apu(s), covers(s, "APU 艙門", ["apuL", "apuR"]), covers(s, "清水、污水面板蓋", ["water", "toilet"]), door(s, "R4"), lamp("尾翼標誌燈", exteriorLighting(s).logo)]
  },
  walkLeftGear: {
    looks: "和右邊一樣再看一次，不能只看一邊。衝壓空氣渦輪的艙門也在這附近。", none: "煞車厚度、胎紋磨損",
    now: s => [chocks(s, "左主輪"), brake(s), line(ACCESS.rat.name, s.access.at.rat ? "放下了" : "收在艙內", s.access.at.rat > 0), covers(s, "綠、藍液壓面板蓋", ["hydGreen", "hydBlue"])]
  },
  walkLeftWing: {
    looks: "看副翼、襟翼和翼尖。後緣的放電刷也要數一數。", none: "放電刷缺少、結霜",
    now: s => surfaces(s)
  },
  walkEngine1: {
    looks: "兩具引擎的扣件都要蹲下來看，站著看不出來。", none: "葉片缺口、進氣道異物",
    now: s => engine(s, 0)
  }
});
export const STOP_COUNT = WALK.length;
export const viewAt = at => WALK[at].id;
/** The number of the stop that this view belongs to, or -1. */
export const stopOf = view => WALK.findIndex(({id}) => id === view);
export const nameAt = at => WALK[at].title;

/** Height in the picture, from -1 to 1: on an upright phone what a stop is about lies between these two (tests/walk.test.mjs). */
export const CARD_AT = -.32, ROOM_TO = .3;
/** How much of the bottom, in CSS pixels, the picture has to leave free so that CARD_AT comes to the top of the card. top: of the card in the picture, height: of the picture. */
export const liftFor = (top, height) => Math.max(0, Math.min((1 - ROOM_TO) * height, (1 - CARD_AT) * height - 2 * top));
/**
 * The same for a phone on its side, where the card stands at the right: pixels of the right that are not the picture's, so that the subject comes to
 * the middle of the rest. The rest stays wider than high, or the pose for an upright phone would be taken. left: of the card. In the corner at the left it hides nothing.
 */
export const asideFor = (left, width, height) => left < width / 3 ? 0 : Math.max(0, Math.min(width - left, width - 1.05 * height));

const CREWS = [["登機梯", "stairs"], ["旅客", "boarding"], ["前貨艙的車", "loadForward"], ["後貨艙的車", "loadAft"], ["空廚車", "catering"], ["加油車", "fuelling"]];
/** What still has to change before the aircraft may leave, also what no stop shows: one line for each kind. */
function leftOpen(s) {
  const names = list => list.join("、"), called = CREWS.map(([what, id]) => ({what, id, stay: s.ground.services[id]})).filter(({stay}) => stay), open = [
    ["還沒關的門", DOOR_IDS.filter(id => isOpen(s, id)).map(id => DOORS[id].name.replace(/登機|服務/, ""))],
    ["還沒關的蓋子", ACCESS_IDS.filter(id => coverAt(s, id) !== "關著").map(id => ACCESS[id].name)],
    ["還在旁邊", called.filter(one => !isComing(one)).map(({what}) => what)],
    ["還沒到", called.filter(isComing).map(({what}) => what)]
  ];
  return [...open.filter(([, list]) => list.length).map(([what, list]) => line(what, names(list), true)), power(s)];
}
/** {name, looks, none, note, now: [{what, how, open}]} of a stop. The last one, where the whole aircraft is in the picture, sums up. */
export function stopText(s, at) {
  const stop = STOPS[viewAt(at)], name = nameAt(at);
  if (stop) return {name, looks: stop.looks, none: stop.none, note: stop.note || "", now: stop.now(s)};
  const now = leftOpen(s);
  return {
    name, none: "", note: "",
    looks: now.some(({open}) => open) ? "都看過了。橘色的，推出前還要關好或離開。" : "都看過了。門和蓋子都關著，車輛都離開了。",
    now: [...now, line("輪擋", s.departure.chocks ? "都在" : "已經拿走"), lamp("航行燈", exteriorLighting(s).nav)]
  };
}
