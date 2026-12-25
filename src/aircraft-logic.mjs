// SPDX-License-Identifier: GPL-2.0-only
// Motion of the outside aircraft between two states of the simulator. Pure, no three.js.
//
// States arrive about four times a second. What is drawn follows them a quarter of a second behind, so movement is
// smooth and never shows more than has really happened. Turning fans, sweeping wipers and flashing lamps are pictures
// of something that is on or off in the state; they run on their own clock.
import {ACCESS_IDS,initialAccess} from "./access-logic.mjs";
import {AIRCRAFT_PARTS,uncovered,writePartPose} from "./aircraft-parts.mjs";
import {ROLLING_RADIUS,doorsShut} from "./aircraft-gear.mjs";
import {airframeOf,parkedAirframe} from "./aircraft-moves-logic.mjs";
import {wiperSpeed} from "./exterior-lights-logic.mjs";
import {LAMPS} from "./aircraft-lamps.mjs";
import {DOOR_IDS} from "./doors-logic.mjs";
import {SPOILERS} from "./flight-controls-logic.mjs";

const FOLLOW=.25;            // seconds between two states, see app.mjs
const FAN_RPM=3856;          // N1 at 100 %, EASA TCDS E.110 for the LEAP-1A; 3894 rpm is its limit of 101 %
/** Between these N1 in percent a blurred disc takes the place of the blades, which pass faster than pictures change. */
export const BLUR=[3,8];     // 示意
const DISC_TURNS=1.4;        // the mark on the blurred spinner turns this often per second; the true speed would flicker (示意)
const WIPER_SECONDS=[0,1.4,.85]; // for one sweep there and back: slow, fast (示意)
/**
 * Numbers of the state that are followed evenly: how to read each from a state and write it into what is shown.
 * turns: how fast something round turns. It looks the same from all sides, so its shadow stays as it is.
 */
const number=(holder,key,turns=false)=>({read:s=>holder(s)[key],write:(s,v)=>{holder(s)[key]=v;},turns});
const FOLLOWED=[
  ...["slats","flaps","aileronDroop","elevatorDroop"].map(key=>number(s=>s,key)),
  ...SPOILERS.map((_,i)=>number(s=>s.spoilers,i)),...DOOR_IDS.map(id=>number(s=>s.doors,id)),...ACCESS_IDS.map(id=>number(s=>s.access.at,id)),number(s=>s.apu,"flap"),...[0,1].map(i=>number(s=>s.engines[i],"n1",true)),
  ...["gear","compression","wheelSpeed"].flatMap(key=>[0,1,2].map(i=>number(s=>airframeOf(s)[key],i,key==="wheelSpeed"))),
  ...["elevator","aileron","reverser"].flatMap(key=>[0,1].map(i=>number(s=>airframeOf(s)[key],i))),
  ...["noseWheel","stabiliser","rudder","outflow","alpha"].map(key=>number(airframeOf,key))
];

