// SPDX-License-Identifier: GPL-2.0-only
// The three files of three.js that this site does not distribute (docs/LICENSE-REVIEW.zh-TW.md): the page fetches them from
// one of two public copies of the same npm package. Whichever answers, the bytes are compared with their checksums.
import {fetchBytes} from "./download.mjs";

export const VERSION="0.186.1"; // also in the import map of index.html
const HOSTS=["https://cdn.jsdelivr.net/npm/three@"+VERSION+"/","https://unpkg.com/three@"+VERSION+"/"];
const RENDERER="build/three.module.js",DECODER=["examples/jsm/libs/basis/basis_transcoder.js","examples/jsm/libs/basis/basis_transcoder.wasm"];
const SHA256={[RENDERER]:"9052042d676cb0fdc1ddfefe193053f34b7ac0513a616fdac4535d49987812ea",
  [DECODER[0]]:"8478b5b6d6b74e7d3082b89f6417321d8d1dc0307f2b30d4484bb11b441696a1",
  [DECODER[1]]:"6cf17dc889352c42e9acf8897107978d127005fe3386c36a0e3845e27967630a"};
const came=new Map(); // file -> the address that worked
// The host that worked last is asked first on the next visit too: the browser may still have its files.
const KEPT="a320-three-host",recall=()=>{try{return localStorage.getItem(KEPT);}catch{return null;}};
const keep=host=>{try{localStorage.setItem(KEPT,host);}catch{/* private mode: remembered for this visit */}};
let first=HOSTS.find(host=>host===recall())||HOSTS[0];
const addressOf=file=>came.get(file)||first+file;
function cameFrom(file,url){
  came.set(file,url);const host=url.slice(0,-file.length);
  if(host!==first){first=host;keep(host);}
}
/** What fetchBytes() needs to know about a file. */
const entry=file=>({url:addressOf(file),others:HOSTS.map(host=>host+file).filter(url=>url!==addressOf(file)),sha256:SHA256[file],cameFrom:url=>cameFrom(file,url)});
export const outsideFiles=()=>Object.keys(SHA256).map(entry);

/** Where a file of the decoder of the pictures is; its loader looks for it beside itself, where this site has none. */
export function decoderAddress(url){const file=DECODER.find(f=>f.split("/").pop()===url.split("/").pop());return file?addressOf(file):url;}
/** The decoder itself: program and WebAssembly. */
export const fetchDecoder=()=>Promise.all(DECODER.map(file=>{const {url,...about}=entry(file);return fetchBytes(url,about);}));

/** Completes what "three" means on this page, see three.mjs. code.mjs calls it before anything that draws is imported. */
export async function importRenderer(){(await import("three")).complete(await import(addressOf(RENDERER)));}
