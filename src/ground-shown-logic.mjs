// SPDX-License-Identifier: GPL-2.0-only
// The simulator reports four times a second; the picture runs evenly between two reports. Pure, no three.js.
import {SERVICES} from "./ground-services.mjs";

const LEAD = 0.3; // seconds the picture may run ahead of the last report

/** Keeps `state`, the part of the simulator state that the ground crew's picture needs. advance() does not allocate. */
export function createShown() {
  const state = {ground: {services: {}, startClearance: false}, engines: [{phase: "off"}, {phase: "off"}]};
  const visits = SERVICES.map(service => ({service, stay: {phase: "", progress: 0, next: "", docked: false}, reported: 0}));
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
        const jumped = Math.abs(real.progress - stay.progress) * (seconds[real.phase] || 1) > 1;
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
            reported
          } = visits[i],
          length = state.ground.services[id] && seconds[stay.phase];
        if (length) stay.progress = Math.min(1, Math.max(stay.progress, Math.min(stay.progress + dt / length, reported + LEAD / length)));
      }
    }
  };
}
