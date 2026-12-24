const P=process.env.A320_WORK+"/step7/src/";
const {outsideViews}=await import(P+"views-outside.mjs"),{views}=await import(P+"views.mjs"),{SOURCES,wayTo}=await import(P+"mix-logic.mjs");
const L=Math.log10,F=[125,250,500,1000,2000,4000,8000],c=343,f1=v=>v.toFixed(1),f2=v=>v.toFixed(2);
// ISO 9613-1
function alpha(f,TC,rh){const T=TC+273.15,T0=293.15,T01=273.16,ps=10**(-6.8346*(T01/T)**1.261+4.6151),h=rh*ps;
 const frO=24+4.04e4*h*(.02+h)/(.391+h),frN=(T/T0)**-.5*(9+280*h*Math.exp(-4.170*((T/T0)**(-1/3)-1)));
 return 8.686*f*f*(1.84e-11*(T/T0)**.5+(T/T0)**-2.5*(.01275*Math.exp(-2239.1/T)/(frO+f*f/frO)+.1068*Math.exp(-3352/T)/(frN+f*f/frN)));}
console.log("ISO9613-1 dB/km",F.join(" "));for(const [T,h] of [[10,70],[20,50],[20,70],[15,100],[30,80],[-50,20]])console.log(T,h,F.map(f=>f1(1000*alpha(f,T,h))).join(" "));
// Rooms, Eyring
const air=F.map(f=>alpha(f,22,50)/4.343);
function room(name,V,surf){const S=surf.reduce((s,x)=>s+x[0],0);const rt=F.slice(0,6).map((_,i)=>{const a=surf.reduce((s,[A,co])=>s+A*co[i],0)/S;return .161*V/(-S*Math.log(1-Math.min(.99,a))+4*air[i]*V);});
 const m=(rt[2]+rt[3])/2;console.log(name,"V",V,"S",f1(S),"RT",rt.map(f2).join(" "),"mid",f2(m),"mfp m",f2(4*V/S),"ms",f1(4*V/S/c*1000),"critical dist",f2(.057*Math.sqrt(V/m)),"fSchroeder",Math.round(2000*Math.sqrt(m/V)));return m;}
const hard=[.02,.02,.03,.03,.04,.05],panel=[.2,.15,.1,.08,.06,.05],trim=[.25,.25,.25,.25,.25,.25],glass=[.1,.05,.04,.03,.03,.03],carpet=[.03,.09,.25,.31,.33,.44],thin=[.02,.04,.08,.2,.35,.4],seat=[.44,.56,.67,.74,.83,.87],people=[.55,.86,.83,.87,.9,.87],rubber=[.02,.03,.03,.03,.03,.02],liner=[.25,.15,.08,.05,.05,.05],conc=[.01,.01,.02,.02,.02,.05],deck=[.3,.2,.12,.08,.05,.05],bags=[.2,.3,.5,.6,.6,.6];
// cockpit guess 2.6 long x 2.6 wide x 1.9 high less the panels = 9 m3
room("cockpit closed",9,[[3.5,glass],[4,carpet],[5,seat],[14,trim]]);
room("cabin empty",27.5*3.7*2.1*.92,[[27.5*.6,carpet],[27.5*2.6,seat],[27.5*5.6,[.2,.15,.15,.15,.15,.15]],[14,panel]]);
room("cabin full",27.5*3.7*2.1*.92-12,[[27.5*.6,carpet],[27.5*2.8,people],[27.5*5.6,[.2,.15,.15,.15,.15,.15]],[14,panel]]);
room("lavatory",.95*.95*2,[[9.4,panel]]);room("lavatory+person",1.8,[[9.4,panel],[.6,people]]);
room("galley",1.6*3.4*2.1,[[5.4,rubber],[26,panel],[4,[1,1,1,1,1,1]]]);
room("hold fwd empty",13.3,[[2*(4.9*1.25+4.9*2.2+1.25*2.2),liner]]);room("hold fwd half full",7,[[25,liner],[12,bags]]);
room("hold aft empty",24.2,[[2*(8.9*1.25+8.9*2.2+1.25*2.2),liner]]);
room("jet bridge",25*1.5*2.2,[[25*1.5,thin],[25*1.5,panel],[25*4.4,panel],[4,[1,1,1,1,1,1]]]);
room("jet bridge rubber floor",25*1.5*2.2,[[25*1.5,rubber],[25*1.5,panel],[25*4.4,panel],[4,[1,1,1,1,1,1]]]);
room("hangar 80x50x20 shut",80000,[[4000,conc],[4000+5200,deck]]);room("hangar one side open",80000,[[4000,conc],[4000+3600,deck],[1600,[1,1,1,1,1,1]]]);
// ground reflection and fuselage per outside view
const G=-4,C=[-.2,0],R=2.05; // y,z of the fuselage axis; radius
function around(p,q,side){ // shortest string round the circle in the plane across the fuselage, side 1 above, -1 below
 const dp=Math.hypot(p[0]-C[0],p[1]-C[1]),dq=Math.hypot(q[0]-C[0],q[1]-C[1]),tp=Math.sqrt(dp*dp-R*R),tq=Math.sqrt(dq*dq-R*R);
 let a=Math.atan2(p[0]-C[0],p[1]-C[1]),b=Math.atan2(q[0]-C[0],q[1]-C[1]),d=side>0?((a-b)%(2*Math.PI)+2*Math.PI)%(2*Math.PI):((b-a)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);
 // p is on the right (z<0) or left: take the way over y>0 for side 1
 const over=(ang)=>ang;const up=[a,b].map(over);
 let D=Math.abs(a-b),mid=(a+b)/2;if(D>Math.PI){D=2*Math.PI-D;mid+=Math.PI;}
 const isUp=Math.sin(mid)>0,dd=(isUp===(side>0))?D:2*Math.PI-D;
 const arc=dd-Math.acos(R/dp)-Math.acos(R/dq);return arc<=0?null:tp+tq+R*arc;}
