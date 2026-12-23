// SPDX-License-Identifier: GPL-2.0-only
// Shaders of the town. All periodic patterns are averaged over the width of a pixel, so that far walls and roads do not flicker.
import {AIR,HALF} from "./gen.mjs";
const f=x=>{const s=Number(x).toFixed(6);return x<0?`(${s})`:s;};
export const BAKE=Object.freeze({x:-10240+1200,z:-10240+2600,size:20480}); // north-west corner and size of the baked plan
export const TOOLS=/*glsl*/`
uniform highp sampler2D uHeight;          // r ground y, g share of town
uniform highp sampler2DShadow uShade;     // how high the shadow of buildings reaches, seen along the sun
uniform highp vec4 uShadeAt,uShadeSun;    // centre x z, 1/size, on; sun x/y, z/y, strength
uniform sampler2D uBake;                  // plan: road, lamp light, roofs, big road
vec4 heightAt(vec2 p){return textureLod(uHeight,(p+${f(HALF)})*${(1/80/513).toFixed(10)}+${f(.5/513)},0.);}
float groundY(vec2 p){return heightAt(p).r;}
vec2 planAt(vec2 p){return (p-vec2(${f(BAKE.x)},${f(BAKE.z)}))/${f(BAKE.size)};}
float inPlan(vec2 u){vec2 e=min(u,1.-u);return smoothstep(0.,.03,min(e.x,e.y));}
/** Share of [a,b) in every unit under a window w wide round x. */
float per(float x,float a,float b,float w){w=max(w,1e-3);vec2 q=x+vec2(-.5,.5)*w,c=floor(q)*(b-a)+clamp(fract(q)-a,0.,b-a);return clamp((c.y-c.x)/w,0.,1.);}
float shadeOf(vec3 p){
  if(uShadeAt.w<.5)return 1.-.45*uShadeSun.z;
  vec2 q=(p.xz-uShadeSun.xy*p.y-uShadeAt.xy)*uShadeAt.z+.5,e=min(q,1.-q);float d=1.-(p.y+11.2)/610.,k=smoothstep(0.,.06,min(e.x,e.y));
  float s=k>0.?textureLod(uShade,vec3(q,d),0.):1.;return mix(1.-.42*uShadeSun.z,s,k);
}
/** The last light is lost behind houses and hills outside the shadow map. lightOn() of the frame with the shadow of the buildings and the openness of the place. */
vec3 cityLight(vec3 p,vec3 n,float open){
  float d=max(dot(n,uSun.xyz),0.);vec3 s=d>0.&&uSun.w>0.&&uSunColor.r>1e-4?uSunColor.rgb*(d*sunShade(p)*shadeOf(p)*smoothstep(-.004,.075,uSun.w)):vec3(0);
  return s+uMoonColor.rgb*max(dot(n,uMoon.xyz),0.)+uAmbient.rgb*((.72+.28*n.y)*open)+uSunColor.rgb*(.07*open*max(uSun.y,0.))
    +vec3(.62,.72,1.)*(uFlash.w*(.10+.35*max(dot(n,uFlash.xyz),0.)))*open;
}
/** A light smaller than a pixel is one pixel wide: in a picture with fewer pixels than the canvas it must be dimmer to stay as bright. s: its size in pixels. */
float finer(float s){return mix(uKind.z*uKind.z*1.12,1.,max(smoothstep(1.2,3.,s),step(.99,uKind.z)));}
const vec3 LED=vec3(1.,.86,.66),SODIUM=vec3(1.,.55,.20);
`;
/** Terrain pieces: a grid with a skirt, one piece per instance. */
export const LAND_VS=/*glsl*/`in vec3 at;in vec3 piece;out highp vec3 vP;out float vTown;
void main(){vec2 p=piece.xy+at.xy*piece.z;vec4 h=heightAt(p);float out_=max(max(abs(p.x),abs(p.y))-${f(HALF)},0.);
  float y=mix(-4.,h.r,exp(-out_/5000.));vTown=h.g*exp(-out_/2500.);vP=vec3(p.x,y,p.y);gl_Position=uViewProjection*vec4(p.x,y-at.z*piece.z*.05,p.y,1.);}`;
