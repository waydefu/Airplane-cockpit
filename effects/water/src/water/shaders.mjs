// SPDX-License-Identifier: GPL-2.0-only
// Pictures and shaders of the water on the glass. What moves, when and how much is decided in rain-logic.mjs. Own code.
const F=x=>Number(x).toFixed(5),clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const random=seed=>{let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};};

// Panes as six flat sheets: point = O + U u + V v (fitted to the panes, off by less than 9 mm). kind as in PANES_OF; out: which way along u is
// outside; box: the glass that shows, u0 v0 u1 v1; share: how many of the running drops; wiper: which blade.
export const SHEETS=[
  {U:[-.892,0,-.453],V:[.237,.849,-.472],O:[-.422,.594,.834],u0:-1.10,kind:"side",out:-1,box:[-.92,-.33,-.09,.36],share:.75,wiper:0},
  {U:[.469,-.001,-.882],V:[.585,.751,.311],O:[-.598,.598,-.318],u0:-.48,kind:"front",out:1,box:[-.42,-.28,.67,.42],share:1.2,wiper:-1},
  {U:[-.939,.001,-.344],V:[.180,.853,-.490],O:[-.350,.617,.952],u0:-1.68,kind:"aft",out:-1,box:[-1.45,-.35,-.73,.34],share:.35,wiper:0},
  {U:[.892,0,-.452],V:[.238,.849,.471],O:[-.422,.594,-.834],u0:-.10,kind:"side",out:1,box:[.09,-.33,.92,.36],share:.4,wiper:0},
  {U:[.940,-.001,-.344],V:[.180,.852,.490],O:[-.350,.616,-.951],u0:.48,kind:"aft",out:1,box:[.73,-.35,1.45,.34],share:.2,wiper:0},
  {U:[-.469,.001,-.883],V:[.585,.750,-.310],O:[-.599,.599,.318],u0:-.72,kind:"front",out:-1,box:[-.67,-.28,.42,.42],share:1.6,wiper:1}
];
export const V0=-.38;
export const CELL=[1.2,.84];
export const BACK=3; // BACK: the glass is drawn three times as far away along the same line of sight, so that the shell cuts it

/* ---------- pictures made on the phone ---------- */
/** Small drops lying on glass, a square of TILE metres that repeats. rg: from the middle of the drop to here, b: its radius in this direction, a: when it appears. */
export const TILE=.46;
export const REACH=.0062;
export const WIDE=.0024;
export function dropTile(S=512,many=6600){
  const r=random(71),step=TILE/S,out=new Uint8Array(S*S*4),near=new Float32Array(S*S).fill(1e9),G=92,cell=TILE/G,grid=Array.from({length:G*G},()=>[]),drops=[];
  // large ones first; each looks for a free place, some places are left out: clusters and gaps as on real glass
  const size=[];for(let i=0;i<many;i++){const q=r();size.push(q<.42?.00034+.00026*r():q<.80?.0006+.0004*r():q<.955?.0010+.00045*r():.00145+.0004*r());}size.sort((a,b)=>b-a);
  const hole=Array.from({length:26},()=>[r()*TILE,r()*TILE,.012+.026*r()]),far=(a,b)=>{const d=Math.abs(a-b);return Math.min(d,TILE-d);};
  for(const R of size)for(let k=0;k<12;k++){
    const x=r()*TILE,y=r()*TILE;if(k<9&&hole.some(h=>Math.hypot(far(x,h[0]),far(y,h[1]))<h[2]))continue;let free=true;const gx=x/cell|0,gy=y/cell|0;
    for(let j=-1;j<2&&free;j++)for(let i=-1;i<2&&free;i++)for(const d of grid[((gy+j+G)%G)*G+(gx+i+G)%G])if(Math.hypot(far(x,d[0]),far(y,d[1]))<(R+d[2])*1.12+.0002){free=false;break;}
    if(!free)continue;const d=[x,y,R,r()*6.283,r()];grid[gy*G+gx].push(d);drops.push(d);break;}
  for(const [x,y,R,a0,id] of drops){const w=Math.ceil(Math.min(REACH,R+.0034)/step),cx=x/step,cy=y/step;
    for(let j=Math.floor(cy)-w;j<=cy+w;j++)for(let i=Math.floor(cx)-w;i<=cx+w;i++){
      const dx=(i+.5)*step-x,dy=(j+.5)*step-y,l=Math.hypot(dx,dy);if(Math.max(Math.abs(dx),Math.abs(dy))>=REACH)continue;
      const a=Math.atan2(dy,dx),k=clamp(R/.001),R1=R*(1+k*(.14*Math.sin(2*a+a0)+.09*Math.sin(3*a+a0*2.7)-.07*Math.sin(a))),q=l-R1,c=((j+S)%S)*S+(i+S)%S,o=c*4;
      if(q<near[c]){near[c]=q;out[o]=clamp(dx/REACH*.5+.5)*255+.5;out[o+1]=clamp(dy/REACH*.5+.5)*255+.5;out[o+2]=clamp(R1/WIDE)*255+.5;out[o+3]=id*250;}}}
  return out;
}
/** Dashes of water blown over the glass: along x (LONG metres), across y (ACROSS metres). No dash reaches over the ends of x. A bright one stays when little rain falls. */
export const LONG=1.4;
export const ACROSS=.42;
export function dashTile(W=256,H=512,many=980){
  const r=random(37),a=new Float32Array(W*H),out=new Uint8Array(W*H);
  for(let n=0;n<many;n++){const l=(.010+.030*r()**1.5)/LONG*W*(1+.7*r()),x=l/2+2+r()*(W-l-4),y=r()*H,k=.12+.88*r(),w=(.00030+.00034*r())/ACROSS*H+.28,bend=(r()-.5)*2.4;
    for(let i=Math.ceil(x-l/2);i<x+l/2;i++){const e=(i-x)/(l/2),body=Math.pow(Math.max(0,1-e*e),.6)*(.72+.28*Math.sin(i*1.7+n)),yy=y+bend*e*e;for(let j=Math.floor(yy-w*2.5);j<=yy+w*2.5;j++){const q=(j+.5-yy)/w,o=((j%H+H)%H)*W+i;a[o]=Math.max(a[o],k*body*Math.exp(-q*q));}}}
  for(let i=0;i<a.length;i++)out[i]=clamp(a[i])*255;return out;
}

