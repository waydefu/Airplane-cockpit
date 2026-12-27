// SPDX-License-Identifier: GPL-2.0-only
// The voices of the crew, the purser and the headset person, and the checklists that are read on the way.
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {FOOT, KNOT, airAt, indicated} from "../src/air-logic.mjs";
import {CHECKLISTS, answerCheck, checkNow, checkView, leaveCheck} from "../src/checklist-read-logic.mjs";
import {controlById} from "../src/controls.mjs";
import {CHECK_CALLS, CREW_FILE, CREW_LINES, CREW_NOTICE, CREW_ROLES, STAGE_CALLS} from "../src/crew-calls.mjs";
import {createCrewTalk} from "../src/crew-talk-logic.mjs";
import {STAGES, rejectTakeoff, startDeparture} from "../src/departure-logic.mjs";
import {CREW} from "../src/departure-texts.mjs";
import {fuelToCome} from "../src/turnaround-logic.mjs";
import {departureView} from "../src/departure-view-logic.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {DUCK, speechLevel} from "../src/mix-logic.mjs";
import {initialState, operate, requestService, advance, selectPosition} from "../src/sim.mjs";
import {createPlayer} from "../src/speech-player.mjs";
import {textHash, toSpeech} from "../scripts/build-atc.mjs";
import {onGroundPower} from "./aircraft-kit.mjs";
import {atStage, readyWithApu, until, wait} from "./motion-kit.mjs";

const DIR = new URL("../public/audio/crew/", import.meta.url), manifest = JSON.parse(readFileSync(new URL(CREW_FILE, DIR)));
/** Listens after every step: [[id, state's height, speed], …]. */
function listener(s) {
  const talk = createCrewTalk(), heard = [];
  talk.next(s, {free: true});
  return {talk, heard, hear: () => {
    const item = talk.next(s, {free: true, seconds: .25}), m = s.motion;
    if (item) heard.push({id: item.id, item, stage: s.departure.stage, height: m.height, knots: m.plan ? indicated(m.airspeed, airAt(m.plan.weather, m.height)) / KNOT : 0, gear: m.gear});
  }};
}

