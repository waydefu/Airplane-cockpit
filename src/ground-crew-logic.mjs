// SPDX-License-Identifier: GPL-2.0-only
// The ground crew: who is there, and what each person does now. Pure rules, no three.js.
// Everything follows from the aircraft state; only small idle movements use the free-running clock. What somebody does while a service comes and
// leaves is written in ground-duties-logic.mjs, second by second; here is what he does in between. Whoever has a vehicle stays in it until
// he is called. Places are our own arrangement (示意). What the marshaller does is in marshaller-logic.mjs.
import {CARRIERS, bagsOf, carry, loadingSeconds} from "./bag-work-logic.mjs";
import {placeOnDuty} from "./duty-logic.mjs";
import {CATERING_FLOOR, DUTIES, GPU_PANEL, HEADSET_WAITS} from "./ground-duties-logic.mjs";
import {placeVehicle} from "./ground-layout.mjs";
import {serviceById} from "./ground-services.mjs";
import {timed} from "./ground-time-logic.mjs";
import {TIMES} from "./timing-logic.mjs";
import {MARSHALLER, idle, signal} from "./marshaller-logic.mjs";
import {P, hold} from "./person-pose-logic.mjs";

const RAD = Math.PI / 180;
const person = (id, name, text, details) => ({id, name, text, tint: 0, height: 1, ...details});
// In a cab nobody is seen; on the open seats of the tractor and of the belt loader they are.
const inCab = vehicle => ({vehicle, at: [3, 0.6, -0.4], hidden: true});
const handler = (id, service, tractor, tint, height) =>
  person(id, "裝載員", "開行李牽引車過來，打開貨艙門，引導裝載機靠上，再把行李搬上輸送帶；最後關好艙門才離開。", {
    service, tint, height, seat: {vehicle: tractor, at: [-0.35, 0.52, 0]}
  });
const operator = (id, service, loader, tint, height) =>
  person(id, "裝載機操作員", "艙門打開後才慢慢靠近，放好輪擋，再控制輸送帶的高度和速度。", {
    service, tint, height, seat: {vehicle: loader, at: [0.26, 0.46, -0.74]}
  });

/** tint 0–3 picks the clothing, height scales the body (1 = 1.74 m). seat: his place in a vehicle, metres ahead, up and to the right. */
export const CREW = Object.freeze([
  person("headset", "耳機員", "用有線耳機與駕駛艙通話；車輛離開後看過飛機四周，推出去時再確認每具引擎周圍淨空。", {service: "clearance"}),
  // Beyond the road at the noses, where vehicles drive: x -7.7 to -15.7.
  person("marshaller", "地面指揮員", "站在機長看得到的位置，用手勢告訴機組可以啟動哪一具引擎。", {wands: true, tint: 1, height: MARSHALLER.height}),
  person("gpuMan", "電源車人員", "接上或拔除機頭下方的外部電源線，並看著電源車的電壓。", {service: "power", tint: 2, height: 0.97}),
  person("stairsMan", "登機梯人員", "開登機梯過來，放好輪擋和支腳，向機艙比出安全手勢後才開門；旅客上機時在梯腳照看。", {
    service: "stairs", height: 0.96, tint: 1, seat: inCab("stairs")
  }),
  handler("handlerForward", "loadForward", "tractorForward", 0, 1.01),
  operator("operatorForward", "loadForward", "loaderForward", 3, 0.98),
  handler("handlerAft", "loadAft", "tractorAft", 2, 0.99),
  operator("operatorAft", "loadAft", "loaderAft", 1, 1.02),
  person("fueller", "加油員", "先放輪擋、接好接地線，再接油管；加油時一直看著油量。", {service: "fuelling", tint: 2, height: 1.02, seat: inCab("fuelTruck")}),
  person("caterer", "空廚人員", "把滿的餐車推進右前門，再把空的推回車廂。", {service: "catering", tint: 3, seat: inCab("catering")})
]);

const vehicleSpot = {};
/** Writes the seat of this person as his vehicle stands now. */
function sit({vehicle, at, hidden}, stay, out) {
  const {x, z, heading} = placeVehicle(vehicle, stay, vehicleSpot), c = Math.cos(heading * RAD), s = Math.sin(heading * RAD);
  out.x = x + at[0] * c - at[2] * s;
  out.z = z + at[0] * s + at[2] * c;
  out.y = at[1];
  out.heading = heading;
  if (hidden) out.visible = false;
  hold(out, P.sit);
}
const takeSeat = CREW.map(({seat}) => {
  let stay = null;
  const take = out => sit(seat, stay, out);
  return seat && {take, during(now) {stay = now; return take;}};
});

