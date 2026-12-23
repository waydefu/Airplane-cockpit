// SPDX-License-Identifier: GPL-2.0-only
// Backdrop (air, sun, moon, ice cloud, closed sheet), stars and baked noise, used by both sky samples.
import {RAY} from "../lib/glsl.mjs";
import {sunColour} from "../lib/sky-table.mjs";
import {NOISE_FS,CIRRUS_FS} from "./clouds.glsl.mjs";
import {STARS} from "./stars-data.mjs";
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
/** While a sample is being made the frame has not bound its uniform blocks yet; drawing without any is an error. Returns the undo. */
export function standInBlocks(ctx){const gl=ctx.gl,b=ctx.buffer(4096,{target:"UNIFORM_BUFFER"});gl.bindBufferBase(gl.UNIFORM_BUFFER,0,b);gl.bindBufferBase(gl.UNIFORM_BUFFER,1,b);return ()=>ctx.drop(b);}
/** Draws a repeating picture on the GPU once. A 3D one falls back to an even grey (plain round clouds) if its slices cannot be drawn into. */
export async function bakeShape(ctx,size){
  const gl=ctx.gl,f=gl.createFramebuffer();
  try{
    const t=ctx.texture({width:size,height:size,depth:size,format:"rg8",mips:true}),p=ctx.program({fs:NOISE_FS});let ok=true;
    for(let z=0;z<size&&ok;z++){
      if(z%8===0&&z)await ctx.wait();
      gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t,0,z);
      if(z===0)ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;if(!ok)break;
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.viewport(0,0,size,size);p.use();gl.uniform1f(p.at.uSlice,(z+.5)/size);gl.uniform1f(p.at.uDepth,0);ctx.fullscreen();
    }
    ctx.drop(p.program);if(ok){ctx.bind(ctx.UNIT,t,"TEXTURE_3D");gl.generateMipmap(gl.TEXTURE_3D);return t;}
    ctx.drop(t);return ctx.texture({width:1,height:1,depth:1,format:"rg8",data:new Uint8Array([158,140])});
  }finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(f);}
}
export function bakeCirrus(ctx){
  const gl=ctx.gl,S=512,t=ctx.texture({width:S,height:S,format:"rgba8",mips:true,anisotropy:4}),f=gl.createFramebuffer(),p=ctx.program({fs:CIRRUS_FS});
  gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.viewport(0,0,S,S);p.use();gl.uniform1f(p.at.uDepth,0);ctx.fullscreen();
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(f);ctx.drop(p.program);ctx.bind(ctx.UNIT,t);gl.generateMipmap(gl.TEXTURE_2D);return t;
}
/** Sun or moon as the clouds see it: higher up the sun sets later. */
export function keyLight(w){
  const e=w.sunElevation,k=w.exposure*(1-smooth(.1,.9,w.overcast))/Math.PI,high=sunColour(e,9500).map(c=>c*w.exposure/Math.PI),day=e>-3;
  // A low sun: haze below the clouds is left out by the height, the disc is then partly under the horizon of the cloud.
  const low=sunColour(e,w.base+500),even=low[0]*.3+low[1]*.55+low[2]*.15,wash=.40*(1-smooth(2,12,e)); // light scattered on the way makes the deepest reds paler
  return day?{color:low.map((c,i)=>(c*(1-wash)+even*[1.25,.95,1.05][i]*wash)*k),dir:w.sun,sun:1,high}:{color:w.moonColor.map(c=>c*.62),dir:w.moon,sun:0,high:high.map((c,i)=>c+w.moonColor[i])};
}
export function setLight(gl,p,k){gl.uniform4f(p.at.uKey,...k.color,k.sun);gl.uniform3f(p.at.uKeyDir,...k.dir);}

