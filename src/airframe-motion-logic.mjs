// SPDX-License-Identifier: GPL-2.0-only
// How wings, engines and flight deck give way and shake while the aircraft stands in the wind, rolls, flies and lands, and the
// water and smoke that its wheels throw up. True scale: nothing here is enlarged. Pure rules, no three.
//
// Everything follows from what really happens (lift, metres rolled, height, N1) and from the real time. An event, a slab
// joint or the touchdown, starts a swing in its own exact moment, also between two pictures, so 30, 60 and 144 pictures a
// second show the same; and a wing swings as fast at 16 times the speed of time as in real time.
// Nothing shaken here ever goes back into the flight, and no instrument may show it.
//
// [K] R. Kalthof, Multibody Dynamics Modeling of Flexible Aircraft Flight Dynamics, TU Delft 2014: a public A320-like
//     model, not Airbus data. Rise per lift, frequency and answer to gusts are computed from it.
// [H] G. Hayhoe, FAA 2011: shaking of a 737 simulator on real pavement. [M] MIL-F-8785C: gusts near the ground are a tenth
//     of the wind. [S] NLR and Dassault, ICAS 2000 paper 663: spray. [C] Cranfield 2022, abstract: spin-up of tyres.
// 示意 marks our own choice.
import {KNOT, REPORTED, airAt, indicated} from "./air-logic.mjs";
import {STRUT_TRAVEL} from "./airframe-logic.mjs";
import {spoilersOut} from "./flight-controls-logic.mjs";
import {headingTrue, wingLift} from "./motion-logic.mjs";
import {WHEELBASE, chance, roadBetween, roadOf} from "./road-logic.mjs";
import {crosswindOf, headwindOf, metresPerSecond, restless} from "./wind-logic.mjs";

const TURN = 2 * Math.PI, RAD = Math.PI / 180;
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
const smooth = (from, to, x) => {const k = clamp((x - from) / (to - from), 0, 1); return k * k * (3 - 2 * k);};
/** Nearly x while small, never more than `most`. */
const within = (x, most) => most * Math.tanh(x / most);

// ---- wing
const RISE = 8.4e-7;                     // m at the tip for each N of lift [K]: .53 m at 64 t
const WING_HZ = 1.74;                    // first bending [K]. The fuel would change it, but nobody can see that
const DAMPED = {ground: .03, air: .08};  // of critical: in the air by eye from a curve in [K], on the ground 示意
const SWUNG = .2;                        // m, the most that all swinging together may do
const TIP_SHARE = 1.57;                  // how much more than its root the tip of such a beam moves when the root is stopped
const STRUT_SOFTENS = .65;               // of the sink rate reaches the wing as a blow, 示意: 8 to 15 cm for 1 to 2 m/s
const GUST_RISE = 1.8e-4, GUST_PEAK = 2.5; // m of the tip for each (m/s of airspeed × m/s of gust) [K]; a peak is this many times the usual gust
const GUST_SHARE = .1;                   // of the wind [M]
const PARKED_STEADY = .007, PARKED_SHAKE = .02; // m at 25 kt, computed: pressure on the wing, and what a gust makes of it
const LEAST_SHAKE = [.002, .004];        // m: less than this is not drawn at all, and the picture may rest
const ONE_SIDED = .35;                   // of the gusts lifts one wing and lowers the other, 示意
// ---- engines on their pylons, only while they run up or down through the band in which the aircraft shakes. 示意
const ENGINE_SHAKE = .006, ENGINE_HZ = 2.5, ENGINE_BAND = [9, 6]; // m; turns a second; N1 in the middle, and how far it reaches
// ---- joints and flight deck
// [H]: at 20 kt the flight deck of a 737 is shaken by .15 m/s², weighted for people, so by about .3 m/s² around 1.3 Hz. Wings of
// 1.74 Hz that are carried along so answer with 9 mm at the tip (root mean square), 2 to 3 cm at times. The two pushes are set
// to come near that at 8 m/s. Joints alone would not: they are regular, and at most speeds they push the wings out of step.
const JOLT_SPEED = 8, JOLT_WING = .03, WAVE_WING = .08; // m/s at which a joint, or a wave of the pavement, pushes the wings by so many m/s. Computed, 示意
const JOLT_MOST = 1.2, LAMP_SHARE = .3;  // of the push at JOLT_SPEED, however fast it rolls [H]; a lamp is lower than a joint
const SHAKEN = .05;                      // m, the most that rolling does to the tips
const DECK_HZ = 1.3, DECK_DAMPED = .2, JOLT_DECK = .022; // the body on its struts; m/s: 2 mm at the eye [H]
const DECK_MOST = .015, DECK_LANDS = .05; // m; share of the sink rate that reaches the eye as a blow, 示意
const DECK_GUST = [.05, .1], DECK_ANGLE = .3 * RAD; // of the angle by which a gust turns the air, in pitch and roll, 示意; limit
const DECK_PARKED = .04 * RAD;           // roll in 30 kt, 示意
// ---- cabin trim creaks when wings and struts really move, 示意: from the lower of these speeds of the tip on, m/s; the most a
// second; how likely each blow does it when the tip is as fast as the higher one; s between two looks at the gusts in the air
const CREAKS = [.05, .3], CREAK_PAUSE = 1 / 3, CREAK_LIKELY = .7, CREAK_LOOK = .5;
const GONE = 60, FASTEST = 20;           // s of real time, or m beyond what this many times the speed allows: it was put somewhere else

