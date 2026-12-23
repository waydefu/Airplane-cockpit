// SPDX-License-Identifier: GPL-2.0-only
// A stand-in for the outside, not the game's: a town of 22,000 houses (220,000 triangles), ground and a clouded sky, seen from
// 300 m. It costs what `work` says: so many extra rounds of noise for every pixel, on top of a fixed part. The page sets it so
// that the outside costs a wanted number of milliseconds on the phone it runs on.
import * as THREE from "three";
const SPAN=4800,HOUSES=22000,HEIGHT=300,SPEED=75;
const COMMON=/*glsl*/`
uniform float uTime,uNight;uniform int uWork;uniform vec3 uSun;
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
/** The adjustable part. About 60 instructions a round; what comes out is a faint grain, so that it cannot be left out. */
float work(vec2 p){float s=0.;for(int i=0;i<uWork;i++){s+=noise(p);p=p*1.013+vec2(3.7,1.9);}return uWork>0?s/float(uWork)-.5:0.;}
vec3 skyColour(vec3 d){
  float up=max(d.y,0.);vec3 day=mix(vec3(.62,.76,.90),vec3(.16,.36,.70),pow(up,.45)),dark=mix(vec3(.12,.10,.11),vec3(.012,.018,.035),pow(up,.4));
  float s=max(dot(d,uSun),0.);day+=vec3(1.,.85,.6)*(pow(s,350.)*2.+pow(s,12.)*.25);return mix(day,dark,uNight);
}
vec3 haze(vec3 c,vec3 d,float far){return mix(skyColour(normalize(vec3(d.x,max(d.y,.02),d.z))),c,exp(-far/9000.));}
vec4 shown(vec3 c){return vec4(pow(clamp(c/(1.+max(max(c.r,c.g),c.b)*.25),0.,1.),vec3(.4545)),1.);}
`;
export function createWorld(){
  const uniforms={uTime:{value:0},uNight:{value:0},uWork:{value:8},uSun:{value:new THREE.Vector3(-.5,.5,.4).normalize()}};
  const scene=new THREE.Scene();scene.matrixWorldAutoUpdate=false;
  const add=(geometry,material,order)=>{const m=new THREE.Mesh(geometry,material);m.frustumCulled=false;m.renderOrder=order;m.matrixAutoUpdate=false;scene.add(m);return m;};
  const make=(vertexShader,fragmentShader,o={})=>new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader:COMMON+fragmentShader,...o});
  // houses
  const box=new THREE.BoxGeometry(1,1,1);{const keep=[];for(let i=0;i<box.index.count;i+=6)if(i/6!==3)for(let k=0;k<6;k++)keep.push(box.index.getX(i+k));box.setIndex(keep);box.clearGroups();}
  box.translate(0,.5,0);const houses=new THREE.InstancedBufferGeometry();houses.index=box.index;houses.setAttribute("position",box.attributes.position);houses.setAttribute("normal",box.attributes.normal);
  const at=new Float32Array(HOUSES*4),size=new Float32Array(HOUSES*4);let q=7;const r=()=>(q=q*48271%2147483647)/2147483647;const side=Math.ceil(Math.sqrt(HOUSES)),cell=SPAN/side;
  for(let i=0;i<HOUSES;i++){const x=i%side,z=i/side|0,big=r();at.set([(x+.5)*cell-SPAN/2+(r()-.5)*6,(z+.5)*cell-SPAN/2+(r()-.5)*6,r(),r()],i*4);size.set([10+r()*12,big>.96?50+r()*90:8+r()*r()*34,10+r()*12,r()],i*4);}
  houses.setAttribute("at",new THREE.InstancedBufferAttribute(at,4));houses.setAttribute("size",new THREE.InstancedBufferAttribute(size,4));houses.instanceCount=HOUSES;
  add(houses,make(/*glsl*/`attribute vec4 at,size;uniform float uTime;varying vec3 vAt,vFace,vEye;varying vec2 vUv2;flat varying vec4 vWhich;
void main(){float x=mod(at.x+uTime*${SPEED}.+${SPAN/2}.,${SPAN}.)-${SPAN/2}.-900.;vec3 p=vec3(x,${-HEIGHT}.,at.y)+position*size.xyz;
vAt=p;vFace=normal;vWhich=vec4(at.zw,size.w,size.y);vUv2=abs(normal.y)>.5?position.xz*size.xz:vec2(dot(position.xz*size.xz,abs(normal.zx)),position.y*size.y);vEye=p-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
/*glsl*/`varying vec3 vAt,vFace,vEye;varying vec2 vUv2;flat varying vec4 vWhich;
void main(){float far=length(vEye);vec3 d=vEye/far,base=mix(vec3(.52,.47,.42),mix(vec3(.62,.62,.60),vec3(.40,.32,.27),vWhich.y),vWhich.x)*.62;
float sun=max(dot(vFace,uSun),0.);vec3 c=base*(vec3(.42,.50,.62)*(.6+.4*vFace.y)+vec3(1.,.93,.8)*sun*1.1)*(1.-uNight*.985);
if(vFace.y<.5){vec2 w=vUv2/vec2(2.6,3.2),f=fract(w),i=floor(w),soft=fwidth(w);float pane=smoothstep(.18-soft.x,.18+soft.x,f.x)*smoothstep(.82+soft.x,.82-soft.x,f.x)*smoothstep(.3-soft.y,.3+soft.y,f.y)*smoothstep(.85+soft.y,.85-soft.y,f.y);
 float many=clamp(max(soft.x,soft.y)*1.6-.4,0.,1.);pane=mix(pane,.35,many);float on=mix(step(.62,hash(i+vWhich.xy*91.)),.38,many);
 c=mix(c,vec3(.10,.13,.17)*(1.-uNight)+vec3(1.,.72,.38)*on*uNight*.75,pane*.85);}
c*=1.+.5*work(vAt.xz*.8+vUv2);gl_FragColor=shown(haze(c,d,far));}`),0);
  // ground
  const plane=new THREE.BufferGeometry();plane.setAttribute("position",new THREE.BufferAttribute(new Float32Array([-6e4,-HEIGHT,-6e4,-6e4,-HEIGHT,6e4,6e4,-HEIGHT,6e4,6e4,-HEIGHT,-6e4]),3));plane.setIndex([0,1,2,0,2,3]);
  add(plane,make(/*glsl*/`varying vec3 vAt,vEye;void main(){vAt=position;vEye=position-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
/*glsl*/`varying vec3 vAt,vEye;
void main(){float far=length(vEye);vec3 d=vEye/far;vec2 p=vAt.xz;p.x-=uTime*${SPEED}.;vec2 cell=p/${cell.toFixed(4)}/2.,f=abs(fract(cell)-.5),w=fwidth(cell);
float road=1.-min(smoothstep(.06,.06+w.x+.01,f.x),smoothstep(.06,.06+w.y+.01,f.y));road=mix(road,.22,clamp(max(w.x,w.y)*2.-.4,0.,1.));
float n=noise(p*.004)*.6+noise(p*.03)*.3+noise(p*.2)*.1;vec3 c=mix(mix(vec3(.10,.16,.06),vec3(.22,.21,.13),n),vec3(.17,.17,.18),road);
c*=1.-uNight*.985;c+=vec3(1.,.55,.18)*road*uNight*(.10+.25*smoothstep(.75,1.,noise(p*.09)));
c*=1.+.5*work(p*.05);gl_FragColor=shown(haze(c,d,far));}`),1);
  // sky, last: only where nothing else is
  const tri=new THREE.BufferGeometry();tri.setAttribute("position",new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  add(tri,make(/*glsl*/`uniform mat4 uBack;varying vec3 vRay;void main(){vec4 a=uBack*vec4(position.xy,1.,1.);vRay=a.xyz/a.w-cameraPosition;gl_Position=vec4(position.xy,1.,1.);}`,
/*glsl*/`varying vec3 vRay;
void main(){vec3 d=normalize(vRay),c=skyColour(d);
if(d.y>.015){vec2 p=d.xz/d.y*1.3;p.x-=uTime*.02;float a=0.,l=0.;for(int i=0;i<6;i++){vec2 q=p*(1.+float(i)*.02);float n=noise(q*1.7)*.55+noise(q*4.1)*.28+noise(q*9.7)*.17,k=smoothstep(.50+.02*float(i),.74,n)*.4;a+=(1.-a)*k;l+=(1.-a)*k*float(i);}
 vec3 cloud=mix(vec3(.95,.95,.97)-a*.18+l*.05,vec3(.035,.035,.045),uNight);c=mix(c,cloud,a*smoothstep(.015,.14,d.y));}
c*=1.+.25*work(d.xz*40.);gl_FragColor=shown(c);}`,{uniforms:{...uniforms,uBack:{value:new THREE.Matrix4()}},depthFunc:THREE.LessEqualDepth}),2);
  const back=scene.children[2].material.uniforms.uBack.value;
  return {
    scene,uniforms,triangles:HOUSES*10+3,
    set({time,night,work,sun}){if(time!==undefined)uniforms.uTime.value=time;if(night!==undefined)uniforms.uNight.value=night?1:0;if(work!==undefined)uniforms.uWork.value=Math.round(work);if(sun)uniforms.uSun.value.fromArray(sun).normalize();},
    /** Before drawing with this camera. */
    look(camera){back.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);}
  };
}
