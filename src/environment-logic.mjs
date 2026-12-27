// SPDX-License-Identifier: GPL-2.0-only
// Pure environment maths (no "three" import): stand geometry, sun, sky, weather and light weights.
// The scene is illustrative. The date and the moon are chosen for the view, not measured.
import {METRES_PER_DEGREE,OUR_STAND,RUNWAY,fromRunwayFrame,trueBearing} from "./airport-logic.mjs";
import {parkedAt,pointOf} from "./aircraft-size-logic.mjs";

export const RAD=Math.PI/180;
const DECK_AHEAD=15.34; // metres from the main wheels to the flight-deck origin
const DECK=pointOf(parkedAt(OUR_STAND),DECK_AHEAD),CENTRE=fromRunwayFrame([RUNWAY.length/2,0]);
/**
 * Where the scene lies: its origin is the flight deck of an aircraft on stand 88, as published, and it looks along its nose.
 * Everything baked by scripts/build-terrain.mjs is laid out around this place; its axes along and beside the runway have
 * the direction of the runway itself.
 */
export const STAND=Object.freeze({
  icao:"RCSS",id:OUR_STAND.id,trueHeadingDeg:+trueBearing(OUR_STAND.heading).toFixed(6),magneticVariationWest:5,elevationFt:18,
  // Bearing (true), size, elevation, variation and thresholds: Taiwan eAIP RCSS AD 2, effective 2026-10-29.
  runwayBearing:RUNWAY.trueBearing,runwayLength:RUNWAY.length,runwayWidth:RUNWAY.width,
  runwayCentre:Object.freeze({lat:+CENTRE[0].toFixed(7),lon:+CENTRE[1].toFixed(7)}),
  // Metres along the runway bearing / right of it (south), from the runway centre to the flight-deck origin.
  along:DECK[0]-RUNWAY.length/2,right:DECK[1],
  groundY:-4,eyeHeight:4.6
});
const {north:M_LAT,east:M_LON}=METRES_PER_DEGREE;
/** What the flight-deck instruments show: westerly variation is added to the true heading. */
export const magneticHeading=trueDeg=>((trueDeg+STAND.magneticVariationWest)%360+360)%360;
/**
 * The one way from the runway frame of airport-logic.mjs, [u,v], to the axes of a scene, [a,b]: metres along its runwayBearing
 * and to the right of it, from its origin. The two directions need not be the same: a scene laid out along 92 degrees lies
 * turned by 0.22 degrees against the runway, 5 m at its ends and 15 m where the motorway crosses its line.
 */
export function runwayToScene([u,v],stand=STAND){
  const t=(RUNWAY.trueBearing-stand.runwayBearing)*RAD,s=Math.sin(t),c=Math.cos(t),x=u-stand.runwayLength/2;
  return [x*c-v*s-stand.along,x*s+v*c-stand.right];
}
export function sceneToRunway([a,b],stand=STAND){
  const t=(RUNWAY.trueBearing-stand.runwayBearing)*RAD,s=Math.sin(t),c=Math.cos(t),x=a+stand.along,y=b+stand.right;
  return [x*c+y*s+stand.runwayLength/2,y*c-x*s];
}
/** Axes of the scene (a along the runway bearing, b to its right), relative to the stand, to local east/north metres. */
export function runwayToEnu(a,b){
  const s=Math.sin(STAND.runwayBearing*RAD),c=Math.cos(STAND.runwayBearing*RAD);
  return [a*s+b*c,a*c-b*s];
}
export function enuToRunway(e,n){
  const s=Math.sin(STAND.runwayBearing*RAD),c=Math.cos(STAND.runwayBearing*RAD);
  return [e*s+n*c,e*c-n*s];
}
/** [u,v,heading] of a vehicle in the frame of src/airport-logic.mjs to [x,z,rotation about y] in the cockpit world, for a model that faces -x. */
export function runwayPose([u,v,heading],out){
  const [e,n]=runwayToEnu(...runwayToScene([u,v])),w=enuToWorld(e,n,0);
  out[0]=w[0];out[1]=w[2];out[2]=(STAND.trueHeadingDeg-RUNWAY.trueBearing)*RAD-heading;return out;
}
const origin=runwayToEnu(STAND.along,STAND.right);
export const STAND_LAT=STAND.runwayCentre.lat+origin[1]/M_LAT;
export const STAND_LON=STAND.runwayCentre.lon+origin[0]/M_LON;
export function lonLatToEnu(lon,lat){return [(lon-STAND_LON)*M_LON,(lat-STAND_LAT)*M_LAT];}
export function enuToLonLat(e,n){return [STAND_LON+e/M_LON,STAND_LAT+n/M_LAT];}
/** East/north/up (up from the apron) to cockpit world: -x forward, +y up, +z captain side. */
export function enuToWorld(e,n,u){
  const s=Math.sin(STAND.trueHeadingDeg*RAD),c=Math.cos(STAND.trueHeadingDeg*RAD);
  return [-(e*s+n*c),u+STAND.groundY,-e*c+n*s];
}
export function worldToEnu(x,y,z){
  const s=Math.sin(STAND.trueHeadingDeg*RAD),c=Math.cos(STAND.trueHeadingDeg*RAD);
  return [-x*s-z*c,-x*c+z*s,y-STAND.groundY];
}
/** Unit world direction for a true bearing and elevation, degrees. */
export function directionFromBearing(bearing,elevation){
  const ce=Math.cos(elevation*RAD),r=(bearing-STAND.trueHeadingDeg)*RAD;
  return [-Math.cos(r)*ce,Math.sin(elevation*RAD),-Math.sin(r)*ce];
}

