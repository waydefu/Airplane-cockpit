// SPDX-License-Identifier: GPL-2.0-only
// Who flies the take-off demonstration: from what the instruments show, how far to move thrust, pitch, brakes, gear and
// flaps, and what the pilots say. Pure rules. The page may call it a simulated autopilot (示範程式模擬自動駕駛), never a certified
// automatic flight system: it works on the forces of our own model, not on the laws of the real one.
import {FOOT, GRAVITY, KNOT, indicated} from "./air-logic.mjs";
import {balance, flightPath, highestIncidence, incidenceFor} from "./flight-logic.mjs";
import {thrustShare} from "./engine-power-logic.mjs";

const RAD = Math.PI / 180;
const FIRST_N1 = 50;                           // percent: both engines level out here before the full thrust; usual practice
const ROTATION = 3 * RAD;                      // rad/s, Airbus Safety first: one movement to about 15 degrees, on the wheels and off them
const LATER_RATE = 1.2 * RAD;                  // rad/s, 示意: gentle, once the thrust is reduced
const MOST_LOAD = 1.24;                        // 示意: nobody weighs more than about 1.25 times while the nose comes up
const GROUND_LIMIT = 10.5 * RAD;               // the tail touches at 11.7 degrees with the struts compressed (ATSB AO-2016-046)
const HIGHEST_PITCH = 18 * RAD;                // usual limit of the take-off guidance
const ABOVE_V2 = 10;                           // kt, usual climb speed with both engines
const CLIMB_SHARE = .6;                        // of the spare thrust goes into height while speeding up, 示意
const LEAST_CLIMB = 4.8 * RAD;                 // while speeding up: 8.4 percent, more than the 7 percent of the departure
const KEEP = .8 * RAD;                         // of the climb angle, 示意: a little thrust stays for speeding up, none is ever lost
const ONE_ENGINE = {hold: .9, speedUp: .5};    // share of the spare thrust that goes into height with one engine, 示意
const POSITIVE_CLIMB = 35 * FOOT;
const LONGEST = 600;                           // s from the start of the roll, 示意: nobody has to wait longer for the end
const PATIENCE = .35, QUICKNESS = 3, LATER = .9; // per second, 示意: how fast speed and pitch are corrected, and pitch with less thrust

const correction = knots => knots * KNOT * PATIENCE / GRAVITY; // of the climb angle, to win or lose this much speed
/** With one engine there is little to spare: V2 or a little more is held, and every part of the way still climbs. */
function pathOnOneEngine(m, plan, speed, climb) {
  if (m.phase !== "climb") return climb * ONE_ENGINE.speedUp;
  const wrong = Math.min(0, speed - plan.v2) + Math.max(0, speed - plan.v2 - ABOVE_V2);
  return Math.max(climb * ONE_ENGINE.speedUp, climb * ONE_ENGINE.hold + correction(wrong));
}
function wantedPitch(m, body, plan, speed) {
  const {incidence, climb} = balance(m, body);
  const path = body.enginesRunning < 2 ? pathOnOneEngine(m, plan, speed, climb)
    : m.phase === "climb" ? climb - KEEP + correction(Math.min(0, speed - plan.v2 - ABOVE_V2))
      : Math.max(LEAST_CLIMB, climb * CLIMB_SHARE);
  return Math.max(0, Math.min(HIGHEST_PITCH, path + incidence, flightPath(m) + Math.min(highestIncidence(body), incidenceFor(MOST_LOAD, m, body))));
}
const limit = (value, most) => Math.max(-most, Math.min(most, value));

/** Phases of the take-off, in the order in which they come; "stopping" and "stopped" are the way out before V1. */
export const TAKEOFF_PHASES = Object.freeze(["roll", "rotate", "climb", "accelerate", "ended", "stopping", "stopped"]);

/** The controls in the cockpit that the demonstration keeps in its own hands until the aircraft stands or the picture does. */
export const HELD_CONTROLS = Object.freeze(["ParkBrk", "SpdBrk", "FlapsLever", "spd-sel"]);

