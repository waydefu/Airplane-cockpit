// SPDX-License-Identifier: GPL-2.0-only
// Ground service table: the only place where a service is registered. ground-logic.mjs runs it, ground-panel.mjs shows it,
// ground-layout.mjs says where its vehicles stand. "How to add a service" is in docs/ARCHITECTURE.zh-TW.md.
//
//   id, label, help      name and one plain sentence (zh-TW)
//   crew                 who or what stands there; used in "the area is not clear"
//   zone                 vehicles of one zone share roads, so only one group of them moves at a time
//   seconds              length of each phase, from timing-logic.mjs; the way there and back is in it. How long `active` really
//                        takes follows from how many this visit brings, see load-logic.mjs; here it is for as many as usual
//   lead                 seconds of `active` before the first one comes in
//   complete             sentence if there is nothing left for it to bring
//   way                  [from, to] in seconds of arriving and leaving: then it is on the road, 示意; the rest is work beside the
//                        aircraft, see ground-duties-logic.mjs. Without it all of the phase counts
//   opensAt, shutsAt     seconds of arriving and leaving at which its crew opens a door or covers (onArrive) and shuts them again (onShut);
//                        without opensAt onArrive comes at the end of arriving
//   drivesUp             its vehicle touches the aircraft only after that, in the active phase; else from opensAt on
//   blocks               engines (0 left, 1 right) whose danger area it stands in; a test compares this with the layout
//   stops                sentence if engines must not be started for another reason than the area
//   stays                stays at the aircraft until it is sent away
//   sendAway             button text while it is there
//   door                 the door it works at: nobody can move that door by hand while the vehicle touches the aircraft
//   covers               covers (access-logic.mjs) its crew opens and closes; not by hand either while it is there
//   allowed(s)           "" or why it cannot come now
//   note(s)              "" or what is added to the answer when it is called: it may come, but something is unusual
//   mayLeave(s)          "" or why it cannot be sent away now
//   onArrive, onActive, onLeave, onShut (s)   what it does to the aircraft at that moment
//   work(s, amount)      so many have come in during one step of the active phase; true ends the phase early
//   outAlready(seconds)  how many are on their way after so many seconds of `active`: they come in, although it is ended early
//   watched              seen from outside, time runs slower meanwhile so that nobody races, see time-logic.mjs
//   awaited              sentence for whoever waits until it has gone, else "等待…離開"
//   ready(s), clear(s)   "" or what it is waiting for: before the active phase, before it leaves
import {BOARDING_LEAD, peopleOut} from "./boarding-logic.mjs";
import {doorRefusal} from "./doors-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {addFuel} from "./fuel-logic.mjs";
import {LOADS, TASKS, roomForFuel, tanksFull} from "./load-logic.mjs";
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
// The loader stops short of the door while the handler opens it, then drives up; the door closes once the loader has backed away.
const cargoDoor = id => ({
  door: id,
  opensAt: 40.5,
  shutsAt: 34.5,
  drivesUp: true,
  note: s => (hasAc(s) ? "" : "。貨艙門要有交流電才會打開，請先接通電源"),
  allowed: s => doorRefusal(s, id),
  onArrive: s => {
    s.doorTargets[id] = 1;
  },
  ready: s => (s.doors[id] >= OPEN ? "" : hasAc(s) ? "等待貨艙門打開" : "貨艙門沒有電力，請先接通交流電"),
  onShut: s => {
    s.doorTargets[id] = 0;
  }
});

/** The crew opens these covers once it stands there, and closes them once the hose is off. */
const atCovers = ids => {
  const set = target => s => {
    for (const id of ids) s.access.targets[id] = target;
  };
  return {
    covers: ids,
    onArrive: set(1),
    ready: s => (ids.every(id => s.access.at[id] >= OPEN) ? "" : "等待蓋子打開"),
    onShut: set(0)
  };
};

const GETS_READY = 44; // s: the loader drives up, is chocked, and everybody goes to his place, 示意
/** Seconds of `active` for as many as usual. */
const usually = (id, load, share = 1, lead = 0) => lead + LOADS[load].usual * share * TASKS[id].each;
/** Seconds of the three phases: the ways from the table, `active` as given. */
const times = (name, active) => Object.freeze({arriving: TIMES[name + "Arrive"].value, active, leaving: TIMES[name + "Leave"].value});
/** One hold: as many bags as are still to come there. */
const bags = id => ({
  lead: GETS_READY, complete: "這一艙的行李都裝好了；要再裝，請先增加預定行李",
  // The published time until the loading begins holds both: the way with the opening of the door, and the loader driving up to it.
  seconds: Object.freeze({...times("cargo", usually(id, "bags", id === "loadForward" ? 3 / 7 : 4 / 7, GETS_READY)), arriving: TIMES.cargoArrive.value - GETS_READY}),
  way: {arriving: [0, 19], leaving: [71, 90]},
  work: TASKS[id].add
});
const stairsThere = s => s.ground.services.stairs?.phase === "active";
/** Fuel while people are on board or come: possible, but not without more ado. */
const WITH_PEOPLE = "。旅客在機上時加油，真實要另外申請，並有專人與消防車待命（示意）";
const fuelFlows = s => Boolean(s.ground.services.fuelling) && !s.load.ended.fuelling;
const comesAboard = s => s.ground.services.boarding?.phase === "active";

