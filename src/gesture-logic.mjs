// SPDX-License-Identifier: GPL-2.0-only
// What each finger on the 3D picture is for: pressing, sliding the selected control, looking around or zooming.
// Pure rules: events go in with their own time stamps, never the clock, so that a busy page cannot turn a tap into
// something else. A press only acts when the finger is lifted, and never if it has moved.
export const HOLD_MS = 100;                   // after this long a still finger shows what it is on
export const SLOP = Object.freeze({touch: 10, other: 7}); // CSS pixels a finger or a mouse may slip and still press
export const MOVING_PX = 60;                  // CSS pixels a second: a picture that moves faster is moving
const DOUBLE_MS = 300, DOUBLE_PX = 32;        // two taps on empty space that belong together

/**
 * States: idle, press, slide, look, zoom. `on` is called with what follows from an event:
 *   hold()                      the finger has rested for HOLD_MS
 *   cancel()                    the press will not act: the finger moved, another one came, or the system took it away
 *   tap({x, y, downTime, time}) the finger was lifted where it was put down
 *   slideStart(dx, dy, x, y), slide(x, y), slideEnd()    dx, dy: the way the finger has gone so far
 *   lookStart(time), look(dx, dy, time), lookEnd(time, mayGlide)
 *   zoom(dx, dy, factor, x, y)  two fingers: movement of their middle, and how much they spread
 */
export function createGesture(on) {
  const fingers = new Map(); // id -> {x, y}
  let state = "idle", press = null, middle = null, spread = 0;

  function between() {
    let x = 0, y = 0;
    for (const f of fingers.values()) { x += f.x; y += f.y; }
    return {x: x / fingers.size, y: y / fingers.size};
  }
  function distance() {
    const [a, b] = fingers.values();
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  /** Movement counts from here, so that the picture never jumps when a finger comes or goes. */
  function startOver() { middle = between(); spread = distance(); }
  function look(time) { state = "look"; startOver(); on.lookStart(time); }
  function dropPress() {
    const {inert} = press;
    press = null;
    if (!inert) on.cancel();
  }
  /** Takes a finger away. acts: it was lifted by the user, not lost. */
  function remove(id, time, acts) {
    fingers.delete(id);
    if (state === "zoom" && fingers.size) {
      if (fingers.size === 1) look(time); else startOver();
      return;
    }
    const ended = state;
    state = "idle";
    if (ended === "slide") on.slideEnd();
    else if (ended === "look") on.lookEnd(time, acts);
    else if (ended === "press") {
      if (!acts) { dropPress(); return; }
      const {x, y, time: downTime, inert} = press;
      press = null;
      if (!inert) on.tap({x, y, downTime, time});
    }
  }
  return {
    get state() { return state; },
    /**
     * slop: see above. inGrip: the finger is within the ring around the selected control. inert: the picture was
     * moving; the finger stopped it and may go on looking around, but will not operate anything.
     */
    down({id, x, y, time, slop, inGrip = false, inert = false}) {
      if (fingers.has(id)) remove(id, time, false); // its end was never reported
      if (state === "slide") return;                // a second finger does not disturb the first
      fingers.set(id, {x, y});
      if (fingers.size === 1) { state = "press"; press = {x, y, time, slop, inGrip, inert, held: false}; return; }
      if (state === "press") dropPress();
      else if (state === "look") on.lookEnd(time, false);
      state = "zoom"; startOver();
    },
    move(id, x, y, time) {
      const finger = fingers.get(id);
      if (!finger) return;
      finger.x = x; finger.y = y;
      if (state === "slide") { on.slide(x, y); return; }
      if (state === "press") {
        const {x: fromX, y: fromY, slop, inGrip, inert} = press, dx = x - fromX, dy = y - fromY;
        if (Math.hypot(dx, dy) <= slop) return;
        dropPress();
        if (inGrip && !inert) { state = "slide"; on.slideStart(dx, dy, x, y); } else look(time);
        return;
      }
      const {x: oldX, y: oldY} = middle, oldSpread = spread;
      startOver();
      if (state === "look") on.look(middle.x - oldX, middle.y - oldY, time);
      else on.zoom(middle.x - oldX, middle.y - oldY, spread > 0 && oldSpread > 0 ? spread / oldSpread : 1, middle.x, middle.y);
    },
    up(id, x, y, time) {
      if (!fingers.has(id)) return;
      if (state === "press") this.move(id, x, y, time); // a quick swipe may report its movement only here
      remove(id, time, true);
    },
    /** The system took the finger. Browsers also report every ordinary end once more this way: that one is unknown by now. */
    cancel(id, time) { if (fingers.has(id)) remove(id, time, false); },
    /** Call when HOLD_MS have passed since a press. */
    tick(time) {
      if (state !== "press" || press.inert || press.held || time - press.time < HOLD_MS) return;
      press.held = true;
      on.hold();
    },
    /** Another view, a hidden page, a lost GPU: forgets every finger. */
    reset() {
      fingers.clear();
      const ended = state;
      state = "idle";
      if (ended === "press") dropPress();
      else if (ended === "slide") on.slideEnd();
      else if (ended === "look") on.lookEnd(0, false);
    }
  };
}

/**
 * What a tap means. control: the entry of controls.mjs, or null; crowded: neighbours are too close to press it here;
 * selected: some control is selected; second: the second quick tap on empty space.
 */
export function tapMeaning({control, crowded, selected, second}) {
  if (control) return control.grip ? "select" : crowded ? "approach" : "operate";
  return second ? "reset" : selected ? "close" : "mark";
}

/** Recognises the second of two quick taps. Call it for every tap; a tap on a control starts afresh. */
export function createDoubleTap() {
  let last = null;
  return (tap, onControl) => {
    const second = !onControl && !!last && tap.downTime - last.time <= DOUBLE_MS && Math.hypot(tap.x - last.x, tap.y - last.y) <= DOUBLE_PX;
    last = onControl || second ? null : tap;
    return second;
  };
}
