// SPDX-License-Identifier: GPL-2.0-only
// What is there before any sample: clear sky with sun and moon disc, and a flat, plain ground. A sample that brings its own says
// replaces: ["sky"] or ["ground"].
import {RAY} from "./glsl.mjs";
export function createSky(ctx){
  const gl=ctx.gl,p=ctx.program({fs:/*glsl*/`in vec2 vUv;${RAY}
void main(){
  vec3 d=rayAt(vUv),c=skyAt(d);float open=1.-uOvercast.w,cs=dot(d,uSun.xyz),low=smoothstep(-.02,.01,uSun.w);
  c+=uSunColor.rgb*(smoothstep(.9999850,.9999895,cs)*60.+pow(max(cs,0.),900.)*.35)*low;
  float cm=dot(d,uMoon.xyz);
  if(cm>.9999){ // half a degree across; the lit side follows from where the sun is
    vec3 x=normalize(cross(vec3(0,1,0),uMoon.xyz)),y=cross(uMoon.xyz,x);vec2 q=vec2(dot(d,x),dot(d,y))/.00465;float r=dot(q,q);
    if(r<1.){vec3 n=x*q.x+y*q.y-uMoon.xyz*sqrt(1.-r);float lit=smoothstep(-.02,.12,dot(n,uSun.xyz));
      c+=vec3(1.,.96,.88)*(lit*(.75+.35*noise2(q*2.4+7.))*fall(1.,.86,r)*open*mix(.10,1.,uSunColor.w));}
  }
  c+=vec3(.5,.6,.85)*(pow(max(cm,0.),2200.)*.10*uMoon.w*open*uSunColor.w);
  if(d.y<0.){float h=max(uEye.y,2.)/max(-d.y,1e-4);c=withAir(uAmbient.rgb*.12,uEye.xyz+d*min(h,uKind.y));}
  color=vec4(toScreen(c),1.);
}`});
  return {passes:["sky"],inSmall:true,inMirror:true,draw(){p.use();gl.uniform1f(p.at.uDepth,1);gl.depthMask(false);ctx.fullscreen();},dispose:()=>ctx.dispose()};
}
export function createGround(ctx){
  const gl=ctx.gl,rings=48,turns=64,at=[],index=[];
  for(let j=0;j<=rings;j++)for(let i=0;i<=turns;i++){const r=j?3*Math.pow(40000,(j-1)/(rings-1)):0,a=i/turns*Math.PI*2;at.push(Math.cos(a)*r,Math.sin(a)*r);if(j<rings&&i<turns){const k=j*(turns+1)+i;index.push(k,k+1,k+turns+1,k+1,k+turns+2,k+turns+1);}}
  const p=ctx.program({attributes:{at:0},vs:/*glsl*/`in vec2 at;out vec3 vP;void main(){vP=vec3(at.x+uEye.x,0.,at.y+uEye.z);gl_Position=uViewProjection*vec4(vP,1.);}`,fs:/*glsl*/`in vec3 vP;
void main(){
  vec2 q=vP.xz;float dist=distance(vP,uEye.xyz),fine=exp(-dist*.004);
  // Pavement round the origin, grass and town as plain patches beyond: samples replace this.
  float inside=fall(12.,-12.,max(abs(q.x)-1500.,abs(q.y+80.)-330.)),patches=noise2(q*.004)*.6+noise2(q*.021)*.4;
  vec2 joint=abs(fract(q/7.5)-.5);float line=smoothstep(.496-.02*(1.-fine),.5,max(joint.x,joint.y))*fine;
  vec3 pave=vec3(.30,.295,.28)*(.88+.2*noise2(q*.35)*fine)*(1.-.35*line),land=mix(vec3(.10,.13,.065),vec3(.19,.185,.175),smoothstep(.35,.6,patches));
  vec3 a=mix(land,pave,inside);a*=1.-.5*uWet.x;vec3 n=vec3(0,1,0),c=a*lightOn(vP,n);
  if(uWet.x>.01){vec3 d=(vP-uEye.xyz)/dist;float pud=smoothstep(1.-uWet.y*.75,1.05-uWet.y*.5,noise2(q*.11)*.7+noise2(q*.43)*.3)*inside,fr=.02+.98*pow5(1.-max(-d.y,0.));vec3 r=vec3(d.x,-d.y,d.z);
    vec3 sky=skyAt(r);c+=sky*fr*uWet.x*mix(.30,.85,pud);
    #ifdef MIRROR
    vec2 uv=gl_FragCoord.xy*uSize.zw+vec2(0.,(noise2(q*2.+uClock.x*3.*uWet.z)-.5)*.03);vec3 m=texture(uMirror,uv).rgb;c+=m*m*fr*uWet.x*mix(.10,.45,pud);
    #endif
  }
  color=vec4(toScreen(withAir(c,vP)),1.);
}`,defines:{MIRROR:1}});
  const v=ctx.vao([{at:0,buffer:ctx.buffer(new Float32Array(at)),size:2}],ctx.buffer(new Uint16Array(index),{target:"ELEMENT_ARRAY_BUFFER"}));
  return {passes:["opaque"],inSmall:true,inMirror:false,draw(){p.use();gl.disable(gl.CULL_FACE);gl.bindVertexArray(v);gl.drawElements(gl.TRIANGLES,index.length,gl.UNSIGNED_SHORT,0);},dispose:()=>ctx.dispose()};
}
