// node deck96.mjs test|full [SHOT...]: the flight deck wakes up; the controls are really pressed while the camera runs
import fs from "node:fs";import {deck,press as _p,tap,skip,sheet,stop,controlIn} from "./deck.mjs";
const [,,mode,...only]=process.argv,test=mode==="test",FPS=24,W=test?960:1920,H=test?402:804;
const J=JSON.parse(fs.readFileSync("../step7/public/assets/a320/cockpit.opt.json")),part=id=>{const p=J.parts.find(p=>p.name===id)||J.parts.find(p=>p.control===id);return p.min.map((v,i)=>(v+p.max[i])/2);};
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.4+u*.6,add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k);
const page=await deck({width:1000,height:560,time:"6",clock:true});
await page.evaluate(()=>{const r=document.querySelector("#timeRange");r.value="5";r.dispatchEvent(new Event("input"));});await page.locator('[data-weather="scattered"]').click();await page.waitForTimeout(9000);
const push=(id,position)=>page.evaluate(q=>{const e=document.querySelector(q);if(!e)throw new Error("no "+q);e.click();},controlIn(id,position));
const near=(id,from,to,f0,f1,aim=[0,0,0])=>{const c=add(part(id),aim);return u=>({p:add(c,mix(from,to,soft(u))),t:c,fov:n(f0,f1,u)});};
const wake=(a,b)=>u=>({p:mix([.40,.64,.40],[.27,.61,.36],n(a,b,u)),t:mix([-.55,.33,.16],[-.55,.34,.14],n(a,b,u)),fov:n(52,49,n(a,b,u))});
// one take: seconds, camera, what is pressed when, pace of the simulator
const left=new Set(only);
async function take(name,s,at,events=[],pace=1){
  if(only.length&&!left.size){await stop();process.exit(0);}left.delete(name);
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=test?"plan96b":`film/${name}`;fs.mkdirSync(dir,{recursive:true});const t0=Date.now();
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
await take("dark",3.6,wake(0,.45));
await take("bat",3.15,near("BatteryBtn1",[.19,-.215,.10],[.165,-.19,.12],25,23,[0,0,-.02]),[[.9,"BatteryBtn1"],[1.8,"BatteryBtn2"]]);
await take("ext",4.05,u=>({p:mix([.40,.36,.05],[.36,.42,.03],soft(u)),t:mix([.10,1.0,.0],[.09,1.0,.0],u),fov:n(42,39,u)}),[[.45,"ExtPwrBtn"]]);
await push("ExtPwrBtn");await skip(page,3);
await take("screens",3.6,u=>({p:mix([.14,.45,.34],[.09,.44,.33],soft(u)),t:[-.55,.285,.30],fov:n(34,33,u)}),[[.45,"ExtPwrBtn"]]);
await take("irs",3.6,near("IR3ModeKnb",[.19,-.22,.07],[.17,-.20,.04],25,24,[0,0,.012]),[[.9,"IR1ModeKnb",1],[1.8,"IR2ModeKnb",1],[2.7,"IR3ModeKnb",1]]);
await skip(page,Number(process.env.ATT||23));
await take("pfd",6,u=>({p:mix([-.02,.42,.62],[-.06,.40,.60],u),t:[-.55,.234,.56],fov:n(10.5,9.6,u)}));
await take("apu",3.6,near("APUStartBtn",[.19,-.21,-.09],[.17,-.19,-.10],25,23,[.012,.004,0]),[[.45,"APUMasterBtn"],[1.8,"APUStartBtn"]]);
await skip(page,170);await skip(page,170);await push("APUBleedBtn");
await sheet(page,"ground");await page.locator('[data-service="clearance"]').click();await skip(page,30);await push("BeaconLtSwtch");
await take("eng",3.6,near("eng_mode",[.20,.155,.03],[.165,.125,.0],27,25,[-.012,.012,-.02]),[[.9,"eng_mode",2],[2.7,"Rcutoff"]]);
await skip(page,9);
await take("n2",3.6,u=>({p:mix([-.04,.39,.05],[-.07,.38,.045],u),t:[-.55,.2545,.015],fov:n(6.3,5.9,u)}),[],5);
await skip(page,60);await push("Lcutoff");await skip(page,90);await push("eng_mode",1);await skip(page,5);
await take("alive",3.6,wake(.45,1));await stop();
