// SPDX-License-Identifier: GPL-2.0-only
// What stands behind the fan cowls: the fan case and the units, pipes and wires on it, the same on both engines. That a
// LEAP-1A has these units, and that the oil tank is reached from the right, is published; forms, sizes and routes are by
// eye (示意). Nothing here is copied from a drawing or a photograph.
import {COWL,around} from "../../src/access-parts.mjs";
import {PALE,STEEL,roofLining} from "./cowls.mjs";
import {add,facing,loft,paintOf,pipe,rod,solid} from "./shapes.mjs";

const PRIMER=paintOf([136,140,112],[.62,0],"primer"),CASE=paintOf([112,114,115],[.5,.45],"fan case"),CAST=paintOf([150,152,152],[.48,.85],"cast"),DARK=paintOf([34,35,36],[.8,0],"rubber"),
  HARNESS=paintOf([60,58,54],[.78,0],"harness"),BLACK=paintOf([44,46,49],[.55,.1],"unit"),BRASS=paintOf([176,146,92],[.38,.95],"brass"),GLASS=paintOf([112,128,70],[.12,0],"sight gauge"),YELLOW=paintOf([196,160,48],[.6,0],"mark");
const steps=(from,to,n)=>Array.from({length:n+1},(_,k)=>from+(to-from)*k/n);

/** The case as rings of a profile: [x, radius]. */
const PROFILE=[[9.49,1.02],[9.52,1.105],[9.55,1.105],[9.55,1.05],[9.88,1.05],[9.88,1.066],[9.93,1.066],[9.93,1.05],[10.40,1.055],[10.40,1.085],[10.44,1.085],[10.44,1.055],[10.82,1.055],[10.82,1.072],[10.86,1.072],
  [10.86,1.055],[11.0,1.055],[11.0,1.10],[11.03,1.10],[11.045,1.02]];
function fanCase(object,i){
  const centre=COWL.centres[i],out=facing(loft(object,CASE,steps(0,360,60).slice(0,-1).map(a=>PROFILE.map(([x,r])=>around(i,x,a,r))),{round:true,smooth:true}),t=>{
    // Outwards, or along the axis on the sides of a flange: away from the ring in the middle of the material.
    const p=t.corners.reduce((s,c)=>add(s,c.p,1/3),[0,0,0]),near=PROFILE.reduce((s,[x])=>Math.abs(x-p[0])<Math.abs(s-p[0])?x:s,9),flat=t.corners.every(c=>Math.abs(c.p[0]-p[0])<1e-4);
    return flat?[FACES.get(near.toFixed(3))??0,0,0]:[0,p[1]-centre[1],p[2]-centre[2]];
  });
  for(const [x,r] of [[9.535,1.105],[10.42,1.085],[11.015,1.10]])for(const a of steps(0,360,36).slice(0,-1)){
    const s=.012/r*180/Math.PI/1.4;out.push(...solid(object,STEEL,[r-.002,r+.011].map(q=>[[-.008,-s],[-.008,s],[.008,s],[.008,-s]].map(([d,e])=>around(i,x+d,a+e,q)))));
  }
  return out;
}
/** Walls in front of and behind the space under the cowls, and the skin above it. They follow the nacelle, which differs from side to side. */
function frame(object,i,radius){
  const out=roofLining(object,i,radius);
  for(const [x,way] of [[COWL.front+.004,1],[COWL.rear-.004,-1]])out.push(...facing(loft(object,PRIMER,steps(0,360,60).slice(0,-1).map(a=>[around(i,x,a,.995),around(i,x,a,radius(x,a)-.002)]),{round:true}),()=>[way,0,0]));
  return out;
}
/** Which way the flat side of a flange at this x looks. */
const FACES=new Map([[9.55,1],[9.88,-1],[9.93,1],[10.40,-1],[10.44,1],[10.82,-1],[10.86,1],[11.0,-1]].map(([x,w])=>[x.toFixed(3),w]));