export const LAND_FS=/*glsl*/`in highp vec3 vP;in float vTown;uniform sampler2D uLand;
#define AA(d,w) clamp(.5-(d)/max(w,1e-3),0.,1.)
float box(vec2 q,vec2 h){vec2 d=abs(q)-h;return max(d.x,d.y);}
/** Airport in the runway frame: rgb colour, a cover. light: what its own lamps add. */
vec4 airport(vec2 xz,float w,out float flood){
  vec2 q=vec2(xz.x*${f(AIR.c[0])}+xz.y*${f(AIR.c[1])},xz.y*${f(AIR.c[0])}-xz.x*${f(AIR.c[1])});flood=0.;
  float fence=q.x<-780.?-140.+(q.x+1300.)*.4423:q.x<-610.?90.+(q.x+780.)*.676:q.x<1200.?205.:-150.,inside=fall(12.,-12.,max(max(abs(q.x+60.)-1480.,-420.-q.y),(q.y-fence)*.9));if(inside<=0.)return vec4(0);
  vec2 r=q-vec2(${f(AIR.runway[0])},${f(AIR.runway[1])});float n=texture(uNoise,q*.0006).r*.6+texture(uNoise,q*.0021).a*.4,n2=texture(uNoise,q*.0001+.3).g,n3=texture(uNoise,q*.012).b;
  vec3 c=mix(vec3(.080,.100,.044),vec3(.135,.130,.072),clamp(n2*1.5-.35+.4*(n-.5),0.,1.))*(.8+.4*n3);
  float R=AA(box(r,vec2(${f(AIR.runway[2]/2)}+60.,${f(AIR.runway[3]/2)}+7.5)),w),T=AA(abs(q.y-${f(AIR.taxi)})-11.5,w)*step(abs(q.x+60.),1310.),A=AA(box(q-vec2(-40.,23.),vec2(600.,115.)),w);
  float L=1e4;${AIR.links.map(a=>`L=min(L,abs(q.x-${f(a)}));`).join("")}
  float link=AA(L-11.5,w)*step(-300.,q.y)*step(q.y,-90.);
  vec3 tar=vec3(.088,.088,.086)*(.82+.36*n)*(.92+.16*n3);
  c=mix(c,tar*1.15,max(T,link));c=mix(c,tar,R);
  // concrete of the apron: slabs of 6.1 m, joints, stains
  vec2 s=q/6.1;float slab=hash12(floor(s)),fine=clamp(1.4-w*.5,0.,1.),joint=max(per(s.x,0.,.012,fwidth(s.x)),per(s.y,0.,.012,fwidth(s.y)));
  vec3 slabs=vec3(.275,.268,.250)*(.80+.40*n2)*(.88+.22*n)*(1.+(slab-.5)*.16*fine)*(1.-.6*joint)*(.94+.12*n3);c=mix(c,slabs,A);
  float land_=AA(box(q-vec2(60.,172.),vec2(540.,34.)),w);c=mix(c,vec3(.125,.123,.12)*(.8+.4*n),land_);
  // paint
  float white=0.,yellow=0.,ax=abs(r.x);white+=AA(abs(abs(r.y)-28.5)-.45,w)*step(ax,1302.);white+=AA(abs(r.y)-.45,w)*per(r.x/50.,0.,.6,w/50.)*step(ax,1220.);
  white+=per((abs(r.y)-3.)/3.6,0.,.5,w/3.6)*step(3.,abs(r.y))*step(abs(r.y),26.)*AA(abs(ax-1281.)-15.,w);white+=AA(abs(ax-1002.)-30.,w)*AA(abs(abs(r.y)-9.)-4.,w);
  for(float k=1.;k<4.;k++)white+=AA(abs(ax-1002.+k*150.)-11.,w)*AA(abs(abs(r.y)-11.)-3.,w)*(k==1.?1.:.8);
  yellow+=AA(abs(q.y-${f(AIR.taxi)})-.12,w)*T+AA(L-.12,w)*link+AA(abs(q.y+40.)-.12,w)*A;yellow+=AA(abs(L)-.1,w)*A*step(-92.,q.y);
  c=mix(c,vec3(.68,.67,.64),clamp(white,0.,1.)*(.55+.35*n)*R);c=mix(c,vec3(.62,.44,.05),clamp(yellow,0.,1.)*.85);
  float rub=exp(-sq((ax-900.)/190.))*exp(-r.y*r.y/60.);c=mix(c,vec3(.035),rub*.6*R);
  flood=A*(.18+.82*exp(-abs(q.y-108.)/42.))*(.62+.38*cos(q.x*.0683))+land_*.7;
  return vec4(c,inside);
}
void main(){
  highp vec3 e=vP-uEye.xyz;float dist=length(e),w=max(length(fwidth(vP.xz))*.5,1e-3);vec3 v=e/dist;
  vec4 m=texture(uLand,(vP.xz+${f(HALF)})/${f(2*HALF)});float edge=max(abs(vP.x),abs(vP.z));m=mix(m,vec4(0.,.6,.5,.5),step(${f(HALF)},edge));
  vec3 n;n.xz=m.zw*2.-1.;n.y=sqrt(max(1.-dot(n.xz,n.xz),.05));
  float n0=texture(uNoise,vP.xz*.0000065+.1).r,n1=texture(uNoise,vP.xz*.0000434+.37).g,n2=texture(uNoise,vP.xz*.00028).b,n3=texture(uNoise,vP.xz*.00156).a;
  float steep=1.-n.y,hill=smoothstep(12.,60.,vP.y),flood=0.;
  // woods on the hills: crowns as light and dark spots that also bend the normal
  float crown=clamp(n1*.9+n2*.9-.45,0.,1.);vec3 wood=mix(vec3(.020,.032,.015),vec3(.060,.074,.034),crown)*(.62+.76*n3)*(.80+.40*n0),grass=mix(vec3(.078,.092,.045),vec3(.140,.132,.080),n1);
  float town=clamp(vTown*1.35-hill*.8,0.,1.),trees=clamp(m.y*1.25+hill*.7,0.,1.);
  vec3 a=mix(grass,wood,clamp(trees*1.5-.25+(n2-.5)*.6,0.,1.));
  vec2 rq=mat2(.9962,.0872,-.0872,.9962)*vP.xz/vec2(13.,10.5),rc=floor(rq),rf=abs(fract(rq)-.5);float rh=hash12(rc),fineR=clamp(1.3-w*.16,0.,1.);
  vec3 low=rh<.10?vec3(.10,.19,.14):rh<.17?vec3(.24,.11,.085):rh<.23?vec3(.11,.17,.24):rh<.42?vec3(.075,.095,.050):mix(vec3(.10,.098,.092),vec3(.27,.26,.24),fract(rh*7.3));low*=1.-.6*smoothstep(.40,.47,max(rf.x,rf.y))*clamp(w*1.6-.5,0.,1.);
  low=mix(low,vec3(dot(low,vec3(.33)))*vec3(1.,.98,.92),.45+.4*clamp(1.4-w*1.2,0.,1.));vec3 yard=mix(vec3(.150,.145,.133),low,fineR*.45)*(.66+.40*n2+.28*n3);a=mix(a,mix(yard,wood*1.25,smoothstep(.62,.80,n1*.72+n0*.2+(n2-.5)*.18+trees*.42)),town);
  float open=1.;vec3 glow=vec3(0);vec2 u=planAt(vP.xz);float ip=inPlan(u);
  float lampLight=town*(.22+.35*n2);
  if(ip>0.){
    vec4 b=texture(uBake,u);b*=ip;float road=smoothstep(.25,.75,b.r);
    vec3 roof=mix(vec3(.17,.165,.155),vec3(.26,.245,.225),n2);roof=mix(roof,vec3(.10,.19,.13),step(.74,n3)*.55);a=mix(a,roof,b.b*.75*smoothstep(900.,5000.,dist));
    a=mix(a,vec3(.092,.092,.093)*(.85+.3*n2),road*.92);open=mix(1.,.50,smoothstep(.0,.55,b.b)*(1.-road*.35));lampLight=mix(lampLight,b.g*1.25,ip);
  }
  vec4 port=airport(vP.xz,w,flood);if(port.a>0.){a=mix(a,port.rgb,port.a);open=mix(open,1.,port.a);lampLight*=1.-port.a;n=mix(n,vec3(0,1,0),port.a);town*=1.-port.a;}
  if(hill>0.){n=normalize(n+vec3(n3-.5,0.,n2-.5)*(.95*hill*exp(-dist*.00010)));open*=1.-.55*hill*(1.-crown);}
  float water=smoothstep(.42,.58,m.x+(n2-.5)*.10)*(1.-port.a);
  a=mix(a,vec3(.15,.14,.10),smoothstep(.30,.46,m.x)*(1.-water)*.30*step(vP.y,12.));
  a*=1.-.45*uWet.x;vec3 c=a*cityLight(vec3(vP.x,max(vP.y,0.),vP.z),n,open);
  float lit=uLamps.x;c+=a*LED*((lampLight*lampLight*.62+lampLight*.16+flood*.62)*lit);
  if(uWet.x>.01&&water<1.){float pud=smoothstep(1.-uWet.y*.75,1.05-uWet.y*.5,n1*.4+n2*.6),fr=.02+.98*pow5(1.-max(-v.y,0.));vec3 sky=skyAt(vec3(v.x,abs(v.y),v.z));c+=sky*fr*uWet.x*mix(.25,.8,pud)*mix(1.,.35,town);
    #ifdef MIRROR
    vec3 k=texture(uMirror,gl_FragCoord.xy*uSize.zw+uFog.zw+vec2(0.,(n3-.5)*.03)).rgb;c+=k*k*(uLamps.z*fr*uWet.x*mix(.12,.5,pud));
    #endif
  }
  if(water>0.){
    float t=uClock.x,fade=1./(1.+dist*.0012);vec2 k1=texture(uNoise,vP.xz*.0016+vec2(t*.0012,t*.0005)).rg-.5,k2=texture(uNoise,vP.xz*.0049-vec2(t*.0021,-t*.0027)).ba-.5;
    vec3 wn=normalize(vec3((k1+k2*.7)*(.10+.10*uWet.w)*fade*1.6,1.).xzy),r=reflect(v,wn);r.y=abs(r.y)+.01;r=normalize(r);float fr=.02+.98*pow5(1.-max(dot(-v,wn),0.));
    vec3 deep=vec3(.050,.064,.044)*cityLight(vP,vec3(0,1,0),1.),wc=mix(deep,skyAt(r),clamp(fr,0.,.85));wc+=uSunColor.rgb*(pow(max(dot(r,uSun.xyz),0.),260.)*14.*step(0.,uSun.w)*sunShade(vP));wc+=uMoonColor.rgb*pow(max(dot(r,uMoon.xyz),0.),420.)*7.;
    if(lit>0.&&ip>0.){ // lamps on the far bank: long smears towards the eye
      vec2 h=normalize(v.xz+(k1+k2)*.10);float g=0.,l=-v.y*2.2+.05;for(int i=0;i<5;i++){float s=22.*pow(2.1,float(i));g+=textureLod(uBake,planAt(vP.xz+h*s),1.+float(i)*.6).g*exp(-s*l*.012);}
      wc+=LED*(g*g*lit*(.012+fr*.30)*(.25+1.6*smoothstep(-.05,.40,k1.x+k2.y)));}
    c=mix(c,wc,water);
  }
  color=vec4(toScreen(withAir(c,vP)),1.);
}`;
/** Eighteen corners: the wall towards the eye on each axis, and the roof. The other faces can never be seen. */
export const BOX=/*glsl*/`
struct Corner{vec3 p,n;vec3 wall;}; // wall: metres along, metres up, width
Corner corner(int id,vec2 at,float y,float h,vec2 size,float turn,float below,vec2 from){
  int f=id/6,k=id%6;vec2 c=vec2(float(k==1||k==2||k==4),float(k==2||k==4||k==5)),x=vec2(cos(turn),sin(turn)),z=vec2(-x.y,x.x),e=vec2(dot(from,x),dot(from,z)),s=vec2(e.x<0.?-1.:1.,e.y<0.?-1.:1.),q;
  Corner o;float up=mix(-below,h,c.y);
  if(f==0){q=vec2(s.x*size.x,(c.x*2.-1.)*size.y);o.n=vec3(x.x,0.,x.y)*s.x;o.wall=vec3(q.y+size.y,up,size.y*2.);}
  else if(f==1){q=vec2((c.x*2.-1.)*size.x,s.y*size.y);o.n=vec3(z.x,0.,z.y)*s.y;o.wall=vec3(q.x+size.x,up,size.x*2.);}
  else{q=(c*2.-1.)*size;up=h;o.n=vec3(0,1,0);o.wall=vec3(q+size,0.);}
  vec2 g=at+x*q.x+z*q.y;o.p=vec3(g.x,y+up,g.y);return o;
}`;
export const HOUSE_VS=/*glsl*/`in vec2 at;in float base,tall;in vec4 size,luck;${BOX}
out highp vec3 vP;out highp vec3 vWall;flat out highp vec3 vN;flat out highp vec4 vLuck;flat out highp vec4 vKind; // style, height, lamp light, density
void main(){
  highp vec2 xz=at*.5;float y=base*.1,h=tall*.1;vec2 half_=size.xy*.5;
  #ifdef SHADE
  Corner c=corner(gl_VertexID,xz,y,h,half_,size.z*${f(Math.PI/256)},0.,uShadeSun.xy);
  vec2 q=(c.p.xz-uShadeSun.xy*c.p.y-uShadeAt.xy)*uShadeAt.z*2.;gl_Position=vec4(q,1.-(c.p.y+10.)/305.,1.);
  #else
  Corner c=corner(gl_VertexID,xz,y,h,half_,size.z*${f(Math.PI/256)},size.w<4.5&&y>-9.?7.:0.,uEye.xz-xz);
  vP=c.p;vN=c.n;vWall=c.wall;vLuck=luck/255.;vec2 u=planAt(xz);vec4 b=textureLod(uBake,u,3.);float k=inPlan(u);vKind=vec4(size.w,h,mix(.25,b.g,k),mix(.4,b.b,k));gl_Position=uViewProjection*vec4(c.p,1.);
  #endif
}`;
export const EMPTY_FS=`void main(){color=vec4(1.);}`;
export const HOUSE_FS=/*glsl*/`in highp vec3 vP;in highp vec3 vWall;flat in highp vec3 vN;flat in highp vec4 vLuck;flat in highp vec4 vKind;
vec3 plaster(vec4 l){vec3 c=l.x<.30?mix(vec3(.36,.35,.33),vec3(.50,.48,.45),l.y):l.x<.55?mix(vec3(.40,.34,.27),vec3(.50,.43,.34),l.y):l.x<.72?mix(vec3(.36,.25,.21),vec3(.42,.32,.27),l.y):l.x<.88?mix(vec3(.24,.24,.24),vec3(.34,.35,.35),l.y):mix(vec3(.30,.35,.35),vec3(.42,.46,.44),l.y);return c;}
void main(){
  highp vec3 e=vP-uEye.xyz;float dist=length(e);vec3 v=e/dist,n=normalize(vN),glow=vec3(0),a;float style=floor(vKind.x+.5),h=vKind.y,glass=0.,open=1.,lit=uLamps.x;
  float dirt=texture(uNoise,vWall.xy*vec2(.0036,.0006)+vLuck.zw).r,fine=texture(uNoise,vWall.xy*.0078+vLuck.xy).g;vec3 tint=vec3(.75,.85,.82);
  if(n.y>.5){ // roofs
    vec2 q=vWall.xy;float k=vLuck.z;a=mix(vec3(.19,.185,.175),vec3(.31,.30,.28),vLuck.w)*(.72+.5*dirt)*(.85+.3*fine);
    if(style<1.5)a=mix(a,vec3(.12,.20,.15),step(.72,k)*.7);else if(style>5.5&&style<6.5){vec3 m=k<.34?vec3(.09,.23,.16):k<.55?vec3(.10,.19,.30):k<.70?vec3(.30,.11,.08):vec3(.42,.43,.42);float w=fwidth(q.x)*.9;a=m*(.78+.3*per(q.x/.9,0.,.5,w/.9))*(.75+.5*dirt);}
    else if(style>6.5&&style<7.5)a=vec3(.55,.56,.57);
    else if(style>3.5&&style<5.5)a=vec3(.36,.37,.38)*(.8+.35*dirt);
    open=.92;glow+=LED*a*(vKind.z*.05*lit);
  }else{
    highp float x=vWall.x,y=vWall.y;float wx=max(fwidth(x),1e-3),wy=max(fwidth(y),1e-3),width=vWall.z;
    vec3 wall=plaster(vLuck)*(.68+.42*dirt)*(.9+.2*fine);float seed=vLuck.x*61.+vLuck.w*17.+n.x*3.1+n.z*7.7;
    float floorH=style<1.5?3.2:3.8,g0=style<3.5?4.2:0.,yy=(y-g0)/floorH,win=0.,share=uLamps.y,warm=.5,power=.55;
    if(style<.5){ // old walk-up: tiles, grilles, air conditioners, a stairwell
      float bay=width/max(1.,floor(width/3.9)),u=x/bay;win=per(u,.16,.84,wx/bay)*per(yy,.30,.80,wy/floorH);float grille=per(x/.16,0.,.35,wx/.16)*per(yy,.18,.86,wy/floorH)*per(u,.10,.90,wx/bay);
      a=mix(wall,vec3(.06,.07,.075),win*.92);a=mix(a,vec3(.42,.43,.42)*(.6+.5*fine),grille*.55*step(.35,hash12(vec2(floor(u),floor(yy))+seed)));
      float ac=per(u+.02,.62,.80,wx/bay)*per(yy,.10,.27,wy/floorH);a=mix(a,vec3(.50,.50,.48),ac*.8*step(.4,hash12(vec2(floor(u),floor(yy))*1.7+seed)));glass=win*.35;warm=.42;
    }else if(style<1.5){ // flats: balconies in shade between bright parapets
      float bay=width/max(1.,floor(width/4.6)),u=x/bay,deep=per(u,.10,.90,wx/bay)*per(yy,.34,.96,wy/floorH),rail=per(yy,.0,.30,wy/floorH);win=per(u,.20,.80,wx/bay)*per(yy,.36,.86,wy/floorH);
      a=mix(wall,wall*.34,deep);a=mix(a,wall*1.18,rail*.6);a=mix(a,vec3(.05,.06,.07),win*.8);glass=win*.45;warm=.55;float pier=per(u+.06,0.,.12,wx/bay);a=mix(a,wall*.86,pier);
    }else if(style<2.5){ // offices: bands of windows
      float bay=1.6,u=x/bay;win=per(yy,.30,.86,wy/floorH)*(1.-.75*per(u,0.,.10,wx/bay));a=mix(wall*1.02,vec3(.045,.06,.07),win);glass=win*.8;warm=.16;power=.75;share=uLamps.y*.95;
    }else if(style<3.5){ // glass front
      float bay=1.5,u=x/bay;win=1.-max(per(u,0.,.06,wx/bay),per(yy,0.,.20,wy/floorH)*.8);tint=mix(vec3(.55,.72,.78),vec3(.62,.70,.66),vLuck.y);a=mix(vec3(.20,.21,.22),vec3(.035,.055,.065),win);glass=win;warm=.12;power=.7;
    }else if(style<4.5){ // terminal
      float bay=4.,u=x/bay;win=step(5.,y)*per((y-5.)/13.,0.,.96,wy/13.)*(1.-per(u,0.,.045,wx/bay))*(1.-.8*per((y-5.)/3.1,0.,.05,wy/3.1));float low=1.-smoothstep(4.4-wy,4.4+wy,y);a=mix(vec3(.55,.55,.53),vec3(.05,.07,.08),win);a=mix(a,vec3(.10,.10,.10),low*(1.-.35*per(u,0.,.18,wx/bay)));a=mix(a,vec3(.62,.62,.60),smoothstep(17.4-wy,17.4+wy,y));glass=win*.9;
      float hall=(y-5.)/6.2,hf=fract(hall),bx=x/8.,crowd=texture(uNoise,vec2(x*.0021,hall*.012+.1)).r;vec3 hallC=mix(vec3(1.,.80,.56),vec3(.92,.97,1.),step(.55,hash12(vec2(floor(x/24.),floor(hall)))));float ceil_=smoothstep(.60,.94,hf)*(.55+.6*per(x/1.6,0.,.45,wx/1.6)),col=per(bx,.0,.09,wx/8.),people=fall(.30,.16,hf)*smoothstep(.45,.6,texture(uNoise,vec2(x*.0065,hf*.012+floor(hall)*.21)).g);
      glow+=hallC*(win*lit*(.10+.42*ceil_+.16*crowd)*(1.-.7*col)*(1.-.6*people))+vec3(1.,.86,.66)*(low*.045*lit*(.6+.4*per(x/8.,.1,.8,wx/8.)));win=0.;
    }else if(style<5.5){a=vec3(.42,.43,.43)*(.85+.25*dirt)*(.9+.12*per(x/1.1,0.,.5,wx/1.1));float d=step(16.,h)*step(y,13.)*step(h,25.)*step(60.,width);a=mix(a,vec3(.30,.33,.35)*(.8+.3*per(x/9.,0.,.94,wx/9.)),d);}
    else if(style<6.5){a=mix(vec3(.38,.38,.37),vec3(.16,.22,.20),step(.5,vLuck.z))*(.7+.45*per(x/.5,0.,.5,wx/.5));}
    else if(style<7.5)a=y<h-2.?vec3(.2):vec3(.52,.53,.55);
    else{win=smoothstep(1.2-wy,1.2+wy,y)*(1.-smoothstep(5.6-wy,5.6+wy,y));a=mix(vec3(.5),vec3(.04,.06,.06),win);glass=win;tint=vec3(.5,.7,.65);glow+=vec3(.5,.75,.65)*win*.05*lit;win=0.;}
    if(style<3.5){
      // light behind the windows: each room its own, further away their average
      float bay=style<.5?width/max(1.,floor(width/3.9)):style<1.5?width/max(1.,floor(width/4.6)):style<2.5?3.2:3.;highp vec2 cell=vec2(floor(x/bay),floor(yy));float farX=smoothstep(.5,1.5,wx/bay),farY=smoothstep(.5,1.5,wy/floorH),farAll=max(farX,farY);
      float r1=hash13(vec3(cell,seed)),r2=hash13(vec3(cell+31.,seed*1.3)),r3=hash12(cell+seed);if(style>1.5){float g=hash13(vec3(floor(cell.x*.2),cell.y,seed)),fl=hash12(vec2(cell.y,seed));r1=mix(r1,mix(g,fl,.35),.72);}
      // whole houses differ: some nearly dark, few bright; within a room the light is uneven and curtains cut it
      float some=share*mix(.22,1.15,vLuck.y*vLuck.y+.12)*(style<1.5?.82:.80),on=fall(some+.02,some-.02,r1),k=mix(on*(.12+1.25*r2*r2*r2+.25*r2),some*.44*(.25+1.5*pow(hash12(vec2(floor(cell.x*.25),floor(yy*.34))+seed),2.)),farAll);
      vec3 tone=mix(vec3(.80,.93,1.),vec3(1.,.64,.32),mix(step(r3,warm),warm,farAll));tone=mix(tone,vec3(.45,.62,1.),step(.965,r3)*(1.-farAll)*.8);
      float up=fract(yy),side=fract(x/bay),in_=mix((.50+.85*smoothstep(.35,.85,up))*(.72+.42*smoothstep(.0,.6,abs(side-r2)))*(style<1.5?1.-.55*step(.62,r2)*step(side,.5):1.),1.,farAll);if(y<g0)k=0.;glow+=tone*(win*k*power*in_*lit*.80);
      // the stairwell of old houses, and light from the street on the lower floors
      if(style<1.5){float st=fall(1.3,.7,abs(x-width*.5))*per(yy+.5,.35,.75,wy/floorH);glow+=vec3(.75,.95,.90)*(st*.16*lit*step(.45,vLuck.z));}
      vec3 sign_=.5+.5*cos(6.283*(hash12(vec2(floor(x/5.5),seed))+vec3(0.,.33,.67)));sign_=mix(sign_,vec3(1.,.93,.8),.45);
      float shop=smoothstep(.10,.45,vKind.z)*step(.32,hash12(vec2(floor(x/5.5)+9.,seed))),band=smoothstep(2.7-wy,2.7+wy,y)*(1.-smoothstep(3.9-wy,3.9+wy,y)),front=(1.-smoothstep(2.6-wy,2.6+wy,y));
      a=mix(a,mix(wall*.5,sign_*.42,shop*.7),band);a=mix(a,vec3(.07),front*.8);glow+=(sign_*band*1.0+vec3(1.,.90,.74)*front*.42)*(shop*lit*smoothstep(.04,.30,share));
      float neon=step(.80,vLuck.z)*smoothstep(.2,.5,vKind.z)*fall(1.,.8,abs(x-1.6))*step(5.,y)*step(y,min(h*.6,19.));vec3 nc=.5+.5*cos(6.283*(vLuck.w*3.+vec3(0.,.33,.67)));glow+=nc*(neon*.85*lit*smoothstep(.05,.35,share)*(.55+.45*per(y/1.7,.1,.9,wy/1.7)));a=mix(a,nc*.4+.1,neon*.7);
    }
    open=mix(1.,.40+.60*smoothstep(0.,26.,y),clamp(vKind.w*1.5,0.,1.));glow+=a*LED*(vKind.z*vKind.z*1.7*exp(-max(y,0.)*.13)*lit);
    a*=1.-.22*(1.-smoothstep(0.,1.1,h-y));
  }
  a*=1.-.25*uWet.x;vec3 c=a*cityLight(vP+n*.8,n,open)+glow;
  if(glass>.02){vec3 r=reflect(v,n);r.xz+=(fine-.5)*.03;float low=smoothstep(.0,.10,r.y),fr=.045+.955*pow5(1.-clamp(dot(-v,n),0.,1.));fr=mix(fr,max(fr,.30),step(2.5,style)*step(style,3.5));
    vec3 s=mix(uAmbient.rgb*.35,skyAt(vec3(r.x,abs(r.y),r.z)),low);s+=uSunColor.rgb*(pow(max(dot(normalize(r),uSun.xyz),0.),420.)*26.*shadeOf(vP+n*.8)*sunShade(vP));c+=s*tint*(fr*glass);}
  color=vec4(toScreen(withAir(c,vP)),1.);
}`;
/** The tall landmark: stacked parts that widen upwards. Generic silhouette, no signs. */
export const TOWER_VS=/*glsl*/`in vec3 at;in vec3 normal;in vec2 wall;out highp vec3 vP;out highp vec2 vWall;flat out vec3 vN;uniform highp vec4 uPlace;void main(){vP=at+uPlace.xyz;vN=normal;vWall=wall;
  #ifdef SHADE
  vec2 q=(vP.xz-uShadeSun.xy*vP.y-uShadeAt.xy)*uShadeAt.z*2.;gl_Position=vec4(q,1.-(vP.y+10.)/305.,1.);
  #else
  gl_Position=uViewProjection*vec4(vP,1.);
  #endif
}`;
export const TOWER_FS=/*glsl*/`in highp vec3 vP;in highp vec2 vWall;flat in vec3 vN;uniform vec3 uTone;uniform highp vec4 uPlace;
void main(){
  highp vec3 e=vP-uEye.xyz;vec3 v=normalize(e),n=normalize(vN);float y=vP.y-uPlace.y,wx=max(fwidth(vWall.x),1e-3),wy=max(fwidth(y),1e-3),yy=y/4.2,win=(1.-per(vWall.x/1.5,0.,.09,wx/1.5))*per(yy,.22,1.,wy/4.2);
  float top=smoothstep(390.,396.,y),mod_=fract((y-113.)/34.6),ledge=step(113.,y)*step(y,390.)*smoothstep(.90,.95,mod_);
  vec3 tone=mix(uTone,vec3(1.,.9,.8),.30);
  vec3 a=mix(vec3(.20,.25,.24),vec3(.05,.085,.08),win*(1.-top));a=mix(a,vec3(.42,.46,.45),max(ledge,step(462.,y)));
  float r=hash12(vec2(floor(vWall.x/4.5),floor(yy))+n.xz*3.),far=smoothstep(.5,1.4,max(wx/4.5,wy/4.2)),s=uLamps.y*.75,on=mix(step(r,s)*.8,s*.62,far);
  vec3 g=vec3(.92,.97,1.)*(on*win*.30*(1.-top)*uLamps.x);
  g+=tone*.75*(uLamps.x*(ledge*.75+top*(y<462.?.55:.35)*(.55+.45*per(y/6.,0.,.6,wy/6.))+.10*step(113.,y)*smoothstep(.55,.9,mod_)+.35*exp(-abs(y-113.)*.25)));
  vec3 c=a*cityLight(vP+n,n,.5+.5*smoothstep(0.,60.,y))+g,q=reflect(v,n);float fr=.06+.94*pow5(1.-clamp(dot(-v,n),0.,1.));c+=(skyAt(vec3(q.x,abs(q.y),q.z))*max(fr,.24)*vec3(.62,.86,.80)+uSunColor.rgb*pow(max(dot(q,uSun.xyz),0.),300.)*20.*sunShade(vP))*win*(1.-top);
  color=vec4(toScreen(withAir(c,vP)),1.);
}`;
/** Road strips near the eye. Farther away the baked plan shows the same roads. */
export const ROAD_VS=/*glsl*/`in vec4 ends;in vec4 rest;out highp vec3 vP;out highp vec3 vS;flat out float vHalf;flat out vec2 vMore;uniform float uReach;
void main(){int k=gl_VertexID;vec2 c=vec2(float(k&1),float(k>>1)*2.-1.),a=ends.xy*.5,b=ends.zw*.5,d=b-a;float l=max(length(d),.1);d/=l;float w=rest.z*.1,s=mix(-w*.5,l+w*.5,c.x);
  vec2 p=a+d*s+vec2(-d.y,d.x)*c.y*w;float y=mix(rest.x,rest.y,c.x)*.1;y=max(y,groundY(p));float far=distance(vec3(p.x,y,p.y),uEye.xyz);
  vP=vec3(p.x,y+.12+far*.0006,p.y);vS=vec3(s,c.y*w,l);vHalf=w;vec2 mid=(a+b)*.5,o=vec2(-d.y,d.x)*(w+7.);vMore=smoothstep(.30,.55,vec2(textureLod(uBake,planAt(mid-o),0.).r,textureLod(uBake,planAt(mid+o),0.).r));gl_Position=uViewProjection*vec4(vP,1.);if(far>uReach+400.)gl_Position=vec4(2.,2.,2.,1.);}`;
