// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the airport as points of light, the same lamps once more as the wet ground mirrors them, and those of cars. How they look: POINT_VS and POINT_FS.
import * as THREE from "three";
import {createRoadLamps} from "./road-lamps.mjs";
import {POINT_VS, POINT_FS} from "./environment-shaders.mjs";

/** lamps: {position, color, info} of all of them, see joinLamps() in pavement-place-logic.mjs. places: where the vehicles are. uniforms: `extra` of environment.mjs. put, keep: how it adds something to its scene and remembers what to dispose of. */
export function createAirportLamps({position, color, info}, places, uniforms, {put, keep}) {
  const {uPix, uOn, uDark, uTime, uHaze, uOutside, uToShip} = uniforms, geometry = keep(new THREE.BufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 4, true));
  geometry.setAttribute("info", new THREE.BufferAttribute(info, 3));
  const draw = (mirrored, name) => {
    const material = keep(new THREE.ShaderMaterial({vertexShader: POINT_VS, fragmentShader: POINT_FS,
      uniforms: {uPix, uOn, uDark, uTime, uHaze, uOutside, uToShip, uMirrored: {value: mirrored}},
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}));
    const points = put(new THREE.Points(geometry, material), 4, name);
    points.frustumCulled = false; points.visible = false;
    return points;
  };
  const wetPoints = draw(1, "lamps-wet"), points = draw(0, "lamps");
  const road = createRoadLamps({position, color, info}, places, uniforms, {put, keep});
  return {
    /** Where the lamps are, for whoever moves some of them. */
    positions: geometry.attributes.position,
    /** Call after each picture, with the time of the scene and whether things may move by themselves. */
    drawn: road.drawn,
    /** seen: whether clouds or fog hide nothing of them. wet: whether the ground mirrors. on: how far the lamps are switched on. cars: whether cars have lamps, not at the cheapest quality. */
    show(seen, wet, on, cars) {
      points.visible = seen; wetPoints.visible = seen && wet && on > .05; road.points.visible = cars && seen && on > .02;
    }
  };
}
