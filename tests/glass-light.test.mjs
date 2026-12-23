// SPDX-License-Identifier: GPL-2.0-only
// The look of everything shown on glass: calm colours that can be read by day and after dark, and the light on the glass.
import test from "node:test";
import assert from "node:assert/strict";
import {COLORS as C, LINES, createPen, textWidth} from "../src/displays-pen-logic.mjs";
import {SCREEN, SCREEN_FRAGMENT_MAIN, SCREEN_LIMIT, screenRim} from "../src/glass-light-logic.mjs";
import {computeLight} from "../src/materials-logic.mjs";
import {interiorLight} from "../src/environment-logic.mjs";
import {paneArrays} from "../src/glass-logic.mjs";
import {drawingCanvas} from "./canvas-kit.mjs";

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const luminance = hex => rgb(hex).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
const LETTERS = ["white", "green", "cyan", "amber", "red", "yellow", "magenta", "dim", "scale", "segment", "clock"];

test("no colour on glass is a pure screen colour, and none is full white or empty black", () => {
  for (const [name, hex] of Object.entries(C)) {
    const top = Math.max(...rgb(hex)), purity = 1 - Math.min(...rgb(hex)) / top;
    assert.ok(top < .93 && top > .015, name);
    if (top > .3) assert.ok(purity <= .76, name + " has a purity of " + purity.toFixed(2));
  }
});
test("what is written on glass keeps 4.5 to 1 by day and after dark, and stays readable in the strongest reflection", () => {
  const background = luminance(C.bg);
  for (const name of LETTERS) {
    const y = luminance(C[name]);
    assert.ok((y + .05) / (background + .05) >= 4.5, name);
    assert.ok((y * (1 - SCREEN.dim * y) + .05) / (background + .05) >= 4.5, name + " at night");
    // Red is used for large bold flags only, for which 3 to 1 is enough.
    assert.ok((y + SCREEN_LIMIT + .05) / (background + SCREEN_LIMIT + .05) >= (name === "red" ? 4 : 4.5), name + " in a reflection");
  }
});
test("displays are bright by day and turned down after dark, half way at dusk", () => {
  const dim = hours => { const l = interiorLight(hours); return computeLight({...l, skyColor: l.ambientColor, skyIntensity: l.ambientIntensity, night: l.isNight}).dim; };
  assert.equal(dim(12), 0);
  assert.ok(dim(18.6) > .1 && dim(18.6) < .3, String(dim(18.6)));
  assert.ok(dim(21) > .4 && dim(21) <= SCREEN.dim);
  assert.match(SCREEN_FRAGMENT_MAIN, /uSfDim/);
});
test("the more a line matters the stronger it is", () => {
  const order = ["tick", "frame", "scale", "symbol", "arc", "reference", "needle"].map(name => LINES[name]);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(new Set(order).size, order.length);
});
test("figures behind the decimal point are smaller and stand on the same line; the width is known", () => {
  const extent = text => {
    const c = drawingCanvas(); createPen(c).text(text, 0, 50, 60, C.green);
    const points = c.drawn[0].points, xs = points.map(p => p[0]), last = points.filter(p => p[0] > textWidth(text, 60) - 30);
    return {right: Math.max(...xs), foot: Math.max(...last.map(p => p[1])), top: Math.min(...last.map(p => p[1]))};
  };
  const whole = extent("758"), decimal = extent("75.8");
  assert.ok(Math.abs(whole.foot - decimal.foot) < .1);
  assert.ok(decimal.top - whole.top > 8 && decimal.top - whole.top < 14);
  for (const text of ["758", "75.8", "102.8"]) assert.ok(Math.abs(extent(text).right - textWidth(text, 60)) < .1, text);
});
test("every corner of a screen knows how far it is from the edges, in millimetres", () => {
  // 200 x 100 mm, leaning back, with only a part of the picture on it.
  const corner = (u, v) => [-.5 + v * .06, .3 - v * .08, .1 - u * .2], places = [[0, 0], [1, 0], [1, 1], [0, 1], [.5, .5]];
  const rim = screenRim(places.flatMap(([u, v]) => corner(u, v)), places.flatMap(([u, v]) => [.1 + u * .8, .2 + v * .7]));
  const near = (i, wanted) => wanted.forEach((mm, k) => assert.ok(Math.abs(rim[i * 4 + k] - mm) < .01, i + " " + [...rim.slice(i * 4, i * 4 + 4)]));
  near(0, [0, 0, 200, 100]); near(2, [200, 100, 0, 0]); near(4, [100, 50, 100, 50]);
  assert.equal(screenRim([0, 0, 0, 1, 0, 0, 2, 0, 0], [0, 0, .5, 0, 1, 0]), null, "a line is no screen");
  const pane = paneArrays([{corners: [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], cell: {x: 8, y: 8, w: 200, h: 100}}], 512, 512).rim;
  assert.deepEqual([...pane].map(Math.round), [...rim.slice(0, 16)].map(Math.round));
});
