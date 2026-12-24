import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1560,height:1180}});p.on("pageerror",e=>console.log("ERR",e.message));
await p.route("**/empty",r=>r.fulfill({contentType:"text/html",body:"<body style='margin:0;background:#333'></body>"}));await p.goto("http://127.0.0.1:8130/empty");
const err=await p.evaluate(async()=>{try{
 const [T,S]=await Promise.all([import("/src/tablet-logic.mjs"),import("/src/sim.mjs")]);const s=S.initialState();
 s.scene={timeText:"06:30",localText:"14:30"};for(const k of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])S.operate(s,k);
 S.operateTablet(s,{wake:true});
 for(const page of ["flight","weather"])for(const part of [0,1]){S.operateTablet(s,{page,title:page});S.operateTablet(s,{part,title:"p"});
  const c=document.createElement("canvas");c.width=1024;c.height=768;c.style.cssText="width:768px;margin:4px";document.body.append(c);T.paintTabletView(c.getContext("2d"),T.tabletView(s),1024);}
 return "";}catch(e){return e.stack;}});console.log(err||"ok");await p.screenshot({path:"tabpix/pages.png"});await b.close();
