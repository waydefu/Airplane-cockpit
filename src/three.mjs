// SPDX-License-Identifier: GPL-2.0-only
// What "three" means on this page: the core of three.js from public/vendor, and the part that draws, which comes from
// library-hosts.mjs. An import cannot try a second address, so that part is imported on its own and handed over here.
// Until then its names are undefined; what only builds shapes, like the lines on the pavement, does not need them.
export * from "three/core";
export let PMREMGenerator,ShaderChunk,ShaderLib,UniformsLib,WebGLCubeRenderTarget,WebGLRenderer,WebGLUtils;
export function complete(renderer){({PMREMGenerator,ShaderChunk,ShaderLib,UniformsLib,WebGLCubeRenderTarget,WebGLRenderer,WebGLUtils}=renderer);}
