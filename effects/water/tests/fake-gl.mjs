// SPDX-License-Identifier: GPL-2.0-only
// A WebGL 2 that only pretends: counts what is alive and keeps the shader texts.
export function fake(){
  const alive={},sources=new Set();let draws=0;
  const make=k=>()=>{alive[k]=(alive[k]||0)+1;return {k};},kill=k=>o=>{if(o)alive[k]--;};
  const own={getParameter:k=>k==='MAX_SAMPLES'?4:16,getExtension:()=>null,isContextLost:()=>false,getShaderParameter:()=>true,getProgramParameter:(p,k)=>k==='ACTIVE_UNIFORMS'?0:true,getShaderInfoLog:()=>'',checkFramebufferStatus:()=>'FRAMEBUFFER_COMPLETE',getUniformBlockIndex:()=>0,getError:()=>0,
    shaderSource:(s,t)=>{s.text=t;},attachShader:(p,s)=>{(p.shaders||=[]).push(s.text);if(p.shaders.length===2)sources.add(p.shaders.join('\u0000'));},readPixels(...a){const d=a.at(-1);if(d.length>5)d[5]=9;},createShader:()=>({})};
  for(const k of ['Texture','Buffer','Framebuffer','Renderbuffer','VertexArray','Program']){own['create'+k]=make(k);own['delete'+k]=kill(k);}
  const proto=new Proxy({},{get:(_,k)=>/^draw/.test(k)?()=>{draws++;}:undefined});
  const gl=new Proxy(own,{get:(o,k)=>k in o?o[k]:typeof k==='string'&&/^[A-Z][A-Z0-9_]*$/.test(k)?k:typeof k==='string'?()=>{}:undefined,getPrototypeOf:()=>proto});
  return {gl,alive,sources,get draws(){return draws;}};
}