const wingGust = restless([[6264, .5, .4], [5832, .35, 2.2], [1908, .5, 1.1], [1116, .7, 5.0], [612, .5, 3.3]]);
const sideGust = restless([[7020, .3, 3.9], [2412, .5, .2], [1296, .7, 2.7], [702, .5, 4.4]]);
const pitchGust = restless([[2016, .3, 2.5], [1116, .7, 5.0], [612, .5, 3.3]]);
const rockGust = restless([[9720, .5, .3], [8820, .4, 1.9], [1332, .5, 4.6]]);

/**
 * A weight on a spring, computed exactly for any moment, whatever pictures were drawn: kicked, it swings at its own
 * frequency and dies away. offset: m by which it is off its rest from now on; push: m/s.
 */
export function createSwing(hz, damping) {
  let still = 0, fast = 0, since = 0, fade = damping * TURN * hz;
  const omega = TURN * hz;
  const at = t => {
    if (!still && !fast) return [0, 0];    // also for a clock that was set back
    const away = t - since, k = Math.exp(-fade * away), c = Math.cos(omega * away), s = Math.sin(omega * away);
    return [k * (still * c + fast * s), k * (fast * c - still * s)];
  };
  const go = t => {[still, fast] = at(t); since = t;};
  return {
    kick(t, push, offset = 0) {go(t); still += offset; fast += push / omega;},
    /** Another damping from this moment on. */
    damp(t, share) {const next = share * omega; if (next !== fade) {go(t); fade = next;}},
    at: t => at(t)[0],
    /** m that it can still reach. */
    left: t => Math.hypot(still, fast) * Math.exp(-fade * (t - since)),
    rest() {still = fast = 0;}
  };
}

