// SPDX-License-Identifier: GPL-2.0-only
// What is kept of a flight between two visits, and what of it is believed when it comes back. Pure rules.
//
// A save is {v, at, state, guide: {done}, seat, outside}. `at` is the time of day it was written (ms since 1970).
// Whatever comes out of the browser's storage is untrusted: it may be broken, old, or changed by hand. RULES says for
// every part of the aircraft state what is a possible value. A part that is not is dropped alone and stays as in the cold
// aircraft; a save without a usable state is dropped as a whole.
//
// A part that is new in initialState() needs a rule here, which tests/state-save.test.mjs demands. An older save simply
// has no such part. Raise VERSION only when an old value would now mean something else: older saves are then dropped.
//
// The aircraft stands still while nobody is there, so everything goes on exactly where it was; see ARCHITECTURE.
import {settle, initialState} from "./sim.mjs";
import {ACCESS_IDS, initialAccess} from "./access-logic.mjs";
import {busSources, hasDc} from "./electrical-logic.mjs";
import {restoreApu} from "./apu-logic.mjs";
import {CROSS_BLEED_POSITIONS, SUPPLY_PSI} from "./bleed-logic.mjs";
import {CONTROLS} from "./controls.mjs";
import {restoreDeparture} from "./departure-save-logic.mjs";
import {DOOR_IDS} from "./doors-logic.mjs";
import {IDLE_N1, IDLE_N2, engineRunning, newEngine} from "./engine-logic.mjs";
import {LANDING_POSITIONS, NAV_LOGO_POSITIONS, NOSE_POSITIONS, STROBE_POSITIONS, WIPER_POSITIONS} from "./exterior-lights-logic.mjs";
import {FLAP_DEGREES, FLAP_POSITIONS, SLAT_DEGREES, SPOILERS} from "./flight-controls-logic.mjs";
import {PUMP_TANK, TANK_CAPACITY_KG} from "./fuel-logic.mjs";
import {SERVICES} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {NORMAL_PSI} from "./hydraulic-logic.mjs";
import {IR_POSITIONS, restoreInertial} from "./inertial-logic.mjs";
import {LOADS, LOAD_IDS, TASKS, boardAll} from "./load-logic.mjs";
import {ANNUNCIATOR_POSITIONS, DOME_POSITIONS} from "./lighting-logic.mjs";
import {EMERGENCY_POSITIONS, NO_SMOKING_POSITIONS} from "./signs-logic.mjs";
import {ISIS_INIT_SECONDS} from "./standby-logic.mjs";
import {PHASES as FLIGHT_PHASES, initialRest} from "./tablet-phase-logic.mjs";
import {dryCranking, runningProcedures} from "./procedures-logic.mjs";

export const VERSION = 1;
const RECENT_MS = 24 * 3600 * 1000; // after a day going on is still offered, but no longer the first choice

// ---- possible values ----
const bool = v => typeof v === "boolean";
const range = (min, max) => v => Number.isFinite(v) && v >= min && v <= max;
const whole = (min, max) => v => Number.isInteger(v) && v >= min && v <= max;
const oneOf = list => v => list.includes(v);
const positionOf = list => whole(0, list.length - 1);
const share = range(0, 1), seconds = range(0, 1e9);
const twice = rule => [rule, rule];
const each = (ids, rule) => Object.fromEntries(ids.map(id => [id, rule]));

