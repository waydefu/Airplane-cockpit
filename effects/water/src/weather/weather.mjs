// SPDX-License-Identifier: GPL-2.0-only
// Weather seen from the seat: rain in the air, drops on the glass that bend the picture behind them, wipers, a wet apron that mirrors
// its lamps, halos in fog, lightning, and the flight deck mirrored in the glass at night. Everything is computed; nothing is downloaded.
// The apron, terminal, parked aircraft and bus are made up (示意): something has to shine in the puddles until the real airport is there.
// Works from scenes/weather.mjs unchanged. Own code; no code or picture from anybody else.
import {RAY} from "../lib/glsl.mjs";
import {planesOf,boxSeen} from "../lib/cull.mjs";
import {createGlass} from "../water/glass.mjs";
import {KT,rateOf,rainVector,curtain} from "../water/rain-logic.mjs";
const F=x=>Number(x).toFixed(5),RAD=Math.PI/180,frac=x=>x-Math.floor(x),clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const random=seed=>{let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};};

/* ---------- the stand: s metres ahead of the nose wheel, t metres to the right; heading 150 ---------- */
const AX=Math.sin(150*RAD),AZ=-Math.cos(150*RAD),RX=-AZ,RZ=AX;
export const stand=(s,t,y=0)=>[s*AX+t*RX,y,s*AZ+t*RZ];
const TERMINAL={s:92,from:-170,to:46,height:12.5},ROAD=61;
/** Lamps that light the ground: [ahead, right, height, red, green, blue, strength]. The first eight count on every phone. */
const LAMPS=[
  [80,-34,20,1,.80,.56,1500],[80,40,20,1,.80,.56,1500],[80,-104,20,1,.62,.30,1300],[84,108,20,1,.80,.56,1300],
  [ROAD,0,1.1,.93,.96,1,60],            // the bus, moves
  [90,-12,5.2,1,.86,.66,70],[90,24,5.2,1,.86,.66,70],[-34,-86,20,1,.80,.56,1300],
  [90,-52,5.2,1,.86,.66,70],[150,190,20,1,.62,.30,1300],[40,-64,3.6,.95,.97,1,60],[44,52,3.6,.95,.97,1,60]
];

/* ---------- pictures made on the phone ---------- */
/** Drops lying on glass, tile of TILE metres. rg: from the middle of the nearest drop to here, b: its radius in this direction, a: a number of its own. */
const TILE=.52,REACH=.0135,BIG=.0075;
export function dropTile(S=512,cells=34){
  const r=random(71),n=cells*cells,X=new Float32Array(n),Y=new Float32Array(n),R=new Float32Array(n),A=new Float32Array(n),I=new Float32Array(n),step=TILE/cells,out=new Uint8Array(S*S*4);
  for(let i=0;i<n;i++){X[i]=(i%cells+.12+.76*r())*step;Y[i]=((i/cells|0)+.12+.76*r())*step;const q=r();R[i]=q<.50?.0010+.0013*r():q<.88?.0024+.0021*r():.0045+.0028*r();A[i]=r()*6.283;I[i]=r();}
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const px=(x+.5)/S*TILE,py=(y+.5)/S*TILE,cx=Math.floor(px/step),cy=Math.floor(py/step);let best=1e9,bx=0,by=0,br=0,bi=0;
    for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const k=((cy+j+cells)%cells)*cells+(cx+i+cells)%cells;let dx=px-X[k],dy=py-Y[k];if(dx>TILE/2)dx-=TILE;if(dx<-TILE/2)dx+=TILE;if(dy>TILE/2)dy-=TILE;if(dy<-TILE/2)dy+=TILE;
      const a=Math.atan2(dy,dx),R1=R[k]*(1+.13*Math.sin(2*a+A[k])+.09*Math.sin(3*a+A[k]*2.7)-.10*Math.sin(a)),q=Math.hypot(dx,dy)/R1;if(q<best){best=q;bx=dx;by=dy;br=R1;bi=I[k];}}
    const o=(y*S+x)*4;out[o]=clamp(bx/REACH*.5+.5)*255+.5;out[o+1]=clamp(by/REACH*.5+.5)*255+.5;out[o+2]=clamp(br/BIG/1.25)*255+.5;out[o+3]=bi*255;
  }
  return out;
}
/** Smooth waves that repeat: rg slope, b height, a coarse blotches. */
export function waveTile(S=256){
  const r=random(5),W=[];for(let i=0;i<30;i++){const f=2+Math.floor(r()**1.6*17),a=r()*6.283;W.push([Math.round(Math.cos(a)*f),Math.round(Math.sin(a)*f),r()*6.283,1/(1+f*.33)]);}
  const h=new Float32Array(S*S),b=new Float32Array(S*S),out=new Uint8Array(S*S*4);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){let v=0,c=0;for(let i=0;i<30;i++){const [u,w,p,k]=W[i],q=Math.sin((x*u+y*w)/S*6.28318+p)*k;v+=q;if(i<30&&Math.abs(u)+Math.abs(w)<8)c+=q;}h[y*S+x]=v;b[y*S+x]=c;}
  const at=(x,y)=>h[((y+S)%S)*S+(x+S)%S];for(let y=0;y<S;y++)for(let x=0;x<S;x++){const o=(y*S+x)*4;out[o]=clamp(.5+(at(x+1,y)-at(x-1,y))*.9)*255;out[o+1]=clamp(.5+(at(x,y+1)-at(x,y-1))*.9)*255;out[o+2]=clamp(.5+at(x,y)*.11)*255;out[o+3]=clamp(.5+b[y*S+x]*.16)*255;}
  return out;
}
/** Rain far away as fine lines, repeats. */
export function streakTile(S=256){
  const r=random(23),a=new Float32Array(S*S),out=new Uint8Array(S*S);
  for(let i=0;i<620;i++){const x=r()*S,y=r()*S|0,l=16+r()*54,k=.18+.82*r()**2,w=.5+.45*r();for(let j=0;j<l;j++){const e=Math.sin((j+.5)/l*Math.PI);for(let q=-1;q<2;q++){const X=Math.floor(x)+q,d=Math.abs(X+.5-x),m=Math.max(0,1-d/w/1.4);a[((y+j)%S)*S+(X+S)%S]+=k*e*m;}}}
  for(let i=0;i<a.length;i++)out[i]=clamp(a[i])*255;return out;
}

/* ---------- shader pieces ---------- */
/** Smooth step that may also fall (a > b), which the built-in one leaves undefined. */
const RAMP="float ramp(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n";
/** Back from the screen to light, near enough for mirrors and lenses (the colour matrices of the film curve are left out). */
const LINEAR=/*glsl*/`vec3 fromScreen(vec3 s){vec3 y=min(pow(max(s,0.),vec3(2.2)),vec3(.955)),a=1.-.983729*y,b=.0245786-.432951*y,c=.000090537+.238081*y;return (-b+sqrt(b*b+4.*a*c))/(4.*a);}`;
const lampCode=n=>/*glsl*/`
#define LAMPS ${n}
uniform vec4 uLampAt[LAMPS];uniform vec4 uLampColor[LAMPS];
/** How brightly the lamps burn in this picture's exposure. */
float lampsOn(){return uLamps.x*min(1.,uAmbient.w*1.67);}`;
const APRON=/*glsl*/`const vec2 AHEAD=vec2(${F(AX)},${F(AZ)}),RIGHT=vec2(${F(RX)},${F(RZ)});vec2 standOf(vec2 xz){return vec2(dot(xz,AHEAD),dot(xz,RIGHT));}`;

