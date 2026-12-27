// SPDX-License-Identifier: GPL-2.0-only
// Which sky belongs to a weather and a height of the sun, how its colours are read and blended, how the clouds move and when
// one set of pictures gives way to the next. No "three", so that node can test it. Lengths km, angles degrees.
// The weather is made up; the height and bearing of the sun come from outside.
import {WIND} from "./air-logic.mjs";

export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};

/** Ground fog is a layer of its own, seen from above like a closed one. Underside and top, km above the airport. */
export const FOG_SLAB=Object.freeze([.02,.30]);
/**
 * The weather, one table for picture, light and reports. Made up, in the frame of what the airport reported in 2021 to 2025.
 * layers: amount as in airport reports (FEW 1-2 eighths of the sky, SCT 3-4, BKN 5-7, OVC 8), kind of cloud, underside in feet
 * above the airport. field: the drawn clouds that show the layer `main`; its underside is laid at the height given here.
 * The thin cirrus behind scattered and broken clouds is not listed: a third layer is only reported from five eighths on.
 * Amount, kind and height belong to the weather. The hour only changes light and colours.
 */
const layer=(amount,kind,feet)=>Object.freeze({amount,kind,feet}),preset=(field,main,...layers)=>Object.freeze({field,main,layers:Object.freeze(layers)});
export const PRESETS=Object.freeze({
  clear:preset("clear",-1,layer("FEW","Ci",25000)),
  few:preset("few",0,layer("FEW","Cu",2500),layer("FEW","Ci",25000)),
  scattered:preset("scattered",1,layer("FEW","Cu",2000),layer("SCT","Cu",3500)),
  broken:preset("broken",1,layer("FEW","Cu",2000),layer("BKN","Ac",10000)),
  cloudy:preset("grey",1,layer("FEW","St",1500),layer("BKN","Sc",2500),layer("OVC","As",8000)),
  rain:preset("grey",1,layer("FEW","St",1000),layer("BKN","Sc",1800),layer("OVC","Ns",3000)),
  fog:preset("grey",1,layer("FEW","St",1500),layer("BKN","Sc",2500),layer("OVC","As",8000))
});
export const FEET=.0003048; // km
const presetOf=weather=>PRESETS[weather]||PRESETS.clear;
/** The layers as an airport report writes them, e.g. "FEW020 BKN100". Thin cirrus alone is reported as no significant cloud. */
export function cloudReport(weather){
  if(weather==="fog")return "VV001";
  const {main,layers}=presetOf(weather);
  return main<0?"NSC":layers.map(l=>l.amount+String(Math.round(l.feet/100)).padStart(3,"0")).join(" ");
}
/** The lowest layer that covers more than half of the sky, in feet; null without one. */
export const ceiling=weather=>presetOf(weather).layers.filter(l=>l.amount==="BKN"||l.amount==="OVC").reduce((m,l)=>m===null||l.feet<m?l.feet:m,null);
export const cloudsFor=weather=>presetOf(weather).field;
/** How large a drawn field is laid out: its underside stands at the height of the weather. null: no low or middle layer. */
export function layOut(weather,fields){
  const {field,main,layers}=presetOf(weather),f=fields[field];if(main<0)return null;
  const base=layers[main].feet*FEET,scale=base/f.base;
  return {field,scale,deck:f.deck*scale,slab:[base,base+(f.slab[1]-f.base)*scale],relief:f.relief*scale};
}
/** The clouds are drawn for light from below, from the side and from high above; above these heights of the sun the next one serves. */
export const LIGHT_FROM=Object.freeze([[14,"high"],[2.6,"side"],[-90,"under"]]);
export function lightFor(field,elevation,fields){
  const {light}=fields[field],names=light?Object.keys(light):[];
  return names.length<2?names[0]??null:LIGHT_FROM.find(([from])=>elevation>=from)[1];
}