export const ROAD_FS=/*glsl*/`in highp vec3 vP;in highp vec3 vS;flat in float vHalf;flat in vec2 vMore;uniform float uReach;
void main(){
  float dist=distance(vP,uEye.xyz);if(dist>uReach*(.8+.2*hash12(gl_FragCoord.xy)))discard;
  float w=max(fwidth(vS.y),1e-3),wl=max(fwidth(vS.x),1e-3),n=texture(uNoise,vP.xz*.0004).r,m=texture(uNoise,vP.xz*.004).g,y=vS.y,t=abs(y);
  vec3 a=vec3(.082,.082,.084)*(.75+.5*n)*(.9+.2*m);float big=step(7.,vHalf),more=y<0.?vMore.x:vMore.y,walk=smoothstep(vHalf-1.6-w,vHalf-1.6+w,t)*(1.-more);
  float lane=big*(1.-smoothstep(.10,.10+w,abs(t-3.3)))*per(vS.x/10.,0.,.4,wl/10.),mid=(1.-smoothstep(.08,.08+w,abs(abs(y)-.18)))*step(4.,vHalf)*(1.-max(vMore.x,vMore.y)),near=1./(1.+w*4.);
  a=mix(a,vec3(.62),clamp(lane*near*1.4,0.,1.)*.8);a=mix(a,big>.5?vec3(.60,.43,.06):vec3(.55),clamp(mid*near*1.4,0.,1.)*.75);a=mix(a,vec3(.24,.23,.215)*(.8+.35*m),walk);
  vec2 u=planAt(vP.xz);vec4 b=texture(uBake,u);float g=mix(.3,b.g,inPlan(u));a*=1.-.45*uWet.x;
  vec3 c=a*cityLight(vP,vec3(0,1,0),.72)+a*mix(LED,vec3(1.,.80,.55),n)*((g*g*.85+g*.12)*uLamps.x);
  if(uWet.x>.01){vec3 v=normalize(vP-uEye.xyz);float fr=.02+.98*pow5(1.-max(-v.y,0.));c+=skyAt(vec3(v.x,abs(v.y),v.z))*fr*uWet.x*.5+LED*(g*uLamps.x*uWet.x*.10);}
  color=vec4(toScreen(withAir(c,vP)),1.);
}`;
/** Trees as round points with the light of a ball. */
export const TREE_VS=/*glsl*/`in vec3 at;in vec2 look;out highp vec3 vP;flat out vec4 vT;uniform float uReach;
void main(){float R=look.x*.1;vP=vec3(at.x*.5,at.z*.1+R*1.25,at.y*.5);float dist=distance(vP,uEye.xyz),px=uEye.w*2.2*R/dist;vec2 u=planAt(vP.xz);vT=vec4(look.y/255.,R,textureLod(uBake,u,1.).g*inPlan(u),0.);
  gl_Position=uViewProjection*vec4(vP,1.);gl_PointSize=clamp(px,1.,64.);if(px<1.3*uKind.z||dist>uReach)gl_Position=vec4(2.,2.,2.,1.);}`;