/* ---------- ground ---------- */
const GROUND_VS=/*glsl*/`in vec2 at;out vec3 vP;uniform float uAround;
void main(){vec2 p=at+uEye.xz*uAround;float out_=max(abs(p.x)-1550.,abs(p.y+80.)-370.);vP=vec3(p.x,-clamp(out_*.05,0.,7.),p.y);gl_Position=uViewProjection*vec4(vP,1.);}`;
const groundFS=n=>/*glsl*/`in vec3 vP;uniform sampler2D uWave;uniform float uLocal;${lampCode(n)}${APRON}${LINEAR}
float line(float x,float half_,float soft){return clamp((half_-abs(x))/soft+.5,0.,1.);}
void main(){
  vec2 q=vP.xz,g=standOf(q);if(uLocal>.5&&max(abs(g.x-18.)-86.,abs(g.y)-230.)>2.-4.*hash12(floor(q*4.)))discard;
  vec3 toEye=uEye.xyz-vP;float dist=length(toEye);vec3 v=toEye/dist;
  float soft=max(length(fwidth(g)),.01),fine=clamp(1.6-soft*.6,0.,1.),along=max(length(dFdx(g)),length(dFdy(g)));
  float field=ramp(8.,-8.,max(abs(q.x)-1500.,abs(q.y+80.)-330.));
  // what it is made of
  vec4 w1=texture(uWave,g*.021),w2=texture(uWave,g*.137);vec4 grain=texture(uNoise,g*.9);
  vec2 rw=vec2(q.x*.99939+q.y*.0349+60.,q.y*.99939-q.x*.0349+300.); // along 092 and to its right, from the middle of the runway
  float pad=ramp(2.,-2.,max(abs(g.x-18.)-86.,abs(g.y)-230.)),strip=line(rw.y,30.,1.)*step(abs(rw.x),1302.),taxi=line(rw.y-112.,11.5,1.)*step(abs(rw.x),1302.);
  float paved=max(pad,max(strip,taxi));
  vec2 joint=abs(fract(g/6.)-.5)*6.;float seam=max(line(3.-joint.x,.022,soft),line(3.-joint.y,.022,soft))*fine*pad;
  float slab=hash12(floor(g/6.));
  vec3 concrete=vec3(.215,.208,.195)*(.80+.18*slab+.30*(w1.a-.5)+.35*(w2.b-.5)*fine+.16*(grain.r-.5)*fine),asphalt=vec3(.078,.079,.082)*(.85+.4*w1.b);
  float oil=ramp(.60,.78,w1.b*.6+w2.a*.4);concrete*=1.-.42*oil;
  vec3 grass=mix(vec3(.085,.115,.045),vec3(.13,.135,.06),w1.a)*(.75+.5*w2.b),town=mix(vec3(.10,.12,.07),vec3(.19,.185,.175),ramp(.4,.62,texture(uWave,q*.0011).a));
  vec3 a=mix(town,mix(grass,mix(asphalt,concrete,pad),paved),field);
  // paint: road in front of the building, stand lines, runway
  float road=g.x-${F(ROAD)},wear=.55+.45*ramp(.36,.6,w2.b*.7+grain.g*.3),white=max(line(abs(road)-4.,.08,soft),line(road,.07,soft)*step(.5,fract(g.y/6.)))*step(abs(g.y),200.);
  float yellow=max(line(g.y,.09,soft)*step(g.x,9.),line(abs(fract((g.y+22.5)/45.)*45.-22.5),.09,soft)*step(8.,abs(g.y))*step(g.x,12.)*step(-60.,g.x));
  float red=line(g.x-24.,.09,soft)*step(abs(g.y),200.)+max(line(abs(g.y-22.5),.07,soft),line(abs(g.y+22.5),.07,soft))*step(g.x,24.)*step(-50.,g.x);
  float hatch=step(.5,fract((g.x+g.y)/2.2))*step(24.,g.x)*step(g.x,29.)*step(abs(g.y),200.)*.55*fine+.27*(1.-fine)*step(24.,g.x)*step(g.x,29.)*step(abs(g.y),200.);
  a=mix(a,vec3(.56,.55,.52),clamp(white+strip*max(line(rw.y,.45,soft)*step(.45,fract(rw.x/60.)),line(abs(rw.y)-29.,.45,soft)),0.,1.)*wear*max(pad,strip));
  a=mix(a,vec3(.50,.31,.03),clamp(yellow+taxi*line(rw.y-112.,.1,soft),0.,1.)*wear*max(pad,taxi));a=mix(a,vec3(.34,.045,.035),clamp(red+hatch,0.,1.)*wear*pad);
  a=mix(a,vec3(.022),seam*.8);
  // water: a film everywhere, and puddles where the slabs have sunk
  float wet=uWet.x,low=w1.b*.52+w2.a*.36+.10*slab+.05*grain.b*fine,pool=ramp(1.03-uWet.y*.60,1.09-uWet.y*.60,low+.38)*paved*ramp(0.,.2,uWet.y);
  a*=mix(1.,mix(.50,.62,pool),wet*mix(.6,1.,paved));
  float rough=mix(.36,.17,wet)*mix(.75,1.3,w2.a);rough=mix(rough,.035,pool);
  vec2 stir=vec2(0);
  #ifdef RINGS
  if(uWet.z>.02&&dist<70.){for(int k=0;k<2;k++){vec2 c=g*(2.6+float(k)*1.3)+float(k)*7.3,i=floor(c),f=fract(c)-.5;float t=uClock.x*(1.5+.3*float(k))+hash12(i)*9.,life=fract(t);vec2 o=(vec2(hash12(i+floor(t)*1.7),hash12(i+floor(t)*2.3+5.))-.5)*.5;f-=o;float r=length(f)+1e-4,x=(r-life*.42)*34.;
    stir+=f/r*sin(x)*exp(-x*x*.10)*(1.-life)*step(hash12(i+floor(t)*3.1),uWet.z*1.3+.1);}stir*=1.-ramp(25.,70.,dist);}
  #endif
  vec4 r1=texture(uWave,g*.31+uCloudMove.zw*uClock.x*.02),r2=texture(uWave,g*.83-vec2(.7,.31)*uClock.x*.6);
  vec2 slope=((r1.xy-.5)*.035*(1.+uWet.w)+(r2.xy-.5)*(.11*uWet.z))*mix(.45,1.,pool)+(w2.xy-.5)*.05*(1.-pool)+stir*.10*mix(.35,1.,pool);slope*=wet;
  vec3 n=normalize(vec3(-(slope.x*AHEAD+slope.y*RIGHT),1.).xzy);
  vec3 c=a*lightOn(vP,vec3(0,1,0));
  float film=wet*mix(.12,1.,paved),nv=max(v.y,.012),fresnel=(.02+.98*pow5(1.-nv))*mix(.62,1.,pool)*film;fresnel=mix(fresnel,fresnel*.35,ramp(.2,.9,1.-field));
  // lamps: pools of light and long streaks towards the eye
  float on=lampsOn();
  if(on>.001){vec3 lit=vec3(0),shine=vec3(0);float al=max(rough*rough,.004),a2=al*al;
    for(int i=0;i<LAMPS;i++){vec3 l=uLampAt[i].xyz-vP;float d2=dot(l,l),d=sqrt(d2);l/=d;float e=uLampColor[i].a*max(l.y,0.)/d2*ramp(260.,130.,d);if(e<1e-5)continue;
      lit+=uLampColor[i].rgb*e;vec3 h=normalize(l+v);float nh=dot(n,h),k=nh*nh*(a2-1.)+1.,D=a2/(3.14159*k*k),vh=max(dot(v,h),0.);
      shine+=uLampColor[i].rgb*min(e*D*(.02+.98*pow5(1.-vh))/(4.*max(nv*max(l.y,.02),.004)+al),14.);}
    c+=a*lit*(on*.32)+shine*(on*film*mix(.22,.10,pool));}
  float cs=max(dot(n,normalize(uSun.xyz+v)),0.);c+=uSunColor.rgb*(min(pow(cs,mix(90.,900.,pool)*max(wet,.05)+8.)*mix(1.5,12.,pool),9.)*fresnel*sunShade(vP));
  if(film>.01){
    vec3 r=reflect(-v,n);r.y=abs(r.y);vec3 m;
    #ifdef TAPS
    if(uKind.x<.5){ // the mirror picture, smeared up and down where the surface is rough
      vec2 uv=gl_FragCoord.xy*uSize.zw+uFog.zw+vec2(dot(slope,vec2(-.2,1.)),slope.x)*vec2(.35,.9)*clamp(12./dist,.10,1.);float span=mix(.30,.010,pool)*clamp(18./dist,.12,1.),j=dither(gl_FragCoord.xy+uClock.w*3.),sum=0.;m=vec3(0);
      for(int i=0;i<TAPS;i++){float x=((float(i)+j)/float(TAPS)-.35),k=exp(-x*x*5.);m+=fromScreen(texture(uMirror,vec2(uv.x+(hash12(gl_FragCoord.xy+float(i))-.5)*span*.05,clamp(uv.y+x*span,.004,.996))).rgb)*k;sum+=k;}m/=sum;
      m=mix(skyAt(r),m,ramp(.02,.06,uWet.x)*uLamps.z);}else
    #endif
    m=skyAt(r);
    c=c*(1.-fresnel*.8)+m*fresnel;
  }
  // spray over the ground in heavy rain
  color=vec4(toScreen(withAir(c,vP)),1.);
}`;

