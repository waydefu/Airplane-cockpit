// independent check: comb/first reflections w/o ceiling behind an overhead-mounted switch; overhead lateral angle; clicks' IR
const e=[.24,.62,.52],s=[.1,1.0,0],l=[-.79,-.32,-.17];const d=s.map((v,i)=>v-e[i]),r=Math.hypot(...d);
// lateral angle = asin of component along ear axis (horizontal, perpendicular to look)
const n=Math.hypot(l[0],l[2]),ax=[-l[2]/n,0,l[0]/n];const k=d[0]*ax[0]+d[2]*ax[2];console.log("overhead lateral",(Math.asin(Math.abs(k)/r)*180/Math.PI).toFixed(0),"elev",(Math.asin(d[1]/r)*180/Math.PI).toFixed(0));
// echo wall delay for source at 10 m beside: image distance
for(const D of [5,10,20,40]){console.log("wall",D,"source 10m sideways: extra",((Math.hypot(10,2*D)-10)/.343).toFixed(0),"ms; source at your side",(2*D/.343).toFixed(0),"level",(20*Math.log10(10/Math.hypot(10,2*D))).toFixed(1));}
// Eyring car style & Sabine/Eyring cockpit alpha for .1 s
console.log("cockpit alpha for .1s",(1-Math.exp(-.161*9/(26.5*.1))).toFixed(2), "own calc mid .145 needs", (1-Math.exp(-.161*9/(26.5*.145))).toFixed(2));
