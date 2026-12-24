// SPDX-License-Identifier: GPL-2.0-only
// The small map beside the pad: the aircraft as it is, seen from above with its nose up, the painted line, the pavement, the
// holding markings and what is solid. A flat canvas of its own, drawn ten times a second at most: the 3D picture gets no more to draw.
import {WHEELBASE, pointOf} from "./aircraft-size-logic.mjs";
import {HOLDING} from "./pavement-logic.mjs";
import {SOLIDS, outlineAt, pavementAreas, tugNow} from "./taxi-ground-logic.mjs";
import {noseLine} from "./taxi-line-logic.mjs";

const SIZE = 116, SCALE = .72;           // CSS pixels; pixels for each metre: about 160 m are seen
const EVERY_MS = 100, AHEAD = 28;        // the aircraft stands this many pixels below the middle: what comes is worth more than what was
const COLOUR = {ground: "#1d2a22", pavement: "#4a525a", line: "#ffd23c", hold: "#ff7d5c", solid: "#c9a27a", own: "#8bd8ff"};

function build() {
  const pavement = new Path2D(), line = new Path2D(), solid = new Path2D(), hold = new Path2D(), route = noseLine();
  for (const {faces} of pavementAreas()) for (const [[a, b], [c, d], [e, f]] of faces) {
    pavement.moveTo(a, b); pavement.lineTo(c, d); pavement.lineTo(e, f); pavement.closePath();
  }
  for (let i = 0; i < route.count; i += 6) line.lineTo(route.u[i], route.v[i]);
  line.lineTo(route.u.at(-1), route.v.at(-1));
  for (const {line: points} of SOLIDS) points.forEach(([u, v], i) => i ? solid.lineTo(u, v) : solid.moveTo(u, v));
  for (const {from, to} of HOLDING) {hold.moveTo(...from); hold.lineTo(...to);}
  return {pavement, line, solid, hold};
}

export function createTaxiMap(parent) {
  const canvas = parent.appendChild(document.createElement("canvas")), pen = canvas.getContext("2d");
  canvas.className = "taxi-map";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "滑行小地圖，機頭朝上：黃線是路線，紅線是等待點");
  let paths = null, state = null, asked = 0, drawnAt = 0, drawn = "";

  function draw() {
    const m = state.motion, dots = Math.min(2, devicePixelRatio || 1), look = [m.u, m.v, m.heading, dots].map(x => x.toFixed(2)).join(" ");
    if (look === drawn) return;
    drawn = look;
    paths ||= build();
    if (canvas.width !== SIZE * dots) canvas.width = canvas.height = SIZE * dots;
    pen.setTransform(dots, 0, 0, dots, 0, 0);
    pen.fillStyle = COLOUR.ground; pen.fillRect(0, 0, SIZE, SIZE);
    // Nose up: the direction of the nose, clockwise from u, is turned to the top of the canvas.
    const [u, v] = pointOf(m, WHEELBASE / 2);
    pen.translate(SIZE / 2, SIZE / 2 + AHEAD); pen.rotate(-m.heading - Math.PI / 2); pen.scale(SCALE, SCALE); pen.translate(-u, -v);
    pen.fillStyle = COLOUR.pavement; pen.fill(paths.pavement);
    pen.strokeStyle = COLOUR.solid; pen.lineWidth = 2.5; pen.stroke(paths.solid);
    pen.lineCap = "round"; pen.beginPath();  // the tractor and its people, who are not always at the same place
    for (const {a, b} of tugNow(m.furthest)) {pen.moveTo(...a); pen.lineTo(...b);}
    pen.stroke(); pen.lineCap = "butt";
    pen.strokeStyle = COLOUR.line; pen.lineWidth = 2.6; pen.stroke(paths.line);
    pen.strokeStyle = COLOUR.hold; pen.lineWidth = 4; pen.stroke(paths.hold);
    pen.fillStyle = COLOUR.own; pen.beginPath();
    for (const point of outlineAt(m)) pen.lineTo(...point);
    pen.closePath(); pen.fill();
  }
  function next(now) {
    asked = 0;
    if (!state) return;
    if (now - drawnAt >= EVERY_MS - 8) {drawnAt = now; draw();}
    asked = requestAnimationFrame(next);
  }
  return {
    /** The state to follow from now on, or null for nothing. */
    show(s) {
      state = s;
      if (s && !asked) asked = requestAnimationFrame(next);
    }
  };
}
