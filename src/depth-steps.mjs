// SPDX-License-Identifier: GPL-2.0-only
// Which of the level things at the airport covers which. GLSL for the vertex shaders of the ground, no three.js.
/**
 * At the airport everything is level: the picture of the ground, the pavement and its paint lie in one plane, the land half a
 * metre lower. The depth buffer has to tell them apart: each is written as if it lay `level` steps lower than the one that covers it, by a
 * share of the height of the eye (2 cm in the aircraft on the ground), and in the distance by some steps of the depth
 * buffer. The errors of large triangles are smaller than both.
 */
export const under=level=>`gl_Position.z+=(${level})*(gl_Position.w*4e-6-projectionMatrix[3][2]*5e-3);`;
/**
 * Steps below the picture of the ground, which is at 0; concrete lies one deeper than asphalt. The lines of the apron lie over the
 * picture, but by so little that no wheel sinks into them; at a flat angle environment-ground.mjs adds a quarter of a point. The sea lies below all land, for a camera
 * whose range reaches as far as the land.
 */
export const DEPTH=Object.freeze({marks:"-.3",paint:"1.",asphalt:"2.",field:"5.",land:"6.",sea:"8."});
