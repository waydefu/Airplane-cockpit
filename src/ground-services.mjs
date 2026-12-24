// SPDX-License-Identifier: GPL-2.0-only
// Ground service table: the only place where a service is registered. ground-logic.mjs runs it, ground-panel.mjs shows it,
// ground-layout.mjs says where its vehicles stand. "How to add a service" is in docs/ARCHITECTURE.zh-TW.md.
//
//   id, label, help      name and one plain sentence (zh-TW)
//   crew                 who or what stands there; used in "the area is not clear"
//   zone                 vehicles of one zone share roads, so only one group of them moves at a time
//   seconds              length of each phase, from timing-logic.mjs; the way there and back is in it
//   drive                the part of arriving and leaving in which it moves, 示意; the rest is work beside the aircraft, see
//                        ground-time-logic.mjs
//   pause                where the movement rests for that work, 0-1; else at the end of the way in and before the way out
//   blocks               engines (0 left, 1 right) whose danger area it stands in; a test compares this with the layout
//   stops                sentence if engines must not be started for another reason than the area
//   stays                stays at the aircraft until it is sent away
//   sendAway             button text while it is there
//   door                 the door it works at: nobody can move that door by hand while the vehicle touches the aircraft
//   covers               covers (access-logic.mjs) its crew opens and closes; not by hand either while it is there
//   allowed(s)           "" or why it cannot come now
//   mayLeave(s)          "" or why it cannot be sent away now
//   onArrive, onActive, onLeave, onDone (s)   what it does to the aircraft at that moment
//   work(s, share)       what one step of the active phase does; true ends the phase early
//   ready(s), clear(s)   "" or what it is waiting for: before the active phase, before it leaves
import {doorRefusal} from "./doors-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {addFuel, totalFuel, TANK_CAPACITY_KG} from "./fuel-logic.mjs";
import {START_ORDER, engineTurning} from "./engine-logic.mjs";
import {TIMES} from "./timing-logic.mjs";

const OPEN = 0.98,
  SHUT = 0.02; // actual door position that counts as open or closed
const cabinDoor = id => ({
  door: id,
  allowed: s => doorRefusal(s, id),
  onArrive: s => {
    s.doorTargets[id] = 1;
  },
  ready: s => (s.doors[id] >= OPEN ? "" : "等待機門打開"),
  onLeave: s => {
    s.doorTargets[id] = 0;
  },
  clear: s => (s.doors[id] <= SHUT ? "" : "等待機門關閉")
});
// The loader stops short of the door, waits until it is open, then drives up; the door closes once the loader has gone.
const cargoDoor = id => ({
  door: id,
  allowed: s => doorRefusal(s, id),
  onArrive: s => {
    s.doorTargets[id] = 1;
  },
  ready: s => (s.doors[id] >= OPEN ? "" : hasAc(s) ? "等待貨艙門打開" : "貨艙門沒有電力，請先接通交流電"),
  onDone: s => {
    s.doorTargets[id] = 0;
  }
});

/** The crew opens these covers once it stands there, and closes them before it leaves. */
const atCovers = ids => {
  const set = target => s => {
    for (const id of ids) s.access.targets[id] = target;
  };
  return {
    covers: ids,
    onArrive: set(1),
    ready: s => (ids.every(id => s.access.at[id] >= OPEN) ? "" : "等待蓋子打開"),
    onLeave: set(0),
    clear: s => (ids.every(id => s.access.at[id] <= SHUT) ? "" : "等待蓋子關上")
  };
};

/** One visit of the truck, kg: 示意. */
export const FUEL_PER_VISIT = 5000;
const [CONTAINER, TROLLEY] = [TIMES.cargoContainer.value, TIMES.cateringTrolley.value];
/** Seconds of the three phases: the ways from the table, `active` as given. */
const times = (name, active) => Object.freeze({arriving: TIMES[name + "Arrive"].value, active, leaving: TIMES[name + "Leave"].value});
/** The times of Airbus are for containers, and here bags go up a belt. */
const BAGS_TIME = "時間以貨櫃估算，僅供示意。";
const FULL_KG = TANK_CAPACITY_KG.reduce((sum, limit) => sum + limit, 0);

