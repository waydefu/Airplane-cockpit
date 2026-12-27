// SPDX-License-Identifier: GPL-2.0-only
// The push-back as the outside views draw it: the tractor of tug.mjs, its three people, their shade and the headset lead. It
// reads the departure and shows it evenly: the seconds of a stage are reported four times a second, the metres go with the
// aircraft as it is drawn, so that the bar never slips on the nose wheel.
import * as THREE from "three";
import {OUR_STAND} from "./airport-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {APRON_Y} from "./ground-layout.mjs";
import {createShade} from "./ground-lines.mjs";
import {createPeople} from "./ground-people.mjs";
import {createFlow} from "./ground-shown-logic.mjs";
import {distanceTo} from "./ground-pick.mjs";
import {createOutsideMaterial, createShadowMaterial} from "./outside-material.mjs";
import {poseMatrix, poseOf} from "./pose-logic.mjs";
import {MAIN_X} from "./scene-frame-logic.mjs";
import {TUG} from "./tug-drive-logic.mjs";
import {tugPlan, UNCOUPLING} from "./tug-logic.mjs";
import {TUG_PEOPLE, placeTugPerson} from "./tug-people-logic.mjs";

const HEADSET = TUG_PEOPLE.findIndex(({id}) => id === "headset"), WORKS = ["coupling", "chocks", "pushback", "uncoupling"];
/** The lead is unplugged when the bar has been taken away, see tug-crew-logic.mjs. */
const UNPLUGGED = UNCOUPLING.hooked + 5, SPEAKS = ["cabinReady", "coupling", "askPushback", "confirmPush", "chocks", "brakesOff", "pushback", "pushed", "uncoupling"];

const BEACON = [1, TUG.height + .09]; // metres ahead of its middle and up

/** module: tug.mjs. source, map: body and picture of the people, see ground.mjs. ship: the frame of the aircraft. */
export function createGroundTug({module, source, map, uniforms, ship, stars}) {
  const object = new THREE.Group(), seconds = createFlow(), asked = createFlow(), now = {stage: "parked", seconds: 0, way: 0, speed: 0, turning: false, engine: -1, asked: 0, early: false};
  const machine = module.createTug({uniforms, apron: APRON_Y, createMaterial: createOutsideMaterial, createShadowMaterial});
  // Before they take over, the crew of the stand is there: see TAKEN_OVER.
  const people = createPeople({source, map, uniforms, stars, crew: TUG_PEOPLE, placeOne: placeTugPerson, hidden: (i, {stage}) => stage === "parked" || stage === "clearing", anywhere: true});
  const shade = createShade(TUG_PEOPLE.length, uniforms, [[TUG.length, TUG.width]]);
  // Its beacon, on the roof of the cab, see tug-model.mjs.
  const flash = {at: [0, 0, 0], to: null, colour: [1, .5, .08], glow: .7, size: .45, rays: .1, lens: .06, level: 0, owner: machine.box}, dazzle = [flash];
  stars?.add(dazzle);
  function placeFlash() {
    const {x, z, heading} = machine.place, h = heading * Math.PI / 180;
    flash.at[0] = x + Math.cos(h) * BEACON[0]; flash.at[1] = APRON_Y + BEACON[1]; flash.at[2] = z + Math.sin(h) * BEACON[0];
    flash.level = Math.min(1, machine.flash.x * .4);
  }
  const pose = {}, frame = new Float64Array(16), lead = {man: null, toScene: ship.toScene.elements};
  let state = null, stage = "", fresh = true;
  object.name = "ground:push-back"; object.matrixAutoUpdate = false;
  object.add(machine.object, people.object, shade.object);
  tugPlan(OUR_STAND);

  /** Metres of the route behind the aircraft as it is drawn now: a little less than in the state, see runner.mjs. */
  function wayShown({motion}) {
    poseMatrix(poseOf(motion, pose), frame);
    const drawn = ship.toScene.elements, off = i => frame[i] * MAIN_X + frame[i + 12] - drawn[i] * MAIN_X - drawn[i + 12], late = Math.hypot(off(0), off(2));
    return Math.max(0, Math.max(motion.way, motion.furthest || 0) - (late < 3 ? late : 0)); // it does not come back for an aircraft that turns round
  }
  return {
    object, box: machine.box, bodies: people.bodies, lead,
    get moving() {return WORKS.includes(now.stage) || people.walking;},
    setState(next) {
      const jumped = next !== state || next.departure.stage !== stage;
      state = next; stage = next.departure.stage;
      seconds.set(next.departure.seconds, jumped);
      const {start} = next.departure;
      asked.set(start.seconds, start.engine !== now.engine);
      now.engine = start.engine;
      now.early = start.early;
      fresh = true;
    },
    /** True when a new picture is needed. */
    update(dt, clock, blink, night, outlook) {
      if (!state) return false;
      seconds.advance(dt);
      asked.advance(dt);
      Object.assign(now, {stage, seconds: seconds.value, asked: asked.value, way: wayShown(state), speed: state.motion.groundSpeed, turning: engineTurning(state, 0) || engineTurning(state, 1)});
      const drove = machine.update(now, blink, night), walked = people.update(now, clock, night, outlook), first = fresh;
      fresh = false;
      placeFlash();
      if (drove || walked || first) shade.update([machine.place], people.spots);
      lead.man = SPEAKS.includes(stage) && !(stage === "uncoupling" && now.seconds > UNPLUGGED) ? people.spots[HEADSET] : null;
      return drove || walked || first;
    },
    pick(ray, _distance, offer) {
      machine.pick(ray, distanceTo, offer);
      people.spots.forEach((s, i) => {if (s.visible) offer(distanceTo(ray, s.x, s.z, s.heading, [.6, 1.85, .6]), TUG_PEOPLE[i]);});
    },
    dispose() {stars?.remove(dazzle); for (const part of [machine, people, shade]) part.dispose();}
  };
}