/* ---------- terminal, masts, parked aircraft, bus: made up ---------- */
// kind: 0 plain, 1 curtain wall, 2 lamp, 3 aircraft skin, 4 metal roof, 5 lit strip, 6 red lamp, 7 bus side, 8 pier window band
const THINGS_VS=/*glsl*/`in vec3 at;in vec3 normal;in vec4 paint;in vec4 tag;out vec3 vP,vN,vPaint;out vec2 vWall;flat out int vKind;uniform vec3 uMove;
void main(){vP=at+uMove;vN=normal;vPaint=paint.rgb;vKind=int(tag.x+.5);vWall=tag.yz;gl_Position=uViewProjection*vec4(vP,1.);}`;
const thingsFS=n=>/*glsl*/`in vec3 vP,vN,vPaint;in vec2 vWall;flat in int vKind;${lampCode(n)}
void main(){
  vec3 n=normalize(vN),v=normalize(uEye.xyz-vP),a=vPaint,glow=vec3(0);float on=lampsOn(),shine=.0,night=min(1.,uAmbient.w*1.67);
  if(vKind==1||vKind==8){ // glass wall with a lit hall behind it
    vec2 cell=vKind==1?vec2(1.6,3.9):vec2(1.3,2.4),q=vWall/cell,f=fract(q),i=floor(q);float w=max(fwidth(q.x),fwidth(q.y)),bar=max(ramp(.045+w,.045,min(f.x,1.-f.x)),ramp(.06+w,.06,min(f.y,1.-f.y)*(vKind==1?1.:.6)));
    bar=mix(bar,.18,clamp(w*2.5-.4,0.,1.));
    vec3 e=normalize(vP-uEye.xyz);float deep=9./max(abs(dot(e,n)),.2);vec2 in_=vec2(vWall.x+dot(e.xz,vec2(n.z,-n.x))*deep*.5,vWall.y+e.y*deep);
    float bay=hash12(vec2(floor(in_.x/8.),i.y)),hall=.35+.65*ramp(.1,.9,fract(q.y)),people=ramp(.55,.30,length((fract(vec2(in_.x*.8,q.y))-vec2(.5,.10))*vec2(.6,2.2)))*step(.62,hash12(vec2(floor(in_.x*.8),i.y+3.)));
    float strips=ramp(.10,.0,abs(fract(in_.x*.25)-.5)-.18)*ramp(.74,.80,f.y)*ramp(.93,.87,f.y);
    vec3 room=mix(vec3(1.,.80,.56),vec3(.92,.96,1.),step(.68,bay))*(mix(.12,.42,ramp(.12,.5,bay))*hall*(1.-.55*people)+1.1*strips*step(.2,bay));
    glow=room*(night*mix(.17,.62,uLamps.x)*(1.-bar));a=mix(vec3(.030,.036,.042),vPaint,bar);shine=.9*(1.-bar);
  }else if(vKind==9){ // ground floor: panels, dirt, louvres, roller doors
    float x=vWall.x,y=vWall.y,w=fwidth(x)*1.5+.01,seam=ramp(.05+w,.02,min(fract(x/2.4),1.-fract(x/2.4))*2.4),bay=floor(x/8.5),kind=hash12(vec2(bay,3.)),u=fract(x/8.5)*8.5;
    a*=.62+.30*noise2(vec2(x*.8,y*.35))+.22*noise2(vec2(x*3.1,y*.5))-.25*ramp(1.2,0.,y);a*=1.-.35*seam;
    float door=step(1.2,u)*step(u,6.6)*step(y,3.45),inner=step(1.35,u)*step(u,6.45)*step(y,3.3);
    if(kind>.35){a=mix(a,vec3(.06,.065,.07),door);a=mix(a,vec3(.16,.17,.175)*(.75+.25*sin(y*26.)*(1.-clamp(fwidth(y)*8.,0.,1.))),inner);if(kind>.72)glow=vec3(1.,.80,.55)*inner*(night*uLamps.x*(.10+.22*ramp(2.,3.3,y)));}
    else{float win=step(.9,fract(x/2.9)*2.9)*step(1.1,y)*step(y,2.5);a=mix(a,vec3(.03),win);glow=mix(vec3(1.,.82,.6),vec3(.85,.94,1.),kind*2.8)*win*night*uLamps.x*.34*step(.4,hash12(vec2(floor(x/2.9),7.)));}
    a=mix(a,vec3(.42,.30,.03),step(y,.16)*step(.5,fract(x*.8))*.5);
  }else if(vKind==2){glow=vPaint*(on*9.+.02);}
  else if(vKind==5){glow=vPaint*(on*.30);}
  else if(vKind==6){glow=vec3(1.,.05,.03)*night*(on*3.*step(.5,fract(uClock.x*.66)));}
  else if(vKind==3){shine=.30;float row=ramp(.16,.13,abs(vWall.y))*ramp(.30,.26,abs(fract(vWall.x/.53)-.5))*step(6.5,vWall.x)*step(vWall.x,31.);a=mix(a,vec3(.03),row);glow=vec3(1.,.83,.6)*(row*night*uLamps.x*.45);
    float ck=ramp(.04,.0,abs(vWall.y-.42)-.20)*step(1.9,vWall.x)*step(vWall.x,3.5);a=mix(a,vec3(.02),ck);}
  else if(vKind==4){shine=.12;a*=.86+.14*step(.5,fract(vWall.x*.8));}
  else if(vKind==7){float row=step(1.25,vWall.y)*step(vWall.y,2.45)*step(.08,fract(vWall.x/1.5));a=mix(a,vec3(.03),row);glow=vec3(.9,.96,1.)*(row*night*uLamps.x*.55);shine=.4*row;}
  a*=1.-.28*uWet.x*max(n.y,0.);shine=max(shine,uWet.x*max(n.y,0.)*.8);
  vec3 c=a*lightOn(vP,n);
  if(on>.001)for(int i=0;i<LAMPS;i++){vec3 l=uLampAt[i].xyz-vP;float d2=dot(l,l);c+=a*uLampColor[i].rgb*(uLampColor[i].a*(max(dot(n,l),0.)+.10*sqrt(d2))/(d2*sqrt(d2)+30.)*on*.32);}
  if(shine>.01){vec3 r=reflect(-v,n);float base=vKind==1||vKind==8?.17:.04,fr=(base+(1.-base)*pow5(1.-max(dot(n,v),0.)))*shine;c+=(r.y>0.?skyAt(r):uAmbient.rgb*.2)*fr;}
  color=vec4(toScreen(withAir(c+glow,vP)),1.);
}`;
/** Triangles of everything that stands. Returns {data, still, all}: 14 numbers a corner; the bus comes last and moves. */
export function buildThings(){
  const V=[],face=(p,paint,kind,wall)=>{ // corners in order, seen from outside; stand coordinates
    const w=p.map(q=>stand(q[0],q[1],q[2])),u=[0,1,2].map(i=>w[1][i]-w[0][i]),k=[0,1,2].map(i=>w[2][i]-w[0][i]);let n=[u[1]*k[2]-u[2]*k[1],u[2]*k[0]-u[0]*k[2],u[0]*k[1]-u[1]*k[0]];const l=Math.hypot(...n)||1;n=n.map(x=>x/l);
    for(let i=1;i<p.length-1;i++)for(const j of [0,i,i+1])V.push(...w[j],...n,...paint,1,kind,...wall[j],0);};
  /** s0..s1 ahead, t0..t1 right, y0..y1 up; kinds: front (towards us), back, left, right, top */
  const box=(s0,s1,t0,t1,y0,y1,paint,k=[0,0,0,0,0],roof=paint)=>{
    const W=t1-t0,D=s1-s0,H=y1-y0,q=(a,b)=>[[0,0],[a,0],[a,b],[0,b]];
    face([[s0,t0,y0],[s0,t1,y0],[s0,t1,y1],[s0,t0,y1]],paint,k[0],q(W,H));face([[s1,t1,y0],[s1,t0,y0],[s1,t0,y1],[s1,t1,y1]],paint,k[1],q(W,H));
    face([[s1,t0,y0],[s0,t0,y0],[s0,t0,y1],[s1,t0,y1]],paint,k[2],q(D,H));face([[s0,t1,y0],[s1,t1,y0],[s1,t1,y1],[s0,t1,y1]],paint,k[3],q(D,H));face([[s0,t0,y1],[s0,t1,y1],[s1,t1,y1],[s1,t0,y1]],roof,k[4],q(W,D));};
  const T=TERMINAL,white=[.62,.63,.63],grey=[.30,.31,.32],dark=[.10,.105,.11],steel=[.42,.43,.44];
  // hall: base with doors, glass wall, eaves, roof plant
  box(T.s,T.s+34,T.from,T.to,0,4.4,[.235,.235,.235],[9,0,9,9,0]);box(T.s-1.4,T.s+34,T.from,T.to,4.4,T.height-1.1,[.33,.34,.35],[1,0,1,1,4]);box(T.s-4.4,T.s+35,T.from-1.6,T.to+1.6,T.height-1.1,T.height-.35,white,[0,0,0,0,4],grey);box(T.s-4.5,T.s-4.35,T.from-1,T.to+1,T.height-.95,T.height-.72,[1,.80,.55],[5,5,5,5,5]);
  for(let t=T.from+10;t<T.to-8;t+=17){box(T.s-2.6,T.s,t-.6,t+5.6,3.85,4.1,steel);box(T.s-2.3,T.s-1.7,t+1.2,t+3.8,3.76,3.85,[1,.86,.66],[2,2,2,2,2]);}
  for(let t=T.from+20;t<T.to-14;t+=31)box(T.s+9,T.s+16,t,t+9,T.height-.4,T.height+2.4,grey);
  // smaller buildings to the right: a store and a hangar
  const skip=[V.length/14];box(108,140,62,96,0,8.5,[.34,.33,.31],[9,0,9,9,4]);box(150,215,120,196,0,17,[.34,.37,.40],[0,0,0,0,4]);box(149.8,150,128,188,.2,13,[.50,.51,.51]);skip.push(V.length/14);
  // piers to the neighbouring stands
  for(const t of [-34,34]){box(31,T.s-1.4,t-1.5,t+1.5,4.5,7.2,[.40,.41,.42],[0,0,8,8,4]);box(27.5,32.5,t-2.1,t+2.1,4.3,7.4,[.40,.41,.42]);for(const s of [38,64])box(s,s+.7,t-.35,t+.35,0,4.5,steel);box(37,39.6,t-1.6,t+1.6,0,.9,dark);}
  // masts
  for(const [s,t,h] of [LAMPS[0],LAMPS[1],LAMPS[2],LAMPS[3],LAMPS[7],LAMPS[9]]){box(s-.22,s+.22,t-.22,t+.22,0,h,steel);box(s-.7,s+.7,t-2.3,t+2.3,h,h+.25,dark);const d=s<0?1:-1;for(let i=-2;i<3;i++)box(s+d*.75-.12,s+d*.75+.12,t+i*.92-.33,t+i*.92+.33,h-.35,h+.35,[1,.84,.62],[2,2,2,2,2]);box(s-.12,s+.12,t-.12,t+.12,h+.3,h+.75,[1,0,0],[6,6,6,6,6]);}
  // carts and a tug, a few cones
  for(const [s,t] of [[52,-9],[52,-5.2],[52,-1.4],[34,14],[47,30]]){box(s,s+1.7,t,t+3.1,.45,.62,dark);box(s+.05,s+1.65,t+.1,t+3,.62,2.05,s===52?[.36,.37,.38]:[.45,.35,.12]);}
  box(33,34.9,-15,-11.6,.35,1.25,[.60,.42,.06]);box(33.2,34.7,-13.6,-12,1.25,2.1,[.07,.075,.08]);
  /** An aircraft of the same size, nose towards the building. */
  const plane=(s0,t0,tail)=>{
    const ring=[[0,.05,-.55],[.35,.55,-.45],[1.1,1.02,-.3],[2.4,1.52,-.10],[4.2,1.86,-.02],[6.5,1.97,0],[25,1.97,0],[29,1.72,.18],[33,1.10,.62],[36.4,.42,1.05],[37.5,.12,1.2]],N=20,y0=3.9,skin=[.78,.79,.80],belly=[.45,.47,.49];
    const at=(i,j)=>{const [x,r,up]=ring[i],a=j/N*Math.PI*2;return {p:[s0-x,t0+Math.sin(a)*r,y0+up+Math.cos(a)*r*1.05],n:[0,Math.sin(a),Math.cos(a)],w:[x,Math.cos(a)*r]};};
    for(let i=0;i<ring.length-1;i++)for(let j=0;j<N;j++){const c=[at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j)],slope=(ring[i][1]-ring[i+1][1])/(ring[i+1][0]-ring[i][0]);
      for(const k of [0,1,2,0,2,3]){const q=c[k],w=stand(...[q.p[0],q.p[1],q.p[2]]),m=stand(-slope,q.n[1],q.n[2]),l=Math.hypot(...m);V.push(...w,...m.map(x=>x/l),...(q.n[2]<-.45?belly:i>6?tail:skin),1,3,...q.w,0);}}
    const both=(p,c)=>{face(p,c,0,p.map(()=>[0,0]));face([...p].reverse(),c,0,p.map(()=>[0,0]));};
    both([[s0-30.2,t0,y0+1.9],[s0-35.8,t0,y0+1.9],[s0-37.3,t0,y0+7.9],[s0-35.2,t0,y0+7.9]],tail);
    for(const k of [-1,1]){both([[s0-13,t0+k*1.8,y0-1.1],[s0-19.4,t0+k*1.8,y0-1.1],[s0-20.6,t0+k*6.4,y0-.75],[s0-22.6,t0+k*16.9,y0+.15],[s0-21,t0+k*16.9,y0+.15]],[.50,.52,.54]);both([[s0-32,t0+k*.6,y0+1.2],[s0-35.4,t0+k*.6,y0+1.2],[s0-36.6,t0+k*6,y0+1.6],[s0-35.1,t0+k*6,y0+1.6]],skin);
      const E=14,eng=(i,j)=>{const a=j/E*Math.PI*2,[x,r]=[[11.6,1.0],[12.2,1.22],[14.8,1.12],[16.6,.72]][i];return [s0-x,t0+k*5.75+Math.sin(a)*r,1.75+Math.cos(a)*r];};
      for(let i=0;i<3;i++)for(let j=0;j<E;j++)face([eng(i,j),eng(i,j+1),eng(i+1,j+1),eng(i+1,j)],i?skin:[.6,.6,.6],0,[[0,0],[0,0],[0,0],[0,0]]);
      face(Array.from({length:E},(_,j)=>eng(0,E-j)),[.03,.03,.032],0,Array.from({length:E},()=>[0,0]));for(const x of [15.5,16.6])box(s0-x-.5,s0-x+.5,t0+k*3.6-.25,t0+k*3.6+.25,0,1.1,dark);}
    box(s0-4.6,s0-4.1,t0-.3,t0+.3,0,1.9,dark);box(s0-14.1,s0-13.9,t0-.12,t0+.12,y0+2.02,y0+2.2,[1,0,0],[6,6,6,6,6]);
  };
  plane(26,-45,[.10,.33,.36]);plane(26,45,[.40,.12,.11]);
  const still=V.length/14;
  // apron bus, driving along +t, origin in its middle on the road
  box(-1.45,1.45,-6.5,6.5,.35,3.05,[.72,.73,.74],[7,7,0,1,0]);box(-1.1,-.6,6.5,6.56,.75,1.05,[1,.97,.9],[2,2,2,2,2]);box(.6,1.1,6.5,6.56,.75,1.05,[1,.97,.9],[2,2,2,2,2]);box(-.2,.2,5.4,5.8,3.05,3.25,[1,.5,.05],[2,2,2,2,2]);for(const t of [-4.2,3.9])box(-1.5,1.5,t-.5,t+.5,0,1,dark);
  return {data:new Float32Array(V),still,skip,all:V.length/14};
}
/** Points of light with their halo: [x, y, z, size m, r, g, b, strength]. blue taxiway and white runway lights, doors, masts, bus. */
export function buildPoints(field=true){
  const P=[],add=(p,size,c,k)=>P.push(...p,size,...c,k);
  LAMPS.forEach((l,i)=>{if(i!==4)add(stand(l[0]+(l[2]>9?(l[0]<0?1:-1):0),l[1],l[2]),l[2]>9?.9:.5,l.slice(3,6),l[2]>9?1:.28);});
  for(let t=TERMINAL.from+10;t<TERMINAL.to-8;t+=17)add(stand(TERMINAL.s-2,t+2.5,3.7),.45,[1,.86,.66],.20);
  const c=Math.cos(2*RAD),s=Math.sin(2*RAD),rw=(a,b)=>[(a-60)*c-(b-300)*s,.5,(b-300)*c+(a-60)*s];
  if(field)for(let x=-1300;x<=1300;x+=60)for(const b of [-31,31])add(rw(x,b),.22,[1,.93,.78],.10);
  if(field)for(let x=-900;x<=900;x+=30)for(const b of [99,125])if(Math.abs(x+20)>25)add(rw(x,b),.16,[.08,.22,1],.10);
  const still=P.length/8;for(const [a,b,h,sz,col,k] of [[-.85,6.6,.9,.25,[.95,.97,1],.55],[.85,6.6,.9,.25,[.95,.97,1],.55],[0,5.6,3.2,.2,[1,.45,.04],.16]])add([a,b,h],sz,col,k);
  return {data:new Float32Array(P),still,count:P.length/8};
}
const POINTS_VS=/*glsl*/`in vec4 at;in vec4 tint;out vec2 vQ;flat out vec3 vColor;flat out float vCore;uniform vec4 uBus;uniform float uBusFrom;
void main(){
  vec3 p=at.xyz;float k=tint.a;if(float(gl_InstanceID)>=uBusFrom){vec3 o=p;p=uBus.xyz+vec3(${F(AX)},0.,${F(AZ)})*o.x+vec3(${F(RX)},0.,${F(RZ)})*o.y;p.y=o.z;if(o.z>2.)k*=step(.55,fract(uClock.x*1.1));}
  vec3 e=p-uEye.xyz;float d=length(e),fog=1.-exp(-d*uHaze.y*2.2);fog=max(fog,1.-exp(-d*uFog.y*.6));
  float px=1./uEye.w*d,core=max(at.w*.5,px*.85),halo=core*4.+d*(.010+.055*fog+.022*uWet.z)*sqrt(k)*1.6;
  vec3 air=airTo(p);float on=uLamps.x*min(1.,uAmbient.w*1.67);
  vColor=tint.rgb*(k*on)*mix(air,vec3(1),.12*fog);vCore=core/halo;
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=c;vec3 up=uUp.xyz,right=uRight.xyz;p-=e/d*min(1.2,d*.2);
  gl_Position=on<.004||d>9000.?vec4(2,2,2,1):uViewProjection*vec4(p+(right*c.x+up*c.y)*halo,1.);
}`;
const POINTS_FS=/*glsl*/`in vec2 vQ;flat in vec3 vColor;flat in float vCore;
void main(){float r=length(vQ);if(r>1.)discard;float edge=1.-r;edge*=edge;float core=ramp(vCore*1.25,vCore*.55,r),bloom=.020/(r*r+.035)*edge+.30*exp(-r*9.)*edge;
  vec3 c=vColor*(core*7.+bloom);c=toScreen(c)*ramp(0.,.003,max(c.r,max(c.g,c.b)));color=vec4(c,1.);}`;

