// SPDX-License-Identifier: GPL-2.0-only
// Every sentence (zh-TW) of the departure, from the stand into the climb. Words only: the rules that choose them are in
// departure-logic.mjs, departure-time-logic.mjs and motion-logic.mjs. Seconds and metres come in as numbers.

/** To be shown beside the buttons and in the manual. */
export const NOTES = Object.freeze({
  push: "後推約 130 公尺，直到飛機與滑行道 N1 平行；航機拖車的速度與等待塔台的時間為示意。",
  taxi: "滑行由示範程式操作：速度、引擎推力與轉彎為示意。",
  takeoff: "示範程式模擬自動駕駛：推力、煞車、起落架與航跡由程式操作，不是認證的自動飛行系統。數值為示意。",
  path: "航跡為示意，不是公布的離場程序。"
});

/** What is going on in each stage. */
export const STAGE_TEXT = Object.freeze({
  parked: "停在 88 號停機位",
  clearing: "地勤撤離車輛、關閉艙門、拔除電源線",
  cabinReady: "艙門已關好，客艙報告中",
  askPushback: "等待塔台許可後推",
  confirmPush: "請耳機員確認地面淨空",
  chocks: "地勤拿走輪擋",
  brakesOff: "輪擋已拿走：請放開停留煞車",
  brakesReleased: "停留煞車已放開，準備後推",
  coupling: "航機拖車接上鼻輪",
  pushback: "後推中，可以準備啟動引擎",
  pushbackAsks: "後推中，等耳機員回報",
  pushbackStarting: "後推中，引擎啟動中",
  pushbackRunning: "後推中，兩具引擎運轉中",
  pushed: "後推完成：請設定停留煞車",
  pushedStart: "後推完成：請啟動引擎",
  pushedWaiting: "後推完成，等待引擎穩定",
  pushedReady: "後推完成，航機拖車準備脫離",
  uncoupling: "航機拖車脫離",
  afterStart: "準備滑行",
  askTaxi: "等待滑行許可",
  taxi: "滑行往 10 跑道，停留煞車已放開",
  holding: "在等待點停下，等待許可",
  askLineUp: "等待塔台許可進入跑道",
  liningUp: "進入跑道 10",
  askTakeoff: "已對正跑道 10，等待起飛許可",
  lineUp: "已對正跑道 10",
  takeoff: "起飛中",
  over: "示範結束"
});
/** The tower has answered, but something is still missing. */
export const CLEARED_TEXT = Object.freeze({
  askPushback: "已收到後推許可", confirmPush: "地面淨空", askTaxi: "已收到滑行許可", askLineUp: "已收到進入跑道的許可", askTakeoff: "已收到起飛許可", lineUp: "已收到起飛許可"
});
export const afterStartText = open => open ? "準備滑行：還有 " + open + " 項" : "準備滑行：完成";
export const lineUpText = seconds => STAGE_TEXT.lineUp + "，" + seconds + " 秒後自動起飛";
export const HELD_TEXT = STAGE_TEXT.lineUp + "，準備好就按「開始起飛」";

/** How the demonstration ended. */
export const END_TEXT = Object.freeze({
  height: "到達 3,000 呎，示範結束",
  cloud: "進入雲中，示範結束",
  thrust: "示範結束：沒有推力",
  time: "示範結束：已經飛了 10 分鐘"
});
export const stoppedText = metres => metres >= 0 ? "已在跑道上停下，前方還有 " + metres + " 公尺" : "已停下，超出跑道盡頭 " + -metres + " 公尺";

export const BUTTONS = Object.freeze({
  parked: "開始後推", lineUp: "開始起飛", hold: "先停在這裡", halt: "停下", resumePush: "繼續後推", resumeTaxi: "繼續滑行",
  leaveCheck: "交給副機長", reject: "放棄起飛", again: "再飛一次起飛", stand: "回到停機位"
});

