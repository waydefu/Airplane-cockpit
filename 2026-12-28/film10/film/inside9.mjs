// node inside9.mjs [NAME...]: the flight deck from cold to running, one page, every switch really pressed, 30 pictures a second.
import fs from "node:fs";import {reel} from "./reel.mjs";
const only=process.argv.slice(2),FPS=30,W=Number(process.env.W||640),H=Math.round(W*.41875/2)*2,SITE=(process.env.SITE||"site")+"/";
const J=JSON.parse(fs.readFileSync(SITE+"public/assets/a320/cockpit.opt.json")),part=id=>{const p=J.parts.find(p=>p.name===id)||J.parts.find(p=>p.control===id);return p.min.map((v,i)=>(v+p.max[i])/2);};
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),cl=u=>Math.min(1,Math.max(0,u)),ease=u=>{u=cl(u);return u*u*u*(u*(u*6-15)+10);},soft=u=>ease(u)*.4+u*.6,add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
const near=(id,from,to,f0,f1,aim=[0,0,0])=>{const c=add(part(id),aim);return u=>({p:add(c,mix(from,to,soft(u))),t:c,fov:n(f0,f1,u)});};
const ov=(c,f0,f1,k0=1,k1=.88)=>u=>({p:add(c,[.19,-.215,0],n(k0,k1,soft(u))),t:c,fov:n(f0,f1,u)});
const N0=[.96,.28,0],square=(c,d,f0,f1,dy=0)=>u=>({p:add(add(c,[0,dy,0]),N0,d),t:add(c,[0,dy,0]),fov:n(f0,f1,u)});
const LT=[-.146,.8935,.086],group=(f0,f1,z=0)=>u=>({p:add(LT,mix([.18,-.215,.006+z],[.172,-.206,.003+z],u)),t:add(LT,[0,0,z]),fov:n(f0,f1,u)});
const SG=[-.1789,.8784,-.084],signs=(f0,f1)=>u=>({p:add(SG,mix([.18,-.215,.006],[.172,-.206,.003],u)),t:add(SG,[0,.004,0]),fov:n(f0,f1,u)});
const wake=(a,b)=>u=>({p:mix([.40,.64,.40],[.27,.61,.36],n(a,b,u)),t:mix([-.55,.33,.16],[-.55,.34,.14],n(a,b,u)),fov:n(52,49,n(a,b,u))});
const BC=mix(part("BatteryBtn1"),part("BatteryBtn2"),.5);
let r;const boot=async()=>{r=await reel({width:W,height:H,cold:true,time:4.8,view:"captain"});};
async function take(name,s,at,events=[],pace=1){
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await r.push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=`${process.env.OUT||"clips"}/${name}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});const t0=Date.now(),wait=[...events];
  await r.hold();for(let i=0;i<4;i++)await r.frame({...at(0),inside:true},null,33);
  for(let i=0;i<N;i++){while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}
    await r.frame({...at(i/(N-1)),inside:true},`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS*pace);if(pace>1)await new Promise(q=>setTimeout(q,120));}
  await r.free();console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2));
}
await boot();
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.push("NavLogoLtSwtch",1);await r.skip(3);
await r.push("APUMasterBtn");await r.skip(3);await r.push("APUStartBtn");await r.skip(75);await r.push("APUBleedBtn");
// where they stand on a cold aircraft: all off; then as the way of the site asks for them
for(const e of ["SeatBeltSwtch","NoSmokingSwtch","EmerExtLtSwtch"])await r.push(e,0);
await take("signs",2.1,signs(20.5,19.3),[[.375,"SeatBeltSwtch",1],[.75,"NoSmokingSwtch",1],[1.125,"EmerExtLtSwtch",1]]);
await take("beaconsw",3.6,near("BeaconLtSwtch",[.17,-.20,.012],[.158,-.187,.006],19,16.5),[[1.5,"BeaconLtSwtch",1]]);
// after the start of the engines: bleed off, APU off; here the ground power keeps the panel lit, no engine runs in this script
await r.push("APUBleedBtn");await r.skip(3);await r.push("APUMasterBtn");await r.skip(140);
await take("taxisw",3.8,near("NoseLtSwtch",[.17,-.20,.022],[.158,-.187,.016],21,18.5,[0,0,.02]),[[1,"TurnoffLtSwtch",1],[2,"NoseLtSwtch",1]]);
await take("strobesw",2.1,group(20,19,.012),[[.75,"StrobeLtSwtch",2]]);
await take("lampsw",2.1,group(19.5,18.5),[[.375,"LandingLtSwtch",2],[.75,"LandingLtRSwtch",2],[1.125,"NoseLtSwtch",2]]);
// the captain lets the parking brake go, once the chocks are away
await take("brk",3.6,near("ParkBrk",[.20,.24,.05],[.18,.215,.04],27,25),[[1.3,"ParkBrk",0]]);
await r.close();
