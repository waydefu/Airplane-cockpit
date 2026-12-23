// SPDX-License-Identifier: GPL-2.0-only
// The shape in which the wings bend, once for JavaScript and once, made of the same numbers, for the graphics card. No three.
//
// Skin, slats, flaps, spoilers, pylon, engine and lamps first take their own place on the aircraft and then all go through
// this one function: nothing can come off the wing. Frame of the aircraft: metres, +x aft, +y up, +z to the left wing.
//
// Slices across the span keep their shape and stay square to the bent wing, as those of a beam do: what stands above the
// wing (the sharklet) leans inwards when the tip rises, what hangs below it (the engine) swings outwards.
// The curve is that of an evenly loaded beam held at one end. The modes of a public A320-like model (R. Kalthof, TU Delft
// 2014, tables B-1 to B-3, not Airbus data) agree: .10 of the tip at the engine, .50 against our .48 further out.
const ROOT = 1.98, TIP = 17.9;             // where the wing leaves the body, and its end
const AXIS = [-1.264, .082];               // height of the wing and how much it rises for each metre outwards
const WING_ENDS = [24, 28];                // further aft than this is the tail, which does not follow
// Around an engine: from, to; the weight grows to 1 within EDGE, and from the wing downwards. An engine is stiff: it does not
// bend, it moves and turns with the piece of wing that carries it, as a whole.
const ENGINE = Object.freeze({x: [8.4, 14.8], z: [4.1, 7.4], y: [-1.15, -1.6]}), EDGE = .3;
/** Middle of a wing-mounted engine: where its hot air leaves, for whoever draws that. */
export const NOZZLE = Object.freeze([13.5, -2.2, 5.76]);

const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const smooth = (from, to, x) => {const k = clamp((x - from) / (to - from), 0, 1); return k * k * (3 - 2 * k);};
/** Share of the rise of the tip at this distance from the middle of the aircraft, and how steep the wing is there, per metre. */
export function curve(z) {
  const s = clamp((Math.abs(z) - ROOT) / (TIP - ROOT), 0, 1);
  return {rise: s * s * (6 - 4 * s + s * s) / 3, slope: s * (12 - 12 * s + 4 * s * s) / 3 / (TIP - ROOT)};
}
const HELD = curve(NOZZLE[2]);              // what the engine follows
const inEngine = (x, y, z) => smooth(ENGINE.x[0], ENGINE.x[0] + EDGE, x) * (1 - smooth(ENGINE.x[1] - EDGE, ENGINE.x[1], x)) *
  smooth(ENGINE.z[0], ENGINE.z[0] + EDGE, Math.abs(z)) * (1 - smooth(ENGINE.z[1] - EDGE, ENGINE.z[1], Math.abs(z))) * smooth(ENGINE.y[0], ENGINE.y[1], y);

/**
 * Where a point of the straight aircraft is. tips: metres by which the left and the right tip have risen; engines: [up, to the
 * left] of the left and then of the right engine on its pylon. `out` may be p.
 */
export function bendPoint(p, tips, engines, out = []) {
  const [x, y, z] = p, side = z > 0 ? 1 : -1, right = z > 0 ? 0 : 1;
  const tip = tips[right] * (1 - smooth(WING_ENDS[0], WING_ENDS[1], x)), at = curve(z), shaken = inEngine(x, y, z);
  const slope = at.slope + (HELD.slope - at.slope) * shaken;
  const rise = at.rise + (HELD.rise + HELD.slope * (Math.abs(z) - NOZZLE[2]) - at.rise) * shaken;
  out[0] = x;
  out[1] = y + tip * rise + shaken * engines[right * 2];
  out[2] = z - side * tip * slope * (y - AXIS[0] - AXIS[1] * Math.abs(z)) + shaken * engines[right * 2 + 1];
  return out;
}

const n = x => {const text = String(+x.toFixed(6)); return /[.e]/.test(text) ? text : text + ".";};
/** GLSL: void bendAircraft(inout vec3 place, inout vec3 normal, vec2 tips, vec4 engines). */
export const BEND_GLSL = `
void bendAircraft(inout vec3 place,inout vec3 normal,vec2 tips,vec4 engines){
  float away=abs(place.z)-${n(ROOT)};
  if(away<=0.||place.x>=${n(WING_ENDS[1])})return;
  bool left=place.z>0.;float side=left?1.:-1.,s=min(away*${n(1 / (TIP - ROOT))},1.),aside=away+${n(ROOT)};
  float tip=(left?tips.x:tips.y)*(1.-smoothstep(${n(WING_ENDS[0])},${n(WING_ENDS[1])},place.x));
  float held=smoothstep(${n(ENGINE.x[0])},${n(ENGINE.x[0] + EDGE)},place.x)*(1.-smoothstep(${n(ENGINE.x[1] - EDGE)},${n(ENGINE.x[1])},place.x))
    *smoothstep(${n(ENGINE.z[0])},${n(ENGINE.z[0] + EDGE)},aside)*(1.-smoothstep(${n(ENGINE.z[1] - EDGE)},${n(ENGINE.z[1])},aside))
    *(1.-smoothstep(${n(ENGINE.y[1])},${n(ENGINE.y[0])},place.y));
  float turn=side*tip*mix(s*(12.+s*(4.*s-12.))*${n(1 / 3 / (TIP - ROOT))},${n(HELD.slope)},held);
  float rise=tip*mix(s*s*(6.+s*(s-4.))/3.,${n(HELD.rise)}+${n(HELD.slope)}*(aside-${n(NOZZLE[2])}),held);
  float above=place.y-(${n(AXIS[0])})-${n(AXIS[1])}*aside;
  place.y+=rise+held*(left?engines.x:engines.z);place.z+=held*(left?engines.y:engines.w)-turn*above;
  float up=normal.y;normal.y+=turn*normal.z;normal.z-=turn*up;
}`;
