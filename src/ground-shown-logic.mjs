// SPDX-License-Identifier: GPL-2.0-only
// The simulator reports four times a second; the picture runs evenly between two reports. Pure, no three.js.
import {FACTORS} from "./clock-logic.mjs";
import {SERVICES} from "./ground-services.mjs";

const LEAD = 0.3; // seconds the picture may run ahead of the last report
const FASTER = 1.5; // a report that brings this many times more than went by comes from fast time; less is only uneven timing

/** Keeps `state`, the part of the simulator state that the ground crew's picture needs. advance() does not allocate. */
export function createShown() {
  const state = {ground: {services: {}, startClearance: false}, engines: [{phase: "off"}, {phase: "off"}]};
  const visits = SERVICES.map(service => ({service, stay: {phase: "", progress: 0, next: "", docked: false}, reported: 0, gone: 0, pace: 1})); // gone: seconds since the last report
  return {
    state,
    set(simulator) {
      state.engines = simulator.engines;
      state.ground.startClearance = !!simulator.ground.startClearance;
      for (const visit of visits) {
        const {
            service: {id, seconds},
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
        const length = seconds[real.phase] || 1,
          brought = (real.progress - visit.reported) * length;
        if (stay.phase !== real.phase) visit.pace = 1;
        else if (brought > 0 && visit.gone > 0) visit.pace = brought / visit.gone > FASTER ? Math.min(brought / visit.gone, FACTORS.at(-1)) : 1;
        if (brought) visit.gone = 0;
        const jumped = Math.abs(real.progress - stay.progress) * length > visit.pace;
        if (stay.phase !== real.phase || jumped) stay.progress = real.progress;
        stay.phase = real.phase;
        stay.next = real.next || "active";
        stay.docked = real.docked ?? real.phase === "active";
        visit.reported = real.progress;
        state.ground.services[id] = stay;
      }
    },
    advance(dt) {
      for (let i = 0; i < visits.length; i++) {
        const {
            service: {id, seconds},
            stay,
            reported,
            pace
          } = visits[i],
          length = state.ground.services[id] && seconds[stay.phase];
        visits[i].gone += dt;
        if (length) stay.progress = Math.min(1, Math.max(stay.progress, Math.min(stay.progress + (dt * pace) / length, reported + (LEAD * pace) / length)));
      }
    }
  };
}
