// SPDX-License-Identifier: GPL-2.0-only
// Runs the ground services: arriving, waiting, active, leaving. Pure rules, no three.js and no DOM.
//
// s.ground = {services: {id: visit}, startClearance}. A service that is not at the stand has no visit.
// visit = {phase: "arriving" | "waiting" | "active" | "leaving",
//          progress: 0–1 of the phase,
//          next: the phase that follows "waiting", wait: what it is waiting for (zh-TW),
//          cancel: sent away while still arriving, docked: the vehicle touches the aircraft,
//          amount: how many this visit brings, see load-logic.mjs; 0 for a service that brings nothing to count;
//          brought: how many of them had come in when it was sent away or done, not rounded}
import {ACCESS, ACCESS_IDS, accessOpenText, accessWaitText, closeAccess, isAccess, operateAccess} from "./access-logic.mjs";
import {beginClosing, isCabinDoor, stillOpen, whileAgreeing} from "./cabin-door-logic.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {DOORS, DOOR_IDS, operateDoor} from "./doors-logic.mjs";
import {engineTurning} from "./engine-logic.mjs";
import {SERVICES, leavingText, serviceById} from "./ground-services.mjs";
import {broughtIn, goOn, onItsWay, passed, phaseSeconds} from "./ground-time-logic.mjs";
import {TASKS} from "./load-logic.mjs";
import {noseRefusal} from "./lights-order-logic.mjs";

const visit = (phase, progress = 0) => ({phase, progress, next: "", wait: "", cancel: false, docked: false, amount: 0, brought: 0});

/** At the start the ground power cable is connected, as in initialState(). */
export function initialGround() {
  return {services: {power: {...visit("active", 1), docked: true}}, startClearance: false};
}

/** "" or the zh-TW name of what stands in the danger area of this engine, or is open on it. */
export function startBlockedBy(s, engineIndex) {
  if (accessOpenText(s, engineIndex)) return accessOpenText(s, engineIndex);
  if (s.departure?.stage === "chocks") return "在主輪旁拿輪擋的地勤"; // see CHOCK_DUTIES in tug-crew-logic.mjs
  for (const service of SERVICES) {
    if (!s.ground.services[service.id]) continue;
    if (service.blocks.includes(engineIndex)) return service.crew;
    if (service.stops) return service.crew + "（" + service.stops + "）";
  }
  return "";
}

function refusal(s, service) {
  const engine = service.blocks.find(index => engineTurning(s, index));
  if (engine !== undefined) return ["一", "二"][engine] + "號引擎運轉中，" + service.crew + "不能進入危險區";
  return service.allowed?.(s) || "";
}

function sendAway(s, service, stay) {
  const reason = service.mayLeave?.(s);
  if (reason) return reason;
  if (TASKS[service.id]) s.load.ended[service.id] = true;
  if (stay.phase === "leaving" || stay.next === "leaving") return service.crew + "已經準備離開";
  if (stay.phase === "arriving") {
    stay.cancel = true;
    return service.label + "：到位後立刻離開";
  }
  if (stay.next === "arriving") {
    delete s.ground.services[service.id];
    return service.label + "：已取消";
  }
  if (stay.phase === "active" && service.outAlready) return lastOnes(s, service, stay);
  return startLeaving(s, service, stay);
}
/** Those who are on their way cannot vanish: they still come in, and nobody else sets out. */
function lastOnes(s, service, stay) {
  const gone = stay.progress * phaseSeconds(service, stay), amount = Math.min(stay.amount, service.outAlready(gone));
  if (!amount) { // nobody has set out yet
    stay.docked = false;
    return startLeaving(s, service, stay);
  }
  if (amount < stay.amount) {
    stay.amount = amount;
    stay.progress = Math.min(1, gone / phaseSeconds(service, stay));
  }
  return service.texts.last;
}

/** Everybody leaves at once but the stairs: they stay until the purser has shut the door, see cabin-door-logic.mjs. */
function clearStand(s) {
  s.load.again = {};
  for (const other of SERVICES) {
    const stay = s.ground.services[other.id];
    if (stay && other.zone !== "nose" && other.id !== "clearance" && !(other.id === "stairs" && s.doorTargets.L1 > 0)) sendAway(s, other, stay);
  }
  // A door with a vehicle at it is closed by that service, once the way is free.
  for (const id of DOOR_IDS) if (!serviceAtDoor(s, id) && !isCabinDoor(id)) s.doorTargets[id] = 0;
  closeAccess(s, id => !!serviceAtCover(s, id));
}
/** The captain has agreed: the doors of the cabin, and then the stairs. */
function closeCabin(s) {
  const {stairs} = s.ground.services;
  if (stairs && stairs.next !== "leaving" && stairs.phase !== "leaving" && !stairs.cancel) sendAway(s, serviceById("stairs"), stairs);
  for (const id of DOOR_IDS) if (!serviceAtDoor(s, id) && isCabinDoor(id)) s.doorTargets[id] = 0;
}