export const wrapHours=h=>Number.isFinite(h)?((h%24)+24)%24:12;
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const lerp=(a,b,t)=>a+(b-a)*t;

// One fixed summer day (sun declination +20.4 deg, about 21 July), Taiwan time UTC+8.
export const DECLINATION=20.4;
const EQUATION_OF_TIME=-6.4/60,ZONE=8;
export function sunPosition(hours){
  const solar=wrapHours(hours)-ZONE+STAND_LON/15+EQUATION_OF_TIME;
  const H=(solar-12)*15*RAD,d=DECLINATION*RAD,p=STAND_LAT*RAD;
  const el=Math.asin(Math.sin(p)*Math.sin(d)+Math.cos(p)*Math.cos(d)*Math.cos(H));
  const az=Math.atan2(-Math.cos(d)*Math.sin(H),Math.sin(d)*Math.cos(p)-Math.cos(d)*Math.sin(p)*Math.cos(H));
  return {bearing:((az/RAD)%360+360)%360,elevation:el/RAD,direction:directionFromBearing(az/RAD,el/RAD),morning:H<0};
}
/** Hours of the three baked sun positions (low east, high, low west). */
export const KEY_HOURS=Object.freeze([6.55,12.0,17.4]);
export const TIME_PRESETS=Object.freeze({dawn:5.75,noon:11.0,dusk:18.7,night:21.5});
const lowEl=sunPosition(KEY_HOURS[0]).elevation,highEl=sunPosition(KEY_HOURS[1]).elevation;
export function keyWeights(hours){
  const s=sunPosition(hours),t=smooth(lowEl,highEl*.93,s.elevation);
  return s.morning?[1-t,t,0]:[0,t,1-t];
}
/** Scale for sun light on level surfaces: the low keys were baked with the sun higher than it may be now. */
export function groundSunScale(hours){
  const s=sunPosition(hours),w=keyWeights(hours);
  const baked=(w[0]+w[2])*Math.sin(lowEl*RAD)+w[1]*Math.sin(highEl*RAD);
  return clamp(Math.sin(Math.max(s.elevation,0)*RAD)/baked,0,1.6);
}
/** 0 in daylight, 1 when every lamp is on. */
export const lampFactor=hours=>1-smooth(-3.5,3.5,sunPosition(hours).elevation);
/** Horizontal light of a clear sky in lux: 3.4 where civil twilight begins, 400 when the sun rises, evenly in stops between and beyond. */
export const skyLux=elevation=>3.4*(400/3.4)**((elevation+6)/6);
/** What the floodlights give a stand: 20 lux by the standard, and .233 in the picture (.145*1.6, see NEAR_FS and GROUND_FS). */
export const STAND_LIGHT=Object.freeze({lux:20,level:.233});
/** 示意. gain: the ground under the evening sky is shown darker than a camera would show it. slow: lamps fade that much more slowly than they really do. */
const DUSK=Object.freeze({gain:2.5,slow:.35});
/**
 * How bright the lamps are on what they light, 0 to 1. sky: how bright the light of the sky is in the picture, null as long as there is none of the sky. In the twilight the picture is
 * developed for the sky, so the lamps are measured against it: they rule until the sun is about 3 degrees below the horizon, as on a real
 * stand, and until sunrise one still sees that they are lit.
 */
