// SPDX-License-Identifier: GPL-2.0-only
// What moves on the aircraft outside, how far, and where the figures come from: the one table of travel. Pure, no three.js.
//
// Whoever flies or tows the aircraft writes state.airframe, always with what the parts really do now, never with what a
// lever or a computer asks for. A state without it is parked. aircraft-parts.mjs and aircraft-gear.mjs turn these numbers
// into poses; nothing else has to change when a new part of the simulator begins to feed them.
import {FLAP_DEGREES,SLAT_DEGREES,SPOILERS} from "./flight-controls-logic.mjs";

/**
 * state.airframe of an aircraft on its wheels. Lists of three are nose, left and right gear, lists of two left and right.
 *   gear         0 up with the doors closed, 1 down with the doors closed; gearStage() says what happens in between
 *   compression  of the struts: 0 fully extended in the air, 1 as deep as the parked aircraft presses them; the nose strut
 *                goes deeper while braking, at most to DEEPEST
 *   nod          metres by which the nose strut is deeper than parked, from speeding up and braking alone; the picture reads
 *                compression, this one belongs to airframe-logic.mjs
 *   wheelSpeed   m/s of the tread; the picture adds up the turns itself. Backwards is negative
 *   noseWheel    degrees, to the right is positive
 *   stabiliser   degrees, nose up is positive (the leading edge goes down)
 *   elevator, aileron   degrees, trailing edge up is positive; the sag without pressure stays in state.elevatorDroop
 *   rudder       degrees, trailing edge to the right (nose right) is positive
 *   reverser     0 stowed, 1 fully open
 * Slats, flaps and spoilers were there before and stay in state.slats, state.flaps and state.spoilers.
 */
export const parkedAirframe=()=>({
  gear:[1,1,1],compression:[1,1,1],nod:0,wheelSpeed:[0,0,0],noseWheel:0,stabiliser:0,elevator:[0,0],aileron:[0,0],rudder:0,reverser:[0,0]
});
export const DEEPEST=1.35; // of the travel of the nose strut, 示意: 9 cm more than parked
const PARKED=Object.freeze(parkedAirframe());
export const airframeOf=state=>state.airframe||PARKED;

const three=(a,v)=>{a[0]=a[1]=a[2]=v;},two=(a,v)=>{a[0]=a[1]=v;};
const AC="Airbus, A320 Aircraft Characteristics, Jul 01/26",KNKT="KNKT, PK-AXC（A320-216，舊款引擎）",FG="FlightGear A320-family，上游模型的動畫檔";
const OLDER="行程取自舊款引擎的 A320，只有一個來源。";
/**
 * id, what, unit, value at 0 and at 1 of the travel, value of the parked aircraft, how sure it is, source, how a state
 * gets a value, and the note. basis: "公布" an official document, "單一來源" one source or one for the older engines, "示意" ours
 * or a simulator's. note: what the card of a part that moves this way says about it, so that nobody takes a guess for a fact.
 */
export const MOVES=Object.freeze([
  ["gear","起落架與艙門","",0,1,1,"示意","次序與各段比例："+FG+"。主腿收進角度圖示 80°30′、鼻腿 92°（"+AC+" 2-9-0），模型用 81.1°、92°；主艙門 84° 是地面維修開度",(s,v)=>three(s.airframe.gear,v),"收放的次序與快慢為示意。"],
  ["compression","支柱壓縮","",0,1,1,"示意","伸長量 0.29、0.25 m："+FG,(s,v)=>three(s.airframe.compression,v),"伸縮的長度為示意。"],
  ["noseWheel","鼻輪轉向","°",-75,75,0,"公布",AC+" 4-3-0",(s,v)=>{s.airframe.noseWheel=v;}],
  ["stabiliser","水平安定面配平","°",-4,13.5,0,"單一來源",KNKT,(s,v)=>{s.airframe.stabiliser=v;},OLDER],
  ["elevator","升降舵","°",-17,30,0,"單一來源",KNKT,(s,v)=>two(s.airframe.elevator,v),OLDER],
  ["aileron","副翼","°",-25,25,0,"單一來源","NTSB DCA19LA134",(s,v)=>{s.airframe.aileron[0]=v;s.airframe.aileron[1]=v?-v:0;},OLDER],
  ["rudder","方向舵","°",-25,25,0,"單一來源","低速時的行程，飛行員論壇引用手冊",(s,v)=>{s.airframe.rudder=v;},"行程只有一個來源。"],
  ["reverser","反推滑套","",0,1,0,"示意","後移 0.50 m："+FG,(s,v)=>two(s.airframe.reverser,v),"行程 0.5 公尺為示意。"],
  ["slats","縫翼","°",0,SLAT_DEGREES.at(-1),0,"公布","EASA TCDS A.064",(s,v)=>{s.slats=v;}],
  ["flaps","襟翼","°",0,FLAP_DEGREES.at(-1),0,"公布","EASA TCDS A.064",(s,v)=>{s.flaps=v;},"角度為公布值，後退的距離為示意。"],
  ["spoilers","擾流板與致動器","°",0,50,0,"單一來源","落地全開 50°：華沙事故報告（舊款引擎）",(s,v)=>{s.spoilers=SPOILERS.map(()=>v);},"最大角度取自舊款引擎的 A320，只有一個來源。"]
].map(([id,name,unit,from,to,parked,basis,source,set,note=""])=>Object.freeze({id,name,unit,from,to,parked,basis,source,set,note})));
export const moveOf=id=>MOVES.find(m=>m.id===id);

/** Value of a move at a share from 0 to 1 of its travel; what lies beyond the limits does not exist. */
export const valueAt=(move,share)=>move.from+(move.to-move.from)*Math.min(1,Math.max(0,share));
const LIMITS=Object.fromEntries(MOVES.map(m=>[m.id,[m.from,m.to]]));
export const within=(id,value)=>{const m=LIMITS[id];return value<m[0]?m[0]:value>m[1]?m[1]:value;};
/** Puts one move of a state at a share of its travel: for tests, pictures and demonstrations. */
export function travelTo(state,id,share){
  if(!state.airframe)state.airframe=parkedAirframe();
  const move=moveOf(id);move.set(state,valueAt(move,share));return state;
}

/** Starts and ends gently: a stay that locks past its middle would otherwise snap open within one picture. */
const share=(a,b,x)=>{const k=x<=a?0:x>=b?1:(x-a)/(b-a);return k*k*(3-2*k);};
/** Parts of the way of a gear, from up to down: the hydraulic doors open, the leg swings, the doors close again. */
export const GEAR_DOOR=.2;
/** Where leg (0 up, 1 down) and hydraulic doors (0 closed, 1 open) are at a position of the gear. Written into out. */
export function gearStage(position,out={}){
  out.leg=share(GEAR_DOOR,1-GEAR_DOOR,position);
  out.door=Math.min(share(0,GEAR_DOOR,position),1-share(1-GEAR_DOOR,1,position));
  return out;
}