export const TREE_FS=/*glsl*/`in highp vec3 vP;flat in vec4 vT;
void main(){vec2 q=vec2(gl_PointCoord.x*2.-1.,1.-gl_PointCoord.y*2.);float leaf=texture(uNoise,gl_PointCoord*.045+vT.x*7.).r,r=dot(q,q)+(leaf-.5)*.55;if(r>.92)discard;
  vec3 n=normalize(uRight.xyz*q.x+uUp.xyz*q.y-uAhead.xyz*sqrt(max(1.-dot(q,q),.05))+vec3(0,.35,0));vec3 a=mix(vec3(.030,.048,.020),vec3(.075,.092,.036),vT.x)*(.55+.9*leaf)*(.65+.35*smoothstep(-1.,.6,q.y));
  vec3 c=a*cityLight(vP+n*vT.y,n,.85)+a*LED*(vT.z*vT.z*1.1*uLamps.x);color=vec4(toScreen(withAir(c,vP)),1.);}`;
/** Place of a car: a function of time only, so nothing is sent to the GPU while it drives. */
const DRIVE=/*glsl*/`uniform highp isampler2D uPath;
void drive(vec4 car,vec4 look,out vec3 p,out vec2 dir){
  float len=(car.y-1.)*16.,t=uClock.x,way=sign(car.w),s=mod(car.z*len+car.w*t+way*18.*sin(t*.11+look.w*6.3),len)/16.;int k=clamp(int(s),0,int(car.y)-2),i=int(car.x)+k;float f=s-float(k);
  vec4 a=vec4(texelFetch(uPath,ivec2(i&1023,i>>10),0)),b=vec4(texelFetch(uPath,ivec2((i+1)&1023,(i+1)>>10),0));vec2 d=(b.xy-a.xy)*.5;d=length(d)>.1?normalize(d):vec2(1.,0.);
  dir=d*way;float w=a.w*.1;vec2 q=mix(a.xy,b.xy,f)*.5+vec2(-dir.y,dir.x)*(w>7.?mix(1.8,5.0,look.x):w*.32);p=vec3(q.x,mix(a.z,b.z,f)*.1,q.y);
}`;
export const CAR_VS=/*glsl*/`in vec4 car;in vec4 look;${DRIVE}${BOX}
out highp vec3 vP;out vec3 vN,vWall;flat out vec4 vLook;uniform float uReach;
void main(){vec3 p;vec2 d;drive(car,look,p,d);float kind=floor(look.y*255.+.5);vec3 size=kind>1.5?vec3(11.6,2.5,3.2):kind>.5?vec3(6.2,2.1,2.7):vec3(4.5,1.8,1.5);
  float far=distance(p,uEye.xyz);p.y=max(p.y,groundY(p.xz))+.15+far*.0006;Corner c=corner(gl_VertexID,p.xz,p.y,size.z,size.xy*.5,atan(d.y,d.x),0.,uEye.xz-p.xz);
  vP=c.p;vN=c.n;vWall=vec3(c.wall.xy,size.z);vLook=vec4(look.zw,kind,0.);gl_Position=far>uReach?vec4(2.,2.,2.,1.):uViewProjection*vec4(c.p,1.);}`;
