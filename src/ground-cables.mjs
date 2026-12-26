// SPDX-License-Identifier: GPL-2.0-only
// Where the four lines of the ground crew run: power cable, fuel hose, bonding wire and headset lead.
// Each is a curve through four control points; ground-lines.mjs draws it. Nothing here allocates while running.
import {createCables} from "./ground-lines.mjs";
import {APRON_Y, VEHICLE_IDS} from "./ground-layout.mjs";
import {CREW} from "./ground-crew-logic.mjs";
import {linesAt, plugAt} from "./ground-tools-logic.mjs";

const RAD = Math.PI / 180;
const POWER = 0,
  HOSE = 1,
  BONDING = 2,
  HEADSET = 3;
const COLOURS = [
  [0.015, 0.015, 0.016],
  [0.02, 0.02, 0.022],
  [0.25, 0.32, 0.03],
  [0.02, 0.02, 0.02]
]; // linear, in the order above
const RADIUS = [0.026, 0.034, 0.007, 0.006]; // metres
// On the aircraft: external power socket, fuel coupling below the right wing, main gear leg; the headset jack is 示意.
const PLUG = [0.22, -1.98, 0],
  COUPLING = [15.26, -0.38, -9.83],
  GEAR = [15.42, APRON_Y + 1.1, -4.72],
  JACK = [0.35, -1.96, 0.25];
// On the vehicles, in metres forward and to the right of their middle.
const SOCKET = [1.5, -0.1],
  REEL = [1.86, -1.28];
const HELD = 0.42; // metres before somebody who carries the end of a line
const mix = (a, b, t) => a + (b - a) * t;
const person = id => CREW.findIndex(m => m.id === id);

export function createGroundCables({uniforms, vehicles, people}) {
  const cables = createCables(COLOURS.length, uniforms);
  const gpu = vehicles.places[VEHICLE_IDS.indexOf("gpu")],
    truck = vehicles.places[VEHICLE_IDS.indexOf("fuelTruck")];
  const technician = people.spots[person("gpuMan")],
    fueller = people.spots[person("fueller")],
    lines = {wire: "", hose: "", share: 0},
    hand = [0, 0, 0];
  /** Where the hands of somebody are who carries something. */
  function handOf(man) {
    const h = man.heading * RAD;
    hand[0] = man.x + Math.cos(h) * HELD;
    hand[1] = APRON_Y + man.y + 1;
    hand[2] = man.z + Math.sin(h) * HELD;
    return hand;
  }
  const headsetMan = people.spots[person("headset")];
  COLOURS.forEach((colour, i) => cables.colour(i, ...colour));

  function layPower(visit, connected) {
    const c = Math.cos(gpu.heading * RAD),
      s = Math.sin(gpu.heading * RAD);
    const x = gpu.x + SOCKET[0] * c - SOCKET[1] * s,
      z = gpu.z + SOCKET[0] * s + SOCKET[1] * c;
    // In the hands of the technician on the way, in the socket once he has been there.
    const plug = visit ? plugAt(visit) : connected ? "on" : "",
      [endX, endY, endZ] = plug === "carried" ? handOf(technician) : PLUG;
    cables.point(POWER, 0, x, APRON_Y + 1, z);
    cables.point(POWER, 1, x + 1.2, APRON_Y - 1.1, z - 0.2);
    cables.point(POWER, 2, endX - 0.5, APRON_Y - 1.2, endZ - 0.7);
    cables.point(POWER, 3, endX, endY, endZ);
    cables.radius(POWER, plug ? RADIUS[POWER] : 0);
  }

  function layFuel(visit) {
    const c = Math.cos(truck.heading * RAD),
      s = Math.sin(truck.heading * RAD);
    const x = truck.x + REEL[0] * c - REEL[1] * s,
      z = truck.z + REEL[0] * s + REEL[1] * c;
    const {wire, hose, share} = linesAt(visit, lines);
    // When it is wound up its end comes back over the apron to the reel.
    const out = 1 - share,
      [endX, endY, endZ] = hose === "carried" ? handOf(fueller) : hose === "on" ? COUPLING : [x + 1.3 * out, APRON_Y + 0.05 + 1.2 * share, z + 1.2 * out],
      far = Math.min(1, Math.hypot(endX - x, endZ - z) / 3);
    cables.point(HOSE, 0, x, APRON_Y + 1.35, z);
    cables.point(HOSE, 1, x + 1.6 * far, APRON_Y + 1 - 1.6 * far, z + 1.4 * far);
    cables.point(HOSE, 2, endX - 0.5 * far, APRON_Y + 0.9 - (hose === "on" ? 2.3 : 1.7) * far, endZ - 0.4 * far);
    cables.point(HOSE, 3, endX, endY, endZ);
    cables.radius(HOSE, hose ? RADIUS[HOSE] : 0);
    // The bonding wire carries static charge away; it is on before any fuel flows.
    const [toX, toY, toZ] = wire === "carried" ? handOf(fueller) : GEAR,
      sag = Math.min(1, Math.hypot(toX - x, toZ - z) / 4);
    cables.point(BONDING, 0, x, APRON_Y + 0.7, z + 0.1);
    cables.point(BONDING, 1, x + sag, APRON_Y + 0.6 - 1.1 * sag, z + 2 * sag);
    cables.point(BONDING, 2, toX - sag, APRON_Y + 0.6 - sag, toZ - 1.7 * sag);
    cables.point(BONDING, 3, toX, toY, toZ);
    cables.radius(BONDING, wire ? RADIUS[BONDING] : 0);
  }

  /** To somebody who walks along with the aircraft: man, or null when the lead is unplugged. toScene: elements of the frame of the aircraft. */
  function layLead(man, toScene) {
    cables.radius(HEADSET, man ? RADIUS[HEADSET] : 0);
    if (!man) return;
    const [x, y, z] = [0, 1, 2].map(i => toScene[i] * JACK[0] + toScene[i + 4] * JACK[1] + toScene[i + 8] * JACK[2] + toScene[i + 12]);
    cables.point(HEADSET, 0, man.x, APRON_Y + 1.32, man.z);
    cables.point(HEADSET, 1, mix(man.x, x, 0.1), APRON_Y - 0.7, mix(man.z, z, 0.1));
    cables.point(HEADSET, 2, mix(man.x, x, 0.8), APRON_Y - 0.8, mix(man.z, z, 0.8));
    cables.point(HEADSET, 3, x, y, z);
  }
  function layHeadset() {
    cables.point(HEADSET, 0, headsetMan.x, APRON_Y + 1.32, headsetMan.z);
    cables.point(HEADSET, 1, headsetMan.x + 0.3, APRON_Y - 0.7, headsetMan.z - 0.2);
    cables.point(HEADSET, 2, JACK[0] - 0.2, APRON_Y - 0.8, JACK[2] + 0.5);
    cables.point(HEADSET, 3, JACK[0], JACK[1], JACK[2]);
    cables.radius(HEADSET, RADIUS[HEADSET]);
  }

  return {
    object: cables.object,
    /** services: the visits as they are shown; connected: the aircraft has ground power; lead: {man, toScene} once the push-back has begun. */
    update(services, connected, lead) {
      layPower(services.power, connected);
      layFuel(services.fuelling);
      if (lead) layLead(lead.man, lead.toScene);
      else layHeadset();
    },
    dispose: cables.dispose
  };
}
