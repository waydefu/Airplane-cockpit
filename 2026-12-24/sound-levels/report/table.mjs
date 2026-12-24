const {parts,states,views,lufs,loudness,speechLevel,VOICE,VOL}=await import("./levels.mjs");
const {advance}=await import("file://"+process.argv[2]+"/sim.mjs");
const db=v=>20*Math.log10(v),rule=L=>L<=90?-25+.4*(L-72.5):-18+.15*(L-90),f=v=>(v>=0?"+":"−")+Math.abs(v).toFixed(1),m=v=>v.toFixed(1).replace("-","−");
const {LOOPS}=await import("file://"+process.argv[2]+"/audio-samples.mjs");
const base=lufs(states.idle,"inside");
const real={ext:[62,65,66,66,60,57,64],apu:[62.5,76,75,80,86,86,78],packs:[71,76,75,80,86,86,78],idle:[72.5,90,89,99,91,87,90]};
const re=(s,v,o)=>{const p=parts(s,v,{...o,level:{apu:2.2,gpu:.82}});if(v!=="inside")for(const x of p)if(x.name==="apuAir")x.gain/=2.2;return loudness(p)+db(VOL.master);};
for(const [k,r] of Object.entries(real))r.forEach((L,i)=>{const v=views[i],s=states[k],n=lufs(s,v),t=rule(L);
  console.log(`${k} ${v} | ${L} | ${m(n)}（${f(n-base)}） | ${f(L-72.5)} | ${f(n-base-(L-72.5))} | ${m(t)}（${f(n>t?-(n-t):t-n)}） | ${i?m(rule(L-20)):"—"} | trim after sources ${f(t-re(s,v))} upright ${f(t-re(s,v,{aspect:393/851}))} phone ${m(re(s,v,{phone:true})+t-re(s,v))}`);});
const e=states.start35;const s=(await import("./levels.mjs")).states;
for(const n2 of [10,20,25]){e.engines[0].n2=n2;e.engines[0].phase="cranking";e.engines[0].starterTurning=true;e.engines[0].n1=1;console.log("crank",n2,m(lufs(e,"inside")));}
