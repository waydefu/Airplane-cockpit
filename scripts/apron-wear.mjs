// SPDX-License-Identifier: GPL-2.0-only
// What use leaves on the concrete, for scripts/build-terrain.mjs: slabs poured in lanes, joints, small repairs, rubber along the lines,
// the tracks of the vehicles, and drops of oil and fuel where aircraft and vehicles stand.
//
// Where they stand and drive is not chosen here: wheels and stands are published, the vehicles have the places that src/ground-layout.mjs
// gives them. How dark, how many and how large is 示意, looked at beside photographs (docs/REFERENCES.zh-TW.md).
import {TRACK,WHEELBASE} from "../src/aircraft-size-logic.mjs";
import {ENGINE,VEHICLES} from "../src/ground-layout.mjs";
import {makePath} from "../src/ground-path-logic.mjs";
import {MAIN_X} from "../src/scene-frame-logic.mjs";

const clamp=x=>x<0?0:x>1?1:x,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);},RAD=Math.PI/180;
export const RUBBER=Object.freeze([.046,.0437,.0373]),OIL=Object.freeze([.030,.0275,.0225]);
/** Metres: slab, and the grid is that of APRON_SLAB. The paver goes along the runway, so lanes lie beside each other across it. */
const noseX=MAIN_X-WHEELBASE;

function rng(seed){let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}

/**
 * Brightness of the bare slab at a, b (metres along and beside the runway) next to the average, and how much of it is dark joint.
 * noise: hash, vnoise and fbm of the builder. out: {tone, tar, fresh: 0 to 1, a slab laid later than the others}
 */
export function slabAt(a,b,size,{hash,vnoise,fbm},out){
  const i=Math.floor(a/size),j=Math.floor(b/size),x=a-i*size,y=b-j*size,h=hash(i,j,41),lane=hash(5,j,40);
  out.fresh=h>.985?1:0;
  // The colour changes slowly within a lane, and between slabs only a little; now and then one was replaced.
  let tone=1+(lane-.5)*.13+(h-.5)*.05+out.fresh*.08+(fbm(a*.05,j*7.7,3,42)-.5)*.16;
  // Dirt gathers beside the joints, more in some places than in others.
  const ex=Math.min(x,size-x),ey=Math.min(y,size-y),dirt=.35+1.1*vnoise(a*.21,b*.21,46);
  tone*=1-.055*dirt*Math.exp(-ex/.10)-.075*dirt*Math.exp(-ey/.13);
  out.tone=tone;
  // Joints: across the lane a saw cut, between the lanes wider, and its sealant is uneven.
  const wide=.011+.013*smooth(.35,.8,vnoise(a*.9,j*3.1,47));
  out.tar=Math.max(ex<.008?.30:0,ey<wide?.38:0);
  // Broken edges and corners, filled with something darker.
  const corner=hash(Math.round(a/size),Math.round(b/size),48),along=Math.round(a/size-.5),spot=hash(along,Math.round(b/size),49);
  const rag=.55+.9*vnoise(a*7,b*7,52);
  if(corner<.07){const r=(.07+1.2*corner)*rag;if(ex*(.6+6*corner)<r&&ey<r)out.tar=Math.max(out.tar,.42+.2*vnoise(a*9,b*9,50));}
  if(spot<.10){const off=Math.abs(x-size*(.2+6*spot));if(off<(.16+2*spot)*rag&&ey<(.06+.7*spot)*rag)out.tar=Math.max(out.tar,.45+.2*vnoise(a*9,b*9,51));}
  return out;
}

/**
 * Rubber and dirt along a line that aircraft follow. side: metres beside it, along: metres on it, seed: another one for each line.
 * Not every aircraft rolls on the same track, and each leaves thin streaks: so it is widest and darkest under the main wheels.
 */
export function filmAt(side,along,seed,{fbm}){
  const wander=(fbm(along*.021,seed,2,52)-.5)*.9,t=side-wander*.5,off=Math.abs(t),main=(off-TRACK/2)/.62,nose=t/.40;
  if(off>6.5)return 0;
  const streak=smooth(.30,.72,fbm(along*.035+seed,t*4.6,3,53)),often=.45+.9*fbm(along*.09,seed+t*.4,3,54);
  return clamp((.46*Math.exp(-main*main)*(.4+.9*streak)+.30*Math.exp(-nose*nose)*(.5+.7*streak)+.06*Math.exp(-off*off/14))*often);
}

/** Tracks of cars on a road, `off` metres from its middle. Each side has its lane, half the road wide. */
export function roadFilm(off,half,along,{fbm}){
  const t=(off-half/2)/.62; // the two tracks of a lane, .8 m from its middle, lie close to each other: small and large vehicles
  return clamp(.24*Math.exp(-((Math.abs(t)-1.25)**2)*2.2)*(.5+1.1*smooth(.3,.7,fbm(along*.05,off*4,3,55))));
}

