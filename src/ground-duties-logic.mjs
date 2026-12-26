// SPDX-License-Identifier: GPL-2.0-only
// What each of the ground crew does during a visit, second by second: one table for every person, written with the words of duty-logic.mjs.
// The seconds are those of the phase. When a vehicle docks and lifts is in ground-layout.mjs, when a door opens in ground-services.mjs
// (opensAt, shutsAt); tests/ground-duties.test.mjs compares the three.
//
// The order of the work follows the published rules of ramps (docs/REFERENCES.zh-TW.md): stop short, creep up, chock, then lift; bonding wire before the hose and
// off after it; nobody touches a door before the way is clear. Places and seconds are our own arrangement, 示意.
import {duty} from "./duty-logic.mjs";

const WAVE = ["guide0", "guide1", .7];
/** Height of the sill of door 1 above the apron, Aircraft Characteristics: there the caterer works. */
export const CATERING_FLOOR = 3.38;

// ---- stairs at the left front door
const FOOT = [4.7, 11.2, 90], STAIRS_WHEEL = [1, 7.97, 0], STAIRS_CAB = [.9, 3.6, 0], STAIRS_PANEL = [1, 5.4, 0];
const stairsMan = {
  arriving: duty(null,
    ["hide", true], ["ride", 44], ["hide", false], ["off", STAIRS_CAB],
    ["go", [1, 7.97], 0], ["do", "kneel", 3], ["mark", "chock"], ["do", "kneel", 2],
    ["go", [1, 5.4], 0], ["do", "operate", 20],                                         // stabilisers, one after the other
    ["go", [.6, 9.4], [2.6, 11.7], 270], ["do", "look", 3], ["do", "thumb", 4],         // to the cabin: the way to the door is safe
    ["till", 107, "look"], ["do", "thumb", 4], ["mark", "opens"], ["go", [4.7, 11.2], 90]),
  leaving: duty(FOOT,
    ["go", [2.6, 11.7], 270], ["do", "look", 6], ["do", "thumb", 3], ["go", [.6, 9.4], [1, 5.4], 0], ["do", "operate", 9], // door shut, nobody on it
    ["go", [1, 7.97], 0], ["do", "kneel", 2], ["mark", "unchock"], ["do", "kneel", 1.5],
    ["go", [.9, 3.6], 0], ["on", true])
};

// ---- a hold: the handler drives the baggage train, the operator with the belt loader
const PAST_BELT = [7.1, -10.1];             // round the lower end of the loader in front
/** side: what differs between the two holds, as places [x, z, heading]. */
function hold({getsOff, way, panel, guides, wheel, stepsDown, curtains, takes, controls, carries}) {
  const xz = ([x, z]) => [x, z], back = [...way].reverse();
  return {
    handler: {
      arriving: duty(null,
        ["ride", 20], ["off", getsOff], ["do", "note", 4],                              // the loading sheet
        ["go", ...way, xz(panel), 90], ["do", "look", 2.5], ["mark", "opens"], ["do", "reach", 23], // opens the door
        ["go", xz(guides), 270], ["till", 76, "stand"]),
      active: duty(guides,
        ["do", WAVE, 8.4],                                                              // brings the loader up to the door
        ...curtains.flatMap((place, i) => [["go", ...i ? [] : [[guides[0], (guides[1] + place[1]) / 2]], xz(place), place[2]], ["mark", "curtain" + i], ["do", "push", 4]]),
        ["go", xz(takes), takes[2]], ["till", 44, "look"]),
      leaving: duty(takes,
        ["till", 11.5, "stand"], ["mark", "curtain" + (curtains.length - 1)], ["do", "push", 3.5], ["go", [guides[0], (guides[1] + takes[1]) / 2], xz(guides), 270],
        ["till", 32, WAVE], ["go", xz(panel), 90], ["mark", "shuts"], ["do", "reach", 21], // shuts the door
        ...curtains.length > 1 ? [["go", ...back, xz(curtains[0]), curtains[0][2]], ["mark", "curtain0"], ["do", "push", 3], ["go", xz(getsOff), getsOff[2]]] : [["go", ...back, xz(getsOff), getsOff[2]]],
        ["on"])
    },
    operator: {
      arriving: duty(null, ["ride", 76]),
      active: duty(null,
        ["ride", 9.5], ["off", stepsDown], ["go", xz(wheel), 180], ["do", "kneel", 3], ["mark", "chock"], ["do", "kneel", 2],
        ["go", xz(controls), 180], ["do", "operate", 9], ...carries ? [["go", PAST_BELT, xz(carries), carries[2]]] : []),
      leaving: duty(carries || controls,
        ...carries ? [["till", 11.5, "stand"]] : [["do", "operate", 8]], ["go", ...carries ? [PAST_BELT] : [], xz(wheel), 180], ["do", "kneel", 2], ["mark", "unchock"], ["do", "kneel", 1],
        ["go", xz(stepsDown), 270], ["on"])
    }
  };
}
/** Where a bag is taken from the cart, and where it is laid on the belt; the third: where the other one of two waits until it is his turn. */
export const BAG_PLACES = Object.freeze({
  loadForward: [[7.72, -13.9, 180], [6.35, -9.45, 125], [6.2, -12.2, 200]],
  loadAft: [[22, -11.15, 270], [20.95, -9.5, 125]]
});
const forward = hold({
  getsOff: [7.7, -17, 90], way: [[8, -12], [7.8, -6]], panel: [7.5, -2.75, 90], guides: [7.7, -4.6, 270], wheel: [7.55, -6.95, 180], stepsDown: [7.5, -4.95, 270],
  curtains: [[7.72, -14.4, 180]], takes: BAG_PLACES.loadForward[0], controls: [7.35, -8.3, 180], carries: BAG_PLACES.loadForward[2]
});
const aft = hold({
  getsOff: [28.2, -11.1, 90], way: [[24, -7]], panel: [21.9, -2.75, 90], guides: [22.3, -4.6, 270], wheel: [22.1, -6.95, 180], stepsDown: [22, -4.95, 270],
  curtains: [[25.4, -11.15, 270], [22.5, -11.15, 270]], takes: BAG_PLACES.loadAft[0], controls: [21.85, -8.1, 180], carries: false
});

