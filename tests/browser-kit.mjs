// SPDX-License-Identifier: GPL-2.0-only
// Shared by the browser tests: starting Chromium, waiting for the cockpit, opening panels and projecting controls.
// SMOKE_FRAME_MS=250 lets every picture take at least that long, as on a busy machine: a test must not depend on fast ones.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import {TRANSITION_MS} from "../src/views.mjs";
import {tabPlaces} from "../src/tablet-kit-logic.mjs";
import {PAGES} from "../src/tablet-logic.mjs";
export const browser=await chromium.launch({
  channel:process.env.SMOKE_CHANNEL??"chrome",headless:true,
  args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]
});
export const errors=[];
const FRAME_MS=Number(process.env.SMOKE_FRAME_MS||0);
export const url=process.env.SMOKE_URL || "http://127.0.0.1:8000/";
export const phase=page=>page.locator("#loadStatus").getAttribute("data-phase");
export const text=(page,id)=>page.locator("#"+id).textContent();
/** In the panel: one position name of a control, or without a position the control itself. */
export const controlIn=(id,position)=>`[data-control="${id}"]`+(position===undefined?":not([data-position])":`[data-position="${position}"]`);
export const stateOf=(page,id)=>page.locator(controlIn(id)+" small").textContent();
/** What the bar of the selected control says, see src/grip-panel.mjs. */
export const gripNote=page=>page.locator(".grip-bar p").textContent();
export const press=(page,selector)=>page.locator(selector).click();
/** The middle of a page's tab on a tablet, in the pixels of its page. */
export const tabOf=id=>{const {x,w}=tabPlaces(PAGES)[PAGES.findIndex(p=>p.id===id)];return [x+w/2,55];};
export const LAYOUTS={
  desktop:{viewport:{width:1280,height:800}},
  phone:{viewport:{width:393,height:851},isMobile:true,hasTouch:true},
  landscape:{viewport:{width:915,height:412},isMobile:true,hasTouch:true}
};
/** The layouts a test runs in: SMOKE_LAYOUT=desktop|phone|landscape, or `usual`. */
export const wantedLayouts=(usual=["desktop","phone"])=>process.env.SMOKE_LAYOUT?[process.env.SMOKE_LAYOUT]:usual;
/** For a page without the 3D picture: three.js cannot be completed, see src/library-hosts.mjs. */
export const withoutPicture=page=>page.route(/^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com)\//,route=>route.abort());
/**
 * Opens the page and enters the cockpit, at the cheapest quality level unless told otherwise. rest: the tools beside the
 * picture are put away after a while, as for a new visitor; browser-touch.mjs tests that. Elsewhere they stay, so that no
 * test depends on how long it takes to reach a button.
 */
export async function enter(options,{coach=false,tier="low",rest=false,routes}={}){
  const page=await open(options);
  await page.addInitScript(chosen=>localStorage.setItem("a320-settings-v1",JSON.stringify(chosen)),{tier,coach,toolsRest:rest});
  // Lets skip() move the clock of the page, so that nobody waits a minute for an engine.
  await page.addInitScript(()=>{let ahead=0;const real=performance.now.bind(performance);performance.now=()=>real()+ahead;globalThis.skipSeconds=s=>{ahead+=s*1000;};});
  await routes?.(page);
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});
  await page.locator("#enterButton").click();
  return page;
}
/** Into the cockpit from the cold aircraft. With a flight to go on with, the first press only asks; one that comes at once after it is taken for a double tap. */
export async function enterCold(page){
  await page.waitForFunction(()=>document.querySelector("#panelHint").textContent,null,{timeout:90000});
  const asks=await page.locator("#resumeButton").isVisible();await press(page,"#enterButton");
  if(asks){await page.waitForFunction(()=>/放棄上次的飛行/.test(document.querySelector("#resumeWhen").textContent));await page.waitForTimeout(500);await press(page,"#enterButton");}
}
/** For a page that opens as for a new visitor: only that the tools beside the picture stay, see enter(). */
export const keepTools=page=>page.addInitScript(()=>{if(!localStorage.getItem("a320-settings-v1"))localStorage.setItem("a320-settings-v1",JSON.stringify({toolsRest:false}));});
/**
 * Lets this many seconds pass in the simulator, whose clock ticks four times a second. The page itself waits for the next
 * ticks: on a busy machine they come late, and a wait out here would be over before them.
 */
