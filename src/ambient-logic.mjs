// SPDX-License-Identifier: GPL-2.0-only
// Whether what moves outside by itself, clouds, traffic and flashing lamps, looks different from the last picture. Pure
// rules, tested in Node: a calm scene costs no pictures, and nothing that can be seen stands still because of it.
const TURN=2*Math.PI;
/** Smallest movement worth a picture, in device pixels at the edge of the picture, where everything moves fastest, and the smallest change of a lamp next to its full brightness. */
export const LEAST_PIXELS=.5,LEAST_GLOW=.03;
const HEIGHT=3.4; // metres, of the tallest vehicle
/** Seconds between two pictures for the sake of the cars on the motorway alone: they are far away, and 30 pictures a second would cost the battery. */
export const ROAD_EVERY=.1;
const HALO=.06; // radians around a lamp that its glow may cover on the smallest picture
const fract=x=>x-Math.floor(x),smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};

/** Kinds of lamps that change by themselves; see POINT_VS in environment-shaders.mjs, which draws them. */
export const FLASHING=Object.freeze([2,4,6]);
/** Brightness of a flashing lamp as that shader has it. on: how far the lamps of the airport are switched on, 0 to 1. */
export function glow(kind,phase,time,on){
  if(kind===2){const t=fract(time*.72+phase);return Math.max(on,.55)*smooth(.80,.88,t)*(1-smooth(.93,1,t))*2.2;}
  if(kind===4)return fract(time*2-phase*.5)>=.94?on*2.5:0;
  if(kind===6)return on*(1-smooth(0,.10,Math.abs(fract(time*.125+phase)-.5)))*2.6;
  return on;
}
/** From the file of the airport: position and info hold three numbers for each lamp. */
export function flashingLamps(position,info){
  const out=[];
  for(let i=0;i<info.length;i+=3)if(FLASHING.includes(Math.round(info[i+1])))
    out.push({x:position[i],y:position[i+1],z:position[i+2],kind:Math.round(info[i+1]),phase:info[i+2],drawn:-1});
  return out;
}

/** Remembers the last picture. movers: [{x, z, radius}], kept up to date by the caller; y: the ground they are on. */
export function createAmbient(){
  let lamps=[],movers=[],shown=[],road=[],roadAt=NaN,cloudsAt=NaN;
  return {
    setLamps(list){lamps=list;},
    /** Corners of the motorway, three numbers each: cars with lamps drive along it. */
    setRoad(way){road=way;},
    setMovers(list){movers=list;shown=list.map(()=>({x:NaN,z:NaN,turn:NaN}));},
    /**
     * outlook: see outlook-logic.mjs, or null when everything may be in view. drift: of the clouds overhead, as a share of a turn;
     * the lower they stand in the sky, the slower they seem.
     */
    differs({time,on,drift,y},outlook){
      if(outlook&&!outlook.open)return false;
      const pixels=outlook?.pixels||1000,eye=outlook?.eye,far=p=>eye?Math.hypot(p.x-eye[0],p.z-eye[2]):1;
      if(!(Math.abs(drift-cloudsAt)*TURN*pixels*(outlook?.up??1)<LEAST_PIXELS))return true;
      for(const lamp of lamps)
        if(Math.abs(glow(lamp.kind,lamp.phase,time,on)-lamp.drawn)>LEAST_GLOW&&(!outlook||outlook.sees(lamp.x,lamp.y,lamp.z,3+HALO*far(lamp))))return true;
      if(on>.02&&road.length&&!(Math.abs(time-roadAt)<ROAD_EVERY))
        for(let i=0;i<road.length;i+=3)if(!outlook||outlook.sees(road[i],road[i+1],road[i+2],90))return true;
      for(let i=0;i<movers.length;i++){
        const m=movers[i],s=shown[i],moved=Math.hypot(m.x-s.x,m.z-s.z)+Math.abs(m.turn-s.turn)*m.radius;
        if(!(moved/Math.max(1,far(m)-m.radius)*pixels<LEAST_PIXELS)&&(!outlook||outlook.sees(m.x,y+HEIGHT/2,m.z,m.radius,HEIGHT/2)))return true;
      }
      return false;
    },
    /** Call when a picture with the outside in it has been drawn. */
    drawn({time,on,drift}){
      cloudsAt=drift;roadAt=time;
      for(const lamp of lamps)lamp.drawn=glow(lamp.kind,lamp.phase,time,on);
      movers.forEach((m,i)=>{const s=shown[i];s.x=m.x;s.z=m.z;s.turn=m.turn;});
    }
  };
}
