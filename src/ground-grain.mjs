// SPDX-License-Identifier: GPL-2.0-only
// What concrete and asphalt look like up close: stones, cracks sealed with tar, slabs and strips of slightly different age, patches, oil,
// and the sheen of a rough surface against the light. Two small patterns are calculated when they are first needed, nothing is
// downloaded, and their smaller copies average to nothing, so that nothing glitters far away. All of it is 示意. Not at the cheapest quality.
import * as THREE from "three";
import {crackPattern,stonePattern,GLARE,GRAIN,JOINTS} from "./ground-grain-logic.mjs";
import {TURF,turfPattern} from "./grass-logic.mjs";
import {LAMP_WAY} from "./environment-outside.mjs";

const f=x=>x.toFixed(4);
/**
 * GLSL. Paving paving(vec2 p, vec2 at, float asphalt, vec3 blots): p in the scene, `at` along and across the runway, asphalt 0 or 1,
 * blots: uGrain as the caller has read it anyway, over 5, 25 and 100 m or more. Needs uFine, uSun, uAmb, uSunDir, uLamp and uWet.
 * With WORN_PICTURE the ground has a picture with its slabs, stains and tracks in it (scripts/apron-wear.mjs): then only what is finer comes from here.
 * tone: brightness next to the average; tar: how much of it is tar; lean: which way the stones face, in the scene; pits: 0 to 1.
 */