export async function skip(page,seconds){
  await page.evaluate(s=>{globalThis.skipSeconds(s);return new Promise(done=>setTimeout(done,600));},seconds);
}
export async function open(options){
  const page=await browser.newPage({deviceScaleFactor:1,...options});
  if(FRAME_MS)await page.addInitScript(ms=>{
    const real=requestAnimationFrame.bind(globalThis);let last=0;
    globalThis.requestAnimationFrame=run=>real(function next(now){if(now!==last&&now-last<ms){real(next);return;}last=now;run(now);});
  },FRAME_MS);
  // Phones promise 16 pictures for one material, software drawing has 32: with 16, three.js says so when one wants more.
  await page.addInitScript(()=>{const gl=WebGL2RenderingContext.prototype,real=gl.getParameter;gl.getParameter=function(id){return id===gl.MAX_TEXTURE_IMAGE_UNITS?16:real.call(this,id);};});
  const label=options.viewport.width+"x"+options.viewport.height;
  page.on("pageerror",error=>errors.push(label+": "+error.message));
  // Rejected shaders and optional parts that failed show up only here; the page itself carries on without them.
  page.on("console",m=>{if(/THREE\.WebGL(Program|Textures)|GL_INVALID|\[materials\]|\[viewer\] |載入失敗|無法使用/.test(m.text()))errors.push(label+": "+m.text().slice(0,300));});
  page.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("favicon.ico"))errors.push(label+": "+r.status()+" "+r.url());});
  return page;
}
/** Everything that was still on its way has arrived: the airport and the sharp pictures come after the cockpit can be used. */
export const settled=page=>page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:60000});
/** Counts what the page draws, in drawCalls. */
export const countDraws=page=>page.addInitScript(()=>{
  globalThis.drawCalls=0;const p=WebGL2RenderingContext.prototype;
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const real=p[name];p[name]=function(...a){globalThis.drawCalls++;return real.apply(this,a);};}
});
/**
 * Waits with reduced motion until nothing has been drawn for three seconds, half a minute at most. After a change of the
 * weather the sky fades, on a slow machine for longer than any fixed wait. Before that the airport must have arrived: each
 * part of it is drawn when it comes, on a slow machine many seconds after the one before. What keeps drawing fails the check that follows.
 * A second only counts when the page had its turn to draw twice: a busy computer can hold back a picture that is due for longer than three.
 */
export async function comesToRest(page){
  await page.emulateMedia({reducedMotion:"reduce"});await settled(page);
  let before=-1;for(let i=0,quiet=0;i<30&&quiet<3;i++){const now=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(drawCalls)))));quiet=now===before?quiet+1:0;before=now;await page.waitForTimeout(1000);}
}
export async function expectReady(page){
  await page.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
  const p=await phase(page),message=await text(page,"loadMessage");
  console.log("GLB viewer:",p,message);
  assert.equal(p,"ready",message);
  assert.ok((await page.locator("#world").evaluate(el=>el.width))>0,"3D canvas buffer missing");
}
export async function sheet(page,name){
  const button=page.locator(`.dock [data-sheet="${name}"]`);
  if(await button.getAttribute("aria-expanded")!=="true"){
    if(await button.isVisible())await button.click();
    else{await page.locator("#moreButton").click();await risen(page,"more");await page.locator(`.tiles [data-sheet="${name}"]`).click();} // on a phone
  }
  await risen(page,name);
}
/**
 * The panel is open and has come to rest. Its first pictures show it 24 pixels lower, and on a busy machine it stands still
 * there for a while. If it moves between the touch and the click, the click goes to whatever holds both places, and
 * nothing happens. So a test presses what is in the panel only afterwards.
 */
export const risen=(page,name)=>page.waitForFunction(name=>document.querySelector(`.dock [data-sheet="${name}"]`).getAttribute("aria-expanded")==="true"
  &&!document.querySelector("#sidePanel").getAnimations().length,name,{timeout:20000});
/** Does what a button beside the picture does, "hideButton" or "fullscreenButton"; on a phone it is behind 更多. */
export async function pressTool(page,id){
  if(await page.locator("#"+id).isVisible()){await page.locator("#"+id).click();return;}
  if(await page.locator("#moreButton").getAttribute("aria-expanded")==="true")await page.locator("#sheetClose").click();
  await page.locator("#moreButton").click();await risen(page,"more");await page.locator(`[data-press="${id}"]`).click();
}
/** Folds the strip of the guide; on a phone the button for it is on the page with all steps. */
export async function foldGuide(page){
  if(await page.locator("#coachFold").isVisible()){await page.locator("#coachFold").click();return;}
  await system(page,"guide");await page.locator('[data-press="coachFold"]').click();await page.locator("#sheetClose").click();
}
export async function system(page,tab){await sheet(page,"systems");await press(page,`[data-tab="${tab}"]`);}
/**
 * The picture is where it was going, and a press operates again instead of stopping it. The page moves things by the time
 * of its own pictures, beginning with the next one, and some of them a tenth of a second a picture at most: on a slow
 * machine that takes longer than any fixed time. ms: how long the movement lasts with fast pictures.
 */