/* ---------- the closed sky: structure under the grey sheet, lit by town and lightning ---------- */
const SHEET_FS=/*glsl*/`in vec2 vUv;uniform sampler2D uWave;${RAY}
void main(){
  vec3 d=rayAt(vUv);float up=max(d.y,0.),low=ramp(.012,.16,up)*uOvercast.w*exp(-uFog.y*400.)*ramp(300.,2600.,uHaze.w);
  vec2 p=(d.xz/(up+.10)*620.-uCloudMove.xy*.35);
  float a=texture(uWave,p*.00021).b,b=texture(uWave,p*.00063+a*.12).b,c=texture(uCloudMap,p*.00033+a*.03).r,h=(a-.5)*.8+(b-.5)*.6+(c-.5)*.34;
  if(low<.004)discard;vec3 s=skyAt(d);float day=1.-uSunColor.w;s*=1.+h*mix(1.15,.80,day);
  float near=max(dot(d,uFlash.xyz),0.);s+=vec3(.66,.74,1.)*(uFlash.w*(.06+.55*pow(near,6.))*ramp(-.25,.45,h+.1));
  color=vec4(toScreen(s),low);
}`;

/* ---------- rain in the air ---------- */
const STREAK_VS=n=>/*glsl*/`${lampCode(n)}out float vX;flat out vec4 vTint;uniform vec3 uShiftNear,uShiftFar,uFall,uShutter;uniform vec2 uCount;
void main(){
  float id=float(gl_InstanceID);bool far=id>=uCount.x;vec3 seed=vec3(hash12(vec2(id,1.7)),hash12(vec2(id,9.2)),hash12(vec2(id,23.4)));
  float span=far?90.:26.;vec3 box=vec3(span,span*.7,span),q=fract(seed+(far?uShiftFar:uShiftNear))-.5,p=uEye.xyz+q*box;
  vec3 e=p-uEye.xyz;float d=length(e),ahead=dot(e,uAhead.xyz);
  float along=float(gl_VertexID>>1),side=float(gl_VertexID&1)*2.-1.,big=.55+.9*hash12(vec2(id,41.));
  vec3 tail=uFall*(far?uShutter.y:uShutter.x),dir=normalize(uFall);p-=tail*(along-.5);
  vec3 across=normalize(cross(dir,e));float px=ahead/uEye.w,want=(far?.0056:.0028)*big,w=max(want,px*.62);
  float a=min(want/w,1.)*ramp(1.7,3.4,d)*ramp(.5,.42,max(abs(q.x),abs(q.z)))*uShutter.z;
  vec3 v=e/d,glow=vec3(0);float on=lampsOn();
  if(on>.001)for(int i=0;i<LAMPS;i++){vec3 l=uLampAt[i].xyz-p;float d2=dot(l,l)+4.;float f=max(dot(l/sqrt(d2),v),0.);f*=f;f*=f;glow+=uLampColor[i].rgb*(uLampColor[i].a/d2*(.16+2.6*f*f));}
  // a drop shows the picture around it upside down: brighter than what is low, a little darker than the sky
  vec3 c=skyAt(vec3(v.x,abs(v.y)*.4+.25,v.z))*1.12+uAmbient.rgb*.35+glow*on*1.3+vec3(.62,.72,1.)*uFlash.w*.35;
  vTint=vec4(c,a);vX=side;
  gl_Position=ahead<1.||p.y<.02||a<.004?vec4(2,2,2,1):uViewProjection*vec4(p+across*(side*w),1.);
}`;
const STREAK_FS=/*glsl*/`in float vX;flat in vec4 vTint;void main(){float a=vTint.a*(1.-vX*vX)*.80;color=vec4(toScreen(vTint.rgb)*a,a*.65);}`;
const SPLASH_VS=n=>/*glsl*/`${lampCode(n)}${APRON}out vec2 vQ;flat out vec4 vTint;uniform float uSpan;
void main(){
  float id=float(gl_InstanceID),beat=uClock.x*(2.6+hash12(vec2(id,3.))*1.4)+hash12(vec2(id,5.))*17.,life=fract(beat),turn=floor(beat);
  vec2 s=vec2(hash12(vec2(id,turn+.3)),hash12(vec2(turn+7.1,id)));float r=mix(9.,uSpan,s.x*s.x*.75+s.x*.25),yaw=(s.y-.5)*2.4;
  vec2 fw=normalize(uAhead.xz+1e-4),p=uEye.xz+(fw*cos(yaw)+vec2(-fw.y,fw.x)*sin(yaw))*r;vec3 q=vec3(p.x,.0,p.y);
  float h=(.05+.09*hash12(vec2(id,turn)))*sin(min(life*1.25,1.)*3.1416),w=.03+.09*life;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vQ=vec2(c.x*2.-1.,c.y);
  vec3 e=q-uEye.xyz;float d=length(e),px=d/uEye.w;float cover=min(h/(px*1.3),1.)*min(w/(px*1.),1.);w=max(w,px);h=max(h,px*1.3);
  vec3 glow=vec3(0);float on=lampsOn();if(on>.001)for(int i=0;i<LAMPS;i++){vec3 l=uLampAt[i].xyz-q;float d2=dot(l,l)+4.;float f=max(dot(l/sqrt(d2),e/d),0.);glow+=uLampColor[i].rgb*(uLampColor[i].a/d2*(.12+1.2*f*f*f));}
  vTint=vec4(uAmbient.rgb*1.5+glow*on*.35,cover*(1.-life)*.8);
  gl_Position=uEye.y>60.||max(abs(q.x)-1500.,abs(q.z+80.)-330.)>0.?vec4(2,2,2,1):uViewProjection*vec4(q+uRight.xyz*(vQ.x*w)+vec3(0,h*c.y,0),1.);
}`;
const SPLASH_FS=/*glsl*/`in vec2 vQ;flat in vec4 vTint;void main(){float x=abs(vQ.x),a=vTint.a*ramp(.45,.0,abs(x-.25-.55*vQ.y))*(1.-vQ.y*.7);color=vec4(toScreen(vTint.rgb)*a,a);}`;
/** Rain too far or too fine to draw one by one, and drifting fog: one pass, the ground plane is taken into account by hand. */
const veilFS=layers=>/*glsl*/`in vec2 vUv;uniform sampler2D uStreaks,uWave;uniform vec4 uLean;uniform float uCurtain;${RAY}
void main(){
  vec3 d=rayAt(vUv);float ground=d.y<-.001?max(uEye.y,.5)/-d.y:1e5,level=length(d.xz),az=atan(dot(d.xz,uLean.zw),dot(d.xz,vec2(uLean.w,-uLean.z))),el=d.y/max(level,.05);
  float sum=0.;
  if(uWet.z>.004){for(int i=0;i<${layers};i++){float k=float(i),R=15.*exp2(k*1.05),y=el*R,x=az*R-y*uLean.x*(.85+.1*k);vec2 q=vec2(x/(2.3+k*1.5)+k*.37,(y+uClock.x*uLean.y)/(3.4+k*3.2)+k*.61);
      float s=texture(uStreaks,q).r;sum+=s*ramp(R*.75,R*1.1,ground)*(.62-.07*k);}
    // gusts carry sheets of heavier rain past
    float sheet=texture(uWave,vec2(az*1.4+uClock.x*.035,el*.5+uClock.x*.05)).a;sum*=.55+.9*sheet;}
  float a=clamp(sum*uCurtain*uWet.z*${F(.80*3)}/float(${layers}),0.,.5);vec3 c=skyAt(vec3(d.x,abs(d.y)*.5+.18,d.z))*1.12+vec3(.62,.72,1.)*uFlash.w*.3+uGlow.rgb*.8;
  float fog=uFog.y>.0004?uFog.y*170.:0.;
  if(fog>0.&&uEye.y<uFog.x){float w=texture(uWave,vec2(az*.9+uClock.x*.006,el*2.2)).a*.6+texture(uWave,vec2(az*2.3-uClock.x*.009,el*5.+.3)).b*.4;fog=clamp((w-.44)*fog*2.2,0.,.34)*ramp(.45,.0,abs(d.y+.02))*ramp(12.,45.,ground);c=mix(c,skyAt(vec3(d.x,.05,d.z)),step(a,fog));a=max(a,fog);}
  if(a<.004)discard;color=vec4(toScreen(c)*a,a);
}`;
/** The same rain without fog: light and angles, which change slowly, come from the corners of a grid of 48 x 24 cells. */
const VEIL_GRID=[48,24];
const VEIL_VS=/*glsl*/`out highp vec3 vA;out vec3 vC;uniform vec4 uLean;${RAY}
void main(){int q=gl_VertexID/6,k=gl_VertexID%6;vec2 uv=(vec2(float(q%${VEIL_GRID[0]}),float(q/${VEIL_GRID[0]}))+vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.))/vec2(${VEIL_GRID[0]}.,${VEIL_GRID[1]}.);
  vec3 d=rayAt(uv);float level=max(length(d.xz),.05);vA=vec3(atan(dot(d.xz,uLean.zw),dot(d.xz,vec2(uLean.w,-uLean.z))),d.y/level,d.y);
  vC=toScreen(skyAt(vec3(d.x,abs(d.y)*.5+.18,d.z))*1.12+vec3(.62,.72,1.)*uFlash.w*.3+uGlow.rgb*.8);gl_Position=vec4(uv*2.-1.,-.9999,1.);}`;
