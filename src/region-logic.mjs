// SPDX-License-Identifier: GPL-2.0-only
// Where things are in a region: latitude and longitude, metres in the region, and metres at an airport. Pure rules,
// shared by the builder of the ground, the page and the tests. It knows nothing of tiles.
//
// Region metres: x east, y north, on a transverse Mercator projection of the WGS 84 ellipsoid with scale 1 on the
// middle meridian. 120 km away from that meridian lengths are 0.02 % too long, which nobody can see.
// Heights are metres above mean sea level. Not for navigation.
const RAD=Math.PI/180,A=6378137,F=1/298.257223563,E=Math.sqrt(F*(2-F));
// Krüger's series in the third flattening; good to far below a millimetre within the width of a region.
const N=F/(2-F),N2=N*N,N3=N2*N,N4=N3*N,RECTIFYING=A/(1+N)*(1+N2/4+N4/64);
const ALPHA=[N/2-2*N2/3+5*N3/16+41*N4/180,13*N2/48-3*N3/5+557*N4/1440,61*N3/240-103*N4/140,49561*N4/161280];
const BETA=[N/2-2*N2/3+37*N3/96-N4/360,N2/48+N3/15-437*N4/1440,17*N3/480-37*N4/840,4397*N4/161280];
const DELTA=[2*N-2*N2/3-2*N3+116*N4/45,7*N2/3-8*N3/5-227*N4/45,56*N3/15-136*N4/35,4279*N4/630];

/** Transverse Mercator: forward(lon,lat) gives [x,y] in metres, inverse(x,y) gives [lon,lat] in degrees. */
export function createProjection({lon0,lat0=0,scale=1,x0=0,y0=0}){
  const k=RECTIFYING*scale;
  const raw=(lon,lat)=>{
    const s=Math.sin(lat*RAD),t=Math.sinh(Math.atanh(s)-E*Math.atanh(E*s)),l=(lon-lon0)*RAD;
    const xi=Math.atan2(t,Math.cos(l)),eta=Math.asinh(Math.sin(l)/Math.hypot(t,Math.cos(l)));
    let x=eta,y=xi;
    ALPHA.forEach((a,i)=>{const j=2*(i+1);x+=a*Math.cos(j*xi)*Math.sinh(j*eta);y+=a*Math.sin(j*xi)*Math.cosh(j*eta);});
    return [k*x,k*y];
  };
  const south=raw(lon0,lat0)[1]-y0;
  return {
    forward(lon,lat){const [x,y]=raw(lon,lat);return [x+x0,y-south];},
    inverse(x,y){
      const eta=(x-x0)/k,xi=(y+south)/k;let e=eta,q=xi;
      BETA.forEach((b,i)=>{const j=2*(i+1);q-=b*Math.sin(j*xi)*Math.cosh(j*eta);e-=b*Math.cos(j*xi)*Math.sinh(j*eta);});
      const chi=Math.asin(Math.sin(q)/Math.cosh(e));let lat=chi;
      DELTA.forEach((d,i)=>{lat+=d*Math.sin(2*(i+1)*chi);});
      return [lon0+Math.atan2(Math.sinh(e),Math.cos(q))/RAD,lat/RAD];
    }
  };
}

/**
 * An airport in the region. Its own metres are those of src/airport-logic.mjs: u along the runway from the first
 * threshold towards the second, v to the right of it, seen from above. thresholds: [[lat,lon],[lat,lon]], as published.
 */
export function placeAirport(projection,thresholds){
  const [[x,y],[x1,y1]]=thresholds.map(([lat,lon])=>projection.forward(lon,lat)),length=Math.hypot(x1-x,y1-y),e=(x1-x)/length,n=(y1-y)/length;
  return Object.freeze({
    x,y,length,
    /** Direction of u in the region: radians clockwise from north of the grid. */
    bearing:Math.atan2(e,n),
    toRegion:(u,v)=>[x+u*e+v*n,y+u*n-v*e],
    fromRegion:(rx,ry)=>[(rx-x)*e+(ry-y)*n,(rx-x)*n-(ry-y)*e]
  });
}

/** Radius for the curvature of the earth, enlarged by 17 % because the air bends the line of sight down (standard value). */
export const SIGHT_RADIUS=6371000*1.17;
/** Metres by which the ground sinks below the horizontal plane of an observer at this distance. */
export const drop=distance=>distance*distance/(2*SIGHT_RADIUS);
/** Distance of the horizon at sea for eyes at this height. */
export const horizon=height=>Math.sqrt(2*SIGHT_RADIUS*Math.max(0,height));