/**
 * What is shown for weather, sun and height of the eye (km): {field, light, mood, bare, near, deck, scale}.
 * bare: there are no low clouds with a form, so their pictures are not needed. near: the layer for looks from above and from
 * inside, or null. above: whether the eye was above the layer before, so that a level flight along its top does not flicker.
 */
export function skyState(weather,elevation,eye,fields,above=false){
  const low=layOut(weather,fields),field=cloudsFor(weather),state={field,light:lightFor(field,elevation,fields),deck:low?.deck??0,scale:low?.scale??1};
  if(!low)return {...state,mood:"clear",bare:true,above:false,near:null};
  const over=eye>low.slab[1]-(above?.1:0),near={...low,sheet:weather==="fog"&&eye<low.slab[0]+.1?FOG_SLAB:low.slab};
  // Over a closed layer the sky is the one of a clear day. Its own clouds lie below and are seen from above.
  if(field==="grey"&&over)return {field:"clear",light:null,deck:0,scale:1,mood:"clear",bare:true,above:true,near};
  const inFog=weather==="fog"&&eye<FOG_SLAB[1];
  return {...state,mood:weather==="fog"&&!inFog?"cloudy":weather in MOOD?weather:"clear",bare:inFog,above:over,near};
}
export const sameSky=(a,b)=>!!a&&!!b&&a.field===b.field&&a.light===b.light&&a.mood===b.mood&&a.bare===b.bare&&a.scale===b.scale;

/** What the weather does to the colours of the closed layer. noon: how much brighter than calculated it is shown once the sun is high, see noonLight(). */
export const MOOD=Object.freeze({
  clear:Object.freeze({light:1,forms:1,grey:0}),cloudy:Object.freeze({light:1,forms:1,grey:0,noon:1.5}),
  rain:Object.freeze({light:.68,noon:1.35,forms:.9,grey:.4}),
  fog:Object.freeze({light:.92,noon:1.35,forms:0,grey:.55}) // no form from the ground
});

// ---- colours: files FIELD+HEIGHT.sky, one for each of some heights of the sun
export const TABLE=Object.freeze({size:64,tables:5,air:32});
const COUNT=TABLE.tables*TABLE.size*TABLE.size*3,AIR=TABLE.air*TABLE.air*3;
export function fromHalf(h){const e=h>>10&31,m=h&1023,s=h&0x8000?-1:1;return e===0?s*m*2**-24:e===31?s*Infinity:s*(1+m/1024)*2**(e-15);}
let halves=null;
const halfTable=()=>{if(!halves){halves=new Float32Array(65536);for(let i=0;i<65536;i++)halves[i]=fromHalf(i);}return halves;};
/** The unpacked bytes of a file: {colours, air}. They are half floats as steps from neighbour to neighbour, high bytes first. */
export function readColours(bytes){
  if(bytes.length!==2*(COUNT+AIR))throw new Error("天空顏色表格式不符");
  const table=halfTable(),part=(from,n,planes,w)=>{
    const out=new Float32Array(n),v=new Uint16Array(n),per=w*w;
    for(let i=0;i<n;i++)v[i]=bytes[from+i]<<8|bytes[from+n+i];
    for(let p=0;p<planes*3;p++)for(let y=0;y<w;y++)for(let x=0;x<w;x++){const i=p*per+y*w+x;v[i]+=x?v[i-1]:y?v[i-w]:0;} // wraps at 65536 like the steps
    for(let p=0;p<planes;p++)for(let c=0;c<3;c++)for(let i=0;i<per;i++)out[(p*per+i)*3+c]=table[v[(p*3+c)*per+i]];
    return out;
  };
  return {colours:part(0,COUNT,TABLE.tables,TABLE.size),air:part(2*COUNT,AIR,1,TABLE.air)};
}
/** The two entries of `nodes` (sorted by el) around a height of the sun: {a, b, t}; ready(node) false: as if it were not there. */
export function nodesAround(nodes,elevation,ready=()=>true){
  const have=nodes.filter(ready);if(!have.length)return null;
  let b=have.findIndex(n=>n.el>=elevation);if(b<0)b=have.length-1;
  const a=b&&have[b].el>elevation?b-1:b,span=have[b].el-have[a].el;
  return {a:have[a],b:have[b],t:span?clamp((elevation-have[a].el)/span):0};
}
const mix=(p,q,t)=>Array.isArray(p)?p.map((x,i)=>x+(q[i]-x)*t):p+(q-p)*t;
/** How the picture is developed and how much light the scene gets between two nodes. */
export const developBetween=({a,b,t})=>Object.fromEntries(["gamma","keep","film","disc","ambient","sun","front"].map(k=>[k,a[k]&&b[k]?mix(a[k],b[k],t):null]));

