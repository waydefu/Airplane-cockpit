// SPDX-License-Identifier: GPL-2.0-only
// The outside views as the viewer uses them: load on first use, cut over once everything is ready, keep the camera
// within reach, and start again after a failure. What is drawn is the business of outside.mjs.
import {clampTarget} from "./outside-logic.mjs";

/**
 * camera: the far camera of the outside views, in a frame that goes with the aircraft. craft: puts it into the scene, see viewer-pose.mjs. compile(scene, camera) resolves when the shaders are ready.
 * importOutside() fetches and imports outside.mjs. getOptions(): {tier, ambientMotion, pictures}, see textures.mjs.
 * progress: see progress-logic.mjs; failures are told there, with a way to retry.
 */
export function createOutsideStage({renderer,camera,craft,compile,importOutside,getState,getOptions,progress}){
  let outside=null,tug=null,active=false,disposed=false,generation=0; // counts lost contexts: what was begun before one is of no use
  /** Nobody has to repair this: the app opens the view again as soon as there is a graphics context. */
  const interrupted=()=>Object.assign(new Error("3D 畫面中斷"),{name:"AbortError"});

  async function create(scenery,check){
    progress.start("outside");
    const {createOutside}=await importOutside();check();
    if(disposed||outside)return; // somebody else was quicker
    const {tier,ambientMotion,pictures}=getOptions();
    outside=createOutside({renderer,tier,environment:scenery,pictures,progress,craft});
    outside.setAmbientMotion(ambientMotion);outside.leave(tug);
  }
  return {
    get active(){return active;},
    get scene(){return outside.scene;},
    /**
     * Makes sure the aircraft is in memory; the crew may be missing and is then tried again. Rejects without aircraft.
     * retry(automatic): what the button beside the message about the failure does, or the return of the connection.
     */
    async prepare(scenery,retry){
      if(outside?.ready){void outside.loadCrew();return;}
      const mine=generation,check=()=>{if(disposed||mine!==generation)throw interrupted();};
      try{
        if(!scenery)throw new Error("窗外場景沒有載入，無法切到機外");
        if(!outside)await create(scenery,check);
        await outside.load();check();
        outside.setState(getState());
        await compile(outside.scene,craft.camera);check();
        progress.done("outside");
      }catch(error){
        check();
        if(error.needsNewPage){progress.problem("機外的飛機",error);progress.offer("outside","程式無法啟動");}
        else progress.fail("outside",error,retry);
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
    /** Keeps the camera and the point it turns around within reach, before anybody asks what it can see. True if it was moved. */
    hold(target){
      const {x,y,z}=camera.position,aside=clampTarget(target,camera.position);outside.hold(camera);
      if(aside||camera.position.x!==x||camera.position.y!==y||camera.position.z!==z){
        // It was moved out of the aircraft or up from the apron: look at the same point from there.
        camera.lookAt(target);camera.updateMatrixWorld();return true;
      }
      return false;
    },
    /** Lets the scene go on. True if a new picture is needed. */
    update:(dt,outlook,moved)=>outside.update(dt,outlook,moved),
    /** Call right before each picture is begun: for what has to be drawn into pictures of its own. */
    beforePicture(){outside.beforePicture(craft.camera);},
    pick(x,y){return outside.pick(x,y,craft.camera);},
    /** The aircraft leaves its stand: module tug.mjs. */
    leave(module){tug=module;outside?.leave(tug);},
    setTier(id){outside?.setTier(id);},
    setAmbientMotion(on){outside?.setAmbientMotion(on);},
    /** After a lost context nothing on the GPU is left: the next outside view loads again. */
    reset(){
      generation++;if(progress.get("outside")?.state==="loading")progress.forget("outside");
      if(!outside)return;
      active=false;outside.dispose();outside=null;
    },
    dispose(){disposed=true;this.reset();}
  };
}
