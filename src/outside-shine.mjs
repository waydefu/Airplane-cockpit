// SPDX-License-Identifier: GPL-2.0-only
// What glossy paint and bare metal show of their surroundings in the outside views. The sky of this hour with its clouds, the skyline and
// the lights below it are drawn into one small round picture, and only they: no part of the scene is drawn a second time. The ground
// is not in it. Every pixel works out where its mirrored ray meets the apron, so that the shadow and the painted lines lie where they are.
// The cheapest quality has none of this and keeps the plain gradient of outside-material.mjs.
import * as THREE from "three";
import {APRON_PATCH,CONCRETE_TINT,STAND} from "./environment-logic.mjs";
import {MIRROR} from "./environment-mirror.mjs";
import {SHINE_AGAIN,SHINE_SIZE,SKY_SHINE,groundTone} from "./outside-shine-logic.mjs";

const f=x=>x.toFixed(4),G=STAND.groundY,{x:PX,z:PZ,width:PW,depth:PD}=APRON_PATCH;

/** GLSL for outside-material.mjs, after its other functions. */
export const SHINE=/*glsl*/`${SKY_SHINE}
uniform mat4 shadowMatrix;uniform vec3 groundAlbedo;uniform float groundTone,uApronOn;uniform sampler2D uApron;
/** Skin on its frames is never quite flat: how much the normal leans, in the frame of the aircraft. s: place there, px: size of a pixel in metres. */
vec3 waves(vec3 s,float px){
  if(px>.6)return vec3(0.);
  float fine=1.-smoothstep(.05,.17,px),broad=1.-smoothstep(.2,.7,px);
  float own=shine<1.5?.75:.6+.4*sin(s.x*1.31+s.y*2.1)*sin(s.x*.47-s.z*1.7);
  vec3 g=vec3(cos(s.x*${f(2*Math.PI/.533)})*.0042,0.,0.)*(fine*own);
  if(shine<1.5)return g+vec3(.7,.5,-.6)*(cos(dot(s,vec3(3.1,2.3,-2.9)))*.0050*broad);
  g+=vec3(.35,.8,.5)*(cos(dot(s,vec3(5.2,12.1,8.3))+2.*sin(s.x*2.3))*.0030*fine*own);
  g+=vec3(.7,.5,-.6)*(cos(dot(s,vec3(3.1,2.3,-2.9))+sin(s.x*.9+1.))*.0048*broad);
  return g;
}
/** What the mirrored ray r from p meets below the horizon: the ground with its paint, in the shadow or not. far: colour at the horizon. paint: with the painted lines, or only the colour of concrete. */
vec3 groundShine(vec3 p,vec3 r,float rough,float spread,vec3 far,bool paint){
  float way=max(p.y-(${f(G)}),.05)/max(-r.y,.004);vec2 q=p.xz+r.xz*way;
  vec3 shadowAt=(shadowMatrix*vec4(q.x,${f(G+.03)},q.y,1.)).xyz;
  if(shine<1.5&&!paint){ // paint at the medium quality: the shadow and one colour of ground, darker where the aircraft also hides the sky
    float bright=all(greaterThan(shadowAt,vec3(0.)))&&all(lessThan(shadowAt,vec3(1.)))&&shadowTexel>0.?texture(shadowMap,shadowAt):1.;
    return groundTone*(groundSky*mix(.32,1.,mix(bright,1.,shadowFromLamp))+groundLamp*(vFlood*mix(1.,bright,shadowFromLamp)));
  }
  float lit=1.,blur=way*(rough*rough+spread); // metres on the ground
  if(rough<.32&&shadowTexel>0.&&all(greaterThan(shadowAt,vec3(0.)))&&all(lessThan(shadowAt,vec3(1.)))){
    vec2 w=(blur/shadowTexel*.6+.7)/vec2(textureSize(shadowMap,0));
    if(shine<1.5)lit=texture(shadowMap,shadowAt);
    else lit=.25*(texture(shadowMap,shadowAt+vec3(w.x*.7,w.y*.7,0.))+texture(shadowMap,shadowAt+vec3(-w.x*.7,-w.y*.7,0.))+texture(shadowMap,shadowAt+vec3(w.x*.7,-w.y*.7,0.))+texture(shadowMap,shadowAt+vec3(-w.x*.7,w.y*.7,0.)));
  }
  lit=mix(lit,.75,smoothstep(.18,.32,rough));
  // Below the aircraft little of the sky is left.
  vec3 s=(uBeamFrame*vec4(q.x,${f(G)},q.y,1.)).xyz;
  float low=1.-smoothstep(1.,8.,${f(G)}-s.y),under=low*smoothstep(-1.,4.,s.x)*(1.-smoothstep(27.,36.,s.x))*(1.-smoothstep(1.,5.5,abs(s.z)));
  vec2 place=(q-vec2(${f(PX)},${f(PZ)}))/vec2(${f(PW)},${f(PD)}),rim=min(place,1.-place);
  vec3 albedo=groundAlbedo*groundTone;
  if(paint&&uApronOn>.5&&min(rim.x,rim.y)>0.)albedo=mix(albedo,textureLod(uApron,place,log2(max(blur*float(textureSize(uApron,0).x)*${f(1/PW)},1.))).rgb*vec3(${CONCRETE_TINT.map(f)})*(1.-.5*wet),smoothstep(0.,.08,min(rim.x,rim.y)));
  vec3 sun=max(groundSky/groundAlbedo-skyColor,vec3(0.)),lamp=groundLamp/groundAlbedo*vFlood;
  vec3 c=albedo*(sun*mix(lit,1.,shadowFromLamp)+skyColor*(1.-.72*under)+lamp*mix(1.,lit,shadowFromLamp));
  return shine<1.5&&way<25.?c:mix(far,c,exp(-way*(haze+.0012)));
}
/** All of it in the direction r. */
vec3 shining(vec3 p,vec3 r,float rough,float spread,bool paint){
  float soft=.004+rough*rough+.5*spread;
  if(r.y<-soft-.12)return groundShine(p,r,rough,spread,fogColor,paint); // so near that hardly any haze lies between
  vec3 sky=skyShine(r,rough,spread);if(r.y>soft)return sky;
  return mix(groundShine(p,r,rough,spread,sky,paint),sky,smoothstep(-soft,soft,r.y));
}`;

