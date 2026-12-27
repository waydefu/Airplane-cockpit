// SPDX-License-Identifier: GPL-2.0-only
// What "three" means on this page: the core of three.js from public/vendor, and the part that draws from library-hosts.mjs.
// An import cannot try a second address, so that part is fetched and imported beforehand and only handed on here. Waiting
// for it here, with a top-level await, is not reliable in every Safari.
import {renderer} from "./library-hosts.mjs";
export * from "three/core";
export const {PMREMGenerator,ShaderChunk,ShaderLib,UniformsLib,WebGLCubeRenderTarget,WebGLRenderer,WebGLUtils}=renderer;
