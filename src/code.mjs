// SPDX-License-Identifier: GPL-2.0-only
// Fetches the program files of the 3D cockpit before they are imported. A browser remembers a failed import for as long
// as the page lives, so nothing is imported until every file has arrived and lies in the browser's cache.
import {fetchBytes} from "./download.mjs";

// Everything viewer.mjs imports, directly or not; tests/code.test.mjs compares this list with the source.
export const COCKPIT=["viewer","cockpit-model","small-pictures","textures","ktx2-logic","views","look","look-logic","interaction","displays","displays-logic",
  "performance","feedback","feedback-logic","materials","materials-logic","environment","environment-logic"].map(name=>name+".mjs");
// three.js and what its loaders import, in the version pinned by the import map of index.html. The map also points
// three.core.js, which the small build of three.js asks for by that name, to its small build.
const LIBRARY=["loaders/GLTFLoader.js","loaders/KTX2Loader.js","libs/meshopt_decoder.module.js","utils/BufferGeometryUtils.js","utils/SkeletonUtils.js",
  "utils/WorkerPool.js","libs/ktx-parse.module.js","libs/zstddec.module.js","math/ColorSpaces.js","libs/basis/basis_transcoder.js","libs/basis/basis_transcoder.wasm"];
// The decoder runs in a worker that says nothing when it is damaged, so it is compared with its checksum.
export const SHA256_FOR="0.186.1"; // the version of three.js these belong to
const SHA256={"libs/basis/basis_transcoder.js":"8478b5b6d6b74e7d3082b89f6417321d8d1dc0307f2b30d4484bb11b441696a1",
  "libs/basis/basis_transcoder.wasm":"6cf17dc889352c42e9acf8897107978d127005fe3386c36a0e3845e27967630a"};
// Lists the cockpit asks for first. Fetched along with the code they cost no extra round trip.
const LISTS=["a320/cockpit.opt.json","a320/cockpit.surface.json","a320/surface-detail.json","rcss/manifest.json"];

function cockpitFiles(){
  const three=import.meta.resolve("three"),addons=import.meta.resolve("three/addons/");
  return [{url:three},{url:import.meta.resolve(new URL("three.core.js",three).href)},...LIBRARY.map(f=>({url:addons+f,sha256:SHA256[f]})),
    ...COCKPIT.map(f=>({url:new URL("./"+f,import.meta.url).href}))];
}
/** Resolves when all files are in the browser's cache. fresh: replace what is there, because it could not be used. */
export async function fetchCode({files=cockpitFiles(),lists=LISTS,fresh=false,onProgress=()=>{}}={}){
  let done=0;onProgress(0,files.length);
  const abort=new AbortController(),options={signal:abort.signal,cache:fresh?"reload":"default"};
  // Only a head start: whoever needs a list reads it again, and knows what to do without it.
  const ahead=Promise.allSettled(lists.map(f=>fetchBytes(new URL("../public/assets/"+f,import.meta.url).href,options)));
  try{
    await Promise.all(files.map(async({url,sha256})=>{await fetchBytes(url,{...options,sha256});if(!abort.signal.aborted)onProgress(++done,files.length);}));
    if(fresh)await ahead; // else an old list could still be read from the cache
  }catch(error){abort.abort();throw error;}
}
/** For the smaller optional modules without further imports of their own. */
export async function importModule(file){
  const url=new URL("./"+file,import.meta.url).href;
  await fetchCode({files:[{url}],lists:[]});
  return import(url);
}
