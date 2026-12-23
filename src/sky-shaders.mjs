// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the sky. The clouds were drawn beforehand by a slow program (scripts/sky) as seen from the airport: a picture of what
// comes through the layer, one of the sunlight in it and one of the skylight in it, all three grey. The colours come from
// five small tables for the present height of the sun. The pictures are laid on their layer again, so clouds drift with
// the wind and come nearer in the climb, while the colours stay where the sun is.
// Lengths are km. Directions are those of the world: -x is the nose at the stand, y is up.

const TABLES=5,ROWS=66;
export const COLOUR_SIZE=Object.freeze({width:64,height:TABLES*ROWS,tables:TABLES,rows:ROWS});
/** Side of the piece of cloud layer that repeats, see TILE below. */
export const TILE_KM=25.6;

const PLACE=/*glsl*/`
const float RE=6371.;
/** Row of the pictures and tables for a sine of elevation: closer together near the horizon. */
float rowOf(float s){float e=asin(clamp(s,0.,1.))*.63661977;return (sqrt(.1225+2.6*e)-.35)*.76923077;}
/** km along a ray that climbs with the sine \`up\` to a layer d km above the eye, on the round earth. */
float wayTo(float up,float d){float b=RE*up;return 2.*RE*d/(b+sqrt(b*b+2.*RE*d));}
/** Ground directions of a picture: towards its middle, and to the side; side -1 is the picture mirrored. */
vec2 flat_(vec3 d,vec2 turn,float side){return vec2(dot(d.xz,turn),dot(d.xz,vec2(-turn.y,turn.x))*side);}
/** Where the ray meets the layer, as a place in the picture that was made at the airport. */
vec2 over(vec2 p,float h){float r=dot(p,p),z=max(h-r*${(1/(2*6371)).toFixed(9)},0.);return vec2(atan(p.y,p.x)*.15915494+.5,rowOf(z/sqrt(r+z*z)));}`;
const PARS=/*glsl*/`
precision highp float;
varying vec3 vDir;
uniform highp sampler2D uColours;uniform vec2 uAcross;uniform vec4 uFilm; // direction of the sun on the ground; contrast, colour kept in the lights, film by colour, height of the eye
${PLACE}
float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 colourOf(highp sampler2D colours,vec2 q,float n){return textureLod(colours,vec2(q.x,(n*${ROWS}.+1.+q.y*64.)*${(1/(TABLES*ROWS)).toFixed(9)}),0.).rgb;}
/** Place in the tables. High up the thick air near the ground is left behind, so the lowest rows are not reached. */
vec2 placeIn(vec3 d){float h=max(length(d.xz),1e-4);return clamp(vec2(sqrt(acos(clamp(dot(d.xz,uAcross)/h,-1.,1.))*.31830989),rowOf(max(d.y,min(.045,uFilm.w*.009)))),vec2(.0078),vec2(.9922));}
float film(float x){return 1.-exp(-1.05*x-.25*x*x);}
/** Contrast and shoulder of a camera; ends in sRGB, with a little noise against bands. */
vec3 developed(vec3 c){
  const vec3 L=vec3(.2126,.7152,.0722);c=max(c,1e-6);
  vec3 g=c*mix(vec3(pow(dot(c,L)*5.5556,uFilm.x-1.)),pow(c*5.5556,vec3(uFilm.x-1.)),uFilm.z);
  float y=dot(g,L);vec3 a=1.-exp(-1.05*g-.25*g*g);c=clamp(mix(a,g*(film(y)/y),uFilm.y),0.,1.);
  return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c))+(grain(gl_FragCoord.xy)-.5)/255.;
}`;

/** Lies at the end of the depth range, behind everything else. */
export const SKY_VS=/*glsl*/`
varying vec3 vDir;
void main(){vDir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.999995,p.w);}`;