const veilShortFS=layers=>/*glsl*/`in highp vec3 vA;in vec3 vC;uniform sampler2D uStreaks,uWave;uniform vec4 uLean;uniform float uCurtain;
void main(){
  float ground=vA.z<-.001?max(uEye.y,.5)/-vA.z:1e5,az=vA.x,el=vA.y,sum=0.;
  ${Array.from({length:layers},(_,i)=>{const R=15*2**(i*1.05);return `{float y=el*${F(R)};sum+=texture(uStreaks,vec2((az*${F(R)}-y*uLean.x*${F(.85+.1*i)})*${F(1/(2.3+i*1.5))}+${F(i*.37)},(y+uClock.x*uLean.y)*${F(1/(3.4+i*3.2))}+${F(i*.61)})).r*ramp(${F(R*.75)},${F(R*1.1)},ground)*${F(.62-.07*i)};}`;}).join("\n  ")}
  sum*=.55+.9*texture(uWave,vec2(az*1.4+uClock.x*.035,el*.5+uClock.x*.05)).a;
  float a=clamp(sum*uCurtain*uWet.z*${F(.80*3/layers)},0.,.5);if(a<.004)discard;color=vec4(vC*a,a);
}`;
const BOLT_VS=/*glsl*/`in vec4 at;in vec4 to;out float vX;flat out float vBright;uniform float uFlashNow;
void main(){vec4 a=uViewProjection*vec4(at.xyz,1.),b=uViewProjection*vec4(to.xyz,1.);float end=float(gl_VertexID>>1),side=float(gl_VertexID&1)*2.-1.;
  if(a.w<1.||b.w<1.||uFlashNow<.01){gl_Position=vec4(2,2,2,1);return;}vec2 dir=normalize((b.xy/b.w-a.xy/a.w)*uSize.xy+1e-5),n=vec2(-dir.y,dir.x);vec4 p=mix(a,b,end);
  float w=mix(at.w,to.w,end)*max(5.,uSize.y*.018);p.xy+=(n*side*w+dir*(end*2.-1.)*1.)*uSize.zw*2.*p.w;p.z=min(p.z,p.w*.99999);vX=side;vBright=uFlashNow*mix(at.w,to.w,.5);gl_Position=p;}`;
const BOLT_FS=/*glsl*/`in float vX;flat in float vBright;void main(){float x=abs(vX),c=ramp(.20,.05,x)*3.+.35*exp(-x*5.)*(1.-x);color=vec4(toScreen(vec3(.72,.80,1.)*c*vBright),1.);}`;

/* ---------- the glass ---------- */
// Panes as six flat sheets: point = O + U u + V v (fitted to the panes, off by less than 9 mm). First triangle, number of triangles.
const SHEETS=[
  {first:0,count:6,U:[-.892,0,-.453],V:[.237,.849,-.472],O:[-.422,.594,.834],u0:-1.10,wiper:0},
  {first:6,count:5,U:[.469,-.001,-.882],V:[.585,.751,.311],O:[-.598,.598,-.318],u0:-.48,wiper:-1},
  {first:11,count:7,U:[-.939,.001,-.344],V:[.180,.853,-.490],O:[-.350,.617,.952],u0:-1.68,wiper:0},
  {first:18,count:6,U:[.892,0,-.452],V:[.238,.849,.471],O:[-.422,.594,-.834],u0:-.10,wiper:0},
  {first:24,count:7,U:[.940,-.001,-.344],V:[.180,.852,.490],O:[-.350,.616,-.951],u0:.48,wiper:0},
  {first:31,count:5,U:[-.469,.001,-.883],V:[.585,.750,-.310],O:[-.599,.599,.318],u0:-.72,wiper:1}
];
const V0=-.38,CELL=[1.2,.84],BACK=3; // BACK: the glass is drawn three times as far away along the same line of sight, so that the shell cuts it
const glassCode=/*glsl*/`
const vec3 EYE_IN=vec3(EYE_AT);uniform vec3 uSheetU[6],uSheetV[6],uSheetO[6];uniform float uSheetFrom[6];
vec2 cellOf(vec2 g,int s){vec2 q=clamp((g-vec2(uSheetFrom[s],${F(V0)}))/vec2(${F(CELL[0])},${F(CELL[1])}),.002,.998);return (q+vec2(float(s%3),float(s/3)))/vec2(3.,2.);}
vec4 onGlass(vec2 g,int s){vec3 p=uSheetO[s]+uSheetU[s]*g.x+uSheetV[s]*g.y;return uInner*vec4(EYE_IN+(p-EYE_IN)*${F(BACK)},1.);}`;
/** The outside through a lens of water: n is how far from its middle, 0..1 each way. */
const LENS=/*glsl*/`${LINEAR}
#ifndef CLEAR
#define CLEAR(c) c
#endif
vec3 lens(vec2 n,float r){
  vec2 q=gl_FragCoord.xy*uSize.zw,k=vec2(.17,.40)*(.55+.55*r);vec2 s=q-n*k;s.y=mix(s.y,.5+(s.y-.5)*.8,.5);s=clamp(s,.01,.99);
  #ifdef GHOST
  vec3 c=fromScreen(CLEAR(.5*(textureLod(uSmall,s,0.).rgb+textureLod(uSmall,clamp(s-n*k*.25,.01,.99),0.).rgb)));
  #else
  vec3 c=fromScreen(textureLod(uSmall,s,0.).rgb),e=fromScreen(textureLod(uSmall,clamp(s-n*k*.25,.01,.99),0.).rgb);c=mix(c,e,.5);
  #endif
  float top=max(c.r,max(c.g,c.b));return c*(1.+2.2*ramp(.35,2.,top));
}
/** Light and shade of a drop: dark where it bends most, a bright spot from the sky above, the flight deck in its rim. */
vec3 bead(vec2 n,float r){
  vec3 c=lens(n,r);float rim=ramp(.62,1.,r);c*=mix(1.10,.42,rim*(.55+.45*ramp(-.6,.7,n.y)));
  float spot=ramp(.30,.0,length(n-vec2(-.22,.42)));c+=uAmbient.rgb*(spot*.55)+uSunColor.rgb*(spot*spot*.8);
  return c+vec3(.010,.0085,.007)*(uLamps.x*rim);
}`;
const GLASS_VS=/*glsl*/`in vec3 at;in vec2 uv;out vec2 vG;out vec3 vIn;flat out int vS;flat out vec3 vSpray;flat out vec4 vRain;${glassCode}
void main(){vRain=rainLayer();vSpray=toScreen(skyAt(vec3(uAhead.x,.12,uAhead.z))*.8);int t=gl_VertexID/3;vS=t<6?0:t<11?1:t<18?2:t<24?3:t<31?4:5;vG=uv;vIn=at;gl_Position=uInner*vec4(EYE_IN+(at-EYE_IN)*${F(BACK)},1.);}`;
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
const GHOST_SCALE=2.5;
/** The flight deck in the glass, kept as a picture: eye and panes never move against each other, so it changes only with the light. */
const GHOST_FS=/*glsl*/`in vec2 vUv;${glassCode}${INSIDE}
void main(){vec2 q=vUv*vec2(3.,2.),c=min(floor(q),vec2(2.,1.));int s=int(c.x)+3*int(c.y);vec2 g=vec2(uSheetFrom[s],${F(V0)})+(q-c)*vec2(${F(CELL[0])},${F(CELL[1])});
  color=vec4(ghostAt(uSheetO[s]+uSheetU[s]*g.x+uSheetV[s]*g.y,s,g.y)*${F(GHOST_SCALE)},1.);}`;
const GLASS_FS=/*glsl*/`in vec2 vG;in vec3 vIn;flat in int vS;flat in vec3 vSpray;flat in vec4 vRain;uniform sampler2D uDrops,uWater,uWave,uGhost;uniform vec4 uPour;${glassCode}
#if defined(GHOST)&&defined(OUT) // the finished outside has the rain in the air in it; water on the glass showed what is behind that rain, and so stood out darker
#define CLEAR(c) (max(c-vRain.rgb*vRain.w,0.)/(1.-vRain.w))
#endif
${LENS}${INSIDE}
float soft(float d,float px){return clamp(d/px+.5,0.,1.);}
/** One layer of lying drops: xy from the middle in radii, z how much of the pixel it covers. */
vec3 drops(vec2 g,float scale,float px,float shy){
  vec4 t=texture(uDrops,g*(scale*${F(1/TILE)}));vec2 off=(t.xy*2.-1.)*(${F(REACH)}/scale);float full=texture(uWater,cellOf(g-off,vS)).r-shy;
  float grown=ramp(t.a*.86,t.a*.86+.20,full),r=t.b*${F(BIG*1.25)}/scale*(.55+.45*grown);
  float cover=soft(r-length(off),px)*step(.02,grown)*min(1.,r*r/(px*px)*.55);return vec3(off/max(r,1e-5),cover);
}
void main(){
  vec2 here=cellOf(vG,vS);vec3 shown=vec3(0);float a=0.;
  #ifndef DRY
  float px=max(length(dFdx(vG)),length(dFdy(vG)))*.85;vec4 w=texture(uWater,here);
  float dry=w.g,thin=1.-dry;vec3 light=vec3(0),film=vec3(0);
  // film: running water and what a drop leaves behind; its edges bend the light
  if(uPour.x>.001){
    vec2 one=vec2(${F(1/3)}/${F(CELL[0])},.5/${F(CELL[1])})*max(px,.0022);float gx=texture(uWater,here+vec2(one.x,0.)).g-dry,gy=texture(uWater,here+vec2(0.,one.y)).g-dry;
    vec2 flow=(texture(uWave,vec2(vG.x*3.1,vG.y*1.1)+uPour.zw).xy+texture(uWave,vec2(vG.x*7.7,vG.y*2.7)+uPour.zw*2.3+.4).xy*.45-.725);
    float sheet=clamp(thin*1.15+uPour.y*(.08+.92*w.r*w.r),0.,1.);vec2 n=vec2(gx,gy)*2.4+flow*(.10+.34*uPour.y)*sheet;float bend=clamp(length(n)*3.,0.,1.);
    vec2 s=clamp(gl_FragCoord.xy*uSize.zw-n*vec2(.10,.22),.005,.995);
    a=clamp(bend*1.1+sheet*sheet*.62,0.,.93)*ramp(0.,.12,sheet);
    #ifdef GHOST
    film=CLEAR(textureLod(uSmall,s,0.).rgb)*(1.-.095*bend);
    #else
    light=fromScreen(textureLod(uSmall,s,0.).rgb)*(1.-.20*bend);
    #endif
  }
  #ifdef GHOST // the same, mixed as screen colours: only a drop is worked out as light, and only the one on top
  vec3 d=drops(vG+vec2(float(vS)*.171,0.),1.,px,0.);
  #ifdef FINE
  if(d.z<=.01){d=drops(vG.yx+.13,2.6,px,.12);d=vec3(d.yx,d.z*.85);}
  #endif
  float mist=(w.r*.055+thin*.03)*uPour.x*(1.-a);shown=film*a+vSpray*mist;a+=mist;
  if(d.z>.0085){shown=mix(shown,toScreen(bead(d.xy,length(d.xy))),d.z);a=mix(a,1.,d.z);}
  #else
  float mist=0.;
  #ifdef FINE
  vec3 f=drops(vG.yx+.13,2.6,px,.12);if(f.z>.01){float r=length(f.xy);light=mix(light,bead(f.yx,r),f.z*.85);a=mix(a,1.,f.z*.85);}
  #endif
  vec3 d=drops(vG+vec2(float(vS)*.171,0.),1.,px,0.);
  if(d.z>.01){float r=length(d.xy);light=mix(light,bead(d.xy,r),d.z);a=mix(a,1.,d.z);}
  // fine spray between the drops takes some contrast
  mist=(w.r*.055+thin*.03)*uPour.x;
  vec3 spray=skyAt(vec3(uAhead.x,.12,uAhead.z))*.8;
  light=mix(light,spray,mist*(1.-a)/max(mist*(1.-a)+a,1e-3));a=a+mist*(1.-a);
  shown=toScreen(light)*a;
  #endif
  #endif
  // the inside mirrored in the glass
  #ifdef GHOST
  vec3 ghost=max(texture(uGhost,here).rgb*(1./${F(GHOST_SCALE)})+(hash12(gl_FragCoord.xy)-.5)/255.,0.);
  #else
  vec3 ghost=ghostAt(vIn,vS,vG.y);
  #endif
  #ifdef OUT
  color=vec4(texture(uOutside,gl_FragCoord.xy*uSize.zw).rgb*(1.-a)+shown+ghost,1.); // the outside is a finished picture: one layer instead of two
  #else
  color=vec4(shown+ghost,a);
  #endif
}`;
const RUN_VS=/*glsl*/`in vec4 at;in vec4 more;out vec2 vQ;flat out vec2 vL;flat out float vPx;${glassCode}
void main(){ // at: u, v, radius, tail in radii; more: sheet, direction of travel
  int s=int(more.x+.5);vec2 dir=more.yz,side=vec2(-dir.y,dir.x),c=vec2(gl_VertexID&1,gl_VertexID>>1);vQ=vec2((c.x*2.-1.)*1.25,mix(-1.25,at.w+.3,c.y));vL=vec2(at.w,0.);
  vec2 g=at.xy+(side*vQ.x-dir*vQ.y)*at.z;gl_Position=onGlass(g,s);vPx=gl_Position.w/${F(BACK)}/uEye.w/at.z;}`;
