import {browser,open,ready,bar,st,shot,touch,tapKey,waitFor,covered} from "./ui.mjs";
const [,,w,h]=process.argv.map(Number),tag=w+"x"+h;
try{
  const page=await open(w,h,"?depart&panel=0&run&at=askTaxi:1");await ready(page);
  console.log("start",JSON.stringify(await st(page)),"|",await bar(page));await shot(page,tag+"-1-askTaxi");
  console.log("keys",JSON.stringify(await covered(page)));
  await tapKey(page,"自己滑");await page.waitForTimeout(600);console.log("chosen |",await bar(page));await shot(page,tag+"-2-chosen");console.log(JSON.stringify(await covered(page)));
  await waitFor(page,s=>s.stage==="taxi",60000);await page.waitForTimeout(500);console.log("taxi |",await bar(page));await shot(page,tag+"-3-taxi");
  const t=await touch(page),box=await page.locator(".taxi-pad").boundingBox(),c=[box.x+box.width/2,box.y+box.height/2];
  await t.down(1,c);await t.move(1,[c[0],c[1]-50]);let s=await waitFor(page,s=>s.groundSpeed>1.5,90000);console.log("rolls",s.groundSpeed.toFixed(1),"|",await bar(page));
  await t.move(1,[c[0]+45,c[1]-10]);await page.waitForTimeout(2500);await shot(page,tag+"-4-steer");s=await st(page);console.log("steer",s.hand,s.noseWheel.toFixed(2),"|",await bar(page));console.log(JSON.stringify(await covered(page)));
  await t.move(1,[c[0]-30,c[1]]);await page.waitForTimeout(2500);console.log("left |",await bar(page));
  // second finger: brake key while the pad is still held
  const b=await page.locator(".taxi-brake").boundingBox();await t.down(2,[b.x+b.width/2,b.y+b.height/2]);await page.waitForTimeout(500);s=await st(page);console.log("two fingers",s.hand);await shot(page,tag+"-5-brake");await t.up(2);await page.waitForTimeout(200);console.log("brake let go",(await st(page)).hand);
  await t.up(1);await page.waitForTimeout(200);console.log("all let go",(await st(page)).hand,"|",await bar(page));
  await tapKey(page,"交給自動");await page.waitForTimeout(700);console.log("given",JSON.stringify(await st(page)),"|",await bar(page),"| toast",await page.locator("#targetInfo").innerText().catch(()=>""));await shot(page,tag+"-6-given");
  await page.waitForTimeout(6000);console.log("auto |",await bar(page));
  await tapKey(page,"自己滑");await page.waitForTimeout(500);console.log("again |",await bar(page));await shot(page,tag+"-7-again");
  await t.down(1,c);await page.waitForTimeout(300);console.log("touched",(await st(page)).driver,"|",await bar(page));await t.up(1);
  console.log("errors",page.errs);
}finally{await browser.close();}
