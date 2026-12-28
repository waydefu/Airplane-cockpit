// SPDX-License-Identifier: GPL-2.0-only
// Brings the baked surfaces of the flight deck (materials.mjs) beside the model, and says what to do if they fail.
import {createSurfaces} from "./materials.mjs";
import {downloads} from "./download.mjs";

/**
 * Resolves to the surfaces, or to null when the flight deck has to keep its plain look. It is waited for while the model
 * loads: the baked data must be in the geometry before anything is merged. getTier(): the quality chosen by now.
 */
export async function loadSurfaces({renderer,getTier,base,modelHash,signal,progress}){
  async function fetchThem(){
    const made=createSurfaces({renderer,tier:getTier(),onLight(state,error,retry){
      if(signal.aborted)return;
      if(state==="ready")progress.done("light");
      else if(error.damaged){downloads.distrustLists();progress.offer("light","有新版本");}
      else progress.fail("light",error,()=>{progress.start("light");retry();});
    }});
    progress.start("surfaces");
    try{
      await made.load(base.href,{modelHash,signal,onFile:file=>progress.start("surfaces",{total:file.bytes,received:()=>file.received()})});
      signal.throwIfAborted();return made;
    }catch(error){made.dispose();throw error;}
  }
  function failed(error){
    if(signal.aborted)return;
    // Not the files the lists describe: most likely the site was updated just now, and this model is the old one.
    if(error.damaged){downloads.distrustLists();progress.offer("surfaces","有新版本");}
    else progress.fail("surfaces",error,()=>fetchThem().then(later,failed));
  }
  /** Too late for this cockpit: the data is there and good, so that the 3D view can be built again with it. */
  function later(made){made.dispose();progress.offer("surfaces");}
  try{
    const made=await fetchThem();
    made.setTier(getTier());progress.done("surfaces");return made;
  }catch(error){
    if(!signal.aborted)console.warn("[viewer] surfaces: "+error.message);
    failed(error);return null;
  }
}
