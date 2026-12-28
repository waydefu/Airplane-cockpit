// SPDX-License-Identifier: GPL-2.0-only
// Surface data, procedural micro-detail, light model and shader text for the flight deck. No three.js, no DOM.
import {SCREEN} from "./glass-light-logic.mjs";import {CABIN_PARS,CABIN_VERTEX_PARS} from "./cabin-light-logic.mjs";
export const DETAIL=Object.freeze({none:0,paint:1,plastic:2,leather:3,fabric:4,metal:5,glass:6});

// ---- sidecar ----------------------------------------------------------------------------------------------------
/**
 * Reads cockpit.surface.json and the unzipped cockpit.surface.bin.gz: eight bytes per vertex, four for the attribute
 * surfaceA and four for surfaceB. First comes the first byte of all vertices of all meshes, then the second, and so on.
 * Returns Map "name|primitive" -> {count,a,b}, or null when the data was made for another model or has another length than
 * the list says. It does not notice changed bytes; materials.mjs compares the SHA-256 for that.
 */
export function readSidecar(json,data,modelHash){
  if(!json||!Array.isArray(json.meshes)||!json.meshes.length||!modelHash||json.modelHash!==modelHash)return null;
  if(!json.meshes.every(m=>typeof m.name==="string"&&Number.isSafeInteger(m.count)&&m.count>0))return null;
  const total=json.meshes.reduce((n,m)=>n+m.count,0),meshes=new Map();let first=0;
  if(data.length!==total*8)return null;
  for(const {name,primitive=0,count} of json.meshes){
    const [a,b]=[0,4].map(from=>{
      const out=new Uint8Array(count*4);
      for(let c=0;c<4;c++){const at=(from+c)*total+first;for(let v=0;v<count;v++)out[v*4+c]=data[at+v];}
      return out;
    });
    meshes.set(name+"|"+primitive,{count,a,b});first+=count;
  }
  return meshes;
}

// ---- reflection cube (made by scripts/build-surface-detail.mjs) --------------------------------------------------
export const ROOM_SIZE=64,ROOM_LEVELS=6;
/** Perceptual roughness a mip level was filtered for; the shader uses lod=1+roughness*(ROOM_LEVELS-2), one
 * texel softer at the glossy end because the first level is too coarse for a sharp mirror image. */
export const roomRoughness=level=>level/(ROOM_LEVELS-1);
export const ROOM_BYTES=(()=>{let n=0;for(let l=0;l<ROOM_LEVELS;l++)n+=6*4*(ROOM_SIZE>>l)**2;return n;})();
/** Cuts the file into levels[level][face]. Throws if the size is wrong. */
export function sliceRoom(bytes){
  if(bytes.length!==ROOM_BYTES)throw new Error("surface-detail size "+bytes.length);
  const levels=[];let at=0;
  for(let l=0;l<ROOM_LEVELS;l++){const n=(ROOM_SIZE>>l)**2*4,faces=[];for(let f=0;f<6;f++){faces.push(bytes.subarray(at,at+n));at+=n;}levels.push(faces);}
  return levels;
}

// ---- sun ---------------------------------------------------------------------------------------------------------
// Direct sun reaches a spot only if nothing of the flight deck lies between it and the sun. materials.mjs draws the
// depth of the cockpit as seen from the sun once per sun direction; every frame just compares with it.
export const SUN_MAP=1024;
/** Openings of the captain's side windows seen as polygons [x,y,z], a little larger than the glass; the other side mirrors z. */
export const WINDOWS=Object.freeze([
  [[-.97,.38,-.02],[-.42,.40,.97],[-.05,.89,.77],[-.49,.84,-.02]],
  [[-.24,.36,1],[.39,.32,1.38],[.36,.90,.93],[-.03,.90,.75]],
  [[.34,.32,1.36],[.95,.28,1.56],[1,.70,1.42],[.88,.91,1.18],[.36,.91,.93]]
]);
/** Everything that can be hit by the sun and be seen from the seats lies in this box; it bounds the depth range. */
const DECK=[[-1,-.55,-1.7],[1.75,1.7,1.7]];
/**
 * Smallest rectangle around the window openings as seen from the sun. d: unit vector towards the sun.
 * Writes a column-major world to clip matrix (z -1 towards the sun). What the rectangle leaves out gets no sun.
 */
