// SPDX-License-Identifier: GPL-2.0-only
// Fetches parts of the program before they are imported. A browser remembers a failed import for as long as the page
// lives, so nothing is imported until every file of the part has arrived and lies in the browser's cache.
import {fetchBytes} from "./download.mjs";
import {outsideFiles,importRenderer} from "./library-hosts.mjs";

const modules=text=>Object.freeze(text.trim().split(/\s+/).map(name=>name+".mjs"));
/**
 * What each part needs beyond the page itself; the outside views, the departure and depart, for developers, also build on the cockpit,
 * chatter on radio, the walk-round only on the page. The first one is imported.
 * tests/code.test.mjs compares these lists with the source.
 */
export const PARTS=Object.freeze({
  cockpit:modules(`viewer viewer-benchmark viewer-camera viewer-light viewer-outside viewer-surfaces viewer-backdrop cockpit-model small-pictures textures ktx2-logic model-pack-logic look
    gpu-only picture-levels picture-levels-logic outlook-logic ambient-logic viewer-pose ship-light-logic sun-turn-logic
    pointer gesture-logic aim-logic markers interaction displays displays-logic displays-ewd-logic displays-pen-logic displays-sd-logic displays-sd-aircraft-logic
    displays-sd-engine-logic displays-sd-power-logic performance feedback feedback-logic materials materials-logic
    sun-lid-logic glass glass-logic glass-light-logic viewer-screens screens-logic screen-isis-logic screen-clock-logic screen-battery-logic screen-unbuilt-logic
    panel-names-logic tablet-logic tablet-kit-logic tablet-ground-logic tablet-briefing-logic tablet-departure-logic
    tablet-about-logic tablet-flight-logic flight-plan-logic tablet-weather-logic tablet-marks-logic weather-logic
    environment environment-ground environment-outside environment-shaders environment-shapes
    painted-lines-logic rubber-logic noise-logic depth-steps rain glass-drops-logic sky sky-shaders sky-shapes draw-runs draw-runs-logic stand-logic region-logic ground-height-logic pavement-place-logic
    airport-lamps road-lamps road-lamps-logic marshaller-logic person-pose-logic ground-grain ground-grain-logic grass grass-logic ground-wet outside-shine-logic wand-lamps-logic
    land land-mesh-logic land-shaders land-store land-tiles-logic land-pack-logic land-code-logic land-surface-logic land-detail-logic
    airport-fence-logic`),
  outside:modules(`outside access-parts service-parts outside-material outside-shadow aircraft aircraft-fit aircraft-gear aircraft-linkage-logic aircraft-moves-logic
    aircraft-equipment aircraft-lamps aircraft-lights aircraft-logic aircraft-names aircraft-stars-logic cabin-windows cabin-windows-logic cockpit-glass cockpit-glass-logic environment-mirror
    aircraft-parts ground ground-cables ground-crew-logic ground-layout ground-lines ground-people
    ground-pick passengers passenger-body passenger-logic ground-shown-logic ground-stars ground-tug ground-vehicles tug-people-logic
    bag-work-logic duty-logic ground-assemble ground-duties-logic ground-ease-logic ground-glow ground-lamps-logic ground-tools ground-tools-logic haze haze-logic
    outside-contact outside-contact-logic outside-rivets-logic outside-shine lamp-stars lamp-stars-logic lamp-sight-logic lamp-sight-data`),
  sound:modules("audio audio-samples audio-items audio-prepare audio-texture audio-beds audio-synth audio-mixer mix-logic loudness-logic audio-moving-logic"),
  radio:modules("radio atc crew-calls crew-talk-logic tower tower-calls tower-logic handover-logic weather-logic flight-plan-logic speech-player speech-logic"),
  chatter:modules("chatter chatter-logic chatter-scripts chatter-radio chatter-cabin"),
  departure:modules("departure-bar departure-view-logic handover-logic taxi-view-logic taxi-panel taxi-map pavement tug tug-model"),
  walk:modules("walk walk-logic tablet-offer"),
  begin:modules("begin-state-logic"),
  depart:modules("depart depart-script-logic")
});
const ENTRY={cockpit:()=>import("./viewer.mjs"),outside:()=>import("./outside.mjs"),sound:()=>import("./audio.mjs"),radio:()=>import("./radio.mjs"),
  chatter:()=>import("./chatter.mjs"),departure:()=>import("./departure-bar.mjs"),walk:()=>import("./walk.mjs"),begin:()=>import("./begin-state-logic.mjs"),
  depart:()=>import("./depart.mjs")};
// What the loaders of three.js import, in public/vendor. library-hosts.mjs has the files that come from elsewhere.
export const LIBRARY=["loaders/GLTFLoader.js","loaders/KTX2Loader.js","libs/meshopt_decoder.module.js","utils/BufferGeometryUtils.js","utils/SkeletonUtils.js",
  "utils/WorkerPool.js","libs/ktx-parse.module.js","libs/zstddec.module.js","math/ColorSpaces.js","controls/OrbitControls.js"];
// Lists the part asks for first. Fetched along with the code they cost no extra round trip.
const LISTS={cockpit:["a320/cockpit.opt.json","a320/cockpit.surface.json","a320/surface-detail.json","rcss/manifest.json","sky/sky.json"],
  outside:["aircraft/aircraft.json","ground/ground.json"]};

const named=names=>names.map(name=>({url:import.meta.resolve(name)}));
/** What a part needs of three.js. The departure may be wanted before the cockpit is there, and also without a 3D picture. */
const LIBRARY_FOR={cockpit:()=>[...named(["three","three/core",...LIBRARY.map(f=>"three/addons/"+f)]),...outsideFiles()],
  departure:()=>named(["three","three/core","three/addons/utils/BufferGeometryUtils.js"])};
/** Resolves when all files are in the browser's cache. fresh: replace what is there, because it could not be used. */
async function fetchCode({files,lists,fresh,onProgress}){
  let done=0;onProgress(0,files.length);
  const abort=new AbortController(),options={signal:abort.signal,cache:fresh?"reload":"default"};
  // Only a head start: whoever needs a list reads it again, and knows what to do without it.
  const ahead=Promise.allSettled(lists.map(f=>fetchBytes(new URL("../public/assets/"+f,import.meta.url).href,options)));
  try{
    await Promise.all(files.map(async({url,...about})=>{await fetchBytes(url,{...options,...about});if(!abort.signal.aborted)onProgress(++done,files.length);}));
    if(fresh)await ahead; // else an old list could still be read from the cache
  }catch(error){abort.abort();throw error;}
}
const imported=new Map();
/**
 * Fetches and imports a part of the program: one of PARTS. An error with needsNewPage set is lasting: the files are
 * there, but this page would only ever see the same failure again.
 * What has been imported once stays: a 3D view that is built again needs no connection for it.
 */
export async function importCode(part,{fresh=false,onProgress=()=>{}}={}){
  if(imported.has(part))return imported.get(part);
  let files;
  // resolve(): the import map gives some modules another address. A page from before a release has a map that lacks our names.
  try{files=[...LIBRARY_FOR[part]?.()||[],...named(PARTS[part].map(f=>"./"+f))];}
  catch{throw Object.assign(new Error("程式的版本不一致"),{needsNewPage:true,damaged:true});}
  await fetchCode({files,lists:LISTS[part]||[],fresh,onProgress});
  try{if(part==="cockpit")await importRenderer();imported.set(part,await ENTRY[part]());return imported.get(part);}
  catch(error){throw Object.assign(new Error("程式無法啟動（"+error.message+"）"),{needsNewPage:true});}
}
