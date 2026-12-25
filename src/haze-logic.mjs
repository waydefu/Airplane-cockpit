// SPDX-License-Identifier: GPL-2.0-only
// Hot air behind the APU and the engines: how hot it is, how far it reaches, where the wind takes it, and how strongly it
// bends what is seen through it. Pure rules, no three.js. haze.mjs draws it.
//
// It follows what the machines really do: speed, exhaust temperature, thrust, the intake flap as it stands, its own way and the wind.
// [A] Airbus, A320 Aircraft Characteristics, Jul 01/26, read off the figures by eye: 6-4-1 (APU), 6-1-1 to 6-1-6 (LEAP-1A).
// [G] Gladstone and Dale: air bends light in proportion to its density; n - 1 = 2.77e-4 at 15 °C and 1013 hPa.
// 示意 marks our own choice.
import {headingTrue} from "./motion-logic.mjs";
import {thrustShare} from "./engine-power-logic.mjs";
import {approach,interpolate} from "./rates-logic.mjs";

const RAD=Math.PI/180,AIR_K=288,REFRACTION=2.77e-4,GRAVITY=9.81,KNOT=.514444;
/** What the ATIS demonstration of atc.mjs reports, as long as no state brings a wind of its own. */
const REPORTED_WIND=Object.freeze({from:90,knots:4});

// Metres behind the nozzle at which the hottest air is so many degrees warmer than the air around it [A], as their product:
// a free jet cools with one over the distance.
const APU_REACH=900;                             // 285 K at 3.2 m, 185 at 4.8, 135 at 7, 105 at 10
const ENGINE_REACH=[[.06,420],[1,790]];          // by share of the rated thrust: 30 K at 14 m idling, 27.5 m at take-off
// Speed times distance in m²/s, alike [A]: 45 m/s at 3.1 m and 10 at 16 behind the APU, 30 at 17 m behind an idling engine.
const APU_PUSH=150,ENGINE_PUSH=500,IDLE_SHARE=.06;
const APU_LIGHTS_AT=10;                          // percent; 示意
const APU_EXIT_K=480,APU_BLEED_K=60;             // above the air, 示意: fits the 300 °C contour of [A]
const APU_WARM=2.5,APU_COOL=30;                  // seconds, 示意: the gas follows at once, the pipe keeps its heat
/** Air that rises from a hot pipe after everything has stopped, as a share of the full flow. 示意 */
const DRAUGHT=.05;

/**
 * Light passes through several swirls, each a little warmer or colder than the next: the sum of their edges bends it by about
 * this many times the difference of the refractive index. 示意, from L/l with swirls a fifth as large as the jet.
 */
const SWIRLS=5;
/** With thrust the air is torn harder: at the full take-off thrust the jet of an engine bends this many times as much as at idle. 示意 */
export const TORN=1.5;
/**
 * A screen shows fewer and coarser points than the eye sees, and a wide picture shrinks everything: with the calculated angle
 * the haze of an idling engine moves nothing by even one point. Hence larger than life. 示意
 */
export const MAGNIFIED=22;
/** The heat falls with one over the distance, the drawn shimmer with this power of it: far behind it would soon be less than a point. 示意 */
export const FAINTER=.5;
const LEAST_K=6;                                 // less than this above the air around is not drawn
const RAIN_KEEPS=.45;                            // share of the shimmer left in rain: drops cool the jet and veil it. 示意

/** Lit windows and lamps before the dark show every wave: at night this share of the bend is left, and with it of the blur and of the bright and dark lines. 示意 */
export const NIGHT_KEEPS=.75;
/** lamps: how far the lights of the airport are on, 0 to 1. */
export const keptAt=lamps=>1-(1-NIGHT_KEEPS)*Math.min(1,Math.max(0,lamps));

// share: of MAGNIFIED. The gas of the APU is hotter and is seen before the sky and other aircraft, which a full share would tear to pieces. 示意
// Where the hot gas leaves, in the frame of the aircraft: metres, +x aft, +y up, +z to the left wing. Read off our model.
export const SOURCES=Object.freeze([
  {id:"apu",from:[35.1,1.2,0],along:[Math.cos(5.9*RAD),Math.sin(5.9*RAD),0],radius:.24,spread:.105,longest:13,share:.55}, // rises by 5.9 degrees [A]
  {id:"engineLeft",from:[13.5,-2.2,5.88],along:[1,0,0],radius:.5,spread:.09,longest:42,share:1},
  {id:"engineRight",from:[13.5,-2.2,-5.88],along:[1,0,0],radius:.5,spread:.09,longest:42,share:1}
].map(Object.freeze));

/** How much warmer than the air around, in kelvin, makes how large an angle in radians, before MAGNIFIED. [G] */
export const bending=kelvin=>SWIRLS*REFRACTION*kelvin/(AIR_K+kelvin);