// ---- what lies on one stand, as a picture that is painted once
const MAP={x:-26,z:-35,width:74,depth:66};
/** Drops: x, z, how many, spread along and across in metres, the largest blot in metres. In the frame of the parked aircraft: +x aft, +z left. */
const LEAKS=[
  ...[-1,1].flatMap(s=>[[MAIN_X+.1,s*TRACK/2,34,.75,.55,.20],[ENGINE.nozzleX-1.6,s*ENGINE.z,40,1.5,.35,.24],[ENGINE.inletX+1.2,s*ENGINE.z,12,.5,.3,.10]]),
  [noseX+.2,0,16,.55,.35,.12],[21.5,.3,14,1.8,.3,.08],[32.6,.2,12,.8,.4,.12], // the last two: drain mast and APU
  [15.3,-9.9,26,.5,.6,.22]                                                  // below the fuel coupling
];
/** The same for the vehicles, where their engines are: how many drops, and the largest blot. Not in the table: hardly any. */
const DRIPS={gpu:[60,.34],fuelTruck:[34,.24],catering:[30,.20],loaderForward:[26,.18],loaderAft:[26,.18],stairs:[18,.14],tractorForward:[24,.18],tractorAft:[24,.18],tug:[26,.2]};

/**
 * The marks of one stand. metres: size of a point of the picture. serviced: with the vehicles of ground-layout.mjs.
 * Returns read(x, z, out) with out = {film, oil}, 0 to 1 each.
 */