/* ---------- shader pieces ---------- */
export const RAMP="float ramp(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n";
const glassCode=/*glsl*/`
const vec3 EYE_IN=vec3(EYE_AT);uniform vec3 uSheetU[6],uSheetV[6],uSheetO[6];uniform float uSheetFrom[6];
vec2 cellOf(vec2 g,int s){vec2 q=clamp((g-vec2(uSheetFrom[s],${F(V0)}))/vec2(${F(CELL[0])},${F(CELL[1])}),.002,.998);return (q+vec2(float(s%3),float(s/3)))/vec2(3.,2.);}
vec2 mapAt(vec2 g,int s){return (clamp((g-vec2(uSheetFrom[s],${F(V0)}))/vec2(${F(CELL[0])},${F(CELL[1])}),0.,1.)+vec2(float(s%3),float(s/3)))/vec2(3.,2.)*2.-1.;}
vec4 onGlass(vec2 g,int s){vec3 p=uSheetO[s]+uSheetU[s]*g.x+uSheetV[s]*g.y;return uInner*vec4(EYE_IN+(p-EYE_IN)*${F(BACK)},1.);}`;
/** Water shows the outside upside down, wide: its lower part the sky, its upper part the ground. vSpot: the light spot from above. */
const LENS=/*glsl*/`
#define CLEAR(c) (max(c-vRain.rgb*vRain.w,0.)/(1.-vRain.w))
vec3 lens(vec2 n){vec2 q=gl_FragCoord.xy*uSize.zw,s=vec2(q.x-n.x*.16,mix(q.y,.5,.45)-n.y*.34);return CLEAR(textureLod(uSmall,clamp(s,.01,.99),0.).rgb);}
/** A drop, already as screen colour. n: from its middle, 1 at the rim. */
vec3 bead(vec2 n){
  vec3 c=lens(n);float r=length(n),rim=ramp(.45,1.05,r);c*=mix(1.06,.60,rim*(.45+.55*ramp(-.7,.6,n.y)));
  return c+vSpot*(ramp(.55,.0,length(n-vec2(-.2,.42)))*.16);
}`;
const SPOT="vSpot=toScreen(uAmbient.rgb*.5+uSunColor.rgb*.5);";
/** vFlow: where 1 m along the flow of the air leads on the screen, in shares of the picture. */
export const GLASS_VS=/*glsl*/`in vec3 at;in vec2 uv;out vec2 vG;out vec2 vFlow;flat out int vS;flat out vec3 vSpray,vSpot;flat out vec4 vRain;uniform vec4 uFlow[6];${glassCode}
void main(){vRain=rainLayer();vSpray=toScreen(skyAt(vec3(uAhead.x,.12,uAhead.z))*.8);${SPOT}int t=gl_VertexID/3,s=t<6?0:t<11?1:t<18?2:t<24?3:t<31?4:5;vS=s;vG=uv;gl_Position=uInner*vec4(EYE_IN+(at-EYE_IN)*${F(BACK)},1.);
  vec4 a=onGlass(uv,s),b=onGlass(uv+uFlow[s].xy*.02,s);vFlow=a.w>.05&&b.w>.05?clamp((b.xy/b.w-a.xy/a.w)*25.,-3.,3.):vec2(0.);}`;