/** Speed of the air past the aircraft, metres per second along +x and +z. from: true bearing the wind comes from. */
export function airPast({from,knots},trueHeading,forward=0){
  const a=(from-trueHeading)*RAD,v=knots*KNOT; // a: how far to the right of the nose it comes from
  return [v*Math.cos(a)+forward,v*Math.sin(a)];
}

/** Follows the state and keeps one jet per source: what haze.mjs hands to the shader. */
export function createJets(){
  const jets=SOURCES.map(source=>({source,kelvin:0,flow:0,reach:0,push:0,torn:1,rush:1,length:0,half:1,bend:[0,0,0],angle:0}));
  let state=null,apuKelvin=0,raining=false;const engineKelvin=[0,0],air=[0,0];

  const burns=()=>state.apuAvailable||state.apuStarting&&state.apuN>=APU_LIGHTS_AT,full=()=>APU_EXIT_K+(state.apuBleed?APU_BLEED_K:0);
  const aboveAir=e=>Math.max(0,e.egt-(AIR_K-273)-3);
  /**
   * The heat that belongs to the state as it stands, for whoever has not watched it: another flight has begun, or the user was
   * in the cockpit. An APU that still runs down is hot; one that stands is taken for cold.
   */
  function settle(){
    if(!state)return;
    apuKelvin=burns()||state.apuN>0&&!state.apuStarting?full():0;state.engines.forEach((e,i)=>{engineKelvin[i]=aboveAir(e);});
  }
  /** Heat, flow and reach of the APU. flap: how far its intake stands open, 0 to 1. */
  function apu(jet,flap,dt){
    const burning=burns();
    apuKelvin=approach(apuKelvin,burning?full():0,dt,burning?APU_WARM:APU_COOL,1);
    jet.kelvin=apuKelvin;jet.flow=Math.max(state.apuN/100*(burning?1:flap),DRAUGHT);
    jet.reach=APU_REACH*jet.flow*(.55+.45*apuKelvin/APU_EXIT_K);jet.push=APU_PUSH*jet.flow;
  }
  function engine(jet,i,dt){
    const e=state.engines[i],share=thrustShare(e.n1),burning=e.ff>0;
    engineKelvin[i]=approach(engineKelvin[i],aboveAir(e),dt,.5,.5); // the state comes four times a second
    jet.kelvin=engineKelvin[i];
    // Turning without fire an engine soon blows itself cool: what is left comes off the hot parts.
    jet.flow=Math.max(Math.min(1,share / IDLE_SHARE),DRAUGHT)*(burning?1:.5);
    jet.torn=1+(TORN-1)*Math.sqrt(Math.max(0,share-IDLE_SHARE)/(1-IDLE_SHARE));jet.reach=interpolate(ENGINE_REACH,share)*jet.flow;jet.push=ENGINE_PUSH*Math.sqrt(Math.max(share,IDLE_SHARE*DRAUGHT)/IDLE_SHARE);jet.rush=Math.sqrt(jet.push/ENGINE_PUSH);
  }
  /** Half the way to the length is enough to know the bend: sideways and upwards both grow with the square of the distance. */
  function shape(jet){
    const {source}=jet;
    if(jet.kelvin<LEAST_K||!jet.reach){jet.length=jet.angle=0;return;}
    jet.half=Math.max(jet.reach/jet.kelvin,.2);
    jet.length=Math.min(source.longest,Math.max(.8,jet.reach/(LEAST_K*5)));
    let time=0,side=0,rise=0,up=0,along=0;const steps=12,ds=jet.length/steps,start=jet.push/Math.max(jet.half,3);
    for(let i=0;i<steps;i++){
      const s=(i+.5)*ds,v=Math.max(jet.push/Math.max(s,3),.6),dt=ds/v;time+=dt;
      const mixed=1-Math.min(1,v/start);up+=GRAVITY*kelvinAt(jet,s)/(AIR_K+kelvinAt(jet,s))*dt*.5;rise+=up*dt; // half of it drags the air around along
      side+=air[1]*mixed*dt;along+=air[0]*mixed*dt;
    }
    const k=1/(jet.length*jet.length),most=jet.length*.8;
    jet.bend[0]=0;jet.bend[1]=Math.min(rise,most)*k;jet.bend[2]=Math.max(-most,Math.min(most,side))*k;
    jet.length=Math.max(.8,Math.min(source.longest,jet.length+Math.max(-jet.length*.4,along)));
    jet.angle=bending(jet.kelvin)*MAGNIFIED*source.share*jet.torn*(raining?RAIN_KEEPS:1);
  }
  return {
    jets,air,
    /** Metres per second over the ground. */
    get speed(){return state?.motion.groundSpeed||0;},
    setState(next){const other=next!==state;state=next;if(other)settle();},
    settle,
    /** dt in seconds; rain: whether it falls. True while any jet can be seen. */
    update(dt,{rain=false}={}){
      if(!state)return false;
      raining=rain;const m=state.motion,past=airPast(state.wind||REPORTED_WIND,headingTrue(m),m.phase==="pushback"?-m.groundSpeed:m.groundSpeed);air[0]=past[0];air[1]=past[1];
      apu(jets[0],state.apu.flap,dt);engine(jets[1],0,dt);engine(jets[2],1,dt);
      let any=false;for(const jet of jets){shape(jet);any||=jet.length>0;}
      return any;
    }
  };
}
/** Kelvin above the air around, s metres behind the nozzle. */
export const kelvinAt=(jet,s)=>jet.kelvin/Math.sqrt(1+(Math.max(0,s)/jet.half)**2);
/** Middle of the jet s metres behind the nozzle, written into out. */
export function middleAt({source,bend},s,out){
  for(let i=0;i<3;i++)out[i]=source.from[i]+source.along[i]*s+bend[i]*s*s;
  return out;
}
export const radiusAt=({source},s)=>source.radius+source.spread*s;

