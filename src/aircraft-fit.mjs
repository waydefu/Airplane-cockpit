// SPDX-License-Identifier: GPL-2.0-only
// Moves the upstream model to the published dimensions of the A320neo (the table is in scripts/aircraft/dimensions.mjs).
// The build script sends every point of the model through fit(), aircraft-parts.mjs every hinge and aircraft-lights.mjs
// every lamp, so that what belongs together stays together. Pure, no three.js.
//
// Each group of objects has one smooth displacement in cockpit metres (+x aft, +y up, +z left). Groups that touch agree
// where they meet, or lie inside one another there. The nose with the flight deck and the wing box stay where they are.

const clamp=x=>x<0?0:x>1?1:x;
/** 0 before a, 1 after b, smooth in between; also downwards, with a > b. */
const step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const side=p=>p[2]<0?-1:1;

/** Middle of the upstream fan disc: height and distance from the centre line. */
const AXIS_Y=-2.235,AXIS_Z=5.631;
const ENGINE=[-.238,.119],NACELLE=[-.012,.0113],PLUG=[13.516,.14]; // shift aft and outwards; growth in height and width; end of the primary nozzle and stretch
function engine(object,p){
  const s=side(p),y=p[1]-AXIS_Y,z=p[2]*s-AXIS_Z,outer=step(1,1.18,Math.hypot(y,z)); // the fan and its duct stay round
  const plug=/^Exhaust3/.test(object)?Math.max(0,p[0]-PLUG[0])*PLUG[1]:0;
  return [p[0]+ENGINE[0]+plug,p[1]+y*NACELLE[0]*outer,p[2]+s*(ENGINE[1]+z*NACELLE[1]*outer)];
}
/** As far as it touches the engine it moves along; behind the nozzle it is stretched, its rear end stays below the wing. */
const pylon=p=>[p[0]+ENGINE[0]*(1-clamp((p[0]-13.55)/2)),p[1],p[2]+side(p)*ENGINE[1]];

/** The main legs keep their hinges in the wing and lean, by two degrees; the nose leg moves as a whole. */
const MAIN=[.077,-.066],NOSE=-.115;
const mainGear=(object,p)=>{
  const k=/^MLGWheels/.test(object)?1:clamp((-1.3-p[1])/2.05);
  return [p[0]+MAIN[0]*k,p[1],p[2]+side(p)*MAIN[1]*k];
};
const TAIL=[.9,.982];                                                  // from here outwards the tailplane is narrower
const tail=p=>[p[0],p[1],side(p)*(TAIL[0]+(Math.abs(p[2])-TAIL[0])*(Math.abs(p[2])>TAIL[0]?TAIL[1]:1))];
const sharklet=p=>{const k=clamp((p[1]-.5)/2.178);return [p[0]+.067*k,p[1]+.06*k,p[2]+side(p)*.016*k];};
/** The nose wheel well and its doors go with the nose leg, up along the belly; the skin around it is stretched and pressed. */
function noseWell([x,y,z]){
  const k=step(.34,.6,x)*step(3.95,3.46,x)*step(.92,.53,Math.abs(z))*step(-.7,-1,y);
  return k?[NOSE*k,.0096*k*step(3.4,2.6,x)]:[0,0];
}
/** Rear doors 13 cm forward with everything around them; cabin roof and belly 3 cm closer together; the fin 7 cm lower. */
function body(p){
  const [x,y,z]=p;
  const doors=step(25.3,26.75,x)*step(29.45,27.9,x)*step(2.6,1.9,y);
  const long=step(1.5,4,x),roof=long*step(.9,1.9,y),belly=long*step(-1.5,-2.1,y)*(Math.abs(z)<2.6?1:0);
  const [wellX,wellY]=noseWell(p);
  return [x-.133*doors+wellX,y-.03*roof+.03*belly-.0112*Math.max(0,y-2)+wellY,z];
}

/** Where a point of an upstream object belongs. p: [x,y,z] in cockpit metres; returns a new point. */
export function fit(object,p){
  if(/^Pylon/.test(object))return pylon(p);
  if(/LEAP|^GuideVanes/.test(object))return engine(object,p);
  if(/^(MLG(?!GearDoor)|SideStay)/.test(object))return mainGear(object,p);
  if(/^NLG(?!Aft|Foreward)/.test(object))return [p[0]+NOSE,p[1],p[2]];
  if(/^(Hstabs|Elevator)/.test(object))return tail(p);
  if(/^(Sharklet|.*\.sharklet)/.test(object))return sharklet(p);
  if(/^(Wings|Slat|Flap|Fairing|Spoiler|Aileron|LightWing|Wind)/.test(object))return [...p];
  return body(p);
}
/** A hinge moved in the same way: {pivot, axis}. */
export function fitHinge(object,pivot,axis){
  const from=fit(object,pivot),to=fit(object,pivot.map((x,k)=>x+axis[k])),d=to.map((x,k)=>x-from[k]),l=Math.hypot(...d);
  return {pivot:from,axis:d.map(x=>x/l)};
}
