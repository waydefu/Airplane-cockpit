// SPDX-License-Identifier: GPL-2.0-only
// A set of thin panes in front of dark glass of the model that share one canvas: one mesh, one texture, one draw call.
import * as THREE from "three";
import {paneArrays} from "./glass-logic.mjs";

/** name: what the picker calls it. panes, sheet [w, h]: see paneArrays() in glass-logic.mjs. */
export function createGlass({name, panes, sheet, anisotropy = 4}) {
  const canvas = document.createElement("canvas"), geometry = new THREE.BufferGeometry(), arrays = paneArrays(panes, ...sheet);
  for (const [key, size] of [["position", 3], ["normal", 3], ["uv", 2]]) geometry.setAttribute(key, new THREE.BufferAttribute(arrays[key], size));
  geometry.setAttribute("aSfRim", new THREE.BufferAttribute(arrays.rim, 4)); // read by materials.mjs
  geometry.setIndex(arrays.index);
  const material = new THREE.MeshBasicMaterial({toneMapped: false}), mesh = new THREE.Mesh(geometry, material);
  mesh.name = mesh.userData.sourceName = name;
  mesh.matrixAutoUpdate = false;
  let texture = null;
  return {
    mesh, canvas,
    get context() { return canvas.getContext("2d", {alpha: false}); },
    /** Sets the pixels of the canvas; what was on it is gone. */
    resize(width, height) {
      if (texture && canvas.width === width && canvas.height === height) return;
      canvas.width = width; canvas.height = height;
      texture?.dispose(); // the size of a texture on the GPU cannot change
      texture = new THREE.CanvasTexture(canvas);
      texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = anisotropy;
      material.map = texture;
    },
    /** Call after painting. */
    painted() { texture.needsUpdate = true; },
    get bytes() { return Math.ceil(canvas.width * canvas.height * 4 * 4 / 3); },
    dispose() { texture?.dispose(); material.dispose(); geometry.dispose(); canvas.width = canvas.height = 0; }
  };
}