export const lampsOnGround=(hours,sky)=>lampFactor(hours)
  *(sky===null?1:Math.min(1,DUSK.gain*(STAND_LIGHT.lux/skyLux(sunPosition(hours).elevation))**DUSK.slow*sky/STAND_LIGHT.level));
/**
 * The floodlights: `nearest` is the share of the nearest mast, whose light the shadow map knows about; the others make up the rest, so
 * no shadow is ever black. 示意. It comes in while the lamps grow from `from` to `full` (uLamp): by day, in rain and fog as well, there is none.
 */
export const FLOOD_SHADOW=Object.freeze({nearest:.6,from:.2,full:.9});
/** How much of that shadow there is while the lamps are this bright, 0 to 1. */
export const floodShadow=lamp=>smooth(FLOOD_SHADOW.from,FLOOD_SHADOW.full,lamp);
export const isNight=hours=>sunPosition(hours).elevation<-3;

export const WEATHERS=Object.freeze({
  clear:Object.freeze({cloud:0,overcast:0,sun:1,ambient:1,visibility:42000,wet:0,rain:0}),
  few:Object.freeze({cloud:0,overcast:0,sun:.95,ambient:1,visibility:42000,wet:0,rain:0}),
  scattered:Object.freeze({cloud:1,overcast:0,sun:.88,ambient:1,visibility:40000,wet:0,rain:0}),
  broken:Object.freeze({cloud:1,overcast:.04,sun:.74,ambient:1,visibility:36000,wet:0,rain:0}),
  cloudy:Object.freeze({cloud:1,overcast:.75,sun:.05,ambient:.9,visibility:18000,wet:0,rain:0}),
  rain:Object.freeze({cloud:1,overcast:.86,sun:.03,ambient:.8,visibility:5200,wet:1,rain:1}),
  fog:Object.freeze({cloud:1,overcast:1,sun:.02,ambient:.9,visibility:500,wet:.45,rain:0})
});
export const weatherParams=id=>WEATHERS[id]||WEATHERS.clear;
/** The weather in the climb: out of the fog it is cloudy, over the clouds it is clear. Both numbers from 0 to 1; the ground stays wet. */
export function weatherAt(id,[fog,layer]=[0,0]){
  let w=weatherParams(id);if(!fog&&!layer)return w;
  const towards=(to,t)=>({...w,overcast:lerp(w.overcast,to.overcast,t),sun:lerp(w.sun,to.sun,t),ambient:lerp(w.ambient,to.ambient,t),rain:lerp(w.rain,to.rain,t),
    visibility:w.visibility*Math.max(1,to.visibility/w.visibility)**t});
  if(id==="fog")w=towards(WEATHERS.cloudy,fog);
  return towards(WEATHERS.clear,layer);
}
/** `colour` as bright as `like`; share: how much of its hue is taken. */
export function hueOf(colour,like,share){const l=luma(like),k=l/Math.max(luma(colour),1e-6);return like.map((x,c)=>x+(colour[c]*k-x)*share);}

