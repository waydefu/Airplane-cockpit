// SPDX-License-Identifier: GPL-2.0-only
// Puts a mesh of the ground equipment into a .glb file, in the few bytes per vertex that the page reads. All of them use material 0.
export const RANGE = 8.5; // metres from the origin of a part
const POSITION_STEP = RANGE / 32767,
  linear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
  byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));

/** joint: three numbers for each vertex; propsFrom: from this vertex on the fourth one is 1. extras: kept with the mesh. */
export function addMesh(glb, name, {position, normal, uv, color, surface, open, joint, index}, extras, propsFrom = Infinity) {
  const {gltf} = glb,
    count = position.length / 3,
    P = new Int16Array(count * 4),
    N = new Int8Array(count * 4),
    T = new Uint16Array(count * 2),
    C = new Uint8Array(count * 4),
    S = new Uint8Array(count * 4),
    J = joint && new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const p = Math.round(position[i * 3 + k] / POSITION_STEP);
      if (Math.abs(p) > 32767) throw new Error(name + ": a point lies outside ±" + RANGE + " m");
      P[i * 4 + k] = p;
      N[i * 4 + k] = Math.round(normal[i * 3 + k] * 127);
      C[i * 4 + k] = byte(linear(color[i * 3 + k]));
    }
    T[i * 2] = Math.round(uv[i * 2] * 65535);
    T[i * 2 + 1] = Math.round(uv[i * 2 + 1] * 65535);
    S[i * 4] = byte(surface[i * 3]);
    S[i * 4 + 1] = byte(surface[i * 3 + 1]);
    S[i * 4 + 2] = surface[i * 3 + 2];
    S[i * 4 + 3] = byte(open[i]);
    if (J) {
      J[i * 4] = joint[i * 3];
      J[i * 4 + 1] = joint[i * 3 + 1];
      J[i * 4 + 2] = byte(joint[i * 3 + 2]);
      J[i * 4 + 3] = i >= propsFrom ? 1 : 0;
    }
  }
  C.forEach((_, i) => {
    if (i % 4 === 3) C[i] = 255;
  });
  const attributes = {
    POSITION: glb.accessor(P, 4, {normalized: true}),
    NORMAL: glb.accessor(N, 4, {normalized: true}),
    TEXCOORD_0: glb.accessor(T, 2, {normalized: true}),
    COLOR_0: glb.accessor(C, 4, {normalized: true}),
    _SURFACE: glb.accessor(S, 4, {normalized: true})
  };
  if (J) attributes._JOINT = glb.accessor(J, 4);
  gltf.meshes.push({
    name,
    primitives: [
      {attributes, indices: glb.accessor(count > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1, {index: true}), material: 0}
    ]
  });
  glb.node({name, mesh: gltf.meshes.length - 1, extras});
  return {triangles: index.length / 3, vertices: count};
}