const SD_PAGES = ["", ...CONTROLS.filter(c => c.group === "ecam").map(c => c.panelLabel)];
const PHASES = ["off", "motoring", "lit", "idle", "stopping"], FAULTS = ["", "NO_AIR", "AIR_LOST", "NO_POWER", "NO_FUEL"];
const ENGINE = {
  phase: oneOf(PHASES), n1: range(0, 120), n2: range(0, 120), // more than 100 % in the take-off
  egt: range(-60, 1200), ff: range(0, 5000), oilPsi: range(0, 200), oilTemp: range(-60, 200),
  startValve: bool, starterTurning: bool, fuelArmed: bool, igniter: oneOf(["", "A", "B", "AB"]), fault: oneOf(FAULTS), starts: whole(0, 1e6), seconds
};
/** Parts of the state that mean something each on its own. The groups below belong together and are taken or dropped so. */
const RULES = {
  batteries: twice(bool), externalPower: bool, generators: twice(bool), busTie: bool,
  apuGenerator: bool, engineMode: whole(-1, 1), engineBleeds: twice(bool), packs: twice(bool),
  crossBleed: positionOf(CROSS_BLEED_POSITIONS), bleedPsi: twice(range(0, SUPPLY_PSI)),
  hydraulics: {
    psi: each(["green", "yellow", "blue"], range(0, NORMAL_PSI)), enginePumps: each(["green", "yellow"], bool),
    bluePump: bool, yellowElecPump: bool, ptu: bool, ptuRunning: bool, ptuHold: range(0, 600), ptuLifted: oneOf(["", "green", "yellow"])
  },
  flapLever: positionOf(FLAP_POSITIONS), slats: range(0, SLAT_DEGREES.at(-1)), flaps: range(0, FLAP_DEGREES.at(-1)),
  speedBrakeLever: share, spoilers: SPOILERS.map(() => range(0, 50)), aileronDroop: share, elevatorDroop: share,
  fuel: {
    kg: TANK_CAPACITY_KG.map(limit => range(0, limit)), pumps: PUMP_TANK.map(() => bool),
    crossfeed: bool, centreManual: bool, used: twice(range(0, 1e6))
  },
  doors: each(DOOR_IDS, share), doorTargets: each(DOOR_IDS, oneOf([0, 1])),
  access: {at: each(ACCESS_IDS, share), targets: each(ACCESS_IDS, oneOf([0, 1]))},
  ir: [0, 1, 2].map(() => positionOf(IR_POSITIONS)),
  beacon: bool, seatbelts: bool, noSmoking: positionOf(NO_SMOKING_POSITIONS), emergencyLights: positionOf(EMERGENCY_POSITIONS), parkingBrake: bool, fd: twice(bool),
  exteriorLights: {
    navLogo: positionOf(NAV_LOGO_POSITIONS), strobe: positionOf(STROBE_POSITIONS), wing: bool,
    landing: twice(positionOf(LANDING_POSITIONS)), nose: positionOf(NOSE_POSITIONS), turnoff: bool
  },
  wipers: twice(positionOf(WIPER_POSITIONS)), dome: positionOf(DOME_POSITIONS), annunciator: positionOf(ANNUNCIATOR_POSITIONS),
  lights: each(["panel", "overhead", "flood", "pedestalFlood"], share),
  speed: whole(100, 399), heading: whole(0, 359), altitude: whole(100, 49000), sdPage: oneOf(SD_PAGES),
  load: {
    wanted: Object.fromEntries(LOAD_IDS.map(id => [id, whole(LOADS[id].least, LOADS[id].most)])),
    aboard: {passengers: range(0, LOADS.passengers.most), bagsForward: range(0, LOADS.bags.most), bagsAft: range(0, LOADS.bags.most),
      trolleys: range(0, LOADS.trolleys.most), fuel: range(0, LOADS.fuel.most)}
  },
  loadsheet: {out: bool, by: oneOf(["", "captain", "radio"]), edition: whole(0, 1e6), seen: whole(0, 1e6), passengers: range(0, LOADS.passengers.most),
    bagsForward: range(0, LOADS.bags.most), bagsAft: range(0, LOADS.bags.most), fuel: range(0, TANK_CAPACITY_KG.reduce((sum, limit) => sum + limit, 1))},
  briefing: {seen: bool},
  standby: {isisSeconds: range(0, ISIS_INIT_SECONDS)},
  // Which pages there are is known to tablet-logic.mjs, which loads with the cockpit; it shows its first page for another name or part.
  tablet: {on: bool, page: v => typeof v === "string" && /^[a-z]{0,20}$/.test(v), part: whole(0, 99), phase: oneOf(Object.keys(FLIGHT_PHASES)), chosen: bool,
    rest: Object.fromEntries(Object.keys(initialRest()).map(key => [key, bool]))}
};
/** Not kept: which way the next tap goes, the last sentence, and the moving parts, which writeAirframe() works out again. */
const NOT_KEPT = ["sweep", "last", "airframe"];