// ---- Sky: single scattering through an exponential atmosphere plus an isotropic multiple-scattering term. ----
const RE=6360e3,RA=6440e3,HR=8000,HM=1300;
const BR=[5.8e-6,13.5e-6,33.1e-6],OZ=[.65e-6,1.881e-6,.085e-6];
const hitTop=(r,mu)=>{const d=r*r*(mu*mu-1)+RA*RA;return -r*mu+Math.sqrt(Math.max(d,0));};
const hitGround=(r,mu)=>mu<0&&r*r*(mu*mu-1)+RE*RE>=0;
function opticalDepth(r,mu,out){
  const L=hitTop(r,mu),N=24;let dr=0,dm=0,doz=0;
  for(let i=0;i<N;i++){
    const t0=i/N,t1=(i+1)/N,a=t0*t0*L,b=t1*t1*L,t=(a+b)/2,h=Math.sqrt(r*r+t*t+2*r*mu*t)-RE,w=b-a;
    dr+=Math.exp(-h/HR)*w;dm+=Math.exp(-h/HM)*w;doz+=Math.max(0,1-Math.abs(h-25000)/15000)*w;
  }
  out[0]=dr;out[1]=dm;out[2]=doz;
}
const TW=64,TH=24;let table=null;
function transmittanceTable(){
  if(table)return table;
  table=new Float32Array(TW*TH*3);const o=[0,0,0];
  for(let j=0;j<TH;j++)for(let i=0;i<TW;i++){
    const h=(j/(TH-1))**2*(RA-RE-1),mu=muOf(i/(TW-1));
    opticalDepth(RE+h,mu,o);const k=(j*TW+i)*3;table[k]=o[0];table[k+1]=o[1];table[k+2]=o[2];
  }
  return table;
}
const muOf=x=>{const s=x*2-1;return Math.sign(s)*Math.abs(s)**2.2*(s<0?.35:1);};
const xOf=mu=>{const s=mu<0?-((-mu/.35)**(1/2.2)):mu**(1/2.2);return clamp((s+1)/2);};
function sunTransmittance(h,mu,haze,out){
  const r=RE+h,horizon=-Math.sqrt(Math.max(0,1-(RE/r)**2));
  const vis=smooth(horizon-.006,horizon+.006,mu);
  if(vis<=0){out[0]=out[1]=out[2]=0;return;}
  const t=transmittanceTable(),x=xOf(mu)*(TW-1),y=Math.sqrt(clamp(h/(RA-RE-1)))*(TH-1);
  const i=Math.min(x|0,TW-2),j=Math.min(y|0,TH-2),a=x-i,b=y-j,k=(j*TW+i)*3,d=[0,0,0];
  for(let c=0;c<3;c++)d[c]=(t[k+c]*(1-a)+t[k+3+c]*a)*(1-b)+(t[k+TW*3+c]*(1-a)+t[k+TW*3+3+c]*a)*b;
  for(let c=0;c<3;c++)out[c]=vis*Math.exp(-(BR[c]*d[0]+haze*1.11*d[1]+OZ[c]*d[2]));
}
export const SKY_W=48,SKY_H=48;
/**
 * Fill RGBA float radiance for (angle from the sun's azimuth 0..pi) x (elevation 0..pi/2).
 * Returns sun colour at the ground, sky irradiance and horizon averages in the same units.
 */