export const CAR_FS=/*glsl*/`in highp vec3 vP;in vec3 vN,vWall;flat in vec4 vLook;
void main(){float k=vLook.x;vec3 a=vLook.z>1.5?mix(vec3(.10,.28,.42),vec3(.55,.55,.52),step(.5,k)):k<.24?vec3(.68,.47,.03):k<.50?vec3(.56,.57,.57):k<.70?vec3(.05,.05,.055):k<.86?vec3(.26,.27,.28):mix(vec3(.34,.05,.04),vec3(.05,.10,.26),step(.93,k));
  vec3 n=normalize(vN);float f=vWall.y/vWall.z,w=fwidth(f);if(n.y<.5)a=mix(a,vec3(.03,.035,.04),smoothstep(.50-w,.50+w,f)*(1.-smoothstep(.90-w,.90+w,f))*.9);else if(vLook.z<.5){float x=vWall.x/4.5;a=mix(a,vec3(.04,.045,.05),step(.20,x)*step(x,.32)+step(.68,x)*step(x,.80));}
  vec3 v=normalize(vP-uEye.xyz);vec3 c=a*cityLight(vP,n,.8)+skyAt(reflect(v,n.y>.5?n:normalize(n+vec3(0,.6,0))))*.05;color=vec4(toScreen(withAir(c,vP)),1.);}`;
