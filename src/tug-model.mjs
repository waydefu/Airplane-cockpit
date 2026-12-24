// SPDX-License-Identifier: GPL-2.0-only
// The shape of the tractor and its tow bar: own simple forms after the sizes in tug-drive-logic.mjs, made in the page, so nothing
// is downloaded for them. Yellow body with a dark grey band, an invented company and the number 07: decided by the maintainer.
// +x is the end with the cab, y the height above the apron. Colours are linear; `surface` as in outside-material.mjs.
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {TUG} from "./tug-drive-logic.mjs";

const YELLOW = [.85, .39, .012], GREY = [.055, .06, .066], DARK = [.018, .019, .021], GLASS = [.012, .017, .021], STEEL = [.3, .31, .32], RED = [.4, .012, .008],
  RUBBER = [.01, .01, .011], WHITE = [.8, .8, .78];
const LAMP = {none: 0, head: 1, tail: 2, beacon: 3};
/** Places on the picture with the letters: [left, right, bottom, top]. The rest of it is white. */
const PLAIN = [.02, .02, .02, .02], NAME = [0, .75, .5, 1], NUMBER = [.76, 1, .5, 1];

function dress(geometry, colour, {rough = .45, metal = 0, lamp = LAMP.none, open = 1, letters = PLAIN} = {}) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, count = g.attributes.position.count, colours = new Float32Array(count * 3), surface = new Uint8Array(count * 4);
  const uv = g.attributes.uv;
  for (let i = 0; i < count; i++) {
    colours.set(colour, i * 3);
    // Less light of the sky gets below the body.
    surface.set([rough * 255, metal * 255, lamp, open * (g.attributes.position.getY(i) < .42 ? .5 : 1) * 255], i * 4);
    const [left, right, bottom, top] = letters;
    uv.setXY(i, left + (right - left) * (letters === PLAIN ? 0 : uv.getX(i)), bottom + (top - bottom) * (letters === PLAIN ? 0 : uv.getY(i)));
  }
  g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  g.setAttribute("surface", new THREE.BufferAttribute(surface, 4, true));
  return g;
}
const box = ([x0, x1], [y0, y1], [z0, z1], colour, more) => dress(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), colour, more);
/** An outline seen from the side, [x, y], as wide as from -half to half, with a small round edge. */
function prism(outline, half, colour, more) {
  const edge = .035, shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, {depth: 2 * (half - edge), bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2});
  return dress(g.translate(0, 0, edge - half), colour, more);
}
function rod([x0, y0, z0], [x1, y1, z1], radius, colour, more) {
  const from = new THREE.Vector3(x0, y0, z0), along = new THREE.Vector3(x1, y1, z1).sub(from);
  const g = new THREE.CylinderGeometry(radius, radius, along.length(), 12);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize())).translate(...from.addScaledVector(along, .5).toArray());
  return dress(g, colour, more);
}
/** A flat sign upright at the side; side: 1 or -1. */
function sign(x, y, [width, height], z, side, colour, letters) {
  const g = new THREE.PlaneGeometry(width, height);
  if (side < 0) g.rotateY(Math.PI);
  return dress(g.translate(x, y, z * side), colour, {letters});
}
function join(parts) {
  const all = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return all;
}