const RUN_FS=/*glsl*/`in vec2 vQ;flat in vec2 vL;flat in float vPx;${LENS}
void main(){float y=vQ.y,t=clamp(y/max(vL.x,.01),0.,1.),w=y<0.?sqrt(max(1.-y*y,0.)):mix(1.,.16,pow(t,.65)),x=vQ.x/max(w,.02);float cover=clamp((w-abs(vQ.x))/vPx+.5,0.,1.)*clamp((vL.x-y)/max(vPx,.2),0.,1.)*step(-1.,y)*min(1.,1.6/vPx);if(cover<.01)discard;
  vec2 n=vec2(x,y<0.?-y:-.25*t);n.y=-n.y*-1.;color=vec4(toScreen(bead(vec2(n.x,y<0.?y:.35*t)*.95,min(length(vec2(x,min(y,0.))),1.))),1.)*cover;}`;
/** Into the map of water: r how full of drops, g how dry; both can only be pressed down here. */
const TRAIL_VS=/*glsl*/`in vec4 at;in vec4 more;in vec2 was;out vec2 vQ;flat out float vLong;${glassCode}
void main(){int s=int(more.x+.5);vec2 d=at.xy-was;float l=length(d);vec2 dir=l>1e-5?d/l:more.yz,side=vec2(-dir.y,dir.x),c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float r=max(at.z*1.05,.0026);vLong=l/r;vQ=vec2(c.x*1.3,c.y>0.?vLong+1.3:-1.3);
  vec2 g=was+(side*vQ.x+dir*vQ.y)*r;vec2 q=(g-vec2(uSheetFrom[s],${F(V0)}))/vec2(${F(CELL[0])},${F(CELL[1])});
  q=clamp(q,0.,1.);gl_Position=vec4((q+vec2(float(s%3),float(s/3)))/vec2(3.,2.)*2.-1.,0.,1.);}`;
const TRAIL_FS=/*glsl*/`in vec2 vQ;flat in float vLong;void main(){float r=length(vec2(vQ.x,vQ.y-clamp(vQ.y,0.,vLong))),k=ramp(1.25,.75,r);color=vec4(k,k*.62*ramp(1.2,.2,r),0.,1.);}`;
const WIPE_VS=/*glsl*/`uniform vec4 uArc;uniform vec3 uHub;uniform float uSheet;out float vR;${glassCode}
void main(){int s=int(uSheet+.5);float k=float(gl_VertexID>>1)/12.,r=(gl_VertexID&1)==0?uArc.z:uArc.w,a=mix(uArc.x,uArc.y,k);vR=float(gl_VertexID&1);vec2 g=uHub.xy+vec2(sin(a),cos(a))*r,q=(g-vec2(uSheetFrom[s],${F(V0)}))/vec2(${F(CELL[0])},${F(CELL[1])});
  gl_Position=vec4((clamp(q,.0,1.)+vec2(float(s%3),float(s/3)))/vec2(3.,2.)*2.-1.,0.,1.);}`;
const WIPE_FS=/*glsl*/`in float vR;void main(){float k=ramp(.0,.03,vR)*ramp(1.,.985,vR);color=vec4(k,.0,0.,1.)+vec4(0.,.16*k+.5*ramp(.94,.985,vR)*ramp(1.,.992,vR),0.,0.);}`;
const FLAT_FS=/*glsl*/`uniform vec4 uAdd;in vec2 vUv;void main(){color=uAdd;}`;
/** Arm and blade: a bar on the glass. */
const BLADE_VS=/*glsl*/`uniform vec4 uBar;uniform vec4 uHub;out vec2 vQ;flat out float vPart;${glassCode}
void main(){int s=int(uHub.w+.5);int part=gl_VertexID/6,i=gl_VertexID%6;vec2 c=vec2(i==1||i==2||i==4?1.:0.,i==2||i==4||i==5?1.:0.);
  float r0=part==0?0.:uBar.z,r1=part==0?mix(uBar.z,uBar.w,.62):uBar.w,w0=part==0?.0115:.0075,w1=part==0?.0050:.0055;vec2 dir=vec2(sin(uHub.z),cos(uHub.z)),side=vec2(dir.y,-dir.x);
  vQ=vec2(c.x*2.-1.,c.y);vPart=float(part);gl_Position=onGlass(uHub.xy+dir*mix(r0,r1,c.y)+side*((c.x*2.-1.)*mix(w0,w1,c.y)+(part==0?.010:0.)),s);}`;
const BLADE_FS=/*glsl*/`in vec2 vQ;flat in float vPart;void main(){float x=vQ.x,edge=ramp(1.,.82,abs(x));vec3 c=(vPart<.5?vec3(.030,.031,.033):vec3(.012))*(uAmbient.rgb*1.6+uSunColor.rgb*.25+vec3(.10,.085,.06)*uLamps.x)+uAmbient.rgb*(.10*ramp(.55,.1,abs(x+.35)));color=vec4(toScreen(c),1.)*edge;}`;

const HUB=[.345,-.335],PARK=-15*RAD,SWEEP=-56*RAD,BLADE=[.17,.655]; // hinge at the foot of the centre post, 56 degrees as in src/aircraft-parts.mjs
const PERIOD=[0,1.9,1.05]; // seconds there and back: slow, fast (示意)
/** Angle of the wiper from the up direction of its pane, as a function of time only. */
export const wiperAngle=(t,speed)=>speed?PARK+SWEEP*(.5-.5*Math.cos(t/PERIOD[speed]*2*Math.PI)):PARK;
/** Forked path of a lightning stroke between two heights: segments of [x, y, z, width] pairs. */
export function boltPath(strike,x,z,top,reach){
  const r=random(strike*977+5),out=[],run=(a,b,wide,depth)=>{let pts=[a,b];for(let k=0,amp=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*.13;k<5;k++,amp*=.55){const n=[pts[0]];for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i];n.push([(p[0]+q[0])/2+(r()-.5)*amp*2,(p[1]+q[1])/2+(r()-.5)*amp*.7,(p[2]+q[2])/2+(r()-.5)*amp*2],q);}pts=n;}
    for(let i=1;i<pts.length;i++){const e=(i-1)/pts.length,w=wide*(depth?1-e*.8:1-.35*e);out.push(...pts[i-1],w,...pts[i],w);if(depth<2&&r()<(depth?.05:.13)){const p=pts[i],l=reach*(depth?.12:.28)*(.4+r());run(p,[p[0]+(r()-.5)*l*1.6,Math.max(2,p[1]-l*.8),p[2]+(r()-.5)*l*1.6],w*.45,depth+1);}}};
  run([x,top,z],[x+(r()-.5)*reach*.5,0,z+(r()-.5)*reach*.5],1,0);return new Float32Array(out.slice(0,8*640));
}

/**
 * apron false: leave ground, buildings and lamps to another sample and bring only rain, fog, lightning and glass.
 * clouds false: another sample draws the closed sky.
 */