/** LAYER clouds of the low layer. FADE a second set of pictures comes up while the first thins out. TILE pieces for flight. NIGHT moon. */
const LOOKS=/*glsl*/`
uniform sampler2D uThrough,uLight,uFill,uHigh;uniform vec4 uDeck,uMove; // height of the layer, of the high cloud, how much high cloud, 1 or -1: mirrored; how far low and high cloud have moved
uniform vec2 uTurn;                                                    // direction of the middle of the pictures
#ifdef FADE
uniform sampler2D uThrough2,uLight2,uFill2;uniform highp sampler2D uColours2;uniform vec4 uDeck2,uMove2;uniform vec2 uTurn2;uniform float uFade;
#endif
#ifdef TILE
uniform sampler2D uTile;uniform float uTiled,uMean; // how far pieces of the layer have taken over; their average cover
#endif
uniform float uOpen; // how far the low layer is no longer overhead
#ifdef TILE
#define TILED uTiled
#else
#define TILED 0.
#endif
struct Cloud{vec3 colour;float through;};
/** Steps from pixel to pixel without the jump at the seam behind the middle: the smaller of two ways to count. */
void steps(vec2 uv,out vec2 x,out vec2 y){x=dFdx(uv);y=dFdy(uv);vec2 w=vec2(fract(uv.x+.5)-.5,uv.y),p=dFdx(w),q=dFdy(w);if(abs(p.x)<abs(x.x))x=p;if(abs(q.x)<abs(y.x))y=q;}
Cloud cloudOf(vec3 v,highp sampler2D colours,vec2 q){return Cloud(colourOf(colours,q,1.)+colourOf(colours,q,2.)*(v.g*v.g*4.)+colourOf(colours,q,3.)*v.b,v.r);}
Cloud lowCloud(sampler2D through,sampler2D light,sampler2D fill,highp sampler2D colours,vec3 d,vec2 q,vec2 turn,vec4 deck,vec2 move,float tiled){
  float up=max(d.y,0.);vec2 f=flat_(d,turn,deck.w),p=f*wayTo(up,max(deck.x-uFilm.w,.12))-move,uv=over(p,deck.x),x,y;steps(uv,x,y);
  vec3 v=vec3(textureGrad(through,uv,x,y).r,textureGrad(light,uv,x,y).r,textureGrad(fill,uv,x,y).r);
  #ifdef TILE
  if(tiled>0.){ // The same clouds from a flat piece that repeats: no longer the view from one place, so it holds however far the aircraft goes.
    vec2 at=p*${(1/TILE_KM).toFixed(9)};vec4 t=texture2D(uTile,at);float fine=texture2D(uTile,at*6.7+.31).r-uMean,o=clamp(t.r+fine*t.r*(1.-t.r)*2.6,0.,1.);
    v=mix(v,vec3(1.-o,t.g*(1.+.16*fine),v.b),tiled);
  }
  #endif
  v=mix(v,vec3(.15,.36,.5),smoothstep(.003,-.003,d.y)); // past the edge of the ground, under the horizon
  v.r=mix(v.r,1.,uOpen);
  return cloudOf(v,colours,q);
}
float highCloud(vec3 d,vec2 turn,vec4 deck,vec2 move){
  vec2 p=flat_(d,turn,deck.w)*wayTo(max(d.y,0.),max(deck.y-uFilm.w,.12))-move,uv=over(p,deck.y),x,y;steps(uv,x,y);float t=textureGrad(uHigh,uv,x,y).r;return t*t*smoothstep(-.001,.014,d.y);
}`;
const MOON=/*glsl*/`
#ifdef NIGHT
uniform vec3 uMoonDir,uMoonX,uMoonY;uniform float uMoon;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h2(i),h2(i+vec2(1,0)),q.x),mix(h2(i+vec2(0,1)),h2(i+1.),q.x),q.y);}
vec3 moon(vec3 d,float cm){
  vec2 p=vec2(dot(d,uMoonX),dot(d,uMoonY))/.0072;float r=dot(p,p);vec3 c=vec3(.55,.66,.9)*(.045*exp(-(1.-cm)*900.)+.012*exp(-(1.-cm)*60.));
  if(r<1.1&&cm>0.){vec3 m=vec3(p,sqrt(max(0.,1.-r)));float lit=smoothstep(-.08,.35,dot(m,vec3(-.72,.42,.55))),mare=.66+.40*n2(p*1.9+3.)+.16*n2(p*7.);
    c+=vec3(1.,.96,.88)*(lit*mare*1.5*smoothstep(1.06,.94,r));}
  return c*uMoon;
}
#endif`;
export const SKY_FS=/*glsl*/`${PARS}${LOOKS}${MOON}
uniform vec3 uDisc,uToSun; // the sun itself
void main(){
  vec3 d=normalize(vDir);vec2 q=placeIn(d);
  vec3 c=colourOf(uColours,q,0.),veil=colourOf(uColours,q,4.);float thin=highCloud(d,uTurn,uDeck,uMove.zw)*uDeck.z;
  #ifdef FADE
  c=mix(c,colourOf(uColours2,q,0.),uFade);veil=mix(veil,colourOf(uColours2,q,4.),uFade);thin=mix(thin,highCloud(d,uTurn2,uDeck2,uMove2.zw)*uDeck2.z,uFade);
  #endif
  c+=colourOf(uColours,q,1.)*(uOpen*.6*exp(-max(d.y,0.)*12.)); // the bright haze over the clouds
  c=mix(c,veil,thin);c+=uDisc*(smoothstep(.999985,.9999895,dot(d,uToSun))*(1.-thin)*step(0.,d.y));
  #ifdef NIGHT
  float cm=dot(d,uMoonDir);c+=moon(d,cm);
  #endif
  #ifdef LAYER
  Cloud a=lowCloud(uThrough,uLight,uFill,uColours,d,q,uTurn,uDeck,uMove.xy,TILED);
  #ifdef NIGHT
  a.colour+=vec3(.55,.66,.9)*(uMoon*(.030*exp(-(1.-cm)*40.)));
  #endif
  #ifdef FADE
  Cloud b=lowCloud(uThrough2,uLight2,uFill2,uColours2,d,q,uTurn2,uDeck2,uMove2.xy,0.);
  #ifdef NIGHT
  b.colour+=vec3(.55,.66,.9)*(uMoon*(.030*exp(-(1.-cm)*40.)));
  #endif
  a.through=pow(max(a.through,.002),1.-uFade);b.through=pow(max(b.through,.002),uFade);
  c=c*b.through+(1.-b.through)*b.colour;
  #endif
  c=c*a.through+(1.-a.through)*a.colour;
  #endif
  gl_FragColor=vec4(developed(c),1.);
}`;