const TROLLEY = TIMES.cateringTrolley.value;
/** What each does at his place while the service is at work, and until it is; the second word is for the time when he waits for something. */
const AT_WORK = {
  stairsMan(out, s, clock, index) {
    if (s.ground.services.boarding?.phase === "active") idle(out, clock, index, P.usher, P.stand);
    else idle(out, clock, index, P.stand, P.look, P.note);
  },
  operatorAft: (out, s, clock, index) => idle(out, clock, index, P.operate, P.look),
  fueller: (out, s, clock, index) => idle(out, clock, index, P.operate, P.look, P.note),
  gpuMan: (out, s, clock, index) => idle(out, clock, index, P.operate, P.note, P.shift, P.phone),
  headset: (out, s, clock, index) => idle(out, clock, index, P.look, P.stand)
};
/** Seconds of this trolley's turn: for the caterer, and for the trolley he pushes. */
export const trolleySeconds = stay => stay.seconds % TROLLEY;

function atWork(out, member, stay, s, clock, index) {
  const {id, service} = member, {arriving, active, trolley} = DUTIES[id], lead = serviceById(service).lead || 0;
  if (id === "caterer") placeOnDuty(trolley, stay.progress < 1 ? trolleySeconds(stay) : TROLLEY, member.height, null, out);
  else if (active && stay.seconds < lead) placeOnDuty(active, stay.seconds, member.height, takeSeat[index].during(stay), out);
  else {
    placeOnDuty(active || arriving, Infinity, member.height, takeSeat[index]?.during(stay), out);
    if (!CARRIERS[service]?.includes(id) || !carry(service, id, loadingSeconds(service, stay), bagsOf(service, stay), member.height, out)) AT_WORK[id]?.(out, s, clock, index);
  }
}
/** He is called back before anything is connected: he goes to his vehicle, and is in it when it drives off. */
function backToVehicle(out, member, stay, index) {
  const [x, z, heading] = DUTIES[member.id].arriving.start || GPU_PANEL;
  if (member.seat && stay.phase === "leaving" && stay.seconds > serviceById(member.service).way.leaving[0] - .5) return takeSeat[index].during(stay)(out);
  Object.assign(out, {x, z, heading});
}

/** Nobody has called him. */
function rest(out, member, s, clock, index) {
  if (member.seat) return takeSeat[index].during(null)(out);
  const [x, z, heading] = member.id === "gpuMan" ? GPU_PANEL : HEADSET_WAITS;
  Object.assign(out, {x, z, heading});
  if (member.id === "gpuMan") AT_WORK.gpuMan(out, s, clock, index);
  // Speaks to the cockpit while the crew prepares a start.
  else if (s.ground.startClearance || s.ground.services.clearance) hold(out, P.talk);
  else idle(out, clock, index, P.stand, P.talk, P.look, P.note);
}

/**
 * Writes what person `index` does into out = {x, y, z, heading, visible, a, b, mix, arms, armed}, see duty-logic.mjs.
 * `clock` is a free-running time in seconds; stop it for "reduced motion".
 */
export function placePerson(index, s, clock, out) {
  const member = CREW[index], stay = timed(serviceById(member.service), s.ground.services[member.service]), {phase, next, docked} = stay || {};
  out.visible = true;
  out.y = out.armed = 0;
  out.arms = -1;
  hold(out, P.stand);
  if (member.id === "marshaller") {
    [out.x, out.z, out.heading] = MARSHALLER.place;
    signal(out, s, clock, index);
    return out;
  }
  const duty = DUTIES[member.id];
  if (!stay || next === "arriving" || (member.id === "headset" && phase !== "arriving")) rest(out, member, s, clock, index);
  else if (phase === "arriving") placeOnDuty(duty.arriving, stay.seconds, member.height, takeSeat[index]?.during(stay), out);
  else if (phase === "active") atWork(out, member, stay, s, clock, index);
  else if (next !== "leaving" && phase === "waiting") {
    placeOnDuty(duty.arriving, Infinity, member.height, takeSeat[index]?.during(stay), out);
    if (out.visible && out.a === P.stand) idle(out, clock, index, P.look, P.stand);
  } else if (!docked) backToVehicle(out, member, stay, index);
  else {
    placeOnDuty(duty.leaving, phase === "waiting" ? 0 : stay.seconds, member.height, takeSeat[index]?.during(stay), out);
    if (CARRIERS[member.service]?.includes(member.id)) carry(member.service, member.id, loadingSeconds(member.service, stay) || Infinity, bagsOf(member.service, stay), member.height, out);
  }
  return out;
}
export {CATERING_FLOOR};