export function sunMatrix(d,out=new Float32Array(16)){
  const flat=Math.hypot(d[0],d[2]),a=flat>1e-4?[-d[2]/flat,0,d[0]/flat]:[0,0,1]; // level axis across the beam
  const b=[d[1]*a[2]-d[2]*a[1],d[2]*a[0]-d[0]*a[2],d[0]*a[1]-d[1]*a[0]];
  let best=Infinity,box=null;
  for(let i=0;i<18;i++){
    const c=Math.cos(i*Math.PI/36),s=Math.sin(i*Math.PI/36),u=[0,1,2].map(k=>a[k]*c+b[k]*s),v=[0,1,2].map(k=>b[k]*c-a[k]*s);
    // The long edges in the cockpit run across it. Along the rows of the map their shadows would show wide steps.
    if(Math.min(Math.abs(u[2]),Math.abs(v[2]))<.4*Math.max(Math.abs(u[2]),Math.abs(v[2])))continue;
    const r=[Infinity,-Infinity,Infinity,-Infinity];
    for(const w of WINDOWS)for(const [x,y,z] of w)for(const side of [1,-1]){
      const p=x*u[0]+y*u[1]+z*side*u[2],q=x*v[0]+y*v[1]+z*side*v[2];
      r[0]=Math.min(r[0],p);r[1]=Math.max(r[1],p);r[2]=Math.min(r[2],q);r[3]=Math.max(r[3],q);
    }
    const area=(r[1]-r[0])*(r[3]-r[2]);if(area<best){best=area;box={u,v,r};}
  }
  let near=-Infinity,far=Infinity;
  for(const x of [0,1])for(const y of [0,1])for(const z of [0,1]){const t=DECK[x][0]*d[0]+DECK[y][1]*d[1]+DECK[z][2]*d[2];near=Math.max(near,t);far=Math.min(far,t);}
  const {u,v,r}=box,m=.06,rows=[[u,r[0]-m,r[1]+m,1],[v,r[2]-m,r[3]+m,1],[d,far,near,-1]];
  rows.forEach(([axis,lo,hi,sign],i)=>{const k=2*sign/(hi-lo);for(let c=0;c<3;c++)out[c*4+i]=axis[c]*k;out[12+i]=-sign*(hi+lo)/(hi-lo);});
  out[3]=out[7]=out[11]=0;out[15]=1;return out;
}
export const SUN_VERTEX="uniform mat4 uSun;void main(){gl_Position=uSun*modelMatrix*vec4(position,1.);}";
export const SUN_FRAGMENT="void main(){gl_FragColor=vec4(1.);}";

// ---- micro-detail ------------------------------------------------------------------------------------------------
// One small tile per material class: RG slope, B cavity (mean .5), A roughness change (mean .5).
// Every mip level adds the slope variance it averaged away to the roughness, so distant surfaces turn duller
// instead of glittering, and fade to a flat normal by themselves.
export const DETAIL_SIZE=256,DETAIL_LAYERS=6;
/** Edge length of one tile in metres, by layer. Layer 0 holds broad smears: faint on plain and glass
 * parts, and read once more at SMEAR_TILE on everything as wear. */
