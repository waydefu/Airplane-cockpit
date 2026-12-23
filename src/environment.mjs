// SPDX-License-Identifier: GPL-2.0-only
// The view outside a parked A320 at Taipei Songshan. Heavy work is baked offline by scripts/build-terrain.mjs;
// this module only relights it. See public/assets/rcss/NOTICE.txt for sources: apart from elevation data and
// the parked aircraft, buildings and airport details are illustrative, not a survey.
import * as THREE from "three";
import {openFile,readList,DownloadError,PRIORITY} from "./download.mjs";
import {smallPicture,soon} from "./small-pictures.mjs";
import {setAnisotropy,shapesOnGpu} from "./gpu-only.mjs";
import * as L from "./environment-logic.mjs";
import {createAmbient,flashingLamps} from "./ambient-logic.mjs";
import {VEHICLES,createTraffic} from "./traffic-logic.mjs";
import {joinLamps} from "./pavement-place-logic.mjs";
import {aimFloodlights,createApron,createOutsideLight,outsideGroundUniforms} from "./environment-outside.mjs";
import {createLand} from "./land.mjs";
import {createRuns,createSight} from "./draw-runs.mjs";
import {ballInView} from "./draw-runs-logic.mjs";
import {createSky} from "./sky.mjs";
import {placeStand} from "./stand-logic.mjs";
import {GROUND_VS,GROUND_FS,PANO_VS,PANO_FS,NEAR_VS,NEAR_FS,SKY_VS,SKY_FS,POINT_VS,POINT_FS,RAIN_VS,RAIN_FS,SPLASH_VS,SPLASH_FS,PANE_VS,PANE_FS} from "./environment-shaders.mjs";

const {RAD,PANO,STAND,clamp,smooth}=L,lerp=(a,b,t)=>a+(b-a)*t;
/** The one switch: real ground and sea (land.mjs), or the three pictures of the horizon that take over when it cannot be had. */
const REAL_GROUND=true;
/** Metres from the stand within which the picture of the city still fits, and beyond which it is gone. */
const CITY_FROM=90,CITY_TO=420;
/** Metres above the apron from which the ground is seen from above: the airport's picture was made for eyes near the ground. */
const PAVED_TO=60;
const EYE=STAND.eyeHeight,GROUND=STAND.groundY,FRONT=128,REAR=32,RINGS=96;
const VEHICLE_REACH=16; // metres from the origin of a vehicle to its farthest corner, at most

/**
 * textures: see textures.mjs. progress: see progress-logic.mjs. onGroup() is called whenever something new can be seen.
 * ship: see viewer-pose.mjs, where the aircraft may move, else null. It then stands on
 * the real pavement and not on the baked one; paving: pavement.mjs, which only comes with the switch.
 */
