// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the sky. The clouds were drawn beforehand by a slow program (scripts/sky) as seen from the airport: a picture of what
// comes through the layer, one of the sunlight in it and one of the skylight in it, all three grey. The colours come from
// five small tables for the present height of the sun. The pictures are round, the zenith in the middle and the horizon at the rim,
// so that nothing is pinched overhead and there is no seam. The pictures are laid on their layer again, so clouds drift with
// the wind and come nearer in the climb, while the colours stay where the sun is.
// Lengths are km. Directions are those of the world: -x is the nose at the stand, y is up.

const TABLES=5,ROWS=66;
export const COLOUR_SIZE=Object.freeze({width:64,height:TABLES*ROWS,tables:TABLES,rows:ROWS});
/** Side of the piece of cloud layer that repeats, see TILE below. */
export const TILE_KM=25.6;

/**
 * Depth of what may lie beyond the depth range (hills, sea, the layer of clouds seen from above). Up to 20 km as usual, from there the
 * rest of the range holds every distance, so that far hills and far clouds still hide one another in the right order.
 */
export const FAR_DEPTH=/*glsl*/`
void farDepth(inout vec4 p){
  const float FROM=20000.,END=.99998;float z=projectionMatrix[3][2]/FROM-projectionMatrix[2][2];
  if(z>=END)p.z=min(p.z,p.w*END);else if(p.w>FROM)p.z=END*p.w-(END-z)*FROM;
}`;
const PLACE=/*glsl*/`
const float RE=6371.;
/** Row of the pictures and tables for a sine of elevation: closer together near the horizon. */
float rowOf(float s){float e=asin(clamp(s,0.,1.))*.63661977;return (sqrt(.1225+2.6*e)-.35)*.76923077;}
/** km along a ray that climbs with the sine \`up\` to a layer d km above the eye, on the round earth. */
float wayTo(float up,float d){float b=RE*up;return 2.*RE*d/(b+sqrt(b*b+2.*RE*d));}
/** Ground directions of a picture: towards its middle, and to the side; side -1 is the picture mirrored. */
vec2 flat_(vec3 d,vec2 turn,float side){return vec2(dot(d.xz,turn),dot(d.xz,vec2(-turn.y,turn.x))*side);}
/** Where the ray meets the layer, as a place in the picture that was made at the airport. */
vec2 over(vec2 p,float h){float r=dot(p,p),z=max(h-r*${(1/(2*6371)).toFixed(9)},0.);return p*inversesqrt(max(r,1e-9))*((1.-rowOf(z*inversesqrt(r+z*z+1e-9)))*${(.985/2).toFixed(4)})+.5;}`;
const PARS=/*glsl*/`
precision highp float;
uniform highp sampler2D uColours;uniform vec2 uAcross;uniform vec4 uFilm; // direction of the sun on the ground; contrast, colour kept in the lights, film by colour, height of the eye
${PLACE}
float grain(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 colourOf(highp sampler2D colours,vec2 q,float n){return textureLod(colours,vec2(q.x,(n*${ROWS}.+1.+q.y*64.)*${(1/(TABLES*ROWS)).toFixed(9)}),0.).rgb;}
/** Place in the tables. High up the thick air near the ground is left behind, so the lowest rows are not reached. */
vec2 placeIn(vec3 d){float h=max(length(d.xz),1e-4);return clamp(vec2(sqrt(acos(clamp(dot(d.xz,uAcross)/h,-1.,1.))*.31830989),rowOf(max(d.y,min(.045,uFilm.w*.009)))),vec2(.0078),vec2(.9922));}
/** At height the thick air lies below: the glow round the sun gets smaller and leaves the sun itself visible. */
vec3 thinAir(vec3 c){float y=dot(c,vec3(.2126,.7152,.0722)),k=smoothstep(1.,7.,uFilm.w);return mix(c,vec3(y),.25*k*smoothstep(.2,.8,y))/(1.+k*1.5*max(y-.22,0.));}
/** The sky beside the sun takes the place of its glow below the horizon, which would else be mirrored there. */
vec3 besides(vec3 c,highp sampler2D colours,vec2 q,float y){return y<0.&&uFilm.w>1.?mix(c,colourOf(colours,vec2(.55,q.y),0.),.9*smoothstep(0.,.13,-y)*smoothstep(1.,4.,uFilm.w)):c;}
uniform vec3 uCity; // where the middle of the city lies from the airport, on the ground; how far its lamps are the light of the night, 0 to 1
/** The lamps of the city from below: warm, most of all towards its middle and low over the ground. share: how much of them arrives. */
vec3 cityLit(vec3 d,float share){
  float towards=.5+.5*dot(d.xz,uCity.xy)*inversesqrt(max(dot(d.xz,d.xz),1e-6));
  return mix(vec3(1.),vec3(1.92,1.33,.85),uCity.z*share*mix(.42,1.,max(towards,smoothstep(.3,1.,d.y)*.75)));
}
float film(float x){return 1.-exp(-1.05*x-.25*x*x);}
/** Contrast and shoulder of a camera. */
vec3 exposed(vec3 c){
  const vec3 L=vec3(.2126,.7152,.0722);c=max(c,1e-6);
  vec3 g=c*mix(vec3(pow(dot(c,L)*5.5556,uFilm.x-1.)),pow(c*5.5556,vec3(uFilm.x-1.)),uFilm.z);
  float y=dot(g,L);vec3 a=1.-exp(-1.05*g-.25*g*g);return clamp(mix(a,g*(film(y)/y),uFilm.y),0.,1.);
}
/** The same in sRGB, with a little noise against bands. */
vec3 developed(vec3 c){
  c=exposed(c);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c))+(grain(gl_FragCoord.xy)-.5)/255.;
}`;