export const DETAIL_TILE=Object.freeze([.16,.036,.05,.062,.055,.06]);
export const SMEAR_TILE=1.13;
function lattice(seed){let s=seed*7919+17;return ()=>(s=s*48271%2147483647)/2147483647;}
function blur(h,size,radius,alongY){
  const out=new Float32Array(h.length),w=1/(2*radius+1),m=size-1,step=alongY?size:1,line=alongY?1:size;
  for(let j=0;j<size;j++){
    const o=j*line;let sum=0;
    for(let k=-radius;k<=radius;k++)sum+=h[o+(k&m)*step];
    for(let i=0;i<size;i++){out[o+i*step]=sum*w;sum+=h[o+((i+radius+1)&m)*step]-h[o+((i-radius)&m)*step];}
  }
  return out;
}
/** Tiling noise, zero mean and unit deviation. */
function noise(size,seed,rx,ry=rx){
  const r=lattice(seed);let h=new Float32Array(size*size);
  for(let i=0;i<h.length;i++)h[i]=r();
  if(rx)h=blur(blur(h,size,rx,false),size,rx,false);
  if(ry)h=blur(blur(h,size,ry,true),size,ry,true);
  return level(h);
}
function level(h){
  let a=0,q=0;for(const x of h)a+=x;a/=h.length;for(const x of h)q+=(x-a)**2;q=1/Math.sqrt(q/h.length||1);
  for(let i=0;i<h.length;i++)h[i]=(h[i]-a)*q;
  return h;
}
/** Keeps only what is finer than radius, so grain fades out with distance instead of turning into dents. */
function fine(h,size,radius){
  const low=blur(blur(h,size,radius,false),size,radius,true),out=new Float32Array(h.length);
  for(let i=0;i<h.length;i++)out[i]=h[i]-low[i];
  return level(out);
}
// height field, root mean square slope, cavity contrast, roughness field and its amount
const RECIPES=[
  size=>({h:noise(size,3,9),slope:.004,cavity:.05,r:noise(size,4,20,7),rough:.16}),
  size=>({h:fine(noise(size,11,1),size,4),slope:.02,cavity:.015,r:noise(size,13,5),rough:.05}),
  size=>{const a=noise(size,21,1),b=noise(size,22,2);for(let i=0;i<a.length;i++)a[i]=Math.max(-.7,a[i])+b[i]*.35;return {h:fine(a,size,6),slope:.055,cavity:.04,r:noise(size,23,4),rough:.05};},
  size=>{ // leather: soft irregular folds, no closed cells
    const a=noise(size,31,3),b=noise(size,32,4),c=noise(size,34,2),h=new Float32Array(a.length),r=new Float32Array(a.length);
    for(let i=0;i<h.length;i++){const u=Math.abs(a[i]+b[i]*.5),v=Math.abs(b[i]-c[i]*.6);h[i]=Math.min(1.1,u)+Math.min(.9,v)*.7+c[i]*.12;r[i]=-h[i];}
    return {h:fine(h,size,14),slope:.04,cavity:.03,r:level(r),rough:.05};},
  size=>{ // plain weave, 32 threads each way
    const h=new Float32Array(size*size),r=lattice(41),n=32,p=size/n,tx=new Float32Array(n),ty=new Float32Array(n),f=noise(size,42,1);
    for(let i=0;i<n;i++){tx[i]=r();ty[i]=r();}
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=x/p|0,j=y/p|0,u=(x%p+.5)/p,v=(y%p+.5)/p,over=(i+j)&1;
      const across=Math.sin(Math.PI*(over?u:v)),along=Math.sin(Math.PI*(over?v:u));
      h[y*size+x]=Math.sqrt(across)*(.55+.45*along)+(over?tx[i]:ty[j])*.25+f[y*size+x]*.10;
    }
    return {h,slope:.36,cavity:.26,r:noise(size,43,5),rough:.04};},
  size=>{const h=noise(size,51,24,0),b=noise(size,52,9,1);for(let i=0;i<h.length;i++)h[i]=h[i]*.8+b[i]*.5;return {h,slope:.045,cavity:.04,r:h,rough:.09};}
];
const byte=x=>Math.max(0,Math.min(255,Math.round((x*.5+.5)*255)));
/** One layer with all its mip levels: an array of RGBA8 levels, finest first. */
export function detailLayer(index,size=DETAIL_SIZE){
  const {h,slope,cavity,r,rough}=RECIPES[index](size),m=size-1,n=size*size;
  let sx=new Float32Array(n),sy=new Float32Array(n),q=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,a=h[y*size+((x+1)&m)]-h[y*size+((x-1)&m)],b=h[((y+1)&m)*size+x]-h[((y-1)&m)*size+x];
    sx[i]=a;sy[i]=b;q+=a*a+b*b;
  }
  q=slope/Math.sqrt(q/n||1);let var2=new Float32Array(n);
  for(let i=0;i<n;i++){sx[i]=Math.max(-1,Math.min(1,sx[i]*q));sy[i]=Math.max(-1,Math.min(1,sy[i]*q));var2[i]=sx[i]**2+sy[i]**2;}
  let cav=level(Float32Array.from(h)),ro=level(Float32Array.from(r));
  for(let i=0;i<n;i++){cav[i]=Math.max(-1,Math.min(1,cav[i]*cavity));ro[i]*=rough;}
  const out=[];
  for(let s=size;;s>>=1){
    const d=new Uint8Array(s*s*4);
    for(let i=0;i<s*s;i++){
      d[i*4]=byte(sx[i]);d[i*4+1]=byte(sy[i]);d[i*4+2]=byte(cav[i]);
      d[i*4+3]=byte(ro[i]+Math.min(.5,Math.max(0,var2[i]-sx[i]**2-sy[i]**2)*3));
    }
    out.push(d);
    if(s===1)return out;
    const half=f=>{const t=s>>1,g=new Float32Array(t*t);for(let y=0;y<t;y++)for(let x=0;x<t;x++){const o=2*y*s+2*x;g[y*t+x]=(f[o]+f[o+1]+f[o+s]+f[o+s+1])/4;}return g;};
    sx=half(sx);sy=half(sy);cav=half(cav);ro=half(ro);var2=half(var2);
  }
}
/** Joins layers into the level data of a 2D array texture: levels[level] holds all layers one after another. */
export function detailLevels(layers){
  return layers[0].map((first,l)=>{const d=new Uint8Array(first.length*layers.length);layers.forEach((x,i)=>d.set(x[l],i*first.length));return d;});
}
export const DETAIL_BYTES=((size=DETAIL_SIZE)=>{let n=0;for(let s=size;s>=1;s>>=1)n+=s*s*4*DETAIL_LAYERS;return n;})();
// ---- light -------------------------------------------------------------------------------------------------------
const luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
/** How much of the skylight's tint survives the eye's adaptation to it. Surfaces keep their own colour. */
export const TINT={sky:.25,ground:.4,sun:.8};
const tinted=(color,keep,level,out)=>{const l=Math.max(1e-4,luma(color));for(let i=0;i<3;i++)out[i]=mix(1,color[i]/l,keep)*level;return out;};
/**
 * Radiances the shader multiplies with the baked visibilities. All arrays are reused.
 * sky and ground: what the windows show; sun: direct beam; cabin: light bounced inside, lamps: the part of it that is no daylight; room: brightness of the cabin
 * in reflections; glow: screens in reflections; dim: how far displays are turned down, 0 by day.
 */
