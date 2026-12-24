// SPDX-License-Identifier: GPL-2.0-only
// What the outside camera has to keep out of on the way to the runway: the buildings and the parked aircraft that lie within its reach.
// Pure data in the runway frame of airport-logic.mjs. They follow what is drawn: scripts/airport-plan.mjs has the outlines and heights,
// PARKED in scripts/build-terrain.mjs the aircraft. tests/outside-solids.test.mjs compares all of it with the file of the airport.
import {STANDS} from "./airport-logic.mjs";
import {parkedAt} from "./aircraft-size-logic.mjs";
import {poseMatrix} from "./pose-logic.mjs";
import {runwayPose} from "./environment-logic.mjs";

/** Boxes: one wall from `from` to `to`, `depth` metres to its right, `height` above the apron. */
export const BUILDINGS=Object.freeze([
  {id:"beside W",from:[727.9,475.6],to:[777.9,501.6],depth:13.6,height:7},
  {id:"fire station 1",from:[811,512.6],to:[835.4,508.9],depth:9.1,height:6},
  {id:"fire station 2",from:[852.1,510.2],to:[877.4,507.4],depth:11.8,height:8},
  {id:"fire station 3",from:[878.2,507.8],to:[898.3,506.6],depth:14.3,height:8},
  {id:"fire station 4",from:[901.9,506.2],to:[926.7,503.6],depth:12.3,height:7},
  {id:"fire station 5",from:[927.6,507.9],to:[946.2,505.3],depth:40.3,height:7},
  {id:"hangar",from:[950.4,511.4],to:[993.8,508.6],depth:33.8,height:14}
].map(Object.freeze));
/** The same as clampFollowing() in outside-logic.mjs wants them: {place, size, raisedBy} in the scene, like the vehicles. */
export const BUILDING_BOXES=Object.freeze(BUILDINGS.map(({from:[u,v],to:[a,b],depth,height})=>{
  const length=Math.hypot(a-u,b-v),along=Math.atan2(b-v,a-u),[x,z]=runwayPose([(u+a)/2-Math.sin(along)*depth/2,(v+b)/2+Math.cos(along)*depth/2,0],[]);
  const [x0,z0]=runwayPose([u,v,0],[]),[x1,z1]=runwayPose([a,b,0],[]);
  return Object.freeze({place:Object.freeze({x,z,heading:Math.atan2(z1-z0,x1-x0)*180/Math.PI,raise:0}),size:Object.freeze([length,depth,height]),raisedBy:0});
}));

/** The way back of a matrix that only turns and moves. */
function inverse(m){
  const r=[m[0],m[4],m[8],0,m[1],m[5],m[9],0,m[2],m[6],m[10],0];
  return [...r,...[0,1,2].map(i=>-(r[i]*m[12]+r[i+4]*m[13]+r[i+8]*m[14])),1];
}
/** Other aircraft of our size: the matrices between the scene and their own frame, as `ship` has them, and where their main wheels stand. */
export const PARKED_AIRCRAFT=Object.freeze(["90"].map(id=>{
  const {u,v,heading}=parkedAt(STANDS[id]),m=[...poseMatrix({u,v,heading,height:0,pitch:0,roll:0},new Float64Array(16))];
  return Object.freeze({id,u,v,toScene:Object.freeze({elements:m}),toShip:Object.freeze({elements:inverse(m)})});
}));
