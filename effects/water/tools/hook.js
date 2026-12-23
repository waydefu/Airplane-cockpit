// Injected before the page: counts, for every draw of one picture, shaded pixels (with the helpers of 2x2 blocks), overdraw and texture reads.
// Every fragment shader gets a second output meaning, switched by uniform uCM. Depth of main/small/mirror is kept a second time in our own targets.
(()=>{
const P=WebGL2RenderingContext.prototype,O={};for(const k of Object.getOwnPropertyNames(P)){const d=Object.getOwnPropertyDescriptor(P,k);if(typeof d.value==='function')O[k]=d.value;}
const S=window.CNT={on:false,rows:[],src:new Map(),frag:new Map(),passes:[],note:null,heat:null,dump:[]};
let gl=null;
P.shaderSource=function(s,src){
  S.src.set(s,src);
  if(/out vec4 color;/.test(src)){
    const names=['texture','textureLod','texelFetch'],sam=['sampler2D','sampler3D','sampler2DShadow','isampler2D'];let f='float RD=0.;\n';
    f+=`vec4 RD_texture(highp sampler2D s,vec2 p){RD+=1.;return texture(s,p);}vec4 RD_textureLod(highp sampler2D s,vec2 p,float l){RD+=1.;return textureLod(s,p,l);}vec4 RD_textureLod(highp sampler3D s,vec3 p,float l){RD+=1.;return textureLod(s,p,l);}
float RD_textureLod(highp sampler2DShadow s,vec3 p,float l){RD+=1.;return textureLod(s,p,l);}vec4 RD_texelFetch(highp sampler2D s,ivec2 p,int l){RD+=1.;return texelFetch(s,p,l);}\n`;
    let body=src;const isPoint=/gl_PointCoord/.test(src);
    // reads
    const i=body.indexOf('precision highp sampler3D;')+'precision highp sampler3D;'.length;let head=body.slice(0,i),rest=body.slice(i).replace(/\b(texture|textureLod|texelFetch)\(/g,'RD_$1(');
    const bary=/in highp vec3 vWall;flat in highp vec3 vN;flat in highp vec4 vLuck/.test(src); // houses
    f+='uniform highp float uCM;'+(bary?'in highp vec2 vBC;':'');
    // share of the 2x2 block: how many of its four pixels does this primitive cover
    const w=isPoint?`vec2 bx=dFdx(gl_PointCoord),by=dFdy(gl_PointCoord),sg=1.-2.*mod(floor(gl_FragCoord.xy),2.);float n=0.;for(int a=0;a<2;a++)for(int b=0;b<2;b++){vec2 q=gl_PointCoord+bx*sg.x*float(a)+by*sg.y*float(b);n+=step(0.,min(min(q.x,q.y),min(1.-q.x,1.-q.y)));}W=4./max(n,1.);`
      :bary?`vec2 bx=dFdx(vBC),by=dFdy(vBC),sg=1.-2.*mod(floor(gl_FragCoord.xy),2.);float n=0.;for(int a=0;a<2;a++)for(int b=0;b<2;b++){vec2 q=vBC+bx*sg.x*float(a)+by*sg.y*float(b);n+=step(-1e-4,min(min(q.x,q.y),1.-q.x-q.y));}W=4./max(n,1.);`:'W=1.;';
    rest=rest.replace('out vec4 color;','out vec4 realColor;vec4 color;bool gone=false;').replace(/\bdiscard\b/g,'{gone=true;if(uCM<.5)discard;}').replace(/void main\(\)\{/,'void main_(){');
    rest=rest.replace(/if\(gl_FragDepth\)/g,'');
    src=head+f+rest+`\nvoid main(){float W=1.;${w}main_();if(uCM<.5)realColor=color;else realColor=vec4(1.,W,min(RD,1000.),gone?1.:0.);}`;
    if(isPoint||bary)src=src;
    S.frag.set(s,{point:isPoint,bary,depth:/gl_FragDepth/.test(src),discard:/\bdiscard\b/.test(S.src.get(s))});
  }else if(/flat out highp vec3 vN;flat out highp vec4 vLuck/.test(src)&&!/#define SHADE/.test(src)){
    src=src.replace('out highp vec3 vP;out highp vec3 vWall;','out highp vec2 vBC;out highp vec3 vP;out highp vec3 vWall;').replace(/void main\(\)\{\s*highp vec2 xz=at\*\.5;/,m=>m+'int bc=gl_VertexID%3;vBC=vec2(bc==1?1.:0.,bc==2?1.:0.);');
  }
  O.shaderSource.call(this,s,src);
};
P.attachShader=function(p,s){(p.__s||=[]).push(s);O.attachShader.call(this,p,s);};
let cur=null,depthMask=true,dt=false,blend=false,bf=[1,0,1,0],be=0x8006,prog=null,vp=[0,0,0,0],drawFb=null,lastPass=null,poly=false,cullF=false,clearC=[0,0,0,0];
P.useProgram=function(p){prog=p;O.useProgram.call(this,p);};
P.depthMask=function(x){depthMask=x;O.depthMask.call(this,x);};
P.enable=function(x){if(x===this.DEPTH_TEST)dt=true;if(x===this.BLEND)blend=true;O.enable.call(this,x);};
P.disable=function(x){if(x===this.DEPTH_TEST)dt=false;if(x===this.BLEND)blend=false;O.disable.call(this,x);};
P.blendFunc=function(a,b){bf=[a,b,a,b];O.blendFunc.call(this,a,b);};
P.blendEquation=function(a){be=a;O.blendEquation.call(this,a);};
P.viewport=function(...a){vp=a;O.viewport.apply(this,a);};
P.bindFramebuffer=function(t,f){O.bindFramebuffer.call(this,t,f);if(t===this.FRAMEBUFFER||t===this.DRAW_FRAMEBUFFER){if(S.on)S.passes.push({fb:id(f),ops:[]});drawFb=f;}};
let ids=0;const id=f=>f===null?'canvas':(f.__id||='fb'+(++ids));
const pass=()=>S.passes.at(-1);
P.clear=function(m){if(S.on)pass()?.ops.push('clear '+(m&0x4000?'C':'')+(m&0x100?'D':''));O.clear.call(this,m);if(S.on&&m&0x100){const t=mine(this);O.bindFramebuffer.call(this,this.FRAMEBUFFER,t.f);O.clear.call(this,0x100);O.bindFramebuffer.call(this,this.FRAMEBUFFER,drawFb);}};
P.invalidateFramebuffer=function(t,a){if(S.on)pass()?.ops.push('invalidate '+a.map(x=>x===0x8D00?'D':'C').join());O.invalidateFramebuffer.call(this,t,a);};
P.blitFramebuffer=function(...a){if(S.on)pass()?.ops.push('blit '+(a[2]-a[0])+'x'+(a[3]-a[1])+(a[8]&0x100?'+D':''));O.blitFramebuffer.apply(this,a);};
P.bufferSubData=function(t,o,d,...r){if(S.on)S.uploads.push([t===this.UNIFORM_BUFFER?'ubo':'vbo',r.length&&r[1]?r[1]*d.BYTES_PER_ELEMENT:d.byteLength]);O.bufferSubData.call(this,t,o,d,...r);};
const own=new Map();
function mine(gl){const w=vp[2],h=vp[3],k=id(drawFb)+w+'x'+h;let t=own.get(k);if(!t){const f=gl.createFramebuffer(),x=gl.createTexture(),d=gl.createRenderbuffer();const unit=gl.getParameter(gl.ACTIVE_TEXTURE);O.activeTexture.call(gl,gl.TEXTURE0+15);
  O.bindTexture.call(gl,gl.TEXTURE_2D,x);O.texStorage2D.call(gl,gl.TEXTURE_2D,1,gl.RGBA32F,w,h);O.bindRenderbuffer.call(gl,gl.RENDERBUFFER,d);O.renderbufferStorage.call(gl,gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);
  O.bindFramebuffer.call(gl,gl.FRAMEBUFFER,f);O.framebufferTexture2D.call(gl,gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x,0);O.framebufferRenderbuffer.call(gl,gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,d);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)console.error('count target '+w+'x'+h);O.bindTexture.call(gl,gl.TEXTURE_2D,null);O.activeTexture.call(gl,unit);O.bindFramebuffer.call(gl,gl.FRAMEBUFFER,drawFb);t={f,w,h,buf:new Float32Array(w*h*4),sum:new Float32Array(w*h),inv:new Float32Array(w*h),reads:new Float32Array(w*h),d};own.set(k,t);}return t;}
S.own=own;
const modeName={0:'pts',4:'tri',5:'strip'};
function wrap(name,vertsOf,modeAt){const real=O[name];P[name]=function(...a){
  real.apply(this,a);if(!S.on)return;const gl=this,info=S.frag.get(prog.__s?.find(s=>S.frag.has(s)))||{},cm=O.getUniformLocation.call(gl,prog,'uCM'),t=mine(gl);
  const [verts,prims]=vertsOf(a);pass()?.ops.push('d');
  O.bindFramebuffer.call(gl,gl.FRAMEBUFFER,t.f);
  // 1: count, all that reach the shader
  O.clearColor.call(gl,0,0,0,0);O.clear.call(gl,gl.COLOR_BUFFER_BIT);O.enable.call(gl,gl.BLEND);O.blendFunc.call(gl,gl.ONE,gl.ONE);O.blendEquation.call(gl,gl.FUNC_ADD);const one=depthMask&&dt&&!info.discard&&!info.depth;O.depthMask.call(gl,one);if(info.depth)O.disable.call(gl,gl.DEPTH_TEST);
  if(cm)O.uniform1f.call(gl,cm,1);real.apply(gl,a);
  O.readPixels.call(gl,0,0,t.w,t.h,gl.RGBA,gl.FLOAT,t.buf);let c=0,i4=0,r=0,g=0,cov=0,most=0;const b=t.buf,n=t.w*t.h;for(let i=0,j=0;j<n;i+=4,j++){const x=b[i];if(x){cov++;c+=x;i4+=b[i+1];r+=b[i+2];g+=b[i+3];if(x>most)most=x;t.sum[j]+=x;t.reads[j]+=b[i+2];}}
  // depth seen by later draws
  if(cm)O.uniform1f.call(gl,cm,0);if(info.depth&&dt)O.enable.call(gl,gl.DEPTH_TEST);
  if(depthMask&&dt&&!one){O.depthMask.call(gl,true);O.colorMask.call(gl,false,false,false,false);O.disable.call(gl,gl.BLEND);real.apply(gl,a);O.colorMask.call(gl,true,true,true,true);}
  O.depthMask.call(gl,depthMask);if(blend)O.enable.call(gl,gl.BLEND);else O.disable.call(gl,gl.BLEND);O.blendFunc.call(gl,bf[0],bf[1]);O.blendEquation.call(gl,be);O.bindFramebuffer.call(gl,gl.FRAMEBUFFER,drawFb);
  S.rows.push({fb:id(drawFb),size:t.w+'x'+t.h,prog:tag(prog),verts,prims,mode:a[modeAt],frag:c,inv:Math.round(i4),cover:cov,reads:Math.round(r),gone:g,most,discard:info.discard,fdepth:info.depth,blend,dw:depthMask&&dt});
};}
const MARKS=[['glass new','uDashes,uWater'],['running new','flat in vec4 vL;'],['line','uRidge;uniform vec4 uArc;void main(){float n='],['fill','uSeed'],['mask','smoothstep(-.06,.02,d.y)'],['copy','color=vec4(texture(uOutside,vUv).rgb,1.)'],['shrink','textureSize(uPicture'],['short veil','in highp vec3 vA'],['ghost','ghostAt(uSheetO'],['cockpit','vEdge'],['glass','insideGlow'],['ground-apron','standOf(vec2 xz)'],['things','vKind==1||vKind==8'],['veil','uStreaks'],['streak+splash','flat in vec4 vTint'],['points','vCore'],['running-drops','flat in vec2 vL'],['trail','vLong'],['blade','vPart'],['flat','uAdd'],['wipe','in float vR'],['house','flat in highp vec4 vLuck'],['tower','uTone'],['land','airport(vec2'],['road','vMore'],['tree','leaf'],['car','vLook'],['lamp/beam','vSoft'],['march','towardsLight'],['keep','uBefore'],['cloud-over','gl_FragDepth='],['backdrop','iceCloud('],['stars','vSharp'],['bolt','vBright'],['sheet','structure'],['base-sky','noise2(q*2.4+7.)'],['base-ground','joint=abs(fract(q/7.5)']];
function tag(p){if(p.__tag)return p.__tag;const s=S.src.get(p.__s.find(s=>S.frag.has(s)))||'';const m=MARKS.find(([,k])=>s.includes(k));return p.__tag=(m?m[0]:'? '+s.slice(-120));}
S.tag=tag;
const prims=(m,n,k=1)=>[n*k,(m===4?n/3:m===5?n-2:m===0?n:n)*k];
wrap('drawArrays',a=>prims(a[0],a[2]),0);wrap('drawElements',a=>prims(a[0],a[1]),0);wrap('drawArraysInstanced',a=>prims(a[0],a[2],a[3]),0);wrap('drawElementsInstanced',a=>prims(a[0],a[1],a[4]),0);
S.start=()=>{S.rows=[];S.passes=[{fb:'(before)',ops:[]}];S.uploads=[];for(const t of own.values()){t.sum.fill(0);t.reads.fill(0);}S.on=true;};
S.stop=()=>{S.on=false;const o={rows:S.rows,passes:S.passes.map(p=>({fb:p.fb,ops:p.ops.join(' ').replace(/(d )+d?|d$/g,m=>m.trim().split(' ').length+'draws ')})),uploads:S.uploads,over:[]};for(const [k,t] of own){let s=0,c=0,m=0;for(const x of t.sum){s+=x;if(x)c++;if(x>m)m=x;}o.over.push([k,s,c,t.w*t.h,m]);}return o;};
S.sources=()=>[...S.src].map(([s,x])=>x);
})();
