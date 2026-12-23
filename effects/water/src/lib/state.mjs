// SPDX-License-Identifier: GPL-2.0-only
// The one state of everything outside the windows. No GL and no DOM: runs in node. Every sample reads `world`, none writes it.
import {heavens} from "./astro.mjs";
import {sunColour,sunCoord} from "./sky-table.mjs";
import {rateOf,sightIn} from "../water/rain-logic.mjs";
const RAD=Math.PI/180;
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const mix=(a,b,t)=>a+(b-a)*t;
export const luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
/** Stand of the present scene (src/environment-logic.mjs): origin of the world, on the apron. */
export const PLACE=Object.freeze({lat:25.066771,lon:121.552921,standHeading:150,runwayBearing:92});

/**
 * What the weather is moving towards. cover: share of the sky under cumulus 0..1; overcast: closed grey sheet 0..1; base and top in
 * metres; rain 0..1 (1 is about 50 mm/h, a design choice); visibility in metres; fogTop: height of a fog layer, 0 for none; storm 0..1.
 * wind: mean and peak in knots and direction (true): plan B of WIND.md; to be replaced by wind-logic.mjs.
 */
export const WEATHERS=Object.freeze({
  clear:{title:"晴",cover:.14,overcast:0,base:1100,top:1700,rain:0,visibility:42000,fogTop:0,storm:0,wind:[90,6,0]},
  cloudy:{title:"多雲",cover:.5,overcast:.15,base:1150,top:2500,rain:0,visibility:24000,fogTop:0,storm:0,wind:[90,10,0]},
  rain:{title:"雨",cover:.9,overcast:.86,base:450,top:3200,rain:.4,visibility:6500,fogTop:0,storm:0,wind:[90,14,25]},
  storm:{title:"雷雨",cover:1,overcast:.96,base:400,top:9000,rain:1,visibility:2600,fogTop:0,storm:1,wind:[90,18,34]},
  fog:{title:"霧",cover:.3,overcast:.9,base:900,top:1400,rain:0,visibility:620,fogTop:120,storm:0,wind:[90,3,0]}
});
/** The weather of any amount of rain 0..1: between "cloudy" and "rain" below .4, between "rain" and "storm" above; how far one sees follows from the rain. */
export function rainy(rain){
  const a=rain<.4?WEATHERS.cloudy:WEATHERS.rain,b=rain<.4?WEATHERS.rain:WEATHERS.storm,k=rain<.4?rain/.4:(rain-.4)/.6,o={};for(const n of ["cover","overcast","base","top","visibility"])o[n]=mix(a[n],b[n],rain<.4?Math.min(1,k*4):k);
  if(rain>0)o.visibility=Math.min(o.visibility,sightIn(rateOf(rain)));return {...o,title:"雨",rain,fogTop:0,storm:0,wind:a.wind.map((x,i)=>mix(x,b.wind[i],k))};
}
const LINEAR=["cover","overcast","base","top","rain","fogTop","storm"];
// Seconds to go about two thirds of the way. Rain comes after its clouds and stops before they leave.
const TAU={cover:70,overcast:60,base:90,top:90,rain:30,visibility:50,fogTop:80,storm:40,wind:20};
/** Gust shape and direction swing of WIND.md, repeats every hour. */
function windAt(t,[from,mean,gust]){
  const n=x=>(Math.sin(2*Math.PI*211*x/3600)+.6*Math.sin(2*Math.PI*487*x/3600+1.3)+.3*Math.sin(2*Math.PI*1171*x/3600+4.1))/1.9;
  const peak=Math.max(gust,mean*1.12),g=Math.max(0,n(t))**2,knots=mean*(1+.12*n(t+900))+(peak-mean*1.12)*g,to=(from+8*n(t+1800)+180)*RAD,v=knots*.5144;
  return {from:(from+8*n(t+1800)+360)%360,knots,gust01:g,x:Math.sin(to)*v,z:-Math.cos(to)*v};
}
const hash=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
/**
 * Lightning as a function of time only, one chance every 7 s: {flash 0..1, bearing, distance, thunderAt, strike}.
 * calm: one slow swell instead of flicker. Otherwise at most three pulses in a strike, 0.12 s or more apart.
 */
