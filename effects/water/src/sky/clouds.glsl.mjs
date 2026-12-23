// SPDX-License-Identifier: GPL-2.0-only
// Shape of the clouds, shared by the marched clouds and by the baked pictures of the cheap ones. Written for this project.
export const SHAPE_METRES=2300,DETAIL_METRES=410;
/** Bakes one slice of the repeating 3D noise. r: big billows, g: small billows. Integer hash, so every GPU makes the same clouds. */
export const NOISE_FS=/*glsl*/`in vec2 vUv;uniform float uSlice;
vec3 point(ivec3 c,int n,uint k){c=((c%n)+n)%n;uvec3 q=uvec3(c)*uvec3(1597334673u,3812015801u,2798796415u);uint h=(q.x^q.y^q.z)+k*2654435769u;h=(h^(h>>16))*2246822519u;h^=h>>13;uvec3 r=uvec3(h,h*1664525u+1013904223u,h*22695477u+1u);r^=r>>15;return vec3(r&65535u)/65535.;}
float cells(vec3 p,int n,uint k){p*=float(n);ivec3 i=ivec3(floor(p));vec3 f=fract(p);float d=1.;for(int z=-1;z<2;z++)for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ivec3 o=ivec3(x,y,z);vec3 v=vec3(o)+point(i+o,n,k)-f;d=min(d,dot(v,v));}return 1.-sqrt(d);}
void main(){vec3 p=vec3(vUv,uSlice);
  float a=cells(p,4,1u)*.58+cells(p,9,2u)*.28+cells(p,19,3u)*.14,b=cells(p,6,4u)*.55+cells(p,13,5u)*.30+cells(p,27,6u)*.15;
  color=vec4(clamp((a-.18)*1.45,0.,1.),clamp((b-.18)*1.45,0.,1.),0.,1.);}`;
/** Streaks of ice cloud, repeating in both directions. */
export const CIRRUS_FS=/*glsl*/`in vec2 vUv;
float h2(ivec2 c,ivec2 n,uint k){c=((c%n)+n)%n;uint h=uint(c.x)*1597334673u^uint(c.y)*3812015801u^k*2654435769u;h=(h^(h>>16))*2246822519u;h^=h>>13;return float(h&65535u)/65535.;}
float v2(vec2 p,ivec2 n,uint k){p*=vec2(n);ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i,n,k),h2(i+ivec2(1,0),n,k),f.x),mix(h2(i+ivec2(0,1),n,k),h2(i+1,n,k),f.x),f.y);}
float turb(vec2 p,ivec2 n,uint k){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*v2(p,n,k+uint(i));n*=2;a*=.5;}return s;}
void main(){vec2 p=vUv,w=vec2(turb(p,ivec2(3),1u),turb(p,ivec2(3),9u))-.5,q=p+w*.20;
  float fine=turb(q+vec2(0.,turb(p,ivec2(5),17u)*.05),ivec2(3,34),25u),mass=smoothstep(.38,.72,turb(p+w*.1,ivec2(4),41u)),puff=turb(p+w*.04,ivec2(46,40),57u);
  color=vec4(clamp(mass*(fine-.30)*2.2,0.,1.),clamp(smoothstep(.42,.78,puff)*smoothstep(.45,.65,turb(p,ivec2(5),71u)),0.,1.),turb(p,ivec2(9),83u),1.);}`;
export const CLOUD=/*glsl*/`
uniform highp sampler3D uShape;
/** Above 0 inside the cover that cloudOver() and the ground shadows use; about one per 1,000 m. */
float amountAt(vec2 xz,float lod){return textureLod(uCloudMap,(xz-uCloudMove.xy)*${(1/24000).toFixed(9)},lod).r-1.+uCloud.x;}
/** Leans and twists the columns of the map with height; without it every cloud has upright walls. At most 130 m, so the shadows still fit. */
vec2 twist(vec2 xz,float up){vec2 q=xz-uCloudMove.xy;return xz+vec2(sin(q.y*.0047+up*.0052),cos(q.x*.0041-up*.0044))*(45.+85.*clamp(up*.002,0.,1.));}
/** How far the billows stick out, metres. up: metres above the cloud base. */
float billow(vec3 p,float up,float lod){
  float soft=clamp(up*.004,.22,1.);
  return (textureLod(uShape,p*${(1/SHAPE_METRES).toFixed(9)},lod).r-.62)*430.*soft;
}
float crumble(vec3 p,float lod){return (textureLod(uShape,p*${(1/DETAIL_METRES).toFixed(9)},lod).g-.55)*105.;}
/** Metres inside the plain body: a dome over the covered place, flat below. Height does not follow the cover one to one: that makes cones. */
float body(float a,float up,float thick,float tall){
  float m=clamp(a*3.4,0.,1.),roof=thick*(1.-(1.-m)*(1.-m))*tall;
  return min(min(a*1150.-12.-max(up-150.,0.)*.16,(roof-up)*.8),up*.9);
}
`;
export const LIGHT=/*glsl*/`
uniform vec4 uKey;      // light from the sun or the moon at the height of the clouds; w: 1 sun, 0 moon
uniform vec3 uKeyDir;
float hg(float c,float g){float k=1.+g*g-2.*g*c;return (1.-g*g)/(k*sqrt(k));} // 1 for g = 0
/** Light scattered many times, by three ever softer and wider parts. tau: thickness towards the light. */
float scattered(float tau,vec3 ph){return ph.x*exp(-tau*1.3)*.38+ph.y*exp(-tau*.42)*.34+ph.z*exp(-tau*.15)*.21;}
vec3 phases(float c){return vec3(mix(hg(c,-.18),hg(c,.86),.62),mix(hg(c,-.12),hg(c,.52),.6),1.);}
/** Light from everywhere else. up: metres above the base; deep 0..1: how much cloud is around. */
vec3 around(float up,float thick){
  float h=clamp(up/min(thick,900.),0.,1.);
  vec3 ground=(uKey.rgb*max(uKeyDir.y,0.)*.065*(1.-uOvercast.w)+uAmbient.rgb*.10)*vec3(1.,.97,.86);
  return uAmbient.rgb*mix(.20,.84,h*(2.-h))+ground*(1.-h)+uGlow.rgb*(1.-h)*vec3(.98,.90,.82);
}`;