export function computeSky(hours,data,{haze=7e-6}={}){
  const sun=sunPosition(hours),es=sun.elevation*RAD,sx=Math.cos(es),sy=Math.sin(es);
  const N=26,ts=[0,0,0],od=[0,0,0],sum=[0,0,0],amb=[0,0,0],hor=[0,0,0];
  const g=.78,E=20;let weight=0;
  for(let j=0;j<SKY_H;j++){
    const v=j/(SKY_H-1),el=Math.max(.0025,v*v*Math.PI/2),dy=Math.sin(el),dh=Math.cos(el);
    for(let i=0;i<SKY_W;i++){
      const u=i/(SKY_W-1),az=u*u*Math.PI,dx=dh*Math.cos(az),dz=dh*Math.sin(az);
      const cosT=clamp(dx*sx+dy*sy,-1,1);
      const pr=3/(16*Math.PI)*(1+cosT*cosT);
      const pm=3/(8*Math.PI)*((1-g*g)*(1+cosT*cosT))/((2+g*g)*(1+g*g-2*g*cosT)**1.5);
      const r0=RE+15,L=Math.min(hitTop(r0,dy),420e3);
      sum[0]=sum[1]=sum[2]=0;let dr=0,dm=0,doz=0;
      for(let s=0;s<N;s++){
        const a=(s/N)**2*L,b=((s+1)/N)**2*L,t=(a+b)/2,w=b-a;
        const px=dx*t,py=r0+dy*t,pz=dz*t,r=Math.hypot(px,py,pz),h=r-RE;
        const rr=Math.exp(-h/HR),mm=Math.exp(-h/HM),oo=Math.max(0,1-Math.abs(h-25000)/15000);
        od[0]=dr+rr*w/2;od[1]=dm+mm*w/2;od[2]=doz+oo*w/2;dr+=rr*w;dm+=mm*w;doz+=oo*w;
        const mu=(px*sx+py*sy)/r;sunTransmittance(h,mu,haze,ts);
        // Isotropic second-order light: fades through twilight like the illuminated upper air does.
        const ms=smooth(-.17,.30,mu)*.085;
        for(let c=0;c<3;c++){
          const T=Math.exp(-(BR[c]*od[0]+haze*1.11*od[1]+OZ[c]*od[2]));
          const sr=BR[c]*rr,sm=haze*mm;
          sum[c]+=w*T*(ts[c]*(sr*pr+sm*pm)+ms*[.75,.9,1][c]*(sr+sm));
        }
      }
      const k=(j*SKY_W+i)*4;
      for(let c=0;c<3;c++)data[k+c]=sum[c]*E;
      data[k+3]=1;
      const solid=Math.cos(el)*2*v*2*u*(j===SKY_H-1||j===0||i===0||i===SKY_W-1?.5:1);
      weight+=solid*dy;for(let c=0;c<3;c++){amb[c]+=data[k+c]*solid*dy;if(j===7)hor[c]+=data[k+c]/SKY_W;}
    }
  }
  sunTransmittance(15,sy,haze,ts);
  return {sun,sunColor:ts.map(x=>x*E),ambient:amb.map(x=>x/weight*Math.PI),horizon:hor};
}
export const luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
/**
 * How much longer than usual a camera exposes under a closed layer once the sun is high, or the apron and white paint would be the grey of the
 * evening; 1 without clouds. While the sun is low the picture of the sky decides how bright the scene is, and the flight deck is measured against that.
 */
const CLOUD_LONGER=1.08;
export const longerUnderCloud=(overcast,elevation)=>1+CLOUD_LONGER*overcast*smooth(5,24,elevation);
/** Eye/camera adaptation: bright enough at dusk, still dark at night. */
export function exposureFor(hours,weather="clear"){
  const e=sunPosition(hours).elevation,w=typeof weather==="string"?weatherParams(weather):weather;
  const base=e>0?lerp(.235,.128,smooth(0,38,e)):lerp(.60,.235,smooth(-7,0,e));
  return base*lerp(1,1.45,w.overcast*smooth(-4,6,e))*longerUnderCloud(w.overcast,e);
}
/** How much of the daylight comes from a closed layer, without a direction: 0 in the sun and at night, 1 on an overcast day. Then things have a soft shade below them and no shadow beside them. */
export const cloudShade=(overcast,elevation)=>smooth(.1,.7,overcast)*smooth(0,15,elevation);
/** Moon used for the night view: position and phase are illustrative, not an ephemeris. */
export const MOON=Object.freeze({bearing:158,elevation:13.5,phase:.82});

/** Lights for the flight deck, in viewer units (a daylight sun near 3). */
export function interiorLight(hours,weather="clear"){
  const s=sunPosition(hours),w=typeof weather==="string"?weatherParams(weather):weather,day=smooth(-6,9,s.elevation),lit=smooth(-.6,7,s.elevation);
  const warm=1-smooth(2,28,s.elevation),night=isNight(hours);
  const sunColor=night?[.62,.72,1]:[1,lerp(.95,.60,warm),lerp(.88,.30,warm)];
  const ambientColor=[lerp(.17,lerp(.72,.86,warm),day),lerp(.21,lerp(.84,.76,warm),day),lerp(.34,lerp(1,.80,warm),day)];
  const grey=w.overcast*.8;
  for(const c of [sunColor,ambientColor]){const l=luma(c);for(let i=0;i<3;i++)c[i]=lerp(c[i],l,grey);}
  return {
    sunColor,sunIntensity:night?.05:3.1*lit*Math.max(w.sun,.05),
    sunDirection:night?directionFromBearing(MOON.bearing,MOON.elevation):s.direction,
    ambientColor,groundColor:[lerp(.05,.34,day),lerp(.05,.33,day),lerp(.06,.31,day)],
    ambientIntensity:lerp(.22,2.5,day)*w.ambient,isNight:night
  };
}