export function lightningAt(t,storm,calm=false){
  const slot=Math.floor(t/7);let flash=0,last=null;
  for(const n of [slot-1,slot]){
    if(n<0||hash(n)>storm*.75)continue;
    const at=n*7+hash(n+.3)*5,age=t-at,distance=1500+hash(n+.6)**2*14000;if(age<0)continue;
    let f=0;if(calm)f=age<1.2?Math.sin(age/1.2*Math.PI)*.35:0;
    else for(let k=0,pulses=1+Math.floor(hash(n+.7)*3);k<pulses;k++){const a=age-k*(.13+.05*hash(n+k));if(a>=0)f=Math.max(f,Math.exp(-a/.055)*(1-k*.25));}
    flash=Math.max(flash,f*clamp(9000/(distance+3000),0,1.6)*smooth(0,.2,storm));last={strike:n,bearing:hash(n+.9)*360,distance,startedAt:at,thunderAt:at+distance/343};
  }
  return {flash,...(last||{strike:-1,bearing:0,distance:0,startedAt:-1e9,thunderAt:-1e9})};
}
/** Share of rooms with a light on, by the clock. A design choice, not a survey. */
export function litWindows(h){const K=[[0,.2],[1,.12],[4,.05],[5.5,.1],[7,.3],[9,.42],[17,.45],[19,.62],[21,.6],[23,.32],[24,.2]];h=((h%24)+24)%24;for(let i=1;i<K.length;i++)if(h<=K[i][0])return mix(K[i-1][1],K[i][1],(h-K[i-1][0])/(K[i][0]-K[i-1][0]));return .2;}

/**
 * date: {year, month, day}; hours: Taiwan time. sky: result of makeSkyTable(). Steps are 0.1 s whatever the frame rate, so
 * 30 and 60 pictures a second give the same weather.
 */
