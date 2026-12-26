// SPDX-License-Identifier: GPL-2.0-only
// The light wands of the marshaller as the pilots see them at night. The flight deck does not load the ground crew: there is only the
// light, a row of small lamps along each wand, drawn with the lamps of the airport in the same draw call. From outside ground-stars.mjs
// does it. He is the only one with wands whom one can see from the seats: the wing walkers are behind the windows. No three.js.
import {STAND} from "./environment-logic.mjs";
import {MARSHALLER, crewTakenOver, signal} from "./marshaller-logic.mjs";
import {POSES} from "./person-pose-logic.mjs";

/** Lower end and tip of the lit part of the wands in his left and right hand, metres ahead, up and to his right; from scripts/ground/people.mjs. */
export const WAND_ENDS = Object.freeze({
  stand: [[[0.1, 0.79, -0.24], [0.24, 0.53, -0.21]], [[0.1, 0.79, 0.24], [0.24, 0.53, 0.21]]],
  shift: [[[0.09, 0.78, -0.24], [0.22, 0.52, -0.23]], [[0.17, 1.02, 0.18], [0.43, 0.98, 0.06]]],
  circle0: [[[0.25, 1.93, -0.46], [0.39, 2.18, -0.5]], [[0.32, 1.8, 0.31], [0.47, 2, 0.17]]],
  circle1: [[[0.25, 1.93, -0.46], [0.39, 2.18, -0.5]], [[0.22, 1.81, 0.44], [0.36, 2.06, 0.37]]],
  circle2: [[[0.25, 1.93, -0.46], [0.39, 2.18, -0.5]], [[0.1, 1.8, 0.3], [0.21, 2.01, 0.13]]],
  circle3: [[[0.25, 1.93, -0.46], [0.39, 2.18, -0.5]], [[0.2, 1.78, 0.17], [0.29, 1.91, -0.07]]],
  across0: [[[0.32, 1.94, -0.01], [0.45, 2.15, 0.14]], [[0.32, 1.79, 0.58], [0.49, 2, 0.69]]],
  across1: [[[0.32, 1.94, -0.01], [0.45, 2.15, 0.14]], [[0.19, 1.77, 0.67], [0.32, 1.98, 0.83]]],
  across2: [[[0.32, 1.94, -0.01], [0.45, 2.15, 0.14]], [[0.1, 1.82, 0.55], [0.21, 2.09, 0.58]]],
  across3: [[[0.32, 1.94, -0.01], [0.45, 2.15, 0.14]], [[0.21, 1.81, 0.41], [0.36, 2.05, 0.32]]],
  thumb: [[[0.1, 0.79, -0.24], [0.24, 0.53, -0.21]], [[0.39, 1.51, 0.44], [0.63, 1.67, 0.38]]]
});
const ENDS = POSES.map(name => WAND_ENDS[name]);
const PLACES = [0, 0.33, 0.67, 1], // along each wand
  COUNT = 2 * PLACES.length;
const COLOUR = [255, 58, 10, 255], SIZE = 4.2, KIND = 7; // as the lamps of the airport have them, see POINT_VS; kind 7 is for wands alone
const REWRITTEN = 35048; // DynamicDrawUsage: gpu-only.mjs keeps the numbers of such an attribute
const HIDDEN = -1000; // metres, far below the ground
const LEAST = 0.5; // pixels that are worth a new picture
const EVERY = 0.0325; // seconds between two pictures of his gestures

/** Writes where the lamps are into out, three numbers each. pose: from signal(). */
export function wandLamps(pose, out) {
  const [x, z, heading] = MARSHALLER.place, h = (heading * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), a = ENDS[pose.a], b = ENDS[pose.b];
  for (let hand = 0; hand < 2; hand++)
    for (let i = 0; i < PLACES.length; i++) {
      const o = (hand * PLACES.length + i) * 3,
        at = k => {
          const along = ends => ends[hand][0][k] + (ends[hand][1][k] - ends[hand][0][k]) * PLACES[i];
          return (along(a) * (1 - pose.mix) + along(b) * pose.mix) * MARSHALLER.height;
        };
      out[o] = x + c * at(0) - s * at(2);
      out[o + 1] = STAND.groundY + at(1);
      out[o + 2] = z + s * at(0) + c * at(2);
    }
  return out;
}

/** getState: of the simulator; without it there are no wands. */
export function createWandLamps(getState) {
  const pose = {a: 0, b: 0, mix: 0}, [x, z] = MARSHALLER.place, next = new Float32Array(COUNT * 3).fill(HIDDEN);
  let clock = 0, idle = 0, attribute = null, first = 0;
  return {
    /** Adds the lamps to those of the airport: {position, color, info}. */
    join({position, color, info}) {
      const more = (list, extra) => {
        const out = new list.constructor(list.length + extra.length);
        out.set(list);
        out.set(extra, list.length);
        return out;
      };
      const each = values => Array.from({length: COUNT}, () => values).flat();
      first = position.length;
      return {position: more(position, next), color: more(color, each(COLOUR)), info: more(info, each([SIZE, KIND, 0]))};
    },
    /** position: the attribute made of what join() gave. */
    attach(position) {
      attribute = position.setUsage(REWRITTEN);
    },
    /**
     * dt in seconds. wanted: it is dark, and nobody looks from outside. moving: false when nothing may move by itself. outlook: see
     * outlook-logic.mjs. Returns true if a new picture is needed.
     */
    update(dt, wanted, moving, outlook) {
      if (!attribute || !getState) return false;
      const state = getState();
      idle += dt;
      if (moving) clock = (clock + dt) % 100000;
      const array = attribute.array, there = wanted && !crewTakenOver(state.departure);
      if (there) {
        signal(pose, state, clock);
        wandLamps(pose, next);
      } else next.fill(HIDDEN);
      const was = array[first + 1] > HIDDEN / 2;
      if (!there && !was) return false;
      if (there && was) {
        if (idle < EVERY || (outlook && !outlook.sees(x, STAND.groundY + 1.2, z, 1.5))) return false;
        const eye = outlook?.eye, far = eye ? Math.hypot(x - eye[0], z - eye[2]) : 1;
        let most = 0;
        for (let i = 0; i < next.length; i++) most = Math.max(most, Math.abs(next[i] - array[first + i]));
        if ((most / Math.max(1, far)) * (outlook?.pixels || 1000) < LEAST) return false;
      }
      idle = 0;
      array.set(next, first);
      attribute.clearUpdateRanges?.();
      attribute.addUpdateRange?.(first, next.length);
      attribute.needsUpdate = true;
      return true;
    }
  };
}