const luma=(d,i)=>d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722;
/** The average cloud, for weather without forms. */
function averageCloud(p,q,t){
  const S=TABLE.size,mean=[0,0,0];let n=0;
  for(let y=8;y<40;y+=4)for(let x=0;x<S;x+=4){for(let c=0;c<3;c++){const g=k=>{const i=((k*S+y)*S+x)*3+c;return p[i]+(q[i]-p[i])*t;};mean[c]+=g(1)+g(2)*.72+g(3)*.6;}n++;}
  return mean.map(x=>x/n);
}
/** What developed() of sky-shaders.mjs makes of a colour, before the coding for the screen. */
export function developedLight(c,{gamma,keep,film}){
  const y0=luma(c,0),g=c.map(x=>x*((y0*5.5556)**(gamma-1)*(1-film)+(x*5.5556)**(gamma-1)*film)),y=luma(g,0),soft=x=>1-Math.exp(-1.05*x-.25*x*x);
  return g.map(x=>clamp(soft(x)*(1-keep)+x*soft(y)/y*keep));
}
/** The film curve of the other scenery: ACES as three.js has it, (x(x+a)-b)/(x(cx+d)+e), at the exposure of the viewer: 1.2, of which three.js makes 1.2/.6. */
export const FILM=Object.freeze({exposure:2,a:.0245786,b:.000090537,c:.983729,d:.432951,e:.238081});
export function filmed(light){
  const m=(a,v)=>a.map(r=>r[0]*v[0]+r[1]*v[1]+r[2]*v[2]),{exposure,a,b,c,d,e}=FILM;
  const v=m([[.59719,.35458,.04823],[.076,.90834,.01566],[.0284,.13383,.83777]],light.map(x=>x*exposure)).map(x=>(x*(x+a)-b)/(x*(c*x+d)+e));
  return m([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]],v).map(x=>clamp(x));
}
/** The light that this film curve shows as bright as `want`, in the same hue. */
export function forFilm(want){
  const y=luma(want,0);let lo=1e-5,hi=8;
  for(let i=0;i<30;i++){const k=Math.sqrt(lo*hi);if(luma(filmed(want.map(x=>x*k)),0)<y)lo=k;else hi=k;}
  return want.map(x=>x*Math.sqrt(lo*hi));
}
/** From this brightness of the average cloud, reached with the sun 3 degrees high, to this one, at 30 degrees, `noon` of the mood comes in: evening and night stay as calculated. */
const NOON=Object.freeze({from:.22,to:.30});
const noonLight=(p,q,t,{light,noon=1})=>noon===1?light:light*(1+(noon-1)*smooth(NOON.from,NOON.to,luma(averageCloud(p,q,t),0)));
/**
 * Colours for the graphics card: RGBA rows, each table with its edge rows doubled. pairs: {a, b, t} with .data of readColours().
 * mood: see MOOD. thicker: how much of the layer the eye cannot see as forms.
 */
