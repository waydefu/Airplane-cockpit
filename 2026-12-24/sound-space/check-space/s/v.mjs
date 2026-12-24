const P=process.env.A320_WORK+"/step7/src/";
const {outsideViews,writeOutsidePose}=await import(P+"views-outside.mjs"),{views}=await import(P+"views.mjs"),{SOURCES}=await import(P+"mix-logic.mjs"),{HULL}=await import(P+"outside-logic.mjs");
const L=Math.log10;
// segment - thick line distance (sampled), which hull parts block; shrink hull radii (they contain near-plane room)
const names=["fuselage","tailcone","fin","wingInL","wingOutL","tipL","tailplaneL","engL","wingInR","wingOutR","tipR","tailplaneR","engR"];
const near=([ax,ay,az],[bx,by,bz],p)=>{const d=[bx-ax,by-ay,bz-az];const t=Math.max(0,Math.min(1,((p[0]-ax)*d[0]+(p[1]-ay)*d[1]+(p[2]-az)*d[2])/(d[0]**2+d[1]**2+d[2]**2)));return Math.hypot(p[0]-ax-d[0]*t,p[1]-ay-d[1]*t,p[2]-az-d[2]*t);};
// wing as real slab: LE/TE approx. root z2 chord x 11..18.5 ; z7: 13.6..18.4 ; z16.6 17.6..19.3 ; y from hull lines, thickness .4
const wing=(p)=>{const z=Math.abs(p[2]);if(z<2||z>16.6)return false;const f=(a,b,c)=>z<7?a+(b-a)*(z-2)/5:b+(c-b)*(z-7)/9.6;const le=f(11.4,13.9,17.7),te=f(18.0,18.2,19.4),y=f(-1.1,-.75,.1);return p[0]>le&&p[0]<te&&Math.abs(p[1]-y)<.25;};
const body=p=>p[0]>-2.3&&p[0]<27&&Math.hypot(p[1]+.2,p[2])<2.05*Math.min(1,Math.sqrt(Math.max(0,(p[0]+2.3)/5)));
const nac=(p,s)=>p[0]>9.0&&p[0]<13&&Math.hypot(p[1]+2.25,p[2]-s*5.76)<1.15;
const block=(a,b)=>{const o=new Set();for(let i=2;i<=2000;i++){const t=i/2000,p=a.map((v,k)=>v+(b[k]-v)*t);if(p[1]<-4)p[1]=-8-p[1];if(body(p))o.add("body");if(wing(p))o.add("wing");for(const s of [1,-1])if(nac(p,s))o.add("nac"+(s>0?"1":"2"));}return [...o].join("+")||"clear";};
for(const asp of [1.8,.46])for(const id in outsideViews){const o=[];writeOutsidePose(o,id,asp);const e=o.slice(0,3);console.log(asp,id,e.map(v=>v.toFixed(1)).join(),["engine1","engine2","jet1","jet2"].map(n=>{const s=SOURCES[n].at,im=[s[0],-8-s[1],s[2]];const r=Math.hypot(...e.map((v,i)=>v-s[i])),r2=Math.hypot(...e.map((v,i)=>v-im[i]));return n+" r"+r.toFixed(0)+" dt "+((r2-r)/.343).toFixed(2)+"ms dip "+Math.round(171.5/(r2-r))+" ["+block(s,e)+" | bounce "+block(im,e)+"]";}).join("; "), "apu r",Math.hypot(...e.map((v,i)=>v-SOURCES.apu.at[i])).toFixed(0));}
// room + direct
const lev=(r,room)=>10*L(1/r/r+room);for(const [n,a,b] of [["window",.43,1.47],["PFD",.85,1.35]])for(const rt of [.1,.15,.2]){const rc=.057*Math.sqrt(9/rt);console.log(n,"RT",rt,"seat difference free",(20*L(b/a)).toFixed(1),"with diffuse room",(lev(a,1/rc/rc)-lev(b,1/rc/rc)).toFixed(1));}
for(const [n,V,T] of [["cockpit",9,.1],["cabin",190,.2],["lav",1.8,.25],["hold",13.3,.8],["bridge",82,.6]]){const rc=.057*Math.sqrt(V/T);console.log(n,rc.toFixed(2),(-20*L(rc)).toFixed(1));}
// ISO at 15C various rh, own coding (molar conc)
const al=(f,T,rh)=>{T+=273.15;const h=rh*10**(-6.8346*(273.16/T)**1.261+4.6151),o=24+4.04e4*h*(.02+h)/(.391+h),n=(T/293.15)**-.5*(9+280*h*Math.exp(-4.17*((T/293.15)**(-1/3)-1)));return 8686*f*f*(1.84e-11*(T/293.15)**.5+(T/293.15)**-2.5*(.01275*Math.exp(-2239.1/T)*o/(o*o+f*f)+.1068*Math.exp(-3352/T)*n/(n*n+f*f)));};
console.log([5,10,20,30,50,70,100].map(h=>h+"%:"+al(4000,15,h).toFixed(0)+"/"+al(8000,15,h).toFixed(0)).join(" "));
console.log("72 m 8k",(al(8000,30,80)*.072).toFixed(1),(al(8000,20,70)*.072).toFixed(1));
// webkit convolver ops