export function createLight(){return {sky:[0,0,0],ground:[0,0,0],sun:[0,0,0],cabin:[0,0,0],lamps:[0,0,0],room:[0,0,0],glow:[0,0,0],direction:[0,1,0],toe:0,dim:0};}
export function computeLight(l,out=createLight()){
  const {sunDirection=[.4,.8,.4],sunColor=[1,.95,.88],sunIntensity=3,skyColor=[.72,.84,1],groundColor=[.34,.33,.31],skyIntensity=2.5,night=false,panel=0,flood=0,dome=0,displays}=l||{};
  const d=Math.hypot(...sunDirection)||1;for(let i=0;i<3;i++)out.direction[i]=sunDirection[i]/d;
  // Eyes and cameras adapt to the bright outside, so by day the flight deck looks dim against it, most of all while the
  // sun is low. At night nothing outside is bright and the lamps' own levels count.
  // Broken cloud (a weakened sun) darkens the apron more than the sky that lights the cabin; the same factor evens that out.
  const sun=Math.max(0,sunIntensity),weak=smooth(0,1.3,sun)*(1-smooth(1.3,3,sun));
  const dayness=smooth(.3,2,skyIntensity),adapted=mix(1,mix(LIGHT.lowSun,1,smooth(0,.8,out.direction[1]))*mix(1,LIGHT.cloud,weak),dayness);
  const bright=smooth(.8,2,skyIntensity),sky=Math.max(0,skyIntensity)*luma(skyColor)*adapted; // bright: full daylight only, where LIGHT.day counts
  // The apron is lit by sky and sun; groundColor is its share.
  const ground=(Math.max(0,skyIntensity)*luma(groundColor)*.9+sun*.10*Math.max(0,out.direction[1]))*adapted;
  tinted(skyColor,TINT.sky,sky*mix(LIGHT.sky,LIGHT.day.sky,bright),out.sky);
  tinted(groundColor,TINT.ground,ground*mix(LIGHT.ground,LIGHT.day.ground,bright),out.ground);
  const lamps=Math.max(0,1-Math.max(0,skyIntensity)/1.2);for(let i=0;i<3;i++)out.ground[i]+=APRON[i]*lamps; // stand floodlights take over as daylight fades
  tinted(sunColor,TINT.sun,sun*LIGHT.sun,out.sun);
  const inside=dome*LIGHT.dome+flood*LIGHT.flood;
  for(let i=0;i<3;i++){
    const day=(out.sky[i]+out.ground[i])*.5;out.glow[i]=[.10,.13,.15][i]*(displays??(panel>0?1:0));
    out.lamps[i]=[1,.96,.88][i]*(inside*.12+(night?.004:0))+out.glow[i]*.10+[1,.62,.3][i]*panel*.003;out.cabin[i]=day*LIGHT.bounce+out.lamps[i]; // what screens and lit legends scatter
    out.room[i]=day*LIGHT.room+[1,.96,.88][i]*(inside*4+panel*.05);
  }
  out.dim=SCREEN.dim*(1-smooth(.2,2,skyIntensity));
  out.toe=mix(LIGHT.toe,LIGHT.day.toe,bright)*Math.min(1,sky*LIGHT.sky/.6+dome+flood);
  return out;
}
const APRON=[.165,.132,.09];
/** day: what sky, ground and toe become in daylight. More light through the windows and a longer toe, so that the corners stay dark. */
export const LIGHT={sky:.65,ground:.8,lowSun:.5,cloud:.62,sun:.53,bounce:.65,room:3.6,toe:.019,dome:.35,flood:.12,day:{sky:1.4,ground:1.2,toe:.07}};
/**
 * Light through the windows for a surface that sees the share x of them: x*WINDOW_GAIN/(1+x*WINDOW_FADE). The windows are
 * many times brighter than the cabin but only a few per cent of what a panel sees; frames and pillars right at the glass
 * see half a hemisphere of them and would outshine the apron without the fade.
 */
