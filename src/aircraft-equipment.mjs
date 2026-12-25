// SPDX-License-Identifier: GPL-2.0-only
// Fetches what lies under the covers of the aircraft, equipment.glb, when one opens or the eye comes near one. Until then it
// costs neither download nor memory. The covers themselves, with their inner sides, belong to aircraft.glb.
import {download,downloads,readList,PRIORITY} from "./download.mjs";
import {AIRCRAFT_PARTS} from "./aircraft-parts.mjs";

const ID="covers",NEAR=4.5; // metres from the eye to what is hidden
/** The site is newer than the aircraft on show: no other try helps, only a new aircraft. */
class Updated extends Error{constructor(){super("the site was updated since the aircraft was loaded");}}
/** The parts of that file, and the places where the hidden things are: most share one with a neighbour. */
export const LATER=Object.freeze(AIRCRAFT_PARTS.filter(part=>part.later));
const PLACES=[...new Map(LATER.map(({pivot})=>[pivot.map(Math.round).join(),pivot])).values()];
/** eye: in the frame of the aircraft, metres. */
export const nearCover=eye=>PLACES.some(p=>Math.hypot(p[0]-eye[0],p[1]-eye[1],p[2]-eye[2])<NEAR);

/**
 * url, list: addresses of the file and of aircraft.json, meta: what that list said when the aircraft was loaded.
 * read(data): makes the parts of the bytes and shows them; may be asynchronous. progress: see progress-logic.mjs.
 */
export function createEquipment({url,list,meta,read,progress,fetchFile=download,fetchList=readList,distrustLists=downloads.distrustLists}){
  let state="none",asked=false,abort=null,shownBefore=false,about=meta;
  async function load(priority){
    const own=abort=new AbortController(),{signal}=own;let received=0;
    state="loading";asked=priority===PRIORITY.asked;
    progress?.start(ID,{total:()=>about.equipment?.bytes??0,received:()=>received});
    const get=()=>fetchFile(url,{...about.equipment,what:"蓋子裡的設備",priority,signal,onProgress:n=>{received=n;}});
    try{
      // A list from before this file existed: the aircraft on show came from this device's store, the site is newer.
      if(!about.equipment){distrustLists();throw new Updated();}
      const data=await get().catch(async error=>{
        if(!error.damaged||signal.aborted)throw error;
        // The site may have been updated since the aircraft was loaded. Its new equipment only fits the new aircraft.
        const now=await fetchList(list,signal);
        if(now.sha256!==about.sha256)throw new Updated();
        about=now;return get();
      });
      await read(data,signal);signal.throwIfAborted();
      state="ready";progress?.done(ID);
    }catch(error){
      if(signal.aborted)return; // dismissed, or asked for again with more haste
      console.warn("蓋子裡的設備載入失敗",error);
      if(error instanceof Updated){state="outdated";progress?.offer(ID,"有新版本");}
      else{state="failed";progress?.fail(ID,error,()=>void load(PRIORITY.asked));}
    }
  }
  return {
    get state(){return state;},
    /** shown: one of the parts should be visible now. eye: [x, y, z] in the frame of the aircraft, or null. */
    update(shown,eye){
      const opened=shown&&!shownBefore;shownBefore=shown;
      if(state==="ready"||state==="outdated")return;
      if(state==="loading"){if(shown&&!asked){abort.abort();void load(PRIORITY.asked);}return;} // what has arrived is kept
      if(state==="failed"?opened:shown||eye&&nearCover(eye))void load(shown?PRIORITY.asked:PRIORITY.near);
    },
    dispose(){abort?.abort();if(state!=="none")progress?.forget(ID);state="none";}
  };
}
