// SPDX-License-Identifier: GPL-2.0-only
// Small symbols in front of the rows of a tablet page, drawn with the pen around a middle point; none is wider than 44.
// Two of them carry a value: how much of the sky is covered fills a circle, as on weather charts, and the arrow flies with the
// wind, north up. Own drawings. No three.js, no DOM.
//
// mark: {kind: "wind", from: degrees} | {kind: "cover", eighths: 0-8} | {kind: "fog" | "sight" | "temperature" | "pressure" | "runway"}
const FULL = Math.PI * 2, R = 20;

const DRAW = {
  wind(p, x, y, color, {from}) {
    const a = from * Math.PI / 180, [dx, dy] = [-Math.sin(a), Math.cos(a)], at = (along, side) => [x + dx * along - dy * side, y + dy * along + dx * side];
    p.line(color, 4, ...at(-R, 0), ...at(R - 4, 0));
    p.poly([...at(R + 2, 0), ...at(R - 15, 10), ...at(R - 15, -10)], color);
  },
  cover(p, x, y, color, {eighths}) {
    const {c} = p;
    if (eighths) {
      c.fillStyle = color; c.beginPath(); c.moveTo(x, y);
      c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + eighths / 8 * FULL); c.closePath(); c.fill();
    }
    p.arc(x, y, R, 0, FULL, color, 3.5);
  },
  fog(p, x, y, color) {
    for (const [dy, from, to] of [[-13, -14, 20], [0, -20, 14], [13, -14, 20]]) p.line(color, 4.5, x + from, y + dy, x + to, y + dy);
  },
  sight(p, x, y, color) { // an eye
    p.line(color, 3.5, x - 22, y, x - 12, y - 10, x, y - 14, x + 12, y - 10, x + 22, y, x + 12, y + 10, x, y + 14, x - 12, y + 10, x - 22, y);
    p.arc(x, y, 5, 0, FULL, color, 5);
  },
  temperature(p, x, y, color) {
    p.line(color, 3.5, x - 6, y + 6, x - 6, y - 16, x, y - 21, x + 6, y - 16, x + 6, y + 6);
    p.arc(x, y + 13, 9, -.8, Math.PI + .8, color, 3.5);
    p.line(color, 5, x, y - 8, x, y + 13);
  },
  pressure(p, x, y, color) { // a round gauge
    p.arc(x, y, R, 0, FULL, color, 3.5);
    p.line(color, 4, x, y, x + 9, y - 10);
    for (const a of [-2.6, -1.57, -.54]) p.line(color, 3, x + Math.cos(a) * 13, y + Math.sin(a) * 13, x + Math.cos(a) * 17, y + Math.sin(a) * 17);
  },
  runway(p, x, y, color) { // seen from the approach
    p.line(color, 3.5, x - 18, y + 20, x - 6, y - 20, x + 6, y - 20, x + 18, y + 20, x - 18, y + 20);
    p.line(color, 3.5, x, y + 13, x, y + 4); p.line(color, 3, x, y - 4, x, y - 11);
  }
};
export const MARKS = Object.freeze(Object.keys(DRAW));
export function paintMark(p, mark, x, y, color) { DRAW[mark.kind](p, x, y, color, mark); }