export const SERVICES = Object.freeze([
  {
    id: "power",
    label: "外部電源車",
    crew: "電源車人員",
    zone: "nose",
    help: "接上或拔除機頭下方的外部電源線。拔除前要先關掉 EXT PWR。",
    seconds: times("power", TIMES.powerWork.value),
    way: {arriving: [0, 0], leaving: [50, 50]}, // on foot, never on the road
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
    way: {arriving: [0, 43], leaving: [66, 90]},
    opensAt: 111,
    blocks: [],
    stays: true,
    sendAway: "請登機梯離開",
    ...cabinDoor("L1"),
    // The door stays open as long as somebody is on the stairs.
    onLeave: s => {
      if (!comesAboard(s)) s.doorTargets.L1 = 0;
    },
    clear: s => (comesAboard(s) ? "等待旅客走進機艙" : s.doors.L1 <= SHUT ? "" : "等待機門關閉"),
    texts: {
      arriving: "登機梯靠上左前門並固定",
      active: "登機梯已靠妥，左前門已打開",
      leaving: "左前門已關閉，登機梯收好後離開",
      done: "登機梯已離開"
    }
  },
  {
    id: "fuelling",
    label: "加油",
    crew: "加油車",
    zone: "frontRight",
    help: "從右翼加油，每分鐘約 " + Math.round(60 / TASKS.fuelling.each).toLocaleString("en-US") + " 公斤。",
    seconds: times("fuel", usually("fuelling", "fuel")),
    complete: "選的油量都加好了；要再加，請先增加預定加油",
    way: {arriving: [0, 18], leaving: [128, 150]},
    opensAt: 69.5,
    shutsAt: 16.5,
    blocks: [],
    stops: "加油尚未結束",
    ...atCovers(["fuelPanel", "fuelPort"]),
    allowed: s => (engineTurning(s, 0) || engineTurning(s, 1) ? "引擎運轉中不能加油" : tanksFull(s) ? "油箱已滿" : roomForFuel(s) < 1 ? "再加油就超過最大起飛重量" : ""),
    note: s => s.ground.services.boarding || s.load.aboard.passengers > 0 ? WITH_PEOPLE : "",
    work(s, kg) {
      const added = addFuel(s, kg);
      TASKS.fuelling.add(s, added);
      return added < kg * 0.999; // full
    },
    texts: {arriving: "加油車靠近右翼，接上接地線與油管", active: "油管已接妥，加油中", leaving: "加油完成，收好油管後離開", done: "加油車已離開"}
  },
  {
    id: "loadForward",
    label: "前貨艙裝載",
    crew: "前貨艙裝載機",
    zone: "frontRight",
    help: "輸送帶裝載機把行李送進前貨艙。貨艙門需要交流電才能打開。",
    ...bags("loadForward"),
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
    help: "輸送帶裝載機把行李送進後貨艙。貨艙門需要交流電才能打開。",
    ...bags("loadAft"),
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
    id: "catering",
    label: "空廚車",
    crew: "空廚車",
    zone: "frontRight",
    help: "升降車廂靠上右前門補給餐車。",
    complete: "選的餐車都換好了；要再換，請先增加預定餐車",
    work: TASKS.catering.add,
    seconds: times("catering", usually("catering", "trolleys")),
    way: {arriving: [0, 23], leaving: [68, 90]},
    opensAt: 111,
    blocks: [],
    ...cabinDoor("R1"),
    texts: {arriving: "空廚車靠近右前門並升起車廂", active: "右前門已打開，開始補給", leaving: "補給完成，收好車廂後離開", done: "空廚車已離開"}
  },
  {
    id: "boarding",
    label: "旅客登機",
    crew: "登機旅客",
    zone: "walk",
    help: "旅客從接駁車走上登機梯，每分鐘約 " + TIMES.boardingRate.value + " 人。登機梯靠妥後，座艙長會問可不可以登機。",
    seconds: Object.freeze({arriving: 10, active: usually("boarding", "passengers", 1, BOARDING_LEAD), leaving: TIMES.lastSeatingAndCount.value}),
    way: {leaving: [0, 1]}, // nobody walks while the last ones sit down and the crew counts
    lead: BOARDING_LEAD,
    blocks: [],
    stops: "還在上機",
    watched: true,
    awaited: "等待旅客坐好",
    complete: "旅客都上機了；要再登機，請先增加預定旅客",
    allowed: s => engineTurning(s, 0) || engineTurning(s, 1) ? "引擎運轉中不能登機"
      : !s.ground.services.stairs || s.ground.services.stairs.phase === "leaving" || s.ground.services.stairs.next === "leaving" ? "請先呼叫登機梯，旅客才能上機"
      : stairsThere(s) || s.ground.services.boarding ? "" : "登機梯還沒靠妥；靠妥後，座艙長會問可不可以登機",
    note: s => fuelFlows(s) ? WITH_PEOPLE : "",
    ready: s => (stairsThere(s) ? "" : "等待登機梯靠妥"),
    work: TASKS.boarding.add,
    outAlready: peopleOut,
    onLeave: s => {
      if (s.ground.services.stairs?.next === "leaving") s.doorTargets.L1 = 0;
    },
    texts: {arriving: "回答座艙長：「可以登機」。旅客準備下接駁車", active: "旅客正在登機", leaving: "旅客入座，組員清點人數", done: "旅客都坐好了", last: "不再讓旅客下車；已經在路上的會先進機艙"}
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
/** What is said while a crew leaves. One that has never begun has finished nothing. */
export const leavingText = (service, stay) => TASKS[service.id] && (!stay.docked || stay.cancel) ? service.label + "：還沒開始就取消了" : service.texts.leaving;
