// SPDX-License-Identifier: GPL-2.0-only
// WebGL 2 helpers that remember what they made: bytes per sample, everything freed by dispose(), draw calls and triangles counted.
import {UNITS,FIRST_FREE_UNIT,commonGLSL,forStage,FULLSCREEN_VS} from "./glsl.mjs";
import {SKY} from "./sky-table.mjs";
export const COMMON=commonGLSL({skyW:SKY.w,skyH:SKY.h,skyD:SKY.d});
const FORMATS={ // internal, format, type, bytes per texel
  r8:["R8","RED","UNSIGNED_BYTE",1],rg8:["RG8","RG","UNSIGNED_BYTE",2],rgba8:["RGBA8","RGBA","UNSIGNED_BYTE",4],srgb8:["SRGB8_ALPHA8","RGBA","UNSIGNED_BYTE",4],
  r16f:["R16F","RED","HALF_FLOAT",2],rg16f:["RG16F","RG","HALF_FLOAT",4],rgba16f:["RGBA16F","RGBA","HALF_FLOAT",8],r11g11b10f:["R11F_G11F_B10F","RGB","UNSIGNED_INT_10F_11F_11F_REV",4],
  r32f:["R32F","RED","FLOAT",4],rgba32f:["RGBA32F","RGBA","FLOAT",16],r16ui:["R16UI","RED_INTEGER","UNSIGNED_SHORT",2],depth:["DEPTH_COMPONENT24","DEPTH_COMPONENT","UNSIGNED_INT",4]
};
export const counters={calls:0,triangles:0,points:0,uploads:0,uploadBytes:0,reset(){this.calls=this.triangles=this.points=this.uploads=this.uploadBytes=0;}};
/** Counts every draw of this context, whoever makes it. */
export function count(gl){
  const add=(mode,n,times)=>{counters.calls++;if(mode===gl.TRIANGLES)counters.triangles+=n/3*times;else if(mode===gl.TRIANGLE_STRIP||mode===gl.TRIANGLE_FAN)counters.triangles+=(n-2)*times;else counters.points+=n*times;};
  const {drawArrays:a,drawElements:e,drawArraysInstanced:ai,drawElementsInstanced:ei,drawRangeElements:r}=Object.getPrototypeOf(gl);
  gl.drawArrays=(m,f,n)=>{add(m,n,1);a.call(gl,m,f,n);};gl.drawElements=(m,n,t,o)=>{add(m,n,1);e.call(gl,m,n,t,o);};
  gl.drawArraysInstanced=(m,f,n,k)=>{add(m,n,k);ai.call(gl,m,f,n,k);};gl.drawElementsInstanced=(m,n,t,o,k)=>{add(m,n,k);ei.call(gl,m,n,t,o,k);};gl.drawRangeElements=(m,s,t,n,y,o)=>{add(m,n,1);r.call(gl,m,s,t,n,y,o);};
}
/** One tool box per sample. */
export function toolbox(gl,name){
  const made=new Set(),bytes={texture:0,buffer:0};
  const own=(object,free,kind,size=0)=>{const x={object,free,kind,size};made.add(x);if(kind)bytes[kind]+=size;object.__own=x;return object;};
  const drop=object=>{const x=object?.__own;if(!x||!made.delete(x))return;if(x.kind)bytes[x.kind]-=x.size;x.free(object);};
  const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)&&!gl.isContextLost()){const log=gl.getShaderInfoLog(s)||"",line=+(/:(\d+):/.exec(log)||[])[1];throw Error(`${name}: ${log}\n${source.split("\n").slice(Math.max(0,line-3),line+2).map((l,i)=>`${Math.max(0,line-3)+i+1}: ${l}`).join("\n")}`);}return s;};
  /** uniforms: names of plain uniforms (not in the blocks); samplers: {name: unit from ctx.UNIT up}. Returns {use(), at:{name: location}}. */
  function program({vs=FULLSCREEN_VS,fs,defines={},samplers={},attributes={}}){
    const d=Object.entries(defines).map(([k,v])=>`#define ${k} ${v===true?1:v}`).join("\n"),head=`#version 300 es\n${d}\n`,p=gl.createProgram();
    const v=shader(gl.VERTEX_SHADER,head+forStage(COMMON,false)+vs),f=shader(gl.FRAGMENT_SHADER,head+forStage(COMMON,true)+"out vec4 color;\n"+fs);
    gl.attachShader(p,v);gl.attachShader(p,f);for(const [k,i] of Object.entries(attributes))gl.bindAttribLocation(p,i,k);gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(name+": "+gl.getProgramInfoLog(p));gl.deleteShader(v);gl.deleteShader(f);
    own(p,x=>gl.deleteProgram(x));const at={};
    for(const [block,point] of [["World",0],["View",1]]){const i=gl.getUniformBlockIndex(p,block);if(i!==gl.INVALID_INDEX)gl.uniformBlockBinding(p,i,point);}
    gl.useProgram(p);const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;
    for(let i=0;i<n;i++){const u=gl.getActiveUniform(p,i),k=u.name.replace(/\[0\]$/,""),l=gl.getUniformLocation(p,u.name);if(l){at[k]=l;const unit=UNITS[k]??samplers[k];if(unit!==undefined)gl.uniform1i(l,unit);}}
    gl.useProgram(null);return {program:p,at,use(){gl.useProgram(p);}};
  }
  function texture({width,height,depth=0,format="rgba8",data=null,filter="linear",wrap="repeat",mips=false,anisotropy=1}){
    const [i,f,t,size]=FORMATS[format],target=depth?gl.TEXTURE_3D:gl.TEXTURE_2D,x=gl.createTexture(),levels=mips?Math.floor(Math.log2(Math.max(width,height)))+1:1,W=wrap==="repeat"?gl.REPEAT:wrap==="mirror"?gl.MIRRORED_REPEAT:gl.CLAMP_TO_EDGE,L=filter==="linear";
    gl.activeTexture(gl.TEXTURE0+FIRST_FREE_UNIT);gl.bindTexture(target,x);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    if(depth){gl.texStorage3D(target,levels,gl[i],width,height,depth);if(data)gl.texSubImage3D(target,0,0,0,0,width,height,depth,gl[f],gl[t],data);gl.texParameteri(target,gl.TEXTURE_WRAP_R,W);}
    else{gl.texStorage2D(target,levels,gl[i],width,height);if(data)gl.texSubImage2D(target,0,0,0,width,height,gl[f],gl[t],data);}
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,W);gl.texParameteri(target,gl.TEXTURE_WRAP_T,W);gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,L?gl.LINEAR:gl.NEAREST);gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:L?gl.LINEAR:gl.NEAREST);
    if(anisotropy>1){const e=gl.getExtension("EXT_texture_filter_anisotropic");if(e)gl.texParameterf(target,e.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(anisotropy,gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));}
    if(mips&&data)gl.generateMipmap(target);gl.bindTexture(target,null);
    return own(x,o=>gl.deleteTexture(o),"texture",Math.round(width*height*Math.max(1,depth)*size*(mips?4/3:1)));
  }
  function buffer(data,{target="ARRAY_BUFFER",usage="STATIC_DRAW"}={}){const b=gl.createBuffer(),n=typeof data==="number"?data:data.byteLength;gl.bindVertexArray(null);gl.bindBuffer(gl[target],b);gl.bufferData(gl[target],data,gl[usage]);gl.bindBuffer(gl[target],null);return own(b,o=>gl.deleteBuffer(o),"buffer",n);}
  /** Replace part of a buffer made with usage DYNAMIC_DRAW. */
  function update(b,data,offset=0){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferSubData(gl.ARRAY_BUFFER,offset,data);gl.bindBuffer(gl.ARRAY_BUFFER,null);counters.uploads++;counters.uploadBytes+=data.byteLength;}
  /** attributes: [{at, buffer, size, type="FLOAT", normalized, stride, offset, divisor, integer}]; index: a buffer. */
  function vao(attributes,index=null){
    const v=gl.createVertexArray();gl.bindVertexArray(v);
    for(const {at,buffer:b,size,type="FLOAT",normalized=false,stride=0,offset=0,divisor=0,integer=false} of attributes){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(at);if(integer)gl.vertexAttribIPointer(at,size,gl[type],stride,offset);else gl.vertexAttribPointer(at,size,gl[type],normalized,stride,offset);if(divisor)gl.vertexAttribDivisor(at,divisor);}
    if(index)gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,index);gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);return own(v,o=>gl.deleteVertexArray(o));
  }
  /** Off-screen picture: {framebuffer, texture, depth, width, height}. depth: false, true, or "texture" to read it later. */
  function target({width,height,format="rgba8",depth=false,filter="linear"}){
    const t=texture({width,height,format,filter,wrap:"clamp"}),f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);let d=null;
    if(depth==="texture"){d=texture({width,height,format:"depth",filter:"nearest",wrap:"clamp"});gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,d,0);}
    else if(depth){d=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);own(d,o=>gl.deleteRenderbuffer(o),"texture",width*height*4);}
    const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);own(f,o=>gl.deleteFramebuffer(o));
    if(!ok&&!gl.isContextLost())throw Error(name+": this GPU cannot draw into "+format);
    return {framebuffer:f,texture:t,depth:d,width,height,dispose(){drop(f);drop(t);if(d)drop(d);}};
  }
  return {gl,name,program,texture,buffer,update,vao,target,own,drop,bytes,UNIT:FIRST_FREE_UNIT,
    bind(unit,x,kind="TEXTURE_2D"){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl[kind],x);},
    /** One triangle over the whole picture. */
    fullscreen(){gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);},
    get left(){return made.size;},dispose(){for(const x of [...made])drop(x.object);}};
}
