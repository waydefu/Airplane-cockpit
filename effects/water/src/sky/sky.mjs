// SPDX-License-Identifier: GPL-2.0-only
// Clouds with volume: marched at a quarter of the pixels of a reduced picture each frame, the rest kept from earlier frames.
// Method after public talks (A. Schneider and N. Vos, SIGGRAPH 2015; M. Wrenninge, multiple scattering octaves, 2013); code written here.
import {RAY} from "../lib/glsl.mjs";
import {CLOUD,LIGHT} from "./clouds.glsl.mjs";
import {FLASH,standInBlocks,bakeShape,bakeCirrus,keyLight,setLight,createBackdrop,createStars} from "./parts.mjs";
const MARCH=/*glsl*/`in vec2 vUv;${RAY}${CLOUD}${LIGHT}
uniform vec4 uGrid; // finished picture 1/width, 1/height; which of the four pixels this time
uniform vec4 uStep; // step as a share of the distance, most steps, farthest m, turn of the jitter
uniform float uEncode;
#ifdef COUNT
float reads=0.;
#define READ(n) reads+=float(n);
#else
#define READ(n)
#endif
const float SIGMA=.055; // 1/m inside a cloud, about the real value of a small cumulus
float field(vec3 p,float a,float up,float thick,float tall,float lod){return body(a,up,thick,tall)+billow(p,up,lod);}
/** Thickness towards the light, three to five longer and longer steps. */
float towardsLight(vec3 p,float thick,float tall,float lod,float spin){
  float tau=0.,at=0.,s=38.;const float GROW=LIGHT_STEPS<4?3.7:LIGHT_STEPS<5?2.7:2.15;
  for(int i=0;i<LIGHT_STEPS;i++){
    vec3 q=p+uKeyDir*(at+s*(.47+.16*spin));float up=q.y-uCloud.y;at+=s;if(up>thick||up<-20.)break;
    READ(1)float a=amountAt(twist(q.xz,up),1.+float(i)*.5);if(a>0.){READ(1)}if(a>0.)tau+=clamp(field(q-vec3(uCloudMove.x,0.,uCloudMove.y),a,up,thick,tall,lod+float(i)*.6)*.017,0.,1.)*s*SIGMA;s*=GROW;
  }
  return tau;
}
void main(){
  vec2 px=floor(gl_FragCoord.xy)*2.+uGrid.zw+.5;vec3 d=rayAt(px*uGrid.xy),o=uEye.xyz;
  float spin=fract(dither(gl_FragCoord.xy+floor(uStep.w*64.)*5.588238)+uStep.w),base=uCloud.y,thick=max(uCloud.z-base,200.),T=1.;vec3 sum=vec3(0);
  float a0=(base-o.y)/d.y,a1=(base+thick-o.y)/d.y,t0=max(min(a0,a1),0.),t1=min(max(a0,a1),uStep.z);
  if(abs(d.y)<1e-4){bool in_=o.y>base&&o.y<base+thick;t0=0.;t1=in_?uStep.z:-1.;}
  if(d.y<0.)t1=min(t1,o.y/-d.y);
  float mean=0.,weight=0.,shaft=1.;
  if(uCloud.x>.01&&t1>t0){
    vec3 ph=phases(dot(d,uKeyDir));float pixel=uSize.y*uGrid.y/uEye.w; // radians of a finished pixel
    float big=max(t0*uStep.x,60.),t=t0+big*spin,fine=1.;bool inside=false;int empty=0;
    for(int i=0;i<MAX_STEPS;i++){
      if(float(i)>=uStep.y||t>t1||T<.015)break;
      vec3 p=o+d*t;big=clamp(t*uStep.x,55.,1400.);READ(1)float foot=t*pixel,a=amountAt(twist(p.xz,p.y-base),clamp(log2(max(foot,1.)/47.)+.5,0.,4.));
      if(a<=0.){inside=false;t+=max(big,-a*420.);continue;}
      if(!inside){inside=true;empty=0;t-=big*.6;continue;} // came in with a long step: go back and look closely
      READ(1)float up=p.y-base,ds=big*SHARE,tall=.42+.75*textureLod(uCloudMap,(p.xz-uCloudMove.xy).yx*${(1/67000).toFixed(9)},1.5).r,lod=max(log2(max(foot,1.)/36.),0.);
      vec3 q=p-vec3(uCloudMove.x,-uClock.x*.6389,uCloudMove.y); // 2,300 m of slow boiling an hour: the pattern repeats when the clock does
      float f=body(a,up,thick,tall);
      if(f>-300.){
        READ(1)float lump=billow(q,up,lod);f+=lump;
        if(f>-60.&&f<170.){READ(1)}if(f>-60.&&f<170.)f+=crumble(q,max(log2(max(foot,1.)/12.8),0.))*smoothstep(-5.,90.,up);
        if(f>0.&&T>.985&&ds>14.){ // the first cloud on this ray, met with a long step: find its skin, or far clouds get dark specks
          float lo=t-ds,hi=t;for(int k=0;k<3;k++){READ(2)float m=(lo+hi)*.5;vec3 r=o+d*m;float u=r.y-base,b=amountAt(twist(r.xz,u),1.);if(body(b,u,thick,tall)+billow(r-vec3(uCloudMove.x,-uClock.x*.6389,uCloudMove.y),u,lod)>0.)hi=m;else lo=m;}
          t=hi+8.;p=o+d*t;up=p.y-base;f=min(f,45.);
        }
        float dens=clamp(f*.017,0.,1.)*smoothstep(-5.,45.,up+18.*(1.-min(up*.02,1.)));
        if(dens>.004){
          float tau=towardsLight(p,thick,tall,lod+.4,spin),sigma=SIGMA*dens,part=1.-exp(-sigma*ds);
          float crease=mix(.45,1.,clamp(1.12-f*.005,0.,1.))*clamp(.86+lump*.0032,.5,1.12); // skylight reaches the rims more than the folds
          vec3 L=uKey.rgb*scattered(tau,ph)*(1.62*mix(.62,1.,min(crease,1.)))+around(up,thick)*crease*mix(1.,.62,uOvercast.w);
          sum+=T*part*L;mean+=T*part*t;weight+=T*part;T*=1.-part;
        }
      }
      t+=ds;
    }
    if(weight>0.){mean/=weight;vec3 p=o+d*mean,air=airTo(p);sum=sum*air+airColor(p)*(1.-air)*weight;}
    T=max((T-.015)/.985,0.);
  }
  #ifdef SHAFTS
  // Long shadows of the clouds in the haze: how much of the air along the ray is in the sun.
  if(uKey.w>.5&&uSun.y>.015&&uCloud.x>.02&&uOvercast.w<.8){
    float far=d.y>.001?min(max(base-o.y,0.)/d.y,26000.):d.y<0.?min(o.y/-d.y,26000.):26000.,lit=0.;
    if(far>800.){for(int i=0;i<SHAFTS;i++){READ(1)vec3 p=o+d*far*(float(i)+spin)/float(SHAFTS);float h=base-p.y;lit+=1.-smoothstep(0.,.16,amountAt(p.xz+uSun.xz/max(uSun.y,.05)*h,1.));}
      float c=max(dot(d,uSun.xyz),0.),k=(.05+.42*c*c*c*c*c*c)*(1.-exp(-far*uHaze.y*2.5))*(1.-uOvercast.w)*smoothstep(.015,.05,uSun.y)*smoothstep(.02,.3,uCloud.x);shaft=1.-k*(1.-lit/float(SHAFTS));}
  }
  #endif
  sum*=shaft;T*=shaft;
  if(uEncode>.5)sum=sqrt(sum/(1.+sum));
  color=vec4(min(max(sum,0.),60.),clamp(T,0.,1.)); // one bad number would stay in the kept picture for good
  #ifdef COUNT
  color=vec4(mod(reads,256.)/255.,floor(reads/256.)/255.,0.,1.);
  #endif
}`;
const KEEP=/*glsl*/`in vec2 vUv;${RAY}
uniform highp sampler2D uNew,uOld;uniform vec4 uGrid;uniform highp mat4 uBefore;uniform vec4 uKeep; // x: old picture usable, y: how much of the neighbours goes into a new pixel while the view moves
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy),q=p/2,off=ivec2(uGrid.zw),top=textureSize(uNew,0)-1;bool mine=(p&1)==off;
  vec4 c=texelFetch(uNew,q,0),n=texelFetch(uNew,min(q+ivec2(1,0),top),0),s=texelFetch(uNew,max(q-ivec2(1,0),ivec2(0)),0),e=texelFetch(uNew,min(q+ivec2(0,1),top),0),w=texelFetch(uNew,max(q-ivec2(0,1),ivec2(0)),0);
  vec4 now=mine?c:texture(uNew,(vec2(p)-uGrid.zw+1.)*.5/vec2(top+1));
  now=mix(now,(c*2.+n+s+e+w)/6.,uKeep.y);
  vec3 d=rayAt((vec2(p)+.5)*uGrid.xy);float t=uCloud.y>uEye.y?min((uCloud.y+200.-uEye.y)/max(d.y,.01),30000.):uEye.y<uCloud.z?900.:clamp((uCloud.z-uEye.y)/min(d.y,-.02),900.,30000.);
  vec4 at=uBefore*vec4(uEye.xyz+d*t-vec3(uCloudMove.z,0.,uCloudMove.w)*1.8*uClock.y,1.);vec2 uv=at.xy/at.w*.5+.5;
  if(uKeep.x<.5||at.w<=0.||any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))){color=now;return;}
  vec4 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w))),room=(hi-lo)*.5+vec4(.004),old=texture(uOld,uv);
  vec4 kept=clamp(old,lo-room,hi+room);
  color=mix(kept,now,mine?uKeep.z:uKeep.w);
}`;
export default {
  id:"sky",title:"立體雲與天空",note:"雲形是計算出來的，示意；太陽、月亮、亮星位置是真的，暗星示意",order:20,
  passes:["sky","blend"],inSmall:true,inMirror:true,wants:[],replaces:["sky"],
  credits:["亮星位置與亮度：Wikidata（CC0 1.0，公眾領域）"],
  // side: finished cloud picture as a share of each side; a quarter of its pixels is marched each frame. amount multiplies the pixels.
  levels:{normal:{side:.5,steps:56,share:.42,light:3,shape:64,far:42000,shafts:0,faint:1200},ultra:{side:.72,steps:96,share:.28,light:5,shape:96,far:60000,shafts:8,faint:2600}},
  async create(ctx,{side,steps,share,light,shape,far,shafts,faint,amount=1}){
    const gl=ctx.gl,U=ctx.UNIT,half=!!(gl.getExtension("EXT_color_buffer_float")||gl.getExtension("EXT_color_buffer_half_float"));
    side=Math.min(1,side*Math.sqrt(amount));steps=Math.min(160,Math.round(steps*amount**.3));if(amount>2){light=Math.min(6,light+1);shafts=shafts||8;}
    const samplers={uShape:U,uNew:U+3,uOld:U+4},defines={MAX_STEPS:160,LIGHT_STEPS:light,SHARE:share.toFixed(3),...(shafts?{SHAFTS:shafts}:{})},march=ctx.program({fs:MARCH,samplers,defines}),keep=ctx.program({fs:KEEP,samplers});
    const undo=standInBlocks(ctx),noise=await bakeShape(ctx,shape),ice=bakeCirrus(ctx),back=createBackdrop(ctx,{clouds:true}),stars=createStars(ctx,{faint:Math.round(faint*Math.min(2,amount)),clouds:true});
    const over=ctx.program({samplers:{uClouds:U+2},fs:/*glsl*/`in vec2 vUv;${RAY}${FLASH}uniform highp sampler2D uClouds;uniform float uEncode;
void main(){ // among the clouds they also hide the ground: depth is that of the near side of the layer
  vec4 v=texture(uClouds,vUv);if(uEncode>.5){v.rgb*=v.rgb;v.rgb/=max(1.002-v.rgb,.002);}float a=1.-v.a;if(a<.004)discard;
  vec3 d=rayAt(vUv);v.rgb+=flashOn(v,d);float in_=step(uCloud.y,uEye.y)*step(uEye.y,uCloud.z),t=in_>.5?60.:max((uEye.y<uCloud.y?uCloud.y-uEye.y:uCloud.z-uEye.y)/(abs(d.y)<1e-4?1e-4:d.y),60.);
  vec4 q=uViewProjection*vec4(uEye.xyz+d*min(t,uKind.y*.9),1.);gl_FragDepth=.1+.9*(q.z/q.w*.5+.5);
  color=vec4(toScreen(v.rgb/a)*a,a);
}`});
    undo();
    let packed=!half,camera=null,size=[16,16],light_=null;const tune=ctx.shared.tune,kept=new Map(),fresh=()=>({made:null,turn:0,seen:0,valid:false,before:new Float32Array(16),drawn:new Float32Array(16),used:0,hours:0,cover:0,overcast:0,eye:[0,0,0]});let S=fresh(),picture=0;kept.set(1,S);
    const cloud={get texture(){return S.made.old.texture;},get on(){return S.valid;},get packed(){return packed;},get matrix(){return S.drawn;}};
    const target=(w,h)=>{if(!packed)try{return ctx.target({width:w,height:h,format:"rgba16f"});}catch{packed=true;S.valid=false;}return ctx.target({width:w,height:h,format:"rgba8"});};
    /** The pictures for the size wanted now; a size nobody has used for a while is given back. */
    function fit(){
      const k=tune.clouds;picture++;if(!kept.has(k))kept.set(k,fresh());S=kept.get(k);S.used=picture;if(S.tiny&&!tune.tiny)S.valid=false;S.tiny=tune.tiny;for(const [n,o] of kept)if(o!==S&&picture-o.used>240){if(o.made)for(const x of [o.made.fresh,o.made.old,o.made.next])x.dispose();kept.delete(n);}
      const w=Math.max(8,Math.round(size[0]*side*k/2)),h=Math.max(8,Math.round(size[1]*side*k/2));if(S.made&&S.made.w===w&&S.made.h===h)return;
      if(S.made)for(const x of [S.made.fresh,S.made.old,S.made.next])x.dispose();S.made={w,h,fresh:target(w,h),old:target(w*2,h*2),next:target(w*2,h*2)};S.valid=false;
    }
    function fire(p,to,off){
      gl.bindFramebuffer(gl.FRAMEBUFFER,to.framebuffer);if(tune.clouds<1)gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.viewport(0,0,to.width,to.height);p.use();setLight(gl,p,light_);const {made,turn}=S;
      gl.uniform1f(p.at.uDepth,0);gl.uniform4f(p.at.uGrid,.5/made.w,.5/made.h,...off);gl.uniform4f(p.at.uStep,.034*(56/steps)**.6,steps,far,(Math.floor(turn/4)*.61803)%1);gl.uniform1f(p.at.uEncode,packed?1:0);
      ctx.bind(U,noise,"TEXTURE_3D");ctx.fullscreen();
    }
    const high=w=>w.cover>.02&&camera&&camera.eye[1]>w.base+(tune.layer?20:-150); // near or above the base: clouds may hide the ground
    return {
      update(world,info){camera=info.camera;size=[info.width,info.height];},
      prepare(world){
        fit();light_=keyLight(world);const VP=camera.viewProjection,{made,before,drawn}=S;
        // A jump of the clock, the weather or the place: start again, a few passes at once.
        const jump=!S.valid||Math.abs(world.hours-S.hours)>.12||Math.abs(world.cover-S.cover)>.04||Math.abs(world.overcast-S.overcast)>.04||Math.hypot(camera.eye[0]-S.eye[0],camera.eye[1]-S.eye[1],camera.eye[2]-S.eye[2])>400;
        if(jump)S.valid=false;let far_=0;for(let i=0;i<16;i++)far_+=Math.abs(VP[i]-before[i])/(1+Math.abs(VP[i]));const moved=far_>1e-4;Object.assign(S,{hours:world.hours,cover:world.cover,overcast:world.overcast,eye:camera.eye});
        for(let pass=jump?4:1;pass>0;pass--){
          const inside=camera.eye[1]>world.base-60&&camera.eye[1]<world.top,k=S.turn&3,off=[[0,0],[1,1],[1,0],[0,1]][k],W=made.w*2,H=made.h*2;
          gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
          fire(march,made.fresh,off);
          gl.bindFramebuffer(gl.FRAMEBUFFER,made.next.framebuffer);if(tune.clouds<1)gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.COLOR_ATTACHMENT0]);gl.viewport(0,0,W,H);keep.use();gl.uniform1f(keep.at.uDepth,0);gl.uniform4f(keep.at.uGrid,1/W,1/H,...off);gl.uniformMatrix4fv(keep.at.uBefore,false,before);
          S.seen=S.valid?S.seen+1:0;gl.uniform4f(keep.at.uKeep,S.valid?1:0,moved?inside?.9:.6:0,Math.max(moved?inside?.12:.17:.12,1/(1+(S.seen>>2))),moved?.03:.012);ctx.bind(U+3,made.fresh.texture);ctx.bind(U+4,made.old.texture);ctx.fullscreen();
          ctx.bind(U+3,null);ctx.bind(U+4,null);[made.old,made.next]=[made.next,made.old];before.set(VP);drawn.set(VP);S.valid=true;S.turn=(S.turn+1)&1023;
        }
      },
      draw(pass,view,world){
        const flying=high(world)&&view.name==="main";
        if(pass==="sky"){const c={texture:cloud.texture,on:S.valid&&!flying,packed,matrix:cloud.matrix};back.draw(ice,light_,world,c);if(view.name!=="mirror")stars.draw(world,c);}
        else if(flying){over.use();gl.uniform1f(over.at.uDepth,0);gl.uniform1f(over.at.uEncode,packed?1:0);ctx.bind(U+2,cloud.texture);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);ctx.fullscreen();}
      },
      /** For notes on cost, not for the page: texture reads of one marching pass at the last viewpoint. Call it between pictures. */
      probe(){
        const {made}=S,p=ctx.program({fs:MARCH,samplers,defines:{...defines,COUNT:1}}),t=ctx.target({width:made.w,height:made.h}),d=new Uint8Array(made.w*made.h*4);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);fire(p,t,[0,0]);gl.readPixels(0,0,made.w,made.h,gl.RGBA,gl.UNSIGNED_BYTE,d);gl.bindFramebuffer(gl.FRAMEBUFFER,null);t.dispose();ctx.drop(p.program);
        let sum=0,most=0,cloudy=0;for(let i=0;i<d.length;i+=4){const n=d[i]+256*d[i+1];sum+=n;most=Math.max(most,n);if(n>20)cloudy++;}return {marched:made.w*made.h,mean:+(sum*4/d.length).toFixed(1),most,million:+(sum/1e6).toFixed(2),cloudy:+(cloudy*4/d.length).toFixed(2)};
      },
      get bytes(){return ctx.bytes;},dispose(){ctx.dispose();}
    };
  }
};
