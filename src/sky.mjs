// SPDX-License-Identifier: GPL-2.0-only
// The sky of the scenery: fetches the pictures of the clouds and the colour tables one after the other, small ones first,
// lets one sky fade into the next, moves the clouds with the wind and under the aircraft, and says how much light comes
// from it. What belongs to which hour and weather is in sky-logic.mjs, the drawing in sky-shaders.mjs, the way the files
// were made in scripts/sky. environment.mjs owns this module and draws a plain sky until the first pictures are here.
import * as THREE from "three";
import {openFile,readList,DownloadError,PRIORITY} from "./download.mjs";
import {soon} from "./small-pictures.mjs";
import * as S from "./sky-logic.mjs";
import {box,sheet,starField} from "./sky-shapes.mjs";
import {COLOUR_SIZE,TILE_KM,SKY_VS,SKY_FS,STAR_VS,STAR_FS,TOP_VS,TOP_FS,INSIDE_VS,INSIDE_FS} from "./sky-shaders.mjs";

const EPS=1e-3,JUMP=.5; // km: farther than this within one picture nobody flies
const ANISOTROPY={high:4,phone:2,low:1};
/** Uniforms with pictures, and what they are called in a look. */
const LAYERS=[["uThrough","through"],["uLight","light"],["uFill","fill"],["uHigh","high"]];
const FADE_STEP=1/250; // a change of the sky that is worth a picture
const LOW_WIDTH=1024; // the largest picture on the lowest quality step
const {width:CW,height:CH}=COLOUR_SIZE;
async function unpacked(bytes){return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());}

/**
 * put(object, order, name) adds to the scenery. pictures: see textures.mjs. compile(): prepares the shaders of what was added.
 * onLight(): the light from the sky has changed, see light(). onChange(): something new is to be drawn.
 */