/** Elevation in degrees of the upper edge of mirror.ktx2, see mirror() in scripts/build-terrain.mjs. */
export const MIRROR_TOP=16;
/** Panorama azimuth packing: angle right of the nose (deg, -180..180) to texture u. Most texels cover the windows. */
export const PANO=Object.freeze({left:-100,right:76,frontShare:.86,elMin:-1.6,elMax:8.2,ground:700});
export function panoU(rel){
  const {left,right,frontShare}=PANO,rear=360-(right-left);
  let x=((rel-left)%360+360)%360;
  return x<=right-left?x/(right-left)*frontShare:frontShare+(x-(right-left))/rear*(1-frontShare);
}
export function panoRel(u){
  const {left,right,frontShare}=PANO,rear=360-(right-left);
  const x=u<=frontShare?u/frontShare*(right-left):right-left+(u-frontShare)/(1-frontShare)*rear;
  return left+x;
}
/** Ground rings (metres from the stand), evenly spread over the texture rows as seen from eye height. */
export function groundRings(count,{inner=2.2,outer=PANO.ground,height=STAND.eyeHeight}={}){
  const a0=Math.atan(height/outer),a1=Math.atan(height/inner),M=4000,cum=[0];
  for(let i=0;i<M;i++){const a=a0+(a1-a0)*(i+.5)/M;cum.push(cum[i]+1/(1+(a/RAD/11)**1.6));}
  const rings=[];let k=0;
  for(let i=0;i<=count;i++){
    const target=i/count*cum[M];while(k<M-1&&cum[k+1]<target)k++;
    const f=clamp((target-cum[k])/(cum[k+1]-cum[k]));
    rings.push(height/Math.tan(a0+(a1-a0)*(k+f)/M));
  }
  rings[0]=outer;rings[count]=inner;return rings;
}
/** Azimuth samples (relative degrees) with the panorama seam and both packing breaks on vertices. */
export function sectorAngles(front,rear){
  const {left,right}=PANO,out=[];
  for(let i=0;i<=front;i++)out.push(left+(right-left)*i/front);
  for(let i=1;i<=rear;i++)out.push(right+(360-right+left)*i/rear);
  return out;
}

/** Metres along and across of a slab of the apron. No public figure was found for Songshan: 示意, within what is usual for such thick concrete. */
export const APRON_SLAB=5;
/**
 * The colour of concrete, linear, red = 1. The pictures of the ground are stored without it, so that concrete is a pure
 * grey there: their format keeps five bits of each colour, and any other grey came out in patches of green and purple.
 */
export const CONCRETE_TINT=Object.freeze([1,.95,.81]);
/** Square of the apron around the aircraft with its own sharper picture (apron.ktx2), world metres. */
export const APRON_PATCH=Object.freeze({x:-15,z:-30,width:60,depth:60});

/** ICAO style PAPI: how many of four lights look white from an approach angle in degrees. */
export const papiWhite=angle=>[2.5,2.83,3.17,3.5].filter(a=>angle>a).length;

/** Position on a closed loop of [x,z] points at constant speed. Writes [x,z,heading] and does not allocate. */
export function makeRoute(points){
  const n=points.length,len=new Float64Array(n+1);
  for(let i=0;i<n;i++){const a=points[i],b=points[(i+1)%n];len[i+1]=len[i]+Math.hypot(b[0]-a[0],b[1]-a[1]);}
  const total=len[n];
  return {total,at(distance,out){
    let d=((distance%total)+total)%total,i=0;while(i<n-1&&len[i+1]<=d)i++;
    const a=points[i],b=points[(i+1)%n],f=(d-len[i])/(len[i+1]-len[i]);
    out[0]=a[0]+(b[0]-a[0])*f;out[1]=a[1]+(b[1]-a[1])*f;out[2]=Math.atan2(b[1]-a[1],b[0]-a[0]);return out;
  }};
}
