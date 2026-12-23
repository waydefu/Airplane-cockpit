// SPDX-License-Identifier: GPL-2.0-only
// An approach, a landing and the way to the stand for the tests of the sound, because the program has no landing yet. It only
// writes down a believable course of the parts of the state that a landing will have to give; it computes no forces and is no
// model of a landing. The aircraft touches down some 400 m behind the threshold, and `way` begins to grow when it leaves the runway. All values 示意. One step is always .02 s, so every reader of the state sees the same course.
import {advanceFlightControls,selectFlaps} from "../src/flight-controls-logic.mjs";
import {KNOT} from "../src/air-logic.mjs";
import {moveTowards} from "../src/rates-logic.mjs";
import {STRUT_TRAVEL} from "../src/airframe-logic.mjs";
import {withBothEngines} from "./aircraft-kit.mjs";

export const STEP=.02;
const EDGE=.0375; // rad: the nose strut is fully out at this pitch
/** {s, seconds, step()}; stage: approach, flare, rollout, taxi, stand. sink: m/s at contact; wet: weaker brakes. */
export function landingCourse({sink=1,wet=false}={}){
  const s=withBothEngines(),m=s.motion,a=s.airframe;
  Object.assign(m,{phase:"landing",height:240,airspeed:160*KNOT,groundSpeed:158*KNOT,verticalSpeed:-3.7,pitch:.05,pitchRate:0,gear:0,brakes:0,u:-4370,v:0,heading:0,noseWheel:0});
  a.compression=[0,0,0];a.wheelSpeed=[0,0,0];a.gear=[0,0,0];a.reverser=[0,0];s.flapLever=3;s.slats=22;s.flaps=20;
  const course={s,seconds:0,stage:"approach",touched:null,stopped:null,step};
  let still=0;
  const engines=(n1,rate)=>{for(const e of s.engines){e.n1=moveTowards(e.n1,n1,rate*STEP);e.n2=70.2+Math.max(0,e.n1-20.1)*.5723;}};
  function step(){
    const t=course.seconds+=STEP;advanceFlightControls(s,STEP);
    const v0=m.groundSpeed;let slow=0;
    if(course.stage==="approach"){
      m.gear=moveTowards(m.gear,t>2?1:0,STEP/16);if(t>20&&s.flapLever!==4)selectFlaps(s,4);
      m.airspeed=moveTowards(m.airspeed,135*KNOT,.45*STEP);engines(t<2?35:50,6);m.verticalSpeed=-3.7;
      if(m.height<11)course.stage="flare";
    }else if(course.stage==="flare"){
      engines(28,7);m.airspeed=moveTowards(m.airspeed,125*KNOT,.8*STEP);m.verticalSpeed=moveTowards(m.verticalSpeed,-sink,.95*STEP);m.pitch=moveTowards(m.pitch,.09,.02*STEP);
    }else if(course.stage==="rollout"){
      const after=t-course.touched;s.groundSpoilers=v0>20?1:0;
      m.pitchRate=m.pitch>0?-Math.min(.05,.02*after):0;m.pitch=Math.max(0,m.pitch+m.pitchRate*STEP);
      const open=after>1.5&&v0>31;for(const i of [0,1])a.reverser[i]=moveTowards(a.reverser[i],open?1:0,STEP/2);
      engines(a.reverser[0]===1&&v0>36?66:20.1,v0>36?11:9);
      m.brakes=moveTowards(m.brakes,after>2&&v0>9?wet?.45:.6:0,STEP/2);slow=.35+2.6*m.brakes+1.1*a.reverser[0]*(s.engines[0].n1/66);
      if(v0<=8)course.stage="taxi";
    }else if(course.stage==="taxi"){
      s.groundSpoilers=0;still+=STEP;engines(still%20<2.5&&still<45?30:20.1,8);m.noseWheel=Math.max(0,Math.sin(still*.3))*.6*(still<21?1:0);
      m.v=moveTowards(m.v,200,8*STEP);m.way=(m.way||0)+m.groundSpeed*STEP;m.brakes=moveTowards(m.brakes,still>50?.35:0,STEP);slow=still>50?.5:0;
      if(v0===0){course.stage="stand";course.stopped=t;s.engineMasters=[false,false];for(const e of s.engines)Object.assign(e,{phase:"stopping",ff:0});}
    }else for(const e of s.engines){e.n1*=Math.exp(-STEP/9.5);e.n2*=Math.exp(-STEP/9.5);if(e.n2<.5)Object.assign(e,{phase:"off",n1:0,n2:0});}
    if(course.touched===null||m.height>0){
      m.groundSpeed=m.airspeed-4*KNOT;m.height+=m.verticalSpeed*STEP;
      if(m.height<=0){m.height=0;m.verticalSpeed=0;course.stage="rollout";}
      if(m.height<STRUT_TRAVEL[1])course.touched??=t; // the tyres touch before the struts have given way
    }else{m.verticalSpeed=0;m.groundSpeed=Math.max(0,v0-slow*STEP);m.airspeed=m.groundSpeed+4*KNOT;}
    m.accel=(m.groundSpeed-v0)/STEP;m.u+=course.stage==="taxi"?0:m.groundSpeed*STEP;
    const nose=m.height>0?0:Math.max(0,1-m.pitch/EDGE);
    for(let i=0;i<3;i++){
      a.gear[i]=m.gear;const down=i?Math.max(0,1-m.height/STRUT_TRAVEL[1]):nose;
      a.compression[i]=moveTowards(a.compression[i],down,8*STEP);
      a.wheelSpeed[i]=moveTowards(a.wheelSpeed[i],down?m.groundSpeed:0,down?400*STEP:10*STEP);
    }
    return course.stage!=="stand"||t-course.stopped<50;
  }
  return course;
}
