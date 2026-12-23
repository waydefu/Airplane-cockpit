// SPDX-License-Identifier: GPL-2.0-only
// A course for what happens at a landing, until the rules of a real one exist: the last seconds of an approach, touchdown,
// spoilers, brakes, and the first metres of the taxi. A function of the aircraft's time alone, t = 0 when the tyres touch.
// 示意: speeds and times are usual ones, nothing here flies. It only feeds airframe-motion-logic.mjs and airframe-logic.mjs.
import {GRAVITY,REPORTED,airAt,indicated} from "../src/air-logic.mjs";
import {STRUT_TRAVEL} from "../src/airframe-logic.mjs";
import {liftOf} from "../src/flight-logic.mjs";

const RAD=Math.PI/180,STEP=1/400,START=-12,END=40,MASS=62000,air=airAt(REPORTED,0);
const smooth=(a,b,x)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k);};
const wantedAccel=t=>-.5*smooth(-3,0,t)-2.55*smooth(1.5,4,t);

/** sink: m/s when the tyres touch. Returns at(t): {flight, motion}: for airframe-motion-logic.mjs, and what writeAirframe() reads. */
export function landing({sink=1}={}){
  const rows=[];let v=70,way=12000;
  for(let t=START;t<=END;t+=STEP){
    const accel=v<=8?0:wantedAccel(t);rows.push([v,way,accel]);
    v=Math.max(8,v+accel*STEP);way+=v*STEP;
  }
  const stroke=2*STRUT_TRAVEL[1]/sink;           // s in which the struts take up the rest of the sink rate
  const heightAt=t=>t>=stroke?0:t>=0?STRUT_TRAVEL[1]*(1-t/stroke)**2
    :STRUT_TRAVEL[1]-sink*t+(t<-4?(3.6-sink)*(-t-2):(3.6-sink)*t*t/8);
  const pitchAt=t=>5*RAD*(1-smooth(1.2,4.5,t));
  return t=>{
    const x=Math.min(rows.length-1.001,Math.max(0,(t-START)/STEP)),i=Math.floor(x),row=rows[i].map((a,k)=>a+(rows[i+1][k]-a)*(x-i));
    const [speed,rolled,accel]=row,height=heightAt(t),pitch=pitchAt(t),spoilers=smooth(.4,1.8,t);
    const motion={phase:t<0?"approach":"landing",groundSpeed:speed,airspeed:speed+REPORTED.headwind,height,accel,gear:1,noseWheel:0,plan:null,
      verticalSpeed:(heightAt(t+.005)-heightAt(t-.005))/.01,pitch,pitchRate:(pitchAt(t+.005)-pitchAt(t-.005))/.01};
    // On the approach the wings carry the weight; on the ground what is left at this speed and with the spoilers out.
    const body={slats:27,flaps:40,spoilers,air},there=liftOf({...motion,height:0},body)/liftOf({...motion,height:0,airspeed:70+REPORTED.headwind,pitch:5*RAD},{...body,spoilers:0});
    const flight={rolled,speed,airspeed:motion.airspeed,indicated:indicated(motion.airspeed,air),height,sink:-motion.verticalSpeed,pitch,pitchRate:motion.pitchRate,
      lift:MASS*GRAVITY*Math.min(1,there),spoilers,flaps:1,n1:[30,30],heading:92.22,pavement:speed>8.01?"runway":"slabs",lampsFrom:0,centred:true,backwards:false};
    return {flight,motion};
  };
}