export const arrived=(page,ms=TRANSITION_MS+100)=>page.evaluate(ms=>new Promise(done=>{
  let count=0,last=0,gone=0;
  requestAnimationFrame(function look(now){
    if(++count>3)gone+=Math.min(100,now-last); // the page may leave out every other picture
    last=now;if(count>5&&gone>ms)done();else requestAnimationFrame(look);
  });
}),ms);
export async function view(page,id){
  await sheet(page,"views");await press(page,`[data-view="${id}"]`);
  assert.equal(await page.locator("#sidePanel").isVisible(),false,"choosing a view must reveal the cockpit");
  await arrived(page);
}
/** Where a point of the flight deck lies on the page right after an inside view has been chosen. */
export const deckPoint=(page,id,point)=>page.evaluate(async({id,point})=>{
  const THREE=await import("three"),{writePose}=await import(new URL("./src/views.mjs",document.baseURI).href);
  const rect=document.querySelector("#world").getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
  const pose=writePose([],id,rect.width/rect.height),camera=new THREE.PerspectiveCamera(pose[6],rect.width/rect.height,.015,150);
  camera.position.set(...pose.slice(0,3));camera.lookAt(...pose.slice(3,6));camera.updateMatrixWorld(true);
  const at=new THREE.Vector3(...point).project(camera);
  const x=rect.left+(at.x+1)*rect.width/2-(side?dock.width/2:0),y=rect.top+(1-at.y)*rect.height/2-(side?0:dock.height/2);
  return {x,y,hit:document.elementFromPoint(x,y)?.id};
},{id,point});
/** One part of a page that has several, chosen by the switch in the head of the panel. */
export async function part(page,name,which){await sheet(page,name);await press(page,`[data-show-part="${which}"]`);}
/** Touches as a phone sends them: the browser itself decides what scrolls, what is enlarged and what is a tap. */
export async function fingers(page){
  const cdp=await page.context().newCDPSession(page),STEP_MS=16;
  const send=(type,...points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))});
  let last=[0,0];
  const touch={
    async down(at){last=at;await send("touchStart",at);},
    async move(to,steps=10){
      const from=last;
      for(let i=1;i<=steps;i++){last=from.map((v,k)=>v+(to[k]-v)*i/steps);await send("touchMove",last);await page.waitForTimeout(STEP_MS);}
    },
    up:()=>send("touchEnd"),
    /** hold: the finger rests before it is lifted, so that the page does not glide on. */
    async drag(from,to,{hold=0}={}){await touch.down(from);await touch.move(to);await page.waitForTimeout(hold);await touch.up();await page.waitForTimeout(60);},
    /** Two fingers side by side, their distance going from `near` to `far` pixels. */
    async pinch([x,y],near,far){
      const at=d=>[[x-d/2,y],[x+d/2,y]];
      await send("touchStart",...at(near));
      for(let i=1;i<=12;i++){await send("touchMove",...at(near+(far-near)*i/12));await page.waitForTimeout(STEP_MS);}
      await send("touchEnd");await page.waitForTimeout(300);
    }
  };
  return touch;
}
/** Where a point of the aircraft lies on the page right after an outside view has been chosen. */
export const outsidePoint=(page,view,point)=>page.evaluate(async ({view,point})=>{
  const load=name=>import(new URL("./src/"+name,document.baseURI).href),THREE=await import("three");
  const {outsideViews}=await load("views-outside.mjs"),{fitPose}=await load("outside-logic.mjs");
  const rect=document.querySelector("#world").getBoundingClientRect(),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
  const pose=fitPose(outsideViews[view],rect.width/rect.height,[]),camera=new THREE.PerspectiveCamera(pose[6],rect.width/rect.height,.1,500);
  camera.position.set(...pose.slice(0,3));camera.lookAt(...pose.slice(3,6));camera.updateMatrixWorld(true);
  const at=new THREE.Vector3(...point).project(camera);
  return [rect.left+(at.x+1)*rect.width/2-(side?dock.width/2:0),rect.top+(1-at.y)*rect.height/2-(side?0:dock.height/2)];
},{view,point});
// Projects the middle of a control, turned to its position in `angle` degrees, with the same camera the page uses, including the shift for the space the dock covers.
export async function modelPoint(page,view,id,angle=0){
  return await page.evaluate(async ({view,id,angle})=>{
    const THREE=await import("three");
    const {views}=await import(new URL("./src/views.mjs",document.baseURI).href);
    const manifest=await (await fetch("./public/assets/a320/cockpit-manifest.json")).json();
    const entry=manifest.parts.find(p=>p.name===id);
    if(!entry)throw Error("missing control "+id);
    const v=views[view],rect=document.querySelector("#world").getBoundingClientRect();
    const dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
    const camera=new THREE.PerspectiveCamera(v.f,rect.width/rect.height,.015,150);
    camera.position.set(...v.p);camera.lookAt(...v.t);camera.updateMatrixWorld(true);
    const center=new THREE.Vector3(...entry.min.map((x,i)=>(x+entry.max[i])/2));
    const axis=(await (await fetch("./public/assets/a320/cockpit.opt.json")).json()).axes[id];
    if(angle){const pivot=new THREE.Vector3(...axis.pivot);center.sub(pivot).applyAxisAngle(new THREE.Vector3(...axis.direction),angle*Math.PI/180).add(pivot);}
    center.project(camera);
    const x=rect.left+(center.x+1)*rect.width/2-(side?dock.width/2:0),y=rect.top+(1-center.y)*rect.height/2-(side?0:dock.height/2);
    return {x,y,hit:document.elementFromPoint(x,y)?.id};
  },{view,id,angle});
}
/**
 * Where the selected control is, after a tap on it in its view: the head has turned if the bar would cover it.
 * selectedIn: the state at that tap, if the control has moved since. from: the pose before, if the view was not chosen
 * afresh but the page has got another size. Returns the pose, and the middle of its ring on the page and {right, down}: how far a finger goes for one step more.
 */
