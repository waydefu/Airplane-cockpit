// SPDX-License-Identifier: GPL-2.0-only
// A canvas without a browser and the pieces around pointer.mjs, for tests that send it real pointer events.
import {createLook} from "../src/look.mjs";
import {createPointer} from "../src/pointer.mjs";
import {MOVING_PX} from "../src/gesture-logic.mjs";
import {views,writePose,POSE_SIZE} from "../src/views.mjs";

export function fakeCanvas({left=0,top=0,width=400,height=800}={}){
  const handlers={},page={};
  const register=table=>({addEventListener:(type,f)=>{table[type]=f;},removeEventListener:type=>{delete table[type];}});
  return {...register(handlers),clientWidth:width,clientHeight:height,getBoundingClientRect:()=>({left,top,width,height}),setPointerCapture(){},ownerDocument:register(page),handlers,page,
    fire(type,id,x,y,timeStamp=0,more={}){handlers[type]({pointerId:id,pointerType:"touch",button:0,clientX:x,clientY:y,timeStamp,preventDefault(){},...more});}};
}
/**
 * hit(x, y): the id under a point, "" for a part that cannot be operated, or null for nothing. places: overrides of the
 * default ones. part: what answers a tap on a part that is no control. Everything the pointer reports is appended to `log`.
 */
export function setup({view="captain",still=false,grab=false,canvas={},hit=()=>null,places={},state={},outside=false,part}={}){
  const element=fakeCanvas(canvas),pose=writePose(new Float64Array(POSE_SIZE),view),log=[],say=name=>(...values)=>log.push([name,...values]);
  let changes=0,at=null,asked=0;
  const world={transition:false,usable:true,outside};
  const look=createLook({pose,size:()=>({width:element.clientWidth,height:element.clientHeight}),onChange(){changes++;},isStill:()=>still,grab});
  const cameras={look,pose,get goal(){return world.goal||pose;},get moving(){return world.transition||look.speed>MOVING_PX;},halt(){world.transition=false;look.stop();},
    comeCloser:say("closer"),home:say("home"),turnTo:say("turnTo")};
  const pointer=createPointer({canvas:element,cameras,isUsable:()=>world.usable,isOutside:()=>world.outside,tapOutside:say("outside"),getState:()=>state,
    on:{act:say("act"),turn:say("turn"),select:say("select"),notify:say("notify"),tag:(...v)=>{if(v[0]!==null)log.push(["tag",...v]);},part}});
  pointer.start({picker:{begin(x,y){at=[x,y];asked++;},end(){const id=hit(...at);at=null;return id===null?null:{name:id||"結構",control:id||null};}},
    places:{closer:()=>null,ring:(id,s,p,size,out)=>Object.assign(out,{x:200,y:400,radius:20}),travel:()=>null,clear:()=>null,centre:()=>[0,0,0],...places},
    markers:{select:say("ring"),showAll:say("marks"),clear(){}},feel:{hold:say("hold"),selected:say("buzz")}});
  const names=()=>{const out=log.map(e=>e[0]).join(" ");log.length=0;return out;};
  return {element,pose,look,pointer,world,log,names,changes:()=>changes,asked:()=>asked,start:views[view]};
}