export function createWear({seed,metres,serviced=true,noise:{vnoise,fbm}}){
  const W=Math.ceil(MAP.width/metres),H=Math.ceil(MAP.depth/metres),film=new Float32Array(W*H),oil=new Float32Array(W*H),random=rng(seed*7919+13);
  // Both maps hold depths until the end: what lies on top of each other adds up there, 1 - exp(-depth) is what is seen.
  const bell=()=>(random()+random()+random()+random()-2)*1.2; // about one wide
  const depth=much=>-Math.log(1-Math.min(much,.97));
  /** A little of something at a place, shared between the four nearest points. */
  const lay=(map,x,z,much)=>{
    const p=(x-MAP.x)/metres-.5,q=(z-MAP.z)/metres-.5,i=Math.floor(p),j=Math.floor(q),u=p-i,v=q-j;if(i<0||j<0||i>=W-1||j>=H-1)return;
    const k=j*W+i;map[k]+=much*(1-u)*(1-v);map[k+1]+=much*u*(1-v);map[k+W]+=much*(1-u)*v;map[k+W+1]+=much*u*v;
  };
  /** A blot with an uneven edge; longer than wide by `long`, along x turned by `turn`. */
  function blot(map,x,z,r,much,soft=.5,long=1,turn=0){
    if(r<metres*.7)return lay(map,x,z,depth(much)*(r/metres)**2*Math.PI);
    const reach=r*1.5*long,shape=random()*99,c=Math.cos(turn),s=Math.sin(turn),on=(at,from,most)=>Math.max(0,Math.min(most,Math.floor((at-from)/metres)));
    for(let j=on(z-reach,MAP.z,H-1);j<=on(z+reach,MAP.z,H-1);j++)for(let i=on(x-reach,MAP.x,W-1);i<=on(x+reach,MAP.x,W-1);i++){
      const u=MAP.x+(i+.5)*metres-x,v=MAP.z+(j+.5)*metres-z,m=(u*c+v*s)/long,n=-u*s+v*c,d=Math.hypot(m,n)/r;if(d>1.5)continue;
      const edge=.55+.9*fbm(shape+m/r*1.5,shape+n/r*1.5,3,56);map[j*W+i]+=depth(much*(1-smooth(edge*(1-soft),edge,d)));
    }
  }
  function drops(x,z,count,along,across,largest,turn=0){
    const c=Math.cos(turn),s=Math.sin(turn);
    const at=()=>{const m=bell()*along,n=bell()*across;return [x+m*c-n*s,z+m*s+n*c];};
    blot(film,x,z,Math.max(along,across)*1.6,.24,.95,Math.min(1.6,along/across),turn);           // the ground around it is darker, too
    for(let k=0;k<4;k++)blot(oil,...at(),largest*(.6+1.1*random()),.45+.3*random(),.6);           // old blots, soaked in
    for(let k=0;k<count;k++)blot(oil,...at(),.014+.07*random()**3,.6+.35*random(),.35);
  }
  /** Tyres of a vehicle along a path; each time `apart` metres or so beside the last. */
  function track(path,from,to,half,much,passes,apart=.55){
    const pose=[0,0,0],tyre=.13,step=metres*.5,share=(step/metres)**2;
    for(let pass=0;pass<passes;pass++){
      const beside=bell()*apart,turn=bell()*.02,mine=random()*50,strong=much*(.4+1.2*random());
      for(let d=from;d<to;d+=step){
        path.at(d,pose);const h=pose[2]*RAD,c=Math.cos(h),s=Math.sin(h),here=strong*smooth(.2,.75,vnoise(d*.16,mine,57))*(.5+vnoise(d*.9,mine,59))*smooth(0,1.5,Math.min(d-from,to-d)+.4)*share;
        if(here>1e-5)for(const side of [-half,half])for(let w=-tyre;w<=tyre;w+=step){
          const off=side+w+beside+turn*(d-from);lay(film,pose[0]-s*off,pose[1]+c*off,here*(1-smooth(.6,1,Math.abs(w)/tyre))*(.5+.9*vnoise(w*30+side,mine+d*.15,58)));
        }
      }
    }
  }
  for(const [x,z,...rest] of LEAKS)drops(x,z,...rest);
  // Where the wheels come to rest again and again, and where the nose wheel is turned on the spot.
  for(const [x,z] of [[MAIN_X,TRACK/2],[MAIN_X,-TRACK/2],[noseX,0]])for(const s of [-1,1])for(let k=0;k<5;k++)blot(film,x+bell()*.45,z+s*(x>9?.46:.25)+bell()*.1,.24,.20,.6,1.3);
  if(serviced){
    for(const [id,{path:poses,size,reach=0,stopAfter}] of Object.entries(VEHICLES)){
      const path=makePath(poses),stop=stopAfter?makePath(poses.slice(0,stopAfter+1)).total:path.total,half=size[1]/2-.22,pose=[0,0,0],[count,largest]=DRIPS[id]||[6,.08];
      if(id!=="gpu"&&id!=="tug"){
        // A train goes round and round, but leaves something only here and there, most where it turns.
        if(stopAfter)for(let k=0;k<9;k++){const from=random()*path.total*.8;track(path,from,Math.min(path.total,from+7+random()*18),half,.10,1,.8);}
        else track(path,0,path.total,half,.11,6);
      }
      for(const d of new Set([0,stop-reach])){
        path.at(d,pose);const h=pose[2]*RAD,ahead=size[0]*.27;
        drops(pose[0]+Math.cos(h)*ahead,pose[1]+Math.sin(h)*ahead,count,.7,.4,largest,h);
        for(const end of [-.3,.3])for(const s of [-half,half])blot(film,pose[0]+Math.cos(h)*end*size[0]-Math.sin(h)*s,pose[1]+Math.sin(h)*end*size[0]+Math.cos(h)*s,.2,.20,.7,1.4,h);
      }
    }
    // The tractor pushes along the line.
    track(makePath([[noseX-12,0,0],[MAP.x+MAP.width,0,0]]),0,MAP.width,1.15,.085,7,.3);
    // And others that drive wherever there is room, now and then with a sharp turn that leaves more.
    for(let k=0;k<34;k++){
      const x=MAP.x+random()*MAP.width,z=(random()<.5?-1:1)*(7+random()*25),h=random()*360,l=8+random()*26,bend=bell()*70,e=(h+bend/2)*RAD;
      track(makePath([[x,z,h],[x+Math.cos(e)*l,z+Math.sin(e)*l,h+bend]]),0,l,.6+random()*.55,.08+.30*random()**3,1);
    }
  }
  for(let k=0;k<16;k++)blot(film,MAP.x+random()*MAP.width,MAP.z+random()*MAP.depth,.25+1.1*random()**2,.10+.17*random(),.7,1+random(),random()*3);
  for(let k=0;k<210;k++)blot(oil,MAP.x+random()*MAP.width,MAP.z+random()*MAP.depth,.014+.13*random()**4,.25+.45*random(),.5);
  // Everybody works here: dirt over all of it, with a ragged edge.
  const dirt=(x,z)=>.20*(1-smooth(.55,1.1,Math.hypot((x-13)/27,z/19)+.5*(fbm(x*.09,z*.09,3,seed+60)-.5)))*(.45+1.1*fbm(x*.33,z*.12,3,seed+61));
  for(const map of [film,oil])for(let k=0;k<map.length;k++)map[k]=1-Math.exp(-map[k]);
  return (x,z,out)=>{
    const p=(x-MAP.x)/metres-.5,q=(z-MAP.z)/metres-.5,i=Math.floor(p),j=Math.floor(q);
    if(i<0||j<0||i>=W-1||j>=H-1){out.film=out.oil=0;return out;}
    const u=p-i,v=q-j,k=j*W+i,mix=map=>(map[k]*(1-u)+map[k+1]*u)*(1-v)+(map[k+W]*(1-u)+map[k+W+1]*u)*v;
    const f=mix(film),d=dirt(x,z);out.film=f+d-f*d;out.oil=mix(oil);return out;
  };
}
