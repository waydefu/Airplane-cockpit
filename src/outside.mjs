// SPDX-License-Identifier: GPL-2.0-only
// Everything seen from outside the aircraft, in one scene: scenery, aircraft and ground crew. The viewer talks to this
// module only. It downloads nothing until load() is called, which happens when an outside view is first opened.
import * as THREE from "three";
import {createAircraft} from "./aircraft.mjs";
import {createGround} from "./ground.mjs";
import {createHaze} from "./haze.mjs";
import {createOutsideUniforms,applyOutsideLight} from "./outside-material.mjs";
import {clampFollowing,clampOutside,hullOf} from "./outside-logic.mjs";
import {createShadow} from "./outside-shadow.mjs";
import {createContacts} from "./outside-contact.mjs";
import {createStars} from "./lamp-stars.mjs";
import {createShine} from "./outside-shine.mjs";
import {BUILDING_BOXES,PARKED_AIRCRAFT} from "./outside-solids-logic.mjs";
import {createTrafficBoxes} from "./traffic-logic.mjs";

const KEEP_MS=60000; // so long after the last outside view the shadow map goes, on small phones everything; pictures: picture-levels.mjs
const CREW_WAIT_MS=3000; // the view opens without its crew after this time; they walk in when they have arrived
const STAND_REACH=65; // metres
const SHADOW_SECONDS=.5; // vehicles drive for 15 to 20 s: their shadow follows in steps, never every frame

/**
 * environment: from createEnvironment(). While active, its scene is part of ours, so that rain and lamp glare are
 * drawn over the aircraft; the viewer then renders `scene` alone. pictures: see textures.mjs. progress: see
 * progress-logic.mjs. craft: where the aircraft and the camera are, see viewer-pose.mjs. The crew stays on the stand.
 */
