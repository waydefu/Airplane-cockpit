// SPDX-License-Identifier: GPL-2.0-only
// Moves what the crew handles: bags, chocks at the vehicles, the step ladder and the catering trolley. They are parts of the one geometry of
// ground-vehicles.mjs; here their places in its table are written. The rules are in ground-tools-logic.mjs and bag-work-logic.mjs.
import {BELT_RUN, BELT_SPEED, CARRIERS, bagsOf, inHands, loadingSeconds, onBelt} from "./bag-work-logic.mjs";
import {CREW} from "./ground-crew-logic.mjs";
import {APRON_Y, VEHICLES, VEHICLE_IDS} from "./ground-layout.mjs";
import {BAG_SECONDS} from "./load-logic.mjs";
import {LADDER_PLACES, WHEELS, isChocked, ladderAt, placeTrolley} from "./ground-tools-logic.mjs";

const RAD = Math.PI / 180, BAGS = ["bagA", "bagB", "bagC", "bagA"]; // at most so many are on their way at the same time
const who = id => CREW.findIndex(member => member.id === id), vehicle = id => VEHICLE_IDS.indexOf(id);
const LINES = [["loadForward", "loaderForward"], ["loadAft", "loaderAft"]].map(([service, loader]) => ({service, loader: vehicle(loader), carriers: CARRIERS[service].map(who)}));
const CHOCKS = Object.entries(WHEELS).map(([id, [ahead, side, radius]]) => ({id, index: vehicle(id), ahead, side, size: radius / .4}));
const FUELLER = who("fueller"), CATERER = who("caterer"), TRUCK = vehicle("fuelTruck"), CARRIED = [.55, .5]; // the ladder before him: metres ahead, up
/** The models, in the order of their parts. */
export const TOOLS = Object.freeze([...LINES.flatMap(() => BAGS), ...CHOCKS.map(() => "wheelChocks"), "ladder", "trolley"]);

/** P: the table of parts, eight numbers each; first: number of the first tool; shapes: measures of the models; spots: the vehicles as they stand now. */
export function createTools({P, first, shapes: {conveyor}, spots}) {
  const at = {x: 0, y: 0, z: 0, heading: 0}, chocks = first + LINES.length * BAGS.length, ladder = chocks + CHOCKS.length, trolley = ladder + 1;
  for (let i = 0; i < TOOLS.length; i++) P[(first + i) * 8 + 5] = 0;
  /** True when it looks different from before. */
  function put(number, size, x, y, z, heading, pitch = 0) {
    const o = number * 8;
    if (!size && !P[o + 5]) return false;
    if (P[o + 5] === Math.fround(size) && Math.abs(P[o] - x) + Math.abs(P[o + 1] - y) + Math.abs(P[o + 2] - z) + Math.abs(P[o + 3] - heading) + Math.abs(P[o + 4] - pitch) < 1e-3) return false;
    P[o + 5] = size;
    if (size) {P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = heading; P[o + 4] = pitch;}
    return true;
  }
  const hide = number => put(number, 0);
  /** Metres ahead and to the right of the middle of something that stands somewhere. */
  function beside({x, z, heading}, ahead, side, number, size, y, turned = 0) {
    const c = Math.cos(heading * RAD), s = Math.sin(heading * RAD);
    return put(number, size, x + ahead * c - side * s, APRON_Y + y, z + ahead * s + side * c, (heading + turned) * RAD);
  }

  /** One bag every BAG_SECONDS goes from hand to belt and rides up. */
  function moveBags(shown, people) {
    let any = false;
    LINES.forEach(({service, loader, carriers}, line) => {
      const stay = shown.ground.services[service], t = loadingSeconds(service, stay), amount = t && bagsOf(service, stay), v = spots[loader];
      for (let k = 0; k < BAGS.length; k++) {
        const number = first + line * BAGS.length + k, bag = t && Math.floor((t / BAG_SECONDS - k) / BAGS.length) * BAGS.length + k;
        const age = t - bag * BAG_SECONDS, rides = (age - onBelt(service)) * BELT_SPEED;
        if (!t || bag < 0 || bag >= amount || age < inHands || rides > BELT_RUN) {if (hide(number)) any = true;}
        else if (rides < 0) {
          people.holdBag(carriers[bag % carriers.length], at);
          if (put(number, 1, at.x, at.y, at.z, at.heading)) any = true;
        } else {
          const pitch = conveyor.low + (conveyor.high - conveyor.low) * v.raise, d = rides + .4, x = conveyor.x + d * Math.cos(pitch), h = v.heading * RAD;
          if (put(number, 1, v.x + x * Math.cos(h), APRON_Y + conveyor.y + .02 + d * Math.sin(pitch), v.z + x * Math.sin(h), h, pitch)) any = true;
        }
      }
    });
    return any;
  }
  function moveLadder(shown, people) {
    const where = ladderAt(shown.ground.services.fuelling), man = people.spots[FUELLER];
    if (where === "carried") return beside(man, CARRIED[0], 0, ladder, 1, CARRIED[1]);
    if (where === "used") {const [x, z, heading] = LADDER_PLACES.used; return put(ladder, 1, x, APRON_Y, z, heading * RAD);}
    const [ahead, up, side, turned] = LADDER_PLACES.stowed;
    return beside(spots[TRUCK], ahead, side, ladder, 1, up, turned);
  }
  return {
    /** people: see ground-people.mjs. */
    update(shown, people) {
      const {services} = shown.ground;
      let any = moveBags(shown, people);
      CHOCKS.forEach(({id, index, ahead, side, size}, i) => {
        if (isChocked(id, services[VEHICLES[id].service]) ? beside(spots[index], ahead, side, chocks + i, size, 0) : hide(chocks + i)) any = true;
      });
      if (moveLadder(shown, people)) any = true;
      if (placeTrolley(services.catering, people.spots[CATERER], at) ? put(trolley, 1, at.x, APRON_Y + at.y, at.z, at.heading * RAD) : hide(trolley)) any = true;
      return any;
    }
  };
}
