const R=process.env.A320_WORK+"/tab/";
const {initialState,operate,operateTablet,requestService,operateDoor,selectPosition,advance,settle}=await import(R+"src/sim.mjs");
const {tabletView}=await import(R+"src/tablet-logic.mjs");const {nextStep}=await import(R+"src/guide.mjs");
const K=await import(R+"tests/aircraft-kit.mjs");
const {packSave,restoreState}=await import(R+"src/state-save-logic.mjs");
const {nextThing}=await import(R+"src/tablet-flight-logic.mjs");
const {START_CHECKS}=await import(R+"src/start-checks-logic.mjs");
const rep=(s,l)=>{const t=structuredClone(s.tablet);console.log(l.padEnd(44),t.phase,t.page,t.part,t.chosen,"| next:",JSON.stringify(nextThing(s)),"| guide:",nextStep(s)?.text,nextStep(s)?.waiting);};
// clearance while vehicles there
let s=K.onGroundPower();operateTablet(s,{wake:true});for(const id of ["stairs"])requestService(s,id);K.run(s,40);rep(s,"stairs");
let seen=new Set();
K.press(s,"IR1ModeKnb","IR2ModeKnb","IR3ModeKnb","APUMasterBtn","APUStartBtn");K.run(s,70);K.press(s,"APUBleedBtn",...["LFuelTank1Btn","LFuelTank2Btn"]);
s.fuel.pumps.fill(true);selectPosition(s,"IR1ModeKnb",1);selectPosition(s,"IR2ModeKnb",1);selectPosition(s,"IR3ModeKnb",1);settle(s);rep(s,"before clearance");
requestService(s,"clearance");for(let i=0;i<80;i++){const v=s.tablet.phase+" "+nextThing(s).value+" / "+nextStep(s)?.text;if(!seen.has(v)){seen.add(v);console.log(i,v);}K.run(s,1);}
// cargo without AC
s=K.withBothEngines();operateTablet(s,{wake:true});
// both running, start of one engine off, stairs etc
operate(s,"Rcutoff");K.run(s,60);rep(s,"engine 2 off");console.log(requestService(s,"loadForward"));rep(s,"loader, engine 1 still running");K.run(s,200);rep(s,"loader gone, engine 1 running, beacon on");
// after stairs following shutdown
s=K.withBothEngines();operateTablet(s,{wake:true});K.press(s,"Lcutoff","Rcutoff");K.run(s,120);console.log("AC ext",s.externalPower,"beacon",s.beacon,"mode",s.engineMode);
requestService(s,"catering");rep(s,"catering");K.run(s,120);rep(s,"catering gone, beacon left on");
// engine starting with stairs there
s=K.withApuBleed();operateTablet(s,{wake:true});requestService(s,"stairs");K.run(s,40);selectPosition(s,"eng_mode",2);console.log(operate(s,"Rcutoff"));K.run(s,40);rep(s,"engine 2 starting with stairs");
