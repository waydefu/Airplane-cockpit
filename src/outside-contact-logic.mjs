// SPDX-License-Identifier: GPL-2.0-only
// Where something stands on the ground or hangs low above it, and how much light it keeps away there: at night, and by day under clouds. Pure rules.
// A shadow map is too coarse for this: its texel is as wide as a tyre. People and whole vehicles have theirs from ground-lines.mjs.
//
// Tyres: spacing and width as published for the A320, places as in CHOCKS of ground-layout.mjs. Softness and strength are 示意.
import {CHOCKS,CONES,CONES_TAKEN_AWAY,VEHICLE_IDS} from "./ground-layout.mjs";
import {floodShadow} from "./environment-logic.mjs";
import {GROUND_LEVEL} from "./outside-logic.mjs";
import {BEFORE_TUG} from "./tug-logic.mjs";

/** An overcast day, 示意. shade: strength of the places below against the night, when the lamps light under the aircraft from all sides. The shade of people and vehicles (ground-lines.mjs) is that many metres wider and that much stronger. */
export const CLOUDY=Object.freeze({shade:1.35,wider:.38,deeper:.2});
/** How strong the places are, 1 at night. night: of the lamps on the ground; soft: see cloudShade(). In the sun its shadow does all of it. */
export const contactShade=(night,soft)=>Math.max(floodShadow(night),CLOUDY.shade*soft);
const RAD=Math.PI/180,STAIRS=VEHICLE_IDS.indexOf("stairs");
/** x, z, half length, half width, softness, strength; all in metres of the frame of what they belong to. fades: metres above the ground at which nothing is left. */
const spot=(x,z,half,side,soft,strength,fades=.4)=>({x,z,half,side,soft,strength,fades});
const both=make=>[1,-1].flatMap(make);
const AIRCRAFT=[
  ...both(s=>[spot(2.74,.25*s,.24,.13,.12,.6)]),                                                            // nose wheels
  ...both(s=>[3.34,4.27].map(z=>spot(15.38,z*s,.36,.22,.17,.6))),                                           // main wheels
  spot(14.5,0,14.5,2.3,2.2,.34,9),                                                                          // belly
  ...both(s=>[spot(11.2,5.76*s,2.7,1.35,1.25,.42,5)])                                                       // engines
];
const chock=c=>({...spot(c.x,c.z,.2,c.width/2+.07,.1,.5),gone:"chocks"});
const cone=place=>({...spot(...place,.25,.25,.11,.5),gone:CONES_TAKEN_AWAY.includes(place)?"away":"cones"});
const GROUND=[...CHOCKS.map(chock),...CONES.map(cone)];
// Feet and wheels of the stairs, from scripts/ground/vehicles-at-doors.mjs.
const STEPS=[...both(s=>[3.1,-2.6].map(x=>spot(x,1.15*s,.2,.2,.09,.55))),...both(s=>[2.75,-1.65].map(x=>spot(x,.88*s,.26,.18,.13,.55)))];

/** How many places there are, and how many numbers belong to one: x, z, heading in rad, half length, half width, softness, strength. */
export const CONTACTS=AIRCRAFT.length+GROUND.length+STEPS.length,SPOT=7;

/**
 * Writes all of them into out, those that are gone with a strength of 0. state: of the simulator. ship: {toScene}, see viewer-pose.mjs.
 * boxes: of the vehicles in the order of VEHICLE_IDS, see ground.mjs, or nothing while there is no ground crew.
 */
export function writeContacts(out,{state,ship,boxes}){
  let o=0;
  const put=(x,z,heading,s,strength)=>{out[o]=x;out[o+1]=z;out[o+2]=heading;out[o+3]=s.half;out[o+4]=s.side;out[o+5]=s.soft;out[o+6]=strength;o+=SPOT;};
  const m=ship.toScene.elements,heading=Math.atan2(m[2],m[0]);
  for(const s of AIRCRAFT){
    const above=m[1]*s.x+m[5]*GROUND_LEVEL+m[9]*s.z+m[13]-GROUND_LEVEL;
    put(m[0]*s.x+m[4]*GROUND_LEVEL+m[8]*s.z+m[12],m[2]*s.x+m[6]*GROUND_LEVEL+m[10]*s.z+m[14],heading,s,s.strength*Math.min(1,Math.max(0,1-above/s.fades)));
  }
  // The same rules as GOES in ground-vehicles.mjs.
  const leaving=!!state.departure&&!BEFORE_TUG.includes(state.departure.stage),gone={cones:leaving,away:leaving||!!state.ground.startClearance,chocks:state.departure?.chocks===false};
  for(const s of GROUND)put(s.x,s.z,0,s,boxes&&!gone[s.gone]?s.strength:0);
  const v=boxes?.[STAIRS].place,turn=v?v.heading*RAD:0,c=Math.cos(turn),n=Math.sin(turn);
  for(const s of STEPS)put(v?v.x+s.x*c-s.z*n:0,v?v.z+s.x*n+s.z*c:0,turn,s,v?s.strength:0);
}