export function createOutside({renderer,tier="medium",environment,pictures,progress,craft}){
  const scene=new THREE.Scene();scene.name="outside";
  const uniforms={...createOutsideUniforms(),...environment.shipLight,lampFine:{value:tier==="low"?0:1}},raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),size=new THREE.Vector2();
  const shadow=createShadow({renderer,uniforms,tier,ship:craft.ship}),place=new Float64Array(3);
  const shine=createShine({renderer,mirror:environment.mirror,uniforms,tier});
  const haze=createHaze({renderer,tier,ship:craft.ship});scene.add(haze.object);
  const contacts=createContacts({uniforms});scene.add(contacts.object); // lampFine: how finely the ground reads the shadow of the floodlights
  const stars=createStars({renderer,uniforms,ship:craft.ship,others:PARKED_AIRCRAFT}),passing=createTrafficBoxes(environment.traffic),between=[];scene.add(stars.object);
  let aircraft=null,ground=null,abort=null,state=null,active=false,disposed=false,idle=0;
  const running=new Map(); // name of a part to its load: whoever asks meanwhile shares it
  const underway=new Set(); // parts that were moving at the last update
  let light=0,shadowStale=true,shadowAge=0,ambientMotion=true,tug=null,opened=false; // opened: the aircraft may have moved while nobody looked from outside

  const parts=()=>[aircraft,ground].filter(Boolean);
  function takeLight(){
    const now=environment.getOutsideLight();let sum=now.night*3.1+now.wet*7.7;
    for(let i=0;i<3;i++)sum+=now.sunDirection[i]*(1.3+i)+now.sunColor[i]*(2.1+i)+now.skyColor[i]*(3.7+i)+now.haze[i]*900;
    if(sum===light)return false;
    light=sum;applyOutsideLight(uniforms,now);shadowStale=true;shine.relight();
    for(const p of parts())p.relight?.();
    return true;
  }
  /** So near to its stand the map holds what stands there as well as the aircraft, and only one of the two could go along with it. */
  const leavesStand=()=>{const m=craft.ship.toScene.elements;return Math.hypot(m[12],m[14])<STAND_REACH;};
  const share=()=>environment.setOutside(active?{uniforms}:null);
  /**
   * Loads one half and puts it into the scene. `id`: its name in the progress. A file that is not the one its list
   * describes means that the site has been updated: the list is then read afresh (see download.mjs), so one more try helps.
   */
  async function fetchPart(id,create,signal,again=true){
    const made=create({renderer,tier,uniforms,pictures,mirror:environment.mirror,ship:craft.ship,progress,stars});
    let received=0;progress.start(id,{total:()=>made.bytes,received:()=>received});
    try{await made.load({signal,onProgress:n=>{received=n;}});signal.throwIfAborted();}
    catch(error){
      made.dispose();
      if(again&&error.damaged&&!signal.aborted)return fetchPart(id,create,signal,false);
      throw error;
    }
    made.leave?.(tug);made.setAmbientMotion?.(ambientMotion);made.place?.(craft.ship.toScene);scene.add(made.object);if(state)made.setState(state);shadowStale=true;
    return made;
  }
  /** A running load is shared, what failed is tried again. */
  function once(id,run){
    if(running.has(id))return running.get(id);
    abort||=new AbortController();
    const job=run(abort.signal).finally(()=>{if(running.get(id)===job)running.delete(id);});
    running.set(id,job);return job;
  }
  async function fetchAircraft(signal){aircraft=await fetchPart("outside",createAircraft,signal);}
  /** The aircraft is worth showing without its crew: a failure here is told and can be repaired, but not thrown. */
  async function fetchCrew(signal){
    try{ground=await fetchPart("crew",createGround,signal);progress.done("crew");}
    catch(error){
      if(signal.aborted)return;
      console.warn("地勤素材載入失敗",error);progress.fail("crew",error,()=>void api.loadCrew());
    }
  }
  function release(){
    abort?.abort();abort=null;running.clear();progress.forget("crew");
    for(const p of parts()){scene.remove(p.object);p.dispose();}
    aircraft=ground=null;underway.clear();shadow.clear();
  }
  const api={
    scene,uniforms,
    get ready(){return !!aircraft;},
    /** Resolves when the aircraft is in the scene, and its crew as well if they are quick. Rejects without the aircraft. */
    async load(){
      // Both are asked for at once: on a slow connection less important downloads would otherwise go ahead of the crew.
      const plane=aircraft?null:once("outside",fetchAircraft),crew=api.loadCrew(),{signal}=abort;
      await plane;
      await Promise.race([crew,new Promise(resolve=>setTimeout(resolve,CREW_WAIT_MS))]);
      signal.throwIfAborted();
    },
    /** Never rejects: see progress for a failure. */
    async loadCrew(){if(!ground)await once("crew",fetchCrew);},
    /** Call when an outside view opens and when the user goes back in. */
    setActive(on){
      if(on===active)return;
      active=on;clearTimeout(idle);haze.setActive(on);
      if(on){scene.add(environment.scene);light=NaN;opened=true;}
      else{uniforms.uBeacon.value=0;scene.remove(environment.scene);idle=setTimeout(()=>{shine.clear();if(tier==="low")release();else{shadow.clear();shadowStale=true;}},KEEP_MS);}
      share();
    },
    /** The aircraft leaves its stand: module tug.mjs. */
    leave(module){tug=module;ground?.leave(tug);},
    setState(next){state=next;haze.setState(next);for(const p of parts())p.setState(next);},
    /** Keeps the camera out of the aircraft, the vehicles and the apron. */
    hold(camera){
      camera.position.toArray(place);
      if(craft.ship.away?clampFollowing(place,ground?.boxes,craft.follow,craft.ship):clampOutside(place,ground?.boxes,undefined,hullOf(state))){camera.position.fromArray(place);camera.updateMatrixWorld();}
    },
    /**
     * dt in seconds; moved: the aircraft is not where it was. Redraws the shadow when something came to rest,
     * and twice a second while something moves. outlook: see outlook-logic.mjs; who fidgets out of view costs no picture.
     * Returns true if a new picture is needed.
     */
    update(dt,outlook,moved){
      let changed=takeLight();shine.pass(dt);
      if(moved||opened){opened=false;aircraft?.place(craft.ship.toScene);shine.place(craft.ship.toScene);if(!shadow.follow()||ground&&leavesStand())shadowStale=true;}
      renderer.getDrawingBufferSize(size);
      for(const p of parts()){
        if(p.update(dt,size.y,outlook))changed=true;
        // Aircraft and crew each ask for one new shadow when they stop, so a walking loader does not hold up the flaps.
        if(p.moving)underway.add(p);else if(underway.delete(p))shadowStale=true;
      }
      if(aircraft&&haze.update(dt,environment.getOutsideLight()))changed=true;
      if(aircraft&&state&&contacts.update({state,ship:craft.ship,boxes:ground?.boxes}))changed=true;
      shadowAge+=dt;if(underway.size&&shadowAge>=SHADOW_SECONDS)shadowStale=true;
      if(shadowStale&&aircraft){shadow.draw(scene);shadowStale=false;shadowAge=0;changed=true;}
      return changed;
    },
    /** Right before a picture of `scene` is drawn. */
    beforePicture(camera){
      between.length=0;between.push(...passing.follow());if(ground)between.push(...ground.boxes||[],...ground.bodies);if(craft.ship.away)between.push(...BUILDING_BOXES);
      shine.draw();stars.prepare(camera,between);haze.prepare(scene,camera);
    },
    /** For tests and measurements, see haze.mjs. */
    get haze(){return haze.status;},
    setTier(id){tier=id;uniforms.lampFine.value=id==="low"?0:1;haze.setTier(id);shine.setTier(id);shadow.setTier(id);shadowStale=true;for(const p of parts())p.setTier(id);},
    /** For "reduced motion": the crew stands still, vehicles that are called still come and go. */
    setAmbientMotion(on){ambientMotion=on;haze.setAmbientMotion(on);ground?.setAmbientMotion(on);},
    /** What lies under a point of the picture (-1 to 1): {name, text, distance, …} or null. */
    pick(x,y,camera){
      raycaster.setFromCamera(pointer.set(x,y),camera);
      return parts().map(p=>p.pick(raycaster)).filter(Boolean).sort((a,b)=>a.distance-b.distance)[0]||null;
    },
    dispose(){disposed=true;api.setActive(false);clearTimeout(idle);release();shadow.dispose();shine.dispose();haze.dispose();contacts.dispose();stars.dispose();}
  };
  return api;
}