export const SERVICES = Object.freeze([
  {
    id: "power",
    label: "外部電源車",
    crew: "電源車人員",
    zone: "nose",
    help: "接上或拔除機頭下方的外部電源線。拔除前要先關掉 EXT PWR。",
    seconds: times("power", TIMES.powerWork.value),
    drive: {arriving: 12, leaving: 12}, // on foot: there, at the socket, and back
    pause: 0.5,
    blocks: [],
    stays: true,
    sendAway: "拔除電源線",
    mayLeave: s => (s.externalPower ? "飛機還在使用外部電源，請先關掉 EXT PWR" : ""),
    onActive: s => {
      s.externalConnected = true;
    },
    onLeave: s => {
      s.externalConnected = false;
    },
    texts: {
      arriving: "人員正在接外部電源線",
      active: "外部電源線已接妥，可以按 EXT PWR",
      leaving: "人員正在拔除外部電源線",
      done: "外部電源線已拔除"
    }
  },
  {
    id: "stairs",
    label: "登機梯",
    crew: "登機梯",
    zone: "left",
    help: "靠上左前門，機門隨後打開；離開前機門會先關上。",
    seconds: times("stairs", 2),
    drive: {arriving: 16, leaving: 15},
    blocks: [],
    stays: true,
    sendAway: "請登機梯離開",
    ...cabinDoor("L1"),
    texts: {
      arriving: "登機梯靠上左前門並固定",
      active: "登機梯已靠妥，左前門已打開",
      leaving: "左前門已關閉，登機梯收好後離開",
      done: "登機梯已離開"
    }
  },
  {
    id: "loadForward",
    label: "前貨艙裝載",
    crew: "前貨艙裝載機",
    zone: "frontRight",
    help: "輸送帶裝載機把行李送進前貨艙。貨艙門需要交流電才能打開。" + BAGS_TIME,
    seconds: times("cargo", TIMES.cargoForwardContainers.value * CONTAINER), // 示意: only to load
    drive: {arriving: 19, leaving: 22},
    blocks: [1],
    ...cargoDoor("cargoFwd"),
    texts: {
      arriving: "前貨艙裝載機與行李車靠近並就位",
      active: "前貨艙開始裝載",
      leaving: "前貨艙裝載完成，收好後離開",
      done: "前貨艙車輛已離開，貨艙門關閉"
    }
  },
  {
    id: "loadAft",
    label: "後貨艙裝載",
    crew: "後貨艙裝載機",
    zone: "aftRight",
    help: "輸送帶裝載機把行李送進後貨艙。貨艙門需要交流電才能打開。" + BAGS_TIME,
    seconds: times("cargo", TIMES.cargoAftContainers.value * CONTAINER), // 示意: only to load
    drive: {arriving: 19, leaving: 22},
    blocks: [1],
    ...cargoDoor("cargoAft"),
    texts: {
      arriving: "後貨艙裝載機與行李車靠近並就位",
      active: "後貨艙開始裝載",
      leaving: "後貨艙裝載完成，收好後離開",
      done: "後貨艙車輛已離開，貨艙門關閉"
    }
  },
  {
    id: "fuelling",
    label: "加油",
    crew: "加油車",
    zone: "frontRight",
    help: "從右翼加油，每次最多 " + FUEL_PER_VISIT.toLocaleString("en-US") + " 公斤，約 " + TIMES.fuelWork.value / 60 + " 分鐘。",
    seconds: times("fuel", TIMES.fuelWork.value),
    drive: {arriving: 18, leaving: 17},
    blocks: [],
    stops: "加油尚未結束",
    ...atCovers(["fuelPanel", "fuelPort"]),
    allowed: s => (engineTurning(s, 0) || engineTurning(s, 1) ? "引擎運轉中不能加油" : totalFuel(s) > FULL_KG - 1 ? "油箱已滿" : ""),
    work: (s, share) => addFuel(s, FUEL_PER_VISIT * share) < FUEL_PER_VISIT * share * 0.999, // full
    texts: {arriving: "加油車靠近右翼，接上接地線與油管", active: "油管已接妥，加油中", leaving: "加油完成，收好油管後離開", done: "加油車已離開"}
  },
  {
    id: "catering",
    label: "空廚車",
    crew: "空廚車",
    zone: "frontRight",
    help: "升降車廂靠上右前門補給餐車。",
    seconds: times("catering", TIMES.cateringTrolleysFront.value * TROLLEY),
    drive: {arriving: 16, leaving: 15},
    blocks: [],
    ...cabinDoor("R1"),
    texts: {arriving: "空廚車靠近右前門並升起車廂", active: "右前門已打開，開始補給", leaving: "補給完成，收好車廂後離開", done: "空廚車已離開"}
  },
  {
    id: "clearance",
    label: "淨空並許可開車",
    crew: "地面指揮員",
    zone: "signal",
    help: "請所有車輛離開、關上艙門與蓋子，再由耳機員確認引擎周圍淨空並打出啟動手勢。",
    seconds: {arriving: 15, active: 5, leaving: 1},
    blocks: [],
    clearsStand: true,
    texts: {
      arriving: "耳機員正在檢查引擎周圍",
      active: "指揮員準備打手勢",
      leaving: "引擎周圍淨空，可以啟動引擎，建議先啟動" + ["一", "二"][START_ORDER[0]] + "號",
      cancelled: "淨空確認已取消，尚未許可啟動引擎",
      done: ""
    }
  }
]);

const BY_ID = new Map(SERVICES.map(service => [service.id, service]));
export const serviceById = id => BY_ID.get(id);
