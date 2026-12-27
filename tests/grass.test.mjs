// SPDX-License-Identifier: GPL-2.0-only
// The mown grass of the airfield (src/grass.mjs): one calculated pattern without a seam that averages to nothing, asked for with the same place
// by the pavement and by the real ground, so that no line shows between them.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {TURF_ON} from "../src/grass.mjs";
import {SLOPE} from "../src/pavement-logic.mjs";
import {STAND} from "../src/environment-logic.mjs";
import {TURF, turfPattern} from "../src/grass-logic.mjs";
import {fromScene} from "../src/scene-frame-logic.mjs";
import {placeStand} from "../src/stand-logic.mjs";

const read = name => readFileSync(new URL("../src/" + name, import.meta.url), "utf8");
const random = q => () => (q = q * 16807 % 2147483647) / 2147483647, {size} = TURF, data = turfPattern(random(41));
const layer = c => Array.from({length: size * size}, (_, i) => data[4 * i + c]);

test("the pattern averages to nothing, in every quarter as well, so that no patch of it shines out far away", () => {
  for (let c = 0; c < 4; c++) {
    const all = layer(c), mean = all.reduce((a, b) => a + b) / all.length;
    assert.ok(Math.abs(mean - 128) < 1, `layer ${c}: ${mean}`);
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      let sum = 0;
      for (let y = 0; y < size / 2; y++) for (let x = 0; x < size / 2; x++) sum += all[(y + v * size / 2) * size + x + u * size / 2];
      assert.ok(Math.abs(sum / (size * size / 4) - 128) < 14, `layer ${c}, quarter ${u} ${v}`);
    }
  }
});
test("it repeats without a seam, and blades can be told apart", () => {
  for (let c = 0; c < 4; c++) {
    const all = layer(c), step = (x, y) => Math.abs(all[y * size + x] - all[y * size + (x + 1) % size]);
    const over = x => {let sum = 0; for (let y = 0; y < size; y++) sum += step(x, y); return sum / size;};
    let usual = 0; for (let x = 0; x < size - 1; x++) usual += over(x) / (size - 1);
    assert.ok(over(size - 1) < usual * 1.4 + 1, `a seam in layer ${c}: ${over(size - 1)}, elsewhere ${usual}`);
  }
  const bright = layer(0), mean = 128, spread = Math.sqrt(bright.reduce((s, v) => s + (v - mean) ** 2, 0) / bright.length);
  assert.ok(spread > 18 && spread < 60, "contrast " + spread);
});
test("pavement and real ground ask with the same place: metres along and across the runway", () => {
  // What land-shaders.mjs does with uField, uFieldAxis and uRunway, for some places of the scene.
  const {field} = placeStand(JSON.parse(readFileSync(new URL("../public/scenery/taiwan/index.json", import.meta.url)))), [ax, az] = field.axis;
  for (const [x, z] of [[0, 0], [100, 40], [-300, 220], [900, -60]]) {
    const q = [x - field.x, z - field.z], land = [q[0] * ax + q[1] * az + field.runway[1], q[1] * ax - q[0] * az - field.runway[0]], [u, v] = fromScene(x, z, [0, 0]);
    assert.ok(Math.hypot(land[0] - u, land[1] - v) < 1.5, `${x}, ${z}: ${land} and ${[u, v]}`);
  }
  assert.ok(STAND.runwayLength > 2000);
  assert.match(read("land-shaders.mjs"), /vec2 at_=q\+vec2\(uRunway\.y,-uRunway\.x\);[^]*turf\(at_,qx,qy/); assert.match(read("pavement.mjs"), /turf\(vAt,ax,ay,runwayWay\(d\.xz\)/);
});
test("and they get the same colour: nothing but the place, the eye and the worn rim goes into it, and that has ended where the strip does", () => {
  const land = read("land-shaders.mjs"), pavement = read("pavement.mjs");
  assert.match(TURF_ON, /vec3 turf\(vec2 at,vec2 ax,vec2 ay,vec2 way,float high,float rim\)/);
  assert.match(land, /-vRel\.y,0\.\),mown\)/, "the land has no rim");
  const [, from, to] = pavement.match(/-d\.y,1\.-smoothstep\(([.\d]+),([.\d]+),drop\)\)/); assert.ok(+from < +to && +to < SLOPE.drop, "no rim is left where the strip ends");
  // Around it no other colour of the ground may shine through, least of all the grey that a satellite sees beside a taxiway.
  assert.match(land, /float mown=lawn\*rest;/); assert.match(land, /float lawn=town<1\.\?\(1\.-town\)\*lawnAt\(at_\):0\.;/);
  assert.match(land, /n=normalize\(mix\(n,vec3\(0\.,1\.,0\.\),lawn\)\);sky=mix\(sky,1\.,lawn\);/, "level, as the strip is");
  const wet = land.match(/a\*=1\.-([.\d]+)\*uWet/)[1]; assert.match(pavement, new RegExp(`mix\\(\\${wet},[.\\d]+,paved\\)\\*uWet`), "as dark in the rain"); // tests/browser-land.mjs measures both sides in pictures
});
test("at the cheapest quality, and far away, nothing of the pattern is read", () => {
  const text = read("grass.mjs"), inside = text.slice(text.indexOf("if(near>0.){"), text.indexOf("// Mown in lanes"));
  assert.equal(text.split("(uTurf,").length, 3); assert.equal(inside.split("textureLod(uTurf,").length, 3); // two looks, with the size chosen here
  assert.match(text, /near=uFine>\.5\?/);
});
