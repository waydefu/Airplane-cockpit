// SPDX-License-Identifier: GPL-2.0-only
// The three people of the push-back as they are drawn: who they are, how they come over from what they did at the stand, and what
// their bodies do. Where they stand and walk while they work is in tug-crew-logic.mjs. Pure rules, no three.js. 示意.
import {OUR_STAND} from "./airport-logic.mjs";
import {runwayPose} from "./environment-logic.mjs";
import {CREW} from "./ground-crew-logic.mjs";
import {GPU_PANEL, HEADSET_WAITS} from "./ground-duties-logic.mjs";
import {MARSHALLER} from "./marshaller-logic.mjs";
import {P as pose, walkPose} from "./person-pose-logic.mjs";
import {travelled, within} from "./ground-path-logic.mjs";
import {newPersonPlace} from "./tug-crew-logic.mjs";
import {tugPlan} from "./tug-logic.mjs";

const RAD = Math.PI / 180;
/** Where they stood until then. */
const STOOD = {headset: HEADSET_WAITS, marshaller: MARSHALLER.place, gpuMan: GPU_PANEL};
/** Seconds of the stage "cabinReady" in which they walk to where the push-back begins for them. */
const COMES = [.5, 9.5];
/** Seconds of a stage in which somebody stands and works with his hands: [from, to, pose]. The times are those of tug-crew-logic.mjs. */
const HANDS = {
  headset: {
    coupling: [[5, 12, "reach"], [18, 19, "operate"], [31, 32.2, "reach"], [52, 57, "reach"]],
    uncoupling: [[3.7, 5, "reach"], [8.4, 9, "reach"], [14.4, 17, "reach"], [20.8, 22, "operate"], [43.2, 43.5, "reach"], [50, 55, "reach"], [75.5, 83, "thumb"]],
    chocks: [[13.8, 18.4, "reach"]], askPushback: [[0, Infinity, "talk"]], confirmPush: [[0, Infinity, "talk"]], brakesOff: [[0, Infinity, "talk"]],
    pushback: [[0, Infinity, "talk"]]
  },
  leftWatcher: {chocks: [[13.8, 18.4, "reach"]]}, rightWatcher: {chocks: [[13.8, 18.4, "reach"]]}
};
/** Seconds in which the arms go up or down. */
const RAISING = .5;
const wears = id => CREW.find(member => member.id === id);
const person = (id, name, text, was, wands = false) => Object.freeze({id, name, text, was, wands, tint: wears(was).tint, height: wears(was).height});
/** As CREW. was: whom of CREW this person was until then. */
export const TUG_PEOPLE = Object.freeze([
  person("headset", "耳機員", "接上拖桿、收放插銷、拿走輪擋，並用有線耳機告訴機組何時放開或設定停留煞車。", "headset"),
  person("leftWatcher", "翼尖觀測員", "走在左翼尖外側，確認推出時翼尖和機尾不會碰到東西；手上是會亮的指揮棒。", "marshaller", true),
  person("rightWatcher", "翼尖觀測員", "走在右翼尖外側，確認推出時翼尖和機尾不會碰到東西；手上是會亮的指揮棒。", "gpuMan", true)
]);
/** Those of CREW who do something else from this stage on. */
export const TAKEN_OVER = Object.freeze(TUG_PEOPLE.map(({was}) => was));

const place = newPersonPlace(), spot = [0, 0, 0];
/** As placePerson(). now: {stage, seconds, way, speed} of the departure as it is shown; turning: an engine does, so nobody walks behind it to the main wheels. */
export function placeTugPerson(index, now, clock, out) {
  const {id, was, height} = TUG_PEOPLE[index], {seconds} = now;
  const stage = now.stage === "chocks" && now.turning && id !== "headset" ? "confirmPush" : now.stage;
  tugPlan(OUR_STAND).placeCrew(id, stage, seconds, now.way, now.speed, place);
  runwayPose([place.u, place.v, place.heading], spot);
  out.x = spot[0];
  out.z = spot[1];
  out.y = 0;
  out.heading = 180 - spot[2] / RAD; // the frame of the stand looks to the tail
  out.visible = !place.gone;
  out.a = out.b = pose.stand;
  out.mix = 0;
  if (stage === "cabinReady") {
    const [x, z, heading] = STOOD[was], share = travelled(within(seconds, COMES)), dx = out.x - x, dz = out.z - z;
    if (share < 1) {
      out.x = x + dx * share;
      out.z = z + dz * share;
      out.heading = share > 0 ? Math.atan2(dz, dx) / RAD : heading;
      if (share > 0) walkPose(out, Math.hypot(dx, dz) * share, height);
    }
  } else if (place.walking) walkPose(out, place.walked, height);
  else {
    const doing = HANDS[id]?.[stage]?.find(([from, to]) => seconds >= from && seconds < to);
    if (doing) {
      const [from, to, hands] = doing, there = Math.min(seconds - from, to - seconds);
      out.b = pose[hands];
      out.mix = travelled(Math.min(1, there / RAISING));
    }
  }
  return out;
}
