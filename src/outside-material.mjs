// SPDX-License-Identifier: GPL-2.0-only
// The one material for everything drawn by the outside views: aircraft, people and equipment.
// All meshes share one set of light uniforms, so a change of time or weather is a single update.
//
// Colours are radiances in the exposure of the scenery: `sunColor` is what a white matt surface facing the sun
// sends out, `skyColor` the same for a surface that sees only sky, `groundColor` for one that sees only the apron; `groundLamp` is what the
// floodlights add to that. `lampColor` is their light at our stand: the masts stand at the aprons, and on the runway next to nothing is left of it.
import * as THREE from "three";
import {FLOOD_LIGHT} from "./environment-outside.mjs";
import {SHIP_LIGHT} from "./ship-light-logic.mjs";
import {SHINE} from "./outside-shine.mjs";
import {PAINT,UNDERNEATH} from "./outside-shine-logic.mjs";
import {RIVETS} from "./outside-rivets-logic.mjs";

const v3=(x=0,y=0,z=0)=>({value:new THREE.Vector3(x,y,z)}),number=(x=0)=>({value:x});

export function createOutsideUniforms(){
  return {
    sunDirection:v3(0,1,0),sunColor:v3(),skyColor:v3(.5,.5,.5),groundSky:v3(.2,.2,.2),groundLamp:v3(),
    fogColor:v3(.5,.5,.5),haze:v3(), // colour of the horizon; extinction per metre
    // Floodlights: two directions towards the masts. The first one casts the shadow once the sun is gone.
    lampDirection:v3(.5,.17,-.85),lampDirection2:v3(-.4,.15,-.9),floodColor:v3(),
    uBeamFrame:{value:new THREE.Matrix4()},uBeams:{value:new THREE.Vector4()},uBounce:{value:new THREE.Vector4()},uBeacon:number(), // its own lamps, see ship-light-logic.mjs; environment.mjs keeps them
    night:number(),wet:number(),
    shine:number(),shineMap:{value:null},groundAlbedo:v3(.2,.2,.2),groundTone:number(1),uApron:{value:null},uApronOn:number(), // see outside-shine.mjs; shine 0: the plain gradient
    shadowMap:{value:null},shadowMatrix:{value:new THREE.Matrix4()},
    shadowTexel:number(.03), // size of one shadow map texel in metres, 0 without a map
    soft:number(), // how much of the daylight has no direction, see cloudShade(): for the shade on the ground
    longer:number(1), // how much longer clouds make the exposure, for darkness() in lamp-stars-logic.mjs; no shader reads it
    shadowFromLamp:number()  // 0: the map belongs to the sun, 1: to the first floodlight
  };
}
const FIELDS={sunDirection:"sunDirection",sunColor:"sunColor",skyColor:"skyColor",groundColor:"groundSky",groundLamp:"groundLamp",groundAlbedo:"groundAlbedo",lampColor:"floodColor",haze:"haze",fogColor:"fogColor"};
/** Copies what environment.getOutsideLight() returns: arrays of three numbers, plus the numbers night and wet. */
export function applyOutsideLight(uniforms,light){
  for(const [name,uniform] of Object.entries(FIELDS)){const v=light[name];if(v)uniforms[uniform].value.set(v[0],v[1],v[2]);}
  uniforms.floodColor.value.multiplyScalar(light.night);
  uniforms.night.value=light.night;uniforms.wet.value=light.wet;uniforms.longer.value=light.longer??1;uniforms.soft.value=light.soft??0;
}

// Where a vertex stands in the world; the shadow pass of moving parts uses the same lines.
const PLACE=/*glsl*/`
  vec3 transformed=position,objectNormal=normal;
  BEGIN
  mat4 toWorld=modelMatrix;
  #ifdef USE_BATCHING
    toWorld=toWorld*getBatchingMatrix(getIndirectIndex(gl_DrawID));
  #endif
  #ifdef USE_INSTANCING
    toWorld=toWorld*instanceMatrix;
  #endif
  vec4 world=toWorld*vec4(transformed,1.);`;
