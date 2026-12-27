// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the real ground and the sea around it: land.mjs makes the materials from them. Light, air and sky are those of
// all other scenery (SCENERY_PARS in environment-shaders.mjs).
import {DEPTH,under} from "./depth-steps.mjs";
import {SCENERY_PARS,FINISH} from "./environment-shaders.mjs";
import {SHIP_LIGHT} from "./ship-light-logic.mjs";
import {FLOOD_LIGHT} from "./environment-outside.mjs";
import {TURF_ON} from "./grass.mjs";
import {FAR_DEPTH} from "./sky-shaders.mjs";
import {SIGHT_RADIUS} from "./region-logic.mjs";
import {MESH,STEP,LOWEST,SHADE,SKY_LEAST,SEA_COLOUR} from "./land-surface-logic.mjs";
import {PERIOD,SIZE} from "./land-detail-logic.mjs";
import {SLOPE} from "./pavement-logic.mjs";
import {LAWN,PALE_END} from "./airport-fence-logic.mjs";

const f=x=>x.toFixed(6);
/** Positions are metres from the eye, so that nothing trembles far away from the airport: only the camera's direction is used. */
const PLACE=/*glsl*/`${FAR_DEPTH}
vec4 seen(vec3 fromEye){
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*fromEye,1.);
  farDepth(p); // the farthest hills lie beyond the depth range
  return p;
}
/** Colour of the air before the ground: that of the horizon behind it. Looking down, or from high up, the sun is not behind the air any more. */
vec3 airOver(vec3 fromEye){
  float along=length(fromEye.xz),k=max(smoothstep(.02,.40,-fromEye.y/max(along,1.)),.85*smoothstep(1000.,6000.,-fromEye.y));vec2 way=fromEye.xz/max(along,1.);
  vec3 c=skyAt(normalize(vec3(way.x,.035,way.y)));
  return k>0.?mix(c,skyAt(normalize(vec3(-uSunAz.y,.035,uSunAz.x))),k):c;
}
float sunk(vec2 fromEye){return dot(fromEye,fromEye)*${f(1/(2*SIGHT_RADIUS)*1e6)}*1e-6;}`;
/** Rivers and sea: sky mirrored in small waves, the sun glittering, the colour of the water below. kind: 0 river, 1 sea. */
const WATER=/*glsl*/`
uniform sampler2D uRelief;uniform float uTime;uniform vec2 uWaveMove;
vec3 water(vec3 view,float dist,vec2 at,float kind){
  float near=exp(-dist*.0004),t=uTime;
  vec2 ripple=vec2(texture2D(uRelief,at*1.9+uWaveMove*t).a-texture2D(uRelief,at*1.9+uWaveMove*t+vec2(.004,0.)).a,texture2D(uRelief,at.yx*1.3-uWaveMove*t*.8).a-.497)*near;
  vec3 n=normalize(vec3(ripple.x*.5,1.,ripple.y*.28));
  float down=max(-view.y,.0005),rough=.02+.05*uOver+.02*kind;
  // Waves turn towards the eye at grazing angles: the sea near the horizon is never a perfect mirror.
  float fresnel=.02+.98*pow(1.-clamp(down+rough*2.2,0.,1.),5.)*(1.-.35*kind);
  vec3 up=reflect(view,n);up.y=abs(up.y)+rough*1.6;vec3 c=skyAt(normalize(up))*fresnel;
  vec3 deep=mix(vec3(.022,.038,.038),vec3(.012,.033,.043),kind);
  c+=deep*(uSun*max(uSunDir.y,0.)+uAmb);
  vec3 h=normalize(uSunDir-view);float hy=max(dot(h,n),.02),t2=(1.-hy*hy)/(hy*hy),width=rough*.9;
  c+=uSun*(3.1416*fresnel*min(exp(-t2/width)/(12.6*width*hy*hy*hy*hy*max(down,.06)),14.)*step(0.,uSunDir.y));
  return c;
}`;

/** Metres after which the numbers in uPlace start again, and the waves made from them fit a whole number of times. */
export const ROUND=10240;
/**
 * The mesh is one patch of a tile. aTile: place of the tile's north-west corner (x, z) from the anchor, size, layer.
 * aPatch: column and row of the patch in it, its share of the tile's width; 0 stays, 1 comes, -1 goes.
 */
