// SPDX-License-Identifier: GPL-2.0-only
// Runs the samples: shared pictures and uniform blocks, the order of drawing, small and mirror views, and the clean GL state.
import {toolbox,count,counters} from "./gl.mjs";
import {WORLD_FIELDS,VIEW_FIELDS,UNITS} from "./glsl.mjs";
import {SKY,makeSkyTable} from "./sky-table.mjs";
import {createWorld,smooth} from "./state.mjs";
import {camera,mirrored,PLACES,VIEWS} from "./camera.mjs";
import {createCockpit,createMask} from "./cockpit.mjs";
import {OLD,NEW} from "./tune.mjs";
import {createSky,createGround} from "./base.mjs";
import {PANES,PANES_UV,EYE} from "./shell-data.mjs";
export const PASSES=Object.freeze(["opaque","sky","blend","glass"]);
const SMALL=4; // the small and the mirror view are a quarter of the size each way

function blockWriter(gl,fields,point){
  let size=0;const offset={};for(const [name,d] of fields){offset[name]=size;size+=/^mat4/.test(d)?16:4;}
  const data=new Float32Array(size),b=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,b);gl.bufferData(gl.UNIFORM_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
  return {put(name,v,w){data.set(v,offset[name]);if(w!==undefined)data[offset[name]+3]=w;},send(){gl.bindBuffer(gl.UNIFORM_BUFFER,b);gl.bufferSubData(gl.UNIFORM_BUFFER,0,data);},bind(){gl.bindBufferBase(gl.UNIFORM_BUFFER,point,b);},dispose(){gl.deleteBuffer(b);}};
}
/** Cumulus map. Its first channel is spread evenly over 0..1, so that "above 1 - cover" really is that share of the sky. */
export function cloudMap(S=512){
  const seed=(x,y,n,k)=>{x=((x%n)+n)%n;y=((y%n)+n)%n;const v=Math.sin(x*127.1+y*311.7+k*74.7)*43758.5453;return v-Math.floor(v);};
  const value=(u,v,n,k)=>{const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g);return (seed(i,j,n,k)*(1-a)+seed(i+1,j,n,k)*a)*(1-b)+(seed(i,j+1,n,k)*(1-a)+seed(i+1,j+1,n,k)*a)*b;};
  const cells=(u,v,n,k)=>{const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);let d=9;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=i+a+seed(i+a,j+b,n,k)-x,q=j+b+seed(i+a,j+b,n,k+5)-y;d=Math.min(d,p*p+q*q);}return 1-Math.min(1,Math.sqrt(d));};
  const N=S*S,a=new Float32Array(N),out=new Uint8Array(N*2),order=new Uint32Array(N);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const p=x/S,q=y/S,o=y*S+x,T=Math.PI*2,u=p+.021*Math.sin(T*(2*q+.1))+.012*Math.sin(T*(5*q+p*2+.6))+.006*Math.sin(T*(11*q-3*p)),v=q+.019*Math.sin(T*(3*p+.4))+.013*Math.sin(T*(4*p-3*q+.2))+.006*Math.sin(T*(10*p+4*q));a[o]=.55*value(u,v,5,1)+.75*cells(u,v,14,2)+.28*cells(u,v,37,3)+.12*value(u,v,90,4);out[o*2+1]=255*(.6*cells(u,v,48,6)+.4*value(u,v,120,7));}
  const H=4096,bins=new Uint32Array(H),scale=(H-1)/1.7;for(let i=0;i<N;i++)bins[Math.min(H-1,a[i]*scale|0)]++;for(let i=1;i<H;i++)bins[i]+=bins[i-1];
  for(let i=0;i<N;i++)out[i*2]=255*bins[Math.min(H-1,a[i]*scale|0)]/N;return out;
}
const wait=()=>new Promise(r=>setTimeout(r)),RAD=Math.PI/180;