const at=[0,0,0];
/**
 * The part of the picture that the visible jets cover, in clip space from -1 to 1: [left, bottom, right, top] into out, or false
 * when none is in it; out[4] is the depth in metres at which the nearest of them begins. matrix: projection times view, 16 numbers by columns. scale: how many times a metre at a depth of one
 * metre fills half the picture, across and up.
 */
export function coveredBy(jets,matrix,scale,out){
  out[0]=out[1]=1;out[2]=out[3]=-1;out[4]=Infinity;
  for(const jet of jets){
    if(!jet.shown)continue;
    const n=12;
    for(let i=0;i<=n;i++){
      // The last twentieth has faded away.
      const s=jet.length*.95*i/n;middleAt(jet,s,at);
      const r=radiusAt(jet,s)*1.15+.1,m=matrix,x=at[0],y=at[1],z=at[2],w=m[3]*x+m[7]*y+m[11]*z+m[15];
      if(w<=-r)continue;
      if(w<r+.3){out[0]=out[1]=-1;out[2]=out[3]=1;out[4]=0;return true;} // the camera stands in it
      const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13],near=w-r;out[4]=Math.min(out[4],near);
      for(const depth of [near,w+r]){
        out[0]=Math.min(out[0],(cx-r*scale[0])/depth);out[2]=Math.max(out[2],(cx+r*scale[0])/depth);
        out[1]=Math.min(out[1],(cy-r*scale[1])/depth);out[3]=Math.max(out[3],(cy+r*scale[1])/depth);
      }
    }
  }
  for(let i=0;i<2;i++){out[i]=Math.max(-1,out[i]);out[i+2]=Math.min(1,out[i+2]);}
  return out[0]<out[2]&&out[1]<out[3];
}

/**
 * How large the picture of what lies behind may be: {x, y, width, height} of the part in points of the screen, even numbers, and
 * the scale it is drawn at. rect: from coveredBy(); share: of the points of the screen that may be spent.
 */
export function pictureSize(rect,width,height,share){
  const x=Math.max(0,Math.floor((rect[0]+1)/2*width/2-2)*2),y=Math.max(0,Math.floor((rect[1]+1)/2*height/2-2)*2);
  const w=Math.min(width-x,Math.ceil((rect[2]+1)/2*width/2+2)*2-x),h=Math.min(height-y,Math.ceil((rect[3]+1)/2*height/2+2)*2-y);
  return {x,y,width:w,height:h,scale:Math.min(1,Math.sqrt(share*width*height/Math.max(1,w*h)))};
}

/** Slope of a wrinkled surface that repeats without a seam, two bytes a point, 127.5 for level: the pattern of the swirls. */
export function swirls(size,random){
  const field=new Float32Array(size*size);
  for(const [cells,share] of [[8,1],[16,.62],[32,.3]]){
    const v=Float32Array.from({length:cells*cells},random),get=(x,y)=>v[((y+cells)%cells)*cells+(x+cells)%cells];
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const p=x/size*cells,q=y/size*cells,i=Math.floor(p),j=Math.floor(q),smooth=t=>t*t*t*(t*(t*6-15)+10),a=smooth(p-i),b=smooth(q-j);
      field[y*size+x]+=share / cells*8*((get(i,j)*(1-a)+get(i+1,j)*a)*(1-b)+(get(i,j+1)*(1-a)+get(i+1,j+1)*a)*b);
    }
  }
  const out=new Uint8Array(size*size*2),slope=new Float32Array(out.length);let sum=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const f=(i,j)=>field[((y+j+size)%size)*size+(x+i+size)%size],k=(y*size+x)*2;
    slope[k]=f(1,0)-f(-1,0);slope[k+1]=f(0,1)-f(0,-1);sum+=slope[k]**2+slope[k+1]**2;
  }
  const k=127.5/3/Math.sqrt(sum/slope.length); // a third of the range is the usual slope
  for(let i=0;i<out.length;i++)out[i]=Math.max(0,Math.min(255,Math.round(127.5+slope[i]*k)));
  return out;
}