export const LAND_VS=/*glsl*/`${SCENERY_PARS}${PLACE}
attribute vec4 aTile,aPatch;uniform highp usampler2DArray uHeights;
uniform vec3 uAnchor;uniform vec2 uEast,uSouth,uPlace;uniform float uGroundY;uniform vec4 uFlat,uField;uniform vec2 uFieldAxis;
varying vec2 vUv;varying vec3 vRel,vFog;flat varying float vLayer,vFade;varying float vHeight;varying vec3 vPattern;
void main(){
  // position: x and z from 0 to 1 across the tile, y is 1 for the skirt that hides the gap to a neighbour with another mesh.
  // Only the rim of the tile has one: between two patches of a tile there is no gap.
  vec2 on=(aPatch.xy+position.xz)*aPatch.z;float skirt=position.y*step(min(min(on.x,on.y),min(1.-on.x,1.-on.y)),0.);
  vUv=on;vLayer=aTile.w;vFade=aPatch.w;
  float h=float(texelFetch(uHeights,ivec3(on*${f(MESH-1)}+.5,int(aTile.w+.5)),0).r)*${f(STEP)}+${f(LOWEST)};vHeight=h;
  vec2 here=aTile.xy+(uEast*on.x+uSouth*on.y)*aTile.z,at=uAnchor.xz+here;
  // The pattern is bent in long waves, so that its repetition does not show as a grid. The third number: how bright a quarter is at night.
  vec2 way=(uPlace+vec2(dot(here,uEast),dot(here,uSouth)))*${f(2*Math.PI/ROUND)};
  vPattern=vec3((uPlace+vec2(dot(here,uEast),dot(here,uSouth))+90.*sin(way.yx*4.+vec2(.7,2.1))+60.*sin(way.yx*7.+vec2(4.,1.3)))*${f(1/PERIOD)},
    .8+.35*sin(way.x*5.+1.)*sin(way.y*6.+2.)+.4*sin(way.x*3.+way.y*4.));
  float y=h;
  // The pavement of the airport is a picture of its own: around it the ground is level, and under it lower (uFlat: middle from the eye, level height, on).
  // on is 2 once the pavement is drawn as it lies (pavement.mjs): then the whole airport is level, half a metre under it, from any height.
  float r=length(at-uFlat.xy);
  float field=0.;
  if(uFlat.w>1.5){vec2 q=at-uField.xy;q=abs(vec2(dot(q,uFieldAxis),q.y*uFieldAxis.x-q.x*uFieldAxis.y))-uField.zw;field=1.-smoothstep(60.,260.,max(q.x,q.y));y=mix(y,uFlat.z-${f(SLOPE.drop)},field);}
  else if(uFlat.w>0.)y=mix(min(y,uFlat.z)-2.5*(1.-smoothstep(660.,720.,r)),y,smoothstep(940.,1100.,r));
  vRel=vec3(at.x,uAnchor.y+uGroundY+y-sunk(at)-skirt*(aTile.z*.012+3.),at.y);
  vFog=airOver(vRel);
  gl_Position=seen(vRel);if(field>0.){${under(DEPTH.land+"*field")}gl_Position.z=min(gl_Position.z,gl_Position.w*.999985);} // not beyond the range, and before the sea
}`;
/** lawnAt() of airport-fence-logic.mjs: how much of the airfield is lawn, at a place along and beside the runway. */
const LAWN_ON=/*glsl*/`uniform vec2 uLawn[${LAWN.count}];
float lawnAt(vec2 p){
  float at=clamp((p.x+${f(-LAWN.from)})*${f(1/LAWN.step)},0.,${f(LAWN.count-1.001)});int i=int(at);vec2 ends=mix(uLawn[i],uLawn[i+1],fract(at)),pale=max(vec2(0.),abs(p-vec2(${f(PALE_END.u)},${f(PALE_END.v)}))-vec2(${PALE_END.half.map(f)}));
  return smoothstep(0.,${f(LAWN.soft)},min(min(ends.x-p.y,p.y-ends.y),p.x+${f(-LAWN.west)}))*smoothstep(0.,${f(PALE_END.soft)},length(pale));
}`;
export const LAND_FS=/*glsl*/`${SCENERY_PARS}${SHIP_LIGHT}${WATER}uniform float uFine;${TURF_ON}${FLOOD_LIGHT}${LAWN_ON}
precision highp sampler2DArray;
uniform sampler2DArray uColor,uSurface;uniform sampler2D uLamps;uniform vec2 uEast,uSouth,uFieldAxis;uniform vec4 uField;uniform vec3 uRunway;uniform float uGain,uFadeNow;
varying vec2 vUv;varying vec3 vRel,vFog,vPattern;flat varying float vLayer,vFade;varying float vHeight;
/** Share of a pixel w wide at x that a stripe from -half to half covers. */
float stripe(float x,float wide,float w){return max(0.,min(x+w*.5,wide)-max(x-w*.5,-wide))/w;}
/** Runway: grey with white paint. q: along and across from its middle, w: size of a pixel there; alpha: how much of it is runway. */
vec4 runway(vec2 q,vec2 w){
  float to=uRunway.y-abs(q.x),side=abs(q.y);
  float paint=stripe(side-uRunway.z+1.2,.45,w.y)+stripe(mod(q.x,50.)-25.,15.,w.x)*stripe(q.y,.45,w.y)
    +stripe(to-21.,15.,w.x)*mix(stripe(mod(side,3.6)-1.8,.9,min(w.y,3.6)),.5,smoothstep(1.8,3.6,w.y))*step(side,uRunway.z-3.)
    +stripe(to-430.,30.,w.x)*stripe(side-14.,4.,w.y);
  return vec4(mix(vec3(.068,.070,.074),vec3(.55),min(paint,1.)),stripe(q.x,uRunway.y,w.x)*stripe(q.y,uRunway.z,w.y));
}
void main(){
  #ifdef FADE
  // Old and new share the points of the picture: what one leaves out the other draws, so there is never a hole.
  float point=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
  if(vFade>0.?point>=uFadeNow:point<uFadeNow)discard;
  #endif
  float dist=length(vRel);vec3 view=vRel/dist,at=vec3(vUv,vLayer);
  // One look for four things (land-surface-logic.mjs): slope, trees or houses, water or shade.
  vec4 ground=texture(uSurface,at);vec2 pattern=vPattern.xy;
  float edge=clamp(fwidth(ground.a)*.75,.04,.25),wet=smoothstep(.5-edge,.5+edge,ground.a);
  vec2 q=vRel.xz-uField.xy;q=vec2(dot(q,uFieldAxis),q.y*uFieldAxis.x-q.x*uFieldAxis.y);vec2 fineness=max(fwidth(q),vec2(.05));
  vec3 c=vec3(0.);
  if(wet<.999){
    vec3 a=texture(uColor,at).rgb*uGain;vec2 s=ground.rg*2.-1.;
    vec3 n=vec3(uEast*s.x+uSouth*s.y,sqrt(max(1.-dot(s,s),.04))).xzy;
    float trees=max(0.,ground.b*2.-1.),houses=max(0.,1.-ground.b*2.),sky=1.-${f((1-SKY_LEAST)/SHADE)}*max(0.,min(ground.a,.5-ground.a));
    // The runway and the aprons count as built up, but nobody lives there.
    vec2 past=abs(q)-uField.zw;float town=smoothstep(0.,40.,max(past.x,past.y));houses*=town;
    // Within its fence the airport is level, as the pavement on it is, and a lawn; between the fence and the houses the ground stays as the satellite shows it.
    vec2 at_=q+vec2(uRunway.y,-uRunway.x);float lawn=town<1.?(1.-town)*lawnAt(at_):0.;
    n=normalize(mix(n,vec3(0.,1.,0.),lawn));sky=mix(sky,1.,lawn);
    vec4 road=vec4(0.);if(town<=0.&&uRunway.y>0.)road=runway(q-vec2(0.,uRunway.x),fineness);
    trees*=1.-road.a;a=mix(a,road.rgb,road.a);float rest=(1.-trees-houses)*(1.-.8*road.a);
    // The satellite sees a mean of ten metres. The pattern adds what is smaller: its heights throw little shadows, and
    // because the second look is blurred, streets and gaps between crowns are darker at noon as well.
    vec4 d=texture2D(uRelief,pattern);vec2 sun=uSunDir.xz/max(uSunDir.y,.22);
    vec2 aside=vec2(dot(sun,uEast),dot(sun,uSouth));float level=length(aside);aside*=min(1.,1.6/max(level,.001));
    // Within the fence it is mown grass wherever no pavement is drawn and no trees stand. Its colour is all its own: pavement.mjs goes on with the same one.
    float mown=lawn*rest;vec2 qx=dFdx(q),qy=dFdy(q);float copy_=copyFor(dFdx(pattern),dFdy(pattern));
    // What is neither trees nor houses is 128 in a byte, a little more than a half: less than two percent of either is none.
    // On open grass nothing throws a shadow, and it has a finer pattern of its own: these two looks are saved there, which pays for those of the grass; at night the one for the lamps of the town is.
    float leaves=d.r-.38,shadow=0.;
    if(uSunDir.y>0.&&trees+houses>.02){vec4 e=textureLod(uRelief,pattern+aside*${f(5/PERIOD)},copy_+${f(Math.log2(SIZE)+1.7)});shadow=clamp((e.r-d.r)*1.5,0.,1.)*trees+clamp((e.g-d.g)*4.5,0.,1.)*houses;}
    // Close to the ground the pattern is too coarse as well: the same picture once more, seven times smaller.
    vec4 fine=vec4(.38,.5,.5,.5);if(mown<.98)fine=textureLod(uRelief,pattern*7.3,copy_+${f(Math.log2(SIZE*7.3))});float close=exp(-dist*.004);
    float tone=1.+trees*leaves*.9+houses*(d.b*2.-1.)*.80+rest*(d.a*2.-1.)*.55;
    tone*=1.+close*(trees*(fine.r-.38)*.9+houses*(fine.b*2.-1.)*.30+rest*(1.-.7*road.a)*(fine.a*2.-1.)*.45);
    // Concrete and asphalt: greyer than the mean of a quarter with its parks, or roofs would look like fields.
    a=mix(a,vec3(dot(a,vec3(.30,.59,.11)))*vec3(1.03,1.,.96),houses*.65);
    a*=max(tone,.12);
    if(mown>.02)a=mix(a,turf(at_,qx,qy,vec2(dot(vRel.xz,uFieldAxis),vRel.z*uFieldAxis.x-vRel.x*uFieldAxis.y),-vRel.y,0.),mown);
    a*=1.-.30*uWet;a*=1.+houses*cos(d.b*17.+vec3(0.,1.6,3.2))*.13*smoothstep(.10,.25,d.g); // sheet roofs in several colours
    float light=max(dot(n,uSunDir),0.);
    // Crowns and walls stand upright: under a low sun they are lit when the level ground no longer is.
    light=mix(light,max(0.,(dot(n,uSunDir)+.12)/1.12),trees*.7);light+=houses*.22*(1.-uSunDir.y)*step(0.,uSunDir.y);
    c=a*(uSun*(light*(1.-.72*shadow))+uAmb*(sky*(1.-.55*shadow))+shipLight(vRel+cameraPosition,n));
    if(uLamp>0.){
      // Nobody lives on the airfield: no look for the lamps of the town there. (The place is known on both sides of the branch, so the card still finds the size.)
      vec3 lamps=vec3(0.);if(houses+town>0.)lamps=texture2D(uLamps,pattern,-.7).rgb;
      lamps*=vec3(1.,.74,.46)*max(vPattern.z,.25); // not every quarter is lit alike
      c+=(lamps*(3.2*houses+.5*rest*town*(1.-trees))+(a*.9+.010)*vec3(1.,.66,.34)*(.10*houses))*uLamp;
      if(town<1.)c+=a*floodLight(vRel.xz+cameraPosition.xz)*(uLamp*(1.-town)); // as on the pavement, or the grass would go dark along a line
    }
  }
  if(wet>.001)c=mix(c,water(view,dist,pattern,1.-smoothstep(0.,${f(SEA_COLOUR)},vHeight)),wet);
  gl_FragColor=vec4(fogged(c,vFog,dist),1.);${FINISH}
}`;