/**
 * Who says what on the way from the stand, by stage: [from this second on, who, what]. Our own words after the usual order, 示意.
 * What an answer reports is so by then: the stages wait for it, see departure-logic.mjs. See saidNow() in departure-view-logic.mjs.
 */
const RELEASE = "輪擋已拿走，請確認放開停留煞車";
export const CREW = Object.freeze({
  cabinReady: [[0, "座艙長", "艙門已預位，客艙準備好"], [5, "機長", "收到"]],
  coupling: [[0, "耳機員", "請確認停留煞車已設定"], [4, "機長", "停留煞車已設定"]],
  // The tower is still speaking when this begins.
  confirmPush: [[9, "機長", "塔台許可了，可以後推"], [13, "耳機員", "地面淨空"]],
  chocks: [[0, "耳機員", "可以拿走輪擋嗎？"], [3.5, "機長", "可以，我先不放煞車"], [32, "耳機員", RELEASE]],
  brakesOff: [[.25, "機長", "停留煞車已放開"]],
  pushed: [[0, "耳機員", "後推完成，請設定停留煞車"]],
  uncoupling: [[0, "機長", "停留煞車已設定，可以拆拖桿"], [55, "耳機員", "航機拖車已脫離，看左邊的手勢"], [59.5, "機長", "謝謝，我們會看手勢"]],
  // The permission to line up is read back first.
  liningUp: [[9, "機長", "客艙組員，請就位準備起飛"]]
});

/** The cabin before the take-off, see cabin-report-logic.mjs, and who is to be called next, see handover-logic.mjs. */
export const CABIN_REPORT = Object.freeze({ready: "客艙準備好起飛了", answer: "收到"});
export const HANDOVER_TEXT = Object.freeze({toTower: "地面席：「請聯絡松山塔台」", toApproach: "塔台：「請聯絡台北近場台」"});
/** Nobody says these: the headset person beside the nose, as seen from the cockpit, and the answer of the captain. */
export const PIN_TEXT = "耳機員舉起插銷，比可以走；機長用滑行燈閃一下回應（示意）";
export const WALKS_AWAY = "耳機員走開後，再請求滑行";
/** Before each engine start, see start-talk-logic.mjs. */
export const START_ASK = number => number + " 號引擎可以啟動嗎？", START_CLEAR = number => number + " 號引擎四周淨空，可以啟動";
export const START_TALK = Object.freeze({
  hint: "把 ENG MODE 轉到 IGN/START，機長就會問耳機員能不能啟動",
  allowed: number => "後推中，可以啟動 " + number + " 號引擎",
  ask: number => "機長：「" + START_ASK(number) + "」", clear: number => "耳機員：「" + START_CLEAR(number) + "」",
  early: number => "耳機員正在看 " + number + " 號引擎四周", notYet: number => "耳機員還沒有回報 " + number + " 號引擎四周淨空"
});

/** What the purser asks at the stand, and what the captain answers: yes, or while it is too early. */
export const PURSER = Object.freeze({mayBoard: "客艙準備好了，可以登機嗎？", mayClose: "旅客到齊，人數相符，可以關艙門嗎？", close: "座艙長，可以關艙門了", standBy: "請稍等，好了我通知你"});