// ---- fuel below the right wing
const REEL = [11.6, -10.9, 225], TO_LADDER = [[13.4, -11.8], [15.2, -11.05]], TO_REEL = [[13.4, -11.6], [11.6, -10.9]];
/** Where the step ladder stands while it is used, and how it hangs on the truck: metres ahead of the middle of that, up, to the right, and its heading there. */
export const LADDER_PLACES = Object.freeze({used: Object.freeze([15.2, -10.45, 90]), stowed: Object.freeze([-.95, .42, -1.4, -90])});
const UP = [1.4, .7], DOWN = [-1.4, -.7];
const fueller = {
  arriving: duty(null,
    ["hide", true], ["ride", 19.5], ["hide", false], ["off", [10.5, -10.3, 225]], ["do", "kneel", 3], ["mark", "chock"], ["do", "kneel", 2],
    ["go", [11.6, -10.9], 225], ["do", "operate", 4], ["mark", "wireTaken"],
    ["hands", "hold"], ["go", [13.6, -8.2], [15.5, -5.3], 90], ["do", "operate", 3], ["mark", "wireOn"], ["hands", null],
    ["go", [13.6, -8.2], [13.7, -13], 225], ["do", "grab", 1.5], ["mark", "ladderTaken"],
    ["hands", "carry"], ["go", [15.2, -10.95], 90], ["do", "place", 1.5], ["mark", "ladderSet"], ["hands", null],
    ["go", ...TO_REEL, 225], ["do", "operate", 5], ["mark", "hoseTaken"],
    ["hands", "carry"], ["go", ...TO_LADDER, 90], ["hands", null], ["climb", ...UP], ["mark", "opens"], ["do", "reach", 8], ["mark", "hoseOn"], ["do", "reach", 4], ["climb", ...DOWN],
    ["go", ...TO_REEL, 225], ["do", "operate", 6], ["do", "note", 7],
    ["go", [13.5, -11.4], 60], ["do", "look", 6], ["go", [11.6, -10.9], 225], ["till", 150, "operate"]),
  leaving: duty(REEL,
    ["do", "operate", 5], ["go", ...TO_LADDER, 90], ["climb", ...UP], ["do", "reach", 4], ["mark", "hoseOff"], ["do", "reach", 3], ["climb", ...DOWN],
    ["hands", "carry"], ["go", ...TO_REEL, 225], ["hands", null], ["mark", "hoseBack"], ["do", "operate", 24], ["mark", "hoseIn"],
    ["go", [13.4, -11.6], [15.2, -10.95], 90], ["do", "grab", 1.5], ["mark", "ladderTaken"], ["hands", "carry"],
    ["go", [13.7, -13], 225], ["do", "place", 1.5], ["mark", "ladderSet"], ["hands", null],
    ["go", [13.6, -8.2], [15.5, -5.3], 90], ["do", "operate", 3], ["mark", "wireOff"], ["hands", "hold"], ["go", [13.6, -8.2], [11.6, -10.9], 225], ["hands", null], ["mark", "wireIn"],
    ["do", "operate", 4], ["do", "note", 22], ["go", [13.5, -11.4], 60], ["do", "look", 8], // nothing is left behind
    ["go", [10.5, -10.3], 225], ["do", "kneel", 2], ["mark", "unchock"], ["do", "kneel", 1.5], ["on", true])
};