const VERTEX=/*glsl*/`varying vec2 vAt;void main(){vAt=position.xy/.9;gl_Position=vec4(position.xy,0.,1.);}`;
const FRAGMENT=/*glsl*/`${MIRROR}
varying vec2 vAt;
void main(){
  // The other way round than in skyShine(); below the horizon goes on what is seen at it.
  float q=dot(vAt,vAt);vec3 d=q<1.?vec3(2.*vAt.x,1.-q,2.*vAt.y)/(1.+q):vec3(vAt.x,0.,vAt.y)/sqrt(q);
  gl_FragColor=vec4(clamp(mirrored(normalize(vec3(d.x,max(d.y,.006),d.z)),vec3(0.)),0.,40.),1.);
}`;

/** mirror: uniforms of the environment for MIRROR; uniforms: those of outside-material.mjs. */
export function createShine({renderer,mirror,uniforms,tier}){
  const scene=new THREE.Scene(),camera=new THREE.Camera(),geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  const material=new THREE.ShaderMaterial({vertexShader:VERTEX,fragmentShader:FRAGMENT,uniforms:mirror,depthTest:false,depthWrite:false});
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
  // Without this no picture can hold light brighter than white; then everything stays as at the cheapest quality.
  const able=renderer.extensions.has("EXT_color_buffer_float")||renderer.extensions.has("EXT_color_buffer_half_float");
  let target=null,age=Infinity,stale=true,size=SHINE_SIZE[tier]||0;
  function clear(){target?.dispose();target=null;uniforms.shine.value=0;uniforms.shineMap.value=null;stale=true;}
  return {
    /** The light has changed. */
    relight(){stale=true;},
    /** Time that has passed: the clouds drift. */
    pass(dt){age+=dt;},
    /** The aircraft has moved. */
    place(toScene){const m=toScene.elements;uniforms.groundTone.value=groundTone(Math.hypot(m[12],m[14]));},
    /** Before a picture is drawn. True if the small one has been drawn anew. */
    draw(){
      if(!able||!size||!(stale&&age>=SHINE_AGAIN.light||age>=SHINE_AGAIN.clouds))return false;
      if(!target){
        target=new THREE.WebGLRenderTarget(size,size,{type:THREE.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});
        target.texture.name="shine";
      }
      const was=renderer.getRenderTarget(),auto=renderer.autoClear;renderer.autoClear=false;
      renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(was);renderer.autoClear=auto;
      uniforms.shineMap.value=target.texture;uniforms.shine.value=size>SHINE_SIZE.medium?2:1;stale=false;age=0;return true;
    },
    setTier(id){const next=SHINE_SIZE[id]||0;if(next!==size){size=next;clear();age=Infinity;}},
    clear(){clear();age=Infinity;},
    dispose(){clear();geometry.dispose();material.dispose();}
  };
}