/** What is missing before it can go on. */
export const NEED_TEXT = Object.freeze({
  power: Object.freeze({
    battery: "還沒有電力，請先打開電池",
    master: "飛機還沒有自己的電力，請打開 APU MASTER",
    start: "飛機還沒有自己的電力，請按 APU START",
    starting: "飛機還沒有自己的電力：APU 啟動中",
    tooFast: "飛機還沒有自己的電力：APU 還在停轉，等它慢下來再啟動",
    apuGenerator: "APU 已可用，但沒有供電：請打開 APU GEN",
    generator: number => number + " 號引擎運轉中，但沒有供電：請打開 GEN " + number,
    busTie: "APU 的電力送不到匯流排：請打開 BUS TIE"
  }),
  external: "還在使用外部電源，請關閉 EXT PWR",
  irsKnob: number => number + " 號慣性系統還沒有轉到 NAV",
  irsAligning: (number, left) => number + " 號慣性系統校準中，還要 " + left,
  irsNoPower: number => number + " 號慣性系統沒有電源",
  // By the moment and the control, see lights-order-logic.mjs.
  lights: Object.freeze({
    standNavLogoLtSwtch: "請把 NAV & LOGO 轉到 1，打開航行燈與標誌燈", pushSeatBeltSwtch: "請把 SEAT BELTS 轉到 ON",
    pushNoSmokingSwtch: "請把 NO SMOKING 轉到 AUTO", pushEmerExtLtSwtch: "請把 EMER EXIT LT 轉到 ARM", clearBeaconLtSwtch: "地面淨空，請把 BEACON 轉到 ON，打開防撞燈",
    taxiNoseLtSwtch: "請把 NOSE 燈轉到 TAXI", taxiTurnoffLtSwtch: "請把 RWY TURN OFF 轉到 ON", runwayStrobeLtSwtch: "請把 STROBE 轉到 ON",
    takeoffLandingLtSwtch: "請把 LAND L 轉到 ON", takeoffLandingLtRSwtch: "請把 LAND R 轉到 ON", takeoffNoseLtSwtch: "請把 NOSE 燈轉到 T.O"
  }),
  dark: Object.freeze(Object.fromEntries(Object.entries({
    NoseLtSwtch: "請關掉 NOSE 燈", TurnoffLtSwtch: "請關掉 RWY TURN OFF", StrobeLtSwtch: "請把 STROBE 轉回 AUTO",
    LandingLtSwtch: "請關掉 LAND L", LandingLtRSwtch: "請關掉 LAND R"
  }).map(([id, what]) => [id, what + "，會照到機頭前地勤的眼睛"]))),
  altitude: "FCU 高度要高於 3,000 呎，例如 5,000：後推之後不能再改（示意）",
  boarding: count => count ? "旅客還在上機：" + count : "旅客還沒有坐好",
  boardingSoon: "旅客還沒有上機，等登機梯靠妥",
  boardingStuck: "旅客還沒有上機：請呼叫登機梯，或取消旅客登機",
  fuelToLeave: "燃油少於 1,500 公斤（示意），不夠滑行與離場：請在停機位加油",
  fuel: "燃油少於 1,000 公斤（示意），不夠離場：請在停機位加油",
  engine: (number, why) => number + " 號引擎還沒有運轉：" + why,
  // Why, and what helps: by the id of startStep() in engine-help-logic.mjs.
  start: Object.freeze({
    starting: number => number + " 號引擎啟動中，等它穩定",
    runningDown: () => "還在停轉，等它慢下來再啟動",
    masterOff: number => "請先關閉 ENG MASTER " + number,
    master: number => "請打開 ENG MASTER " + number,
    battery: () => "請打開電池",
    apuMaster: () => "要有引氣，請打開 APU MASTER",
    apuStart: () => "要有引氣，請按 APU START",
    apuStarting: () => "等待 APU 啟動完成",
    apuTooFast: () => "APU 還在停轉，等它慢下來再啟動",
    bleed: () => "要有引氣，請打開 APU BLEED",
    crossBleed: () => "引氣送不到，請把 X BLEED 轉到 AUTO",
    air: () => "等待引氣的壓力",
    mode: () => "請把 ENG MODE 轉到 IGN/START"
  }),
  cabin: "等座艙長報告客艙準備好",
  brake: "請設定停留煞車",
  goOn: "要繼續，請放開停留煞車",
  release: "耳機員：「" + RELEASE + "」",
  modeNorm: "請把 ENG MODE 轉回 NORM",
  bleed: "請關閉 APU BLEED",
  apu: "請關閉 APU MASTER",
  flaps: "襟翼手柄不在起飛位置（1 到 3）",
  flapsMoving: "縫翼與襟翼還沒有到位",
  flapsPump: "縫翼或襟翼沒有液壓，不會動：請打開液壓泵",
  flapsPressure: "縫翼或襟翼沒有液壓，不會動：等待壓力",
  speedBrake: "減速板手柄還沒有收好",
  spoilersMoving: "擾流板收回中",
  spoilersPump: "擾流板沒有液壓，收不回來：請打開液壓泵",
  spoilersPressure: control => "擾流板沒有液壓，收不回來：" + (control ? "藍色液壓泵沒有電，請打開 " + (control === "Gen1Btn" ? "GEN 1" : "BUS TIE") : "等待壓力"),
  doors: "艙門還沒有全部關閉",
  covers: "蓋子還沒關上",
  cable: "外部電源線還沒有拔除",
  crew: "地勤車輛還在飛機旁",
  clearance: "地勤還沒有確認飛機四周淨空"
});