/** Some share from 0 to 1, always the same for the same number: no two clouds are alike. */
function scatter(number) {
  const x = Math.sin(number * 12.9898 + 4.1) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * What the movement is now, for update(): one plain object, also for a landing that this repository does not have yet.
 * rolled, pavement, lampsFrom, centred, backwards: see roadOf() of road-logic.mjs; speed: m/s over the ground; airspeed: m/s, true; indicated: m/s; height: m of
 * the main wheels above the runway with the struts as when parked, so the tyres touch at .29; sink: m/s, down is positive;
 * pitch, pitchRate: rad, rad/s; lift: N; spoilers, flaps: 0 to 1; n1: two numbers; heading: degrees true.
 */
export function flightOf(s, out = {}) {
  const m = s.motion, air = airAt(m.plan?.weather || REPORTED, m.height);
  roadOf(s, out);
  out.speed = m.groundSpeed;
  out.airspeed = m.airspeed;
  out.indicated = indicated(m.airspeed, air);
  out.height = m.height;
  out.sink = -m.verticalSpeed;
  out.pitch = m.pitch;
  out.pitchRate = m.pitchRate;
  out.lift = wingLift(s);
  out.spoilers = spoilersOut(s);
  out.flaps = s.flaps / 40;
  out.n1 ||= [0, 0];
  out.n1[0] = s.engines[0].n1;
  out.n1[1] = s.engines[1].n1;
  out.heading = headingTrue(m);
  return out;
}

/**
 * calm: the user asked for less motion. Then nothing swings, shakes or sways; the steady bend stays, because it shows how
 * much the wings carry, and the events stay, because the ear is not the eye.
 */
export function createAirframeMotion({calm = false} = {}) {
  // Rolling shakes the wings apart from the touchdown, because it has a limit of its own.
  const wing = createSwing(WING_HZ, DAMPED.ground), rolling = createSwing(WING_HZ, DAMPED.ground), deck = createSwing(DECK_HZ, DECK_DAMPED);
  const before = {t: NaN, rolled: 0, height: 0, feet: [0, 0], sinks: [0, 0], rise: 0};
  const feet = [0, 0], road = [];
  let creaked = -Infinity;
  const shown = {
    /** m by which the tips have risen, left and right; for bendPoint() and the graphics card. */
    tips: [0, 0],
    /** m by which the engines have moved on their pylons: up and to the left, of the left and the right one. */
    engines: [0, 0, 0, 0],
    /** Of the eye on the flight deck against the world outside: m up, rad nose up, rad right wing down. */
    sway: {up: 0, pitch: 0, roll: 0},
    /** m/s, how fast the tips really move besides the slow bend of the lift. */
    wingSpeed: 0,
    /** 0 to 1, how much torn air beats on flaps and spoilers. It is felt and heard, not seen. */
    buffet: 0,
    /** What happened since the last call: {kind: "joint", "crack", "lamp", "touchdown", "liftOff" or "creak",
     *  wheels: "nose", "main" or "" for a creak; size: 1 is usual, for a touchdown the sink rate in m/s; at: its moment, seconds}. */
    events: [],
    /** Where nose and main wheels touched and left the ground, as `rolled`; at: when the main wheels touched. For spray and smoke. */
    ground: {from: [-Infinity, -Infinity], to: [Infinity, Infinity], at: -Infinity, speed: 0, dry: true}
  };

  function forget() {
    wing.rest(); rolling.rest(); deck.rest();
    creaked = -Infinity;
    Object.assign(shown.ground, {from: [-Infinity, -Infinity], to: [Infinity, Infinity], at: -Infinity, speed: 0});
  }
  /** The trim of the cabin gives way, or not: the faster the tips move, the more likely. In its own moment, for the ear. */
  function creak(at, tipSpeed, share) {
    if (share >= CREAK_LIKELY * smooth(...CREAKS, tipSpeed) || at - creaked < CREAK_PAUSE) return;
    creaked = at;
    shown.events.push({kind: "creak", wheels: "", size: .4 + .8 * smooth(...CREAKS, tipSpeed), at});
  }
  const swingSpeed = t => TURN * WING_HZ * (wing.left(t) + Math.min(SHAKEN, rolling.left(t)));
  /** What the wheels passed since the last call, each in its own moment. */
  function passed(flight, heights, now, seconds, hurry) {
    const from = before.rolled, to = flight.rolled;
    for (const {at: place, kind, wheel, number, strength} of roadBetween(flight, from, to, road)) {
      if (heights[wheel] >= STRUT_TRAVEL[wheel]) continue;
      const at = now - seconds * (to - place) / (to - from);
      const size = (kind === "lamp" ? LAMP_SHARE : 1) * strength * clamp(flight.speed / JOLT_SPEED, 0, JOLT_MOST);
      if (kind === "wave") {
        rolling.kick(at, WAVE_WING * size / Math.sqrt(hurry));
        continue;
      }
      shown.events.push({kind, wheels: wheel ? "main" : "nose", size, at});
      deck.kick(at, (wheel ? -.3 : 1) * JOLT_DECK * size / Math.sqrt(hurry));
      if (!wheel) continue;
      rolling.kick(at, -JOLT_WING * size / Math.sqrt(hurry));
      creak(at, swingSpeed(at), chance(number, 5));
    }
  }
  /** How far the tyres would hang above the ground if the struts were as when parked: nose, main. They touch at the travel. */
  const feetOf = (flight, out) => {out[0] = flight.height + flight.pitch * WHEELBASE; out[1] = flight.height; return out;};
  function touchAndLeave(flight, now, seconds, wet) {
    const {ground} = shown, way = flight.rolled - before.rolled;
    feetOf(flight, feet);
    for (const i of [0, 1]) {
      const reach = STRUT_TRAVEL[i], was = before.feet[i], is = feet[i], wheels = i ? "main" : "nose";
      if (was < reach === is < reach) continue;
      const ago = (is - reach) / (is - was), at = now - seconds * ago, place = flight.rolled - way * ago;
      if (is >= reach) {
        ground.to[i] = place;
        if (i) {
          wing.damp(at, DAMPED.air); rolling.damp(at, DAMPED.air);
          shown.events.push({kind: "liftOff", wheels, size: 1, at});
        }
        continue;
      }
      ground.from[i] = place;
      ground.to[i] = Infinity;
      const sink = Math.max(0, before.sinks[i]);
      shown.events.push({kind: "touchdown", wheels, size: sink, at});
      deck.kick(at, -DECK_LANDS * sink);
      if (!i) continue;
      Object.assign(ground, {at, speed: flight.speed, dry: !wet});
      wing.damp(at, DAMPED.ground); rolling.damp(at, DAMPED.ground);
      // The body is stopped, the wings still sink.
      wing.kick(at, -TIP_SHARE * STRUT_SOFTENS * sink);
    }
    // The sink ends at once with the last centimetre and takes some lift with it: the wings follow by swinging, not by a jump.
    if (before.height > 0 && flight.height === 0) wing.kick(now, 0, before.rise - RISE * flight.lift);
  }

  return {
    shown,
    /** The aircraft was put somewhere else, or another state was loaded: nothing swings on from before. */
    jumped() {before.t = NaN; forget();},
    /**
     * now: seconds of real time; wind: of wind-logic.mjs; wet: the runway; practice: the flight deck stays quiet, so that the
     * instruments can be read; hurry: how much faster than life time goes. Blows then follow each other more closely, each a
     * little weaker, so that the aircraft shakes as much as in real time. Writes `shown` and returns it.
     */
    update(flight, now, wind, {wet = false, practice = false, hurry = 1} = {}) {
      const seconds = now - before.t, gusty = metresPerSecond(wind.speed), parked = (wind.speed / 25) ** 2;
      const way = flight.rolled - before.rolled, rise = RISE * flight.lift;
      shown.events.length = 0;
      if (!(seconds >= 0 && seconds < GONE) || way < -1 || way > GONE + flight.speed * seconds * FASTEST) {
        forget();
        for (const swing of [wing, rolling]) swing.damp(now, flight.height > STRUT_TRAVEL[1] ? DAMPED.air : DAMPED.ground);
        feetOf(flight, feet).forEach((height, i) => {if (height >= STRUT_TRAVEL[i]) shown.ground.to[i] = -Infinity;});
      } else if (seconds > 0) {
        touchAndLeave(flight, now, seconds, wet);
        if (way > 0) passed(flight, feetOf(flight, feet), now, seconds, hurry);
      }
      Object.assign(before, {t: now, rolled: flight.rolled, height: flight.height, rise});
      feetOf(flight, before.feet);
      before.sinks[0] = flight.sink - flight.pitchRate * WHEELBASE;
      before.sinks[1] = flight.sink;

      const gust = GUST_SHARE * gusty * GUST_PEAK; // m/s, a peak
      const pushed = GUST_RISE * flight.speed * gust + PARKED_SHAKE * parked, shake = pushed * smooth(...LEAST_SHAKE, pushed);
      const steady = rise + (calm ? 0 : PARKED_STEADY * parked * smooth(...LEAST_SHAKE, pushed));
      // In the air only gusts are left to make the trim creak; looked at on a grid of its own, whatever pictures are drawn.
      if (flight.height > STRUT_TRAVEL[1] && seconds > 0 && seconds < GONE) for (let k = Math.floor((now - seconds) / CREAK_LOOK) + 1; k * CREAK_LOOK <= now; k++) {
        const t = k * CREAK_LOOK;
        creak(t, Math.abs(shake * (wingGust(t) - wingGust(t - .02)) / .02), chance(k, 6));
      }
      const swinging = t => within(wing.at(t) + within(rolling.at(t), SHAKEN) + shake * wingGust(t), SWUNG), aside = shake * ONE_SIDED * sideGust(now);
      shown.tips[0] = steady + (calm ? 0 : swinging(now) + aside);
      shown.tips[1] = steady + (calm ? 0 : swinging(now) - aside);
      shown.wingSpeed = calm ? 0 : (swinging(now) - swinging(now - .02)) / .02;
      for (const i of [0, 1]) {
        const band = calm ? 0 : Math.max(0, 1 - ((flight.n1[i] - ENGINE_BAND[0]) / ENGINE_BAND[1]) ** 2) ** 2, turn = TURN * ENGINE_HZ * now + i;
        shown.engines[i * 2] = ENGINE_SHAKE * band * Math.sin(turn);
        shown.engines[i * 2 + 1] = ENGINE_SHAKE * .5 * band * Math.sin(turn + 1.9);
      }
      const deckShare = calm || practice ? 0 : 1;
      const flying = clamp(flight.height / 3, 0, 1), turned = gust / Math.max(flight.airspeed, 40) * flying;
      shown.sway.up = deckShare * within(deck.at(now), DECK_MOST);
      shown.sway.pitch = deckShare * (shown.sway.up / WHEELBASE + within(DECK_GUST[0] * turned * pitchGust(now), DECK_ANGLE));
      shown.sway.roll = deckShare * within(DECK_GUST[1] * turned * sideGust(now) + DECK_PARKED * clamp((wind.speed - 15) / 15, 0, 1) * (1 - flying) * rockGust(now), DECK_ANGLE);
      const fast = (flight.indicated / KNOT / 135) ** 2;
      shown.buffet = clamp(fast * (smooth(.2, .6, flight.spoilers) + .5 * smooth(.3, 1, flight.flaps)), 0, 1);
      return shown;
    }
  };
}

// ---- water and smoke from the wheels -------------------------------------------------------------------------------
// Soft clouds that lie where the wheels were when they made them, so they follow from the metres rolled alone. Numbers for one
// cloud: x, y, z (m, level frame of the aircraft: +x aft, +y up from the ground, +z left), size (m across), how dense, a
// number of its own for its shape, 0 water or 1 smoke, how much longer than wide (m, along the way of the aircraft).
export const CLOUD_NUMBERS = 8, MOST_CLOUDS = 48;
const WHEELS = Object.freeze([[15.34 - WHEELBASE, 0], [15.34, 3.8], [15.34, -3.8]]); // x and z of the gears
const SPRAY = 16, SPRAY_SPACING = 1.8;   // clouds for each gear, m between them
const SPRAY_SPEED = [6, 50];             // m/s: from the first mist to all of it. 示意
const SPRAY_ANGLE = Math.tan(8 * RAD);   // 10 to 20 degrees from standing water [S]; a runway that drains gives less, 示意
const SMOKE = 12, SPIN_UP = .2, SMOKE_LASTS = 4; // clouds for each main gear; s in which the tyre slides [C]; s, 示意
const DRAG_ALONG = 3;                    // m that smoke still follows the aircraft, 示意

/**
 * Writes the clouds of this moment into `out` (MOST_CLOUDS × CLOUD_NUMBERS numbers) and returns how many there are. shown: of
 * update(); wet: 0 to 1. The ground is at y = 0: whoever draws it lowers it by the height of the aircraft.
 */
export function cloudsOf(flight, shown, now, wind, wet, out) {
  let count = 0;
  const {ground} = shown, speed = metresPerSecond(wind.speed);
  const aft = headwindOf(wind.from, speed, flight.heading), left = crosswindOf(wind.from, speed, flight.heading);
  const put = (x, y, z, size, dense, shape, smoke, long = 0) => {
    if (dense < .004 || count >= MOST_CLOUDS) return;
    out.set([x, y, z, size, dense, shape, smoke, long], count++ * CLOUD_NUMBERS);
  };
  const water = wet * smooth(...SPRAY_SPEED, flight.speed);
  if (water > 0) {
    WHEELS.forEach(([x, z], wheel) => {
      const rolled = flight.rolled - x, last = Math.floor(rolled / SPRAY_SPACING), gear = wheel ? 1 : 0;
      for (let i = 0; i < SPRAY; i++) {
        const place = (last - i) * SPRAY_SPACING, behind = rolled - place, age = behind / flight.speed;
        if (place + x < ground.from[gear] || place + x > ground.to[gear]) continue;
        const shape = scatter(place + wheel * 977), side = (last - i) % 2 ? 1 : -1;
        const share = behind / (SPRAY * SPRAY_SPACING);
        put(x + behind * .85 + aft * age, .25 + behind * SPRAY_ANGLE * .7, z + side * (.35 + behind * .09) + left * age,
          .8 + behind * .13, .42 * water * smooth(0, 2.5, behind) * (1 - share) ** 1.3 * (.7 + .6 * shape), shape, 0, 4 * smooth(0, 4, behind));
      }
    });
  }
  const since = now - ground.at;
  if (ground.dry && since < SMOKE_LASTS + SPIN_UP) {
    for (const [x, z] of WHEELS.slice(1)) for (let i = 0; i < SMOKE; i++) {
      const age = since - i / SMOKE * SPIN_UP;
      if (age <= 0) continue;
      const behind = flight.rolled - ground.from[1] - i / SMOKE * SPIN_UP * ground.speed - DRAG_ALONG * (1 - Math.exp(-age / .4));
      const size = 1 + 2 * (1 - Math.exp(-age / .6)), shape = scatter(i * 31 + z);
      put(x + behind + aft * age, size * .4 + .3 * age, z + (shape - .5) * .8 + left * age, size,
        .5 * Math.min(1, ground.speed / 60) * smooth(0, .1, age) * Math.exp(-age / 1.1) * (1 - smooth(SMOKE_LASTS - 1, SMOKE_LASTS, age)), shape, 1, 1.5);
    }
  }
  return count;
}
