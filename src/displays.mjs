// SPDX-License-Identifier: GPL-2.0-only
import * as THREE from "three";
import {DISPLAY_SIZE,FO_SPLIT_SIZE,APU_PAGE_HOLD_MS,syncInputs,displayModel,paintDisplay,displayBytes,irFor} from "./displays-logic.mjs";
/**
 * One canvas texture. A display may be reused by several screens of the same kind.
 * side: "capt" (default, uses ADIRS 1) or "fo" (uses ADIRS 2); it only matters for PFD and ND.
 */
export function makeDisplay(kind,{side="capt",size=DISPLAY_SIZE[kind]||512,anisotropy=4}={}){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const texture=new THREE.CanvasTexture(canvas);
  texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.anisotropy=anisotropy;
  return {kind,side,size,canvas,texture,inputs:[],apuSeen:false,holdUntil:0,bytes:displayBytes(size)};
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
/** Forces the next drawDisplay to repaint. */
export function invalidateDisplay(display){display.inputs.length=0;}
/**
 * One display per kind for all screens. Captain and first officer PFD/ND share a texture while they
 * show the same thing; when ADIRS 1 and 2 differ, the first officer side gets its own smaller one.
 *   const set=createDisplaySet(); mesh.material=set.screen("PFD","fo"); set.update(state) -> repainted?
 */
export function createDisplaySet({anisotropy=4}={}){
  const shared=new Map(),split=new Map(),screens=new Map();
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
    update(state,now=performance.now()){
      let changed=false;
      for(const d of shared.values())if(drawDisplay(d,state,now))changed=true;
      const differs=irFor(state,"capt")!==irFor(state,"fo");
      for(const s of screens.values()){
        if(s.side!=="fo"||(s.kind!=="PFD"&&s.kind!=="ND"))continue;
        let d=shared.get(s.kind);
        if(differs){
          d=get(split,s.kind,"fo",FO_SPLIT_SIZE);
          if(drawDisplay(d,state,now))changed=true;
        }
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