const record = v => v !== null && typeof v === "object" ? v : {};
/** `raw` where the rule allows it, otherwise `base`. Adds the paths of what was dropped to `dropped`; a part that is not there yet, in an older save, is no loss. */
function take(rule, raw, base, path, dropped) {
  if (typeof rule !== "function") {
    const source = record(raw), out = Array.isArray(rule) ? [] : {};
    for (const key of Object.keys(rule)) out[key] = take(rule[key], source[key], base[key], path + "." + key, dropped);
    return out;
  }
  if (rule(raw)) return raw;
  if (raw !== undefined) dropped.push(path);
  return base;
}
const fits = (rule, raw) => typeof rule === "function" ? rule(raw) : Object.keys(rule).every(key => fits(rule[key], record(raw)[key]));

// ---- groups ----
/** The levers and what the engine does have to agree: nothing burns with ENG MASTER off. */
function enginePossible(e, master, manual) {
  if (e.fault && !master) return false;
  // ENG MASTER switched on during a dry crank, with ENG MODE not at IGN/START, adds no fuel: the crank goes on.
  if (e.phase === "motoring") return e.fuelArmed ? master : manual;
  if (e.phase === "lit") return master && e.fuelArmed;
  if (e.phase === "idle") return master && e.n1 >= IDLE_N1 && e.n2 >= IDLE_N2 && !e.startValve;
  return !e.startValve && (e.phase === "stopping" || e.n1 === 0 && e.n2 === 0);
}
function takeEngine(s, raw, i, dropped) {
  const e = record(raw.engines)[i], master = record(raw.engineMasters)[i], manual = record(raw.manualStarts)[i];
  const possible = fits(ENGINE, e) && bool(master) && bool(manual) && enginePossible(e, master, manual);
  s.engines[i] = possible ? take(ENGINE, e, newEngine(), "", []) : newEngine();
  s.engineMasters[i] = possible && master;
  s.manualStarts[i] = possible && manual;
  if (!possible) dropped.push(".engines." + i);
}

