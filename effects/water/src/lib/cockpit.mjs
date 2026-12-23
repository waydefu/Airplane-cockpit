// SPDX-License-Identifier: GPL-2.0-only
// A plain shell with the six real window openings, drawn first and nearest like the cockpit in viewer.mjs, so that whatever it covers
// is rejected before shading. load true: about as many triangles as the real flight deck (313,000 against 320,537) and a handful of
// texture reads for every pixel, 39 draw calls, and pictures of 139.8 MB (the present cockpit, scene and screens: 80.5 + 48.6 + 9.7).
// That is a stand-in for its cost, not the flight deck.
import {EYE,SHELL,SHELL_INDEX,HOLES} from "./shell-data.mjs";
const RAD=Math.PI/180;
export function shellMesh(levels){
  const at=[...SHELL],edge=[];let index=[...SHELL_INDEX];
  const far=(x,y)=>{let best=1e9;for(const h of HOLES)for(let i=0,n=h.length/2;i<n;i++){const k=(i+1)%n,ax=h[i*2],ay=h[i*2+1],bx=h[k*2]-ax,by=h[k*2+1]-ay,t=Math.max(0,Math.min(1,((x-ax)*bx+(y-ay)*by)/(bx*bx+by*by||1))),dx=x-ax-bx*t,dy=y-ay-by*t,d=dx*dx+dy*dy;if(d<best)best=d;}return Math.min(1,Math.sqrt(best)/12);};
  for(let i=0;i<at.length/2;i++)edge.push(far(at[i*2],at[i*2+1]));
  for(let l=0;l<levels;l++){
    const seen=new Map(),next=new Array(index.length*4);let n=0;const N=at.length/2+index.length;
    const mid=(a,b)=>{const k=a<b?a*N+b:b*N+a;let m=seen.get(k);if(m===undefined){m=at.length/2;const x=(at[a*2]+at[b*2])/2,y=(at[a*2+1]+at[b*2+1])/2;at.push(x,y);edge.push(l<3?far(x,y):(edge[a]+edge[b])/2);seen.set(k,m);}return m;};
    for(let i=0;i<index.length;i+=3){const a=index[i],b=index[i+1],c=index[i+2],p=mid(a,b),q=mid(b,c),r=mid(c,a);for(const v of [a,p,r,p,b,q,r,q,c,p,q,r])next[n++]=v;}
    index=next;
  }
  const n=at.length/2,data=new Int16Array(n*4);
  for(let i=0;i<n;i++){const a=at[i*2]*RAD,e=at[i*2+1]*RAD,c=Math.cos(e);data[i*4]=-Math.cos(a)*c*32767;data[i*4+1]=Math.sin(e)*32767;data[i*4+2]=-Math.sin(a)*c*32767;data[i*4+3]=edge[i]*32767;}
  return {data,index:new Uint32Array(index)};
}
const VS=/*glsl*/`in vec4 at;out vec3 vAt;out float vEdge;void main(){vAt=at.xyz;vEdge=at.w;gl_Position=uInner*vec4(vec3(${EYE.map(x=>x.toFixed(4)).join(",")})+at.xyz*1.15,1.);}`;
const FS=/*glsl*/`in vec3 vAt;in float vEdge;
#ifdef LOAD
uniform sampler2D uSkin[6];
#endif
void main(){
  vec3 n=-normalize(vAt);float rim=smoothstep(.0,.10,vEdge);
  vec3 c=mix(vec3(.018),mix(vec3(.30,.35,.40),vec3(.10,.105,.11),fall(-.10,-.30,vAt.y)),rim);float gloss=.1;
  #ifdef LOAD
  vec2 uv=vec2(atan(vAt.z,-vAt.x),vAt.y)*3.;vec4 a=texture(uSkin[0],uv*.13),b=texture(uSkin[1],uv*.31),d=texture(uSkin[2],uv*.9),e=texture(uSkin[3],uv.yx*.7),f=texture(uSkin[4],uv.yx*.17),g=texture(uSkin[5],uv*1.4);
  c*=.94+.04*(a.r+b.g+d.b);n=normalize(n+.05*vec3(d.r-.5,e.g-.5,f.b-.5));gloss*=.8+.4*g.r;
  #endif
  // Light comes in through the windows ahead: brighter near them.
  vec3 into=vec3(-.6,.45,.2);float day=.25+.75*max(dot(n,normalize(into)),0.);
  vec3 h=normalize(normalize(into)+n),l=(uAmbient.rgb*.8+uSunColor.rgb*.08)*day+uFlash.w*.05+vec3(.006,.0055,.005)*uLamps.x;
  float s=pow(max(dot(h,n),0.),24.);color=vec4(toScreen(c*l+uAmbient.rgb*(s*gloss*.25)),1.);
}`;
// What a drop on the glass would show from behind the panels, roughly: sky above, dark ground with the glow of the town below. It must be as
// bright as the view next to it, or drops along the window frames turn into pale patches (seen in the thunderstorm at night). Worked out at
// the corners of the mesh: nobody sees it directly, so a pixel should cost next to nothing.
const MASK_VS=/*glsl*/`in vec3 at;out vec3 vSeen;void main(){vec4 q=uInner*vec4(vec3(${EYE.map(x=>x.toFixed(4)).join(",")})+at*1.15,1.);gl_Position=q;
  vec3 d=normalize(uAhead.xyz*q.w+uRight.xyz*(q.x*uRight.w)+uUp.xyz*(q.y*uUp.w)),s=skyAt(vec3(d.x,max(d.y,.01),d.z)),up=mix(s,uAmbient.rgb*.28+uGlow.rgb*vec3(.38,.35,.33),smoothstep(.6,1.,uCloud.x)*smoothstep(.05,.35,d.y)*fall(uCloud.z,uCloud.y,uEye.y));
  vec3 down=mix((uAmbient.rgb*.10+uGlow.rgb*.35+vec3(1.,.8,.55)*(.008*uLamps.x))*mix(.35,1.,clamp(uEye.y*.01,0.,1.)),s,1.-exp(uHaze.g*min(uEye.y,3000.)/min(d.y,-.02)));
  vec4 rain=rainLayer();vSeen=mix(toScreen(mix(down,up,smoothstep(-.06,.02,d.y))),rain.rgb,rain.w);}`;