const VERTEX=/*glsl*/`
#include <common>
#include <batching_pars_vertex>
#ifdef OCCLUSION_COLOR
attribute vec4 color;varying vec3 vColor;varying float vOpen;
#else
#include <color_pars_vertex>
#endif
uniform mat4 shadowMatrix;uniform float shadowTexel;
varying vec2 vUv;varying vec3 vWorld,vNormal;varying vec3 vShadow;varying float vFlood;${FLOOD_LIGHT}
#ifdef SURFACE
attribute vec4 surface;varying vec3 vSurface;flat varying int vLamp;
#endif
#ifdef GEAR_DOORS
uniform vec3 gearShut;varying float vShut;
#endif
#ifdef RIVETS
uniform highp sampler2D restPlaces;varying vec4 vRest;
#endif
PARS
void main(){
  ${PLACE}
  #ifdef OCCLUSION_COLOR
  vColor=color.rgb;vOpen=color.a;
  #else
  #include <color_vertex>
  #endif
  vUv=uv;vWorld=world.xyz;vFlood=min(floodLight(world.xz).r*4.,1.);vNormal=normalize(mat3(toWorld)*objectNormal);
  #ifdef SURFACE
  vSurface=vec3(surface.xy,surface.w);vLamp=int(surface.z*255.+.5);
  #endif
  #ifdef GEAR_DOORS
  vShut=0.;if(surface.w<1.){vShut=gearShut[vLamp];vLamp=0;}
  #endif
  #ifdef RIVETS
  // The place on the skin while every part rests, so that rivets and film travel with a flap or a door. w: height of the normal there.
  vec4 rest=texelFetch(restPlaces,ivec2(int(getIndirectIndex(gl_DrawID)),0),0);vRest=vec4(transformed*rest.w+rest.xyz,normalize(objectNormal).y);
  #endif
  // Moved outwards by a little over one texel, which removes stripes on surfaces the light only grazes.
  vShadow=(shadowMatrix*vec4(world.xyz+vNormal*(shadowTexel*1.6),1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*world;
}`;
const FRAGMENT=/*glsl*/`
#include <common>
#ifdef OCCLUSION_COLOR
varying vec3 vColor;varying float vOpen;
#else
#include <color_pars_fragment>
#endif
uniform vec3 sunDirection,sunColor,skyColor,groundSky,groundLamp,fogColor,haze,lampDirection,lampDirection2,floodColor;
varying float vFlood;vec3 groundColor,lampColor; // here, see main()
uniform float night,wet,shadowTexel,shadowFromLamp,roughness,metalness;uniform vec3 tint;
uniform highp sampler2DShadow shadowMap;${SHIP_LIGHT}
varying vec2 vUv;varying vec3 vWorld,vNormal;varying vec3 vShadow;
#ifdef SURFACE
varying vec3 vSurface;flat varying int vLamp;
#endif
#ifdef GEAR_DOORS
varying float vShut;
#endif
#ifdef LAMPS
uniform vec3 lamps[LAMPS];
#endif
#ifdef SPOTS
uniform vec3 spotFrom[SPOTS],spotTo[SPOTS],spotColor[SPOTS],spotCone[SPOTS];uniform bool spotsOn;
#endif
#ifdef MAP
uniform sampler2D map;
#endif
#ifdef OCCLUSION_MAP
uniform sampler2D occlusionMap;
#endif
float lightReaches(){
  if(shadowTexel<=0.||any(lessThan(vShadow,vec3(0.)))||any(greaterThan(vShadow,vec3(1.))))return 1.;
  vec2 size=1.15/vec2(textureSize(shadowMap,0));float s=2.*texture(shadowMap,vShadow);
  s+=texture(shadowMap,vShadow+vec3(size.x*.55,size.y,0.))+texture(shadowMap,vShadow+vec3(-size.x*.55,-size.y,0.));
  s+=texture(shadowMap,vShadow+vec3(-size.x,size.y*.55,0.))+texture(shadowMap,vShadow+vec3(size.x,-size.y*.55,0.));
  return s*(1./6.);
}
// What a shiny surface mirrors: sky above, apron below, and a darker band of buildings and hills on the horizon.
vec3 surroundings(vec3 d,float rough){
  float soft=.02+rough*.5;
  vec3 sky=mix(fogColor,skyColor*vec3(.62,.72,.86),sqrt(max(d.y,0.)));
  sky*=1.-(.55-.45*rough)*smoothstep(-.03-soft,.0,d.y)*(1.-smoothstep(.05,.10+soft,d.y));
  sky+=lampColor*(.5*smoothstep(.35,.0,abs(d.y-.06)));
  return mix(groundColor,sky,smoothstep(-soft,soft,d.y));
}
float highlight(vec3 n,vec3 v,vec3 l,float rough){
  vec3 h=normalize(l+v);float a=rough*rough,a2=a*a,nh=max(dot(n,h),0.),nl=max(dot(n,l),0.),lh=max(dot(l,h),.05),q=nh*nh*(a2-1.)+1.;
  return min(a2/(q*q)*.25/(lh*lh*(rough+.5))*nl,30.);
}
#ifdef SHINE
${SHINE}
#endif
#ifdef RIVETS
varying vec4 vRest;
${RIVETS}
#endif
SPECIAL_PARS
void main(){
  lampColor=floodColor*vFlood;groundColor=groundSky+groundLamp*vFlood;vec3 daylight=groundSky;bool shiny=false;
  #ifdef SHINE
  shiny=shine>.5;if(shiny){groundColor*=groundTone;daylight*=groundTone;}
  #endif
  vec4 base=vec4(tint,1.);
  #ifdef MAP
  base*=texture2D(map,vUv);
  #endif
  #if defined(OCCLUSION_COLOR)||defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
  base.rgb*=vColor.rgb;
  #endif
  float open=1.,rough=roughness,metal=metalness;
  #ifdef SURFACE
  rough=vSurface.x;metal=vSurface.y;open=vSurface.z;
  int riveted=int(metal*255.+.5);if(metal<.022)metal=0.; // paint: see RIVETED
  #endif
  #ifdef OCCLUSION_MAP
  open*=texture2D(occlusionMap,vUv).r;
  #endif
  #ifdef GEAR_DOORS
  open=mix(base.a,open,vShut); // the picture is that of the parked aircraft, where these doors hang open
  #elif defined(OCCLUSION_ALPHA)
  open*=base.a;
  #endif
  #ifdef OCCLUSION_COLOR
  open*=vOpen;
  #endif
  vec3 n=normalize(vNormal);
  #ifdef DOUBLE_SIDED
  if(!gl_FrontFacing)n=-n;
  #endif
  vec3 toEye=cameraPosition-vWorld;float dist=length(toEye);vec3 v=toEye/dist;
  float up=smoothstep(.3,.95,n.y)*wet,coat=0.;vec3 bent=n;
  #ifdef SHINE
  float spread=0.;
  if(shiny)coat=metal<.02&&abs(rough-${PAINT.was.toFixed(3)})<.004?1.:0.;
  // Rubber, dull paint and plastic keep the plain gradient, which costs less; at the medium quality rough metal too, as fan blades.
  shiny=shiny&&(coat>.5||metal>.5&&(shine>1.5||rough<.35));
  if(shiny){
    float bend=length(fwidth(n));
    if(coat>.5)rough=mix(${PAINT.rough.toFixed(3)},${PAINT.belly.toFixed(3)},smoothstep(-.35,-.9,n.y));
    if(metal>.9&&rough<.15)base.rgb=vec3(.62,.63,.65)*mix(.55,1.,base.a); // chrome has no paint of its own
    // Skin on frames. The lip and the cowls of the engines and the wings have none, so the medium quality saves it there.
    vec3 s=(uBeamFrame*vec4(vWorld,1.)).xyz;float px=length(fwidth(vWorld));
    if(shine>1.5||coat>.5&&abs(s.z)<3.&&px<.25){vec3 g=waves(s,px)*mat3(uBeamFrame);bent=normalize(n+g-n*dot(g,n));}
    #ifdef RIVETS
    if(shine>1.5){vec3 step_=fwidth(vRest.xyz);if(riveted>0&&coat>.5)base.rgb*=1.-rivets(riveted,vRest.xyz,vRest.w,step_)*vec3(.9,1.,1.1);}
    #endif
    spread=2.*bend;rough=sqrt(sqrt(min(rough*rough*rough*rough+.25*bend*bend,1.))); // where the surface turns within a pixel its highlight is wider, or it would glitter
  }
  #endif
  base.rgb*=1.-.22*wet*(1.-coat);rough=min(rough,mix(rough,.12+rough*.35,max(up,.35*wet))); // paint does not get darker when it is wet
  float shade=lightReaches(),sunlit=mix(shade,1.,shadowFromLamp),lamplit=mix(1.,shade,shadowFromLamp);
  float nl=max(dot(n,sunDirection),0.);
  vec3 lamp=lampColor*((max(dot(n,lampDirection),0.)*lamplit*.6+max(dot(n,lampDirection2),0.)*.35)*mix(open,1.,.35)+.10*open);
  vec3 lit=sunColor*(nl*sunlit)+mix(groundColor,skyColor,n.y*.5+.5)*open+daylight*((.5-.5*n.y)*(1.-open)*${UNDERNEATH.toFixed(3)})+lamp+shipLight(vWorld,n)*mix(open,1.,.4);
  #ifdef SPOTS
  if(spotsOn)for(int i=0;i<SPOTS;i++){
    // Brightness falls with distance and towards the edge of the cone; spotColor is what arrives one metre away.
    vec3 l=spotFrom[i]-vWorld;float d2=max(dot(l,l),.25);l*=inversesqrt(d2);
    lit+=spotColor[i]*(max(dot(n,l),0.)/(d2+spotCone[i].z)*smoothstep(spotCone[i].x,spotCone[i].y,-dot(l,normalize(spotTo[i]-spotFrom[i]))));
  }
  #endif
  vec3 mirror=mix(vec3(mix(.04,${PAINT.mirrored.toFixed(3)},coat)),base.rgb,metal);
  float nv=clamp(dot(bent,v),0.,1.);
  vec3 fresnel=mirror+(max(vec3(1.-rough),mirror)-mirror)*pow(1.-nv,5.-coat*${PAINT.wider.toFixed(1)});
  vec3 r=reflect(-v,bent);
  float seen=clamp(pow(nv+open,exp2(-6.*rough-1.))-1.+open,0.,1.);
  vec3 c=base.rgb*(1.-metal)*lit,around_;
  #ifdef SHINE
  if(shiny){
    around_=shining(vWorld,r,rough,spread);c*=1.-fresnel*seen;
    if(lampColor.g>.001)c+=mirror*lampColor*(highlight(bent,v,lampDirection2,rough)*.35);
  }else
  #endif
  around_=surroundings(r,rough);
  c+=around_*fresnel*seen;
  if(sunColor.g>.0)c+=mirror*sunColor*(highlight(bent,v,sunDirection,max(rough,.09))*sunlit);
  if(lampColor.g>.0)c+=mirror*lampColor*(highlight(bent,v,lampDirection,shiny?rough:max(rough,.16))*lamplit*.5);
  #ifdef LAMPS
  if(vLamp>0)c+=lamps[vLamp-1]*base.rgb;
  #endif
  SPECIAL_COLOUR
  c=mix(fogColor,c,exp(-dist*haze));
  gl_FragColor=vec4(c,1.);
  #ifdef GLASS
  // Glass shows its reflection and hides what is behind it by a fixed share.
  gl_FragColor.a=clamp(GLASS+max(fresnel.r,max(fresnel.g,fresnel.b)),0.,1.);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * map: colour texture. occlusion: false, "alpha" (alpha of map), "color" (alpha of the vertex attribute `color`)
 *   or a texture whose red channel is used. vertexColors: `color` multiplies the map.
 * surface: true when the geometry has the attribute `surface`, four normalised bytes:
 *   roughness, metalness, lamp number (0 none, k lights up with lamps[k-1]), occlusion.
 * gearShut: with surface and occlusion "alpha", a THREE.Vector3 with how far the doors on the nose, left and right leg
 *   are shut, 0 to 1. Where the fourth byte of `surface` is not 255 it is the light on the outer skin of such a door when
 *   shut, and the third byte is the number of its gear instead of a lamp.
 * lamps: array of THREE.Vector3, shared with whoever switches them; needs `surface`.
 * spots: {from, to, color, cone} arrays of THREE.Vector3 of one length, cone: cosines of its edge and of its full light, and how slowly it falls off, m², and on:{value:boolean}: small floodlights on the aircraft.
 * roughness, metalness, tint: used where there is no surface attribute or map.
 * glass: false, or the share of the background it hides (0 to 1); such a material is drawn last.
 * shine: true for paint and metal that show their surroundings, see outside-shine.mjs.
 * restPlaces: for a BatchedMesh with surface and shine that may have rows of rivets at the highest quality, see outside-rivets-logic.mjs: a texture of floats,
 *   one pixel for each instance: where its origin lies while every part rests, and its scale. rivets: whether they are on now; without they are not even compiled.
 * InstancedMesh and BatchedMesh are recognised by three.js, nothing has to be set for them.
 * vertex: {uniforms, pars, begin}: GLSL put before main() and right after `transformed` and `objectNormal` are read,
 *   for example to blend poses. Give the shadow material the same object.
 * special: {uniforms, pars, colour}: GLSL for surfaces that look like nothing else: functions put before main(), and a
 *   statement that may replace the colour `c` before haze is added, see cockpit-glass.mjs.
 */
export function createOutsideMaterial({map=null,occlusion=false,surface=false,gearShut=null,lamps=null,spots=null,roughness=.6,metalness=0,tint=0xffffff,
  glass=false,shine=false,restPlaces=null,rivets=false,doubleSided=false,vertexColors=false,vertex=null,special=null}={},uniforms){
  const defines={},own={roughness:number(roughness),metalness:number(metalness),tint:{value:new THREE.Color(tint)}};
  if(map){defines.MAP=1;own.map={value:map};}
  if(occlusion==="alpha")defines.OCCLUSION_ALPHA=1;
  else if(occlusion==="color")defines.OCCLUSION_COLOR=1;
  else if(occlusion){defines.OCCLUSION_MAP=1;own.occlusionMap={value:occlusion};}
  if(surface)defines.SURFACE=1;
  if(shine)defines.SHINE=1;
  if(restPlaces){own.restPlaces={value:restPlaces};if(rivets)defines.RIVETS=1;}
  if(gearShut){defines.GEAR_DOORS=1;own.gearShut={value:gearShut};}
  if(surface&&lamps?.length){defines.LAMPS=lamps.length;own.lamps={value:lamps};}
  if(spots){defines.SPOTS=spots.from.length;own.spotFrom={value:spots.from};own.spotTo={value:spots.to};own.spotColor={value:spots.color};own.spotCone={value:spots.cone};own.spotsOn=spots.on;}
  if(doubleSided)defines.DOUBLE_SIDED=1;
  if(glass!==false)defines.GLASS=Number(glass).toFixed(3);
  const material=new THREE.ShaderMaterial({
    defines,uniforms:{...uniforms,...own,...vertex?.uniforms,...special?.uniforms},vertexColors,
    vertexShader:VERTEX.replace("PARS",vertex?.pars||"").replace("BEGIN",vertex?.begin||""),
    fragmentShader:FRAGMENT.replace("SPECIAL_PARS",special?.pars||"").replace("SPECIAL_COLOUR",special?.colour||""),
    side:doubleSided?THREE.DoubleSide:THREE.FrontSide,transparent:glass!==false,depthWrite:glass===false
  });
  return material;
}
/** Depth only, for the shadow map. Pass the same `vertex` as the visible material. */
export function createShadowMaterial({vertex=null}={}){
  return new THREE.ShaderMaterial({
    uniforms:{...vertex?.uniforms},colorWrite:false,side:THREE.DoubleSide,
    vertexShader:`#include <common>\n#include <batching_pars_vertex>\n${vertex?.pars||""}\nvoid main(){${PLACE.replace("BEGIN",vertex?.begin||"")}\ngl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:"void main(){gl_FragColor=vec4(1.);}"
  });
}