export function createSky({renderer,put,pictures,progress,tier="phone",pixelSize,compile=()=>{},onLight=()=>{},onChange=()=>{}}){
  const base=new URL("../public/assets/sky/",import.meta.url),owned=new Set(),keep=x=>{owned.add(x);return x;};
  const v1=(x=0)=>({value:x}),v2=()=>({value:new THREE.Vector2(1,0)}),v3=()=>({value:new THREE.Vector3()}),v4=()=>({value:new THREE.Vector4()});
  const blank=(...rgba)=>{const t=keep(new THREE.DataTexture(new Uint8Array(rgba),1,1));t.needsUpdate=true;return t;};
  const open=blank(255,255,255,255),none=blank(0,0,0,0);
  const colourTexture=()=>{
    const t=keep(new THREE.DataTexture(new Uint16Array(CW*CH*4),CW,CH,THREE.RGBAFormat,THREE.HalfFloatType));t.minFilter=t.magFilter=THREE.LinearFilter;return t;
  };
  const u={
    uColours:v1(colourTexture()),uColours2:v1(colourTexture()),uAcross:v2(),uFilm:v4(),uOpen:v1(),uHigh:v1(none),uHigh2:v1(none),uDisc:v3(),uToSun:v3(),uFade:v1(),
    uThrough:v1(open),uLight:v1(none),uFill:v1(none),uDeck:v4(),uMove:v4(),uTurn:v2(),uThrough2:v1(open),uLight2:v1(none),uFill2:v1(none),uDeck2:v4(),uMove2:v4(),uTurn2:v2(),
    uFrontThrough:v1(open),uFrontLight:v1(none),uFront:v4(),uFrontMove:{value:new THREE.Vector2()},uFrontTurn:v2(),uFrontSide:v1(-1),
    uTile:v1(none),uTiled:v1(),uKm:v1(1/TILE_KM),uMean:v1(.5),uSide:v1(1),uAt:{value:new THREE.Vector2()},uMoon:v1(),uMoonDir:v3(),uMoonX:v3(),uMoonY:v3(),uStars:v1(),uCity:v3(),uPix:pixelSize
  };
  const topU={...u,uSlab:v4(),uShown:v1()},insideU={...u,uSlab:v4(),uShown:v1()};
  const cube=keep(box()),shaders=new Map();
  let files=null,signal,tierNow=tier,disposed=false,moving=true;
  let now={weather:"clear",elevation:45,toSun:[0,1,0]},across=[1,0],eye=.005,place=[0,0],placeBefore=null,speed=0,above=false;
  let shown=null,next=null,fade=null,wanted=null,busy=false,tile=null,tiled=0,asked=false,wind=0,waiting=0;
  const held=new Map(),tables=new Map(); // textures by file name; colour tables by file name

  // ---- drawing: one shader for each combination that is really needed, compiled before it is first shown
  function shader(defines){
    const key=defines.join("-");
    if(!shaders.has(key)){
      const material=keep(new THREE.ShaderMaterial({vertexShader:SKY_VS,fragmentShader:SKY_FS,uniforms:u,side:THREE.BackSide,depthWrite:false,
        defines:Object.fromEntries(defines.map(d=>[d,1]))}));
      const mesh=put(new THREE.Mesh(cube,material),2,"sky"+(key&&"-"+key.toLowerCase()));mesh.frustumCulled=false;mesh.visible=false;
      const entry={mesh,ready:false};shaders.set(key,entry);
      entry.compiled=Promise.resolve(compile()).catch(()=>{}).then(()=>{entry.ready=true;onChange();});
    }
    return shaders.get(key);
  }
  const definesFor=(fading,clouds)=>[clouds&&"LAYER",clouds&&[shown,fading&&next].some(hasFront)&&"FRONT",eye>.6&&"HIGH",fading&&"FADE",u.uMoon.value>.01&&"NIGHT",clouds&&tiled>0&&"TILE"].filter(Boolean);
  const hasFront=look=>!!look?.frontThrough&&!!look.frontLight&&eye<.7; // see frontShown()
  const cloudsOf=look=>!!look&&!look.bare&&!!look.through;
  let drawn=null;
  function choose(){
    if(!shown)return;
    const clouds=u.uOpen.value<.995&&(cloudsOf(shown)||cloudsOf(next)),entry=shader(definesFor(!!next,clouds));
    if(entry===drawn||!entry.ready&&drawn)return;
    if(drawn)drawn.mesh.visible=false;
    drawn=entry;drawn.mesh.visible=true;
  }
  const stars=put(new THREE.Points(keep(starField()),keep(new THREE.ShaderMaterial(
    {vertexShader:STAR_VS,fragmentShader:STAR_FS,uniforms:u,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}))),2.5,"stars");
  stars.frustumCulled=false;stars.visible=false;
  let top=null,inside=null; // only made for flights
  function nearParts(){
    if(top)return;
    const make=(vertexShader,fragmentShader,uniforms,more)=>keep(new THREE.ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,...more}));
    top=put(new THREE.Mesh(keep(sheet()),make(TOP_VS,TOP_FS,topU)),2.6,"clouds-below");
    inside=put(new THREE.Mesh(cube,make(INSIDE_VS,INSIDE_FS,insideU,{side:THREE.BackSide,depthTest:false})),6.5,"clouds-around");
    for(const part of [top,inside]){part.frustumCulled=false;part.visible=false;}
    void compile();
  }

  // ---- files
  const what="天空素材";
  function file(name){
    const f=files.files[name];if(!f)throw new DownloadError("清單裡沒有 "+name);
    return openFile(new URL(name,base),{...f,what});
  }
  // After the upload the decoded picture is given back, 16 MB for the largest. A dot stands in its place, which three.js would
  // upload again after a lost graphics context: a sky without clouds, until restore() has read the files once more.
  let dots=null;
  const dotFor=async name=>{
    dots??=Promise.all([255,0].map(x=>createImageBitmap(new ImageData(new Uint8ClampedArray([x,x,x,x]),1,1))));
    return (await dots)[/-t(-small|-front)?\.\w+$/.test(name)?0:1];
  };
  async function fill(t,name,priority){
    const dot=await dotFor(name),f=file(name),bytes=await f.whole({priority,signal}),wide=tierNow==="low"&&files.files[name].width>LOW_WIDTH;
    const bitmap=await createImageBitmap(new Blob([bytes],{type:"image/"+name.split(".").pop()}),
      {colorSpaceConversion:"none",premultiplyAlpha:"none",...(wide?{resizeWidth:LOW_WIDTH,resizeHeight:LOW_WIDTH,resizeQuality:"high"}:{})});
    f.release();
    const {width,height}=bitmap;t.userData={width,bytes:width*height*(t.format===THREE.RedFormat?1:4)*4/3};
    try{
      if(disposed)throw new DOMException("disposed","AbortError");
      await pictures.upload(t,()=>{t.image=bitmap;t.needsUpdate=true;});
    }catch(error){t.dispose();throw error;}finally{t.image=dot;bitmap.close();}
  }
  /** A picture as texture on the graphics card. grey: one channel. */
  async function picture(name,{priority,grey=true}){
    if(held.has(name))return held.get(name);
    const wrap=grey?THREE.ClampToEdgeWrapping:THREE.RepeatWrapping,t=new THREE.Texture(null,undefined,wrap,wrap,THREE.LinearFilter,THREE.LinearMipmapLinearFilter,
      grey?THREE.RedFormat:THREE.RGBAFormat);
    t.name="sky:"+name;t.flipY=false;t.unpackAlignment=1;t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),ANISOTROPY[tierNow]||2);
    await fill(t,name,priority);
    if(held.has(name)){t.dispose();return held.get(name);}
    held.set(name,t);return t;
  }
  /**
   * The graphics card has forgotten everything: the pictures in use are read again, from the browser's store, and take the
   * place of the old textures. Those are not disposed of: three.js would try to delete what the lost context had.
   */
  let lost=new Map(),coming=null; // coming: the look that is just being fetched
  async function restore(retried){
    if(disposed||!files)return;
    lost=new Map([...held,...lost]);held.clear();
    try{
      for(const [name,old] of [...lost]){
        const t=await picture(name,{priority:PRIORITY.scenery,grey:old.format===THREE.RedFormat});lost.delete(name);
        for(const look of [shown,next,coming])if(look)for(const k of kinds)if(look[k]===old)look[k]=t;
        for(const x of Object.values(u))if(x.value===old)x.value=t;
        if(tile?.texture===old)tile.texture=t;
      }
      if(retried===true)progress.done("clouds");
      onChange();
    }catch(error){if(!disposed&&!signal.aborted)progress.fail("clouds",error,()=>{void restore(true);});}
  }
  renderer.domElement.addEventListener("webglcontextrestored",restore);
  /** Only what is on the screen, or about to be, stays on the graphics card. */
  function tidy(...needed){
    const used=new Set([tile?.texture,...[shown,next,...needed].filter(Boolean).flatMap(l=>kinds.map(k=>l[k]))]);
    for(const [name,t] of held)if(!used.has(t)){held.delete(name);t.dispose();}
    const fields=new Set([shown,next,...needed].filter(Boolean).map(l=>l.state.field));
    for(const [name,t] of tables)if(!fields.has(t.field))tables.delete(name);
  }
  async function table(field,node,priority){
    if(tables.has(node.file))return;
    const f=file(node.file),data=S.readColours(await unpacked(await f.whole({priority,signal})));f.release();tables.set(node.file,{field,data});
  }
  const ready=node=>tables.has(node.file);
  /** The colours for the present sun; those of the next hours follow by and by. */
  async function colours(field,priority){
    const nodes=files.fields[field].nodes,{a,b}=S.nodesAround(nodes,now.elevation);
    await Promise.all([table(field,a,priority),table(field,b,priority)]);
  }

  // ---- one look: pictures of one field, laid out for one bearing of the sun
  function makeLook(state,{mirror=1,start=null}={}){
    const info=files.fields[state.field],way=S.windWay(1,S.CLOUD_WIND.low),length=Math.hypot(...way);
    // A look begins upwind and ends downwind of the place its pictures were made for.
    const from=start??-.55*S.REACH*(state.deck||info.highDeck||8)/length;
    return {state,info,bare:state.bare,turn:across.slice(),side:mirror,from:wind-from,origin:place.slice(),through:null,light:null,fill:null,high:null,frontThrough:null,frontLight:null,sharp:false};
  }
  const kinds=[...LAYERS.map(l=>l[1]),"frontThrough","frontLight"];
  const names=(look,size)=>{
    const {info,state}=look,light=info.light?.[state.light];
    const front=info.front&&files.front[state.light];
    return {...(state.bare?{}:size==="small"?{through:info.through.small,light:light.small,fill:info.fill}:{through:info.through.file,light:light.file,fill:info.fill}),
      ...(info.high&&!(state.bare&&state.mood==="fog")?{high:info.high}:{}),...(front&&!state.bare?{frontThrough:files.front.through,frontLight:front}:{})};
  };
  async function dress(look,size,priority){
    for(const [kind,name] of Object.entries(names(look,size)))look[kind]=await picture(name,{priority}); // one after the other: a phone decodes them one by one
    look.sharp=size!=="small";
  }
  function paint(look,slot){
    const pair=S.nodesAround(look.info.nodes,now.elevation,ready);if(!pair)return;
    const {a,b,t}=pair,of=n=>({data:tables.get(n.file).data}),mood=S.MOOD[look.state.mood],texture=slot===1?u.uColours.value:u.uColours2.value;
    const light=S.paintColours({a:of(a),b:of(b),t},mood),half=texture.image.data;
    for(let i=0;i<light.length;i++)half[i]=THREE.DataUtils.toHalfFloat(light[i]);
    texture.needsUpdate=true;look.film=S.developBetween(pair);look.air=(size,out)=>S.paintAir({a:of(a),b:of(b),t},mood,size,out,look.film);
  }
  function repaint(){if(disposed)return;for(const [look,slot] of [[shown,1],[next,2]])if(look)paint(look,slot);film();onLight();onChange();}
  /** The colours of the present hour for what is on the screen, also when hour and weather were changed at the same time. */
  async function fresh(){
    const missing=look=>{const {a,b}=S.nodesAround(look.info.nodes,now.elevation);return !tables.has(a.file)||!tables.has(b.file);};
    const looks=[shown,next].filter(Boolean),late=looks.some(missing);
    try{for(const look of looks)await colours(look.state.field,PRIORITY.scenery);if(late)repaint();}catch{/* the nearest colours stay; asked for again with the next change */}
  }
  function apply(look,slot){
    const s=slot===1?"":"2";
    for(const [name,kind] of LAYERS)u[name+s].value=look[kind]||(/Through/.test(name)?open:none);
    u["uTurn"+s].value.set(...look.turn);
    if(slot===1)u.uSide.value=look.side;
  }
  const seconds=slow=>!moving?S.CHANGE.plain:slow?S.CHANGE.slow:S.CHANGE.asked;
  /** Lets `look` take the place of what is shown. Resolves when it has. */
  async function change(look,slow=false){
    if(!shown){shown=look;paint(look,1);apply(look,1);choose();onLight();onChange();return;}
    // The shader for two skies must be there first, else the picture would stop for its sake.
    next=look;u.uFade.value=0;paint(look,2);apply(look,2);
    await shader(definesFor(true,u.uOpen.value<.995&&(cloudsOf(shown)||cloudsOf(next)))).compiled;if(disposed)return;
    await new Promise(done=>{fade={at:0,length:seconds(slow),done};onChange();});
  }
  function endFade(){
    shown=next;next=null;const done=fade.done;fade=null;u.uFade.value=0;
    [u.uColours.value,u.uColours2.value]=[u.uColours2.value,u.uColours.value];apply(shown,1);for(const [name] of LAYERS)u[name+"2"].value=/Through/.test(name)?open:none;
    tiled=0;tidy();choose();onLight();done();
  }

  // ---- what is wanted, and getting there
  function want(){
    if(!files)return;
    const state=S.skyState(now.weather,now.elevation,eye,files.fields,above);above=state.above;
    const other=!S.sameSky(state,wanted?.state);wanted={state,other:other||wanted?.other};
    if(other)void bring();
  }
  const progressParts=new Map();
  function follow(id,list){
    const parts=list.map(name=>file(name)),at=parts.map(f=>f.received());
    progress.start(id,{total:parts.reduce((s,f,i)=>s+f.bytes-at[i],0),received:()=>parts.reduce((s,f,i)=>s+f.received()-at[i],0)});progressParts.set(id,true);
  }
  async function bring(){
    if(busy||!files||disposed)return;
    busy=true;let failed=null;
    while(!disposed&&!failed&&!S.sameSky(shown?.state,wanted.state)){
      const state=wanted.state,look=coming=makeLook(state),{a,b}=S.nodesAround(look.info.nodes,now.elevation),sharp=Object.values(names(look,"sharp"));
      // In flight there is no room for two sharp skies and the pieces of the layer at once.
      const eager=!S.flies(eye,speed)&&soon(sharp.reduce((s,n)=>s+file(n).left,0));let size=eager||sharp.every(n=>held.has(n))?"sharp":"small";
      try{
        follow("clouds",[a.file,b.file,...Object.values(names(look,size))]);
        await colours(state.field,PRIORITY.scenery);
        if(sharp.length){
          try{await dress(look,size,PRIORITY.scenery);}
          catch(error){ // a browser that cannot read the sharp format gets along with the small pictures
            if(size!=="sharp"||signal.aborted||error instanceof DownloadError)throw error;
            await dress(look,size="small",PRIORITY.scenery);look.plain=true;
          }
        }
        await colours(state.field,PRIORITY.scenery); // the hour may have been changed meanwhile
        if(disposed)return;
        progress.done("clouds");
        if(!S.sameSky(wanted.state,state)){tidy(look);continue;} // changed meanwhile: do not show what nobody wants any more
        await change(look);
      }catch(error){if(signal.aborted||disposed)break;failed=error;progress.fail("clouds",error,()=>{void bring();});}
    }
    busy=false;void fresh();
    if(!failed&&!disposed){progress.done("clouds");void later();} // also when what had failed is no longer wanted
  }
  /** What can wait: the high cloud, the sharp pictures, the colours of the next hours, the pieces of the layer for a flight. */
  let latter=false;
  async function later(){
    if(latter||busy||!shown)return;
    latter=true;
    const still=()=>!disposed&&!busy&&shown===look;let look=shown,sharp=false;
    try{
      if(still()&&!look.bare&&!look.sharp&&!look.plain){
        const list=names(look,"sharp");follow("sky-sharp",Object.values(list));sharp=true;
        for(const kind of ["through","light"])if(still()){const t=await picture(list[kind],{priority:PRIORITY.rest});if(still()){look[kind]=t;apply(look,next?0:1);tidy(next);onChange();}}
        look.sharp=still();progress.done("sky-sharp");
      }
      if(still())await tileFor();
    }catch(error){
      if(!signal.aborted&&!disposed){if(sharp&&!(error instanceof DownloadError)){look.plain=true;progress.done("sky-sharp","瀏覽器無法讀取，沿用小圖");}else if(sharp)progress.fail("sky-sharp",error,()=>{void later();});}
    }
    latter=false;
    if(!disposed&&!busy&&shown!==look)void later();
  }
  /** Pieces of the low layer, only for flights. A second one never lies on the graphics card. */
  let tileBusy=false;
  function dropTile(){tile=null;tiled=0;u.uTile.value=none;tidy(coming);}
  async function tileFor(){
    if(!files||tileBusy||disposed||!S.flies(eye,speed)||next)return;
    const {near}=S.skyState(now.weather,now.elevation,eye,files.fields,above),name=near&&files.fields[near.field].tile;
    if(!name||tile?.name===name)return;
    tileBusy=true;
    try{
      nearParts();if(tile)dropTile();
      const texture=await picture(name,{priority:PRIORITY.near,grey:false});tile={name,field:near.field,texture};u.uTile.value=texture;onChange();
    }catch{/* asked for again below, as long as the aircraft flies; the picture of the sky is still there */}
    tileBusy=false;
  }

  // ---- every frame
  function motion(look,slot){
    const s=slot===1?"":"2",{veil,highDeck,front}=look.info,deck=look.state.deck,low=S.windWay(wind-look.from,S.CLOUD_WIND.low),high=S.windWay(wind-look.from,S.CLOUD_WIND.high);
    const world=([e,n])=>now.toWorld(e,n),went=[place[0]-look.origin[0],place[1]-look.origin[1]];
    const a=S.movedIn(world(low),went,look.turn,look.side),b=S.held(S.movedIn(world(high),went,look.turn,look.side),highDeck*S.REACH);
    u["uDeck"+s].value.set(deck||1,highDeck,look.high?veil*(1-S.smooth(highDeck*.82,highDeck,eye)):0,look.side);u["uMove"+s].value.set(a[0],a[1],b[0],b[1]);
    // The single low clouds have only the picture made at the airport: they are gone before it would be drawn out.
    // Of two skies only one shows them, thinning out until the middle of the change and coming back after it.
    if((next&&u.uFade.value>=.5?next:shown)===look){
      const at=front?S.frontDeck(now.weather,front):1,[sun,sky]=look.film?.front||[1,1],there=hasFront(look)?S.frontShown(eye,Math.hypot(...a),at)*(next?Math.abs(1-2*u.uFade.value):1):0;
      u.uFrontThrough.value=look.frontThrough||open;u.uFrontLight.value=look.frontLight||none;u.uFront.value.set(there,sun,sky,at);
      u.uFrontMove.value.set(a[0],-a[1]);u.uFrontTurn.value.set(...look.turn);u.uFrontSide.value=-look.side; // seen in a mirror
    }
    return Math.hypot(...a);
  }
  function film(){
    if(!shown?.film)return;
    const a=shown.film,b=next?.film||a,t=u.uFade.value,m=(x,y)=>x+(y-x)*t;
    u.uFilm.value.set(m(a.gamma,b.gamma),m(a.keep,b.keep),m(a.film,b.film),eye);u.uDisc.value.set(...a.disc.map((x,i)=>m(x,b.disc[i])));
  }
  let waited=0,lit=0,drift=0,faded=0;
  function update(step,camera,ground){
    if(camera){
      const {x,y,z}=camera.position;eye=Math.max(.001,(y-ground)/1000);place=[x/1000,z/1000];
      if(placeBefore&&Math.hypot(place[0]-placeBefore[0],place[1]-placeBefore[1])>JUMP){ // put somewhere else: the clouds come along
        for(const look of new Set([shown,next,coming]))if(look)look.origin=look.origin.map((x,i)=>x+place[i]-placeBefore[i]);
        placeBefore=place;
      }
      if(placeBefore&&step>0)speed+=(Math.min(.4,Math.hypot(place[0]-placeBefore[0],place[1]-placeBefore[1])/step)-speed)*Math.min(1,step*2);
      placeBefore=place;
    }
    if(moving)wind+=step;
    if(!files||!shown)return false;
    if(moving)drift+=step*Math.max(...[shown,next].filter(Boolean).map(l=>S.passing({deck:l.bare?0:l.state.deck,highDeck:l.high?l.info.highDeck:0,front:hasFront(l)?S.frontDeck(now.weather,l.info.front):0})))/(2*Math.PI);
    let redraw=false;want();
    if(fade){
      fade.at+=step;u.uFade.value=S.smooth(0,1,fade.at/fade.length);if(Math.abs(u.uFade.value-faded)>FADE_STEP||fade.at>=fade.length){faded=u.uFade.value;redraw=true;}
      if(now.weather&&fade.at-lit>.12&&fade.length<20){lit=fade.at;onLight();}
      if(fade.at>=fade.length){lit=0;endFade();}
    }
    const way=motion(shown,1);if(next)motion(next,2);
    const {near}=S.skyState(now.weather,now.elevation,eye,files.fields,above),deck=near?S.nearLayer(eye,near.slab):S.NO_LAYER,flying=S.flies(eye,speed);
    u.uOpen.value=shown.state.field===near?.field?deck.open:near&&shown.state.mood==="clear"&&shown.bare?1:0;film();
    if((waited+=step)>1){waited=0;if(flying)void tileFor();else if(tile&&!tiled&&!tileBusy)dropTile();if(!busy&&!next&&!fade)renew(way,flying);}
    const fits=tile&&!next&&tile.field===shown.state.field,aim=fits?S.tiledFor(eye,way,shown.state.deck):0;
    if(tiled!==aim){tiled=tiled<aim?Math.min(aim,tiled+step*.5):Math.max(aim,tiled-step*.5);redraw=true;}
    u.uTiled.value=tiled;
    if(top&&!near)top.visible=inside.visible=false;
    else if(top){
      const at=u.uMove.value,sheet=S.nearLayer(eye,near.sheet),have=tile?.field===near.field,km=TILE_KM*near.scale;u.uKm.value=1/km;u.uAt.value.set(S.cutBack(-at.x,km),S.cutBack(-at.y,km));
      topU.uSlab.value.set(...near.sheet,near.sheet===S.FOG_SLAB?.04:near.relief,30);insideU.uSlab.value.set(...near.slab,0,0);u.uMean.value=files.fields[near.field].cover;
      topU.uShown.value=have?sheet.top:0;insideU.uShown.value=have?deck.inside:0;top.visible=topU.uShown.value>EPS;inside.visible=insideU.uShown.value>EPS;
    }
    choose();return redraw;
  }
  /** In the course of time the clouds change: a look that has drifted to its end gives way to another one of the same kind. */
  function renew(way,flying){
    const angle=Math.acos(S.clamp(shown.turn[0]*across[0]+shown.turn[1]*across[1],-1,1))*180/Math.PI,turned=angle>S.turnAllowed(now.elevation);
    const done=moving&&!flying&&!shown.bare&&way>S.REACH*(shown.state.deck||8)*.6&&wind-shown.from>0;
    if(!turned&&!done){asked=false;return;}
    const look=makeLook(shown.state,{mirror:done?-shown.side:shown.side});
    for(const k of [...kinds,"sharp","plain"])look[k]=shown[k];
    // Slowly, unless the user has just moved the sun: a sky that is replaced within seconds while nobody touches anything looks broken.
    busy=true;void change(look,done||!asked).then(()=>{busy=false;if(!disposed&&!S.sameSky(shown.state,wanted.state))void bring();else void later();});
    asked=false;
  }

  return {
    /** Starts the downloads. Everything that fails is told by `progress` and can be tried again there. */
    async load(cancel){
      signal=cancel;progress.start("clouds");
      try{files=await readList(new URL("sky.json",base),signal);}
      catch(error){if(!disposed&&!signal.aborted)progress.fail("clouds",error,()=>{void this.load(cancel);});return;}
      if(disposed)return;
      wanted=null;want();
    },
    /** weather, elevation in degrees, toSun: direction, toWorld(east, north): ground direction, moon 0 to 1, stars 0 to 1. */
    set(values){
      now={...now,...values};const h=Math.hypot(now.toSun[0],now.toSun[2])||1;across=[now.toSun[0]/h,now.toSun[2]/h];asked=true;
      u.uAcross.value.set(...across);u.uToSun.value.set(...now.toSun);u.uMoon.value=now.moon||0;u.uStars.value=now.stars||0;u.uCity.value.set(...S.CITY,S.cityGlow(now.elevation));stars.visible=u.uStars.value>.02;
      if(now.moonAt){
        const m=u.uMoonDir.value.set(...now.moonAt);u.uMoonX.value.copy(m).cross(new THREE.Vector3(0,1,0)).normalize();u.uMoonY.value.copy(u.uMoonX.value).cross(m);
      }
      if(!files||!shown)return;
      want();repaint();
      // Not the colours of every hour the slider passes: only those of where it has stopped.
      clearTimeout(waiting);waiting=setTimeout(()=>{void fresh();},120);
    },
    setTier(id){
      if(id===tierNow)return;
      const low=x=>x==="low";const again=low(id)!==low(tierNow);tierNow=id;
      if(again&&shown&&!shown.bare){for(const name of [...held.keys()])if(files.files[name].width>LOW_WIDTH||held.get(name).userData.width===LOW_WIDTH)held.delete(name);shown.sharp=false;void later();}
    },
    setMotion(on){moving=!!on;},
    update,
    /** {air(size, out), ambient, sun} in the light of the scenery, or null before the first colours. air: for skyAt(). */
    light(){
      if(!shown?.film)return null;
      const t=u.uFade.value,a=shown.film,b=next?.film||a,m=(p,q)=>p.map((x,i)=>x+(q[i]-x)*t);
      return {ambient:m(a.ambient,b.ambient),sun:m(a.sun,b.sun),air(size,out){
        shown.air(size,out);if(next&&t>0){const other=next.air(size);for(let i=0;i<out.length;i++)out[i]+=(other[i]-out[i])*t;}return out;}};
    },
    get shown(){return !!drawn;},
    uniforms:u, // for SKY_MIRRORED in sky-shaders.mjs
    /** How far the clouds overhead have passed, as a share of a turn. */
    get drift(){return drift;},
    /** How far fog and the layer of clouds are left behind in the climb: two numbers from 0 to 1. */
    get behind(){
      if(!files||eye<.05)return [0,0];
      return [now.weather==="fog"?S.leftBehind(eye,"fog",S.FOG_SLAB):0,S.leftBehind(eye,"",S.layOut(now.weather,files.fields)?.slab||[90,99])];
    },
    /** For tests and measurements. */
    get info(){
      let bytes=2*CW*CH*8;for(const t of held.values())bytes+=t.userData.bytes;
      return {state:shown?.state||null,sharp:!!shown?.sharp,fading:!!next,tiled,tile:tile?.name||null,textureBytes:Math.round(bytes),shader:[...shaders].find(([,e])=>e===drawn)?.[0]??null};
    },
    dispose(){if(disposed)return;disposed=true;clearTimeout(waiting);renderer.domElement.removeEventListener("webglcontextrestored",restore);fade?.done();for(const x of owned)x.dispose();for(const t of held.values())t.dispose();held.clear();}
  };
}