export const WINDOW_GAIN=6.4,WINDOW_FADE=9;
/** Mirror images are held back: the outside is drawn darker than daylight really is, and so must its reflection be. */
export const MIRROR_GAIN=3;
export const PAINT_GREY=.56;
/**
 * Printed colours are never pure: their weaker channels are at least this part of the strongest one, by which channel that
 * is. Green gets little red and more blue, because the amber light of the panels adds red and takes blue away: so it stays
 * green by day and at night. Red gets least, or it would turn pink.
 */
export const PRINT_LEAST=Object.freeze([[0,.06,.05],[.07,0,.14],[.09,.14,0]]);

// ---- shaders -----------------------------------------------------------------------------------------------------
// What each class does with its tile: tiles per metre, slope, cavity, roughness change (also of the broad smears).
const f=x=>{const s=String(Math.round(x*1000)/1000);return /\./.test(s)?s:s+".";};
const vec=v=>"vec3("+v.map(f).join()+")";
export const CLASS_USE=[[0,0,0,.45],[1,3.4,4.2,1.8],[2,1.8,2.4,1.5],[3,1,1,1],[4,1,1,1],[5,1,1,1],[0,0,0,.1]];
const CLASS_GLSL=`const vec4 SF_CLASS[7]=vec4[7](${CLASS_USE.map(([layer,...k])=>`vec4(${f(1/DETAIL_TILE[layer])},${k.map(f).join()})`).join()});\nconst int SF_LAYER[7]=int[7](${CLASS_USE.map(c=>c[0]).join()});`;
export const PAINT_LOW=.4,PAINT_STEP=.06; // surfaceB.w: class in the lower three bits, paint correction PAINT_LOW+PAINT_STEP*n in the others
export const packClass=(detail,paint=1)=>detail+8*Math.max(0,Math.min(31,Math.round((paint-PAINT_LOW)/PAINT_STEP)));
export const unpackClass=b=>({detail:b&7,paint:PAINT_LOW+PAINT_STEP*(b>>3)});
export const VERTEX_PARS=`
attribute vec4 surfaceA;attribute vec4 surfaceB;
uniform mat4 uSfSunView;
varying vec4 vSfA,vSfB,vSfC;varying vec3 vSfN,vSfP;
#ifdef SF_DETAIL
flat varying vec4 vSfUse;flat varying ivec2 vSfKind;
${CLASS_GLSL}
#ifdef SF_CABIN${CABIN_VERTEX_PARS}
#endif
#endif`;
const LOST_CODE=packClass(DETAIL.plastic);
// Attributes that a merged mesh lost read (0,0,0,1); such parts get plain grey plastic values instead of black.
export const VERTEX_MAIN=`
{
bool lost=surfaceA.x+surfaceA.y+surfaceA.z==0.&&surfaceA.w==1.;
vSfA=lost?vec4(.8,.07,.5,0.):surfaceA;
vSfB.xyz=lost?vec3(.7,.5,0.):surfaceB.xyz*2.-1.;
vSfN=mat3(modelMatrix)*objectNormal;vSfP=(modelMatrix*vec4(transformed,1.)).xyz;
// Light of the screens: a strip across the main panel.
vec3 strip=vec3(-.53,.17,clamp(vSfP.z,-.6,.6))-vSfP;float near=dot(strip,strip);
vSfB.w=max(dot(vSfN,strip),0.)*step(-.525,vSfP.x)*inversesqrt(near+1e-4)/(1.+near*9.);
// Place in the sun's depth map, 2 mm off the surface, and the paint correction.
int code=lost?${LOST_CODE}:int(surfaceB.w*255.+.5);
vSfC=vec4((uSfSunView*vec4(vSfP+vSfN*.002,1.)).xyz*.5+.5,${f(PAINT_LOW)}+${f(PAINT_STEP)}*float(code>>3));
#ifdef SF_DETAIL
int kind=min(code&7,6);
vec3 axis=abs(objectNormal);
vSfUse=SF_CLASS[kind];
vSfKind=ivec2(SF_LAYER[kind],axis.x>max(axis.y,axis.z)?0:axis.y>axis.z?1:2);
#ifdef SF_CABIN
cabinPanel(vSfP,normalize(vSfN));
#endif
#endif
}`;
export const FRAGMENT_PARS=`
varying vec4 vSfA,vSfB,vSfC;varying vec3 vSfN,vSfP;
uniform vec3 uSfSky,uSfGround,uSfSun,uSfSunDir,uSfCabin,uSfRoom,uSfGlow;
uniform mediump samplerCube uSfCube;uniform highp sampler2DShadow uSfSunMap;uniform highp mat4 uSfSunViewBefore;uniform float uSfSunMix,uSfSunSide,uSfSunMaps;
#ifdef SF_DETAIL
flat varying vec4 vSfUse;flat varying ivec2 vSfKind;
uniform mediump sampler2DArray uSfDetail;
#endif
#ifdef SF_CABIN${CABIN_PARS}
#endif`;
export const GLINT=.055; // most a non-metal may mirror of the sun, relative to the sun on white paint
// Goes in front of the emissive chunk, so lamps added by feedback.mjs also see the corrected colour.
// SF_COLOUR: seats and carpet keep part of their colour. SF_LABEL: print that glows by itself is not darkened by occlusion.
export const FRAGMENT_ALBEDO=`
vec3 sfN=normalize(vSfN);
diffuseColor.rgb=min(diffuseColor.rgb*vSfC.w,vec3(.95));
float sfLevel=dot(sfN,uSfSunDir);
float sfRough=vSfA.z,sfAo=vSfA.x,sfOpen=vSfA.y,sfGrain=1.;
{ // The source model paints its panels far bluer than photographs of the aircraft show. Saturated print (green lines,
// red labels, blue legends) is above the threshold and only loses its last purity.
float top=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),chroma=(top-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))/(top+1e-4);
float grey=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
#ifdef SF_COLOUR
#ifdef SF_CARPET
sfGrain=smoothstep(.10,.30,chroma);sfRough=mix(.46,sfRough,sfGrain); // bare metal kick plates are part of this picture
#endif
diffuseColor.rgb=mix(diffuseColor.rgb,grey*SF_NEUTRAL,SF_COLOUR);
#else
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey),${f(PAINT_GREY)}*(1.-smoothstep(.70,.88,chroma))*step(diffuseColor.r,diffuseColor.b));
float second=(diffuseColor.r+diffuseColor.g+diffuseColor.b-top*(2.-chroma))/(top+1e-4),pure=smoothstep(.72,.9,chroma);
// Red, green and blue only; orange and yellow things, such as a pencil, have a strong second channel and are left alone.
vec3 least=diffuseColor.r>=top?${vec(PRINT_LEAST[0])}:diffuseColor.g>=top?${vec(PRINT_LEAST[1])}:${vec(PRINT_LEAST[2])};
diffuseColor.rgb=max(diffuseColor.rgb,least*(top*pure*(1.-smoothstep(.2,.35,second))));
#ifdef SF_LABEL
float orange=pure*step(top,diffuseColor.r)*smoothstep(.12,.22,second)*(1.-smoothstep(.4,.55,second)); // rings around knobs glow like the print beside them
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(grey),.5*orange)*(1.-.3*orange);
#endif
#endif
#ifdef SF_LABEL
diffuseColor.rgb*=1.-.12*min(grey,1.)*min(grey,1.);
#else
diffuseColor.rgb*=1.-.36*min(grey,1.)*min(grey,1.);
#endif
 // no paint, print or plastic reflects everything
}
#ifdef SF_DETAIL
{
vec2 duv=vSfKind.y==0?vSfP.zy:vSfKind.y==1?vSfP.xz:vSfP.xy;
vec4 d=texture(uSfDetail,vec3(duv*vSfUse.x,float(vSfKind.x)));
vec4 w=texture(uSfDetail,vec3(duv*${f(1/SMEAR_TILE)},0.));
sfGrain*=.2+.8*smoothstep(.38,.56,vSfA.z); // polished knobs and levers are nearly smooth
vec2 s=(d.xy*2.-1.)*(vSfUse.y*sfGrain);
sfN=normalize(sfN-(vSfKind.y==0?vec3(0.,s.y,s.x):vSfKind.y==1?vec3(s.x,0.,s.y):vec3(s,0.)));
diffuseColor.rgb*=(1.+(d.z*2.-1.)*vSfUse.z*sfGrain)*(.76+w.z*.48)*mix(.55,1.,smoothstep(.3,.95,vSfA.x));
vec2 q=vec2(dot(duv,vec2(.86,.51)),dot(duv,vec2(-.51,.86)));
float mark=smoothstep(.536,.556,texture(uSfDetail,vec3(q*vec2(1.7,5.3),5.)).z)*smoothstep(.48,.62,w.w)*step(vSfUse.x,28.)*step(27.,vSfUse.x);
diffuseColor.rgb+=(vec3(.34,.35,.37)-diffuseColor.rgb)*mark*.55;
sfRough+=((d.w*2.-1.)+(w.w-.5)*1.7*(1.25-sfRough))*vSfUse.w;
}
vec3 sfCurve=max(abs(dFdx(vSfN)),abs(dFdy(vSfN)));
sfRough+=min(max(max(sfCurve.x,sfCurve.y),sfCurve.z),.3);
#endif`;
// Replaces three's light loops. Texture samples besides the colour map: detail, smear, sun map (only where a surface faces
// the sun), reflection: four, minus three's own lookup table read that this makes unnecessary. "low": sun map, reflection.
export const FRAGMENT_MAIN=`
#ifndef SF_LABEL
totalEmissiveRadiance*=sfAo;
#else
totalEmissiveRadiance*=vec3(1.,.77,.72); // warm white of the integral lights, short of clipping
#endif
vec3 sfV=normalize(cameraPosition-vSfP),sfB=normalize(vSfB.xyz+vec3(0.,1e-4,0.));
float sfFacing=max(dot(normalize(vSfN),sfB),.25);
sfRough=clamp(sfRough,.06,1.);
vec3 sfAlbedo=diffuseColor.rgb;
vec3 sfF0=mix(vec3(.04),sfAlbedo,vSfA.w);
float sfNoV=clamp(dot(sfN,sfV),.02,1.);
// Cone that sees the windows: axis sfB, half angle from its cosine-weighted share.
float sfCone=sqrt(1.-min(sfOpen,.96));
vec3 sfOut=mix(uSfGround,uSfSky,smoothstep(-.35,.45,sfB.y));
float sfTurn=min(max(dot(sfN,sfB),0.)/sfFacing,1.5);
vec3 sfE=sfOut*(sfOpen*${f(WINDOW_GAIN)}/(1.+sfOpen*${f(WINDOW_FADE)})*sfTurn)+uSfCabin*(sfAo*sfAo*(.8+.2*sfN.y))+uSfGlow*(vSfB.w*sfAo);
#ifdef SF_CABIN
sfE=cabinE(sfE,vSfP,uSfSky,uSfGround,uSfGlow*(vSfB.w*sfAo)+uSfLamps*(sfAo*sfAo*(.8+.2*sfN.y)),sfOpen*(max(dot(normalize(vSfN),sfB)+.25,0.)/(sfFacing+.25)),smoothstep(-.35,.45,sfB.y),sfAo);
#endif
float sfNoL=max(dot(sfN,uSfSunDir),0.),sfBeam=smoothstep(0.,.08,sfLevel);
// Once the aircraft has turned two maps lie side by side. In a turn the light goes over from the one before to the last, point by point: each reads one of them.
vec4 sfAt=vec4(vSfC.xyz,uSfSunSide);
if(uSfSunMix<1.&&fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>=uSfSunMix)
  sfAt=vec4((uSfSunViewBefore*vec4(vSfP+vSfN*.002,1.)).xyz*.5+.5,1.-uSfSunSide);
sfAt.x=(clamp(sfAt.x,0.,1.)+sfAt.w)/uSfSunMaps;
if(sfNoL*sfBeam>0.)sfBeam*=textureLod(uSfSunMap,sfAt.xyz,0.);
sfE+=uSfSun*(sfNoL*sfBeam);
reflectedLight.indirectDiffuse=sfAlbedo*(1.-vSfA.w)*sfE;
vec3 sfR=reflect(-sfV,sfN);
vec4 sfRoom=textureLod(uSfCube,sfR,1.+sfRough*${f(ROOM_LEVELS-2)});
// The cube was traced between the seats; the cone tells whether this spot sees the windows in that direction.
float sfBlur=.12+.6*sfRough,sfSee=smoothstep(sfCone-sfBlur,sfCone+sfBlur,dot(sfR,sfB))*min(sfOpen*12.,1.);
vec3 sfL=(sfRoom.r*uSfSky+sfRoom.g*uSfGround)*(sfSee*${f(MIRROR_GAIN)})+(sfRoom.b*uSfRoom+sfRoom.a*uSfGlow)*sfAo;
// Share of the light a rough surface mirrors: own least-squares fit to a numerical integral of the GGX model
// (root mean square error .03 for F0=1, .01 for the grazing part).
float sfM=1.-sfNoV,sfM2=sfM*sfM;
float sfGraze=sfM2*(sfM2*(1.099+sfRough*(1.392*sfRough-2.47))+.037*sfRough);
float sfTotal=1.009+sfRough*(.669*sfNoV-.353+sfRough*(.117-1.266*sfNoV));
reflectedLight.indirectSpecular=sfL*(sfF0*(sfTotal-sfGraze)+sfGraze);
#ifdef SF_COLOUR
reflectedLight.indirectDiffuse+=sfE*(sfM2*sfM*.07*sfGrain); // loose fibres catch light at the silhouette
#endif
#ifdef SF_DETAIL
// Sun glint: GGX distribution (Walter et al. 2007) with the visibility term 1/(4 (L.H)^2) (Kelemen, Szirmay-Kalos 2001).
// A flat button has one normal, so it would flash as a whole: the lobe is kept wide and what it adds is limited.
vec3 sfH=normalize(sfV+uSfSunDir);
float sfA2=max(sfRough,.35);sfA2*=sfA2;sfA2*=sfA2;
float sfNoH=max(dot(sfN,sfH),0.),sfLoH=max(dot(uSfSunDir,sfH),.3),sfD=sfNoH*sfNoH*(sfA2-1.)+1.;
reflectedLight.directSpecular=uSfSun*(sfNoL*sfBeam)*min(sfF0*(.25*sfA2/(sfD*sfD*sfLoH*sfLoH)),vec3(${f(GLINT)}+.5*vSfA.w));
#endif`;
/**
 * Cut-out print with alpha to coverage: a one pixel edge around the cutoff while a texel covers a pixel. Once letters are
 * tiny the texture's own alpha is the coverage, so they thin out to grey instead of growing into blocks.
 */
