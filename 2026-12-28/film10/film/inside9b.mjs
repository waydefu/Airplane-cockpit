// node inside8.mjs [NAME...]: the flight deck from cold to running, one page, every switch really pressed, 30 pictures a second.
import fs from "node:fs";import {reel} from "./reel.mjs";
const only=process.argv.slice(2),FPS=30,W=Number(process.env.W||640),H=Math.round(W*.41875/2)*2,SITE=(process.env.SITE||"site")+"/";
const J=JSON.parse(fs.readFileSync(SITE+"public/assets/a320/cockpit.opt.json")),part=id=>{const p=J.parts.find(p=>p.name===id)||J.parts.find(p=>p.control===id);return p.min.map((v,i)=>(v+p.max[i])/2);};
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),cl=u=>Math.min(1,Math.max(0,u)),ease=u=>{u=cl(u);return u*u*u*(u*(u*6-15)+10);},soft=u=>ease(u)*.4+u*.6,add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
const near=(id,from,to,f0,f1,aim=[0,0,0])=>{const c=add(part(id),aim);return u=>({p:add(c,mix(from,to,soft(u))),t:c,fov:n(f0,f1,u)});};
const ov=(c,f0,f1,k0=1,k1=.88)=>u=>({p:add(c,[.19,-.215,0],n(k0,k1,soft(u))),t:c,fov:n(f0,f1,u)});
const N0=[.96,.28,0],square=(c,d,f0,f1,dy=0)=>u=>({p:add(add(c,[0,dy,0]),N0,d),t:add(c,[0,dy,0]),fov:n(f0,f1,u)});
const LT=[-.146,.8935,.086],group=(f0,f1,z=0)=>u=>({p:add(LT,mix([.18,-.215,.006+z],[.172,-.206,.003+z],u)),t:add(LT,[0,0,z]),fov:n(f0,f1,u)});
const wake=(a,b)=>u=>({p:mix([.40,.64,.40],[.27,.61,.36],n(a,b,u)),t:mix([-.55,.33,.16],[-.55,.34,.14],n(a,b,u)),fov:n(52,49,n(a,b,u))});
const BC=mix(part("BatteryBtn1"),part("BatteryBtn2"),.5);
let r;const boot=async()=>{r=await reel({width:W,height:H,cold:true,time:4.46,view:"captain"});};
async function take(name,s,at,events=[],pace=1){
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await r.push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=`${process.env.OUT||"clips"}/${name}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});const t0=Date.now(),wait=[...events];
  await r.hold();for(let i=0;i<4;i++)await r.frame({...at(0),inside:true},null,33);
  for(let i=0;i<N;i++){while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}
    await r.frame({...at(i/(N-1)),inside:true},`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS*pace);if(pace>1)await new Promise(q=>setTimeout(q,120));}
  await r.free();console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2));
}
await boot();
// one take, no cut: out of the window, up to the dark overhead panel where only the two voltages glow, battery 1 at 6.09 s, battery 2 at 7.59 s
const A0={p:[.60,.60,.42],t:[-.55,.36,.12],fov:55},A1={p:[.44,.57,.36],t:[-.55,.37,.10],fov:52};
await take("wake",18.4,u=>{const t=u*18.4,g=ease((t-4.2)/5.6),d=cl(t/9.5),b=ov(BC,25,21.5)(cl((t-5.5)/12.9)),p=mix(A0.p,A1.p,d),q=mix(A0.t,A1.t,d);
  const d0=add(q,p,-1),d1=add(b.t,b.p,-1),l0=Math.hypot(...d0),l1=Math.hypot(...d1),dir=mix(d0.map(v=>v/l0),d1.map(v=>v/l1),g),P=mix(p,b.p,g);return {p:P,t:add(P,dir),fov:n(n(A0.fov,A1.fov,d),b.fov,g)};},[[12,"BatteryBtn1"],[15,"BatteryBtn2"]]);
const adv=s=>r.p.evaluate(async s=>{const sim=await import(new URL('./src/sim.mjs',document.baseURI).href),st=film.getState();for(;s>0;s-=.05)sim.advance(st,Math.min(.05,s));},s);
const lights=(panel,flood)=>r.p.evaluate(([p,f])=>Object.assign(film.getState().lights,{panel:p,overhead:p,flood:f,pedestalFlood:f}),[panel,flood]);
// ground power: the finger on EXT PWR, and everything comes on at once, with the flood lights of the panel
await take("extpress",5.2,near("ExtPwrBtn",[.15,-.176,.012],[.128,-.150,.006],24,20),[[5.1,"ExtPwrBtn"]]);
await r.push("ExtPwrBtn");await r.skip(4);
{const N=Math.round(8.8*FPS)+1,dir=`${process.env.OUT||"clips"}/power`;if(!only.length||only.includes("power")){fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});await r.hold();
 const at=u=>({p:mix([.44,.63,0],[.17,.50,0],soft(u)),t:mix([-.38,.150,0],[-.42,.165,0],u),fov:n(57,52,u),inside:true});for(let i=0;i<5;i++)await r.frame(at(0),null,33);
 for(let i=0;i<N;i++){if(i===60){await lights(1,.9);await r.push("ExtPwrBtn");}await r.frame(at(i/(N-1)),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);}await r.free();await lights(.6,0);await r.push("ExtPwrBtn");await r.skip(4);console.log("power",N);}}
