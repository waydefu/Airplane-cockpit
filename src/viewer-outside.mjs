// SPDX-License-Identifier: GPL-2.0-only
// The outside views as the viewer uses them: load on first use, cut over once everything is ready, keep the camera
// within reach, and start again after a failure. What is drawn is the business of outside.mjs.
import {clampTarget} from "./outside-logic.mjs";
import {fetchCode,OUTSIDE} from "./code.mjs";

/**
 * camera: the far camera that draws outside views. compile(scene, camera) resolves when the shaders are ready.
 * getOptions(): {tier, ambientMotion}. progress: see progress-logic.mjs; failures are told there, with a way to retry.
 */
export function createOutsideStage({renderer,camera,compile,getState,getOptions,progress}){
  let outside=null,active=false,disposed=false;

  async function create(scenery){
    progress.start("outside");
    await fetchCode(OUTSIDE);
    const {createOutside}=await import("./outside.mjs");
    if(disposed||outside)return;
    const {tier,ambientMotion}=getOptions();
    outside=createOutside({renderer,tier,environment:scenery,progress});
    outside.setAmbientMotion(ambientMotion);
  }
  return {
    get active(){return active;},
    get scene(){return outside.scene;},
    /** Makes sure the aircraft is in memory; the crew may be missing and is then tried again. Rejects without aircraft. */
    async prepare(scenery){
      if(outside?.ready){void outside.load().catch(()=>{});return;}
      try{
        if(!scenery)throw new Error("窗外場景沒有載入，無法切到機外");
        if(!outside)await create(scenery);
        if(disposed)return;
        await outside.load();
        outside.setState(getState());
        await compile(outside.scene,camera);
        progress.done("outside");
      }catch(error){
        if(!disposed)progress.fail("outside",error.name==="AbortError"?new Error("3D 畫面中斷"):error);
        throw error;
      }
    },
    setActive(on){
      if(!outside||on===active)return;
      active=on;
      if(on)outside.setState(getState());
      outside.setActive(on);
    },
    setState(){outside.setState(getState());},
    /** Keeps the camera and the point it turns around within reach and lets the scene go on. True if a new picture is needed. */
    update(dt,target){
      const {x,y,z}=camera.position,aside=clampTarget(target,camera.position),changed=outside.update(dt,camera);
      if(aside||camera.position.x!==x||camera.position.y!==y||camera.position.z!==z){
        // It was moved out of the aircraft or up from the apron: look at the same point from there.
        camera.lookAt(target);camera.updateMatrixWorld();return true;
      }
      return changed;
    },
    pick(x,y){return outside.pick(x,y,camera);},
    setTier(id){outside?.setTier(id);},
    setAmbientMotion(on){outside?.setAmbientMotion(on);},
    /** After a lost context nothing on the GPU is left: the next outside view loads again. */
    reset(){
      if(!outside)return;
      active=false;outside.dispose();outside=null;
    },
    dispose(){this.reset();disposed=true;}
  };
}
