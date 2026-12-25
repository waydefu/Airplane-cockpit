// SPDX-License-Identifier: GPL-2.0-only
// The lamps of the airport as points of light, and the same lamps once more as the wet ground mirrors them. How they look: POINT_VS and POINT_FS.
import * as THREE from "three";
import {POINT_VS, POINT_FS} from "./environment-shaders.mjs";

/** lamps: {position, color, info} of all of them, see joinLamps() in pavement-place-logic.mjs. uniforms: `extra` of environment.mjs. put, keep: how it adds something to its scene and remembers what to dispose of. */
export function createAirportLamps({position, color, info}, {uPix, uOn, uTime, uHaze, uOutside, uToShip}, {put, keep}) {
  const geometry = keep(new THREE.BufferGeometry());
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 4, true));
  geometry.setAttribute("info", new THREE.BufferAttribute(info, 3));
  const draw = (mirrored, name) => {
    const material = keep(new THREE.ShaderMaterial({vertexShader: POINT_VS, fragmentShader: POINT_FS,
      uniforms: {uPix, uOn, uTime, uHaze, uOutside, uToShip, uMirrored: {value: mirrored}},
      blending: THREE.AdditiveBlending, transparent: true, depthWrite: false}));
    const points = put(new THREE.Points(geometry, material), 4, name);
    points.frustumCulled = false; points.visible = false;
    return points;
  };
  const wetPoints = draw(1, "lamps-wet"), points = draw(0, "lamps");
  return {points, wetPoints};
}