/** Why the aircraft has to stop on its way; `who` stops is added by stopText(). */
export const STOP_TEXT = Object.freeze({
  door: name => name + "打開了",
  cable: "外部電源線還接著",
  crew: name => name + "還在飛機旁",
  brake: "停留煞車已設定",
  engine: number => number + " 號引擎停了"
});
export const stopText = (why, pushing) => why + (pushing ? "，航機拖車停下" : "，飛機停下");
/** rolls: it is still moving, and nothing says that it has stopped before it has. */
export const stoppedByUserText = (pushing, rolls) => rolls ? (pushing ? "航機拖車煞車中" : "飛機煞車中") : pushing ? "航機拖車已停下，可以繼續後推" : "飛機已停下，可以繼續滑行";

/** Answers to the buttons. */
export const ANSWERS = Object.freeze({
  notYet: (button, why) => "還不能" + button.replace("開始", "") + "：" + why,
  haltPush: "請航機拖車停下", haltTaxi: "煞車，飛機停下", goOnPush: "請航機拖車繼續", goOnTaxi: "繼續滑行",
  notMoving: "飛機現在沒有在移動",
  held: "先停在跑道上，不會自動起飛",
  reject: "放棄起飛，收油門並煞車", noReject: "現在不能放棄起飛：已達 V1，或還沒開始滑行",
  toStand: "回到 88 號停機位"
});

/** Why the user cannot move a control now. */
export const LOCKED = Object.freeze({
  leaving: "飛機正要離開或已經離開停機位，不能再呼叫地勤或開門",
  chocks: "輪擋還沒拿走，先不要放開停留煞車",
  walking: "地勤還沒走開，等耳機員回報再放開停留煞車",
  flying: "示範程式操作中，現在不能移動",
  autopilot: "示範程式模擬自動駕駛，不能解除",
  altitude: "離場高度在後推前設定，現在不能改（示意）",
  ended: "示範已結束，畫面停住"
});

/** Why time may not run faster now, for each `why` of a limit; "" has nothing to speed up. */
export const LIMIT_TEXT = Object.freeze({
  "": "現在沒有可以加快的事", radio: "無線電通話中", starting: "引擎啟動中", turning: "轉彎中",
  hand: "你在操作，時間照實", vehicles: "車輛行進中", people: "旅客登機中", taxiing: "滑行中", runway: "接近或在跑道上", climbing: "爬升中"
});

/** Names of what goes on by itself, for the list of procedures. */
export const PROCEDURE_TEXT = Object.freeze({
  clearing: "地勤撤離中", cabinReady: "客艙報告中", chocks: "拿走輪擋中", coupling: "航機拖車接上中", pushback: "後推中", uncoupling: "航機拖車脫離中",
  taxi: "滑行往跑道 10", liningUp: "進入跑道 10", takeoff: "起飛與爬升中"
});