export function createWorld({date={year:2026,month:7,day:27},hours=17.5,weather="clear",sky=null}={}){
  const w={
    t:0,dt:0,date:{...date},hours,clockRate:1,weatherRate:1,weather,calm:false,
    // slow state
    cover:0,overcast:0,base:0,top:0,rain:0,visibility:0,fogTop:0,storm:0,wetness:0,puddles:0,cloudX:0,cloudZ:0,windTarget:[90,6,0],
    // worked out from it, see derive()
    sun:[0,1,0],moon:[0,1,0],sunElevation:0,moonElevation:0,moonLit:0,starMatrix:null,skyCoord:0,exposure:.13,
    sunColor:[0,0,0],moonColor:[0,0,0],ambient:[0,0,0],overcastColor:[0,0,0],glow:[0,0,0],beta:[0,0,0],night:0,stars:0,lamps:0,windows:0,wind:null,lightning:null,
    set,settle,advance,derive
  };
  let target=WEATHERS[weather]||WEATHERS.clear,rest=0;
  function set(o){
    if(o.weather&&WEATHERS[o.weather]){w.weather=o.weather;target=WEATHERS[o.weather];}
    if(o.rain!==undefined)target=rainy(o.rain); // any amount of rain, without lightning
    for(const k of ["hours","clockRate","weatherRate","calm","t"])if(o[k]!==undefined)w[k]=o[k];
    if(o.date)w.date={...o.date};
    if(o.settle)settle();return derive();
  }
  /** Jump to where the weather is going. */
  function settle(){for(const k of LINEAR)w[k]=target[k];w.visibility=target.visibility;w.windTarget=[...target.wind];w.wetness=target.rain>0?1:target.fogTop?.45:0;w.puddles=target.rain>0?clamp(.35+target.rain*.65):0;}
  function step(d){
    const s=d*w.weatherRate,near=(v,to,tau)=>to+(v-to)*Math.exp(-s/tau);
    const wantRain=target.rain>0&&w.cover<.55?0:target.rain; // no rain out of a blue sky
    for(const k of LINEAR)w[k]=near(w[k],k==="rain"?wantRain:target[k],TAU[k]);
    w.visibility=Math.exp(near(Math.log(w.visibility),Math.log(target.visibility),TAU.visibility)); // even to the eye
    for(let i=0;i<3;i++)w.windTarget[i]=near(w.windTarget[i],target.wind[i],TAU.wind);
    // Wet in under a minute of real rain; dry again in some ten minutes of sun, three times slower at night.
    if(w.rain>.02){w.wetness=near(w.wetness,1,25/clamp(w.rain*2,.2,1));w.puddles=near(w.puddles,clamp(.35+w.rain*.65),200);}
    else{const dry=mix(1800,600,smooth(-2,25,w.sunElevation)*(1-w.overcast));w.wetness=near(w.wetness,w.fogTop>30?.45:0,dry);w.puddles=near(w.puddles,0,dry*1.6);}
    const v=windAt(w.t,w.windTarget);w.cloudX+=v.x*1.8*s;w.cloudZ+=v.z*1.8*s; // the wind is stronger at the clouds: a guess
  }
  function advance(dt){
    dt=clamp(dt,0,.25);w.dt=dt;w.hours+=dt*w.clockRate/3600;rest+=dt;
    while(rest>=.1){rest-=.1;w.t+=.1;step(.1);}
    const kept=w.t;w.t=kept+rest;derive();const now=w.t;w.t=kept;w.time=now;return w;
  }
  function derive(){
    const h=heavens({...w.date,hours:w.hours,lat:PLACE.lat,lon:PLACE.lon}),e=h.sunElevation,o=w.overcast;
    w.sun=h.sun;w.moon=h.moon;w.sunElevation=e;w.moonElevation=h.moonElevation;w.moonLit=h.moonLit;w.starMatrix=h.matrix;w.skyCoord=sunCoord(e);w.time=w.t;
    const direct=(1-smooth(.1,.9,o)),sun=sunColour(e),up=sky?sky.ambient(e):[.5,.7,1.1],day=smooth(-4,6,e);w.night=1-smooth(-9,-1,e);
    const base=e>0?mix(.235,.128,smooth(0,38,e)):mix(.60,.235,smooth(-7,0,e)),x=w.exposure=base*mix(1,1.45,o*day);
    w.sunColor=sun.map(c=>c*x*direct/Math.PI);
    const rise=Math.sin(Math.max(e,0)*RAD),moonUp=smooth(-1,12,h.moonElevation)*h.moonLit*w.night,tint=[.95,1,1.06];
    const amb=up.map((c,i)=>(c*1.45+sun[i]*direct*(.05+.10*rise)*[1,.97,.90][i])*x/Math.PI),grey=luma(amb)*1.15+luma(sun)*Math.max(.12,rise)*x/Math.PI*.42;
    const dark=mix(1,.55,clamp(w.rain*1.2))*mix(1,.55,w.storm);
    w.ambient=amb.map((c,i)=>(c*(1-o)+grey*tint[i]*o)*mix(1,dark,o)+[.0060,.0082,.0135][i]*w.night*(1+.8*moonUp));
    w.overcastColor=tint.map(c=>c*(grey*dark+.0030*w.night));
    w.moonColor=[.62,.74,1].map(c=>c*.030*moonUp*direct);
    // The town lights the haze and the underside of the clouds.
    w.lamps=Math.max(1-smooth(-3.5,3.5,e),clamp(o*1.1*(1-smooth(2500,9000,w.visibility))*.6));w.windows=litWindows(w.hours);
    const g=w.night*(.5+.5*smooth(.05,.6,w.windows))*mix(1,2.1,Math.max(o,w.cover*.4))*(w.fogTop>30?1.5:1);w.glow=[.034,.030,.031].map(c=>c*g);
    w.stars=w.night*(1-o)*(1-.35*moonUp);
    const b=3/w.visibility;w.beta=[b*.86,b,b*1.22];
    w.wind=windAt(w.t,w.windTarget);w.lightning=lightningAt(w.t,w.storm,w.calm);
    return w;
  }
  settle();derive();return w;
}
