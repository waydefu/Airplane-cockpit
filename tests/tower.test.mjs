// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {aircraftFacts} from "../src/chatter-logic.mjs";
import {STAGES} from "../src/departure-logic.mjs";
import {FLIGHT} from "../src/flight-plan-logic.mjs";
import {weatherReport} from "../src/weather-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {CALLS, TOWER_FILE, TOWER_LINES, TOWER_NOTICE, TOWER_ROLES} from "../src/tower-calls.mjs";
import {createTowerTalk} from "../src/tower-logic.mjs";
import {createTower} from "../src/tower.mjs";
import {textHash, toSpeech} from "../scripts/build-atc.mjs";
import {advance, operate, requestService} from "../src/sim.mjs";
import {boardAll, changeLoad} from "../src/load-logic.mjs";
import {onGroundPower} from "./aircraft-kit.mjs";

const DIR = new URL("../public/audio/tower/", import.meta.url), manifest = JSON.parse(readFileSync(new URL(TOWER_FILE, DIR)));
/** What the crew says goes through the same player, see crew.test.mjs; here only the tower counts. */
const towerOnly = played => played.filter(one => [one].flat()[0].startsWith("tower-"));
/** Everybody sits, and the door is still open: that is when the purser asks. */
const boardedAtDoor = s => {s.doors.L1 = s.doorTargets.L1 = 1; return boardAll(s);};
const says = part => part.map(({cues}) => cues[0].en).join(" ");
const at = (s, stage, seconds = 0) => Object.assign(s.departure, {stage, seconds});

test("every line has its recording, of the text of today, within 200 KB", () => {
  assert.deepEqual(readdirSync(DIR).filter(name => name.endsWith(".mp3")).sort(), TOWER_LINES.map(({id}) => id + ".mp3").sort());
  let total = 0;
  for (const line of TOWER_LINES) {
    const data = readFileSync(new URL(line.id + ".mp3", DIR)), clip = manifest.clips[line.id];
    total += data.length;
    assert.equal(createHash("sha256").update(data).digest("hex"), clip.sha256, line.id);
    assert.equal(clip.text, textHash(line), line.id + " has to be recorded again: scripts/build-atc.mjs --set tower --only " + line.id);
    assert.doesNotMatch(toSpeech(line.cues[0].en), /\d/);
  }
  assert.ok(total < 200e3, "total " + total);
  assert.match(readFileSync(new URL("NOTICE.txt", DIR), "utf8"), /示意[^]*Piper[^]*CC0/);
});
test("standard phraseology: marked as 示意, no frequency, every permission read back, and take-off said only with that permission", () => {
  assert.match(TOWER_NOTICE, /示意/); assert.equal(manifest.notice, TOWER_NOTICE);
  for (const {label} of Object.values(TOWER_ROLES)) assert.match(label, /^示意・/);
  for (const {role, cues: [{en, zh}]} of TOWER_LINES) {
    assert.ok(TOWER_ROLES[role] && zh); assert.ok(en.includes(FLIGHT.callsign), en); assert.doesNotMatch(en, /\d+\.\d+|decimal|MHz/i);
  }
  for (const [call, {ask, answer}] of Object.entries(CALLS)) {
    if (call !== "takeoff") assert.doesNotMatch(says([...ask, ...answer]), /take-?off/i, call);
    assert.equal(answer.at(call === "delivery" ? -2 : -1).role, "pilot", call);
  }
  const [, given, back] = CALLS.delivery.answer.map(line => says([line]));
  for (const item of ["to Taitung", "flight planned route", "runway 10", "squawk 2341"]) assert.ok(given.includes(item) && back.includes(item), item);
  assert.match(says(CALLS.pushback.answer.slice(1)), /Push-back and start-up approved/); assert.match(says(CALLS.taxi.answer.slice(1)), /holding point runway 10/);
  assert.match(says(CALLS.lineUp.answer.slice(1)), /lining up and waiting/); assert.match(says(CALLS.takeoff.answer.slice(1)), /Runway 10, cleared for take-off/);
  for (const id of ["few", "scattered", "broken", "cloudy", "rain", "fog"]) assert.deepEqual(weatherReport(id).wind, weatherReport("clear").wind, "the recorded wind holds in every weather");
  assert.deepEqual(STAGES.map(({radio}) => radio).filter(Boolean), Object.keys(CALLS).slice(1), "each exchange of the departure has its words");
});
test("a permission is heard once the aircraft has it, not before", () => {
  const s = onGroundPower(), talk = createTowerTalk(), next = () => talk.next(s, {free: true})?.id ?? null, heard = [];
  assert.equal(next(), null); boardAll(s); assert.equal(next(), "tower-delivery"); assert.equal(next(), null, "once");
  for (const {id, radio} of STAGES.slice(1)) {
    at(s, id); const first = next(); if (first) heard.push(first);
    assert.ok(!first?.endsWith("answer"), id + " begins with a permission");
    at(s, id, 9.9); assert.equal(next(), null);
    at(s, id, 10); const then = next(); assert.equal(then, radio ? "tower-" + radio + "-answer" : null, id); if (then) heard.push(then);
  }
  assert.deepEqual(heard, ["pushback-ask", "pushback-answer", "taxi-ask", "taxi-answer", "lineUp-ask", "lineUp-answer", "takeoff-answer"].map(id => "tower-" + id));
});
test("nobody is talked over: what is due waits, the latest counts, and what is too old is left out", () => {
  const s = boardAll(onGroundPower()), talk = createTowerTalk(), next = free => talk.next(s, {free})?.id ?? null;
  next(true); at(s, "clearing"); next(true); at(s, "askPushback"); assert.equal(next(false), null);
  at(s, "askPushback", 10); assert.equal(next(false), null); assert.equal(next(true), "tower-pushback-answer");
  at(s, "askTaxi"); next(true); at(s, "taxi"); assert.equal(next(false), null); at(s, "taxi", 40); assert.equal(next(true), null, "it taxies already");
});
test("a jump and a flight that is opened again say nothing", () => {
  const s = boardAll(onGroundPower()), talk = createTowerTalk(), next = () => talk.next(s, {free: true});
  assert.equal(next(), null, "opened again"); at(s, "lineUp"); assert.equal(next(), null, "jumped ahead"); at(s, "parked"); assert.equal(next(), null, "and back");
  assert.equal(createTowerTalk().next(initialState(), {free: true}), null);
});
test("it uses the one player of the page, and random exchanges keep quiet from the push-back on", () => {
  const played = [], player = {playing: null, play(item, set) {played.push([item.id, set.bus, set.heading, item.lines.length]);}}, tower = createTower({player});
  const s = onGroundPower(); tower.tick(s, false); boardedAtDoor(s); player.playing = "atis-clear"; tower.tick(s, false); assert.deepEqual(played, []);
  player.playing = null; tower.tick(s, true); assert.deepEqual(played, [], "not in fast time"); tower.tick(s, false);
  assert.deepEqual(played.map(([id]) => id), ["crew-may-close"], "one after the other: the purser first"); tower.tick(s, false);
  assert.deepEqual(towerOnly(played), [["tower-delivery", "atc", "示意通話・合成語音", 4]]);
  assert.equal(aircraftFacts(s).parked, true); at(s, "askPushback"); assert.equal(aircraftFacts(s).parked, false);
});