/** The controls for this moment: {thrust share, pitchRate, brakes, spoilers: asked for, gearDown, flapLever}. `body` as in flight-logic.mjs. */
export function fly(m, body, n1) {
  const plan = m.plan, speed = indicated(m.airspeed, body.air) / KNOT;
  const controls = {thrust: 0, pitchRate: 0, brakes: 0, spoilers: false, gearDown: true, flapLever: plan.flaps};
  if (m.phase === "stopping" || m.phase === "stopped") {
    controls.brakes = 1;
    controls.spoilers = m.brakes > .4;
    controls.pitchRate = -ROTATION;
    return controls;
  }
  controls.thrust = body.enginesRunning < 2 ? 1 : m.phase === "accelerate" || m.phase === "ended" ? plan.climbThrust
    : m.phase === "roll" && !m.thrustSet && n1 < FIRST_N1 - 1 ? thrustShare(FIRST_N1) : plan.thrust;
  if (m.phase === "rotate") controls.pitchRate = Math.min(ROTATION, Math.max(0, (GROUND_LIMIT - m.pitch) * 3));
  if (m.phase === "climb" || m.phase === "accelerate") {
    const more = wantedPitch(m, body, plan, speed) - m.pitch;
    controls.pitchRate = m.phase === "climb" ? limit(more * QUICKNESS, ROTATION) : limit(more * LATER, LATER_RATE);
    controls.gearDown = m.gear === 1 && m.height < POSITIVE_CLIMB;
  }
  if (m.phase === "accelerate") {
    const [clean, one] = plan.retract;
    controls.flapLever = Math.min(m.flapLever, speed >= clean ? 0 : speed >= one ? 1 : plan.flaps); // only ever in
  }
  return controls;
}

/** The phase that follows now, or the same one. */
export function nextPhase(m, air) {
  const {vr, accelerateAt, endAt} = m.plan, speed = indicated(m.airspeed, air) / KNOT;
  if (m.phase === "roll") return speed >= vr ? "rotate" : "roll";
  if (m.phase === "rotate") return m.height > 0 ? "climb" : "rotate";
  if (m.phase === "stopping") return m.groundSpeed === 0 ? "stopped" : "stopping";
  if ((m.phase === "climb" || m.phase === "accelerate") && (m.height >= endAt || m.seconds >= LONGEST)) return "ended";
  return m.phase === "climb" && m.height >= accelerateAt ? "accelerate" : m.phase;
}

// `passed` compares the moment before with now, so each call comes once and needs no memory.
const speedCall = (id, text, knots) => ({id, text, passed: (a, b, plan) => a.speed < knots(plan) && b.speed >= knots(plan) && b.phase !== "stopping"});
const heightCall = (id, text, metres) => ({id, text, passed: (a, b) => a.height < metres && b.height >= metres});
/** What the pilots call out, in order. */
export const CALLS = Object.freeze([
  {id: "thrustSet", text: "推力已設定", passed: (a, b) => !a.thrustSet && b.thrustSet},
  speedCall("hundred", "一百節", () => 100), speedCall("v1", "V1", plan => plan.v1), speedCall("rotate", "抬頭", plan => plan.vr),
  heightCall("positiveClimb", "正爬升，收起落架", POSITIVE_CLIMB),
  {id: "climbThrust", text: "爬升推力", passed: (a, b) => a.phase === "climb" && b.phase === "accelerate" && b.enginesRunning === 2},
  {id: "stop", text: "放棄起飛", passed: (a, b) => a.brakes === 0 && b.brakes > 0},
  {id: "stopped", text: "飛機已停下", passed: (a, b) => a.phase === "stopping" && b.phase === "stopped"},
  {id: "ended", text: "示範結束", passed: (a, b) => a.phase !== "ended" && b.phase === "ended"}
]);
/** What the calls look at. */
export const heard = (m, air, enginesRunning) => ({enginesRunning, phase: m.phase, height: m.height, brakes: m.brakes, thrustSet: m.thrustSet, speed: indicated(m.airspeed, air) / KNOT});
export const callsBetween = (before, now, plan) => CALLS.filter(call => call.passed(before, now, plan)).map(call => call.id);