export function createEnvironment({renderer,tier="phone",textures:pictures,progress,ship=null,paving=null,onGroup=()=>{},realGround=REAL_GROUND}={}){
  const scene=new THREE.Scene();scene.matrixAutoUpdate=false;
  const skyData=new Float32Array(L.SKY_W*L.SKY_H*4),dayData=new Float32Array(skyData.length),skyHalf=new Uint16Array(skyData.length);
  const skyTex=new THREE.DataTexture(skyHalf,L.SKY_W,L.SKY_H,THREE.RGBAFormat,THREE.HalfFloatType);skyTex.minFilter=skyTex.magFilter=THREE.LinearFilter;
  const pixel=(r,g,b,a,srgb)=>{const t=new THREE.DataTexture(new Uint8Array([r,g,b,a]),1,1);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;};
  const stub={grey:pixel(120,120,120,90,true),lit:pixel(70,250,70,255),black:pixel(0,0,0,255),none:pixel(0,0,0,0)};
  const v3=()=>({value:new THREE.Vector3()}),v1=(x=0)=>({value:x});
  const shared={uKey:v3(),uSun:v3(),uAmb:v3(),uSunDir:v3(),uBeta:v3(),uOverCol:v3(),uSunAz:{value:new THREE.Vector2(1,0)},uOver:v1(),uLamp:v1(),uWet:v1(),uSky:{value:skyTex}};
  const extra={uLevelSun:v1(1),uTime:v1(),uPix:v1(1),uOn:v1(),uHaze:v1(),uRain:v1(),uOutside:v1()};
  const make=(vs,fs,uniforms={},o={})=>new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:{...shared,...uniforms},...o,...ship&&{defines:{...o.defines,DEPART:1}}});
  const owned=new Set(),keep=x=>{owned.add(x);return x;},textures=new Set([skyTex,...Object.values(stub)]);
  const put=(o,order,name)=>{o.name="env:"+name;o.renderOrder=order;o.matrixAutoUpdate=false;scene.add(o);return o;};
  const add=(geometry,material,order,name)=>put(new THREE.Mesh(keep(geometry),keep(material)),order,name);
  // Large meshes that draw only what the camera sees. size, most, spare: see draw-runs.mjs.
  const sight=createSight(),aimed=[];let mustAim=true;
  const runs=(geometry,material,order,name,options)=>{
    const r=createRuns({geometry,material,...options,put:(mesh,i)=>{keep(mesh.geometry);keep(material);put(mesh,order,i?name+"-"+(i+1):name);}});
    aimed.push(r);mustAim=true;return r;
  };
  const bearingAt=u=>L.panoRel(u>=1?0:u)*RAD; // the last column must land exactly on the first
  const buffer=(position,uv,index)=>{const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(position,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));if(index)g.setIndex(index);g.computeBoundingSphere();return g;};

  // ---- ground: a polar grid whose texture is laid out as seen from the stand, but which lies on the true plane.
  const angles=L.sectorAngles(FRONT,REAR),rings=L.groundRings(RINGS),sectorU=s=>s<=FRONT?s/FRONT*PANO.frontShare:PANO.frontShare+(s-FRONT)/REAR*(1-PANO.frontShare);
  // Where the pavement is drawn, only the middle of the picture is left: the ring at the edge lies between two of the others.
  const inner=ship?paving.BAKED_GROUND.radius:0,edge=ship?rings.findIndex(r=>r<=inner):0,row=edge?edge-(inner-rings[edge])/(rings[edge-1]-rings[edge]):0;
  function polar(sectors){
    const n=sectors+1,p=[],t=[],idx=[];
    for(let j=0;j<=RINGS+1;j++)for(let i=0;i<n;i++){const a=angles[i]*RAD,r=j>RINGS?0:j<edge?inner:rings[j];p.push(-Math.cos(a)*r,GROUND,-Math.sin(a)*r);t.push(sectorU(i),Math.min(1,Math.max(row,j)/RINGS));} // the last ring closes the centre
    for(let i=0;i<sectors;i++)for(let j=0;j<=RINGS;j++){const k=j*n+i;idx.push(k,k+1,k+n+1,k,k+n+1,k+n);} // sector by sector: one draw can leave out those behind the eye
    return buffer(p,t,idx);
  }
  const groundU={uColor:{value:stub.grey},uLight:{value:stub.lit},uNight:{value:stub.black},uMirror:{value:stub.none},uLevelSun:extra.uLevelSun};
  const groundDry=keep(make(GROUND_VS,GROUND_FS,groundU,{side:THREE.DoubleSide})),groundWet=keep(make(GROUND_VS,GROUND_FS,groundU,{side:THREE.DoubleSide,defines:{WET:1}}));
  let groundOut=null,apron=null,apronBusy=false; // the same two materials for the outside views, made on first use
  const SECTOR=2*(RINGS+1),ground=runs(polar(FRONT+REAR),groundDry,1,"ground",{size:4*SECTOR,most:2,spare:8*SECTOR});

  // ---- the sky: a plain one until the clouds of sky.mjs have come
  const plainSky=add(new THREE.BoxGeometry(2,2,2),make(SKY_VS,SKY_FS,{},{side:THREE.BackSide,depthWrite:false}),2,"plain-sky");plainSky.frustumCulled=false;
  const sky=createSky({renderer,put,pictures,progress,tier,pixelSize:extra.uPix,compile:onGroup,onLight:()=>relight(),onChange(){pending=true;}});
  const moonAt=L.directionFromBearing(L.MOON.bearing,L.MOON.elevation),toWorld=(e,n)=>{const w=L.enuToWorld(e,n,0);return [w[0],w[2]];};

  const ambient=createAmbient(),present={time:0,on:0,drift:0,y:GROUND}; // what moves by itself, and where it is now
  // ---- everything beyond the airport's own picture
  const paved={x:0,z:0,height:0,shown:true};
  let horizonPictures=null,cityPicture=null,cityGone=false,landState="off"; // "off" | "loading" | "ready" | "failed"
  const cityShow=v1(1),land=realGround?createLand({renderer,scene,shared,time:extra.uTime,tier,paved,place(index){const p=placeStand(index);paved.height=p.apron;return p;},onChange:landChanged}):null;

  const outsideLight=createOutsideLight();let outsideUniforms=null,light=null;
  let hours=10,weather="clear",time=0,idle=0,disposed=false,pending=true,stirred=false,interior=null,moving=true;
  let points=null,wetPoints=null,rain=null,splash=null,panes=null,paneData=null,movers=null,files=null,signal,eager=false;
  const base=new URL("../public/assets/rcss/",import.meta.url);
  let day=null,behind=[0,0]; // what computeSky() found for the hour; how far fog and clouds are left behind in the climb
  const colour=(t,c,k)=>t.value.set(c[0]*k,c[1]*k,c[2]*k);

  function relight(){
    if(disposed)return;
    if(day?.hours!==hours)day={hours,...L.computeSky(hours,dayData)};
    const w=L.weatherAt(weather,behind),{sun:{elevation:el,direction:dir},sunColor:sun}=day,e=L.exposureFor(hours,w),lamp=L.lampFactor(hours),night=1-smooth(-9,-1,el),o=w.overcast;
    shared.uKey.value.set(...L.keyWeights(hours));shared.uSunDir.value.set(...dir);const h=Math.hypot(dir[0],dir[2])||1;shared.uSunAz.value.set(dir[0]/h,dir[2]/h);
    extra.uLevelSun.value=L.groundSunScale(hours);
    const tint=[.95,1,1.06],moon=[.0085,.0115,.0185],rise=Math.sin(Math.max(el,0)*RAD);
    let amb=day.ambient.map((x,c)=>(x*1.45*w.ambient+sun[c]*w.sun*(.05+.10*rise)*[1,.97,.90][c])*e/Math.PI); // sky plus light bounced off the ground
    const grey=L.luma(amb)*1.15+L.luma(sun)*Math.max(.12,rise)*e/Math.PI*.42;
    for(let c=0;c<3;c++)amb[c]=amb[c]*(1-o)+grey*tint[c]*o;
    // The picture of the sky gives the hue of the light, so that both belong together; how much there is stays the calculation above.
    const own=sky.light(),share=lerp(.75,.4,smooth(4,20,day.sun.elevation)),direct=own&&L.luma(own.sun)>.004?L.hueOf(own.sun,sun,share):sun;if(own)amb=L.hueOf(own.ambient,amb,share);
    // A low sun: the picture of the sky is developed brighter than the calculation, so the ground gets as much light as that sky gives.
    const more=own?clamp(L.luma(own.ambient)/Math.max(L.luma(amb),1e-5),.7,6)**(1-smooth(5,24,el)):1;amb=amb.map(x=>x*more);
    for(let c=0;c<3;c++)amb[c]+=moon[c]*night;
    colour(shared.uSun,direct,e*w.sun/Math.PI);shared.uAmb.value.set(...amb);shared.uOver.value=o;colour(shared.uOverCol,tint,grey*(weather==="rain"?.62:1)*Math.min(more,3)+.0030*night);
    if(own)own.air(L.SKY_W,skyData);else plainAir(e,o,night);
    for(let i=0;i<skyData.length;i++)skyHalf[i]=THREE.DataUtils.toHalfFloat(skyData[i]);skyTex.needsUpdate=true;
    const b=3/w.visibility;shared.uBeta.value.set(b*.86,b,b*1.22);
    const low=weather==="fog"?.55:weather==="rain"?.4:0;shared.uLamp.value=Math.max(lamp*(own?lerp(.10,1,1-smooth(-12,-3,el)):1),low*.35);extra.uOn.value=Math.max(lamp,low);extra.uHaze.value=weather==="fog"?3*(1-behind[0]):w.rain;
    shared.uWet.value=w.wet;extra.uRain.value=w.rain;
    layGround(w);light=outsideLight(shared,skyData,extra.uLevelSun.value,w);
    const covered=o>.1||behind[1]>.6&&L.weatherParams(weather).overcast>.1;
    if(points){points.visible=!(covered&&(weather==="fog"?Math.max(...behind):behind[1])>.9);wetPoints.visible=points.visible&&w.wet>0&&extra.uOn.value>.05;}
    weatherParts(w);interior=L.interiorLight(hours,w);
    if(own){interior.ambientColor=L.hueOf(own.ambient,interior.ambientColor,lerp(.8,.5,smooth(0,12,el)));interior.ambientIntensity*=Math.min(more,2.6)**.8;if(!interior.isNight&&L.luma(own.sun)>.004)interior.sunColor=L.hueOf(own.sun,interior.sunColor,.5);}
    pending=true;
  }
  /** The air as long as there is no picture of the sky: the calculated one, grey under clouds, with the light of the city at night. */
  function plainAir(e,o,night){
    const over=shared.uOverCol.value.toArray(),glow=(weather==="clear"?[.034,.033,.043]:[.075,.063,.054]).map(x=>x*night*(weather==="fog"?1.7:1));
    for(let j=0,i=0;j<L.SKY_H;j++){const up=Math.sin((j/(L.SKY_H-1))**2*Math.PI/2);
      for(let k=0;k<L.SKY_W;k++,i+=4){for(let c=0;c<3;c++)skyData[i+c]=dayData[i+c]*e*(1-o)+over[c]*(.80+.34*up)*o+glow[c]*(.10+Math.exp(-up*7));skyData[i+3]=1;}}
  }
  /** Tells the sky what is wanted; it answers with relight() whenever its light has changed. */
  function tellSky(){
    if(day?.hours!==hours)day={hours,...L.computeSky(hours,dayData)};
    const el=day.sun.elevation,night=1-smooth(-9,-1,el),o=L.weatherParams(weather).overcast;
    sky.set({weather,elevation:el,toSun:day.sun.direction,toWorld,moonAt,moon:o>.1?0:night*(1-o),stars:night*(o>.1?0:["scattered","broken"].includes(weather)?.7:1.1)});relight();
  }
  function layGround(w){const set=outsideUniforms?groundOut:null,m=w.wet>0?set?.wet||groundWet:set?.dry||groundDry;for(const part of ground.meshes)part.material=m;}
  function setOutside(options){
    const next=options?.uniforms||null;extra.uOutside.value=next?1:0;
    if(next){
      aimFloodlights(next);
      apron||=createApron({blank:stub.grey,pattern,random:random(11)});fetchApron();
      if(next!==groundOut?.shared)groundOut=outsideGround(next);
    }
    outsideUniforms=next;mustAim=true;const w=L.weatherParams(weather);layGround(w);weatherParts(w);pending=true;
  }
  /** The ground of the outside views reads one set of shared uniforms (shadow map): a new set needs new materials. */
  function outsideGround(shared){
    for(const m of [groundOut?.dry,groundOut?.wet])if(m){owned.delete(m);m.dispose();}
    const uniforms={...groundU,...apron.uniforms,...outsideGroundUniforms(shared)},material=defines=>keep(make(GROUND_VS,GROUND_FS,uniforms,{side:THREE.DoubleSide,defines}));
    return {shared,dry:material({OUTSIDE:1}),wet:material({OUTSIDE:1,WET:1})};
  }
  /** The sharp apron is fetched when an outside view is first opened, after the horizon and the airport, which every view shows. A failure is told and can be repaired. */
  function fetchApron(){
    if(!files||!apron||apronBusy)return; // load() comes back here once the list of files is there
    apronBusy=true;
    void group("apron",[["apron"]],([picture])=>{apron.show(picture);pictures.levels.add("outside",sourceOf("apron.ktx2"),[{textures:[picture]}]);},{again:fetchApron,priority:PRIORITY.near,whole:true}).then(done=>{apronBusy=done;});
  }

  // ---- weather parts are only built when first needed
  const pattern=(data,w,h,format)=>{const t=new THREE.DataTexture(data,w,h,format);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;textures.add(t);return t;};
  const random=q=>()=>(q=q*16807%2147483647)/2147483647;
  function weatherParts(w){
    if(w.rain&&!rain){
      const S=256,H=512,d=new Uint8Array(S*H),r=random(77);
      for(let i=0;i<210;i++){const x=r()*S|0,y=r()*H|0,len=12+r()**2*52,k=70+r()*150;for(let j=0;j<len;j++){const g=Math.sin(j/len*Math.PI)*k,o=((y+j)%H)*S;d[o+x]=Math.max(d[o+x],g);d[o+(x+1)%S]=Math.max(d[o+(x+1)%S],g*.4);}}
      rain=add(new THREE.CylinderGeometry(9,9,16,40,1,true),make(RAIN_VS,RAIN_FS,{uStreaks:{value:pattern(d,S,H,THREE.RedFormat)},uTime:extra.uTime,uRain:extra.uRain},{side:THREE.BackSide,transparent:true,depthWrite:false}),6,"rain");rain.frustumCulled=false;
      const n=240,s=new Float32Array(n*2);for(let i=0;i<n*2;i++)s[i]=r();const g=keep(new THREE.BufferGeometry());g.setAttribute("position",new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute("seed",new THREE.BufferAttribute(s,2));
      splash=put(new THREE.Points(g,keep(make(SPLASH_VS,SPLASH_FS,{uTime:extra.uTime,uPix:extra.uPix},{transparent:true,depthWrite:false}))),5,"splash");splash.frustumCulled=false;
    }
    if(rain)rain.visible=splash.visible=w.rain>.02;
    if(w.rain&&paneData&&!panes){panes=add(buffer(paneData.position,paneData.uv),make(PANE_VS,PANE_FS,{uDrops:{value:dropTexture()},uTime:extra.uTime,...ship&&{uShipView:{value:ship.view},uShipTurn:{value:ship.turn},uShipEye:{value:ship.eye}}},{transparent:true,depthWrite:false,side:THREE.DoubleSide}),7,"windscreen-drops");panes.frustumCulled=false;}
    if(panes)panes.visible=w.rain>.02&&!outsideUniforms;
  }
  const pavement=ship&&paving.createPavement({make,add,pattern,random,levelSun:extra.uLevelSun,ship});
  function dropTexture(){
    const S=512,d=new Uint8Array(S*S*4),r=random(4321);for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=128;
    for(let i=0;i<620;i++){const cx=r()*S|0,cy=r()*S|0,rad=1.6+r()**4*11,id=r()*255,sq=.85+r()*.4,m=Math.ceil(rad*1.4);
      for(let y=-m;y<=m;y++)for(let x=-m;x<=m;x++){const u=x/rad,v=y/rad*sq,k=u*u+v*v;if(k>1)continue;const o=(((cy+y+S)%S)*S+(cx+x+S)%S)*4,a=Math.min(1,(1-k)*2.4)*255;if(a<d[o+3])continue;d[o]=128+u*126;d[o+1]=128+v*126;d[o+2]=id;d[o+3]=a;}}
    return pattern(d,S,S,THREE.RGBAFormat);
  }

  // ---- loading: sky and a plain apron are always there, the rest arrives in groups that do not depend on each other
  const anisotropy=()=>Math.min(renderer.capabilities.getMaxAnisotropy(),tier==="high"?8:tier==="low"?1:3);
  const made=new Map(),late=new Set(),plans=new Map(); // pictures by name; large mipmaps still to come; what is needed first of each file
  const broken=new Set();let stale=false; // groups that failed; whether the list of files belongs to an older version of the site
  const list=new URL("manifest.json",base);
  const sourceOf=name=>({url:new URL(name,base),bytes:files.files[name],sha256:files.sha256?.[name],what:"窗外素材"});
  const file=name=>{if(!files.files[name])throw new DownloadError("清單裡沒有 "+name);const source=sourceOf(name);return openFile(source.url,source);};
  // plan: what the group needs of each file, for the progress display.
  async function texture(name,wrap,plan,{priority,whole}){
    if(made.has(name))return made.get(name);
    const f=file(name+".ktx2"),options={priority,signal},part={f,to:f.bytes};plan.push(part);plans.set(name,part);
    await f.restored();
    let t=null;
    if(!eager&&!whole&&f.left)try{ // the small mipmaps first, so that a slow connection shows the airport soon
      const small=await smallPicture(f,0,f.bytes,options,end=>{part.to=end;});
      if(!small.complete&&f.left)t=await pictures.parse(small.bytes);
    }catch(error){if(signal.aborted||error instanceof DownloadError)throw error;} // unreadable, perhaps damaged: whole() compares the checksum
    const small=!!t;
    if(!small){part.to=f.bytes;t=await pictures.parse(await f.whole(options));}
    if(disposed){t.dispose();throw Error("disposed");}
    t.wrapS=wrap?THREE.RepeatWrapping:THREE.ClampToEdgeWrapping;t.wrapT=THREE.ClampToEdgeWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=t.mipmaps?.length>1?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
    t.anisotropy=anisotropy();t.name="rcss:"+name;textures.add(t);t.needsUpdate=true;await pictures.upload(t);
    if(small)late.add({f,t});else f.release();
    made.set(name,t);return t;
  }
  /**
   * Loads one group and shows it when it is complete. A failed group keeps what has arrived and can be tried again.
   * again(): what the retry button does. whole: no small mipmaps first.
   */
  async function group(id,names,build,{again=()=>group(id,names,build),priority=PRIORITY.scenery,whole=false}={}){
    const plan=[];
    progress.start(id,{total:sumOf(plan,p=>p.to),received:sumOf(plan,p=>p.f.received(0,p.to))});
    if(stale)try{files=await readList(list,signal);stale=false;}catch{/* the old one may still do */}
    const results=await Promise.allSettled(names.map(([name,wrap])=>name==="airport"?loadAirport(plan):texture(name,wrap,plan,{priority,whole})));
    if(disposed)return false;
    try{
      const bad=results.find(r=>r.status==="rejected");if(bad)throw bad.reason;
      build(results.map(r=>r.value));pending=true;broken.delete(id);progress.done(id);onGroup();if(settled)void sharpen();return true;
    }catch(error){broken.add(id);if(error.damaged)stale=true;progress.fail(id,error,again);return false;}
  }
  const sumOf=(parts,of)=>()=>{let sum=0;for(const part of parts.values())sum+=of(part);return sum;};
  const announceSharp=()=>progress.start("outside-sharp",{total:sumOf(plans,p=>p.f.bytes-p.to),received:sumOf(plans,p=>p.f.received(p.to))});
  /** The large mipmaps, when everything else is there. */
  let sharpening=false,settled=false; // settled: the first round of groups is over
  async function sharpen(){
    if(sharpening)return;
    if(!late.size){progress.done("outside-sharp",broken.size?"等待失敗的部分":"");return;}
    sharpening=true;announceSharp();
    const results=await Promise.allSettled([...late].map(async j=>{
      const bytes=await j.f.whole({priority:PRIORITY.rest,signal});if(!late.has(j))return;
      await pictures.sharpen([j.t],bytes);pending=true;
      if(late.delete(j))j.f.release();else j.t.dispose(); // the pictures of the horizon were dropped during the last step
    }));
    sharpening=false;if(disposed)return;
    const bad=results.find(r=>r.status==="rejected");
    if(bad?.reason.damaged)progress.offer("outside-sharp","有新版本");
    else if(bad)progress.fail("outside-sharp",bad.reason,sharpen);
    else await sharpen(); // the pictures of the horizon may have come meanwhile
  }
  let airport=null;
  async function loadAirport(plan){
    if(airport)return airport;
    const f=file("airport.bin.gz");plan.push({f,to:f.bytes});
    let data=(await f.whole({priority:PRIORITY.scenery,signal})).buffer;f.release();
    data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const head=new DataView(data);if(head.getUint32(0,true)!==0x53534352)throw Error("機場資料格式不符");
    const size=head.getUint32(4,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,size))),types={Float32Array,Int8Array,Uint16Array,Uint32Array,Uint8Array};
    return airport={json,view:n=>{const b=json.buffers[n];return new types[b.type](data,8+size+b.offset,b.length);}};
  }
  function buildObjects({json,view},maps){
    const earlier=new Set(scene.children); // these are on the GPU already
    const attribute=(g,name,array,size,normalized)=>g.setAttribute(name,new THREE.BufferAttribute(array,size,normalized));
    const geometry=n=>{const g=new THREE.BufferGeometry();attribute(g,"position",view(n+".position"),3);attribute(g,"normal",view(n+".normal"),4,true);attribute(g,"uv",view(n+".uv"),2,true);attribute(g,"day",view(n+".day"),4,true);attribute(g,"night",view(n+".night"),4,true);g.setIndex(new THREE.BufferAttribute(view(n+".index"),1));return g;};
    const keys={value:new THREE.Matrix3()},k=L.KEY_HOURS.map(h=>L.sunPosition(h).direction);keys.value.set(...k[0],...k[1],...k[2]);
    const mat=(m,o={})=>make(NEAR_VS,NEAR_FS,{uColor:{value:m[0]},uGlowMap:{value:m[1]},uLevelSun:extra.uLevelSun,uKeys:keys},o);
    // The parts follow each other in the index. The motorway, group 4, runs from one end of the airport to the other and is mostly out of sight: a draw of its own.
    const all=(n,wanted)=>{const list=json.meshes[n].parts.filter(p=>wanted(p.group));return {start:list[0].start,count:list.reduce((sum,p)=>sum+p.count,0)};};
    const ag=geometry("airport"),am=mat(maps.airport);
    runs(ag,am,0,"airport",{...all("airport",g=>g<4),most:2,low:true});runs(ag,am,0,"airport4",{...all("airport",g=>g===4),cell:250,low:true});
    runs(geometry("plane"),mat(maps.aircraft),0,"plane",{...all("plane",()=>true),most:2,low:true});
    // Slow traffic on the service roads, clear of the parked aircraft and of the way of our own.
    // All in one draw: every corner knows which vehicle it belongs to, and the shader puts it there.
    const mg=geometry("movers"),which=new Uint8Array(mg.attributes.position.count),mm=make(NEAR_VS,NEAR_FS,{...am.uniforms,uMovers:{value:places}},{defines:{MOVERS:VEHICLES.length}});
    for(const p of json.meshes.movers.parts){const i=VEHICLES.findIndex(v=>v.name===p.name);if(i<0)throw Error("沒有這種車輛："+p.name);for(let k=p.start;k<p.start+p.count;k++)which[mg.index.array[k]]=i;}
    attribute(mg,"mover",which,1);movers=add(mg,mm,0,"movers");movers.frustumCulled=false;mustAim=true;
    moveTraffic(0);ambient.setMovers(rides);ambient.setLamps(flashingLamps(view("lights.position"),view("lights.info")));
    const lit=joinLamps({position:view("lights.position"),color:view("lights.color"),info:view("lights.info")});
    const g=keep(new THREE.BufferGeometry());attribute(g,"position",lit.position,3);attribute(g,"color",lit.color,4,true);attribute(g,"info",lit.info,3);
    const lamps=mirrored=>{const m=put(new THREE.Points(g,keep(new THREE.ShaderMaterial({vertexShader:POINT_VS,fragmentShader:POINT_FS,uniforms:{uPix:extra.uPix,uOn:extra.uOn,uTime:extra.uTime,uHaze:extra.uHaze,uOutside:extra.uOutside,uMirrored:v1(mirrored?1:0)},blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,...ship&&{defines:{DEPART:1}}}))),4,mirrored?"lamps-wet":"lamps");m.frustumCulled=false;m.visible=false;return m;};
    wetPoints=lamps(true);points=lamps(false);paneData={position:view("panes.position").slice(),uv:view("panes.uv").slice()}; // copies: a view would keep the whole file
    for(const part of scene.children)if(!earlier.has(part))shapesOnGpu(part);
  }
  const traffic=createTraffic(),spot=[0,0,0],pose=[0,0,0],places=VEHICLES.map(()=>new THREE.Vector4()); // x, z, cosine and sine of the turn
  const rides=VEHICLES.map(({front,back,half})=>({x:0,z:0,turn:0,radius:Math.max(front,-back)+half})); // the same for ambient-logic.mjs
  function moveTraffic(dt,on){
    if(!traffic.move(dt,on)&&dt)return false;
    places.forEach((p,i)=>{const [x,z,turn]=L.runwayPose(traffic.place(i,spot),pose);p.set(x,z,Math.cos(turn),Math.sin(turn));Object.assign(rides[i],{x,z,turn});});
    return true;
  }
  /** Leaves out what this camera cannot see. Only for this one: whoever draws with another has to ask for that first. */
  function aim(camera,drove,outlook){
    const turned=sight.look(camera)||mustAim;mustAim=false;
    if(turned)for(const r of aimed)r.aim(sight.planes,outlook);
    if(movers&&(turned||drove))movers.visible=places.some(p=>ballInView(sight.planes,p.x,GROUND,p.y,VEHICLE_REACH));
  }
  /** Pictures of what is seen from the stand, on three strips around it. Returns the strips. */
  function buildPanorama([color,light,night],name,show=v1(1)){
    const m=make(PANO_VS,PANO_FS,{uColor:{value:color},uLight:{value:light},uNight:{value:night},uShow:show},{transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
    const strip=(from,to,n)=>{const p=[],t=[],idx=[],r=900,rows=10;for(let i=0;i<=n;i++){const u=from+(to-from)*i/n,a=bearingAt(u);for(let j=0;j<=rows;j++){const v=j/rows,el=(PANO.elMax-(PANO.elMax-PANO.elMin)*v)*RAD;p.push(-Math.cos(a)*r,GROUND+EYE+Math.tan(el)*r,-Math.sin(a)*r);t.push(u,v);if(i<n&&j<rows){const k=i*(rows+1)+j;idx.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);}}}return buffer(p,t,idx);};
    const F=PANO.frontShare;return [add(strip(0,F/2,48),m,3,name+"-left"),add(strip(F/2,F,48),m,3,name+"-right"),add(strip(F,1,40),m,3,name+"-rear")];
  }

  // ---- the real ground, and what is shown without it
  const PICTURES=["pano-color","pano-light","pano-night"],CITY=["city-color","city-light","city-night"];
  const landParts=()=>{landState="loading";progress.start("horizon",{total:()=>land.status?.total||0,received:()=>land.status?.received||0});};
  async function loadLand(){
    landParts();
    try{await land.start(signal);landChanged();}
    catch(error){if(!disposed&&!signal.aborted)await withoutLand(error);}
  }
  /**
   * Files of the ground arrive and fail one by one: coarse ground stays until finer has come. Only when the coarsest is
   * lost do the pictures step in; as long as it is on its way, nothing is decided, whatever has become of the others.
   */
  function landChanged(){
    pending=true;const s=land?.status;
    if(landState==="off"||landState==="failed"||!s?.problem||s.busy)return;
    if(land.ready){landState="failed";progress.fail("horizon",new Error(s.problem),againLand);showCity();}
    else if(s.lost)void withoutLand(new Error(s.problem));
  }
  function againLand(){if(land.started){landParts();land.retry();}else void loadLand();} // files are there to be asked for again only once it has started
  let landError=null;
  async function withoutLand(error){
    landState="failed";landError=error;
    if(!files){progress.fail("horizon",error,againLand);return;} // load() comes back here once the list of the pictures is there
    if(!horizonPictures)await group("horizon",PICTURES.map(name=>[name,true]),maps=>{horizonPictures=buildPanorama(maps,"panorama");dropCity();});
    if(!disposed&&landState==="failed"){broken.delete("horizon");progress.fail("horizon",error,againLand);}
  }
  function landArrived(){landState="ready";progress.done("horizon");onGroup();}
  /** The ground can be seen, coarse or fine: the pictures of the horizon have done their work, and those of the city return. */
  function dropPictures(){drop(horizonPictures,PICTURES);horizonPictures=null;if(cityGone){cityGone=false;void loadCity();}else showCity();}
  /** The horizon has its own city; memory is there for one of the two. */
  function dropCity(){if(cityPicture&&horizonPictures){drop(cityPicture,CITY);cityPicture=null;cityGone=true;}}
  const loadCity=()=>group("city",CITY.map(name=>[name,true]),maps=>{cityPicture=buildPanorama(maps,"city",cityShow);dropCity();showCity();});
  function drop(parts,names){
    for(const part of parts){scene.remove(part);owned.delete(part.geometry);part.geometry.dispose();owned.delete(part.material);part.material.dispose();}
    for(const name of names){const t=made.get(name);made.delete(name);plans.delete(name);for(const j of late)if(j.t===t)late.delete(j);textures.delete(t);t?.dispose();}
  }
  function showCity(){if(cityPicture)for(const part of cityPicture)part.visible=!horizonPictures&&cityShow.value>0;}
  /** Resolves when every group has either arrived or failed; progress knows which, and how to try again. */
  async function load(cancel){
    signal=cancel;const all=[land?"city":"horizon","airport","ground"];if(land&&landState==="off")void loadLand();for(const id of all)progress.start(id);void sky.load(signal);
    try{files=await readList(list,signal);}
    catch(error){if(!disposed)all.forEach((id,i)=>progress.fail(id,error,i?undefined:()=>load(cancel)));return;}
    if(disposed)return;
    eager=soon(files.downloadBytes);announceSharp();fetchApron();if(landState==="failed"&&!land.ready)void withoutLand(landError);
    await Promise.all([
      land?loadCity():group("horizon",PICTURES.map(name=>[name,true]),maps=>{horizonPictures=buildPanorama(maps,"panorama");}),
      group("airport",[["airport"],["airport-color"],["airport-night"],["aircraft-color"],["aircraft-night"]],([data,ac,an,pc,pn])=>{
        buildObjects(data,{airport:[ac,an],aircraft:[pc,pn]});airport=null;relight();}),
      group("ground",[["ground-color",true],["ground-light",true],["ground-night",true],["mirror",true]],([color,light,night,mirror])=>{
        groundU.uColor.value=color;groundU.uLight.value=light;groundU.uNight.value=night;groundU.uMirror.value=mirror;})
    ]);
    settled=true;if(!disposed)await sharpen();
  }
  tellSky();
  return {
    scene,load,
    setTime(value){const h=L.wrapHours(Number(value));if(h===hours)return;hours=h;tellSky();},
    setWeather(id){const w=L.WEATHERS[id]?id:"clear";if(w===weather)return;weather=w;tellSky();},
    setTier(id){tier=id;land?.setTier(id);sky.setTier(id);const a=anisotropy();for(const t of textures)if(t.isCompressedTexture)setAnisotropy(renderer,t,a);pending=true;},
    /** Stops traffic, drifting clouds and other ambient motion; rain keeps falling, and vehicles still leave a held road. */
    setAmbientMotion(on){moving=!!on;sky.setMotion(moving);pending=true;},
    /** The road at the nose of our stand: hold(true) keeps vehicles off it, clear tells when the last one has left. */
    traffic,
    /**
     * Call for every frame, drawn or not, with the time that has really passed. outlook: see outlook-logic.mjs. True if something that can be seen looks
     * different from the last picture, which drawn() tells about.
     */
    update(dt,camera,outlook=null){
      const step=clamp(dt||0,0,.1);time+=step;idle+=step;extra.uTime.value=time%4096;const drove=moveTraffic(step,moving);
      if(sky.update(step,camera,GROUND))stirred=true;plainSky.visible=!sky.shown;
      const now=sky.behind;if(now.some((x,i)=>x!==behind[i]&&(Math.abs(x-behind[i])>.04||x===0||x===1))){behind=now;relight();}
      if(land&&camera){
        const {x,y,z}=camera.position,show=1-smooth(CITY_FROM,CITY_TO,Math.hypot(x,y,z));if(show!==cityShow.value){cityShow.value=show;showCity();}
        const low=y-GROUND<PAVED_TO||!land.ready;if(low!==paved.shown){paved.shown=low;ground.show(low);}
        const before=land.ready;if(land.update(dt||0,camera))stirred=true;
        if(land.ready&&!before)landChanged(); // a file may have failed before the first ground was there
        if(land.ready&&horizonPictures)dropPictures();
        if(landState==="loading"&&land.settled&&!land.status.problem)landArrived();
      }
      if(camera)aim(camera,drove,outlook);
      extra.uPix.value=Math.max(.7,renderer.domElement.height/900)*clamp(60/(camera?.fov||60),.75,1.6);
      // The shader keeps the pictures of the horizon around the eye; their place has to follow, or three.js looks for it at the stand and leaves them out.
      if(ship)for(const o of [...horizonPictures||[],...cityPicture||[]]){o.matrix.makeTranslation(camera.position.x,camera.position.y-GROUND-EYE,camera.position.z);o.matrixWorldNeedsUpdate=true;}
      if(ship){pavement.update(camera.position.y-GROUND,renderer.domElement.width,renderer.domElement.height,extra.uOn.value);if(splash)splash.visible=extra.uRain.value>.02&&camera.position.y-GROUND<30;}
      present.time=extra.uTime.value;present.on=extra.uOn.value;present.drift=sky.drift;
      // Rain animates every frame; otherwise the parked scene needs at most 30 updates a second, and often none.
      const need=pending||stirred&&(!outlook||outlook.open)||extra.uRain.value>.02&&(!outlook||outlook.open)||(moving||drove)&&idle>=.0325&&ambient.differs(present,outlook);
      if(need){pending=stirred=false;idle=0;}
      return need;
    },
    drawn(){ambient.drawn(present);},
    /** What the real ground is doing, for tests and measurements; null without it. */
    get ground(){return land&&{state:landState,settled:land.settled,bytes:land.bytes,...land.status};},
    /** What the sky shows, for tests and measurements. */
    get sky(){return sky.info;},
    getInteriorLight:()=>interior,
    /** Light for the outside views in the exposure of the scene; one reused object. Fields: createOutsideLight(). */
    getOutsideLight:()=>light,
    /** {uniforms: createOutsideUniforms()} for outside views, null for the flight deck. */
    setOutside,
    // headingDeg is magnetic because the flight-deck instruments show it; the scene itself is laid out in true bearings.
    info:Object.freeze({headingDeg:L.magneticHeading(STAND.trueHeadingDeg),trueHeadingDeg:STAND.trueHeadingDeg,elevationFt:STAND.elevationFt,icao:STAND.icao,presets:L.TIME_PRESETS,weathers:Object.freeze(Object.keys(L.WEATHERS))}),
    dispose(){if(disposed)return;disposed=true;land?.dispose();sky.dispose();for(const x of owned)x.dispose();for(const t of textures)t.dispose();scene.clear();}
  };
}