test("the clearance is given once, to passengers who are really on board", () => {
  const s = onGroundPower(), talk = createTowerTalk(), next = () => talk.next(s, {free: true})?.id ?? null, heard = [];
  const until = done => {for (let i = 0; i < 9000 && !done(); i++) {advance(s, .25); const id = next(); if (id) heard.push([id, s.load.aboard.passengers, !!s.ground.services.boarding]);}};
  requestService(s, "stairs"); until(() => s.ground.services.stairs.phase === "active"); requestService(s, "boarding"); requestService(s, "boarding"); until(() => !s.ground.services.boarding); requestService(s, "clearance"); until(() => s.ground.startClearance);
  assert.deepEqual(heard, [], "nobody is on board"); requestService(s, "stairs"); until(() => s.ground.services.stairs.phase === "active"); requestService(s, "boarding"); until(() => !s.ground.services.boarding); until(() => heard.length);
  assert.deepEqual(heard, [["tower-delivery", 144, false]]);
  changeLoad(s, "passengers", 1); next(); requestService(s, "boarding"); until(() => !s.ground.services.boarding); operate(s, "ExtPwrBtn"); next(); operate(s, "ExtPwrBtn"); assert.equal(next(), null); assert.equal(heard.length, 1);
  at(s, "askPushback"); next(); at(s, "parked"); next(); delete s.load.ended.boarding; next(); s.load.ended.boarding = true; assert.equal(next(), "tower-delivery", "back at the stand it is another departure");
});
test("a page that nobody sees keeps its words until somebody is back", () => {
  const played = [], player = {playing: null, play(item) {this.playing = item.id; played.push(item.id);}}, s = onGroundPower(), tower = createTower({player});
  tower.tick(s, false); boardedAtDoor(s); tower.tick(s, false, true); assert.deepEqual(played, []); tower.tick(s, false, false); assert.deepEqual(played, ["crew-may-close"]);
  player.playing = null; tower.tick(s, false, true); tower.tick(s, false, true); tower.tick(s, false, false); assert.equal(played.length, 2, "it was cut off when the page was left");
  player.playing = null; tower.tick(s, false, false); assert.deepEqual(played.slice(2), ["tower-delivery"], "the purser had come to an end, so the next one speaks");
  player.playing = null; tower.tick(s, false, false); tower.tick(s, false, true); tower.tick(s, false, false); assert.equal(played.length, 3, "it had come to its end");
});
