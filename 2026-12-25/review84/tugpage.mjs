import {browser,open,ready,bar,st,shot,touch,tapKey,waitFor} from "./ui.mjs";import {line,size} from "./kit.mjs";
const goal="1252,257 1257,246 1259,232 1272,217 1300,211 1350,210 1380,212 1392,222 1393,235".split(" ").map(x=>x.split(",").map(Number));
try{
  const page=await open(390,844,"?depart&panel=0&run&at=383",{settings:{toolsRest:false}});await ready(page);await tapKey(page,"自己滑");
  const t=await touch(page),b=await page.locator(".taxi-pad").boundingBox(),c=[b.x+b.width/2,b.y+b.height/2];let s=await waitFor(page,s=>s.way>=388.5,60000);await t.down(1,c);let i=0;const end=Date.now()+400000;
  for(;;){s=await st(page);if(s.trouble&&s.groundSpeed===0||i>=goal.length||Date.now()>end)break;const n=size.noseWheelOf(s),q=goal[i];if(Math.hypot(q[0]-n[0],q[1]-n[1])<4){console.log("at",i,s.u.toFixed(0),s.v.toFixed(0),"furthest",s.furthest.toFixed(0));i++;continue;}
    const a=line.between(s.heading,Math.atan2(q[1]-n[1],q[0]-n[0])),steer=Math.sign(a)*Math.min(1,(Math.abs(a)/1.22)**(1/1.7)),power=s.groundSpeed<2.2?.8:0,brake=s.groundSpeed>3.2?.3:0;
    await t.move(1,[c[0]+(steer?Math.sign(steer)*(5+Math.abs(steer)*57):0),c[1]+(power?-(5+power*51):brake?5+brake*51:0)]);await page.waitForTimeout(100);}
  await t.move(1,[c[0],c[1]+56]);s=await waitFor(page,s=>s.groundSpeed===0,30000);await t.up(1);
  console.log("stands",s.u.toFixed(1),s.v.toFixed(1),(s.heading*57.3%360).toFixed(0),"trouble",JSON.stringify(s.trouble),"furthest",s.furthest.toFixed(0),"|",await bar(page));await shot(page,"tug-1-inside");
  for(const v of (process.argv[2]||"outFrontLeft,outFrontRight,outTop").split(",")){
    try{await page.locator('.dock [data-sheet="views"]').tap();await page.waitForTimeout(600);await page.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),v);await page.waitForTimeout(9000);await shot(page,"tug-2-"+v);console.log("shot",v);}catch(e){console.log(v,e.message.slice(0,100));}}
  console.log("errors",page.errs);
}catch(e){console.log("FAILED",e.message);}finally{await browser.close();}