/** Head and tail lights as points, and the pool of light in front of each car. */
export const BEAM_VS=/*glsl*/`in vec4 car;in vec4 look;${DRIVE}out vec3 vGlow;out float vSoft;
void main(){vec3 p;vec2 d;drive(car,look,p,d);int k=gl_VertexID;p.y=max(p.y,groundY(p.xz));p+=k==0?vec3(d.x*2.4,.8,d.y*2.4):k==1?vec3(-d.x*2.4,.9,-d.y*2.4):vec3(d.x*11.,.4,d.y*11.);
  vec3 e=uEye.xyz-p;float dist=length(e),c=dot(d,e.xz)/dist,px=uEye.w/dist;vec3 g;float size;
  if(k==0){g=mix(vec3(1.,.93,.80),vec3(.82,.91,1.),step(.45,look.w))*(.10+1.5*smoothstep(-.05,.75,c));size=2.2;}else if(k==1){g=vec3(1.,.055,.03)*(.04+.95*smoothstep(.0,.5,-c));size=1.9;}else{g=vec3(1.,.93,.80)*.17*smoothstep(.02,.25,e.y/dist);size=15.;}
  float s=px*size,m=k==2?0.:1.7;vSoft=k==2?1.:0.;vGlow=g*airTo(p)*uLamps.x*(k==2?1.:1./(1.+dist*dist*2.2e-7))*min(1.,(s+.55)/max(m,.1));if(k<2)vGlow*=finer(s);
  gl_Position=uViewProjection*vec4(p,1.);gl_PointSize=clamp(max(s,m),1.,48.);if(uLamps.x<.02||(k==2&&(s<2.||e.y<20.)))gl_Position=vec4(2.,2.,2.,1.);}`;