/**
 * uFlow: direction of the air on this pane (u, v), widest lying drop mm, share of the lamps that melt.
 * uDash: share of the pane under dashes, how far the two layers have run (in lengths of the picture), 0. uPour: share of lying drops, softness of an edge in pixels, is it raining, 0.
 */
export const GLASS_FS=ghost=>/*glsl*/`in vec2 vG;in vec2 vFlow;flat in int vS;flat in vec3 vSpray,vSpot;flat in vec4 vRain;uniform sampler2D uDrops,uDashes,uWater,uWave,uGhost;uniform vec4 uFlow[6],uDash[6],uPour;${glassCode}
${LENS}
/** One layer of lying drops: xy from the middle in radii, z how much of the pixel it covers. */
vec3 drops(vec2 g,float scale,float px,bool fine){
  vec2 q=g*(scale*${F(512/TILE)});vec4 t=texelFetch(uDrops,ivec2(floor(q))&511,0);if(t.b<.01)return vec3(0.);
  vec2 off=((t.xy*2.-1.)*${F(REACH)}+(fract(q)-.5)*${F(TILE/512)})/scale;vec2 w=texture(uWater,cellOf(vG-(fine?off.yx:off),vS)).rg;
  float full=fine?ramp(.10,.75,w.g)*.9:w.r,grown=ramp(t.a*.84,t.a*.84+.16,full),r=t.b*${F(WIDE)}/scale*(.5+.5*grown),d=r*2000.;
  r*=1.-ramp(uFlow[vS].z*.75,uFlow[vS].z,d);float soft=px*uPour.y,k=min(1.,2.*r/soft);
  return vec3(off/max(r,1e-5),clamp((r-length(off))/soft+.5,0.,1.)*k*k*step(.02,grown)*uPour.x);
}
float dashOf(float a,float c,float run,float px,float share){
  float x=a*${F(1/LONG)}-run,id=floor(x);float t=textureLod(uDashes,vec2(x-id,c*${F(1/ACROSS)}+hash12(vec2(id,float(vS)))),max(0.,log2(px*${F(512/ACROSS)})-.2)).r;return ramp(.50-.46*share,.82-.50*share,t);
}
void main(){
  vec2 at=gl_FragCoord.xy*uSize.zw;vec3 c=texture(uOutside,at).rgb;
  #ifndef DRY
  float px=max(length(dFdx(vG)),length(dFdy(vG)))*.85;vec2 w=texture(uWater,cellOf(vG,vS)).rg;float wet=ramp(.0,.5,w.r);
  #ifdef SMEAR // much water: lamps melt along the flow, edges waver
  {float s=uFlow[vS].w*wet;if(s>.01){vec2 n=(texture(uWave,vec2(dot(vG,uFlow[vS].xy)*.8-uDash[vS].y*1.5,dot(vG,vec2(-uFlow[vS].y,uFlow[vS].x))*4.)).xy-.5)*(.045*s),f=vFlow*(.035*(.35+s)),p=at+n;
    float j=hash12(gl_FragCoord.xy)-.5;vec3 m=vec3(0.);float q=.001,edge=.88*min(c.g,.6);for(int i=0;i<4;i++){vec3 t=textureLod(uSmall,clamp(p+f*(float(i)-1.5+j)*.67,.005,.995),0.).rgb;float o=step(edge,t.g);m+=t*o;q+=o;} /* behind the pillars there is nothing: not that */ c=mix(c,m/q,min(1.,s*1.6)*step(.5,q));}}
  #endif
  #ifdef DASH
  {float a=dot(vG,uFlow[vS].xy),k=dot(vG,vec2(-uFlow[vS].y,uFlow[vS].x))/(1.15+.30*a),m=dashOf(a,k,uDash[vS].y,px,uDash[vS].x)+.7*dashOf(a*.71+.3,k*.83+.11,uDash[vS].z,px,uDash[vS].x);m*=mix(.12,1.,wet);
    if(m>.01){vec3 e=CLEAR(textureLod(uSmall,vec2(at.x,.92-.84*at.y),0.).rgb);c=mix(c,e*1.10+vSpray*.05,min(m,1.)*(.62-.30*uDash[vS].x));}c=mix(c,vSpray,wet*uDash[vS].x*.10);}
  #endif
  #ifdef LIE
  // what is too fine to be seen as drops takes a little contrast
  c=mix(c,vSpray,(w.r*w.r*.07+w.g*.02)*uPour.z*uPour.x);
  // running water, thin: a fresh trail, the line the blade leaves
  if(w.g>.40){vec2 o=vec2(${F(1/3/CELL[0])},${F(.5/CELL[1])})*max(px,.0024),h=cellOf(vG,vS);vec2 n=vec2(texture(uWater,h+vec2(o.x,0.)).g,texture(uWater,h+vec2(0.,o.y)).g)-w.g;
    float k=ramp(.40,.72,w.g)*uPour.x;c=mix(c,max(c*.76,CLEAR(textureLod(uSmall,clamp(at-n*vec2(.16,.24)+vec2(0.,.02),.01,.99),0.).rgb)*(1.04-.22*clamp(length(n)*2.,0.,1.)+clamp(n.y*.8-n.x*.35,-.18,.34))),k*.85);}
  if(w.g>.08){vec3 f=drops(vG.yx+.13,1.2,px,true);if(f.z>.01)c=mix(c,bead(f.yx),f.z*.9);}
  vec3 d=drops(vG+vec2(float(vS)*.171,0.),1.,px,false);if(d.z>.01)c=mix(c,bead(d.xy),d.z*.95);
  #endif
  #endif
  color=vec4(c+max(texture(uGhost,cellOf(vG,vS)).rgb*(1./${F(ghost)})+(hash12(gl_FragCoord.xy)-.5)/255.,0.),1.);
}`;