/** Bent box with broken edges, between two x, two angles and two radii. */
function shell(object,paint,i,[x0,x1],[a0,a1],[r0,r1],edge=.02){
  const deg=edge/r1*180/Math.PI,ring=(a,s)=>[[x0+s,r0],[x0+s,r1-edge],[x0+edge+s,r1-s],[x1-edge-s,r1-s],[x1-s,r1-edge],[x1-s,r0]].map(([x,r])=>around(i,x,a,r));
  return solid(object,paint,[ring(a0,edge),...steps(a0+deg,a1-deg,Math.max(1,Math.round((a1-a0)/8))).map(a=>ring(a,0)),ring(a1,edge)],{smooth:true});
}
/** Round unit along the engine. */
const barrel=(object,paint,i,a,r,[x0,x1],radii,sides=14)=>rod(object,paint,around(i,x0,a,r),around(i,x1,a,r),radii,sides);

export function accessories(radii){
  const out=[];
  for(const i of [0,1]){
    const n=i+1,name=part=>part+n,at=(x,a,r)=>around(i,x,a,r),put=(...lists)=>{for(const l of lists)out.push(...l);};
    put(fanCase(name("FanCase"),i),frame(name("CowlFrame"),i,radii[i]));
    // Gearbox along the bottom, with pads and covers.
    const gear=name("Gearbox");
    put(shell(gear,CAST,i,[10.47,10.74],[142,221],[1.058,1.172],.022),shell(gear,CAST,i,[10.52,10.69],[150,164],[1.16,1.186],.01),shell(gear,CAST,i,[10.52,10.69],[196,210],[1.16,1.186],.01));
    for(const a of [147,158,170,182,194,206,216])put(barrel(gear,CAST,i,a,1.115,[10.735,10.775],[[0,.05],[.7,.05],[1,.042]],12));
    for(const a of [152,167,178,190,203,214])put(barrel(gear,STEEL,i,a,1.176,[10.60,10.61],[[0,.012],[1,.012]],6));
    // Units on its front face.
    put(barrel(name("EngineGenerator"),CAST,i,157,1.118,[10.10,10.475],[[0,.030],[.04,.058],[.40,.060],[.41,.068],[.47,.068],[.48,.060],[.93,.060],[.94,.068],[1,.068]],16));
    put(barrel(name("EngineGenerator"),GLASS,i,151,1.170,[10.30,10.33],[[0,.010],[1,.010]],8));
    put(barrel(name("EngineStarter"),CAST,i,206,1.118,[10.20,10.475],[[0,.052],[.06,.060],[.35,.062],[.36,.045],[.62,.045],[.63,.064],[1,.064]],16));
    put(barrel(name("EnginePump"),BLACK,i,181,1.115,[10.22,10.475],[[0,.028],[.05,.044],[.55,.046],[.56,.054],[1,.054]],12));
    put(barrel(name("EnginePump"),BLACK,i,192,1.112,[10.33,10.475],[[0,.030],[.08,.036],[1,.036]],10));
    // Oil tank on the right, behind the oil door: cap, sight gauge, straps.
    const tank=name("OilTank");
    put(shell(tank,CAST,i,[9.74,10.33],[-112,-66],[1.066,1.168],.035));
    for(const x of [9.84,10.23])put(shell(tank,STEEL,i,[x,x+.03],[-113,-65],[1.06,1.174],.004));
    put(rod(tank,BRASS,at(10.10,-79,1.16),at(10.10,-79,1.196),[[0,.044],[.4,.044],[.45,.036],[1,.036]],14),solid(tank,YELLOW,[10.094,10.106].map(x=>[[-80.4,1.194],[-80.4,1.202],[-77.6,1.202],[-77.6,1.194]].map(([a,r])=>at(x,a,r)))));
    put(solid(tank,STEEL,[10.17,10.215].map(x=>[[-89.5,1.16],[-89.5,1.174],[-78,1.174],[-78,1.16]].map(([a,r])=>at(x,a,r)))),solid(tank,GLASS,[10.182,10.203].map(x=>[[-88.6,1.17],[-88.6,1.177],[-79,1.177],[-79,1.17]].map(([a,r])=>at(x,a,r)))));
    // Computer on the left, on rubber feet, with its plugs.
    const box=name("EngineComputer");
    put(shell(box,BLACK,i,[9.99,10.35],[44,72],[1.075,1.150],.008));
    for(const a of steps(47,69,7))put(solid(box,BLACK,[10.01,10.33].map(x=>[[-.35,1.146],[-.35,1.158],[.35,1.158],[.35,1.146]].map(([d,r])=>at(x,a+d,r)))));
    for(const a of steps(48,68,4))put(barrel(box,BRASS,i,a,1.112,[9.945,9.995],[[0,.017],[.5,.017],[.55,.021],[1,.021]],8));
    // Pipes and wires: [x, degrees, metres above the case].
    const run=(paint,size,list,sides=6)=>put(pipe(name(paint===HARNESS?"EngineHarness":"EnginePipes"),paint,list.map(([x,a,h])=>at(x,a,1.055+h)),size,sides));
    const arc=(x,from,to,h)=>steps(from,to,Math.max(1,Math.round(Math.abs(to-from)/18))).map(a=>[x,a,h]);
    run(PALE,.036,[[11.0,-17,.06],[10.95,-24,.06],...arc(10.93,-36,-118,.055),[10.88,-134,.065],[10.62,-138.5,.075],[10.36,-141,.075],[10.30,-148,.066]],10);           // air for the starter
    run(PALE,.026,[[11.0,20,.05],[10.94,25,.05],[10.55,29,.05],[10.0,30,.05],[9.72,31,.05],[9.56,31,.06]],8);                                                             // hot air for the inlet lip
    for(const [k,x] of [10.88,10.915,10.95].entries())run(STEEL,.0105,[[10.66,139,.05],[x-.04,136,.05],...arc(x,128-k*2,34-k*3,.03),[11.0,30-k*3,.03]]);                    // fuel
    run(STEEL,.014,[[10.30,-110,.035],[10.38,-114,.03],...arc(10.41+.02,-122,-134,.03),[10.50,-139,.05]]);run(STEEL,.011,[[10.33,-100,.05],[10.46,-104,.03],[10.52,-120,.03],[10.56,-139,.05]]); // oil
    run(STEEL,.012,[[10.20,157,.12],[10.06,154,.05],...arc(9.99,146,96,.025),[9.86,90,.025],[9.60,88,.03]]);run(STEEL,.012,[[10.16,152,.10],[10.02,149,.04],...arc(9.955,142,98,.025),[9.82,93,.025],[9.60,91.5,.03]]);
    run(HARNESS,.015,[...arc(9.66,22,176,.022)]);run(HARNESS,.012,[...arc(9.70,-22,-150,.02),[9.80,-160,.03],[10.2,-166,.04]]);                                          // wires around the case
    run(HARNESS,.011,[[9.94,52,.057],[9.86,52,.05],[9.72,56,.024],[9.66,62,.024]]);run(HARNESS,.011,[[9.94,58,.057],[9.84,59,.05],[9.72,66,.024],[9.66,74,.024]]);
      run(HARNESS,.009,[[9.94,63,.057],[9.82,64,.045],[9.80,80,.02],[9.80,110,.02],[9.90,132,.02],[10.12,143,.03]]);
    run(HARNESS,.012,[[11.0,12,.03],[10.75,14,.03],[10.5,18,.02],[10.42,40,.04],[10.38,50,.05]]);
    for(const a of [40,64,90,114,138,162])put(shell(name("EngineHarness"),DARK,i,[9.642,9.678],[a,a+1.6],[1.05,1.098],.004));
    for(const a of [48,72,96,118])put(shell(name("EnginePipes"),STEEL,i,[10.865,10.965],[a,a+1.4],[1.05,1.10],.004));
    for(const a of [-50,-78,-106])put(shell(name("EnginePipes"),STEEL,i,[10.885,10.975],[a,a+1.6],[1.05,1.15],.004));
  }
  return out;
}