await take("ext",3.6,u=>({p:mix([.50,.40,0],[.45,.45,0],soft(u)),t:[.10,1.0,0],fov:n(43,40,u)}),[[.75,"ExtPwrBtn"]]);
await r.push("ExtPwrBtn");await r.skip(4);
await take("screens",3,square([-.5665,.2217,-.008],.60,10.0,9.1),[[.02,"ExtPwrBtn"]]);
await r.push("ExtPwrBtn");await r.skip(4);
await take("pfdon",3,square([-.559,.2365,.576],.62,11.6,10.8),[[.02,"ExtPwrBtn"]]);
await r.push("ExtPwrBtn");await r.skip(4);
// the same moment on the display of the captain: dark, then all its flags
await take("pfdark",2.4,square([-.559,.2365,.576],.62,12.2,11.6),[[.60,"ExtPwrBtn"]]);
await r.skip(8);
await take("irs",5.4,ov(part("IR3ModeKnb"),24,22),[[1,"IR1ModeKnb",1],[2,"IR2ModeKnb",1],[3,"IR3ModeKnb",1]]);
// from all red to all there: the three units align, the minutes of it in seconds. WHEN: second of the clip, second of the alignment
if(!only.length||only.includes("align")){const dir=`${process.env.OUT||"clips"}/align`,N=Math.round(6.6*FPS)+1,at=square([-.559,.2365,.576],.62,12.4,10.6);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 await r.hold();const T=[[0,0],[1.1,.4],[1.5,3.6],[3.2,27.5],[3.5,40],[7,460]],when=t=>{let i=1;while(T[i][0]<t)i++;const [a,b]=T[i-1],[c,d]=T[i];return b+(d-b)*(t-a)/(c-a);};let was=0;for(let i=0;i<4;i++)await r.frame({...at(0),inside:true},null,33);
 for(let i=0;i<N;i++){const now=when(i/FPS);await adv(Math.max(0,now-was));was=now;await r.frame({...at(i/(N-1)),inside:true},`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);}await r.free();console.log("align",N);}
if(only.length&&only.every(x=>["pfdark","wake","ext","extpress","power","screens","pfdon","irs","align"].includes(x))){await r.close();process.exit();}
await r.skip(Number(process.env.ATT||24));
await take("pfd",7,square([-.559,.2365,.576],.62,11.6,10.6));
await take("navsw",4,near("NavLogoLtSwtch",[.17,-.20,.012],[.158,-.187,.006],19,16.5),[[1.3,"NavLogoLtSwtch",1]]);
await take("apusw",6.2,near("APUStartBtn",[.17,-.20,.012],[.158,-.187,.006],22,19,[.022,.008,-.002]),[[1,"APUMasterBtn"],[4,"APUStartBtn"]]);
await r.skip(90);await r.push("APUBleedBtn");
await take("pumps",3.6,u=>({p:mix([.34,.80,.012],[.32,.82,.006],soft(u)),t:[.152,1.021,0],fov:n(43,40.5,u)}),[[.375,"LFuelTank1Btn"],[.75,"LFuelTank2Btn"],[1.125,"CFuelTank1Btn"],[1.5,"CFuelTank2Btn"],[1.875,"RFuelTank1Btn"],[2.25,"RFuelTank2Btn"]]);
// external power off again: the screens stay on, the aircraft feeds itself
await take("extoff",2.6,near("ExtPwrBtn",[.17,-.20,.012],[.158,-.187,.006],25,23),[[.75,"ExtPwrBtn"]]);
await r.p.evaluate(()=>document.querySelector('[data-service="power"]').click());await r.skip(50);
await r.p.evaluate(()=>document.querySelector('[data-service="clearance"]').click());await r.skip(30);
await take("beaconsw",2.1,group(20,19,.016),[[.75,"BeaconLtSwtch"]]);
await take("mode",2.1,near("eng_mode",[.20,.155,.03],[.172,.132,.0],27,25,[-.012,.012,-.02]),[[.75,"eng_mode",2]]);
await take("master2",3.2,near("Rcutoff",[.20,.155,.0],[.178,.138,.0],27,25,[-.012,.012,.020]),[[1.3,"Rcutoff"]]);
await r.skip(7);
await take("n2",3.6,square([-.5665,.2605,-.008],.60,6.2,5.6,-.0165),[],5);
await r.skip(60);
await take("master1",3.2,near("Lcutoff",[.20,.155,.0],[.178,.138,.0],27,25,[-.012,.012,-.024]),[[1.3,"Lcutoff"]]);
await r.skip(9);
await take("n21",2.1,square([-.5665,.2605,-.008],.60,6.0,5.6,-.0165),[],5);
await r.skip(70);await r.push("eng_mode",1);await r.skip(5);
// as the way of the site has it: bleed off, APU off, then the flaps
await r.push("APUBleedBtn");await r.skip(3);await r.push("APUMasterBtn");await r.skip(140);
await take("alive",3,wake(.5,.9));
await take("flapsw",2.1,near("FlapsLever",[.26,.24,.10],[.235,.215,.085],13.2,12.4,[0,-.0065,0]),[[.75,"FlapsLever",1]]);
await take("taxisw",2.1,group(20.5,19.5),[[.375,"TurnoffLtSwtch"],[.75,"NoseLtSwtch",1]]);
await take("lampsw",2.1,group(19.5,18.5),[[.375,"StrobeLtSwtch",2],[.75,"LandingLtSwtch",2],[.80,"LandingLtRSwtch",2],[1.125,"NoseLtSwtch",2]]);
await r.close();
