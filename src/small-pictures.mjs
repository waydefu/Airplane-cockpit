// SPDX-License-Identifier: GPL-2.0-only
// Small pictures first: decides when that is worth it and fetches the small mipmaps of a KTX2 picture.
import {downloads} from "./download.mjs";
import {KTX2_HEAD,SMALL_LEVEL,readLevels,smallCut,cutLevels} from "./ktx2-logic.mjs";
const PATIENCE_S=6; // so long a little more waiting is better than an extra step in between

/** True when this many bytes would arrive so soon that small pictures are not worth it. slack: how many times longer is fine. */
export function soon(bytes,slack=1){const speed=downloads.speed();return !bytes||speed!==null&&bytes/speed<PATIENCE_S*slack;}
/**
 * The small mipmaps of the KTX2 picture that lies at `from` in `file`: {bytes, complete}. bytes is a valid KTX2 file.
 * onEnd(n) tells how many bytes of the picture that takes.
 */
export async function smallPicture(file,from,length,options,onEnd=()=>{}){
  const first=Math.min(length,Math.max(KTX2_HEAD,SMALL_LEVEL)); // usually covers header and small mipmaps at once
  onEnd(first);await file.need(from,from+first,options);
  const {drop,end}=smallCut(readLevels(file.data.subarray(from,from+Math.min(length,KTX2_HEAD)),length));
  onEnd(Math.max(first,end));await file.need(from,from+end,options);
  return {bytes:cutLevels(file.data.subarray(from,from+length),drop,end),complete:!drop};
}