/**
 * GLSL: vec3 everywhere(float depth): for the triangle of sky-shapes.mjs, which covers the picture at one depth, -1 to 1; the direction of the ray, in
 * the world. Not a box around the eye: with a corner exactly beside the eye the depth of its sides came out wrong, and the sky hid the ground.
 */
const EVERYWHERE=/*glsl*/`
vec3 everywhere(float depth){
  gl_Position=vec4(position.xy,depth,1.);
  vec2 p=(position.xy+vec2(projectionMatrix[2][0],projectionMatrix[2][1]))/vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
  return vec3(p,-1.)*mat3(viewMatrix); // the matrix turns only: from this side it turns back
}`;
/** Lies at the end of the depth range, behind everything else. */
export const SKY_VS=/*glsl*/`varying vec3 vDir;${EVERYWHERE}
void main(){vDir=everywhere(.999995);}`;

/** LAYER clouds of the low layer. HIGH far above the ground. FRONT single low clouds before it. FADE a second set of pictures comes up while the first thins out. TILE pieces for flight. NIGHT moon. */
const LOOKS=/*glsl*/`
#ifdef MIRRORED
float skyBlur=0.;
#define READ(s,p) textureLod(s,p,skyBlur) // next to each other lie rays that have nothing to do with one another: the caller says how blurred
#define FRONT_LIGHT(p) .52 // the average: it hardly differs within these pictures, and a mirror has few to spare
#else
#define READ(s,p) texture2D(s,p)
uniform sampler2D uFrontLight;
#define FRONT_LIGHT(p) texture2D(uFrontLight,p).r
#endif
uniform sampler2D uThrough,uLight,uFill,uHigh;uniform vec4 uDeck,uMove; // height of the layer, of the high cloud, how much high cloud, 1 or -1: mirrored; how far low and high cloud have moved
uniform sampler2D uFrontThrough;uniform vec4 uFront;uniform vec2 uFrontMove,uFrontTurn;uniform float uFrontSide; // single low clouds before the layer: how much of them, their sunlight and skylight, height
uniform vec2 uTurn;                                                    // direction of the middle of the pictures
#ifdef FADE
uniform sampler2D uThrough2,uLight2,uFill2;uniform highp sampler2D uColours2;uniform sampler2D uHigh2;uniform vec4 uDeck2,uMove2;uniform vec2 uTurn2;uniform float uFade;
#endif
#ifdef TILE
uniform sampler2D uTile;uniform float uTiled,uMean,uKm; // how far pieces of the layer have taken over; their average cover
#endif
uniform float uOpen; // how far the low layer is no longer overhead
#ifdef TILE
#define TILED uTiled
#else
#define TILED 0.
#endif
struct Cloud{vec3 colour;float through;};
struct Light{vec3 air,sun,sky;}; // what the tables give clouds in one direction; read once for all layers
Light lightIn(highp sampler2D colours,vec2 q){return Light(colourOf(colours,q,1.),colourOf(colours,q,2.)*4.,colourOf(colours,q,3.));}
Cloud lowCloud(sampler2D through,sampler2D light,sampler2D fill,Light l,vec3 d,vec2 turn,vec4 deck,vec2 move,float tiled){
  float up=max(d.y,0.);vec2 f=flat_(d,turn,deck.w),p=f*wayTo(up,max(deck.x-uFilm.w,.12))-move,uv=over(p,deck.x);
  vec3 v=vec3(READ(through,uv).r,READ(light,uv).r,READ(fill,uv).r);
  #ifdef TILE
  if(tiled>0.){ // The same clouds from a flat piece that repeats: no longer the view from one place, so it holds however far the aircraft goes.
    vec2 at=p*uKm;vec4 t=texture2D(uTile,at);float fine=texture2D(uTile,at*6.7+.31).r-uMean,o=clamp(t.r+fine*t.r*(1.-t.r)*2.6,0.,1.);
    v=mix(v,vec3(1.-o,t.g*(1.+.16*fine),v.b),tiled);
  }
  #endif
  v=mix(v,vec3(.15,.36,.5),smoothstep(.003,-.003,d.y)); // past the edge of the ground, under the horizon
  v.r=mix(v.r,1.,uOpen);
  return Cloud(l.air+l.sun*(v.g*v.g)+l.sky*v.b,v.r);
}
float highCloud(sampler2D high,vec3 d,vec2 turn,vec4 deck,vec2 move){
  if(deck.z<=0.)return 0.;
  float t=READ(high,over(flat_(d,turn,deck.w)*wayTo(max(d.y,0.),max(deck.y-uFilm.w,.12))-move,deck.y)).r;return t*t*deck.z*smoothstep(-.001,.014,d.y);
}
/** Puts the single low clouds before the colour c of the sky behind them. */
vec3 before(vec3 c,sampler2D through,Light l,vec3 d,vec2 turn,float side,vec4 front,vec2 move){
  if(front.x<=0.||d.y<=0.)return c;
  vec2 uv=over(flat_(d,turn,side)*wayTo(d.y,max(front.w-uFilm.w,.12))-move,front.w);float t=1.-front.x+front.x*READ(through,uv).r,s=FRONT_LIGHT(uv);
  return c*t+(1.-t)*(l.air*(1.-.28*min(d.y*3.,1.))+l.sun*(s*s*front.y)+l.sky*(.95*front.z));
}`;
const MOON=/*glsl*/`
#ifdef NIGHT
uniform vec3 uMoonDir,uMoonX,uMoonY;uniform float uMoon;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h2(i),h2(i+vec2(1,0)),q.x),mix(h2(i+vec2(0,1)),h2(i+1.),q.x),q.y);}
vec3 moon(vec3 d,float cm){
  vec2 p=vec2(dot(d,uMoonX),dot(d,uMoonY))/.0072;float r=dot(p,p);vec3 c=vec3(.55,.66,.9)*(.045*exp(-(1.-cm)*900.)+.026*exp(-(1.-cm)*50.));
  if(r<1.1&&cm>0.){vec3 m=vec3(p,sqrt(max(0.,1.-r)));float lit=smoothstep(-.08,.35,dot(m,vec3(-.72,.42,.55))),mare=.66+.40*n2(p*1.9+3.)+.16*n2(p*7.);
    c+=vec3(1.,.96,.88)*(lit*mare*1.5*smoothstep(1.06,.94,r));}
  return c*uMoon;
}
#endif`;
const TOWARDS=/*glsl*/`
uniform vec3 uDisc,uToSun; // the sun itself
/** Light of the sky in the direction d, before it is developed. */
vec3 skyTowards(vec3 d){
  vec2 q=placeIn(d);
  vec3 c=colourOf(uColours,q,0.),veil=colourOf(uColours,q,4.);float thin=highCloud(uHigh,d,uTurn,uDeck,uMove.zw);
  #ifdef FADE
  if(uFade>0.){c=mix(c,colourOf(uColours2,q,0.),uFade);veil=mix(veil,colourOf(uColours2,q,4.),uFade);thin=mix(thin,highCloud(uHigh2,d,uTurn2,uDeck2,uMove2.zw),uFade);}
  #endif
  #ifdef HIGH
  c=thinAir(besides(c,uColours,q,d.y)+colourOf(uColours,q,1.)*(uOpen*.15*exp(-max(d.y,0.)*12.))); // the bright haze over the clouds
  #endif
  c=mix(c,veil,thin);
  #ifndef MIRRORED
  c+=uDisc*(smoothstep(.999985,.9999895,dot(d,uToSun))*(1.-thin)*step(0.,d.y));
  #endif
  #ifdef NIGHT
  float cm=dot(d,uMoonDir);c+=moon(d,cm);
  #endif
  #ifdef LAYER
  Light la=lightIn(uColours,q);
  #ifdef FADE
  if(uFade>0.){Light lb=lightIn(uColours2,q);la=Light(mix(la.air,lb.air,uFade),mix(la.sun,lb.sun,uFade),mix(la.sky,lb.sky,uFade));} // one sun: going and coming clouds have the same light
  #endif
  if(uCity.z>0.){vec3 warm=cityLit(d,1.);la.air*=warm;la.sun*=warm;la.sky*=warm;c*=cityLit(d,.45*exp(-max(d.y,0.)*7.));}
  Cloud a=lowCloud(uThrough,uLight,uFill,la,d,uTurn,uDeck,uMove.xy,TILED);
  #ifdef NIGHT
  a.colour+=vec3(.55,.66,.9)*(uMoon*(.007+(.045+.22*a.through)*exp(-(1.-cm)*26.))); // thin rims before the moon are the brightest
  #endif
  #ifdef FADE
  if(uFade>0.){
  Cloud b=lowCloud(uThrough2,uLight2,uFill2,la,d,uTurn2,uDeck2,uMove2.xy,0.);
  #ifdef NIGHT
  b.colour+=vec3(.55,.66,.9)*(uMoon*(.007+(.045+.22*b.through)*exp(-(1.-cm)*26.)));
  #endif
  a.through=pow(max(a.through,.002),1.-uFade);b.through=pow(max(b.through,.002),uFade);
  c=c*b.through+(1.-b.through)*b.colour;
  }
  #endif
  c=c*a.through+(1.-a.through)*a.colour;
  #ifdef FRONT
  c=before(c,uFrontThrough,la,d,uFrontTurn,uFrontSide,uFront,uFrontMove); // in a change they thin out and come back: sky.mjs changes them half way
  #endif
  #endif
  return c;
}`;
export const SKY_FS=/*glsl*/`${PARS}varying vec3 vDir;${LOOKS}${MOON}${TOWARDS}
void main(){gl_FragColor=vec4(developed(skyTowards(normalize(vDir))),1.);}`;
/**
 * The same sky for something shiny, without the sun itself: exposed(skyTowards(d)) is what the screen shows of it, linear. One shader for every sky, as
 * what is not there has no weight; set skyBlur, the mipmap level, first. Needs the uniforms of sky.mjs.
 */