export const PRINT_GLSL=`
{vec2 q=fwidth(vMapUv)*vec2(textureSize(map,0));float a=diffuseColor.a;
diffuseColor.a=mix(clamp((a-alphaTest)/max(fwidth(a),1e-4)+.5,0.,1.),min(a*1.25,1.),smoothstep(1.,2.5,max(q.x,q.y)));}
if(diffuseColor.a<.1)discard;`;
/**
 * Tone curve of the flight deck, on the largest channel so that hues stay. Dark end: p*p/(p+toe) gives contrast by day
 * and is off at night. Bright end: straight up to a, then a+(1-a)*x/(x+1-a), which starts with slope 1 and never reaches
 * white. Both are plain rational functions, no power or logarithm.
 */
export const TONE_GLSL=`
uniform float uSfToe;
vec3 sfTone(vec3 c){
c*=toneMappingExposure;
float p=max(c.r,max(c.g,c.b))+1e-5,k=p/(p+uSfToe),q=p*k,x=max(q-.42,0.);
return c*(k*(min(q,.42)+.58*x/(x+.58))/q);
}`;
export {SCREEN_VERTEX_PARS,SCREEN_VERTEX_MAIN,SCREEN_FRAGMENT_PARS,SCREEN_FRAGMENT_MAIN,SCREEN_LIMIT,LAMP_PARS,LAMP_FRAGMENT,screenRim} from "./glass-light-logic.mjs";