export async function createFrame({canvas,onProgress=()=>{},onProblem=console.error}){
  const gl=canvas.getContext("webgl2",{antialias:true,alpha:false,powerPreference:"high-performance",preserveDrawingBuffer:false});
  if(!gl)throw Error("這個瀏覽器畫不出需要的 3D 畫面（沒有 WebGL 2）。請用新版的 Chrome 開啟；如果是在別的程式裡點開的，請改用瀏覽器開");count(gl);
  const SAMPLES=gl.getParameter(gl.SAMPLES)|0,box=toolbox(gl,"frame"),sky=await makeSkyTable(async f=>{onProgress(f*.8);await wait();}),world=createWorld({sky});
  const noise=new Uint8Array(256*256*4);{let q=20261222;for(let i=0;i<noise.length;i++){q=Math.imul(q^q>>>15,2246822519)+0x9e3779b9|0;noise[i]=(q^q>>>13)&255;}}
  const pictures={
    uSkyTable:box.texture({width:SKY.w,height:SKY.h,depth:SKY.d,format:"rgba16f",data:sky.data,wrap:"clamp"}),
    uCloudMap:box.texture({width:512,height:512,format:"rg8",data:cloudMap(),mips:true}),
    uNoise:box.texture({width:256,height:256,data:noise,mips:true,anisotropy:4}),
    black:box.texture({width:1,height:1,data:new Uint8Array([0,0,0,255])})
  };
  onProgress(1);
  const W=blockWriter(gl,WORLD_FIELDS,0),V={main:blockWriter(gl,VIEW_FIELDS,1),small:blockWriter(gl,VIEW_FIELDS,1),mirror:blockWriter(gl,VIEW_FIELDS,1)};
  const tune={...OLD},shared={tune,EYE,PANES:new Float32Array(PANES),PANES_UV:new Float32Array(PANES_UV),noise,pictures};
  let cockpit=null,cockpitLoad=null,skyBase=null,groundBase=null,items=[],small=null,mirror=null,frames=0,repeat=null,sink=null,blur=null,cut=null,mask=null,copy=null,shrinkBy=null,mirrorShift=[0,0],mirrorPart=1,draws=0;const outsides=new Map();
  const head={yaw:12,pitch:-21,fov:76},place={id:"stand",seconds:0,move:true};let showCockpit=true;

  function setCockpit(load){if(load===cockpitLoad)return;cockpit?.dispose();cockpitLoad=load;cockpit=createCockpit(toolbox(gl,"cockpit"),{load});}
  function clean(){
    gl.bindVertexArray(null);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.colorMask(true,true,true,true);if(tune.tiny){gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,8,8);}else if(cut){gl.enable(gl.SCISSOR_TEST);gl.scissor(...cut);}else gl.disable(gl.SCISSOR_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.POLYGON_OFFSET_FILL);gl.blendEquation(gl.FUNC_ADD);
  }
  function bindShared(target){
    const at=(name,x,kind)=>{gl.activeTexture(gl.TEXTURE0+UNITS[name]);gl.bindTexture(kind||gl.TEXTURE_2D,x);};
    at("uSkyTable",pictures.uSkyTable,gl.TEXTURE_3D);at("uCloudMap",pictures.uCloudMap);at("uNoise",pictures.uNoise);
    const wet=target==="front"&&blur;at("uSmall",small&&target==="main"?small.texture:wet?blur.texture:pictures.black);at("uSmallDepth",small&&target==="main"?small.depth:pictures.black);
    at("uMirror",mirror&&(target==="main"||target==="out")&&world.wetness>.02&&mirrorPart>0?mirror.texture:pictures.black);at("uOutside",pictures.black);
  }
  function fillWorld(){
    const w=world,l=w.lightning,e=8*RAD,b=l.bearing*RAD;
    W.put("uClock",[w.time%3600,w.dt,((w.hours%24)+24)%24,frames]);W.put("uSun",[...w.sun,w.sun[1]]);W.put("uSunColor",[...w.sunColor,w.night]);W.put("uMoon",[...w.moon,w.moonLit]);W.put("uMoonColor",[...w.moonColor,w.stars]);
    W.put("uAmbient",[...w.ambient,w.exposure]);W.put("uOvercast",[...w.overcastColor,w.overcast]);W.put("uGlow",[...w.glow,w.skyCoord]);W.put("uHaze",[...w.beta,w.visibility]);W.put("uFog",[w.fogTop>2?w.fogTop:0,3/Math.min(w.visibility,1500)*Math.min(1,w.fogTop/60),...mirrorShift]);
    W.put("uCloud",[w.cover,w.base,w.top,w.storm]);W.put("uCloudMove",[w.cloudX,w.cloudZ,w.wind.x,w.wind.z]);W.put("uWet",[w.wetness,w.puddles,w.rain,w.wind.gust01]);W.put("uLamps",[w.lamps,w.windows,mirrorPart,tune.water?shared.curtain??1:1]);
    W.put("uFlash",[Math.sin(b)*Math.cos(e),Math.sin(e),-Math.cos(b)*Math.cos(e),l.flash]);["uStarX","uStarY","uStarZ"].forEach((n,i)=>W.put(n,[...w.starMatrix[i],0]));W.send();
  }
  function fillView(block,c,width,height,kind,side=1){
    const t=Math.tan(c.fov*RAD/2);block.put("uViewProjection",c.viewProjection);block.put("uView",c.view);block.put("uInner",c.inner);block.put("uEye",c.eye,height/2/t);block.put("uRight",c.right,t*c.aspect);block.put("uUp",c.up,t);block.put("uAhead",c.forward,c.near);block.put("uSize",[width,height,1/width,1/height]);block.put("uKind",[kind,c.far,side,0]);block.send();
  }
  const live=()=>items.filter(i=>i.on!==false);
  const drawn=()=>{const gone=new Set(live().flatMap(i=>i.kind.replaces||[]));return [...(gone.has("ground")?[]:[groundBase]),...(gone.has("sky")?[]:[skyBase]),...live()];};
  const guard=(item,what,run)=>{try{run();}catch(error){if(!item.kind)throw error;items=items.filter(i=>i!==item);release(item);onProblem(item.kind.id,what,error);}};
  /** The sample frees what it made itself; whatever it forgot goes with its tool box. */
  function release(i){try{i.made.dispose?.();}catch(error){onProblem(i.kind.id,"dispose",error);}i.ctx.dispose();}
  const passesOf=i=>i.passes||i.kind.passes,flag=(i,k)=>i[k]??i.kind?.[k],instance=i=>i.made||i;
  function drawPasses(view,list,names){
    for(const pass of names)for(const item of list)if(passesOf(item).includes(pass))guard(item,"draw",()=>{clean();instance(item).draw(pass,view,world);});
  }
  /** A picture of the outside alone, smaller than the canvas and with its own samples. At most two are kept, for changing to and fro. */
  function outsideTarget(width,height,samples){
    const k=[width,height,samples].join("x");let o=outsides.get(k);if(o){outsides.delete(k);outsides.set(k,o);return o;}
    while(outsides.size>1){const [n,x]=outsides.entries().next().value;x.dispose();outsides.delete(n);}
    o=layered(width,height,samples);outsides.set(k,o);return o;
  }
  const dropOutsides=()=>{for(const o of outsides.values())o.dispose();outsides.clear();blur?.dispose();blur=null;};
  /**
   * The mirror picture for this turn. In the new way it is drawn every second time, moved in between by what the head has turned since,
   * and fades out between 120 and 200 m of height, where wet ground no longer shows single lamps.
   */
  function planMirror(cam,wanted){
    mirrorShift=[0,0];mirrorPart=1;if(!wanted)return false;if(!tune.mirror)return true;
    mirrorPart=1-smooth(120,200,cam.eye[1]);if(mirrorPart<=0)return false;const age=draws-(mirror?.last??-9);if(age<0||age>1)return true;
    const m=mirror.matrix,f=cam.forward,x=[m[0]*f[0]-m[4]*f[1]+m[8]*f[2],m[1]*f[0]-m[5]*f[1]+m[9]*f[2],m[3]*f[0]-m[7]*f[1]+m[11]*f[2]];if(x[2]<=.2)return true;mirrorShift=[x[0]/x[2]*.5,x[1]/x[2]*.5];return false;
  }
  /** One picture of everything into a framebuffer (null: the canvas). region: [x, y, width, height] of it to be painted, null for all. */
  function draw(cam,framebuffer,width,height,region=null){
    const list=drawn(),want=k=>live().some(i=>i.kind.wants?.includes(k)),apart=tune.out>0,wet=showCockpit&&live().some(i=>i.kind.wants?.includes("small")&&i.made.wet!==false);cut=null;
    const w=Math.max(16,Math.round(width/SMALL)),h=Math.max(16,Math.round(height/SMALL)),mirrorWanted=want("mirror")&&world.wetness>.02;
    if(mirrorWanted&&(!mirror||mirror.width!==w||mirror.height!==h)){mirror?.dispose();mirror=box.target({width:w,height:h,depth:true});}
    const mirrorNow=planMirror(cam,mirrorWanted);
    draws++;fillWorld();W.bind();fillView(V.main,cam,width,height,0);V.main.bind();bindShared("none");
    for(const i of live())if(i.made.prepare)guard(i,"prepare",()=>{clean();gl.depthRange(0,1);i.made.prepare(world,frame);});
    const off=(target,c,kind,name,key)=>{fillView(V[name],c,w,h,kind);V[name].bind();gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);gl.viewport(0,0,w,h);clean();gl.depthRange(0,1);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.frontFace(kind===2?gl.CW:gl.CCW);drawPasses({name,...c,width:w,height:h},list.filter(i=>flag(i,key)),["opaque","sky","blend"]);gl.frontFace(gl.CCW);if(kind===2)gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);};
    if(want("small")&&!apart){if(!small||small.width!==w||small.height!==h){small?.dispose();small=box.target({width:w,height:h,depth:"texture"});}bindShared("small");off(small,cam,1,"small","inSmall");}
    if(mirrorNow){bindShared("mirror");const c=mirrored(cam);off(mirror,c,2,"mirror","inMirror");mirror.last=draws;mirror.matrix=c.viewProjection;}
    const view={name:"main",...cam,width,height,cockpit:showCockpit,outside:apart};let out=null;
    if(apart){ // the outside first, into its own smaller picture
      const ow=Math.round(width*tune.out),oh=Math.round(height*tune.out);out=outsideTarget(ow,oh,Math.min(tune.samples,SAMPLES||1));fillView(V.main,cam,ow,oh,0,tune.out);V.main.bind();bindShared("out");
      gl.bindFramebuffer(gl.FRAMEBUFFER,out.framebuffer);gl.viewport(0,0,ow,oh);clean();gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      if(showCockpit){gl.depthRange(0,.1);mask.draw();}
      gl.depthRange(.1,1);drawPasses({...view,width:ow,height:oh},list,["opaque","sky","blend"]);gl.depthRange(0,1);clean();out.resolve();
      if(wet){ // for the drops: the same picture small and soft
        if(!blur||blur.width!==w||blur.height!==h){blur?.dispose();blur=box.target({width:w,height:h});}
        
        gl.bindFramebuffer(gl.FRAMEBUFFER,blur.framebuffer);gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.viewport(0,0,w,h);clean();gl.disable(gl.DEPTH_TEST);shrinkBy.use();gl.uniform1f(shrinkBy.at.uDepth,0);box.bind(box.UNIT,out.flat.texture);box.fullscreen();
      }
      fillView(V.main,cam,width,height,0);V.main.bind();
    }
    cut=region;V.main.bind();gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);gl.viewport(0,0,width,height);bindShared(apart?"front":"main");
    clean();gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(showCockpit&&cockpit){gl.depthRange(0,.1);cockpit.draw();}
    if(apart){
      gl.activeTexture(gl.TEXTURE0+UNITS.uOutside);gl.bindTexture(gl.TEXTURE_2D,out.flat.texture);gl.depthRange(0,.1);drawPasses(view,list,["glass"]);gl.depthRange(0,1);clean();
      copy.use();gl.uniform1f(copy.at.uDepth,1);gl.depthMask(false);box.fullscreen(); // wherever there is neither panel nor glass
    }else{gl.depthRange(.1,1);drawPasses(view,list,["opaque","sky","blend"]);gl.depthRange(0,.1);drawPasses(view,list,["glass"]);}
    cut=null;gl.depthRange(0,1);clean();
  }
  /** Off-screen copy of the canvas, as many samples a pixel as the canvas, whose result is really used: see heavier() and burst(). */
  function repeatTarget(width,height){
    if(repeat&&repeat.width===width&&repeat.height===height)return repeat;repeat?.dispose();repeat=null;return repeat=layered(width,height,SAMPLES);
  }
  /** A picture with samples, resolved into a texture; depth and samples are thrown away. */
  function layered(width,height,samples_){
    const samples=Math.min(samples_,gl.getParameter(gl.MAX_SAMPLES)),f=gl.createFramebuffer(),c=gl.createRenderbuffer(),d=gl.createRenderbuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);
    for(const [r,format,at] of [[c,gl.RGBA8,gl.COLOR_ATTACHMENT0],[d,gl.DEPTH_COMPONENT24,gl.DEPTH_ATTACHMENT]]){gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,samples,format,width,height);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,at,gl.RENDERBUFFER,r);}
    const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);if(!ok&&!gl.isContextLost()){gl.deleteFramebuffer(f);gl.deleteRenderbuffer(c);gl.deleteRenderbuffer(d);throw Error("繪圖記憶體不夠重複畫");}
    const flat=box.target({width,height});
    return {framebuffer:f,flat,width,height,resolve(){gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,flat.framebuffer);gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.bindFramebuffer(gl.FRAMEBUFFER,null);},dispose(){gl.deleteFramebuffer(f);gl.deleteRenderbuffer(c);gl.deleteRenderbuffer(d);flat.dispose();}};
  }
  const pose=()=>frame.poseNow?frame.poseNow():PLACES[place.id].at(place.seconds),current=()=>camera(pose(),head,canvas.width/canvas.height);
  function step(dt){
    frames++;frame.onStep?.(dt);if(place.move)place.seconds+=dt;world.advance(dt);const cam=current();
    for(const i of live())if(i.made.update)guard(i,"update",()=>i.made.update(world,{dt,frame:frames,camera:cam,width:canvas.width,height:canvas.height}));return cam;
  }
  const frame={
    gl,world,head,place,counters,shared,tune,split:null,VIEWS,PLACES,blank:false,glance:null,antialias:SAMPLES,
    get samples(){return items;},get cockpit(){return showCockpit;},set cockpit(on){showCockpit=on;},setCockpit,get frames(){return frames;},
    /** list: [{kind: module, level: "normal"|"ultra", amount: 1}]. Frees the old ones first. Resolves with the ids that work. */
    async use(list,onStep=()=>{}){
      for(const i of items)release(i);items=[];repeat?.dispose();repeat=null;dropOutsides();small?.dispose();small=null;mirror?.dispose();mirror=null;
      for(const {kind,level="normal",amount=1} of [...list].sort((a,b)=>(a.kind.order||0)-(b.kind.order||0))){
        const ctx=toolbox(gl,kind.id);ctx.shared=shared;ctx.world=world;ctx.wait=wait;ctx.has=id=>items.some(i=>i.kind.id===id&&i.on!==false);await onStep(kind);W.bind();V.main.bind();
        try{const t=performance.now(),made=await kind.create(ctx,{level,amount,...(kind.levels?.[level]||{})});items.push({kind,level,amount,ctx,made,createMs:Math.round(performance.now()-t)});}
        catch(error){ctx.dispose();onProblem(kind.id,"create",error);}
        clean();gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      }
      return items.map(i=>i.kind.id);
    },
    /** One picture for the screen. times: draw it this many times in all; the extra ones go off screen and end up in one corner pixel. */
    render(dt,times=1){
      counters.reset();const cam=step(dt);let r=null;
      for(let i=1;i<times;i++){r=repeatTarget(canvas.width,canvas.height);draw(cam,r.framebuffer,r.width,r.height);r.resolve();}
      if(frame.split){ // the old picture on the left, the new one on the right of the line
        const keep={...tune},x=Math.round(canvas.width*frame.split);Object.assign(tune,OLD);draw(cam,null,canvas.width,canvas.height,[0,0,x,canvas.height]);Object.assign(tune,NEW);draw(cam,null,canvas.width,canvas.height,[x,0,canvas.width-x,canvas.height]);Object.assign(tune,keep);
      }else draw(cam,null,canvas.width,canvas.height);
      if(r){sink||=box.program({fs:"uniform sampler2D uPicture;in vec2 vUv;void main(){color=vec4(texture(uPicture,vUv).rgb,1.);}",samplers:{uPicture:box.UNIT}});sink.use();gl.uniform1f(sink.at.uDepth,0);box.bind(box.UNIT,r.flat.texture);gl.disable(gl.DEPTH_TEST);gl.viewport(0,0,1,1);box.fullscreen();gl.enable(gl.DEPTH_TEST);}
      return cam;
    },
    /**
     * Milliseconds for one picture with nothing to wait for: draws `n` of them off screen and reads one pixel back, which cannot be answered
     * before all are finished. Contains the work of the CPU. Says nothing about heat.
     */
    burst(n){
      const r=repeatTarget(canvas.width,canvas.height),p=new Uint8Array(4),read=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,r.flat.framebuffer);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);gl.bindFramebuffer(gl.FRAMEBUFFER,null);};
      read();const t=performance.now();for(let i=0;i<n;i++){draw(step(1/60),r.framebuffer,r.width,r.height);r.resolve();}read();const ms=(performance.now()-t)/n;
      // Was it a whole picture? Eight lines of it as 8 x 8 mean brightnesses: old and new must look alike, and it may not be one single colour.
      const line=new Uint8Array(r.width*4),look=frame.glance=new Float32Array(64);frame.blank=true;gl.bindFramebuffer(gl.FRAMEBUFFER,r.flat.framebuffer);
      for(let k=0;k<8;k++){gl.readPixels(0,Math.floor((k+.5)*r.height/8),r.width,1,gl.RGBA,gl.UNSIGNED_BYTE,line);for(let x=0;x<r.width;x++){const o=x*4,c=Math.floor(x*8/r.width);look[k*8+c]+=(line[o]*.3+line[o+1]*.59+line[o+2]*.11)*8/r.width;}if(frame.blank)frame.blank=!line.some((v,i)=>v!==line[i&3]);}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);return ms;
    },
    /** For tools only: the kept small pictures as bytes. name: "small", "blur" or "mirror". */
    peek(name){const t={small,blur,mirror}[name];if(!t)return null;const d=new Uint8Array(t.width*t.height*4);gl.bindFramebuffer(gl.FRAMEBUFFER,t.framebuffer);gl.readPixels(0,0,t.width,t.height,gl.RGBA,gl.UNSIGNED_BYTE,d);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return {width:t.width,height:t.height,data:d};},
    /** Bytes per sample and of the frame itself; the canvas and its four samples are not in it. */
    bytes(){const rows=items.map(i=>({id:i.kind.id,...(i.made.bytes||i.ctx.bytes)}));return {frame:{...box.bytes},cockpit:cockpit?{...cockpit.bytes}:null,samples:rows};},
    /** Which of the loaded samples are drawn: ids, or null for all. */
    show(ids){for(const i of items)i.on=!ids||ids.includes(i.kind.id);},
    /** Frees the big off-screen copy that burst() and repeated drawing need. */
    rest(){repeat?.dispose();repeat=null;},
    /** Changes how the picture is made, from now on. Gives back what only the way before needed. */
    set(o){Object.assign(tune,o);if(!tune.out&&!frame.split)dropOutsides();else if(small){small.dispose();small=null;}},
    dispose(){for(const i of items)release(i);items=[];dropOutsides();cockpit?.dispose();skyBase.dispose();groundBase.dispose();mask?.dispose();repeat?.dispose();box.dispose();W.dispose();for(const v of Object.values(V))v.dispose();}
  };
  skyBase=createSky(toolbox(gl,"base sky"));groundBase=createGround(toolbox(gl,"base ground"));mask=createMask(toolbox(gl,"mask"));
  copy=box.program({fs:"in vec2 vUv;void main(){color=vec4(texture(uOutside,vUv).rgb,1.);}"});
  shrinkBy=box.program({fs:"uniform sampler2D uPicture;in vec2 vUv;void main(){vec2 o=.25/vec2(textureSize(uPicture,0))*vec2(FAR);color=.25*(texture(uPicture,vUv+o)+texture(uPicture,vUv-o)+texture(uPicture,vUv+vec2(o.x,-o.y))+texture(uPicture,vUv-vec2(o.x,-o.y)));}",defines:{FAR:"3."},samplers:{uPicture:box.UNIT}});setCockpit(false);
  return frame;
}