const STAYS = ["", "arriving", "active", "leaving"];
const VISIT = {phase: oneOf([...STAYS.slice(1), "waiting"]), progress: share, next: oneOf(STAYS), cancel: bool, docked: bool};
/** How many a visit brings: only who brings something, and never more than can be chosen. An older save has none. */
const amountFits = (id, v) => v === undefined || v === 0 || !!TASKS[id] && range(0, LOADS[TASKS[id].load].most)(v);
const HAD_LEAD = {loadForward: 3, loadAft: 3, boarding: 60}; // s: the lead of these services before `brought` was kept
/** A visit from before `brought` was kept: its crew did the same in other seconds. */
function takeOldVisit(s, service, stay) {
  const {id, lead} = service, whole = phaseSeconds(service, stay);
  if (stay.phase === "active" && id in HAD_LEAD && stay.amount) {
    const had = HAD_LEAD[id], bringing = whole - lead;
    stay.progress = Math.min(1, Math.max(0, stay.progress * (had + bringing) - had + lead) / whole);
  }
  if (stay.phase === "leaving") {
    if (stay.docked) stay.brought = stay.amount;
    if (stay.progress * whole >= service.shutsAt) service.onShut(s);
  }
}
/** The vehicles and crews at the stand. What one waits for is worked out again, so its text is not taken over. */
function takeGround(s, raw, dropped) {
  const ground = record(raw.ground), visits = ground.services;
  if (visits === null || typeof visits !== "object") { dropped.push(".ground"); return; }
  s.ground = {services: {}, startClearance: false};
  for (const service of SERVICES) {
    const {id} = service;
    if (!Object.hasOwn(visits, id)) continue;
    const stay = visits[id], possible = fits(VISIT, stay) && amountFits(id, stay.amount) && (stay.phase === "waiting") === (stay.next !== "");
    if (possible) {
      const taken = s.ground.services[id] = {...take(VISIT, stay, {}, "", []), amount: stay.amount ?? TASKS[id]?.open(s) ?? 0, brought: 0, wait: ""};
      if (stay.brought === undefined) takeOldVisit(s, service, taken);
      else taken.brought = Math.min(taken.amount, Math.max(0, Number(stay.brought) || 0));
    } else dropped.push(".ground." + id);
  }
  // A save from before there were covers: whoever works through one has it open, or opens it now.
  for (const {id, covers = []} of SERVICES) {
    const stay = s.ground.services[id];
    if (stay?.phase === "active" || stay?.next === "active") for (const cover of covers) {
      s.access.targets[cover] = 1;
      if (stay.phase === "active" && s.access.at[cover] < .9) s.access.at[cover] = 1;
    }
  }
  if (bool(ground.startClearance)) s.ground.startClearance = ground.startClearance;
  else dropped.push(".ground.startClearance");
  s.externalConnected = s.ground.services.power?.phase === "active"; // the cable lies as long as its crew says so
}
/** What has been done at the stand. A save from before there were passengers: who has left has them on board. */
function takeEnded(s, raw) {
  const marks = kind => Object.fromEntries(Object.keys(TASKS).filter(id => record(record(raw.load)[kind])[id] === true).map(id => [id, true]));
  s.load.ended = marks("ended");
  s.load.again = marks("again");
  for (const id of Object.keys(s.load.again)) if (!s.ground.services[id]) delete s.load.again[id];
}
/** The modules of these parts read them themselves. apuMaster and the others only repeat what s.apu says. */
const BY_THEIR_MODULE = ["apu", "apuMaster", "apuStarting", "apuAvailable", "apuSeconds", "apuN", "apuBleed", "inertial", "motion", "departure", "groundSpoilers"];
const GROUPED = [...BY_THEIR_MODULE, "engines", "engineMasters", "manualStarts", "ground", "externalConnected"];
/** Every part of the state that this module knows about; the test compares this with initialState(). */
export const KNOWN_PARTS = Object.freeze([...Object.keys(RULES), ...GROUPED, ...NOT_KEPT]);

// ---- writing and reading ----
/** What goes into the storage. */
export function packSave({state, guideDone, endSeen, seat, outside, walk}, at) {
  const kept = Object.fromEntries(Object.entries(state).filter(([key]) => !NOT_KEPT.includes(key)));
  if (kept.departure) kept.departure = {...kept.departure, conditions: undefined}; // the weather is a setting of the page
  return {v: VERSION, at, state: kept, guide: {done: guideDone, told: endSeen}, seat, outside, walk};
}

/** A tablet from before its pages turned by themselves. Without a name it showed its first page, then 檢查單, and nobody had chosen that. */
function takeOldTablet(t) {
  t.chosen = t.on && (t.page !== "" || t.part > 0);
  t.page ||= "checklist";
}
/** {state, dropped: paths of the parts that could not be believed}, or null when there is no state at all. */
export function restoreState(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const s = initialState(), dropped = [];
  Object.assign(s, take(RULES, raw, s, "", dropped));
  restoreApu(s, raw, dropped);
  for (const i of [0, 1]) takeEngine(s, raw, i, dropped);
  takeGround(s, raw, dropped);
  takeEnded(s, raw);
  if (record(raw.tablet).chosen === undefined && record(raw.tablet).page !== undefined) takeOldTablet(s.tablet);
  restoreInertial(s, raw.inertial, dropped); // needs the selectors
  const said = restoreDeparture(s, raw, dropped); // needs the flap lever
  if (raw.load === undefined && s.departure.stage !== "parked") boardAll(s);
  if (s.motion.phase !== "parked") s.access = initialAccess(); // nobody could close them there
  settle(s); // what one dropped part means for the others, for example an APU without any power
  s.last = initialState().last;
  return {state: s, dropped, said};
}