/** A drop that gathers or runs. at: u, v, radius, tail in radii; more: sheet, direction, a number of its own. */
export const RUN_VS=/*glsl*/`in vec4 at;in vec4 more;out vec2 vQ;flat out vec4 vL;flat out vec4 vRain;flat out vec3 vSpot;uniform float uSoft;${glassCode}
void main(){vRain=rainLayer();${SPOT}int s=int(more.x+.5);vec2 dir=more.yz,side=vec2(-dir.y,dir.x),c=vec2(gl_VertexID&1,gl_VertexID>>1);vec4 m=onGlass(at.xy,s);float px=max(m.w,.05)/${F(BACK)}/uEye.w,e=1.25+uSoft*px/at.z;
  vQ=vec2((c.x*2.-1.)*e,mix(-e,at.w+uSoft*px/at.z,c.y));vL=vec4(at.w,more.w,uSoft*px/at.z,side.x);gl_Position=at.z<.0002?vec4(2.,2.,2.,1.):onGlass(at.xy+(side*vQ.x-dir*vQ.y)*at.z,s);}`;
export const RUN_FS=/*glsl*/`in vec2 vQ;flat in vec4 vL;flat in vec4 vRain;flat in vec3 vSpot;${LENS}
void main(){float a=atan(vQ.y,vQ.x),t=clamp(vQ.y/max(vL.x,.01),0.,1.),around=1.+.12*sin(2.*a+vL.y*6.3)+.07*sin(3.*a+vL.y*17.),r=vQ.y<0.?length(vQ):length(vec2(vQ.x/mix(1.,.42,t),vQ.y/max(vL.x,1.)));
  float cover=clamp((around-r)/vL.z+.5,0.,1.)*min(1.,4./(vL.z*vL.z));if(cover<.01)discard;vec2 n=vec2(vQ.x*sign(vL.w),(vQ.y<0.?-vQ.y:-vQ.y/max(vL.x,1.))*-sign(vL.w));color=vec4(bead(n*min(1.,1./max(length(n),.01))),1.)*cover;}`;