test("every line has its recording, of the text of today, and is marked as 示意", () => {
  assert.deepEqual(readdirSync(DIR).filter(name => name.endsWith(".mp3")).sort(), CREW_LINES.map(({id}) => id + ".mp3").sort());
  let total = 0;
  for (const line of CREW_LINES) {
    const data = readFileSync(new URL(line.id + ".mp3", DIR)), clip = manifest.clips[line.id], [{en, zh}] = line.cues;
    total += data.length;
    assert.equal(createHash("sha256").update(data).digest("hex"), clip.sha256, line.id);
    assert.equal(clip.text, textHash(line), line.id + " has to be recorded again: scripts/build-atc.mjs --set crew --only " + line.id);
    assert.ok(zh && CREW_ROLES[line.role], line.id); assert.doesNotMatch(toSpeech(en), /\d/); assert.doesNotMatch(en, /Kinmen|DEMOAIR/);
  }
  assert.ok(total < 260e3, "total " + total);
  assert.match(CREW_NOTICE, /示意/); assert.equal(manifest.notice, CREW_NOTICE);
  for (const {label} of Object.values(CREW_ROLES)) assert.match(label, /^示意・/);
  assert.match(readFileSync(new URL("NOTICE.txt", DIR), "utf8"), /示意[^]*Piper[^]*CC0/);
  assert.equal(STAGE_CALLS.length, Object.values(CREW).flat().length, "whatever the bar shows is spoken");
  assert.ok(manifest.clips["fly-v1"].duration < .75, "V1 is over before the next speed");
});
test("the purser asks, and passengers and doors follow the answer", () => {
  const s = onGroundPower(), {heard, hear} = listener(s), run = done => {for (let i = 0; i < 9000 && !done(); i++) {advance(s, .25); hear();}};
  requestService(s, "stairs"); assert.deepEqual(heard, []); run(() => heard.length);
  assert.equal(heard[0].id, "crew-may-board"); assert.equal(s.ground.services.stairs.phase, "active");
  for (let i = 0; i < 100; i++) {advance(s, .25); hear();}
  assert.deepEqual(heard.map(({id}) => id), ["crew-may-board"], "once"); requestService(s, "boarding"); run(() => heard.length > 1); assert.equal(heard[1].id, "crew-board");
  run(() => heard.length > 2); assert.equal(heard[2].id, "crew-may-close"); assert.deepEqual(words(heard[2]), ["cabin-may-close", "cabin-stand-by"]); assert.equal(s.load.aboard.passengers, 144); assert.ok(!s.ground.services.boarding, "all sit");
});
const words = ({item}) => item.lines.map(({id}) => id);
test("no question of the purser stays open: at once while the fuel is to come, else after some seconds, and not once the user has answered", () => {
  const asked = fuel => {
    const s = onGroundPower(), {heard, hear} = listener(s); if (!fuel) s.load.ended.fuelling = true;
    assert.equal(fuelToCome(s), fuel); requestService(s, "stairs"); for (let i = 0; i < 9000 && !heard.length; i++) {advance(s, .25); hear();}
    return {s, heard, hear};
  };
  const first = asked(true); assert.deepEqual(words(first.heard[0]), ["cabin-may-board", "cabin-stand-by"], "the fuel comes first"); for (let i = 0; i < 100; i++) first.hear(); assert.equal(first.heard.length, 1);
  const later = asked(false); assert.deepEqual(words(later.heard[0]), ["cabin-may-board"]); for (let i = 0; i < 40; i++) later.hear(); assert.equal(later.heard.length, 1, "the user has ten seconds"); for (let i = 0; i < 12; i++) later.hear(); assert.equal(later.heard[1]?.id, "crew-board-later");
  const quick = asked(false); requestService(quick.s, "boarding"); for (let i = 0; i < 100; i++) quick.hear(); assert.deepEqual(quick.heard.map(({id}) => id), ["crew-may-board", "crew-board"]);
});
test("whatever the purser and the headset person ask on the way, the captain answers in the same stage or by what is done", () => {
  const last = Object.entries(CREW).filter(([, said]) => said.at(-1)[1] !== "機長").map(([stage]) => stage);
  // confirmPush: here the captain asks. chocks: the released brake is the answer, see brakesOff. pushed: the brake that is set, see below.
  assert.deepEqual(last, ["confirmPush", "chocks", "pushed"]);
  const flight = readyWithApu(), {s} = flight, {heard, hear} = listener(s); startDeparture(s); until(flight, atStage("pushed"), 1200, hear); hear();
  assert.equal(heard.at(-1).id, "crew-pushed-1"); s.parkingBrake = true; s.engines[1].phase = "starting"; hear(); assert.equal(heard.at(-1).id, "crew-brake-set"); assert.equal(heard.at(-1).item.lines[0].id, "coupling-2");
  const {length} = heard; hear(); assert.equal(heard.length, length, "once");
});
test("on the way each line is heard once, in order, when it is so", () => {
  const flight = readyWithApu(), {s} = flight, {heard, hear} = listener(s); startDeparture(s);
  until(flight, atStage("over"), 1800, hear);
  const all = heard.map(({id}) => id).filter(id => id !== "crew-check"), ids = all.filter(id => !id.startsWith("crew-start-") && id !== "crew-cabin-ready");
  // The words before the engine starts come when the user wants to start: see start-talk.test.mjs; the report of the purser on the way: see cabin-report.test.mjs.
  assert.deepEqual(all.slice(all.indexOf("crew-brakesoff-1") + 1, all.indexOf("crew-pushed-1")), ["crew-start-ask", "crew-start-clear", "crew-start-ask", "crew-start-clear"]);
  assert.deepEqual(ids.slice(0, STAGE_CALLS.length), STAGE_CALLS.map(({line}) => "crew-" + line.id));
  for (const {id, stage} of heard) {
    const call = STAGE_CALLS.find(({line}) => "crew-" + line.id === id);
    if (call) assert.ok(STAGES.findIndex(({id: at}) => at === stage) - STAGES.findIndex(({id: at}) => at === call.stage) <= 1, id);
  }
  const {v1, vr} = s.motion.plan, flown = heard.slice(-4);
  assert.deepEqual(flown.map(({id}) => id), ["crew-fly-hundred", "crew-fly-v1", "crew-fly-rotate", "crew-fly-positiveClimb"]);
  [100, v1, vr].forEach((knots, i) => assert.ok(flown[i].knots >= knots && flown[i].knots < knots + 2, flown[i].id + " " + flown[i].knots));
  assert.ok(flown[3].height > 5 && flown[3].height < 60 * FOOT, "it climbs: " + flown[3].height);
  assert.ok(flown.every(({item}) => item.least > DUCK.least), "the engines stay to be heard");
});
test("speeds are those of the aircraft: a take-off that is given up calls nothing more", () => {
  const flight = readyWithApu(), {s} = flight; startDeparture(s); until(flight, atStage("takeoff"), 1800);
  const {heard, hear} = listener(s); until(flight, () => heard.length > 1, 120, hear); assert.deepEqual(heard.map(({id}) => id), ["crew-fly-thrustSet", "crew-fly-hundred"]);
  rejectTakeoff(s); until(flight, atStage("over"), 200, hear); assert.deepEqual(heard.map(({id}) => id), ["crew-fly-thrustSet", "crew-fly-hundred"]);
});
test("nobody is talked over; what is too late, jumped over or opened again is not said", () => {
  const s = boardAll(onGroundPower()), talk = createCrewTalk(), at = (stage, seconds) => Object.assign(s.departure, {stage, seconds}), next = free => talk.next(s, {free})?.id ?? null;
  at("coupling", 60); assert.equal(next(true), null, "opened again"); at("confirmPush", 9); assert.equal(next(false), null); at("confirmPush", 10); assert.equal(next(true), "crew-confirmpush-1");
  at("confirmPush", 13); next(false); at("chocks", 20); assert.equal(next(true), null, "too late for all clear, and for the chocks"); at("lineUp", 0); assert.equal(next(true), null);
  assert.ok(talk.ahead(s).some(({id}) => id === "fly-v1"), "fetched before the take-off"); at("parked", 0); assert.deepEqual(talk.ahead(s), []);
  assert.equal(createCrewTalk().next(initialState(), {free: true}), null);
});
test("a list is answered by what the aircraft does, names what does not match, and holds nobody up", () => {
  const flight = readyWithApu(), {s} = flight; startDeparture(s); until(flight, () => checkNow(s), 300);
  const {items} = CHECKLISTS[0]; assert.equal(s.departure.stage, "coupling");
  let view = departureView(s); assert.deepEqual([view.main.does, view.second.does, view.need], ["answerCheck", "leaveCheck", null]);
  assert.match(view.detail, /啟動前檢查單 1／5.*停留煞車/); assert.equal(answerCheck(s), ""); assert.equal(answerCheck(s), "");
  selectPosition(s, "SeatBeltSwtch", 0); const off = !items[2].done(s); assert.ok(off);
  assert.match(answerCheck(s), /客艙標示不符/); view = departureView(s); assert.equal(view.main.does, "go"); assert.ok(controlById(view.need.control)); assert.match(view.detail, /SEAT BELTS/, "what the departure needs is said first");
  assert.match(leaveCheck(s), /^副機長：「客艙標示不符[^；]*」$/, "only that one"); assert.equal(checkView(s), null);
  assert.equal(answerCheck(s), "", "nothing is left to answer"); selectPosition(s, "SeatBeltSwtch", 1);
  until(flight, atStage("holding"), 900); assert.equal(s.departure.check.id, "beforeStart", "a list that nobody answers stops nothing");
  until(flight, atStage("lineUp"), 400); assert.equal(checkView(s), null);
});
test("one press for each item, and after a correction the same press is right", () => {
  const flight = readyWithApu(), {s} = flight, {heard, hear} = listener(s); startDeparture(s); until(flight, () => checkNow(s), 300, hear); hear();
  assert.deepEqual(heard.at(-1).item.lines.map(({id}) => id), ["check-beforestart", "ask-brake"]);
  operate(s, "ParkBrk"); assert.match(answerCheck(s), /停留煞車不符/); assert.equal(departureView(s).need.control, "ParkBrk"); operate(s, "ParkBrk");
  assert.equal(departureView(s).main.does, "answerCheck"); assert.equal(answerCheck(s), ""); hear();
  assert.deepEqual(heard.at(-1).item.lines.map(({id}) => id), ["say-brake", "ask-doors"]);
  for (let i = 1; i < CHECKLISTS[0].items.length - 1; i++) answerCheck(s);
  assert.match(answerCheck(s), /完成/); hear(); assert.deepEqual(heard.at(-1).item.lines.map(({id}) => id), ["say-pumps", "check-complete"]); assert.equal(checkView(s), null);
  for (const {id, items} of CHECKLISTS) {assert.equal(CHECK_CALLS[id].items.length, items.length); for (const item of items) assert.ok(item.now(s) && (item.go(s).service || controlById(item.go(s).id)), item.id);}
});
test("the list after the start waits for what it is about, and Latin letters stand apart", () => {
  const flight = readyWithApu(), {s} = flight, user = flight.user; startDeparture(s); until(flight, atStage("uncoupling"), 900); flight.user = null; wait(flight, 20);
  assert.equal(checkNow(s), null); let view = departureView(s); assert.deepEqual([view.main.does, view.need.control], ["go", "eng_mode"]); assert.match(view.detail, /ENG MODE/);
  for (const id of ["APUBleedBtn", "APUMasterBtn"]) operate(s, id); assert.equal(checkNow(s), null); selectPosition(s, "eng_mode", 1); assert.equal(checkNow(s).list.id, "afterStart");
  answerCheck(s); operate(s, "Gen1Btn"); assert.match(answerCheck(s), /不符：現在/); operate(s, "Gen1Btn");
  until(flight, atStage("afterStart"), 200); view = departureView(s); assert.equal(view.need.control, "FlapsLever", "after a wrong answer the bar goes on");
  answerCheck(s); assert.equal(departureView(s).main.does, "answerCheck"); leaveCheck(s); assert.equal(departureView(s).need.control, "FlapsLever"); flight.user = user;
  const before = readyWithApu().s; before.departure.stage = "holding"; before.speedBrakeLever = 0; before.flapLever = 0; assert.match(answerCheck(before), /^襟翼不符：現在手柄/);
});
test("each list comes on the way and matches an aircraft that is flown as asked", () => {
  const flight = readyWithApu(), {s} = flight, done = new Set(); startDeparture(s);
  until(flight, atStage("takeoff"), 1800, () => {
    const now = checkNow(s); if (!now?.list.items[now.at] || !departureView(s).main && !departureView(s).second) return;
    if (["answerCheck"].includes(departureView(s).main?.does) || departureView(s).second?.does === "answerCheck") if (/完成/.test(answerCheck(s))) done.add(now.list.id);
  });
  assert.deepEqual([...done], CHECKLISTS.map(({id}) => id));
});
test("a clip that was fetched ahead needs no network, and less of the engines is taken away than for the tower", async () => {
  const asked = [], player = createPlayer({fetch: async url => {asked.push(url); return {ok: true, arrayBuffer: async () => new ArrayBuffer(8), json: async () => ({})};}});
  player.prepare([{id: "a"}], {baseUrl: "x/"}); player.prepare([{id: "a"}], {baseUrl: "x/"}); assert.deepEqual(asked, ["x/a.mp3"]);
  assert.equal(speechLevel(20), DUCK.least); assert.equal(speechLevel(20, undefined, .3), .3); assert.equal(speechLevel(-60, undefined, .3), DUCK.level);
});