export const SKY_MIRRORED=/*glsl*/`
#define MIRRORED
#define LAYER
#define HIGH
#define FRONT
#define FADE
#define NIGHT
${PARS}${LOOKS}${MOON}${TOWARDS}`;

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
uniform sampler2D uTile;uniform vec4 uSlab;uniform vec2 uTurn,uAt;uniform float uShown,uSide,uOpen,uMean,uKm; // underside, top, how high the tops differ, shortest way of the haze (km); place of the eye in the piece; average cover
varying vec3 vWay;
/** Tops are domes, not peaks: the height of the picture, rounded. */
float domed(float a){return a*(1.62-.62*a);}
/** Detail with a height of its own: the same picture from another place on every storey. A single slanted cut would show as streaks down the walls. */
float storeys(vec2 at,float y,float soft){
  float l=floor(y),f=smoothstep(0.,1.,y-l);const vec2 step_=vec2(.379,.617);
  return mix(textureLod(uTile,at+step_*l,soft).r,textureLod(uTile,at+step_*(l+1.),soft).r,f)-uMean;
}
/** Light of the layer in the direction q without its forms: sun and sky as the tables have them half way up. */
void lights(vec2 q,float y,out vec3 sun,out vec3 sky,out vec3 air){
  float x=mix(q.x,.42,.85);sun=colourOf(uColours,vec2(x,.5),2.)*2.8;sky=colourOf(uColours,vec2(x,.6),3.)*1.5;vec2 low=vec2(q.x,placeIn(vec3(1.,0.,0.)).y);air=thinAir(besides(colourOf(uColours,low,0.),uColours,low,y)+colourOf(uColours,low,1.)*(.15*uOpen));
  // Over a closed layer the colours are those of a day without clouds, whose sunlight was never matched to any: next to the blue it may be as bright as with other clouds.
  const vec3 L=vec3(.2126,.7152,.0722);sun*=min(1.,4.*dot(colourOf(uColours,vec2(x,.5),0.),L)/max(dot(sun,L),1e-6));
}`;
/** The layer from above: a level disc at its real place, so that aircraft and hills hide it and it hides the ground. */
export const TOP_VS=/*glsl*/`varying vec3 vDir,vWay;uniform vec4 uSlab;uniform vec4 uFilm;${FAR_DEPTH}
void main(){
  vec3 p=vec3(position.x,(uSlab.y-uFilm.w)*1000.-dot(position.xz,position.xz)*${(1/(2*6371000)).toFixed(12)},position.z);vWay=p*.001;vDir=p;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*p,1.);farDepth(gl_Position);
}`;
export const TOP_FS=/*glsl*/`${PARS}varying vec3 vDir;${NEAR}
uniform vec3 uToSun;
void main(){
  vec3 d=normalize(vDir);float far=length(vWay);vec2 q=placeIn(d),p=flat_(vWay,uTurn,uSide)+uAt,down=flat_(d,uTurn,uSide)/max(-d.y,.13);
  // Walk down through the layer and gather what is on the way, thin at the top of every head and denser below: a cloud has no
  // surface. The pictures are read as soft as the steps are long, or the edges would come out as terraces.
  vec2 x=dFdx(p),y=dFdy(p);float K=uKm,depth=uSlab.z,soft=log2(max(max(length(x),length(y)),depth*length(down)*.10)*40.)+.2,a=.035*grain(gl_FragCoord.xy),through=1.,slant=1.+.35/max(-d.y,.12);
  float small=exp(-far*.05),seen=0.,way=0.,lit=0.,top=0.,deep=0.;
  for(int i=0;i<10;i++){
    vec2 at=(p+down*depth*a)*K;vec4 t=textureLod(uTile,at,soft);float high=domed(t.a),under=high-(1.-a),head=0.;
    // Small heads on the large ones, only near the edge of the cloud, where they show.
    if(under>-.12&&under<.4&&small>.02){head=storeys(at*5.3,(1.-a)*depth*11.,max(soft+1.6,0.))*small*smoothstep(0.,.25,t.r);under+=head*.45;}
    float in_=smoothstep(0.,.26,under);
    if(in_>0.){float w=through*(1.-pow(1.-min(t.r,.985),in_*slant*.17/max(high,.25)));through-=w;seen+=w;way+=w*a;lit+=w*(mix(.60,t.b,.62*smoothstep(.1,.6,t.r))+head*.22);top+=w*(1.-a);deep+=w*under;if(through<.03)break;}
    a+=.1;
  }
  if(seen<.004)discard;
  float n=1./seen;a=way*n;lit*=n;top*=n;deep*=n;vec2 at=(p+down*depth*a)*K;
  float near=exp(-far*.10),fine=storeys(at.yx*13.+.17,top*depth*17.,max(log2(max(length(x),length(y))*40.)+3.7,0.))*near;
  float o=clamp(seen+fine*seen*(1.-seen)*2.4,0.,1.);
  vec3 sun,sky,air;lights(q,d.y,sun,sky,air);
  // The tables have the undersides, which a sun at the horizon sets on fire; it only grazes the tops.
  float low=1.-smoothstep(-.01,.19,uToSun.y);sun=mix(sun,vec3(dot(sun,vec3(.2126,.7152,.0722)))*vec3(1.12,.96,.98),.5*low)*(1.-.62*low);sky*=1.+.25*low;
  // Heads stand in each other's shade: what rises higher on the way to the sun takes the light away. Looked at once, close by.
  vec2 east=flat_(uToSun,uTurn,uSide);float rise=domed(textureLod(uTile,at+east/max(length(east),.2)*depth*.55*K,soft+1.).a)-top,shade=smoothstep(.02,.5,rise)*smoothstep(1.,.75,uToSun.y);
  lit*=1.+.20*fine;
  vec3 c=sun*(lit*lit*2.1*(1.+fine*.4)*(1.-.5*shade)*(1.-.30*smoothstep(.1,.6,deep)))+sky*(.72+.5*top);
  c*=cityLit(d,(1.-.75*smoothstep(.1,.8,top))*exp(-far*.06)); // from above the lamps shine through where the cloud is low and thin
  float haze=1.-exp(-far/uSlab.w*(1.+2.*smoothstep(.10,.02,-d.y)));c=mix(c,air,haze);o=mix(o,1.,smoothstep(.55,.98,haze)*.96*smoothstep(.2,.5,uMean)); // far away few clouds hide nothing
  gl_FragColor=vec4(developed(c),o*uShown);
}`;
/** Inside: cloud between the eye and everything farther than a wing. Four looks along the ray, each into the same heads as from above, so the shreds fly past. */
export const INSIDE_VS=/*glsl*/`varying vec3 vDir,vWay;${EVERYWHERE}
void main(){vDir=vWay=everywhere(0.);}`;
export const INSIDE_FS=/*glsl*/`${PARS}varying vec3 vDir;${NEAR}
void main(){
  vec3 d=normalize(vDir);vec2 f=flat_(d,uTurn,uSide);float K=uKm,eye=uFilm.w,through=1.,seen=0.,light=0.,s=.12;
  for(int i=0;i<4;i++){
    float z=eye+d.y*s,high=(z-uSlab.x)/(uSlab.y-uSlab.x);
    if(high>-.05&&high<1.1){
      vec2 at=(uAt+f*s)*K;vec4 t=textureLod(uTile,at,3.);float n=storeys(at*(1.7/s),z*11./s,1.)+.5*storeys(at.yx*(4.3/s),z*27./s,1.);
      float body=smoothstep(-.10,.60,domed(t.a)-high+n*.5)*smoothstep(.10,.80,t.r+n*.5)*smoothstep(-.05,.30,high+n*.2);
      float w=through*(1.-exp(-body*(i==0?1.5:2.6)));through-=w;seen+=w;light+=w*(clamp(high,0.,1.)+n*.7);
    }
    s*=2.1;
  }
  if(seen<.004)discard;
  // The light comes from everywhere here: the sun has no direction.
  vec3 sun,sky,air;lights(vec2(.42,0.),0.,sun,sky,air);float up=clamp(light/seen+.25*d.y,0.,1.);
  gl_FragColor=vec4(developed((sun*mix(.35,1.,up)+sky*mix(.8,1.1,up))*cityLit(d,.8-.5*up)),seen*uShown);
}`;