export function createMotion({calm=false}={}){
  const shown={
    slats:0,flaps:0,spoilers:SPOILERS.map(()=>0),aileronDroop:0,elevatorDroop:0,apu:{flap:0},access:initialAccess(),externalConnected:false,
    doors:Object.fromEntries(DOOR_IDS.map(id=>[id,0])),engines:[{n1:0},{n1:0}],exteriorLights:{landing:[0,0]},airframe:parkedAirframe()
  };
  const from=new Float64Array(FOLLOWED.length),to=new Float64Array(FOLLOWED.length),n1=i=>shown.engines[i].n1;
  const motion={fan:[0,0],disc:[0,0],blur:[0,0],wiper:[0,0],wheel:[0,0,0]},phase=[0,0],speed=[0,0];
  // Parts that follow a switch need their own time: where they started, and how far they are.
  const poses=AIRCRAFT_PARTS.map(({axis})=>({angle:0,x:0,y:0,z:0,ax:axis[0],ay:axis[1],az:axis[2]})),goal={angle:0,x:0,y:0,z:0};
  const slow=AIRCRAFT_PARTS.map((part,i)=>part.seconds?{part,out:poses[i],start:{angle:0,x:0,y:0,z:0},goal:{angle:0,x:0,y:0,z:0},k:1}:null);
  const shut=[0,0,0];
  let clock=FOLLOW,known=false,moving=false,casts=false;

  function write(k){for(let i=0;i<to.length;i++)FOLLOWED[i].write(shown,from[i]+(to[i]-from[i])*k);}
  return {
    parts:AIRCRAFT_PARTS,poses,
    /** How far the doors that hang on the nose, left and right leg are shut, 0 to 1. */
    shut,
    /** True while something is under way that changes the shadow: not fans, wipers and rolling wheels, however fast. */
    get moving(){return moving&&casts;},
    get known(){return known;},
    setState(state){
      let changed=false;casts=!known;
      for(let i=0;i<to.length;i++){
        const v=FOLLOWED[i].read(state);from[i]=known?FOLLOWED[i].read(shown):v;if(v!==from[i]){changed=true;if(!FOLLOWED[i].turns)casts=true;}to[i]=v;
      }
      shown.externalConnected=state.externalConnected;
      shown.exteriorLights.landing[0]=state.exteriorLights.landing[0];shown.exteriorLights.landing[1]=state.exteriorLights.landing[1];
      for(const s of slow){
        if(!s)continue;
        writePartPose(s.part,shown,motion,goal);
        if(goal.angle===s.goal.angle&&goal.x===s.goal.x&&goal.y===s.goal.y&&goal.z===s.goal.z){if(s.k<1)casts=true;continue;}
        Object.assign(s.start,s.out);Object.assign(s.goal,goal);s.k=known?0:1;changed=casts=true;
        if(!known)Object.assign(s.out,goal);
      }
      speed[0]=wiperSpeed(state,0);speed[1]=wiperSpeed(state,1);
      if(changed||!known){clock=known?0:FOLLOW;moving=true;}
      known=true;
    },
    /** Moves on by dt seconds and writes all poses. Returns true if anything has to be drawn again. */
    update(dt){
      if(!known)return false;
      let busy=moving;
      if(moving){
        clock+=dt;const k=Math.min(1,clock/FOLLOW);write(k);moving=k<1;
        for(const s of slow){
          if(!s||s.k>=1)continue;
          s.k=Math.min(1,s.k+dt/s.part.seconds);const e=s.k*s.k*(3-2*s.k);
          for(const f of ["angle","x","y","z"])s.out[f]=s.start[f]+(s.goal[f]-s.start[f])*e;
          if(s.k<1)moving=true;
        }
      }
      for(let i=0;i<2;i++){
        motion.blur[i]=Math.min(1,Math.max(0,(n1(i)-BLUR[0])/(BLUR[1]-BLUR[0])));
        if(n1(i)>.05&&!calm){
          motion.fan[i]=(motion.fan[i]+n1(i)/100*FAN_RPM/60*360*dt)%360;motion.disc[i]=(motion.disc[i]+DISC_TURNS*360*dt)%360;busy=true;
        }
        // A wiper that is switched off finishes its sweep.
        if(speed[i]||phase[i]){
          const next=phase[i]+dt/WIPER_SECONDS[speed[i]||1];
          phase[i]=next>=1?(speed[i]?next%1:0):next;motion.wiper[i]=.5-.5*Math.cos(phase[i]*2*Math.PI);busy=true;
        }
      }
      // Seen from outside a wheel turns by the way it has rolled, whatever the time between two pictures.
      if(!calm)for(let i=0;i<3;i++){
        const v=shown.airframe.wheelSpeed[i];if(v){motion.wheel[i]=(motion.wheel[i]+v*dt/ROLLING_RADIUS[i]*180/Math.PI)%360;busy=true;}
      }
      if(busy){
        for(let i=0;i<poses.length;i++)if(!slow[i])writePartPose(AIRCRAFT_PARTS[i],shown,motion,poses[i]);
        for(let i=0;i<3;i++)shut[i]=doorsShut(shown,i);
      }
      return busy;
    },
    /** What lies under a closed cover costs nothing. Blades until the disc has covered them, the disc once it has begun to. */
    visible(part){return part.fan===undefined?uncovered(part,shown):(part.disc?n1(part.fan)>BLUR[0]:n1(part.fan)<BLUR[1]);}
  };
}

// Flash patterns, seconds: start and end of each flash within a period. LED lamps switch hard. 示意: the period is
// inside the 40 to 100 flashes a minute of CS 25.1401, the double flash is by eye.
const BEACON={period:1.05,flashes:[[0,.1]]},STROBE={period:1.15,flashes:[[.5,.55],[.62,.67]]};
const lit=(pattern,t)=>{const x=t%pattern.period;return pattern.flashes.some(([a,b])=>x>=a&&x<b);};

/**
 * Which lamps are bright at time t (seconds): brightness from 0 to 1 for every name in LAMPS, written into out.
 * light is what exteriorLighting() returns, cabin and cockpit are the brightness of the cabin and of the dome light. calm: no flashing. noseGear: it is down;
 * its lamps go out when it is retracted.
 */
export function lampLevels(light,{cabin,cockpit,calm=false,noseGear=true},t,out){
  const beacon=light.beacon&&(calm||lit(BEACON,t)),strobe=light.strobe&&(calm||lit(STROBE,t));
  const level={
    navRed:light.nav,navGreen:light.nav,navWhite:light.nav,strobe,beaconTop:beacon,beaconBottom:beacon,
    landingLeft:light.landingLeft,landingRight:light.landingRight,taxi:noseGear&&light.nose>0,takeoff:noseGear&&light.nose>1,turnoff:noseGear&&light.turnoff,
    wingScan:light.wing,cabin,cockpit
  };
  for(let i=0;i<LAMPS.length;i++)out[i]=+level[LAMPS[i]];
  return out;
}