export const LAMP_VS=/*glsl*/`in vec3 at;in vec2 look;out vec3 vGlow;out float vSoft;uniform vec2 uGain;
void main(){vec3 p=vec3(at.x*.5,at.z*.1,at.y*.5),e=uEye.xyz-p;float dist=length(e),kind=floor(look.x*255.+.5),t=uClock.x,on=uLamps.x;vSoft=0.;
  vec3 g=kind<.5?mix(mix(LED,SODIUM,step(hash12(at.yx),.18)*.7),vec3(.88,.94,1.),step(.66,hash12(at.xy))*.85):kind<1.5?SODIUM:kind<2.5?vec3(.10,.25,1.):kind<3.5?vec3(1.,.05,.03)*(.12+smoothstep(.15,.6,sin(t*2.6+at.x*.7))):kind<4.5?vec3(1.,.96,.88):kind<5.5?vec3(.1,1.,.45):kind<6.5?vec3(1.,.05,.03):vec3(1.,.97,.90)*.30;
  bool field=kind>1.5&&kind<6.5;float power=look.y*1.35*(field?1.5:1.),s=field?uEye.w*(.35/dist+.0055):uEye.w/dist*2.4*(.5+power),down=kind<1.5?mix(1.,.55,smoothstep(0.,.35,(p.y-uEye.y)/dist)):1.;
  vGlow=g*airTo(p)*(on*power*uGain.x*down*(1.+step(kind,1.5)*1.4*smoothstep(uGain.y*.7,uGain.y,dist))/(1.+dist*dist*1.6e-8))*min(1.,(s+.75)/1.9)*finer(s);if(field)p+=e*min(3./dist,.12);gl_Position=uViewProjection*vec4(p,1.);gl_PointSize=clamp(max(s,1.9),1.,kind>6.5?15.:36.);if(on<.02)gl_Position=vec4(2.,2.,2.,1.);}`;
