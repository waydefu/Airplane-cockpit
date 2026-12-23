// SPDX-License-Identifier: GPL-2.0-only
import * as THREE from "three";
import {DISPLAY_SIZE,FO_SPLIT_SIZE,APU_PAGE_HOLD_MS,syncInputs,displayModel,paintDisplay,displayBytes,irFor,repaint} from "./displays-logic.mjs";
/**
 * One canvas texture. A display may be reused by several screens of the same kind.
 * side: "capt" (default, uses ADIRS 1) or "fo" (uses ADIRS 2); it only matters for PFD and ND.
 */
export function makeDisplay(kind,{side="capt",size=DISPLAY_SIZE[kind]||512,anisotropy=4}={}){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const texture=new THREE.CanvasTexture(canvas);
  texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.anisotropy=anisotropy;
  const display={kind,side,size,canvas,texture,inputs:[],apuSeen:false,holdUntil:0,bytes:displayBytes(size),
    at:-Infinity,paint:(state,now)=>drawDisplay(display,state,now)}; // a row for repaint()
  return display;
}
/** Repaints only when the visible content changed. Returns true if it did. Cheap enough to call every frame. */
export function drawDisplay(display,state,now=performance.now()){
  let hold=false;
  if(display.kind==="ECAM"){
    // Like the aircraft, keep the APU page for some seconds after AVAIL, then let the automatic page go on.
    if(state.apuStarting){display.apuSeen=true;display.holdUntil=0;}
    else if(!state.apuAvailable){display.apuSeen=false;display.holdUntil=0;}
    else if(display.apuSeen){display.apuSeen=false;display.holdUntil=now+APU_PAGE_HOLD_MS;}
    hold=now<display.holdUntil;
  }
  if(!syncInputs(display.inputs,display.kind,state,display.side,hold))return false;
  const c=display.canvas.getContext("2d",{alpha:false});
  if(!c){display.inputs.length=0;return false;}
  paintDisplay(c,displayModel(display.kind,state,display.side,hold),display.size);
  display.texture.needsUpdate=true;
  return true;
}
/** Forces the next drawDisplay to repaint, without waiting for its turn. */
export function invalidateDisplay(display){display.inputs.length=0;display.at=-Infinity;}
/**
 * One display per kind for all screens. Captain and first officer PFD/ND share a texture while they
 * show the same thing; when ADIRS 1 and 2 differ, the first officer side gets its own smaller one.
 *   const set=createDisplaySet(); mesh.material=set.screen("PFD","fo"); set.update(state) -> repainted?
 * While the aircraft moves, update() paints at most one picture, each at its own pace: call it in every frame then.
 * Its third argument are other rows for repaint() that take their turn with the displays, see rows of viewer-screens.mjs.
 */
export function createDisplaySet({anisotropy=4}={}){
  const shared=new Map(),split=new Map(),screens=new Map(),rows=[];
  let chosenPage="";
  const get=(map,kind,side,size)=>{
    let d=map.get(kind);
    if(!d)map.set(kind,d=makeDisplay(kind,{side,size,anisotropy}));
    return d;
  };
  return {
    screen(kind,side="capt"){
      const key=kind+":"+side;
      let s=screens.get(key);
      if(!s){
        const map=get(shared,kind,"capt",DISPLAY_SIZE[kind]).texture;
        s={kind,side,material:new THREE.MeshBasicMaterial({map,toneMapped:false,side:THREE.DoubleSide})};
        screens.set(key,s);
      }
      return s.material;
    },
    update(state,now=performance.now(),more=[]){
      const differs=irFor(state,"capt")!==irFor(state,"fo"),ownSide=s=>s.side==="fo"&&(s.kind==="PFD"||s.kind==="ND");
      if(differs)for(const s of screens.values())if(ownSide(s))get(split,s.kind,"fo",FO_SPLIT_SIZE);
      if(state.sdPage!==chosenPage){chosenPage=state.sdPage;const d=shared.get("ECAM");if(d)d.at=-Infinity;} // a key was pressed: at once
      rows.length=0;rows.push(...shared.values());if(differs)rows.push(...split.values());rows.push(...more);
      let changed=repaint(rows,state,now);
      for(const s of screens.values()){
        if(!ownSide(s))continue;
        let d=shared.get(s.kind);
        if(differs){const own=split.get(s.kind);if(own.at>-Infinity||s.material.map===own.texture)d=own;} // not before it is painted
        if(s.material.map!==d.texture){
          s.material.map=d.texture;changed=true;
          if(!differs){const old=split.get(s.kind);if(old){old.texture.dispose();invalidateDisplay(old);}}
        }
      }
      return changed;
    },
    /** GPU bytes currently in use by the displays. */
    get bytes(){
      let n=0;for(const d of shared.values())n+=d.bytes;
      for(const s of screens.values())if(s.material.map===split.get(s.kind)?.texture)n+=split.get(s.kind).bytes;
      return n;
    },
    dispose(){
      for(const d of [...shared.values(),...split.values()]){d.texture.dispose();d.canvas.width=d.canvas.height=0;}
      for(const s of screens.values())s.material.dispose();
      shared.clear();split.clear();screens.clear();
    }
  };
}
