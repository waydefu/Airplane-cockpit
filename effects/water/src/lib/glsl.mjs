// SPDX-License-Identifier: GPL-2.0-only
// Shader code every sample gets for free: the state (uniform blocks), sky, air, cloud shadow, noise and the way to the screen.
const F=(x,d=6)=>Number(x).toFixed(d);
/** Two uniform blocks, all vec4 or mat4, filled by frame.mjs. World: once a picture. View: main, small and mirror each have their own. */
export const WORLD_FIELDS=Object.freeze([
  ["uClock","time s (starts again at 3600), step s, Taiwan hours 0..24, frame number"],
  ["uSun","direction to the sun, sine of its elevation in w"],
  ["uSunColor","sunlight for albedo, 0 under a closed sky; w night 0..1"],
  ["uMoon","direction to the moon, lit share of its disc in w"],
  ["uMoonColor","moonlight for albedo; w stars 0..1"],
  ["uAmbient","light from everywhere, for albedo; w exposure"],
  ["uOvercast","colour of the closed sky; w how closed 0..1"],
  ["uGlow","glow of the town on the haze; w sky table coordinate"],
  ["uHaze","extinction per metre red, green, blue; w visibility m"],
  ["uFog","fog layer: top m, extinction per metre inside; z, w: how far the kept mirror picture has moved, share of the picture"],
  ["uCloud","cover 0..1, base m, top m, storm 0..1"],
  ["uCloudMove","drift of the cloud map x and z m; z, w: wind m/s"],
  ["uWet","wetness 0..1, puddles 0..1, rain 0..1, gust 0..1"],
  ["uLamps","street lamps 0..1, share of lit windows 0..1, strength of the mirror picture 0..1, share of the far curtain of rain 0..1"],
  ["uFlash","direction to the lightning, brightness 0..1 in w"],
  ["uStarX","equatorial to world, row east"],["uStarY","row up"],["uStarZ","row south"]
]);
export const VIEW_FIELDS=Object.freeze([
  ["uViewProjection","mat4 world to clip"],["uView","mat4 world to eye"],["uInner","mat4 flight deck to clip"],
  ["uEye","eye in the world; w pixels per radian in the middle of the picture"],
  ["uRight","right of the eye; w tangent of half the horizontal field"],["uUp","up of the eye; w tangent of half the vertical field"],["uAhead","ahead of the eye; w near plane m"],
  ["uSize","picture width and height in pixels, 1/width, 1/height"],
  ["uKind","0 main, 1 small, 2 mirror; far plane m; side of this picture as a share of the canvas; 0"]
]);
const block=(name,fields)=>`layout(std140) uniform ${name}{\n${fields.map(([n,d])=>`  highp ${/^mat4/.test(d)?"mat4":"vec4"} ${n}; // ${d}`).join("\n")}\n};`;
export const CLOUD_MAP_METRES=24000;
/** Texture units of the shared pictures; samples use FIRST_FREE_UNIT and up. */
export const UNITS=Object.freeze({uSkyTable:0,uCloudMap:1,uNoise:2,uSmall:3,uSmallDepth:4,uMirror:5,uOutside:12});
export const FIRST_FREE_UNIT=6;
const RAIN_SHARE=.15;
export const commonGLSL=({skyW,skyH,skyD})=>/*glsl*/`
precision highp float;precision highp int;precision highp sampler3D;
${block("World",WORLD_FIELDS)}
${block("View",VIEW_FIELDS)}
uniform highp sampler3D uSkyTable;
uniform sampler2D uCloudMap;   // r: cumulus field spread evenly over 0..1, g: finer field; repeats every ${CLOUD_MAP_METRES} m
uniform sampler2D uNoise;      // rgba white noise, 256 texels, repeats
uniform sampler2D uSmall;      // the outside at a quarter of the resolution, already for the screen; only if a sample asks for it
uniform highp sampler2D uSmallDepth;
uniform sampler2D uOutside;    // the finished outside when it is drawn into a picture of its own
uniform sampler2D uMirror;     // the same mirrored in y = 0, only things that said inMirror
const float PI=3.14159265;
/** A smooth step that falls: 1 below b, 0 above a (a > b). smoothstep() itself is undefined when its edges are turned round. */
float fall(float a,float b,float x){return 1.-smoothstep(b,a,x);}
/** x to the fifth, 0 for the hair below zero that 1 - dot() can give; pow() of a negative number is NaN on many phones. */
float sq(float x){return x*x;}
float pow5(float x){x=max(x,0.);float y=x*x;return y*y*x;}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hash13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
float noise2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+1.),f.x),f.y);}
/** Even screen-door noise, 0..1, for jitter. */
float dither(vec2 px){return fract(52.9829189*fract(dot(px,vec2(.06711056,.00583715))));}
/** Light of the sky from a direction, without sun disc and clouds, exposed. Below the horizon it stays that of the horizon. */
vec3 skyAt(vec3 d){
  float h=max(length(d.xz),1e-4),c=clamp(dot(d.xz,uSun.xz)/(h*max(length(uSun.xz),1e-4)),-1.,1.),e=clamp(d.y,0.,1.);
  vec3 uvw=vec3(sqrt(acos(c)*${F(1/Math.PI)}),sqrt(asin(e)*${F(2/Math.PI)}),uGlow.w)*vec3(${F((skyW-1)/skyW)},${F((skyH-1)/skyH)},${F((skyD-1)/skyD)})+vec3(${F(.5/skyW)},${F(.5/skyH)},${F(.5/skyD)});
  vec3 s=textureLod(uSkyTable,uvw,0.).rgb*uAmbient.w;
  s=mix(s,uOvercast.rgb*(.80+.34*e),uOvercast.w);
  float near=max(dot(d,uFlash.xyz),0.);
  return s+uGlow.rgb*(.10+exp(-e*7.))+vec3(.62,.72,1.)*(uFlash.w*(.035+.30*pow(near,8.)));
}
/** What is left of light from a place (rgb 0..1) on its way to the eye: haze that thins out upwards, and a fog layer on the ground. */
vec3 airTo(vec3 p){
  float dist=distance(p,uEye.xyz),a=max(min(p.y,uEye.y),0.),b=max(max(p.y,uEye.y),0.);
  const float H=1400.;float thin=b-a<1.?exp(-a/H):H*(exp(-a/H)-exp(-b/H))/(b-a);
  float under=uFog.x<=0.?0.:b-a<1.?step(a,uFog.x):clamp((uFog.x-a)/(b-a),0.,1.);
  return exp(-dist*(uHaze.rgb*thin+uFog.y*under));
}
/** Colour of that air. */
vec3 airColor(vec3 p){vec3 d=p-uEye.xyz;return skyAt(normalize(vec3(d.x,max(d.y,length(d.xz)*.035),d.z)));}
vec3 withAir(vec3 c,vec3 p){vec3 t=airTo(p);return c*t+airColor(p)*(1.-t);}
/** Cumulus above a place of the ground plan, 0..1; uCloud.x of the sky is above zero. */
float cloudOver(vec2 xz){float n=textureLod(uCloudMap,(xz-uCloudMove.xy)*${F(1/CLOUD_MAP_METRES,9)},0.).r,c=uCloud.x;return smoothstep(1.-c,1.-c+.16,n)*step(.01,c);}
/** Share of direct sunlight that gets through the clouds to a place. The moon has no cloud shadow. */
float sunShade(vec3 p){float h=uCloud.y-p.y;if(h<0.||uSun.y<.02)return 1.;vec2 q=p.xz+uSun.xz/max(uSun.y,.05)*h;return 1.-.82*cloudOver(q)*(1.-uOvercast.w);}
/** Light falling on a surface with normal n, to be multiplied by its colour. */
vec3 lightOn(vec3 p,vec3 n){
  return uSunColor.rgb*(max(dot(n,uSun.xyz),0.)*sunShade(p))+uMoonColor.rgb*max(dot(n,uMoon.xyz),0.)+uAmbient.rgb*(.72+.28*n.y)
    +vec3(.62,.72,1.)*(uFlash.w*(.10+.35*max(dot(n,uFlash.xyz),0.)));
}
/** Exposed light to screen colour: ACES as fitted by Stephen Hill (MIT), exposure 1.2 as in the viewer, then sRGB. Last line of every shader. */
vec3 toScreen(vec3 c){
  c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*(c*2.);
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);
  c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  return c+(hash12(gl_FragCoord.xy)-.5)/255.;
}
/** The rain in the air taken as one even layer: its colour on the screen; w: the share it covers, the mean of what weather.mjs draws. */
vec4 rainLayer(){return vec4(toScreen(skyAt(vec3(uAhead.x,.3,uAhead.z))*1.12+vec3(.62,.72,1.)*(uFlash.w*.3)+uGlow.rgb*.8),${F(RAIN_SHARE,3)}*uWet.z*uLamps.w);}
`.replace("(hash12(gl_FragCoord.xy)-.5)","DITHER");
/** gl_FragCoord does not exist in vertex shaders. */
export const forStage=(common,fragment)=>common.replace("DITHER",fragment?"(hash12(gl_FragCoord.xy)-.5)":"0.");
/** World direction of a pixel, for full-screen triangles (vUv 0..1). */
export const RAY=/*glsl*/`vec3 rayAt(vec2 uv){vec2 q=uv*2.-1.;return normalize(uAhead.xyz+uRight.xyz*(q.x*uRight.w)+uUp.xyz*(q.y*uUp.w));}`;
export const FULLSCREEN_VS=/*glsl*/`out vec2 vUv;uniform float uDepth;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUv=p*.5+.5;gl_Position=vec4(p,uDepth,1.);}`;
