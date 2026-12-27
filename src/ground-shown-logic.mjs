// SPDX-License-Identifier: GPL-2.0-only
// The simulator reports four times a second; the picture runs evenly between two reports. Pure, no three.js.
import {FACTORS} from "./clock-logic.mjs";
import {SERVICES} from "./ground-services.mjs";
import {phaseSeconds} from "./ground-time-logic.mjs";
import {crewTakenOver} from "./marshaller-logic.mjs";
import {BEFORE_TUG} from "./tug-logic.mjs";

const LEAD = 0.3; // seconds the picture may run ahead of the last report
const FASTER = 1.5; // a report that brings this many times more than went by comes from fast time; less is only uneven timing

const SKIPS = 2 * FACTORS.at(-1); // and this many times: the visit has left something out, no time ran

const KEEPS = 0.7; // share of what the reports before told about the pace that still counts at the next one
const HASTE = 0.5; // it goes on at most this share faster or slower than the pace while it makes up for a report that came early or late

/** Something that is reported now and then and goes on evenly in between, at the pace of the last reports. */
export function createFlow() {
  let reported = 0,
    gone = 0,
    brings = 0, // what the last reports have brought, and in how many seconds, the latest counting most
    took = 0,
    pace = 0; // 0: nothing has been reported since it began
  const flow = {
    value: 0,
    /** jumped: it is another thing now, so nothing is carried on. */
    set(next, jumped) {
      const brought = next - reported;
      // While the pictures carry the time the state is shown with every one of them: this one brings no news.
      if (!brought && !jumped) return;
      if (jumped || brought < 0) brings = took = pace = 0;
      else if (gone > 0) {
        // The first report comes at any moment after the beginning, so it does not tell more than that time runs.
        took = took * KEEPS + (pace ? gone : Math.max(gone, brought));
        brings = brings * KEEPS + brought;
        pace = Math.min(FACTORS.at(-1), brings / took);
      }
      if (jumped || brought < 0 || Math.abs(next - flow.value) > Math.max(1, 2 * LEAD * pace)) flow.value = next;
      reported = next;
      gone = 0;
    },
    advance(dt) {
      gone += dt;
      if (!pace) return;
      const late = (reported + pace * Math.min(gone, LEAD) - flow.value) / (LEAD * pace);
      flow.value = Math.max(flow.value, Math.min(flow.value + pace * dt * (1 + Math.max(-HASTE, Math.min(HASTE, late))), reported + pace * LEAD));
    }
  };
  return flow;
}

/** Keeps `state`, the part of the simulator state that the ground crew's picture needs. advance() does not allocate. */
export function createShown() {
  // seconds: of the phase; the crew and the vehicles go by them, see ground-duties-logic.mjs and ground-layout.mjs.
  const tell = visit => {
    visit.stay.progress = visit.at;
    visit.stay.seconds = visit.at * phaseSeconds(visit.service, visit.stay);
  };
  // leaving: the tractor comes, so everything on the ground before the aircraft goes. ownTug: the one of tug.mjs is there.
  // pace: how fast the time of the fastest visit goes by.
  // takenOver: three of the crew are those of tug-people-logic.mjs now.
  const state = {ground: {services: {}, startClearance: false}, engines: [{phase: "off"}, {phase: "off"}], engineMode: 0, leaving: false, chocks: true, ownTug: false, takenOver: false, pace: 1};
  const visits = SERVICES.map(service => ({service, stay: {phase: "", progress: 0, seconds: 0, next: "", docked: false, amount: 0, brought: 0}, at: 0, reported: 0, gone: 0, pace: 1})); // gone: seconds since the last report
  return {
    state,
    set(simulator) {
      state.engines = simulator.engines;
      state.engineMode = simulator.engineMode;
      state.pace = 1;
      state.ground.startClearance = !!simulator.ground.startClearance;
      state.leaving = !!simulator.departure && !BEFORE_TUG.includes(simulator.departure.stage);
      state.takenOver = state.ownTug && crewTakenOver(simulator.departure);
      state.chocks = simulator.departure?.chocks !== false;
      for (const visit of visits) {
        const {
            service,
            service: {id},
            stay
          } = visit,
          real = simulator.ground.services[id];
        if (!real) {
          state.ground.services[id] = undefined;
          stay.phase = "";
          continue;
        }
        // A new phase, or a jump that no running clock explains, is taken over at once.
        // In fast time every report brings more, and the picture goes on just as fast in between.
        const length = phaseSeconds(service, real) || 1,
          brought = (real.progress - visit.reported) * length;
        if (stay.phase !== real.phase) visit.pace = 1;
        else if (brought > 0 && visit.gone > 0) visit.pace = brought / visit.gone > FASTER && brought / visit.gone < SKIPS ? Math.min(brought / visit.gone, FACTORS.at(-1)) : 1;
        if (brought) visit.gone = 0;
        const jumped = Math.abs(real.progress - visit.at) * length > visit.pace;
        if (stay.phase !== real.phase || jumped) visit.at = real.progress;
        stay.phase = real.phase;
        stay.amount = real.amount;
        stay.brought = real.brought;
        state.pace = Math.max(state.pace, visit.pace);
        stay.next = real.next || "active";
        stay.docked = real.docked ?? real.phase === "active";
        visit.reported = real.progress;
        tell(visit);
        state.ground.services[id] = stay;
      }
    },
    advance(dt) {
      for (let i = 0; i < visits.length; i++) {
        const visit = visits[i],
          {
            service,
            service: {id},
            stay,
            reported,
            pace
          } = visit,
          length = state.ground.services[id] && phaseSeconds(service, stay);
        visit.gone += dt;
        if (!length) continue;
        visit.at = Math.min(1, Math.max(visit.at, Math.min(visit.at + (dt * pace) / length, reported + (LEAD * pace) / length)));
        tell(visit);
      }
    }
  };
}