export function tractorBody() {
  const L = TUG.length / 2, W = TUG.width / 2, H = TUG.height, sides = [1, -1], cabIn = W - .1;
  const parts = [
    prism([[-L + .06, .3], [L - .06, .3], [L, .4], [L, .86], [L - .08, 1], [-L + .1, 1], [-L, .9], [-L, .4]], W, YELLOW),
    // The cab as wide as the body at the end towards the aircraft, a low deck behind it.
    prism([[.72, .98], [2.36, .98], [2.36, 1.34], [2.14, H - .1], [2.04, H - .03], [.84, H - .03], [.72, H - .14]], cabIn, YELLOW),
    prism([[2.352, 1.32], [2.372, 1.32], [2.152, H - .17], [2.132, H - .17]], cabIn - .12, GLASS, {rough: .08}),
    box([.705, .725], [1.36, H - .22], [-cabIn + .14, cabIn - .14], GLASS, {rough: .08}),
    prism([[-2.3, .98], [-.2, .98], [-.2, 1.2], [-.32, 1.27], [-2.18, 1.27], [-2.3, 1.18]], .74, YELLOW),
    box([-1.95, -.55], [1.268, 1.276], [-.5, .5], DARK, {rough: .8}),
    box([-.12, .6], [.995, 1.01], [-W + .1, W - .1], DARK, {rough: .9}),
    rod([1.0, H - .04, 0], [1.0, H + .03, 0], .08, DARK), rod([1.0, H + .03, 0], [1.0, H + .15, 0], .062, [.9, .32, .02], {rough: .2, lamp: LAMP.beacon})
  ];
  for (const s of sides) {
    const at = (from, to) => s > 0 ? [from, to] : [-to, -from];
    parts.push(
      box([-L + .02, L - .02], [.6, .74], at(W - .02, W + .006), GREY, {rough: .5}),                                   // the band
      prism([[.98, 1.36], [2.2, 1.36], [2.04, H - .18], [.98, H - .18]], .012, GLASS, {rough: .08}).translate(0, 0, s * cabIn), // side window
      box([1.52, 1.57], [1.36, H - .16], at(cabIn, cabIn + .018), YELLOW),
      sign(-1.15, .865, [1.5, .2], W + .009, s, YELLOW, NAME), sign(1.62, 1.16, [.34, .24], cabIn + .012, s, YELLOW, NUMBER),
      box([L - .02, L + .02], [.8, .92], at(.68, .92), WHITE, {rough: .15, lamp: LAMP.head}), box([-L - .02, -L + .02], [.8, .9], at(.72, .92), [.5, .01, .01], {rough: .25, lamp: LAMP.tail}));
    // Wheel houses: dark, a little outside the body, so that the wheels do not seem to cut it.
    for (const x of [TUG.wheelbase / 2, -TUG.wheelbase / 2]) {
      const arch = Array.from({length: 13}, (_, i) => [x + Math.cos(i / 12 * Math.PI) * .58, Math.max(.3, .44 + Math.sin(i / 12 * Math.PI) * .55)]);
      parts.push(prism(arch, .02, DARK, {rough: .9, open: .5}).translate(0, 0, s * (W - .012)));
    }
    // Hitch for the bar, the same at both ends.
    const end = s * TUG.hitch;
    parts.push(box(s > 0 ? [L - .1, end + .09] : [end - .09, -L + .1], [.35, .41], [-.13, .13], STEEL, {metal: .7}), box(s > 0 ? [L - .1, end + .09] : [end - .09, -L + .1], [.5, .55], [-.13, .13], STEEL, {metal: .7}),
      rod([end, .33, 0], [end, .68, 0], .028, STEEL, {metal: .8, rough: .3}), box(s > 0 ? [L - .02, L + .05] : [-L - .05, -L + .02], [.3, .56], [-W + .05, W - .05], DARK, {rough: .8}));
  }
  return join(parts);
}
/** A wheel of radius 1 around z, as wide as `width` of its radius. */
export function wheel(width = .62) {
  const tyre = new THREE.CylinderGeometry(1, 1, width, 28).rotateX(Math.PI / 2), rim = new THREE.CylinderGeometry(.58, .58, width + .03, 20).rotateX(Math.PI / 2);
  const parts = [dress(tyre, RUBBER, {rough: .92}), dress(rim, YELLOW, {rough: .5})];
  // Nuts, so that it is seen to roll.
  for (let i = 0; i < 6; i++) parts.push(dress(new THREE.CylinderGeometry(.07, .07, width + .09, 8).rotateX(Math.PI / 2).translate(Math.cos(i * Math.PI / 3) * .36, Math.sin(i * Math.PI / 3) * .36, 0), GREY));
  return join(parts);
}
/** From the axle of the nose wheels (0) to the pin; the head is a fork before the leg. */
export function towBar() {
  const pin = TUG.bar, y = .455, head = .52;
  return join([
    rod([head + .2, .42, 0], [pin - .2, y, 0], .062, RED), box([pin - .26, pin + .07], [y - .03, y + .03], [-.07, .07], STEEL, {metal: .7}),
    box([head + .06, head + .26], [.33, .51], [-.2, .2], GREY), ...[1, -1].map(s => box([head - .14, head + .1], [.35, .47], s > 0 ? [.13, .2] : [-.2, -.13], STEEL, {metal: .7})),
    ...[1, -1].map(s => rod([head + .9, .43, 0], [head + .24, .42, s * .17], .025, RED)),
    rod([pin - TUG.barWheels, .44, 0], [pin - TUG.barWheels, .58, 0], .05, GREY), box([1.6, 2.1], [.425, .515], [-.066, .066], WHITE)
  ]);
}
/** The picture with the letters, drawn with a font of the device. */
export function letters() {
  const canvas = Object.assign(document.createElement("canvas"), {width: 512, height: 256}), g = canvas.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#15181b"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "700 62px sans-serif"; g.fillText("示範地勤", 192, 66, 360);
  g.font = "700 96px sans-serif"; g.fillText("07", 450, 68, 112);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}