/** The service that works at this door now, or undefined. */
const serviceAtDoor = (s, id) => SERVICES.find(service => service.door === id && s.ground.services[service.id]);

/** The same for a cover. */
const serviceAtCover = (s, id) => SERVICES.find(service => service.covers?.includes(id) && s.ground.services[service.id]);
const coverWanted = s => ACCESS_IDS.some(id => s.access.targets[id] > 0 && !serviceAtCover(s, id));

function requestCover(s, id) {
  const service = serviceAtCover(s, id), stay = service && s.ground.services[service.id], {name} = ACCESS[id];
  if (!stay) return operateAccess(s, id);
  if (stay.phase === "leaving" || stay.next === "leaving") return service.crew + "正要離開，由它關上" + name;
  return service.crew + (stay.phase === "active" || stay.next === "active" ? "正在使用" + name + "，請先請它離開" : "到位後會自己打開" + name);
}
/** Opens or closes a door or a cover by hand; a door not while a vehicle stands at it. */
export function requestDoor(s, id) {
  if (isAccess(id)) return requestCover(s, id);
  const service = serviceAtDoor(s, id),
    stay = service && s.ground.services[service.id];
  // A door that is shut under the hands of a crew that has asked for it would leave them waiting for ever.
  const opened = stay?.phase === "arriving" && !stay.cancel && stay.progress * service.seconds.arriving >= service.opensAt;
  if ((stay?.next === "active" || opened) && s.doorTargets[id]) return service.crew + "正在等" + DOORS[id].name + "打開，不需要時請先請它離開";
  if (!stay?.docked) return operateDoor(s, id);
  const goes = stay.phase === "leaving" || stay.next === "leaving";
  return service.crew + (goes ? "正要離開，請等它離開" + DOORS[id].name : "還靠著" + DOORS[id].name + "，請先請它離開");
}

/** Whoever comes to the stand and every door that opens ends the clearance, whether it was given or is being prepared. */
function endClearance(s) {
  const stay = s.ground.services.clearance;
  s.ground.startClearance = false;
  if (!stay) return;
  if (stay.phase === "waiting") delete s.ground.services.clearance;
  else if (stay.phase !== "leaving") stay.cancel = true;
}

/** Calls a service, or sends it away if it is already there. Returns the sentence shown to the user. */
export function requestService(s, id) {
  const service = serviceById(id);
  if (!service) return "沒有「" + id + "」這項地勤服務";
  const stay = s.ground.services[id], dazzled = service.zone === "nose" || service.clearsStand && !stay ? noseRefusal(s) : "";
  if (dazzled) return dazzled;
  if (stay) return sendAway(s, service, stay);
  const reason = service.clearsStand && s.ground.startClearance ? "飛機四周已經淨空" : refusal(s, service);
  if (reason) return reason;
  const amount = TASKS[id]?.open(s) ?? 0;
  if (TASKS[id] && amount <= 0) return service.complete;
  if (TASKS[id]) delete s.load.ended[id];
  endClearance(s);
  if (service.clearsStand) clearStand(s);
  const called = s.ground.services[id] = Object.assign(visit("waiting"), {next: "arriving", amount});
  return service.clearsStand ? beginClosing(s, called) || "請所有車輛離開，準備確認淨空" : service.texts.arriving + (service.note?.(s) || "");
}

/** "" or the name of a crew whose vehicle is at the stand; the one at the nose may stay. */
const atStand = s => SERVICES.find(other => other.zone !== "nose" && other.id !== "clearance" && s.ground.services[other.id]);
export const crewAtStand = s => atStand(s)?.crew || "";
function standNotClear(s) {
  const crew = atStand(s);
  if (crew) return crew.awaited || "等待" + crew.crew + "離開";
  for (const id of DOOR_IDS)
    if (s.doors[id] > 0) return "等待" + DOORS[id].name + "關閉" + (DOORS[id].hydraulic && !hasAc(s) ? "，需要交流電" : "");
  return accessWaitText(s);
}
function roadBusy(s, service) {
  for (const other of SERVICES) {
    const stay = s.ground.services[other.id];
    if (other !== service && other.zone === service.zone && onItsWay(other, stay))
      return "等待" + other.crew + "通過";
  }
  return "";
}