/** The sea where there are no tiles: rings around the eye out to the horizon. position: x and z metres from the eye. */
export const SEA_VS=/*glsl*/`${SCENERY_PARS}${PLACE}
uniform vec3 uAnchor;uniform vec2 uEast,uSouth,uSeaPattern;uniform float uGroundY;varying vec3 vRel,vFog;varying vec2 vAt;
void main(){
  float far=length(position.xz);
  // A little lower than the sea of the tiles, which then always covers it.
  vRel=vec3(position.x,uAnchor.y+uGroundY-far*far*${f(1/(2*SIGHT_RADIUS)*1e6)}*1e-6-3.-far*.0004,position.z);
  vAt=uSeaPattern+vec2(dot(position.xz,uEast),dot(position.xz,uSouth))*${f(1/PERIOD)};
  // Not farDepth(): that and the depth of the land at the airport (depth-steps.mjs) do not go together, and the sea came out before the land.
  // Only for a camera that sees as far as the land goes: one that ends at 2 km has one depth for all beyond, and the order there is chance.
  // It lies behind the farthest hills (END in farDepth) and the airport, and before the sky (.999995).
  vFog=airOver(vRel);gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*vRel,1.);${under(DEPTH.sea)}
  gl_Position.z=min(gl_Position.z,gl_Position.w*.99999);
}`;
export const SEA_FS=/*glsl*/`${SCENERY_PARS}${WATER}
varying vec3 vRel,vFog;varying vec2 vAt;
void main(){float dist=length(vRel);gl_FragColor=vec4(fogged(water(vRel/dist,dist,vAt,1.),vFog,dist),1.);${FINISH}}`;