const MASK_FS=/*glsl*/`in vec3 vSeen;void main(){color=vec4(vSeen,1.);}`;
/**
 * Covers what the panels hide in the separate picture of the outside, so that it is not painted for nothing. A few thousand triangles; all that
 * touch a window opening are left out, so the hole is a little larger than the real one and nothing black can show at its rim.
 */
export function createMask(ctx){
  const gl=ctx.gl,{data,index}=shellMesh(3),keep=[];for(let i=0;i<index.length;i+=3)if([0,1,2].every(k=>data[index[i+k]*4+3]>0))keep.push(index[i],index[i+1],index[i+2]);
  const p=ctx.program({vs:MASK_VS,fs:MASK_FS,attributes:{at:0}}),v=ctx.vao([{at:0,buffer:ctx.buffer(data),size:3,type:"SHORT",normalized:true,stride:8}],ctx.buffer(new Uint32Array(keep),{target:"ELEMENT_ARRAY_BUFFER"}));
  return {triangles:keep.length/3,draw(){p.use();gl.disable(gl.CULL_FACE);gl.bindVertexArray(v);gl.drawElements(gl.TRIANGLES,keep.length,gl.UNSIGNED_INT,0);},dispose:()=>ctx.dispose()};
}
export function createCockpit(ctx,{load=true}={}){
  const gl=ctx.gl,{data,index}=shellMesh(load?5:2),U=ctx.UNIT,p=ctx.program({vs:VS,fs:FS,defines:load?{LOAD:1}:{},attributes:{at:0}});
  const v=ctx.vao([{at:0,buffer:ctx.buffer(data),size:4,type:"SHORT",normalized:true}],ctx.buffer(index,{target:"ELEMENT_ARRAY_BUFFER"})),skins=[],parts=load?39:1,step=Math.ceil(index.length/3/parts)*3;
  if(load){
    const S=2048,noise=new Uint8Array(S*S*4),w=new Uint32Array(noise.buffer);let q=1;for(let i=0;i<w.length;i++){q^=q<<13;q^=q>>>17;q^=q<<5;w[i]=q;}
    for(let i=0;i<6;i++){w[i]=i;skins.push(ctx.texture({width:S,height:S,data:noise,mips:true,anisotropy:4}));}
    ctx.texture({width:1024,height:1024,data:noise.subarray(0,1<<22),mips:true}); // only fills memory
    p.use();gl.uniform1iv(p.at.uSkin,[0,1,2,3,4,5].map(i=>U+i));
  }
  return {draw(){p.use();gl.disable(gl.CULL_FACE);skins.forEach((t,i)=>ctx.bind(U+i,t));gl.bindVertexArray(v);for(let i=0;i<index.length;i+=step)gl.drawElements(gl.TRIANGLES,Math.min(step,index.length-i),gl.UNSIGNED_INT,i*4);},get bytes(){return ctx.bytes;},dispose:()=>ctx.dispose()};
}
