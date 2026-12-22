// SPDX-License-Identifier: GPL-2.0-only
// Everything seen from outside the aircraft, in one scene: scenery, aircraft and ground crew. The viewer talks to this
// module only. It downloads nothing until load() is called, which happens when an outside view is first opened.
import * as THREE from "three";
import {createAircraft} from "./aircraft.mjs";
import {createGround} from "./ground.mjs";
import {createOutsideUniforms,applyOutsideLight} from "./outside-material.mjs";
import {clampOutside} from "./outside-logic.mjs";
import {createShadow} from "./outside-shadow.mjs";

const KEEP_MS=60000; // small phones give the memory back this long after the last outside view
const SHADOW_SECONDS=.5; // vehicles drive for 15 to 20 s: their shadow follows in steps, never every frame

/**
 * environment: from createEnvironment(). While active, its scene is part of ours, so that rain and lamp glare are
 * drawn over the aircraft; the viewer then renders `scene` alone. pictures: see textures.mjs. progress: see
 * progress-logic.mjs.
 */
export function createOutside({renderer,tier="medium",environment,pictures,progress}){
  const scene=new THREE.Scene();scene.name="outside";
  const uniforms=createOutsideUniforms(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),size=new THREE.Vector2();
  const shadow=createShadow({renderer,uniforms,tier}),place=new Float64Array(3);
  let aircraft=null,ground=null,loading=null,abort=null,state=null,active=false,disposed=false,idle=0;
  const underway=new Set(); // parts that were moving at the last update
  let light=0,shadowStale=true,shadowAge=0,ambientMotion=true;

  const parts=()=>[aircraft,ground].filter(Boolean);
  function takeLight(){
    const now=environment.getOutsideLight();let sum=now.night*3.1+now.wet*7.7;
    for(let i=0;i<3;i++)sum+=now.sunDirection[i]*(1.3+i)+now.sunColor[i]*(2.1+i)+now.skyColor[i]*(3.7+i)+now.haze[i]*900;
    if(sum===light)return false;
    light=sum;applyOutsideLight(uniforms,now);shadowStale=true;
    for(const p of parts())p.relight?.();
    return true;
  }
  const share=()=>environment.setOutside(active?{uniforms}:null);
  /**
   * Loads one half and puts it into the scene. `id`: its name in the progress. A file that is not the one its list
   * describes means that the site has been updated: the list is then read afresh (see download.mjs), so one more try helps.
   */
  async function fetchPart(id,create,signal,again=true){
    const made=create({renderer,tier,uniforms,pictures});
    let received=0;progress.start(id,{total:()=>made.bytes,received:()=>received});
    try{await made.load({signal,onProgress:n=>{received=n;}});signal.throwIfAborted();}
    catch(error){
      made.dispose();
      if(again&&error.damaged&&!signal.aborted)return fetchPart(id,create,signal,false);
      throw error;
    }
    made.setAmbientMotion?.(ambientMotion);scene.add(made.object);if(state)made.setState(state);shadowStale=true;
    return made;
  }
  /** Both at once: on a slow connection the second would otherwise let less important downloads go ahead of it. */
  async function loadAll(signal){
    const results=await Promise.allSettled([loadAircraft(signal),loadCrew(signal)]),bad=results.find(r=>r.status==="rejected");
    if(bad)throw bad.reason;
  }
  async function loadAircraft(signal){aircraft||=await fetchPart("outside",createAircraft,signal);}
  async function loadCrew(signal){
    if(ground)return;
    // The aircraft is worth showing without its crew: a failure here is told and can be repaired, but not thrown.
    try{ground=await fetchPart("crew",createGround,signal);progress.done("crew");}
    catch(error){
      if(signal.aborted)throw error;
      console.warn("地勤素材載入失敗",error);progress.fail("crew",error,()=>void api.load().catch(()=>{}));
    }
  }
  function release(){
    abort?.abort();abort=null;loading=null;
    for(const p of parts()){scene.remove(p.object);p.dispose();}
    aircraft=ground=null;underway.clear();shadow.clear();
  }
  const api={
    scene,uniforms,
    get ready(){return !!aircraft;},
    /** Safe to call again: a running load is shared, what failed is tried again. Rejects without the aircraft. */
    load(){
      if(loading)return loading;
      abort=new AbortController();
      const mine=loadAll(abort.signal).finally(()=>{if(loading===mine)loading=null;});
      return loading=mine;
    },
    /** Call when an outside view opens and when the user goes back in. */
    setActive(on){
      if(on===active)return;
      active=on;clearTimeout(idle);
      if(on){scene.add(environment.scene);light=NaN;}
      else{scene.remove(environment.scene);if(tier==="low")idle=setTimeout(release,KEEP_MS);}
      share();
    },
    setState(next){state=next;for(const p of parts())p.setState(next);},
    /**
     * dt in seconds. Keeps the camera out of the aircraft and redraws the shadow when something came to rest,
     * and twice a second while something moves.
     * Returns true if a new picture is needed.
     */
    update(dt,camera){
      let changed=takeLight();
      camera.position.toArray(place);
      if(clampOutside(place,ground?.boxes)){camera.position.fromArray(place);camera.updateMatrixWorld();changed=true;}
      renderer.getDrawingBufferSize(size);
      for(const p of parts()){
        if(p.update(dt,size.y))changed=true;
        // Aircraft and crew each ask for one new shadow when they stop, so a walking loader does not hold up the flaps.
        if(p.moving)underway.add(p);else if(underway.delete(p))shadowStale=true;
      }
      shadowAge+=dt;if(underway.size&&shadowAge>=SHADOW_SECONDS)shadowStale=true;
      if(shadowStale&&aircraft){shadow.draw(scene);shadowStale=false;shadowAge=0;changed=true;}
      return changed;
    },
    setTier(id){tier=id;shadow.setTier(id);shadowStale=true;for(const p of parts())p.setTier(id);},
    /** For "reduced motion": the crew stands still, vehicles that are called still come and go. */
    setAmbientMotion(on){ambientMotion=on;ground?.setAmbientMotion(on);},
    /** What lies under a point of the picture (-1 to 1): {name, text, distance, …} or null. */
    pick(x,y,camera){
      raycaster.setFromCamera(pointer.set(x,y),camera);
      return parts().map(p=>p.pick(raycaster)).filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]||null;
    },
    dispose(){disposed=true;api.setActive(false);clearTimeout(idle);release();shadow.dispose();}
  };
  return api;
}
