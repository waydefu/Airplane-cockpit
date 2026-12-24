// SPDX-License-Identifier: GPL-2.0-only
// Large meshes of the scenery that draw only what the camera can see, in as few draws as possible: see draw-runs-logic.mjs.
import * as THREE from "three";
import {cutPieces, gather, visibleRuns} from "./draw-runs-logic.mjs";

/** The six planes of what a camera sees, reused. look() tells whether anything has changed since the last time. */
export function createSight() {
  const frustum = new THREE.Frustum(), seen = new THREE.Matrix4(), last = new THREE.Matrix4().set(...Array(16).fill(NaN)), planes = new Float64Array(24);
  return {
    planes,
    look(camera) {
      camera.updateMatrixWorld();
      seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (seen.equals(last)) return false;
      last.copy(seen);
      frustum.setFromProjectionMatrix(seen, camera.coordinateSystem);
      frustum.planes.forEach(({normal, constant}, i) => planes.set([normal.x, normal.y, normal.z, constant], i * 4));
      return true;
    }
  };
}

/**
 * geometry: with an index; start, count: the part of it that is meant. put(mesh, number): takes each mesh into the
 * scene. cell: see gather(), 0 keeps the order of the index. size: triangles in a piece. most, spare: see visibleRuns().
 * low: aircraft and buildings, left out while only what is higher can be in the picture; the ground shows between panels.
 * Everything is drawn until aim() is called.
 */
export function createRuns({geometry, material, start = 0, count = geometry.index.count, cell = 0, size = 64, most = 1, spare = 4000, low = false, put}) {
  if (cell) gather(geometry.attributes.position.array, geometry.index.array, start, count, cell);
  const pieces = cutPieces(geometry.attributes.position.array, geometry.index.array, start, count, size);
  let shown = true, runs = [[start, count]];
  const meshes = Array.from({length: most}, (_, i) => {
    const part = new THREE.BufferGeometry();
    for (const name in geometry.attributes) part.setAttribute(name, geometry.attributes[name]);
    part.setIndex(geometry.index);
    const mesh = new THREE.Mesh(part, material);
    mesh.frustumCulled = false; // aim() knows better
    put(mesh, i);
    return mesh;
  });
  function lay() {
    meshes.forEach((mesh, i) => {
      mesh.visible = shown && i < runs.length;
      if (i < runs.length) mesh.geometry.setDrawRange(...runs[i]);
    });
  }
  lay();
  return {
    meshes,
    /** planes: see createSight(). outlook: see outlook-logic.mjs, or null. */
    aim(planes, outlook = null) { runs = visibleRuns(pieces, planes, {most, spare, reaches: low && outlook ? outlook.reaches : null}); lay(); },
    /** Hides or shows the whole. */
    show(on) { shown = on; lay(); }
  };
}