/** Stars are points; the clouds before them put them out. */
export const STAR_VS=/*glsl*/`
precision highp float;attribute float size;varying float vA;uniform float uPix;uniform sampler2D uThrough;uniform vec4 uDeck,uMove,uFilm;uniform vec2 uTurn;
${PLACE}
void main(){
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);gl_PointSize=(1.1+size*1.1)*uPix;
  vec2 at=flat_(position,uTurn,uDeck.w)*wayTo(max(position.y,0.),max(uDeck.x-uFilm.w,.12))-uMove.xy;float t=textureLod(uThrough,over(at,uDeck.x),2.).r;
  vA=(.25+.75*size)*smoothstep(.06,.5,position.y)*t*t;if(vA<.004)gl_Position=vec4(2.,2.,2.,1.);
}`;
export const STAR_FS=/*glsl*/`precision mediump float;varying float vA;uniform float uStars;void main(){vec2 p=gl_PointCoord*2.-1.;float g=max(0.,1.-dot(p,p));
  gl_FragColor=vec4(vec3(.85,.92,1.)*g*vA*uStars,1.);}`;

/** What both parts of the near layer read: uTile r cover, g light on the underside, b light on the top, a height of the top. */
const NEAR=/*glsl*/`
uniform sampler2D uTile;uniform vec4 uSlab;uniform vec2 uTurn,uAt;uniform float uShown,uSide,uOpen,uMean; // underside, top, how high the tops differ, shortest way of the haze (km); place of the eye in the piece; average cover
varying vec3 vWay;
/** Light of the layer in the direction q without its forms: sun and sky as the tables have them half way up. */
void lights(vec2 q,out vec3 sun,out vec3 sky,out vec3 air){
  float x=mix(q.x,.42,.55);sun=colourOf(uColours,vec2(x,.5),2.)*2.8;sky=colourOf(uColours,vec2(x,.6),3.)*1.5;vec2 low=vec2(q.x,placeIn(vec3(1.,0.,0.)).y);air=colourOf(uColours,low,0.)+colourOf(uColours,low,1.)*(.6*uOpen);
}`;
/** The layer from above: a level disc at its real place, so that aircraft and hills hide it and it hides the ground. */
export const TOP_VS=/*glsl*/`varying vec3 vDir,vWay;uniform vec4 uSlab;uniform vec4 uFilm;
void main(){
  vec3 p=vec3(position.x,(uSlab.y-uFilm.w)*1000.-dot(position.xz,position.xz)*${(1/(2*6371000)).toFixed(12)},position.z);vWay=p*.001;vDir=p;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);gl_Position.z=min(gl_Position.z,gl_Position.w*.99998);
}`;
export const TOP_FS=/*glsl*/`${PARS}${NEAR}
uniform vec3 uToSun;
void main(){
  vec3 d=normalize(vDir);float far=length(vWay);vec2 q=placeIn(d),p=flat_(vWay,uTurn,uSide)+uAt,down=flat_(d,uTurn,uSide)/max(-d.y,.13);
  // Tops of different height: walk into the layer until the ray is below the cloud there. The heights are read as soft as
  // the steps are long, or their edges would come out as terraces.
  vec2 x=dFdx(p),y=dFdy(p);const float K=${(1/TILE_KM).toFixed(9)};float depth=uSlab.z,soft=log2(max(max(length(x),length(y)),depth*length(down)*.09)*40.),a=0.,h=1.,before=1.;vec4 t=vec4(0.);
  for(int i=0;i<8;i++){t=textureLod(uTile,(p+down*depth*a)*K,soft);if(t.a>=h)break;before=h-t.a;a+=.125;h-=.125;}
  float over_=max(t.a-h,0.),part=over_/(over_+before);a=max(a-.125*part,0.);vec2 at=(p+down*depth*a)*K;t=textureGrad(uTile,at,x*K,y*K);
  float near=exp(-far*.10),fine=textureGrad(uTile,at*6.7+.31,x*K*6.7,y*K*6.7).r-uMean,o=clamp(t.r+fine*t.r*(1.-t.r)*2.4*near,0.,1.);
  // Thin rims are as bright as the cloud behind them.
  // Looked at flat, the holes close: more cloud lies on the way.
  o=1.-pow(1.-min(o,.998),1.+.35/max(-d.y,.06));
  vec3 sun,sky,air;lights(q,sun,sky,air);
  // The tables have the undersides, which a sun at the horizon sets on fire; it only grazes the tops.
  float low=1.-smoothstep(-.01,.09,uToSun.y);sun=mix(sun,vec3(dot(sun,vec3(.2126,.7152,.0722)))*vec3(1.12,.96,.98),.5*low)*(1.-.62*low);sky*=1.+.25*low;
  float lit=mix(.55,t.b,smoothstep(.1,.6,t.r));vec3 c=sun*(lit*lit*4.*(1.+fine*.5*near))+sky*(.55+.6*t.a);
  float haze=1.-exp(-far/uSlab.w);c=mix(c,air,haze);o=mix(o,1.,smoothstep(.55,.98,haze)*.96);
  gl_FragColor=vec4(developed(c),o*uShown);
}`;
/** Inside: cloud between the eye and everything farther than a wing. Three looks along the ray, so the shreds fly past. */
export const INSIDE_VS=/*glsl*/`varying vec3 vDir,vWay;void main(){vDir=position;vWay=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,0.,p.w);}`;
export const INSIDE_FS=/*glsl*/`${PARS}${NEAR}
void main(){
  vec3 d=normalize(vDir);vec2 f=flat_(d,uTurn,uSide);const float K=${(1/TILE_KM).toFixed(9)};
  vec2 e=uAt*K;float eye=uFilm.w,cover=0.,far=0.;vec3 w=vec3(.10,.34,.95);
  for(int i=0;i<3;i++){float s=w[i],z=eye+d.y*s,in_=smoothstep(uSlab.x-.03,uSlab.x+.09,z)*(1.-smoothstep(uSlab.y-.12,uSlab.y+.02,z));
    vec2 at=e+(f+vec2(.8,.6)*d.y)*s*K;float r=textureLod(uTile,at,4.5-float(i)*.5).r,n=textureLod(uTile,at*5.+vec2(d.y*s*.9,.2),2.5).r;far+=in_*r*clamp(r*1.1+(n-uMean)*.9,0.,1.)*s*(i==0?14.:6.);}
  // The light comes from everywhere here: the sun has no direction.
  cover=1.-exp(-far);vec3 sun,sky,air;lights(vec2(.42,0.),sun,sky,air);float up=clamp((eye-uSlab.x)/(uSlab.y-uSlab.x),0.,1.)+.35*d.y;
  gl_FragColor=vec4(developed(sun*mix(.35,1.,clamp(up,0.,1.))+sky*mix(.8,1.1,clamp(up,0.,1.))),cover*uShown);
}`;
