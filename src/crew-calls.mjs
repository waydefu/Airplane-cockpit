// SPDX-License-Identifier: GPL-2.0-only
// What the crew, the purser and the headset person say to each other from the boarding to the first seconds of the climb: English voices,
// Chinese subtitles. Our own words in the usual order, 示意: no airline's, no maker's. The Chinese of what the bar shows too comes from
// departure-texts.mjs, that of the checklists from checklist-read-logic.mjs, so nothing is written twice.
// scripts/build-atc.mjs --set crew renders the voices from here; crew-talk-logic.mjs decides when each is heard.
import {CHECKLISTS, COMPLETE} from "./checklist-read-logic.mjs";
import {CABIN_REPORT, CREW, PURSER, START_ASK, START_CLEAR} from "./departure-texts.mjs";

export const CREW_NOTICE = "合成語音，示意；對話自撰，不是任何航空公司或製造商的用語。";
export const CREW_FILE = "crew.json";
export const CREW_ROLES = Object.freeze({
  captain: Object.freeze({voice: "captain", label: "示意・機長"}),
  first: Object.freeze({voice: "pilot", label: "示意・副機長"}),
  purser: Object.freeze({voice: "delivery", label: "示意・座艙長"}),
  headset: Object.freeze({voice: "headset", label: "示意・耳機員"})
});
const ROLE = Object.freeze({機長: "captain", 副機長: "first", 座艙長: "purser", 耳機員: "headset"});
const line = (id, role, en, zh, wait) => Object.freeze({id, role, cues: Object.freeze([Object.freeze({en, zh})]), ...(wait && {wait})});
const ANSWERS = [.3, .8]; // seconds

/** The English of CREW, sentence by sentence. */
const ENGLISH = Object.freeze({
  cabinReady: ["Doors armed. Cabin is ready.", "Thank you."],
  coupling: ["Cockpit, ground. Confirm parking brake set.", "Parking brake is set."],
  confirmPush: ["Ground, cockpit. We are cleared to push.", "All clear around the aircraft."],
  chocks: ["Cockpit, ground. May we remove the chocks?", "Yes, go ahead. I will keep the brake set.", "Chocks removed. Confirm brakes released."],
  brakesOff: ["Brakes released."],
  pushed: ["Push-back complete. Set parking brake."],
  uncoupling: ["Parking brake set. Clear to disconnect.", "Tow bar disconnected. Look for the signal on your left.", "Thank you. We will look for your signal."],
  liningUp: ["Cabin crew, seats for take-off."]
});
/** In the order of the departure: {stage, from: seconds in the stage, line}. */
export const STAGE_CALLS = Object.freeze(Object.entries(ENGLISH).flatMap(([stage, said]) =>
  said.map((en, i) => Object.freeze({stage, from: CREW[stage][i][0], line: line(stage.toLowerCase() + "-" + (i + 1), ROLE[CREW[stage][i][1]], en, CREW[stage][i][2])}))));

/** At the stand, before the departure begins. */
export const CABIN_CALLS = Object.freeze({
  mayBoard: line("cabin-may-board", "purser", "Captain, the cabin is ready. May we start boarding?", PURSER.mayBoard),
  board: line("cabin-board", "captain", "Yes, please go ahead.", "可以，請開始"),
  standBy: line("cabin-stand-by", "captain", "Stand by, please. I will call you.", PURSER.standBy, ANSWERS),
  mayClose: line("cabin-may-close", "purser", "Boarding is complete and the headcount matches. May we close the doors?", PURSER.mayClose),
  close: line("cabin-close", "captain", "Purser, you may close the doors now.", PURSER.close)
});

/** On the way to the runway, see cabin-report-logic.mjs: the purser, and the captain with the same words as at the stand. */
export const CABIN_READY = Object.freeze([
  line("cabin-ready", "purser", "Cabin is ready for take-off.", CABIN_REPORT.ready), STAGE_CALLS.find(({line: {id}}) => id === "cabinready-2").line
]);
/** Before each engine start in the push-back, by the index of the engine; start-talk-logic.mjs says when. */
export const START_CALLS = Object.freeze(["one", "two"].map((word, i) => Object.freeze({
  ask: line("start-ask-" + (i + 1), "captain", `May we start engine ${word}?`, START_ASK(i + 1)),
  clear: line("start-clear-" + (i + 1), "headset", `Clear to start engine ${word}.`, START_CLEAR(i + 1))
})));

/** After the push-back, while the engines still keep everybody waiting: the brake is answered for at once. */
export const BRAKE_SET = STAGE_CALLS.find(({line: {id}}) => id === "coupling-2").line;

/** In the take-off, by the ids of CALLS in takeoff-program-logic.mjs. */
export const TAKEOFF_CALLS = Object.freeze({
  thrustSet: [line("fly-thrust", "first", "Thrust set.", "推力已設定")],
  hundred: [line("fly-hundred", "first", "One hundred knots.", "一百節")],
  v1: [line("fly-v1", "first", "V1.", "V1")],
  rotate: [line("fly-rotate", "first", "Rotate.", "抬輪")],
  positiveClimb: [line("fly-climb", "first", "Positive climb.", "正爬升"), line("fly-gear", "captain", "Gear up.", "收起落架", ANSWERS)]
});

const TITLES = {beforeStart: "Before start checklist.", afterStart: "After start checklist.", beforeTakeoff: "Before take-off checklist."};
const ITEMS = { // [the first officer reads, the captain answers]
  brake: ["Parking brake?", "Set."], pumps: ["Fuel pumps?", "On."], inertial: ["Inertial systems?", "Aligned."], signs: ["Cabin signs?", "On."], doors: ["Doors?", "Closed."],
  mode: ["Engine mode?", "Normal."], generators: ["Generators?", "On."], external: ["External power?", "Off."], apu: ["A P U bleed and master?", "Off."],
  flaps: ["Flaps?", "Set for take-off."], speedBrake: ["Speed brake?", "Retracted."], engines: ["Both engines?", "Running."]
};
/** By list: what is said first, then for each item what is read and what is answered. */
export const CHECK_CALLS = Object.freeze(Object.fromEntries(CHECKLISTS.map(({id, title, items}) => [id, Object.freeze({
  title: line("check-" + id.toLowerCase(), "first", TITLES[id], title),
  items: Object.freeze(items.map(item => Object.freeze({
    ask: line("ask-" + item.id.toLowerCase(), "first", ITEMS[item.id][0], item.name + "？", ANSWERS),
    answer: line("say-" + item.id.toLowerCase(), "captain", ITEMS[item.id][1], item.answer)
  })))
})])));
export const CHECK_DONE = line("check-complete", "first", "Checklist complete.", COMPLETE, ANSWERS);

/** Every line once. */
export const CREW_LINES = Object.freeze([...new Map([
  ...Object.values(CABIN_CALLS), ...STAGE_CALLS.map(call => call.line), ...CABIN_READY, ...START_CALLS.flatMap(({ask, clear}) => [ask, clear]), ...Object.values(TAKEOFF_CALLS).flat(),
  ...Object.values(CHECK_CALLS).flatMap(({title, items}) => [title, ...items.flatMap(({ask, answer}) => [ask, answer])]), CHECK_DONE
].map(one => [one.id, one])).values()]);
