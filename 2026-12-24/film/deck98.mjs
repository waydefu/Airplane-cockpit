// node deck96.mjs test|full [SHOT...]: the flight deck wakes up; the controls are really pressed while the camera runs
import fs from "node:fs";import {deck,press as _p,tap,skip,sheet,stop,controlIn} from "./deck.mjs";
const [,,mode,...only]=process.argv,test=mode==="test",FPS=24,W=test?960:1920,H=test?402:804;
const J=JSON.parse(fs.readFileSync("../step7/public/assets/a320/cockpit.opt.json")),part=id=>{const p=J.parts.find(p=>p.name===id)||J.parts.find(p=>p.control===id);return p.min.map((v,i)=>(v+p.max[i])/2);};
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.4+u*.6,add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
const page=await deck({width:1000,height:560,time:"6",clock:true});
await page.evaluate(()=>{const r=document.querySelector("#timeRange");r.value="4.9";r.dispatchEvent(new Event("input"));});await page.locator('[data-weather="scattered"]').click();await page.waitForTimeout(9000);
const push=(id,position)=>page.evaluate(q=>{const e=document.querySelector(q);if(!e)throw new Error("no "+q);e.click();},controlIn(id,position));
const near=(id,from,to,f0,f1,aim=[0,0,0])=>{const c=add(part(id),aim);return u=>({p:add(c,mix(from,to,soft(u))),t:c,fov:n(f0,f1,u)});};
const wake=(a,b)=>u=>({p:mix([.40,.64,.40],[.27,.61,.36],n(a,b,u)),t:mix([-.55,.33,.16],[-.55,.34,.14],n(a,b,u)),fov:n(52,49,n(a,b,u))});
// one take: seconds, camera, what is pressed when, pace of the simulator
const left=new Set(only);
async function take(name,s,at,events=[],pace=1){
  if(only.length&&!left.size){await stop();process.exit(0);}left.delete(name);
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=test?"plan98d":`film7/${name}`;fs.mkdirSync(dir,{recursive:true});const t0=Date.now();
  await page.setViewportSize({width:W,height:H});await page.waitForTimeout(500);await page.evaluate(()=>{hold();window.cam=filmDeck.cameras.borrow();});await new Promise(q=>setTimeout(q,300));
  const draw=(pose,dt,file)=>page.evaluate(async({p,t,fov,dt,shot})=>{cam.pose.set([...p,...t,fov,0,0].slice(0,cam.pose.length));cam.apply();filmDeck.again();step(dt*1000);turn(performance.now());
    if(!shot)return "";const blob=await new Promise(q=>filmDeck.canvas.toBlob(q,"image/jpeg",.96));return new Promise(q=>{const f=new FileReader();f.onload=()=>q(f.result.split(",")[1]);f.readAsDataURL(blob);});},{...pose,dt,shot:!!file}).then(b=>file&&fs.writeFileSync(file,Buffer.from(b,"base64")));
  for(let i=0;i<4;i++)await draw(at(0),.05);
  const wait=[...events];let shown=0;const picks=[0,...events.map(e=>Math.round(e[0]*FPS)+7),N-1];
  for(let i=0;i<N;i++){
    while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await push(...e);}
    const keep=!test||picks.includes(i);if(test&&!keep&&i%6)continue;
    await draw(at(i/(N-1)),(test&&!keep?6:1)*pace/FPS,keep?(test?`${dir}/d-${name}-${shown++}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null);if(pace>1||test)await new Promise(q=>setTimeout(q,260)); // the page counts four times a second
  }
  await page.evaluate(()=>free());await page.setViewportSize({width:1000,height:560});await page.waitForTimeout(300);console.log(name,((Date.now()-t0)/N/1000).toFixed(2));
}
const N0=[.96,.28,0],square=(c,d,f0,f1,dy=0)=>u=>({p:add(add(c,[0,dy,0]),N0,d),t:add(c,[0,dy,0]),fov:n(f0,f1,u)}); // straight in front of a screen
const LT=[-.146,.8935,.086],group=(f0,f1,z=0)=>u=>({p:add(LT,mix([.18,-.215,.006+z],[.172,-.206,.003+z],u)),t:add(LT,[0,0,z]),fov:n(f0,f1,u)});
const SW=(id,aim,f0,f1)=>near(id,[.17,-.20,.012],[.158,-.187,.006],f0,f1,aim);
const BC=mix(part("BatteryBtn1"),part("BatteryBtn2"),.5),ov=(c,f0,f1,k0=1,k1=.88)=>u=>({p:add(c,[.19,-.215,0],n(k0,k1,soft(u))),t:c,fov:n(f0,f1,u)}); // from straight below, level
await take("bat",3.15,ov(add(BC,[0,0,0]),25,23),[[.9,"BatteryBtn1"],[1.8,"BatteryBtn2"]]);
await take("ext",4.05,u=>({p:mix([.50,.40,0],[.46,.44,0],soft(u)),t:[.10,1.0,0],fov:n(43,40,u)}),[[.45,"ExtPwrBtn"]]);
await skip(page,8);
await take("irs",3.6,ov(add(part("IR3ModeKnb"),[0,0,0]),25,24),[[.9,"IR1ModeKnb",1],[1.8,"IR2ModeKnb",1],[2.7,"IR3ModeKnb",1]]);
await skip(page,Number(process.env.ATT||26));
await take("pfd",5,square([-.559,.2365,.576],.62,11.4,10.8));
await push("WingLtSwtch");
await take("navsw",1.8,group(20.5,19,-.012),[[.9,"NavLogoLtSwtch",1]]);
await take("apusw",1.8,near("APUStartBtn",[.17,-.20,.012],[.158,-.187,.006],25,23.5,[.022,.008,-.012]),[[.45,"APUMasterBtn"],[1.35,"APUStartBtn"]]);
await skip(page,18);
await take("apupage",1.9,square([-.5065,.0575,.0285],.60,4.6,4.3),[],12);
await skip(page,60);await push("APUBleedBtn");
await take("pumps",1.8,u=>({p:mix([.34,.80,.012],[.325,.815,.006],u),t:[.152,1.021,0],fov:n(43,41,u)}),[[.25,"LFuelTank1Btn"],[.50,"LFuelTank2Btn"],[.75,"CFuelTank1Btn"],[1.0,"CFuelTank2Btn"],[1.25,"RFuelTank1Btn"],[1.5,"RFuelTank2Btn"]]);
await sheet(page,"ground");await page.locator('[data-service="clearance"]').click();await skip(page,30);
await take("beaconsw",1.2,group(20,19,.016),[[.45,"BeaconLtSwtch"]]);
await push("eng_mode",2);await push("Rcutoff");await skip(page,9);
await take("ewd",3.6,square([-.5665,.2605,-.008],.60,6.2,5.7,-.0165),[],5);
await skip(page,60);await push("APUBleedBtn").catch(()=>0);await push("APUBleedBtn").catch(()=>0);
await take("master1",1.8,near("Lcutoff",[.20,.155,.0],[.18,.14,.0],27,25,[-.012,.012,-.024]),[[.9,"Lcutoff"]]);
await skip(page,95);await push("eng_mode",1);await skip(page,5);
await take("alive",1.9,wake(.6,.9));
await take("taxisw",1.0,group(20.5,19.5),[[.25,"TurnoffLtSwtch"],[.6,"NoseLtSwtch",1]]);
await take("ldgsw",1.0,group(19.5,18.5),[[.12,"StrobeLtSwtch",2],[.36,"LandingLtSwtch",2],[.42,"LandingLtRSwtch",2],[.66,"NoseLtSwtch",2]]);
await stop();