export const weather=({apron=true,clouds=true}={})=>({
  id:"weather",title:"雨、霧、雷與玻璃",note:apron?"示意：停機坪、航廈、鄰機、接駁車與雨刷節奏是編的；雨刷依雨量自動":"示意：雨滴與雨刷節奏是編的；雨刷依雨量自動",order:60,
  passes:["opaque","blend","glass"],inSmall:true,inMirror:true,wants:apron?["small","mirror"]:["small"],replaces:apron?["ground"]:[],credits:[],
  levels:{
    normal:{lamps:8,taps:3,rings:false,fine:true,map:384,near:1500,distant:2300,splashes:700,layers:3,running:130},
    ultra:{lamps:12,taps:6,rings:true,fine:true,map:640,near:5000,distant:9000,splashes:3200,layers:5,running:360}
  },
  async create(ctx,o){
    const {gl,shared,UNIT}=ctx,E=shared.EYE,many=o.amount||1,n=o.lamps,eyeAt=`${F(E[0])},${F(E[1])},${F(E[2])}`,U={uDrops:UNIT,uWater:UNIT+1,uWave:UNIT+2,uStreaks:UNIT+3,uGhost:UNIT+4},tune=shared.tune;
    const count={near:Math.round(o.near*many),distant:Math.round(o.distant*many),splashes:Math.round(o.splashes*many),running:Math.min(4000,Math.round(o.running*many))};
    const pic={drops:ctx.texture({width:512,height:512,data:dropTile()})};await ctx.wait();
    pic.wave=ctx.texture({width:256,height:256,data:waveTile(),mips:true,anisotropy:4});await ctx.wait();
    pic.streaks=ctx.texture({width:256,height:256,format:"r8",data:streakTile(),mips:true});
    const water=ctx.target({width:o.map*3,height:Math.round(o.map*CELL[1]/CELL[0])*2}),D={EYE_AT:eyeAt};
    const make=x=>ctx.program({samplers:U,...x,...(x.vs?{vs:RAMP+x.vs}:{}),fs:RAMP+x.fs,defines:{...D,...x.defines}});
    const ground=make({vs:GROUND_VS,fs:groundFS(n),attributes:{at:0},defines:{TAPS:o.taps,...(o.rings?{RINGS:1}:{})}});await ctx.wait();
    const things=make({vs:THINGS_VS,fs:thingsFS(n),attributes:{at:0,normal:1,paint:2,tag:3}});await ctx.wait();
    const points=make({vs:POINTS_VS,fs:POINTS_FS,attributes:{at:0,tint:1}}),sheet=make({fs:SHEET_FS});
    const streak=make({vs:STREAK_VS(n),fs:STREAK_FS}),splash=make({vs:SPLASH_VS(n),fs:SPLASH_FS}),veil=make({fs:veilFS(o.layers)}),bolt=make({vs:BOLT_VS,fs:BOLT_FS,attributes:{at:0,to:1}});await ctx.wait();
    const glasses=new Map(),glassOf=(...on)=>{const k=on.filter(Boolean).join();if(!glasses.has(k)){const p=make({vs:GLASS_VS,fs:GLASS_FS,attributes:{at:0,uv:1},defines:{...(o.fine?{FINE:1}:{}),...Object.fromEntries(on.filter(Boolean).map(d=>[d,1]))}});panes(p);glasses.set(k,p);}return glasses.get(k);};
    const run=make({vs:RUN_VS,fs:RUN_FS,attributes:{at:0,more:1}}),trail=make({vs:TRAIL_VS,fs:TRAIL_FS,attributes:{at:0,more:1,was:2}});
    const wipe=make({vs:WIPE_VS,fs:WIPE_FS}),flat=make({fs:FLAT_FS}),blade=make({vs:BLADE_VS,fs:BLADE_FS}),ghost=make({fs:GHOST_FS}),veilShort=make({vs:VEIL_VS,fs:veilShortFS(o.layers)});await ctx.wait();
    const ghostPicture=ctx.target({width:o.map*3*3/4,height:Math.round(o.map*CELL[1]/CELL[0]*3/4)*2});let ghostKey=null;
    const panes=p=>{
    p.use();gl.uniform3fv(p.at.uSheetU,SHEETS.flatMap(s=>s.U));gl.uniform3fv(p.at.uSheetV,SHEETS.flatMap(s=>s.V));gl.uniform3fv(p.at.uSheetO,SHEETS.flatMap(s=>s.O));gl.uniform1fv(p.at.uSheetFrom,SHEETS.map(s=>s.u0));};for(const p of [run,trail,wipe,blade,ghost])panes(p);glassOf();for(const d of [0,"DRY"]){glassOf("GHOST",0,d);glassOf("GHOST","OUT",d);await ctx.wait();}

    // ground: rings round the eye; things; points
    const at=[],index=[],rings=30,turns=48;for(let j=0;j<=rings;j++)for(let i=0;i<=turns;i++){const r=j?4*Math.pow(35000,(j-1)/(rings-1)):0,a=i/turns*Math.PI*2;at.push(Math.cos(a)*r,Math.sin(a)*r);if(j<rings&&i<turns){const k=j*(turns+1)+i;index.push(k,k+1,k+turns+1,k+1,k+turns+2,k+turns+1);}}
    const groundV=ctx.vao([{at:0,buffer:ctx.buffer(new Float32Array(at)),size:2}],ctx.buffer(new Uint16Array(index),{target:"ELEMENT_ARRAY_BUFFER"}));
    const patch=[],patchI=[];for(let j=0;j<=16;j++)for(let i=0;i<=8;i++){const q=stand(18-88+i*22,-232+j*29);patch.push(q[0],q[2]);if(i<8&&j<16){const k=j*9+i;patchI.push(k,k+1,k+9,k+1,k+10,k+9);}}
    const patchV=ctx.vao([{at:0,buffer:ctx.buffer(new Float32Array(patch)),size:2}],ctx.buffer(new Uint16Array(patchI),{target:"ELEMENT_ARRAY_BUFFER"}));
    const T=buildThings(),tb=ctx.buffer(T.data),thingsV=ctx.vao([{at:0,buffer:tb,size:3,stride:56},{at:1,buffer:tb,size:3,stride:56,offset:12},{at:2,buffer:tb,size:4,stride:56,offset:24},{at:3,buffer:tb,size:4,stride:56,offset:40}]);
    const box=[1e9,-8,1e9,-1e9,30,-1e9];for(let i=0;i<T.data.length;i+=14){box[0]=Math.min(box[0],T.data[i]);box[3]=Math.max(box[3],T.data[i]);box[2]=Math.min(box[2],T.data[i+2]);box[5]=Math.max(box[5],T.data[i+2]);}for(let i=0;i<patch.length;i+=2){box[0]=Math.min(box[0],patch[i]);box[3]=Math.max(box[3],patch[i]);box[2]=Math.min(box[2],patch[i+1]);box[5]=Math.max(box[5],patch[i+1]);}
    const points2=[true,false].map(field=>{const P=buildPoints(field),pb=ctx.buffer(P.data);return {P,v:ctx.vao([{at:0,buffer:pb,size:4,stride:32,divisor:1},{at:1,buffer:pb,size:4,stride:32,offset:16,divisor:1}])};});
    const boltB=ctx.buffer(640*32,{usage:"DYNAMIC_DRAW"}),boltV=ctx.vao([{at:0,buffer:boltB,size:4,stride:32,divisor:1},{at:1,buffer:boltB,size:4,stride:32,offset:16,divisor:1}]);
    const glassV=ctx.vao([{at:0,buffer:ctx.buffer(shared.PANES),size:3},{at:1,buffer:ctx.buffer(shared.PANES_UV),size:2}]);
    // running drops: u, v, radius, tail | sheet, dirU, dirV, 0 | was u, was v
    const R=new Float32Array(Math.max(1,count.running)*10),runB=ctx.buffer(R,{usage:"DYNAMIC_DRAW"}),runV=ctx.vao([0,4,8].map((o,i)=>({at:i,buffer:runB,size:i<2?4:2,stride:40,offset:o*4,divisor:1})));
    const rnd=random(99),share=[1.2,.9,.5,.5,.25,1.6],total=share.reduce((a,b)=>a+b),speed=new Float32Array(count.running),next=new Float32Array(count.running);
    const spawn=(i,anywhere)=>{let q=rnd()*total,s=0;while(q>share[s]&&s<5)q-=share[s++];const k=i*10,S=SHEETS[s];R[k]=S.u0+.04+rnd()*(CELL[0]-.08);R[k+1]=V0+(anywhere?rnd():.45+.55*rnd())*CELL[1];R[k+2]=.0013+.0021*rnd();R[k+3]=1;R[k+4]=s;R[k+5]=0;R[k+6]=-1;R[k+8]=R[k];R[k+9]=R[k+1];speed[i]=0;next[i]=rnd()*1.5;};
    for(let i=0;i<count.running;i++)spawn(i,true);
    const lampAt=new Float32Array(n*4),lampColor=new Float32Array(n*4);LAMPS.slice(0,n).forEach((l,i)=>{lampAt.set([...stand(l[0],l[1],l[2]),0],i*4);lampColor.set([l[3],l[4],l[5],apron?l[6]:0],i*4);});

    let wetSince=1e9,calls=0,clock=-1,rainWas=0,active=0,owedDrops=0,owedDry=0,air=0,eyeWas=null,drift=[0,0,0],boltOf=-1,boltSegments=0,bus=[0,0,0],flow=[0,0],angle=PARK,shift={near:[0,0,0],far:[0,0,0]},fall=[0,-9,0],seconds=0,travel=[0,0,0];
    const wiperSpeed=w=>shared.wipers?shared.wipers[0]:w.rain<.04?0:w.rain<.6?1:2;
    const glass2=await createGlass(ctx,{map:o.map>500?640:512,running:o.running,wave:pic.wave});let water2=null,clock2=-1,jumped=true;
    /** Everything on the glass for d seconds. Draws into the map of water, whose framebuffer is bound. */
    function pour(world,d,t){
      const rain=world.rain,flood=clamp(rain*Math.sqrt(many)),fast=clamp(air/70);
      const lead=tune.pour?world.dt:0; // the map is one picture old every second time: wipe as far as the blade will be then, or drops flash up behind it
      // falling drops fill the glass, water dries; both in whole steps of the eight bits, the rest is kept for later
      owedDrops+=(rain>.01?.03+.23*rain*Math.sqrt(many):-.02)*d*255;owedDry+=(rain>.01?.22+.25*fast:.35)*d*255;
      const a=Math.trunc(owedDrops),b=Math.trunc(owedDry);
      if(Math.abs(a)>=2||b>=3){owedDrops-=a;owedDry-=b;flat.use();gl.uniform1f(flat.at.uDepth,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
        if(a<0){gl.blendEquation(gl.FUNC_REVERSE_SUBTRACT);gl.uniform4f(flat.at.uAdd,-a/255,0,0,0);ctx.fullscreen();gl.blendEquation(gl.FUNC_ADD);gl.uniform4f(flat.at.uAdd,0,b/255,0,0);ctx.fullscreen();}
        else{gl.uniform4f(flat.at.uAdd,a/255,b/255,0,0);ctx.fullscreen();}}
      // the running ones: hang, let go, swallow what lies in the way, leave some behind
      active=Math.round(count.running*clamp(rain*1.5+(world.puddles>.05?.10:0)));
      for(let i=0;i<active;i++){
        const k=i*10,s=R[k+4],S=SHEETS[s];let r=R[k+2];R[k+8]=R[k];R[k+9]=R[k+1];
        // weight pulls down the glass, the stream of air pulls aft; both along the pane
        const wind=fast*fast*3.2,gu=S.U[0]*wind-S.U[1],gv=S.V[0]*wind-S.V[1],g=Math.hypot(gu,gv)||1;
        next[i]-=d;if(next[i]<0){next[i]=.15+rnd()*(rnd()<.3?1.4:.45);speed[i]=rnd()<.26-.2*flood&&fast<.3?0:(.05+.55*rnd())*(r/.0026)**1.6*(1+3.5*fast*g/2)*(.6+.8*flood);R[k+5]=gu/g+(rnd()-.5)*.55*(1-fast*.7);R[k+6]=gv/g;const l=Math.hypot(R[k+5],R[k+6]);R[k+5]/=l;R[k+6]/=l;}
        const m=Math.min(speed[i],2.2)*d;R[k]+=R[k+5]*m;R[k+1]+=R[k+6]*m;r+=d*(.0003+.0006*rain)-m*.0011;R[k+2]=clamp(r,.0011,.0044);R[k+3]=1.2+Math.min(7,speed[i]*9);
        const u=R[k]-S.u0,v=R[k+1]-V0;if(u<.01||u>CELL[0]-.01||v<.01||v>CELL[1]+.12)spawn(i,fast>.3);
        else if(S.wiper&&wiperSpeed(world)){const x=R[k]*S.wiper-HUB[0],y=R[k+1]-HUB[1],q=Math.hypot(x,y),f=Math.atan2(x,y),was=wiperAngle(t+lead-d,wiperSpeed(world)),now=wiperAngle(t+lead,wiperSpeed(world));if(q>BLADE[0]&&q<BLADE[1]&&f>=Math.min(was,now)-.02&&f<=Math.max(was,now)+.02)spawn(i,false);}
      }
      if(active){ctx.update(runB,R.subarray(0,active*10));trail.use();gl.enable(gl.BLEND);gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR);gl.bindVertexArray(runV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,active);}
      const mode=wiperSpeed(world);if(mode){const was=wiperAngle(t+lead-d,mode),now=wiperAngle(t+lead,mode);if(Math.abs(now-was)>1e-5){wipe.use();gl.enable(gl.BLEND);gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR);gl.bindVertexArray(null);
        for(const [s,m] of [[5,1],[1,-1]]){gl.uniform1f(wipe.at.uSheet,s);gl.uniform4f(wipe.at.uArc,was*m,now*m,BLADE[0],BLADE[1]);gl.uniform3f(wipe.at.uHub,HUB[0]*m,HUB[1],0);gl.drawArrays(gl.TRIANGLE_STRIP,0,26);}}}
    }
    function setLamps(p){gl.uniform4fv(p.at.uLampAt,lampAt);gl.uniform4fv(p.at.uLampColor,lampColor);}
    const over=()=>{gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);},add=()=>{gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);};
    return {
      update(world,{dt,camera}){
        seconds=world.time;const e=camera.eye;
        if(dt>0&&eyeWas){const v=e.map((x,i)=>(x-eyeWas[i])/dt),l=Math.hypot(...v);if(shared.hop)shared.hop=false;else if(l<200){travel=v;air+=(l-air)*Math.min(1,dt*2);}else{air=camera.pose.y>60?75:0;travel=camera.forward.map(x=>x*air);clock=-1;jumped=true;}} /* another place: not the wind of the last one, and new drops */else if(!eyeWas&&camera.pose.y>60){travel=camera.forward.map(x=>x*75);air=75;}
        eyeWas=[...e];
        const w=world.wind,nose=camera.pose.heading*RAD,speed=((travel[0]-w.x)*Math.sin(nose)-(travel[2]-w.z)*Math.cos(nose))/KT;
        water2={mm:rateOf(world.rain),v:Math.max(0,speed),gust:shared.reduced?0:w.gust01,reduced:!!shared.reduced,knob:shared.wipers||[wiperSpeed(world),wiperSpeed(world)],power:shared.power!==false,coating:shared.coating};shared.curtain=.55*curtain(water2.v);
        if(tune.water){fall=rainVector([w.x,0,w.z],travel);const vf=rainVector([w.x,0,w.z]);for(let i=0;i<3;i++)drift[i]=(drift[i]+vf[i]*dt)%(26*90*7);}else{fall=[w.x*.75-travel[0],-(7.2+1.6*world.rain)-travel[1],w.z*.75-travel[2]];
        const vf=[w.x*.75,-(7.2+1.6*world.rain),w.z*.75];for(let i=0;i<3;i++)drift[i]=(drift[i]+vf[i]*dt)%(26*90*7);}
        shift={near:[0,1,2].map(i=>frac((drift[i]-e[i])/(26*(i===1?.7:1)))),far:[0,1,2].map(i=>frac((drift[i]-e[i])/(90*(i===1?.7:1))))};
        // the bus crosses in front of the building, 5 m/s, and comes back round
        const t=-120+((seconds*5+92)%250);bus=stand(ROAD+2,t);lampAt.set([...stand(ROAD+2,t+8,1.1),0],16);
        const l=world.lightning;if(l.strike!==boltOf){boltOf=l.strike;boltSegments=0;if(l.strike>=0){const near=Math.min(l.distance,2600)*.7+400,b=l.bearing*RAD,a=boltPath(l.strike,e[0]+Math.sin(b)*near,e[2]-Math.cos(b)*near,Math.max(300,world.base*1.15),world.base);boltSegments=frac(l.strike*.618)<.62?a.length/8:0;if(boltSegments)ctx.update(boltB,a);}}
      },
      prepare(world){
        if(tune.water){
          const t=world.time,d=t-clock2;glass2.prepareGhost(world);if(d===0&&!jumped)return;
          if(jumped||clock2<0||d<0||d>1)glass2.settle(water2,shared.settle??8);else glass2.advance(water2,d);clock2=t;jumped=false;return;
        }
        const t=world.time;gl.bindFramebuffer(gl.FRAMEBUFFER,water.framebuffer);gl.viewport(0,0,water.width,water.height);gl.disable(gl.DEPTH_TEST);
        let d=t-clock;const jump=clock<0||d<-.001||d>1||Math.abs(world.rain-rainWas)>.12;
        if(jump){ // start, or the weather was set by hand: let some seconds of it happen now
          gl.clearColor(world.rain>.01?.9:world.puddles*.45,1,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
          if(world.rain>.01)for(let i=0;i<70;i++)pour(world,1/14,t-(69-i)/14);d=0;}
        const rest=tune.pour&&!jump&&(++calls&1)&&d<.05; // every second picture: the next one does the work of both
        if(!rest){clock=t;rainWas=world.rain;}
        if(rest);else if(d>0&&(world.rain>.004||world.puddles>.02||owedDrops>0)){const k=Math.ceil(d/.05);for(let i=0;i<k;i++)pour(world,d/k,t-d+(i+1)*d/k);}
        else if(d>0&&frac(t*4)<d*4)pour(world,.25,t);
        angle=wiperAngle(t,wiperSpeed(world));const down=.06+.10*world.rain;flow=[frac(t*.013),frac(t*(down+clamp(air/70)*-.9))];
        // Nothing left on the glass a minute after the last water: then the short shader will do.
        if(jump)wetSince=world.rain>.01||world.puddles>.01?0:1e9;else if(world.rain>.01||world.puddles>.02)wetSince=0;else wetSince+=world.dt;
        if(tune.glass&&!tune.tiny){const lamp=world.lamps*Math.min(1,world.exposure*1.67),k=[lamp,...world.ambient];if(!ghostKey||k.some((v,i)=>Math.abs(v-ghostKey[i])>.012*(Math.abs(ghostKey[i])+.004))){ghostKey=k;gl.bindFramebuffer(gl.FRAMEBUFFER,ghostPicture.framebuffer);gl.viewport(0,0,ghostPicture.width,ghostPicture.height);gl.disable(gl.BLEND);ghost.use();gl.uniform1f(ghost.at.uDepth,0);ctx.fullscreen();}}
      },
      draw(pass,view,world){
        const main=view.name==="main",mirror=view.name==="mirror";
        ctx.bind(U.uDrops,pic.drops);ctx.bind(U.uWater,water.texture);ctx.bind(U.uWave,pic.wave);ctx.bind(U.uStreaks,pic.streaks);
        if(pass==="opaque"){if(!apron)return;const patchOnly=tune.cull&&ctx.has("city");if(patchOnly&&!boxSeen(planesOf(view.viewProjection),...box))return;
          things.use();setLamps(things);gl.bindVertexArray(thingsV);gl.uniform3f(things.at.uMove,0,0,0);if(ctx.has("city")){gl.drawArrays(gl.TRIANGLES,0,T.skip[0]);gl.drawArrays(gl.TRIANGLES,T.skip[1],T.still-T.skip[1]);}else gl.drawArrays(gl.TRIANGLES,0,T.still);gl.uniform3f(things.at.uMove,...bus);gl.drawArrays(gl.TRIANGLES,T.still,T.all-T.still);
          if(!mirror){ground.use();gl.uniform1f(ground.at.uLocal,ctx.has("city")?1:0);gl.uniform1f(ground.at.uAround,patchOnly?0:1);setLamps(ground);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-2);gl.bindVertexArray(patchOnly?patchV:groundV);gl.drawElements(gl.TRIANGLES,patchOnly?patchI.length:index.length,gl.UNSIGNED_SHORT,0);gl.disable(gl.POLYGON_OFFSET_FILL);}
        }else if(pass==="blend"){
          if(clouds&&!ctx.has("sky")&&!ctx.has("sky-cheap")&&world.overcast>.05&&view.eye[1]<world.base&&world.visibility>900){sheet.use();gl.uniform1f(sheet.at.uDepth,1);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);ctx.fullscreen();}
          if(boltSegments&&world.lightning.flash>.01){bolt.use();add();gl.uniform1f(bolt.at.uFlashNow,Math.min(2.2,world.lightning.flash*3));gl.bindVertexArray(boltV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,boltSegments);}
          if(apron&&world.lamps>.004){const {P,v:pointsV}=points2[ctx.has("city")?1:0];points.use();add();gl.uniform4f(points.at.uBus,...bus,0);gl.uniform1f(points.at.uBusFrom,P.still);gl.bindVertexArray(pointsV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,P.count);}
          if(!main)return;
          const hangs=tune.water?shared.curtain:1;if(world.rain*hangs>.004||world.fogTop>10){const h=Math.hypot(view.forward[0],view.forward[2])||1,fx=view.forward[0]/h,fz=view.forward[2]/h,side=(-fz*fall[0]+fx*fall[2]),lean=[clamp(side/fall[1],tune.water?-1.7:-1.2,tune.water?1.7:1.2),-fall[1],-fz,fx];
            // straight up and straight behind the angles jump: there, and in fog, every pixel works them out itself
            const plain=tune.veil&&world.fogTop<=2&&Math.asin(clamp(view.forward[1],-1,1))/RAD+view.fov*.75<75&&-Math.asin(clamp(view.forward[1],-1,1))/RAD+view.fov*.75<75,p=plain?veilShort:veil;
            p.use();gl.uniform4f(p.at.uLean,...lean);gl.uniform1f(p.at.uCurtain,hangs);over();if(plain){gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,VEIL_GRID[0]*VEIL_GRID[1]*6);}else{gl.uniform1f(p.at.uDepth,-.9999);ctx.fullscreen();}}
          if(world.rain>.004){const f=clamp(world.rain*1.05+.05),quick=tune.water?clamp((water2.v-15)/60):0,long=Math.hypot(...fall),a=Math.round(count.near*f*(1-.45*quick)),b=Math.round(count.distant*f*(1-.6*quick)),s=Math.round(count.splashes*f);
            if(s&&view.eye[1]<60){splash.use();setLamps(splash);gl.uniform1f(splash.at.uSpan,70);over();gl.bindVertexArray(null);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,s);}
            streak.use();setLamps(streak);over();gl.uniform3f(streak.at.uShiftNear,...shift.near);gl.uniform3f(streak.at.uShiftFar,...shift.far);gl.uniform3f(streak.at.uFall,...fall);gl.uniform2f(streak.at.uCount,a,a+b);if(tune.water)gl.uniform3f(streak.at.uShutter,1/60,.027-.0103*quick,Math.min(1,(9/long)**.62));else gl.uniform3f(streak.at.uShutter,.019,.030,1);gl.bindVertexArray(null);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,a+b);}
        }else if(pass==="glass"){
          if(tune.water&&view.outside&&view.cockpit!==false){glass2.draw(world,water2);return;}
          if(view.cockpit===false)return; // without the flight deck there is no glass to look through
          over();const flood=clamp((world.rain-.35)*1.3*Math.sqrt(many)),glass=glassOf(tune.glass&&"GHOST",view.outside&&"OUT",tune.glass&&(wetSince>60||shared.dryGlass)&&"DRY"); // dryGlass: for measuring only
          if(tune.glass)ctx.bind(U.uGhost,ghostPicture.texture);if(view.outside){gl.disable(gl.BLEND);gl.depthMask(true);}glass.use();if(glass.at.uPour)gl.uniform4f(glass.at.uPour,world.rain>.01||world.puddles>.05?1:0,flood,flow[0],flow[1]);gl.bindVertexArray(glassV);gl.drawArrays(gl.TRIANGLES,0,shared.PANES.length/3);over();
          if(active&&!shared.dryGlass){run.use();gl.bindVertexArray(runV);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,active);}
          blade.use();gl.bindVertexArray(null);for(const [s,m] of [[5,1],[1,-1]]){gl.uniform4f(blade.at.uHub,HUB[0]*m,HUB[1],angle*m,s);gl.uniform4f(blade.at.uBar,0,0,BLADE[0],BLADE[1]);gl.drawArrays(gl.TRIANGLES,0,12);}
        }
      },
      get bytes(){return ctx.bytes;},get water(){return tune.water?glass2.water:water;},get glass(){return glass2;},get state(){return water2;}, // for tools
      /** Is there water on the glass, so that a small picture for the drops is needed? */
      get wet(){return tune.water?glass2.wet:!(tune.glass&&wetSince>60);},
      dispose(){ctx.dispose();}
    };
  }
});
export default weather();