export const GLOW_FS=/*glsl*/`in vec3 vGlow;in float vSoft;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float k=1.-r;vec3 c=vGlow*(vSoft>.5?k*k:k*k*k*k*.55+exp(-r*26.)*2.2);
  color=vec4(clamp(toScreen(c*.55),0.,1.),1.);}`;
// --- the plan from above: roads, light of the lamps, roofs
export const PLAN_ROAD_VS=/*glsl*/`in vec4 ends;in vec4 rest;out vec2 vS;flat out vec2 vK;void main(){int k=gl_VertexID;vec2 c=vec2(float(k&1),float(k>>1)*2.-1.),a=ends.xy*.5,b=ends.zw*.5,d=b-a;float l=max(length(d),.1);d/=l;float w=rest.z*.1+3.;vec2 p=a+d*mix(-w*.5,l+w*.5,c.x)+vec2(-d.y,d.x)*c.y*w;vS=vec2(c.y*w,w-3.);vK=vec2(rest.w,0.);gl_Position=vec4(planAt(p)*2.-1.,0.,1.);}`;
export const PLAN_ROAD_FS=/*glsl*/`in vec2 vS;flat in vec2 vK;void main(){float r=1.-smoothstep(vS.y-2.,vS.y+3.,abs(vS.x));color=vec4(r,0.,0.,r*vK.x);}`;
export const PLAN_LAMP_VS=/*glsl*/`in vec3 at;in vec2 look;uniform float uPixel;flat out float vG;void main(){float kind=floor(look.x*255.+.5);vG=kind>1.5?0.:look.y*.95;gl_Position=vec4(planAt(at.xy*.5)*2.-1.,0.,1.);gl_PointSize=max(56./uPixel,3.);}`;
export const PLAN_LAMP_FS=/*glsl*/`flat in float vG;void main(){vec2 q=gl_PointCoord*2.-1.;float k=max(1.-dot(q,q),0.);color=vec4(0.,vG*k*k*k,0.,0.);}`;
export const PLAN_HOUSE_VS=/*glsl*/`in vec2 at;in float base,tall;in vec4 size;void main(){int k=gl_VertexID;vec2 c=vec2(float(k&1),float(k>>1))*2.-1.,q=c*size.xy*.5;float a=size.z*${f(Math.PI/256)};vec2 x=vec2(cos(a),sin(a));gl_Position=vec4(planAt(at*.5+x*q.x+vec2(-x.y,x.x)*q.y)*2.-1.,0.,1.);if(size.w>4.5)gl_Position=vec4(2.);}`;
export const SHADERS=Object.freeze({BAKE,TOOLS,LAND_VS,LAND_FS,BOX,HOUSE_VS,EMPTY_FS,HOUSE_FS,TOWER_VS,TOWER_FS,ROAD_VS,ROAD_FS,TREE_VS,TREE_FS,CAR_VS,CAR_FS,BEAM_VS,LAMP_VS,GLOW_FS,PLAN_ROAD_VS,PLAN_ROAD_FS,PLAN_LAMP_VS,PLAN_LAMP_FS,PLAN_HOUSE_VS});