/* ---------- the map of water: r how far the small drops have grown, g thin running water ---------- */
/** Over what is there: a, how much of it goes; g, what comes instead. */
export const TRAIL_VS=/*glsl*/`in vec4 at;in vec4 more;in vec2 was;out vec2 vQ;flat out vec2 vLong;${glassCode}
void main(){int s=int(more.x+.5);vec2 d=at.xy-was;float l=length(d);vec2 dir=l>1e-5?d/l:more.yz,side=vec2(-dir.y,dir.x),c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float r=max(at.z*1.75,.0040);vLong=vec2(l/r,at.w>1.05?1.:0.);vQ=vec2(c.x*1.3,c.y>0.?vLong.x+1.3:-1.3);
  gl_Position=at.z<.0002?vec4(2.,2.,2.,1.):vec4(mapAt(was+(side*vQ.x+dir*vQ.y)*r,s),0.,1.);}`;
export const TRAIL_FS=/*glsl*/`in vec2 vQ;flat in vec2 vLong;void main(){float back=step(vQ.y,0.)*vLong.y,r=mix(length(vec2(vQ.x,vQ.y-clamp(vQ.y,0.,vLong.x))),abs(vQ.x),back),k=ramp(1.25,.70,r)*(1.-back*ramp(.0,-.5,vQ.y));
  color=vec4(0.,k*ramp(.62,.22,r)*vLong.y*(.70+.30*noise2(gl_FragCoord.xy*.21)),0.,k);}` /* behind its beginning the way of the last picture stays as it is */;
/** The part the blade went over since the last picture: dry; a thin line of water just outside its tip. */
export const WIPE_VS=/*glsl*/`uniform vec4 uArc;uniform vec3 uHub;uniform float uSheet;out float vR;${glassCode}
void main(){int s=int(uSheet+.5);float k=float(gl_VertexID>>1)/12.,q=float(gl_VertexID&1),r=mix(uArc.z-.006,uArc.w+.010,q),a=mix(uArc.x,uArc.y,k);vR=r-uArc.z;vec2 g=uHub.xy+vec2(sin(a),cos(a))*r;gl_Position=vec4(mapAt(g,s),0.,1.);}`;
export const WIPE_FS=/*glsl*/`in float vR;uniform float uRidge;uniform vec4 uArc;void main(){float l=uArc.w-uArc.z,in_=ramp(-.003,.002,vR)*ramp(l+.002,l-.003,vR),tip=ramp(l-.001,l+.003,vR)*ramp(l+.010,l+.005,vR);color=vec4(0.,tip*uRidge*.9,0.,max(in_,tip));}`;
/** Where the blade turns it leaves its water: a line along the blade, uneven, 5 to 10 mm wide. uArc: angle, side of it, from, to. */
export const LINE_VS=/*glsl*/`uniform vec4 uArc;uniform vec3 uHub;uniform float uSheet;out vec2 vQ;${glassCode}
void main(){int s=int(uSheet+.5);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);float r=mix(uArc.z,uArc.w,c.y);vec2 dir=vec2(sin(uArc.x),cos(uArc.x)),side=vec2(dir.y,-dir.x)*uArc.y;vQ=vec2(c.x*.020-.004,r);gl_Position=vec4(mapAt(uHub.xy+dir*r+side*vQ.x,s),0.,1.);}`;
export const LINE_FS=/*glsl*/`in vec2 vQ;uniform float uRidge;uniform vec4 uArc;void main(){float n=noise2(vec2(vQ.y*24.,uArc.x*7.)),w=.004+.007*n,k=ramp(-.005,.002,vQ.x)*ramp(w+.004,w-.003,vQ.x)*ramp(uArc.z,uArc.z+.03,vQ.y)*ramp(uArc.w,uArc.w-.01,vQ.y);color=vec4(0.,k*uRidge*(.75+.25*n),0.,k);}`;
/** Drops fall on the glass: every place gets a little, not all the same. uAdd: share per sheet. */
export const FILL_FS=/*glsl*/`uniform float uAdd[6];uniform float uSeed;in vec2 vUv;void main(){vec2 q=vUv*vec2(3.,2.);int s=int(q.x)+3*int(q.y);float a=uAdd[s]*(.55+.9*noise2(q*37.+uSeed*vec2(3.1,1.7)))*255.;color=vec4(floor(a+hash12(gl_FragCoord.xy+uSeed*17.))/255.,0.,0.,0.);}`;
export const FLAT_FS=/*glsl*/`uniform vec4 uAdd;in vec2 vUv;void main(){color=uAdd;}`;