export function paintColours({a,b,t},mood,out=new Float32Array(TABLE.size*(TABLE.size+2)*TABLE.tables*4)){
  const S=TABLE.size,p=a.data.colours,q=b.data.colours,{forms,grey}=mood,light=noonLight(p,q,t,mood);let mean=null;
  if(forms<1)mean=averageCloud(p,q,t);
  for(let k=0;k<TABLE.tables;k++)for(let r=0;r<S+2;r++){
    const y=clamp(r-1,0,S-1);
    for(let x=0;x<S;x++){
      const i=((k*S+y)*S+x)*3,o=((k*(S+2)+r)*S+x)*4;
      for(let c=0;c<3;c++)out[o+c]=p[i+c]+(q[i+c]-p[i+c])*t;
      if(mean){ // k 0, 1, 4 carry the even light, 2 and 3 (sun and sky in the forms) go
        const even=k===2||k===3?0:.88+.20*(y/S);for(let c=0;c<3;c++)out[o+c]=out[o+c]*forms+mean[c]*even*(1-forms);
      }
      if(grey){const l=luma(out,o);for(let c=0;c<3;c++)out[o+c]+=(l-out[o+c])*grey;}
      if(light!==1)for(let c=0;c<3;c++)out[o+c]*=light;
      out[o+3]=1;
    }
  }
  return out;
}
/** The light of the air in all directions for the rest of the scenery: size x size, RGBA, laid out as skyAt() reads it. film: see developBetween(). */
export function paintAir({a,b,t},mood,size,out=new Float32Array(size*size*4),film=null){
  const N=TABLE.air,p=a.data.air,q=b.data.air,at=(x,y,c)=>{const i=(y*N+x)*3+c;return p[i]+(q[i]-p[i])*t;},light=noonLight(a.data.colours,b.data.colours,t,mood);let mean=null;
  if(mood.forms<1){mean=[0,0,0];for(let y=2;y<24;y+=3)for(let x=0;x<N;x+=4)for(let c=0;c<3;c++)mean[c]+=at(x,y,c)/64;}
  if(mood.forms===0&&film){ // in fog the air is the sky: both must come out the same on the screen
    const c=averageCloud(a.data.colours,b.data.colours,t),l=luma(c,0),one=forFilm(developedLight(c.map(x=>(x+(l-x)*mood.grey)*.89*light),film));
    for(let i=0;i<size*size;i++)out.set([...one,1],i*4);
    return out;
  }
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=i/(size-1)*(N-1),v=j/(size-1)*(N-1),x=Math.min(u|0,N-2),y=Math.min(v|0,N-2),f=u-x,g=v-y,o=(j*size+i)*4;
    for(let c=0;c<3;c++)out[o+c]=(at(x,y,c)*(1-f)+at(x+1,y,c)*f)*(1-g)+(at(x,y+1,c)*(1-f)+at(x+1,y+1,c)*f)*g;
    if(mean)for(let c=0;c<3;c++)out[o+c]=out[o+c]*mood.forms+mean[c]*(1-mood.forms);
    if(mood.grey){const l=luma(out,o);for(let c=0;c<3;c++)out[o+c]+=(l-out[o+c])*mood.grey;}
    for(let c=0;c<3;c++)out[o+c]*=light;
    out[o+3]=1;
  }
  return out;
}