export const gripPoint=(page,view,id,state,selectedIn=state,from=null)=>page.evaluate(async ({view,id,state,selectedIn,from})=>{
  const load=name=>import(new URL("./src/"+name,document.baseURI).href);
  const {createPlaces}=await load("aim-logic.mjs"),{slideAxis}=await load("grip-logic.mjs"),{controlById}=await load("controls.mjs"),{views,writePose,POSE_SIZE}=await load("views.mjs");
  const places=createPlaces(await (await fetch("./public/assets/a320/cockpit.opt.json")).json()),size={width:innerWidth,height:innerHeight};
  const dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width,pose=writePose(new Float64Array(POSE_SIZE),view,innerWidth/innerHeight);
  if(from)pose.set(from.slice(0,7));
  if(side)pose[7]=Math.round(innerWidth-dock.left)/2;else pose[8]=Math.round(innerHeight-dock.top)/2;
  const [bar,coach,depart]=[".grip-bar","#coach","#departBar"].map(s=>document.querySelector(s)?.getBoundingClientRect()),strip=coach.height||!depart?coach:depart,now=places.clear(id,selectedIn,strip.height?[bar,strip]:bar,pose,size)||pose;
  const ring=places.ring(id,state,now,size),axis=slideAxis(controlById(id).grip,places.travel(id,state,now,size),1,0);
  const clear=ring.x+ring.radius<=bar.left||ring.x-ring.radius>=bar.right||ring.y+ring.radius<=bar.top||ring.y-ring.radius>=bar.bottom;
  return {x:ring.x,y:ring.y,radius:ring.radius,clear,pose:[...now],step:{right:axis.x*axis.pixels,down:axis.y*axis.pixels},hit:document.elementFromPoint(ring.x,ring.y)?.id};
},{view,id,state,selectedIn,from});
/** Every control that works and can be reached in a view right after it was chosen: {id, x, y, crowded}, on the page. */
export const reachable=(page,view,state)=>page.evaluate(async ({view,state})=>{
  const load=name=>import(new URL("./src/"+name,document.baseURI).href);
  const {createPlaces,project}=await load("aim-logic.mjs"),{views,writePose,POSE_SIZE}=await load("views.mjs");
  const places=globalThis.testPlaces??=createPlaces(await (await fetch("./public/assets/a320/cockpit.opt.json")).json());
  const dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width,pose=writePose(new Float64Array(POSE_SIZE),view,innerWidth/innerHeight);
  if(side)pose[7]=Math.round(innerWidth-dock.left)/2;else pose[8]=Math.round(innerHeight-dock.top)/2;
  const size={width:innerWidth,height:innerHeight};
  return places.operable.map(id=>({id,...project(pose,places.centre(id,state),size)})).filter(({x,y,depth})=>depth>0&&document.elementFromPoint(x,y)?.id==="world")
    .map(({id,x,y})=>({id,x,y,crowded:!!places.closer(id,state,pose,size,x,y)}));
},{view,state});
/** Drags a finger or the mouse through the points, resting for `rest` milliseconds before it moves. */
export async function drag(page,touch,points,rest=0){
  const [first,...others]=points;
  if(!touch){
    await page.mouse.move(first.x,first.y);await page.mouse.down();if(rest)await page.waitForTimeout(rest);
    for(const p of others)await page.mouse.move(p.x,p.y);
    await page.mouse.up();return;
  }
  const session=await page.context().newCDPSession(page),send=(type,p)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
  await send("touchStart",first);if(rest)await page.waitForTimeout(rest);
  for(const p of others)await send("touchMove",p);
  await send("touchEnd");await session.detach();
}
/**
 * Two taps or clicks at one place, faster than the page answers the first: as from a finger in a hurry. The browser stamps
 * them when they come, so they stay two quick ones however long the page is busy with the first.
 */