// The moves between phases. Each returns the sentence that belongs to it.
function enter(stay, phase) {
  stay.phase = phase;
  stay.progress = 0;
  stay.next = stay.wait = "";
  return phase;
}
function waitFor(stay, next) {
  enter(stay, "waiting");
  stay.next = next;
}
function startLeaving(s, service, stay) {
  if (stay.phase === "active") {
    TASKS[service.id]?.round?.(s); // whole people and bags after many small steps
    stay.brought = broughtIn(service, stay);
    if (service.drivesUp && !stay.brought) stay.docked = false; // it was still driving up
  }
  service.onLeave?.(s);
  waitFor(stay, "leaving");
  return whatHolds(s, service, stay) ? service.label + "：" + stay.wait : follow(s, service, stay);
}
/** What a waiting service waits for at this moment, or "" when the next step lets it go on. */
export function heldBy(s, service, stay) {
  if (stay.next === "arriving") return service.clearsStand ? standNotClear(s) : roadBusy(s, service);
  if (stay.next === "active") return service.ready?.(s) || "";
  return service.clear?.(s) || "";
}
/** The same, stored in the visit for the panel. */
const whatHolds = (s, service, stay) => stay.wait = heldBy(s, service, stay);
function follow(s, service, stay) {
  const phase = enter(stay, stay.next);
  if (phase === "active") {
    stay.docked = true;
    service.onActive?.(s);
  }
  if (service.clearsStand && phase === "leaving" && !s.ground.startClearance) return service.texts.cancelled;
  return phase === "leaving" ? leavingText(service, stay) : service.texts[phase];
}

function arrive(s, service, stay) {
  service.onArrive?.(s);
  if (service.opensAt !== undefined) stay.docked = !service.drivesUp;
}
function finishPhase(s, service, stay) {
  if (stay.phase === "arriving") {
    if (stay.cancel || refusal(s, service)) return startLeaving(s, service, stay); // an engine may have started meanwhile
    if (!stay.docked) arrive(s, service, stay); // also a crew that could not open the door in time
    waitFor(stay, "active");
    return "";
  }
  if (stay.phase === "active") {
    if (service.clearsStand && !stay.cancel) s.ground.startClearance = true;
    if (TASKS[service.id]) s.load.ended[service.id] = true;
    if (service.stays) {
      stay.progress = 1;
      return "";
    }
    return startLeaving(s, service, stay);
  }
  delete s.ground.services[service.id];
  service.onDone?.(s);
  if (s.load.again[service.id]) {
    delete s.load.again[service.id];
    if (TASKS[service.id].open(s) > 0) delete s.load.ended[service.id];
  }
  return service.id === "boarding" && !stay.docked ? "" : service.texts.done;
}

const settled = (service, stay) => service.stays && stay.phase === "active" && stay.progress >= 1;

function step(s, service, stay, seconds) {
  if (settled(service, stay)) return "";
  if (stay.phase === "waiting") {
    if (service.clearsStand && stay.next === "arriving" && !stay.cancel) {
      const agreeing = whileAgreeing(s, stay, seconds);
      if (agreeing) {stay.wait = agreeing; return "";}
      closeCabin(s);
    }
    if (stay.cancel && stay.next !== "leaving") return startLeaving(s, service, stay);
    return whatHolds(s, service, stay) ? "" : follow(s, service, stay);
  }
  // An engine that starts turning although the area was not free sends the crew away at once.
  if (stay.phase === "active" && service.blocks.some(index => engineTurning(s, index))) return startLeaving(s, service, stay);
  const before = broughtIn(service, stay), from = stay.progress;
  stay.progress = goOn(service, stay, seconds, () => !roadBusy(s, service));
  // The crew opens a door while it gets ready, and shuts it before it drives off.
  if (stay.phase === "arriving" && !stay.cancel && passed(service, "arriving", service.opensAt, from, stay.progress) && !refusal(s, service)) arrive(s, service, stay);
  if (stay.phase === "leaving" && passed(service, "leaving", service.shutsAt, from, stay.progress)) service.onShut(s);
  const ended = stay.phase === "active" && service.work?.(s, broughtIn(service, stay) - before) === true;
  return stay.progress >= 1 || ended ? finishPhase(s, service, stay) : "";
}

/** Lets time pass. Returns the last sentence worth showing, or "". */
export function advanceGround(s, seconds) {
  let message = "";
  if ((s.ground.startClearance || s.ground.services.clearance) && (coverWanted(s) || DOOR_IDS.some(id => s.doorTargets[id] > 0 && !serviceAtDoor(s, id) && !stillOpen(s, id)))) {
    message = coverWanted(s) ? "蓋子打開了，淨空許可取消" : "艙門打開了，淨空許可取消";
    endClearance(s);
  }
  for (const service of SERVICES) {
    const stay = s.ground.services[service.id];
    if (stay) message = step(s, service, stay, seconds) || message;
  }
  // The clearance belongs to one start: it ends when the engines run down again. On the tow bar nobody can ask for another: there the headset person answers for each start.
  if (
    s.ground.startClearance && s.departure?.tug !== "attached" &&
    s.engines.some(e => e.phase === "stopping") &&
    s.engines.every(e => e.phase === "stopping" || e.phase === "off")
  )
    s.ground.startClearance = false;
  return message;
}

/** True while a service moves, works or waits, so the simulator has to keep time. */
export function groundBusy(s) {
  for (const service of SERVICES) {
    const stay = s.ground.services[service.id];
    if (stay && !settled(service, stay)) return true;
  }
  return false;
}
