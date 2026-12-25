// SPDX-License-Identifier: GPL-2.0-only
// Lamps on the aircraft. `number` is stored in the model with every surface that lights up (0 means none), so changing
// a number needs a rebuild. Places come from Models/A320-common.xml of the upstream model (GPL-2.0).

/** Names in the order of their numbers: the first one is number 1. */
export const LAMPS=Object.freeze([
  "navRed","navGreen","navWhite","strobe","beaconTop","beaconBottom","landingLeft","landingRight",
  "taxi","takeoff","turnoff","wingScan","cabin","cockpit"
]);
export const LAMP=Object.freeze(Object.fromEntries(LAMPS.map((name,i)=>[name,i+1])));