export async function tapTwice(page,touch,{x,y}){
  const session=await page.context().newCDPSession(page),down=[{x,y,id:1}];
  if(touch)await Promise.all([down,[],down,[]].map(touchPoints=>session.send("Input.dispatchTouchEvent",{type:touchPoints.length?"touchStart":"touchEnd",touchPoints})));
  else{
    await page.mouse.move(x,y);
    await Promise.all([1,1,2,2].map((clickCount,i)=>session.send("Input.dispatchMouseEvent",{type:i%2?"mouseReleased":"mousePressed",x,y,button:"left",clickCount})));
  }
  await session.detach();
}
/** Two fingers spread (or close) around a point by the factor, one beside the other. */
export async function pinch(page,{x,y},factor,from=40){
  const session=await page.context().newCDPSession(page),send=(type,apart)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:apart?[{x:x-apart,y,id:1},{x:x+apart,y,id:2}]:[]});
  await send("touchStart",from);for(let i=1;i<=8;i++)await send("touchMove",from*factor**(i/8));
  await send("touchEnd");await session.detach();
}
/** Slides the selected control by some steps, from the middle of its ring. */
export function slide(page,touch,{x,y,step},steps){
  const length=Math.hypot(step.right,step.down),ahead=(px,way)=>({x:x+step.right/length*px*way,y:y+step.down/length*px*way}),way=Math.sign(steps);
  return drag(page,touch,[{x,y},ahead(12,way),ahead(12+length*Math.abs(steps),way)]);
}
/**
 * As a user who has seen enough: ends the pause after a step, or goes on from the green countdown. Afterwards the guide
 * has led to what it asks for, or there is something to wait for.
 */
export async function goOn(page){
  await pressIfThere(page,"#coach.is-done #coachGo","跳到下一個|繼續");await pressIfThere(page,"#timeBox.leads-on #waitChip");
}
/**
 * Looks and presses in one go: the pause after a step ends by itself, and looked at first, pressed later, the same button may
 * have become the one that leaves the guide. What is there but disabled or covered is waited for, and fails as a click does.
 */
const pressIfThere=(page,selector,words="")=>page.waitForFunction(({selector,words})=>{
  const e=document.querySelector(selector);if(!e?.checkVisibility({visibilityProperty:true})||!new RegExp(words).test(e.textContent))return true;
  const b=e.getBoundingClientRect(),at=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);if(e.disabled||!e.contains(at))return false;
  e.click();return true;
},{selector,words},{timeout:30000});
/** Opens the list behind the countdown and waits in fast time for one line, the first without a name; or stops that. */
export async function hurry(page,name=""){
  await page.locator("#waitChip").click();
  await page.locator("#waitRows li",{hasText:name}).first().getByRole("button",{name:/等到完成|停止快轉/}).click();
}
/** Chooses a speed in the same list. */
export async function setSpeed(page,factor){await page.locator("#waitChip").click();await page.locator(`#timeSpeeds [data-factor="${factor}"]`).click();}