/** Arm and blade: a bar on the glass; in front of it the water it pushes. uBar.x: -1 or 1, which way it goes; uBar.y: how much water. */
export const BLADE_VS=/*glsl*/`uniform vec4 uBar;uniform vec4 uHub;out vec2 vQ;flat out float vPart;flat out vec4 vRain;flat out vec3 vSpot;${glassCode}
void main(){vRain=rainLayer();${SPOT}int s=int(uHub.w+.5);int part=gl_VertexID/6,i=gl_VertexID%6;vec2 c=vec2(i==1||i==2||i==4?1.:0.,i==2||i==4||i==5?1.:0.);
  float r0=part==0?0.:uBar.z,r1=part==0?mix(uBar.z,uBar.w,.62):uBar.w,w0=part==0?.0115:.0075,w1=part==0?.0050:.0055;vec2 dir=vec2(sin(uHub.z),cos(uHub.z)),side=vec2(dir.y,-dir.x);
  vQ=vec2(c.x*2.-1.,c.y);vPart=float(part);float x=(c.x*2.-1.)*mix(w0,w1,c.y)+(part==0?.010:0.);if(part==2)x=uBar.x*(.004+c.x*(.004+.010*uBar.y));gl_Position=part==2&&uBar.y<.01?vec4(2.,2.,2.,1.):onGlass(uHub.xy+dir*mix(r0,r1,c.y)+side*x,s);}`;
export const BLADE_FS=/*glsl*/`in vec2 vQ;flat in float vPart;flat in vec4 vRain;flat in vec3 vSpot;${LENS}
void main(){if(vPart>1.5){float x=vQ.x*.5+.5,k=ramp(1.,.35,x)*(.45+.55*noise2(vec2(vQ.y*46.,uClock.x*5.)))*ramp(0.,.05,vQ.y)*ramp(1.,.96,vQ.y);color=vec4(bead(vec2(.2,-.7+x*1.2))*1.1,1.)*(k*.75);return;}
  float x=vQ.x,edge=ramp(1.,.82,abs(x));vec3 c=(vPart<.5?vec3(.030,.031,.033):vec3(.012))*(uAmbient.rgb*1.6+uSunColor.rgb*.25+vec3(.10,.085,.06)*uLamps.x)+uAmbient.rgb*(.10*ramp(.55,.1,abs(x+.35)));color=vec4(toScreen(c),1.)*edge;}`;

/** What shines inside: displays, lit legends, the chart light. The glass shows it upside down in front of the night. */
const INSIDE=/*glsl*/`
vec3 insideGlow(vec3 p,vec3 r){
  vec3 c=vec3(0);if(r.y>-.05)return c;float t=(-.12-p.y)/r.y;vec3 h=p+r*t;if(t>4.)return c;float z=abs(h.z);
  vec2 cdu=abs(vec2(h.x+.10,z-.20))-vec2(.070,.062);float m=ramp(.06,-.05,max(cdu.x,cdu.y))*(.88+.12*sin(h.x*110.));c+=vec3(.10,.46,.40)*m*.55;
  float du=length(max(abs(vec2(h.x+.50,z-.56))-vec2(.07,.17),0.));c+=vec3(.10,.17,.30)*exp(-du*du*160.)*.45;
  c+=vec3(1.,.66,.34)*(.20*exp(-dot(vec2(h.x-.18,z),vec2(h.x-.18,z))*14.)+.16*exp(-dot(vec2(h.x-.15,z-.80),vec2(h.x-.15,z-.80))*18.));
  return c;
}
vec3 ghostAt(vec3 p,int s,float up){
  vec3 e=normalize(p-EYE_IN),n=normalize(cross(uSheetU[s],uSheetV[s]));if(dot(n,e)>0.)n=-n;float fr=.045+.9*pow5(1.-abs(dot(n,e))),lamp=uLamps.x*min(1.,uAmbient.w*1.67);
  vec3 back=insideGlow(p,reflect(e,n))*(fr*.75*lamp)+vec3(.0050,.0056,.0066)*(lamp*ramp(.35,-.35,up))+uAmbient.rgb*.010;return max(toScreen(back+.004)-toScreen(vec3(.004)),0.);
}`;
/** The flight deck in the glass, kept as a picture: eye and panes never move against each other, so it changes only with the light. */
export const GHOST_FS=scale=>/*glsl*/`in vec2 vUv;${glassCode}${INSIDE}
void main(){vec2 q=vUv*vec2(3.,2.),c=min(floor(q),vec2(2.,1.));int s=int(c.x)+3*int(c.y);vec2 g=vec2(uSheetFrom[s],${F(V0)})+(q-c)*vec2(${F(CELL[0])},${F(CELL[1])});
  color=vec4(ghostAt(uSheetO[s]+uSheetU[s]*g.x+uSheetV[s]*g.y,s,g.y)*${F(scale)},1.);}`;
