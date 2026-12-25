// SPDX-License-Identifier: GPL-2.0-only
// The dazzle of every lamp in the outside views, as a lens draws it: a white core, a soft halo, fine rays and a faint streak across.
// All of them are one draw call, made anew before each picture, because it goes with the eye: what a lamp shows of itself depends on
// where it shines, how far away it is and what stands in between (lamp-sight-logic.mjs). Strengths and sizes are set by eye (示意).
//
// Quads and no points: a point may be no larger than gl_PointSize allows, on many phones too small for the streak.
import * as THREE from "three";
import {freeOfBoxes,freeBeyondAircraft,freeOfAircraft} from "./lamp-sight-logic.mjs";
import {darkness,starLook} from "./lamp-stars-logic.mjs";

const VERTEX=/*glsl*/`
attribute vec3 centre,tone;attribute vec4 shape;attribute float streak;uniform vec2 picture;
varying vec2 vAt;varying vec3 vTone;varying vec4 vShape;varying float vStreak;
void main(){
  // position.z is 1 on the quad of the streak. shape: core, reach of the halo and of the rays, brightness of the rays; reaches in pixels.
  vec4 eye=viewMatrix*vec4(centre,1.);vec4 at=projectionMatrix*eye;
  vec2 size=position.z>.5?vec2(streak,max(2.5,shape.x*.35)):vec2(max(shape.y,shape.z));
  vAt=position.xy*size;vTone=tone;vShape=shape;vStreak=position.z>.5?streak:0.;
  gl_Position=vec4(at.xy+vAt*2./picture*at.w,at.z,at.w);
  if(eye.z>-.3||position.z>.5&&streak<=0.)gl_Position=vec4(2.,2.,2.,1.);
}`;
const FRAGMENT=/*glsl*/`
varying vec2 vAt;varying vec3 vTone;varying vec4 vShape;varying float vStreak;
/** One ray and its opposite: thin at any size, and thinner outwards. */
float ray(vec2 way,float reach){
  float along=abs(dot(vAt,way))/reach,off=abs(dot(vAt,vec2(-way.y,way.x)));if(along>=1.)return 0.;
  float left=1.-along,wide=.55+vShape.x*.16*left;return exp(-off*off/(wide*wide))*left*left*left;
}
void main(){
  float bright=max(vTone.r,max(vTone.g,vTone.b));vec3 light;
  if(vStreak>0.){
    float along=1.-abs(vAt.x)/vStreak,high=max(1.,vShape.x*.13);if(along<=0.)discard;
    light=mix(vTone,bright*vec3(.62,.80,1.),.7)*(vShape.w*.75*along*along*along*exp(-vAt.y*vAt.y/(high*high)));
  }else{
    float r=length(vAt),core=r/vShape.x,halo=r/vShape.y;
    float white=exp(-core*core*1.6)*1.5,soft=halo<1.?(.50*exp(-halo*halo*26.)+.17*exp(-halo*4.2))*(1.-halo)*(1.-halo):0.;
    float rays=0.;
    if(vShape.w>.01){
      rays=ray(vec2(.940,.342),vShape.z)+.85*ray(vec2(.342,.940),vShape.z*.86)+ray(vec2(-.342,.940),vShape.z)+.85*ray(vec2(-.940,.342),vShape.z*.86);
      rays+=.5*(ray(vec2(.731,.682),vShape.z*.55)+ray(vec2(-.682,.731),vShape.z*.6)+ray(vec2(-.052,.9986),vShape.z*.5));
    }
    light=vTone*(soft+rays*vShape.w*.85)+mix(vTone,vec3(bright),mix(.12,.75,smoothstep(0.,.004,vShape.w)))*white; // without rays it is no bare lamp but a tinted tube
  }
  gl_FragColor=vec4(light,1.);
}`;
const NONE=[],eye=new THREE.Vector3(),ownEye=new THREE.Vector3(),size=new THREE.Vector2();

/**
 * uniforms: light shared by the outside views. ship: {toScene, toShip}, where the aircraft is. others: the same of parked ones that may stand in between.
 * add(list) takes stars that others keep up to date: {at: [x, y, z], to: direction or null, colour, glow, size, rays, lens, see aircraft-stars-logic.mjs;
 * level: 0 to 1, how bright it shines now}. at and to are in the scene, but with cells, from readRuns(), in the frame of the aircraft.
 * owner: the box that carries it, which does not hide it.
 */
