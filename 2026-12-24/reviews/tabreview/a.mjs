const T=process.env.A320_WORK+"/tab/";
const {initialState,operate,operateTablet,requestService,selectPosition,advance,settle,operateDoor}=await import(T+"src/sim.mjs");
const {nextStep}=await import(T+"src/guide.mjs");
const {tabletView}=await import(T+"src/tablet-logic.mjs");
const k=await import(T+"tests/aircraft-kit.mjs");
const {shortly}=await import(T+"src/tablet-flight-logic.mjs");
const {NEED_TEXT,STAGE_TEXT}=await import(T+"src/departure-texts.mjs");
const {setWeather,WEATHER}=await import(T+"src/departure-logic.mjs");
const wide=t=>[...String(t)].reduce((n,ch)=>n+(ch.charCodeAt(0)>0x2e80?1:.56),0);
const show=(s,p,n=0)=>{const c=structuredClone(s);c.tablet.on=true;c.tablet.page=p;c.tablet.part=n;return tabletView(c).rows};
const s=initialState();s.scene={localText:"14:30"};operateTablet(s,{wake:true});
let last="";console.log("== guide");
for(let i=0;i<4000;i++){const st=nextStep(s),r=show(s,"flight").at(-1);const l=[s.tablet.phase,s.tablet.page,s.tablet.part,r.value,"|",st?.text.replace(/\d+%/,"")].join(" ");if(l!==last)console.log(l);last=l;if(!st)break;if(st.waiting)k.run(s,1);else k.follow(s,st);}
console.log("== start phase page");{const a=k.clearToStart(k.withApuBleed());a.scene=s.scene;for(const r of show(a,"departure"))console.log(r.label,"|",r.value,r.tone)}
console.log("== needs");const all=o=>Object.values(o).flatMap(v=>typeof v==="string"?[v]:typeof v==="function"?[v(1,"5:31")]:all(v));
for(const t of [...all(NEED_TEXT),...all(STAGE_TEXT)])console.log(shortly(t),"  <=  ",t);
console.log("== weather");for(const id of Object.keys(WEATHER)){setWeather(s.departure,id);for(const p of [0,1])for(const r of show(s,"weather",p))console.log(id,p,r.label,"|",r.value,r.tone||"", Math.round(1024-26-(r.go?46:0)-wide(r.value)*36-100-wide(r.label)*40))}
console.log("== after shutdown");
const z=k.withBothEngines();z.scene=s.scene;operateTablet(z,{wake:true});
const say=t=>console.log(t,"|",z.tablet.phase,z.tablet.page,z.tablet.part,"|",show(z,"flight").at(-1).value,"| guide:",nextStep(z)?.text, "| clr",z.ground.startClearance,z.beacon);
say("both");operate(z,"Lcutoff");say("1 off");operate(z,"Rcutoff");say("2 off");k.run(z,90);say("stopped");
for(let i=0;i<25;i++){const st=nextStep(z);if(!st)break;if(st.waiting)k.run(z,5);else k.follow(z,st);say("follow guide")}