const blocked=(p,q)=>{const dy=q[0]-p[0],dz=q[1]-p[1],t=Math.max(0,Math.min(1,((C[0]-p[0])*dy+(C[1]-p[1])*dz)/(dy*dy+dz*dz)));return Math.hypot(p[0]+t*dy-C[0],p[1]+t*dz-C[1])<R;};
const maek=(delta,f)=>{const N=2*delta/(c/f);const x=Math.sqrt(2*Math.PI*N);return 5+20*L(x/Math.tanh(x));};
for(const [id,v] of Object.entries(outsideViews))for(const n of ["engine1","engine2","jet1","jet2","apu","gpu"]){
 const s=SOURCES[n].at,e=v.p,dx=e[0]-s[0],hor=Math.hypot(dx,e[2]-s[2]),r=Math.hypot(hor,e[1]-s[1]),hs=s[1]-G,he=e[1]-G,r2=Math.hypot(hor,hs+he),d=r2-r;
 const bl=s[0]>.4&&blocked([s[1],s[2]],[e[1],e[2]])&&Math.sign(s[2])!==Math.sign(e[2]);let txt="";
 if(bl){const paths=[1,-1].map(k=>around([s[1],s[2]],[e[1],e[2]],k)).map(l=>l&&Math.hypot(l,dx)-r);
  // bounce under the belly: image source below the ground; the belly mirrored too
  const bounceClear=!blocked([2*G-s[1],s[2]],[e[1],e[2]])&&!((q)=>{const m=[2*G-C[0],C[1]];const p=[2*G-s[1],s[2]],dy=q[0]-p[0],dz=q[1]-p[1],t=((m[0]-p[0])*dy+(m[1]-p[1])*dz)/(dy*dy+dz*dz);return Math.hypot(p[0]+t*dy-m[0],p[1]+t*dz-m[1])<R;})([e[1],e[2]]);
  const att=F.slice(0,6).map(f=>{const E=paths.reduce((x,dl)=>x+10**(-maek(Math.max(dl,1e-4),f)/10),0)+(bounceClear?(r/r2)**2:0);return 10*L((1+(r/r2)**2)/E);});
  txt=" BLOCKED detour top/bottom "+paths.map(x=>x==null?"-":f2(x)).join("/")+" bounce "+(bounceClear?"clear":"blocked")+" loss dB "+att.map(f1).join(" ");}
 console.log(id.padEnd(13),n,"r",f1(r),"ground path +"+f2(d)+" m",(1000*d/c).toFixed(2)+" ms","first dip",Math.round(c/2/d)+" Hz, spacing",Math.round(c/d)+" Hz;","refl",f1(20*L(r/r2))+" dB; now gain",f1(20*L(wayTo(n,[...v.p,...v.t]).gain)),txt);}
// inside
const eyes={captain:views.captain.p,fo:views.firstOfficer.p,overview:views.overview.p};
console.log("early reflections, box around the pilots: side window .95 from the middle, screen ahead 1.0, ceiling y 1.25, floor y -.75, rear wall x 1.9");
const walls={left:[2,1],right:[2,-1],ceiling:[1,1.25],floor:[1,-.75],front:[0,-.95],rear:[0,1.9]};
for(const [n,e] of Object.entries(eyes))for(const [sn,s] of Object.entries({overheadSwitch:[.1,1.0,0],mainPanel:[-.5,.25,0],pedestal:[-.05,-.05,0]})){const r=Math.hypot(...s.map((v,i)=>v-e[i]));
 console.log(n,sn,"direct",f2(r),Object.entries(walls).map(([w,[ax,at]])=>{const m=[...s];m[ax]=2*at-m[ax];const q=Math.hypot(...m.map((v,i)=>v-e[i]));return w+" "+f1((q-r)/c*1000)+"ms "+f1(20*L(r/q))+"dB";}).join(", "));}
// head
const wood=t=>.0875/c*(t+Math.sin(t))*1e6;console.log("ITD us 15..90",[5,15,30,45,60,90].map(d=>Math.round(wood(d*Math.PI/180))).join(" "));
for(const [n,s] of Object.entries({ownPFD:[-.53,.25,.53],overhead:[.1,1,0],leftWindowFrame:[.2,.6,.95],rightWindowFrame:[.2,.6,-.95],doorBehind:[1.9,.3,0]}))for(const [en,e] of [["captain",eyes.captain],["fo",eyes.fo]]){const d=s.map((v,i)=>v-e[i]);const look=[-.79,-.32,en==="captain"?-.17:.17];const r=Math.hypot(...d),az=Math.atan2(look[0]*d[2]*-1+look[2]*d[0],look[0]*d[0]+look[2]*d[2])*180/Math.PI;console.log(n,en,"r",f2(r),"level re 1m",f1(-20*L(r)),"azimuth (right +)",Math.round(az));}
// Doppler
for(const v of [1,5,10,70,130])console.log("Doppler",v,"m/s: near",(1200*Math.log2(1/(1-v/c))).toFixed(0),"away",(1200*Math.log2(1/(1+v/c))).toFixed(0),"cents");
console.log("camera 280ms move over 20 m =",20/.28,"m/s");
for(const d of [5,8.6,10,20,40,80,150])console.log("wall",d,"m echo",(2000*d/c).toFixed(0),"ms; level re direct from source 10 m away beside you",f1(20*L(10/(10+2*d))));