export function createStars({renderer,uniforms,ship,others=NONE}){
  const lists=new Set(),geometry=new THREE.InstancedBufferGeometry(),own={picture:{value:new THREE.Vector2(1,1)}},look={},place=[0,0,0],from=[0,0,0],to=[0,0,0],far=[0,0,0];let room=0,data=null;
  const corners=[0,1].flatMap(kind=>[[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[x,y,kind]));
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(corners,3));geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  const material=new THREE.ShaderMaterial({uniforms:own,vertexShader:VERTEX,fragmentShader:FRAGMENT,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,depthTest:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.name="lamp-stars";mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.renderOrder=6;mesh.visible=false;
  function makeRoom(){
    const wanted=[...lists].reduce((n,l)=>n+l.length,0);if(wanted<=room)return;
    geometry.dispose();room=wanted;data={};
    for(const [name,wide] of [["centre",3],["tone",3],["shape",4],["streak",1]]){
      const a=new THREE.InstancedBufferAttribute(new Float32Array(room*wide),wide).setUsage(THREE.DynamicDrawUsage);geometry.setAttribute(name,a);data[name]=a;
    }
  }
  const carry=(m,p,out)=>{for(let i=0;i<3;i++)out[i]=m[i]*p[0]+m[i+4]*p[1]+m[i+8]*p[2]+m[i+12];return out;};
  /** Past an aircraft that does not carry the lamp. */
  const beyond=({toShip:{elements}})=>freeBeyondAircraft(carry(elements,place,from),carry(elements,far,to));
  /** How much of a star the eye can see. */
  function seen(star,boxes){
    const [x,y,z]=star.at;let free=star.cells?freeOfAircraft(star.cells,ownEye.x-x,ownEye.y-y,ownEye.z-z):beyond(ship);
    for(const other of others)if(free>0)free*=beyond(other);
    return free>0?free*freeOfBoxes(place,far,boxes,star.owner):0;
  }
  return {
    object:mesh,
    add(list){lists.add(list);makeRoom();},
    remove(list){lists.delete(list);},
    /** Right before a picture. boxes: vehicles, people and buildings in the scene that may stand in between. */
    prepare(camera,boxes=NONE){
      renderer.getDrawingBufferSize(size);own.picture.value.copy(size);
      camera.getWorldPosition(eye);eye.toArray(far);ownEye.copy(eye).applyMatrix4(ship.toShip);
      const m=ship.toScene.elements,focal=size.y*camera.projectionMatrix.elements[5]/2,dark=darkness(uniforms);let n=0;
      for(const list of lists)for(const star of list){
        if(!(star.level>.002))continue;
        const [x,y,z]=star.at,way=star.to;let cosine=1,dx,dy,dz;
        if(star.cells){for(let i=0;i<3;i++)place[i]=m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12];dx=ownEye.x-x;dy=ownEye.y-y;dz=ownEye.z-z;}
        else{place[0]=x;place[1]=y;place[2]=z;dx=far[0]-x;dy=far[1]-y;dz=far[2]-z;}
        const distance=Math.hypot(dx,dy,dz);if(way)cosine=(dx*way[0]+dy*way[1]+dz*way[2])/(distance*Math.hypot(...way));
        starLook(star,{cosine:way?cosine:null,distance,dark,haze:uniforms.haze.value.y,width:size.x,height:size.y,focal},look);
        if(look.glow<.004)continue;
        const free=seen(star,boxes);if(free<=.004)continue;
        data.centre.setXYZ(n,...place);data.tone.setXYZ(n,...star.colour.map(c=>c*look.glow*free));
        data.shape.setXYZW(n,look.core,look.halo,look.reach,look.rays);data.streak.setX(n,look.streak);n++;
      }
      mesh.visible=n>0;geometry.instanceCount=n;
      if(n)for(const a of Object.values(data))a.needsUpdate=true;
    },
    dispose(){lists.clear();geometry.dispose();material.dispose();}
  };
}