// ---- catering at the right front door
const BRIDGE = [3.2, -3.9, 90, CATERING_FLOOR], TRUCK_WHEEL = [.85, -3.4, 0], TROLLEY_AT = [2.68, -6.1, 90];
const caterer = {
  arriving: duty(null,
    ["hide", true], ["ride", 24], ["hide", false], ["off", TRUCK_WHEEL], ["do", "kneel", 3], ["mark", "chock"], ["do", "kneel", 2],
    ["go", [.8, -7], [1.3, -11.2], [2.68, -11.6], 90], ["do", "operate", 1.5], ["hide", true], ["till", 82],
    ["at", [2.68, -5.4, 90], CATERING_FLOOR], ["hide", false], ["till", 92, "operate"],  // rides up in the box; the bridge goes out
    ["go", [2.68, -2.95], 90], ["do", "look", 5], ["till", 107, "stand"], ["do", "thumb", 4], ["mark", "opens"], ["go", [3.2, -3.9], 90], ["till", 120, "stand"]),
  /** One trolley: a full one goes in, an empty one comes back. Begins and ends on the bridge. */
  trolley: duty(BRIDGE,
    ["go", [2.68, -5.2], [2.68, -6.1], 90], ["do", "push", 1.5], ["mark", "takes"], ["hands", "push"], ["go", [2.68, -3.4], [2.68, -1.3], 90],
    ["mark", "inside"], ["hide", true], ["do", "push", 24], ["hide", false], ["mark", "outside"], ["hands", "pull"],
    ["go", [2.68, -3.6], [2.68, -6.1], 90], ["mark", "leaves"], ["hands", null], ["do", "push", 1.5], ["do", "note", 6],
    ["go", [3.2, -3.9], 90], ["till", 72, "look"]),
  leaving: duty(BRIDGE,
    ["do", "thumb", 2.5], ["go", [2.68, -5.2], 270], ["hide", true], ["till", 47], ["at", [2.68, -11.6, 270]], ["hide", false],
    ["go", [1.3, -11.2], [.8, -7], [.85, -3.4], 0], ["do", "kneel", 2], ["mark", "unchock"], ["do", "kneel", 1.5], ["on", true])
};
/** Metres from the middle of somebody who pushes a trolley to that of the trolley. */
export const AHEAD = .62;
export const TROLLEY_STANDS = Object.freeze([TROLLEY_AT[0], TROLLEY_AT[1] + AHEAD, 90]);

// ---- on foot: external power, and the look around the engines
export const GPU_PANEL = Object.freeze([-6.5, -6.6, 73]);
const SOCKET = [-.3, -.55, 45], HANGER = [-7.2, -6.15, 80];
const gpuMan = {
  arriving: duty(GPU_PANEL,
    ["do", "operate", 3], ["go", [-7.2, -6.15], 80], ["do", "grab", 1.5], ["mark", "taken"], ["hands", "carry"],
    ["go", [-4.6, -6.4], [-2.2, -3], [-.3, -.55], 45], ["hands", null], ["do", "reach", 6], ["mark", "plugged"], ["do", "reach", 3],
    ["go", [-2.2, -3], [-4.6, -6.4], [-6.5, -6.6], 73], ["do", "operate", 8], ["do", "note", 4], ["till", 49, "operate"]),
  leaving: duty(GPU_PANEL,
    ["do", "operate", 5], ["go", [-4.6, -6.4], [-2.2, -3], [-.3, -.55], 45], ["do", "reach", 4], ["mark", "unplugged"], ["do", "reach", 1],
    ["hands", "carry"], ["go", [-2.2, -3], [-4.6, -6.4], [-7.2, -6.15], 80], ["hands", null], ["do", "place", 2], ["mark", "stowed"],
    ["go", [-6.5, -6.6], 73], ["till", 50, "note"])
};
export const HEADSET_WAITS = Object.freeze([-3.5, 2.6, -20]);
const headset = {arriving: duty(HEADSET_WAITS, ["go", [1.2, 6.5], 20], ["do", "look", 2], ["go", [-3.5, 2.6], -20], ["till", 15, "talk"])};

/** By person of CREW in ground-crew-logic.mjs. */
export const DUTIES = Object.freeze({
  stairsMan, handlerForward: forward.handler, operatorForward: forward.operator, handlerAft: aft.handler, operatorAft: aft.operator, fueller, caterer, gpuMan, headset
});
/** Seconds of the phase at which the wheel of a vehicle is chocked and free again, by the person who does it. */
export const CHOCKED = Object.freeze({
  stairs: {who: "stairsMan", put: ["arriving", stairsMan.arriving.marks.chock], away: stairsMan.leaving.marks.unchock},
  loaderForward: {who: "operatorForward", put: ["active", forward.operator.active.marks.chock], away: forward.operator.leaving.marks.unchock},
  loaderAft: {who: "operatorAft", put: ["active", aft.operator.active.marks.chock], away: aft.operator.leaving.marks.unchock},
  fuelTruck: {who: "fueller", put: ["arriving", fueller.arriving.marks.chock], away: fueller.leaving.marks.unchock},
  catering: {who: "caterer", put: ["arriving", caterer.arriving.marks.chock], away: caterer.leaving.marks.unchock}
});