export const PAVING=/*glsl*/`
uniform sampler2D uStones,uCracks;
#ifdef WORN_PICTURE
const float SPOTS=.08;const vec2 AGE=vec2(0.,.03);
#else
${JOINTS}
const float SPOTS=.24;const vec2 AGE=vec2(.13,.05);
#endif
struct Paving{float tone,tar,pits;vec2 lean;};
float chance(vec2 cell){vec3 p=fract(vec3(cell.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
Paving paving(vec2 p,vec2 at,float asphalt,vec3 blots){
  Paving o;vec2 px=dFdx(p),py=dFdy(p),w=fwidth(at)+.004;
  // Twice the same pattern, turned and of another size: the eye finds no repetition. The medium quality chooses the smaller copy itself, which
  // is several times cheaper, and reads nothing where a pixel covers so much that only the average is left.
  vec2 on=p*${f(1/GRAIN.tile)},wide_=mat2(.8,-.6,.6,.8)*p*${f(1/(GRAIN.tile*4.7))}+.31;vec4 a=vec4(.5),b=a;
  float level=.5*log2(max(max(dot(px,px),dot(py,py))*${f((GRAIN.stones/GRAIN.tile)**2)},1.))-.3;
  if(uFine>1.5){a=texture2D(uStones,on);b=texture2D(uStones,wide_);}
  else{if(level<3.6)a=mix(textureLod(uStones,on,level),a,smoothstep(2.4,3.6,level));if(level<5.8)b=mix(textureLod(uStones,wide_,level-2.23),b,smoothstep(4.6,5.8,level));}
  o.lean=(a.rg-.5)*.9+(b.rg-.5)*.6;o.pits=a.a;
  float broad=blots.y,wide=blots.z;
  o.tone=1.+(a.b-.5)*mix(.95,1.05,asphalt)+(b.b-.5)*mix(.22,.6,asphalt)+(broad-.5)*.45+(wide-.5)*.35;
  // Every lane and every slab in it, and on asphalt every strip the paver laid, has its own age.
  vec2 size=mix(vec2(5.),vec2(130.,3.75),asphalt),cell=floor(at/size),in_=fract(at/size)*size;
  float own=chance(cell+17.*asphalt);o.tone*=1.+(own-.5)*mix(AGE.y,.13,asphalt)+(chance(vec2(5.,cell.y))-.5)*AGE.x*(1.-asphalt);
  vec2 edge=min(in_,size-in_);float seam=(1.-smoothstep(.012,.03+w.y,edge.y))*.03/(.03+w.y);
  o.tar=mix(joints(at,w)*(.45+.35*a.a),seam*.55,asphalt);
  // Here and there a piece was cut out and filled again: part of a slab, or a length of one strip or two.
  vec2 unit=mix(vec2(5.),vec2(37.,3.75),asphalt),field=mix(vec2(5.),vec2(37.,11.25),asphalt),k=floor(at/field),q=fract(at/field)*field;float luck=chance(k+91.);
  if(luck>mix(.955,.84,asphalt)){
    vec2 big=mix(unit*vec2(.45+.55*step(.5,chance(k+3.)),.45+.55*step(.4,chance(k+7.))),vec2(6.+20.*chance(k+3.),unit.y*(1.+step(.6,chance(k+7.)))),asphalt);
    vec2 from=mix(vec2(0.),vec2(4.,0.),asphalt),away=min(q-from,from+big-q);
    float near=min(away.x,away.y),thick=max(w.x,w.y),inside=smoothstep(-thick,thick,near);
    o.tone*=1.+inside*(chance(k+29.)>.4?-.12:.09);o.tar=max(o.tar,(1.-smoothstep(.008,.02+thick,abs(near)))*.02/(.02+thick)*.6);
  }
  // Cracks only where the ground is old, sealed with tar.
  float old=smoothstep(.54,.68,wide*.6+broad*.4);
  if(old>0.&&level<7.5)o.tar=max(o.tar,textureLod(uCracks,at*${f(1/GRAIN.cracks)},level-2.78).r*old*mix(.55,.85,asphalt));
  // Oil and dirt, softly edged.
  float spot=blots.x*.85+b.b*.15;
  o.tone*=1.-SPOTS*smoothstep(.63,.80,spot)*(1.-.6*asphalt);
  o.tone=max(o.tone,.35);return o;
}
/** Stones face the light or not: factor for light from \`l\`, in which \`share\` of the light comes from there. */
float facing(Paving o,vec3 l,float share){return max(1.-share*dot(o.lean,l.xz)/max(l.y,.22),.25);}
/** Sheen of the rough ground at a flat angle towards the light l. v: to the eye. rough: .3 worn and wet to .6. */
float sheen(Paving o,vec3 v,vec3 l,float rough){
  vec3 to=l+v;if(uFine<1.5&&to.y*to.y<.42*dot(to,to))return 0.; // so far from the glare a fiftieth of it is left
  vec3 n=normalize(vec3(-o.lean.x*.5,1.,-o.lean.y*.5)),h=normalize(l+v);
  float a=rough*rough,a2=a*a,nh=max(dot(n,h),0.),t=nh*nh*(a2-1.)+1.,lh=max(dot(l,h),.05),k=1.-lh,fr=.04+.96*k*k*k*k*k;
  return a2/(t*t)*.25/(lh*lh*(rough+.5))*max(l.y,.05)*fr*(1.-.7*o.tar);
}
float atMost(float x,float most){return x/(1.+x/most);} // small values stay, large ones come near to most
/** Colour of the ground: alb without all this, c what else it sends back, to which the sheen is added. sunny: how much of the sun reaches it, flood: light of the masts. */
void pave(inout vec3 alb,inout vec3 shine_,Paving o,vec3 v,float sunny,vec3 flood,float asphalt){
  float sun=sunny*dot(uSun,vec3(.33))*max(uSunDir.y,0.),sky=dot(uAmb,vec3(.33)),lamp=dot(flood,vec3(.33)),all_=sun+sky+lamp+1e-5;
  const vec3 mast=vec3(${LAMP_WAY.map(f).join(",")});
  alb*=o.tone*facing(o,uSunDir,sun/all_);if(lamp>.001)alb*=facing(o,mast,.45*lamp/all_);
  alb=mix(alb,vec3(.028,.028,.030),o.tar);
  float rough=mix(mix(.52,.46,asphalt),.30,uWet);
  if(sun>.001)shine_+=uSun*(sunny*atMost(sheen(o,v,uSunDir,rough),${f(GLARE.sun)}));
  if(lamp>.001)shine_+=flood*atMost(2.6*sheen(o,v,mast,rough),${f(GLARE.lamp)});
}`;

/** The patterns and the switch as uniforms. pattern, random: see environment.mjs. */
export function createGrain({pattern,random,tier}){
  const uniforms={uFine:{value:0},uStones:{value:null},uCracks:{value:null},uTurf:{value:null}};
  function setTier(id){
    uniforms.uFine.value=id==="low"?0:id==="high"?2:1;if(id==="low"||uniforms.uStones.value)return;
    const make=(data,side,format)=>{const t=pattern(data,side,side,format);t.anisotropy=4;return t;};
    uniforms.uStones.value=make(stonePattern(GRAIN.stones,random(5)),GRAIN.stones,THREE.RGBAFormat);
    uniforms.uTurf.value=make(turfPattern(random(41)),TURF.size,THREE.RGBAFormat);
    uniforms.uCracks.value=make(crackPattern(GRAIN.lines,random(77)),GRAIN.lines,THREE.RedFormat);
  }
  setTier(tier);return {uniforms,setTier};
}
