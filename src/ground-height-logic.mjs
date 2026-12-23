// SPDX-License-Identifier: GPL-2.0-only
// How high the ground is at a place, for the radio altimeter and for landing. Inside an airport only the published heights
// of the airport count, not the satellite's: both together would let the wheels float or sink. Pure rules.
import {CELLS,ROW} from "./land-pack-logic.mjs";
import {tileAt,tileSquare,parentKey} from "./land-tiles-logic.mjs";
import {placeAirport} from "./region-logic.mjs";

/** Metres above the sea of an airport's level ground: a line from one threshold to the other, continued beyond them. */
export function airportHeight({elevations:[a,b],length},u){return a+(b-a)*Math.max(0,Math.min(1,u/length));}
/** Between the four heights around a place; x and y in cells from the north-west corner of a tile (0…CELLS). */
export function tileHeight(heights,x,y){
  const c=Math.min(CELLS-1,Math.max(0,Math.floor(x))),r=Math.min(CELLS-1,Math.max(0,Math.floor(y))),u=x-c,v=y-r,k=(r+1)*ROW+c+1;
  return (heights[k]*(1-u)+heights[k+1]*u)*(1-v)+(heights[k+ROW]*(1-u)+heights[k+ROW+1]*u)*v;
}

/**
 * index: the index file of the region. projection: src/region-logic.mjs. catalogue: src/land-tiles-logic.mjs.
 * tile(key): a tile from src/land-pack-logic.mjs that is at hand, or nothing.
 * The result takes region metres and gives {height, source, level}: source is "airport", "tile" or "sea"; null where no
 * tile is at hand yet. level tells how fine the tile is; the finest at hand is used.
 */
export function createGroundHeight({index,projection,catalogue,tile}){
  const airports=Object.entries(index.airports).map(([icao,a])=>{const place=placeAirport(projection,a.thresholds);return {icao,...a,place,length:place.length};});
  const outside=([from,to],x)=>Math.max(from-x,0,x-to);
  return (x,y)=>{
    for(const a of airports){
      const [u,v]=a.place.fromRegion(x,y);
      if(!outside(a.flat.u,u)&&!outside(a.flat.v,v))return {height:airportHeight(a,u),source:"airport",airport:a.icao};
    }
    const {grid}=catalogue;
    for(let key=tileAt(grid,grid.levels-1,x,y),level=grid.levels-1;key;key=parentKey(key),level--){
      const state=catalogue.state(key);if(state==="sea")return {height:0,source:"sea"};
      const data=state&&tile(key);if(!data)continue;
      const {west,north,size}=tileSquare(grid,key);
      return {height:tileHeight(data.heights,(x-west)/size*CELLS,(north-y)/size*CELLS),source:"tile",level};
    }
    return null;
  };
}
