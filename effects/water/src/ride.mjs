// SPDX-License-Identifier: GPL-2.0-only
// Where the aircraft is on the test page: on runway 10 or in the air, at any speed. No GL: runs in node.
const RAD=Math.PI/180,KT=.514444,H=92*RAD,S=Math.sin(H),C=-Math.cos(H);
const along=(a,y,pitch=0)=>({x:a*S+300*C,y,z:a*C-300*S,heading:92,pitch,roll:0});
/** mode: "stand" at the stand, not moving over the ground (speed is then only the air over the glass), "ground" the runway, "air" 1,000 ft in a gentle turn, "approach" down the slope of 3 degrees to runway 10. */
export function createRide(){
  const r={mode:"ground",v:0,a:-1000,far:5200,turn:.35,hop:false,
    /** Real seconds on. */
    pass(dt){if(r.mode==="stand")return;const m=r.v*KT*dt;if(r.mode==="ground"){r.a+=m;if(r.a>1150){r.a=-1000;r.hop=true;}}else if(r.mode==="approach"){r.far-=m;if(r.far<350){r.far=5200;r.hop=true;}}else r.turn+=m/4200;},
    pose(){if(r.mode==="stand")return {x:0,y:4,z:0,heading:150,pitch:0,roll:0};if(r.mode==="ground")return along(r.a,4);if(r.mode==="approach")return along(-1302+300-r.far,4+(r.far)*Math.tan(3*RAD),2.5);const h=H+r.turn;return {x:1200+4200*(Math.cos(H)-Math.cos(h)),y:305,z:-300+4200*(Math.sin(H)-Math.sin(h)),heading:h/RAD,pitch:3,roll:8};}};
  return r;
}
