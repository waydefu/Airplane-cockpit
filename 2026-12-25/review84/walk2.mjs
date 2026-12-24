import {browser,open,ready,bar,st,shot,touch,tapKey,waitFor,covered} from "./ui.mjs";
import {kit,line,size,tow} from "./kit.mjs";const {route,HOLD}=kit;
const [,,w,h,from="1540"]=process.argv,tag=w+"x"+h+"-w2";
const UP=56,SIDE=62;
try{
  const page=await open(+w,+h,"?depart&panel=0&run&at="+from);await ready(page);await tapKey(page,"自己滑");console.log("chosen |",await bar(page));
  const t=await touch(page),box=await page.locator(".taxi-pad").boundingBox(),c=[box.x+box.width/2,box.y+box.height/2];let down=false;
  async function drive(done,ms,top=7){const end=Date.now()+ms;let seen="",n=0;
    for(;;){const s=await st(page);if(done(s))return s;if(Date.now()>end)throw Error("too long "+JSON.stringify(s)+await bar(page));
      const from=s.goal>HOLD+1?HOLD:route.pushEnd,at=line.nearestOnLine(size.noseWheelOf(s),from,s.goal),aim=Math.min(route.end,at.way+11),q=size.noseWheelOf(tow.poseAt(route,aim,{})),nose=size.noseWheelOf(s);
      const a=line.between(s.heading,aim-at.way<3?0:Math.atan2(q[1]-nose[1],q[0]-nose[0])),steer=Math.sign(a)*Math.min(1,(Math.abs(a)/1.222)**(1/1.7));
      const {limits}=tow.ourRoute(),want=Math.min(top,tow.speedLimitAt(route,limits,at.way)+.3,Math.sqrt(2*.35*Math.max(0,s.goal-at.way-6)));
      const power=s.groundSpeed<want-.4?.8:0,brake=s.groundSpeed>want+.4||want<.5?.5:0;
      if(!down){await t.down(1,c);down=true;}
      const px=steer?Math.sign(steer)*(5+Math.abs(steer)*(SIDE-5)):0,py=power?-(5+power*(UP-5)):brake?5+brake*(UP-5):0;await t.move(1,[c[0]+px,c[1]+py]);
      const words=(await bar(page)).split(" / ")[0];if(words!==seen){seen=words;console.log("   ",s.stage,"way",s.way.toFixed(0),(s.groundSpeed*1.944).toFixed(0)+"kt off",at.off.toFixed(1),"|",words);}
      if(++n===25)await shot(page,tag+"-"+s.stage+"-drive");await page.waitForTimeout(120);}}
  await drive(s=>s.driver==="hand"&&s.stage!=="taxi",120000);console.log("at the holding position |",await bar(page));await shot(page,tag+"-hold");
  if(down){await t.up(1);down=false;}
  await t.down(1,c);await t.move(1,[c[0],c[1]-55]);const p0=await st(page);await page.waitForTimeout(2500);const p1=await st(page);console.log("full power without clearance: moved",Math.hypot(p1.u-p0.u,p1.v-p0.v).toFixed(2),"m",p1.stage,p1.hand);await t.up(1);
  await waitFor(page,s=>s.stage==="liningUp",90000);console.log("cleared |",await bar(page));await shot(page,tag+"-cleared");console.log(JSON.stringify(await covered(page)));
  await drive(s=>s.stage==="lineUp",200000,6);await page.waitForTimeout(500);console.log("runway |",await bar(page),JSON.stringify(await st(page)));await shot(page,tag+"-runway");
  console.log("errors",page.errs);
}catch(e){console.log("FAILED",e.message);}finally{await browser.close();}