// ---- movement
/** The wind of the scene, from where the radio reports it, as fast as it may be at the height of the clouds. 示意. */
export const CLOUD_WIND=Object.freeze({from:WIND.from,low:.007,high:.011}); // km/s
/** So far may a picture be moved from where it was made, as a share of the height of its layer; beyond, clouds overhead are drawn out. */
export const REACH=.42;
/** Seconds: change of the clouds in the course of time; after a choice of the user; without motion. */
export const CHANGE=Object.freeze({slow:60,asked:3,plain:1.2});
/** Radians a second at which clouds overhead go by, the fastest of the layers: deck, highDeck and front in km, 0 without that layer. */
export const passing=({deck=0,highDeck=0,front=0})=>Math.max(deck&&CLOUD_WIND.low/deck,highDeck&&CLOUD_WIND.high/highDeck,front&&CLOUD_WIND.low/front);
/** East and north of the way of the clouds in `seconds`, km. */
export function windWay(seconds,speed){const a=(CLOUD_WIND.from+180)*Math.PI/180;return [Math.sin(a)*speed*seconds,Math.cos(a)*speed*seconds];}
/** Ground directions of a picture, as the shader has them: v along `turn`, and to its side. */
export const inPicture=([x,z],[tx,tz],side)=>[x*tx+z*tz,(-x*tz+z*tx)*side];
/** Way from the place a picture was made for, seen in it: what the clouds moved less what the eye moved (both km, world x and z). */
export function movedIn(cloud,eye,turn,side){return inPicture([cloud[0]-eye[0],cloud[1]-eye[1]],turn,side);}
/** Pieces of the layer repeat, so a long way can be cut back without anything to be seen. */
export const cutBack=(way,size)=>way-size*Math.round(way/size);

/** The high cloud has only its one picture: it comes along with the aircraft before it would be drawn out. */
export const held=(way,reach)=>{const d=Math.hypot(...way),k=d>1e-6?reach*Math.tanh(d/reach)/d:1;return way.map(x=>x*k);};
/** Degrees by which the sun may leave the middle of the picture before the clouds are lit wrongly. A high sun may go farther. */
export const turnAllowed=elevation=>20/Math.max(.25,Math.cos(elevation*Math.PI/180));

// ---- in and above the clouds. slab: underside and top of the layer, km above the airport
/** open: how far the layer overhead has gone; top: the layer seen from above; inside: cloud right around the eye. */
export function nearLayer(eye,[base,top]){
  return {open:smooth(base-.02,top-.02,eye),top:smooth(top-.06,top+.16,eye),inside:smooth(base-.12,base+.05,eye)*(1-smooth(top,top+.18,eye))};
}
export const NO_LAYER=Object.freeze({open:0,top:0,inside:0});
/** Height of the single low clouds before the layer (km), and how much of them is shown. */
export const frontDeck=(weather,front)=>presetOf(weather).layers[0].feet*FEET*front;
export const frontShown=(eye,way,deck)=>(1-smooth(.25*deck,.8*deck,eye))*(1-smooth(REACH*1.5,REACH*3,way/deck));
/** Flying: the picture made for one place is no longer enough, and pieces of the layer take over. */
export const flies=(eye,speed)=>eye>.12||speed>.045;
/** How far the pieces have taken over, for a way of so many km from where the picture was made. */
export const tiledFor=(eye,way,deck)=>Math.max(smooth(.25,REACH,way/deck),smooth(.35,.7,eye/deck));
/** 0 below and 1 above the weather: how far rain, fog and lack of sunlight are left behind. */
export const leftBehind=(eye,weather,[base,top])=>weather==="fog"?smooth(.10,FOG_SLAB[1]+.05,eye):smooth(base,top,eye);
/** Metres one can see. */
export const clearAbove=(visibility,behind)=>visibility*Math.exp(Math.log(Math.max(1,38000/visibility))*behind);

/** Ground direction from the airport to the middle of the city, scene axes: over the terminal. 示意. */
export const CITY=Object.freeze([-1,0]);
/** How far the lamps of the city are what lights the clouds, 0 to 1: from the sun 2 degrees under the horizon on, all at 9. */
export const cityGlow=elevation=>{const t=clamp((-2-elevation)/7);return t*t*(3-2*t);};
/** Local time at which the sun passes a height, by halving; sunAt(hours) gives its elevation. evening: on the way down. */
export function hourOfSun(sunAt,elevation,evening){
  let a=evening?12:0,b=evening?24:12;
  for(let i=0;i<40;i++){const m=(a+b)/2;if((sunAt(m)>elevation)===evening)a=m;else b=m;}
  return (a+b)/2;
}
