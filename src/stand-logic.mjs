// SPDX-License-Identifier: GPL-2.0-only
// Where the world of the parked aircraft lies on the real ground: its origin is the flight deck at the stand. Pure rules.
import {STAND,STAND_LON,STAND_LAT,enuToLonLat,enuToWorld,runwayToEnu,runwayToScene} from "./environment-logic.mjs";
import {createProjection,placeAirport} from "./region-logic.mjs";
import {airportHeight} from "./ground-height-logic.mjs";

/** Where nobody has built houses: middle and half of its size along and beside the runway, metres from the middle of the runway. Read off roughly (示意). */
const FIELD={along:0,right:150,half:[1500,330]};
/**
 * index: the index file of the region. As createLand() in land.mjs wants it, and also `apron`: metres of the stand above
 * the sea, and `field`: the airport as a box in the world, with its runway: [to the right of the middle
 * of the box, half length, half width].
 */
export function placeStand(index){
  const projection=createProjection(index.projection),airport=index.airports[STAND.icao],runway=placeAirport(projection,airport.thresholds);
  const [x,y]=projection.forward(STAND_LON,STAND_LAT),[x1,y1]=projection.forward(...enuToLonLat(1000,0)),long=Math.hypot(x1-x,y1-y),e=(x1-x)/long,n=(y1-y)/long;
  // North of the grid is not quite true north: turn the two directions of the world by the difference.
  const [ex,,ez]=enuToWorld(1,0,0),[nx,,nz]=enuToWorld(0,1,0),apron=airportHeight({...airport,length:runway.length},runway.fromRegion(x,y)[0]);
  const [fx,,fz]=enuToWorld(...runwayToEnu(...runwayToScene([STAND.runwayLength/2+FIELD.along,FIELD.right])),0),[ax,,az]=enuToWorld(...runwayToEnu(1,0),0);
  return {x,y,east:[e*ex-n*nx,e*ez-n*nz],height:apron-STAND.groundY,apron,field:{x:fx,z:fz,axis:[ax,az],half:FIELD.half,runway:[-FIELD.right,runway.length/2,STAND.runwayWidth/2]}};
}