/**
 * Reads a save. views: {inside, outside, walk} with the names of the views there are, and of the stops where a walk-round can have been left.
 * Returns {at, state, dropped, said, guideDone, endSeen, seat, outside, walk}, or null when it cannot be used.
 */
export function openSave(raw, views) {
  if (raw === null || typeof raw !== "object" || raw.v !== VERSION || !Number.isFinite(raw.at) || raw.at <= 0) return null;
  const restored = restoreState(raw.state);
  if (!restored) return null;
  const guide = record(raw.guide), guideDone = guide.done === true;
  return {
    ...restored, at: raw.at, guideDone, endSeen: guideDone && guide.told !== false, // a save from before it was kept: do not repeat the end
    seat: views.inside.includes(raw.seat) ? raw.seat : null, outside: views.outside.includes(raw.outside) ? raw.outside : null,
    walk: views.walk?.includes(raw.walk) ? raw.walk : null
  };
}

/** The same text for the same values: a restored state has the keys of its parts in another order. */
const inOrder = (key, value) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)) : value;
/** Nothing has been done to this aircraft: there is nothing to go on with. */
export function isCold(state) {
  const parts = s => JSON.stringify(packSave({state: s}, 0).state, inOrder);
  return parts(state) === parts(initialState());
}

// ---- words for the start screen ----
const two = n => String(n).padStart(2, "0");
const dayOf = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
/** When it was, in the time zone of the visitor. A clock that was set back must not lead to a visit in the future. */
export function whenText(at, now) {
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 0) return "先前";
  if (minutes < 1) return "剛才";
  const then = new Date(at), days = Math.round((dayOf(new Date(now)) - dayOf(then)) / 86400000);
  const day = days === 0 ? "今天" : days === 1 ? "昨天" : (then.getFullYear() === new Date(now).getFullYear() ? "" : then.getFullYear() + " 年 ") + (then.getMonth() + 1) + " 月 " + then.getDate() + " 日";
  const ago = minutes < 60 ? minutes + " 分鐘前" : minutes < 1440 ? Math.floor(minutes / 60) + " 小時前" : Math.floor(minutes / 1440) + " 天前";
  return day + " " + two(then.getHours()) + ":" + two(then.getMinutes()) + "（" + ago + "）";
}
export const isRecent = (at, now) => now - at < RECENT_MS && now >= at;

const SOURCE_TEXT = {GEN: "引擎發電機供電", EXT: "外部電源供電", APU: "APU 供電"};
/** What state it is in, in a few words. step: the present step of the guide or null. */
export function whatText(s, step) {
  const {ac1, ac2} = busSources(s), source = (ac1 || ac2).slice(0, 3), idle = [0, 1].filter(i => engineRunning(s, i)).length;
  const words = [SOURCE_TEXT[source] || (hasDc(s) ? "只有電池供電" : "沒有供電")];
  if (idle) words.push(idle + " 具引擎慢車");
  for (const i of [0, 1]) if (dryCranking(s, i)) words.push(i + 1 + " 號引擎由起動機帶動、不點火");
  const running = runningProcedures(s).map(({text}) => text);
  words.push(...running.slice(0, 2));
  if (running.length > 2) words.push("另有 " + (running.length - 2) + " 項進行中");
  if (step) words.push("引導第 " + (step.index + 1) + "／" + step.total + " 步");
  return words.join("、");
}
