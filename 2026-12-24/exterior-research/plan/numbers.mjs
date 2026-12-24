// Lens overlap, highlight cap, glare fall-off: numbers quoted in REPORT.zh-TW.md.
const S=process.argv[2];
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const beam=deg=>smooth(-.12,.9,Math.cos(deg*Math.PI/180))**2;
console.log("glare by angle off axis:",[0,30,45,60,75,90].map(d=>d+":"+beam(d).toFixed(2)).join(" "));
// nav red points at 45 deg left; angle from nose a: off-axis=45-a on the left, 45+x on the other side
console.log("nav, degrees past the nose:",[0,10,20,30].map(x=>x+":"+(beam(45+x)).toFixed(2)).join(" "),"at 110:",beam(65).toFixed(2));
const peak=r=>{const a2=r**4;return a2/(a2*a2)*.25/(1*(r+.5));};
console.log("sun highlight peak before the cap of 30 (nl=1,lh=1):",[.33,.2,.15,.12,.1].map(r=>r+":"+peak(r).toFixed(0)).join(" "));
const wetRough=(r,k)=>r+(.12+r*.35-r)*k;
console.log("wet roughness side(.35)/top(1):",[.33,.15,.12,.10].map(r=>r+":"+wetRough(r,.35).toFixed(3)+"/"+wetRough(r,1).toFixed(3)).join(" "));
console.log("shadow texel m for a 45 m box:",[1024,1152,2048].map(s=>(45/s*100).toFixed(1)+"cm").join(" "));
const {createMotion,lampLevels}=await import(S+"/src/aircraft-logic.mjs"),{LAMPS}=await import(S+"/src/aircraft-lamps.mjs"),{exteriorLighting}=await import(S+"/src/exterior-lights-logic.mjs");
const light={nav:true,logo:true,beacon:true,strobe:false,wing:false,landingLeft:false,landingRight:false,nose:1,turnoff:false};
const l=lampLevels(light,{cabin:false,cockpit:false},.05,new Float32Array(13));console.log("TAXI levels:",LAMPS.map((n,i)=>n+"="+l[i].toFixed(2)).join(" "));
// flash starts in any second
const b=[0],s=[.5,.62];let worst=0;const T=[];for(let i=0;i<4000;i++){T.push(i*1.05);T.push(i*1.15+.5,i*1.15+.62);}T.sort((x,y)=>x-y);for(let i=0,j=0;i<T.length;i++){while(T[i]-T[j]>=1)j++;worst=Math.max(worst,i-j+1);}console.log("most flash starts in one second",worst);