// Plains of the moon: selenographic longitude, latitude, radius in degrees, darkness. Rounded facts, drawn as soft spots.
const SEAS=[[-16,33,17,1],[18,28,11,1],[31,9,13,1],[59,17,7,1],[51,-8,10,.8],[34,-15,6,.8],[-57,18,17,.9],[-50,2,14,.8],[-17,-21,12,.8],[-39,-24,7,.9],[-31,7,11,.8],[4,13,5,.7],[-10,57,7,.5],[14,57,7,.5]];
const sea=SEAS.map(([l,b,r,d])=>{const R=Math.PI/180,x=Math.sin(l*R)*Math.cos(b*R),y=Math.sin(b*R),z=Math.cos(l*R)*Math.cos(b*R);return `s+=${d.toFixed(2)}*smoothstep(${Math.cos(r*1.25*R).toFixed(4)},${Math.cos(r*.7*R).toFixed(4)},dot(n,vec3(${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)})));`;}).join("");
export const BACKDROP=/*glsl*/`
uniform sampler2D uIce;uniform vec4 uHigh; // sunlight at 9.5 km; w: how much ice cloud
float seas(vec3 n){float s=0.;${sea}return min(s,1.);}
/** Light through and from thin ice cloud 8 km up. */
vec3 iceCloud(vec3 c,vec3 d,out float left){
  left=1.;if(d.y<.012||uHigh.w<.01)return c;
  const float R=6371000.;float t=sqrt(R*R*d.y*d.y+2.*R*8000.)-R*d.y;vec2 q=(d.xz*t+uEye.xz-uCloudMove.xy*2.2)*${(1/46000).toFixed(9)};
  q=mat2(.94,.34,-.34,.94)*q;vec4 a=texture(uIce,q),b=texture(uIce,q*2.7+.37);
  float k=(a.r*(.55+.9*b.r)+a.g*b.g*.5)*uHigh.w*smoothstep(.012,.10,d.y),cs=dot(d,uSun.xyz),tau=k*1.15;left=exp(-tau);
  float far=exp(-t*uHaze.y*.10);
  vec3 light=uHigh.rgb*(.42+.10*pow(max(cs,0.),6.)+1.1*pow(max(cs,0.),60.))+uAmbient.rgb*.42+uGlow.rgb*.25;
  return mix(c,mix(c,light,.85*far+.05),1.-left);
}
/** Everything behind the low clouds. */
vec3 backdrop(vec3 d,out float open){
  vec3 c=skyAt(d);float closed=uOvercast.w,cs=dot(d,uSun.xyz),low=smoothstep(-.02,.004,uSun.w);open=1.-closed;
  // pixel size decides how soft the rim of the disc is
  float px=1./uEye.w,ang=acos(clamp(cs,-1.,1.));
  if(cs>.95){float r=ang/.00468,disc=1.-smoothstep(1.-px/.00468,1.+px/.00468,r),limb=.45+.55*sqrt(max(0.,1.-r*r));
    c+=uSunColor.rgb*low*open*(disc*limb*70.+.9*exp(-ang*70.)+.22*exp(-ang*14.));}
  float cm=dot(d,uMoon.xyz);
  if(cm>.9998&&uMoon.y>-.02){
    vec3 pole=vec3(uStarX.z,uStarY.z,uStarZ.z),x=normalize(cross(uMoon.xyz,pole)),y=cross(x,uMoon.xyz);vec2 q=vec2(dot(d,x),dot(d,y))/.00455;float r=length(q),rim=1.-smoothstep(1.-px/.00455,1.+px*.5/.00455,r);
    if(rim>0.){q*=min(1.,.999/max(r,1e-4));float z=sqrt(max(0.,1.-dot(q,q)));vec3 n=x*q.x+y*q.y-uMoon.xyz*z;float lit=smoothstep(-.02,.10,dot(n,uSun.xyz));
      vec3 face=vec3(1.,.965,.89)*(1.-.42*seas(vec3(q,z)))*(.93+.14*noise2(q*19.+7.));
      vec3 seen=exp(-uHaze.rgb*1400./max(uMoon.y,.03)*.55);
      c=mix(c,c*mix(.25,1.,1.-uSunColor.w)+face*seen*(lit*.98+.006)*mix(.16,1.,uSunColor.w),rim*open);}
  }
  float am=acos(clamp(cm,-1.,1.));c+=vec3(.55,.63,.82)*(uMoon.w*open*uSunColor.w*smoothstep(-.02,.06,uMoon.y)*(.045*exp(-am*38.)+.020*exp(-am*7.)));
  // Night air is not black: a thin glow of its own, more of it towards the horizon and blue under the moon.
  c+=(vec3(.0016,.0023,.0044)*(1.+1.2*exp(-d.y*3.))+vec3(.0022,.0036,.0078)*smoothstep(0.,.4,uMoon.y)*uMoon.w)*uSunColor.w*open;
  float left;c=iceCloud(c,d,left);
  if(closed>.02&&d.y>.004){ // the closed sheet is never one even grey: long rolls and darker bellies, fading into the haze
    float t=min(max(uCloud.y,300.)/max(d.y,.02),40000.);vec2 q=(uEye.xz+d.xz*t-uCloudMove.xy)/9000.;
    float n=texture(uIce,q).b*.62+texture(uIce,q*3.3+.21).b*.38,s=exp(-t*uHaze.y*.55);c*=1.+closed*s*(smoothstep(.28,.72,n)*1.0-.52)*(.95+.35*uCloud.w);
    c*=1.+closed*min(uFlash.w,1.)*exp(-t*uHaze.y*.12)*(smoothstep(.30,.70,n)*1.5-.95); // lightning shows the shape of the sheet
  }
  return c;
}`;
/** Lightning is not in the stored picture, which would keep it for many frames: it lights the finished cloud. */
export const FLASH=/*glsl*/`vec3 flashOn(vec4 v,vec3 d){
  float near=max(dot(d,uFlash.xyz),0.),body=dot(v.rgb,vec3(.3,.5,.2))/max(dot(uAmbient.rgb,vec3(.3,.5,.2)),1e-4);near*=near;near*=near;
  return vec3(.62,.72,1.)*uFlash.w*(1.-v.a)*(.06+.70*near*near*near)*clamp(body,.35,1.6);
}`;
/** What the closed sheet and haze leave of it, plus where to look for the marched clouds. define CLOUDS: read them. */
export function createBackdrop(ctx,{clouds}){
  const gl=ctx.gl,p=ctx.program({defines:clouds?{CLOUDS:1}:{},samplers:{uIce:ctx.UNIT+1,uClouds:ctx.UNIT+2},fs:/*glsl*/`in vec2 vUv;${RAY}${BACKDROP}${FLASH}
uniform highp sampler2D uClouds;uniform highp mat4 uMain;uniform vec4 uHow; // x: 1 clouds here, y: 1 stored in 8 bits
#ifdef CLOUDS
vec4 stored(vec2 uv){vec4 v=texture(uClouds,uv);if(uHow.y>.5){v.rgb*=v.rgb;v.rgb/=max(1.002-v.rgb,.002);}return v;}
#endif
void main(){
  vec3 d=rayAt(vUv);float open;vec3 c;
  if(d.y<0.){float h=max(uEye.y,2.)/max(-d.y,1e-4);c=withAir(uAmbient.rgb*.12,uEye.xyz+d*min(h,uKind.y));}
  else c=backdrop(d,open);
  #ifdef CLOUDS
  if(uHow.x>.5){
    vec2 uv=vUv;float seen=1.;
    if(uKind.x>1.5){vec4 q=uMain*vec4(uEye.x+d.x*3000.,-uEye.y+d.y*3000.,uEye.z+d.z*3000.,1.);uv=q.xy/max(q.w,1e-3)*.5+.5;seen=step(0.,q.w)*step(0.,uv.x)*step(uv.x,1.)*step(uv.y,1.);uv.y=max(uv.y,0.);}
    vec4 v=mix(vec4(0,0,0,1),stored(uv),seen);
    v.rgb+=flashOn(v,d);c=c*v.a+v.rgb;
  }
  #endif
  color=vec4(toScreen(c),1.);
}`});
  return {draw(ice,light,world,cloud){
    p.use();gl.uniform1f(p.at.uDepth,1);gl.depthMask(false);ctx.bind(ctx.UNIT+1,ice);
    const amount=(1-world.overcast)*(.30+.55*Math.min(1,world.cover*1.5));gl.uniform4f(p.at.uHigh,...light.high,amount);
    if(clouds){ctx.bind(ctx.UNIT+2,cloud.texture);gl.uniform4f(p.at.uHow,cloud.on?1:0,cloud.packed?1:0,0,0);gl.uniformMatrix4fv(p.at.uMain,false,cloud.matrix);}
    ctx.fullscreen();
  }};
}
/** Real bright stars plus faint made-up ones. Each is a dot whose size and strength follow its magnitude. */
export function createStars(ctx,{faint,clouds}){
  const gl=ctx.gl,real=STARS.length/4,n=real+faint,a=new Float32Array(n*4),R=Math.PI/180;let q=41;const r=()=>(q=q*16807%2147483647)/2147483647;
  for(let i=0;i<real;i++){const [ra,dec,m,t]=STARS.slice(i*4,i*4+4),k=Math.cos(dec*R);a.set([k*Math.cos(ra*R),k*Math.sin(ra*R),Math.sin(dec*R),m+t/100+20],i*4);}
  for(let i=real;i<n;i++){const z=r()*2-1,h=r()*Math.PI*2,k=Math.sqrt(1-z*z);a.set([k*Math.cos(h),k*Math.sin(h),z,24.3+1.9*Math.sqrt(r())],i*4);}
  const v=ctx.vao([{at:0,buffer:ctx.buffer(a),size:4}]),p=ctx.program({attributes:{at:0},defines:clouds?{CLOUDS:1}:{},samplers:{uClouds:ctx.UNIT+2},vs:/*glsl*/`in vec4 at;out vec3 vC;flat out float vSharp;uniform highp sampler2D uClouds;uniform vec4 uHow;
void main(){
  vec3 d=vec3(dot(uStarX.xyz,at.xyz),dot(uStarY.xyz,at.xyz),dot(uStarZ.xyz,at.xyz));float s=at.w-20.,m=floor(s*10.+.0001)/10.,warm=(s-m)*10.;
  gl_Position=uViewProjection*vec4(uEye.xyz+d*1e4,1.);gl_Position.z=gl_Position.w;gl_PointSize=1.;vC=vec3(0);vSharp=1.;
  if(d.y<.01||uMoonColor.w<.02||any(greaterThan(abs(gl_Position.xy),vec2(gl_Position.w)))){gl_Position=vec4(2,2,2,1);return;}
  float air=1./(d.y+.05),power=8.0*pow(10.,-.27*(m+.17*air))*uMoonColor.w;
  power*=1.-.22*(sin(uClock.x*(7.+hash12(at.xy*91.)*9.)+at.x*400.)*min(air*.18,1.)); // twinkling, stronger lower down
  float px=uSize.y/822.;gl_PointSize=clamp((2.3+1.9*sqrt(power))*max(px,.8),2.,10.);vSharp=1.+min(power,1.);
  #ifdef CLOUDS
  if(uHow.x>.5){float left=textureLod(uClouds,gl_Position.xy/gl_Position.w*.5+.5,0.).a;power*=left*left;}
  #endif
  vC=mix(vec3(.72,.83,1.),vec3(1.,.72,.45),warm)*min(power*2.1,2.2);
}`,fs:/*glsl*/`in vec3 vC;flat in float vSharp;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;color=vec4(vC*exp(-r*3.2)*(1.-r),0.);}`});
  return {draw(world,cloud){if(world.stars<.02)return;p.use();gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);if(clouds){ctx.bind(ctx.UNIT+2,cloud.texture);gl.uniform4f(p.at.uHow,cloud.on?1:0,0,0,0);}gl.bindVertexArray(v);gl.drawArrays(gl.POINTS,0,n);}};
}
