// SPDX-License-Identifier: GPL-2.0-only
// Fetches the real ground in a browser: worker, transcoder, upload to the graphics card, and what happens when a file fails.
// Then draws it on the way from the stand to 3000 ft while its files arrive late, and counts the points without ground: the
// sea lies below all land and would hide a missing tile, so it is left out there.
//   SMOKE_CHANNEL=chromium SMOKE_URL=http://127.0.0.1:8000/ node tests/browser-land.mjs
import assert from "node:assert/strict";
import {chromium} from "playwright";
const url=process.env.SMOKE_URL||"http://127.0.0.1:8000/";
const errors=[];
/** A page with the scenery alone, without the cockpit. Everything that nothing covers is pure magenta. */
const setUp=async()=>{
  const load=name=>import(new URL("src/"+name,document.baseURI));
  // The part of three.js that draws, from the first source or else the second, as code.mjs does it.
  const {outsideFiles,importRenderer}=await load("library-hosts.mjs"),{fetchBytes}=await load("download.mjs");
  await Promise.all(outsideFiles().map(({url,...about})=>fetchBytes(url,about)));await importRenderer();
  const THREE=await import("three"),L=await load("environment-logic.mjs");
  const {createEnvironment}=await load("environment.mjs"),{createTextures}=await load("textures.mjs"),{createProgress}=await load("progress-logic.mjs");
  const canvas=document.createElement("canvas"),renderer=new THREE.WebGLRenderer({canvas});renderer.autoClear=false;renderer.setPixelRatio(1);renderer.setSize(320,200);renderer.setClearColor(0xff00ff);
  const camera=new THREE.PerspectiveCamera(50,1.6,1,60000),progress=createProgress(),env=createEnvironment({renderer,tier:"low",textures:createTextures({renderer,workers:1}),progress});
  /** metres along runway 10 from its threshold and above the apron; down: degrees */
  const look=(along,height,bearing,down)=>{
    const [e,n]=L.runwayToEnu(along-1302.5-L.STAND.along,-L.STAND.right);camera.position.set(...L.enuToWorld(e,n,height));
    const d=L.directionFromBearing(bearing,-down),{x,y,z}=camera.position;camera.lookAt(x+d[0],y+d[1],z+d[2]);camera.updateMatrixWorld();
  };
  const step=dt=>{const need=env.update(dt,camera);renderer.clear();renderer.render(env.scene,camera);return need;};
  const holes=()=>{
    const gl=renderer.getContext(),all=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,all);
    let count=0;for(let k=0;k<all.length;k+=4)if(all[k]===255&&!all[k+1]&&all[k+2]===255)count++;return count;
  };
  /** Points of the picture without ground, for views that show land only: nothing else is drawn meanwhile. */
  const bare=()=>{
    const others=env.scene.children.filter(o=>o.material&&!o.name.startsWith("env:land"));for(const o of others)o.material.visible=false;
    renderer.clear();renderer.render(env.scene,camera);const count=holes();for(const o of others)o.material.visible=true;return count;
  };
  const until=async(test,what,ms=60000)=>{const end=performance.now()+ms;while(!test()){if(performance.now()>end)throw Error("waited too long for "+what);step(.05);await new Promise(r=>setTimeout(r,20));}};
  Object.assign(globalThis,{T:{THREE,env,camera,look,step,holes,bare,until,progress,renderer}});void env.load(new AbortController().signal);
};
async function drawing(){
  const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));
  // Without a store of the browser the page keeps its copies, and the ground restores itself. With one, viewer.mjs builds everything anew: browser-lean.mjs.
  await page.addInitScript(()=>Object.defineProperty(globalThis,"caches",{value:undefined}));
  page.on("console",m=>{if(/THREE\.WebGL(Program|Textures)|GL_INVALID/.test(m.text()))errors.push(m.text().slice(0,300));});
  let list=true,asked=0,late=0;
  await page.route("**/taiwan/index.json",route=>list?route.fulfill({status:404,body:""}):route.continue());
  await page.route("**/*.land",async route=>{asked++;if(late++%3)await new Promise(r=>setTimeout(r,900));await route.continue();});
  await page.goto(url,{waitUntil:"domcontentloaded"});await page.evaluate(setUp);
  // Without the list of the ground the pictures of the horizon step in; it is said, and can be tried again.
  const without=await page.evaluate(async()=>{
    T.look(1362,8,60,0);await T.until(()=>T.progress.get("horizon")?.state==="failed"&&T.env.scene.getObjectByName("env:panorama-left"),"the pictures of the horizon");
    return {state:T.env.ground.state,reason:T.progress.get("horizon").reason,city:T.env.scene.getObjectByName("env:city-left")?.visible};
  });
  console.log(without);assert.equal(without.state,"failed");assert.match(without.reason,/404/);assert.notEqual(without.city,true,"the city is drawn twice");
  list=false;
  const flight=await page.evaluate(async()=>{
    T.progress.get("horizon").retry();await T.until(()=>T.env.ground.tiles>0,"the first ground");
    const names=()=>T.env.scene.children.filter(o=>o.visible).map(o=>o.name),result={bare:[],triangles:0,tiles:0,early:T.env.ground.wanted,memory:0,both:names().some(n=>/panorama/.test(n)),looks:0};
    // 90 m/s in steps of a tenth of a second, faster than the files arrive, turning the head all the time.
    for(let i=0;i<=1200;i++){
      const k=i/1200;T.look(1362+9*i,12+900*k,92+i*3.7,40);T.env.update(.1,T.camera);
      if(i%3===0){
        const {tiles,triangles,memory}=T.env.ground,n=T.bare();result.memory=Math.max(result.memory,memory);result.looks++;result.triangles=Math.max(result.triangles,triangles);result.tiles=Math.max(result.tiles,tiles);if(n)result.bare.push([i,n]);
      }
      if(i%2===0)await new Promise(r=>setTimeout(r,4));
    }
    await T.until(()=>T.env.ground.state==="ready","all ground");result.panorama=!!T.env.scene.getObjectByName("env:panorama-left");
    // Would the test notice? One tile less, and no tile at all.
    const land=T.env.scene.children.filter(o=>/env:land/.test(o.name)&&o.visible),near=land.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)[0].geometry;
    T.step(0);const tile=near.getAttribute("aTile"),x=tile.getX(0);tile.setX(0,1e6);tile.clearUpdateRanges();tile.needsUpdate=true;result.oneLess=T.bare();tile.setX(0,x);tile.needsUpdate=true;
    result.again=T.bare();for(const o of land)o.material.visible=false;result.without=T.bare();for(const o of land)o.material.visible=true;
    return {...result,ground:T.env.ground,rest:T.holes()};
  });
  console.log(flight);assert.ok(flight.without>60000&&flight.oneLess>200,"the test does not see holes");assert.equal(flight.again,0);assert.deepEqual(flight.bare,[],"holes in the ground");
  assert.ok(flight.early>0,"everything was there before the flight began");assert.equal(flight.both,false,"pictures of the horizon in front of the real hills");assert.equal(flight.panorama,false);
  assert.ok(flight.triangles<=50000,String(flight.triangles));assert.equal(flight.ground.problem,null);assert.ok(flight.ground.held<=flight.ground.layers);
  assert.ok(flight.ground.bytes<22.5e6&&flight.ground.memory<10.5e6,"memory: "+flight.ground.bytes+" and "+flight.ground.memory);
  // The sky lies behind everything, whichever way the camera looks. In these directions a corner of a box around the eye lies exactly beside the eye: with such a
  // box the sky was drawn over ground, aircraft and vehicles alike, one white sheet. The picture shows ground only: without the sky it must be the same.
  const covered=await page.evaluate(async()=>{
    await T.until(()=>T.env.sky.state,"the clouds",30000);const was=T.camera.clone();T.look(1362,9,92,30);T.step(.05);
    const result=[],{x,y,z}=T.camera.position,gl=T.renderer.getContext(),all=T.env.scene.children.filter(o=>/^env:(plain-)?sky/.test(o.name)),shown=all.map(o=>o.visible);
    const take=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    for(const name of ["env:plain-sky",all.find((o,i)=>shown[i]&&o.name!=="env:plain-sky").name])for(const [a,b,c] of [[2,-3,5],[5,-3,2],[1,-3,2],[2,-3,1],[3,-4,7],[3,-5,2]])for(const [e,s] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
      T.camera.lookAt(x+a*e,y+b,z+c*s);T.camera.updateMatrixWorld();
      for(const o of all)o.visible=o.name===name;const one=take();for(const o of all)o.visible=false;const other=take();
      let n=0;for(let i=0;i<one.length;i+=4)if(one[i]!==other[i]||one[i+2]!==other[i+2])n++;if(n)result.push([name,a*e,b,c*s,n]);
    }
    all.forEach((o,i)=>{o.visible=shown[i];});T.camera.copy(was);T.camera.updateMatrixWorld();T.step(0);return result;
  });
  console.log("covered by the sky",covered);assert.deepEqual(covered,[],"the sky lies over the ground");
  // Another picture quality keeps the ground, and a jump of the camera brings the ground of the new place while the eye stands still.
  const change=await page.evaluate(async()=>{
    const result={bare:[],shown:[]},{chooseTiles,createCatalogue}=await import(new URL("src/land-tiles-logic.mjs",document.baseURI)),{LAND_TIERS,LAYERS}=await import(new URL("src/land-mesh-logic.mjs",document.baseURI));
    const {placeStand}=await import(new URL("src/stand-logic.mjs",document.baseURI)),index=await (await fetch(new URL("public/scenery/taiwan/index.json",document.baseURI))).json(),catalogue=createCatalogue(index),spot=placeStand(index);
    for(const tier of ["medium","high","low"]){
      T.env.setTier(tier);
      for(let i=0;i<400;i++){T.env.update(1/60,T.camera);const n=T.bare();if(n||!T.env.ground.tiles)result.bare.push([tier,i,n]);if(i>3&&T.env.ground.settled)break;await new Promise(r=>setTimeout(r,4));}
    }
    // There and back as well: then the graphics card is full of the ground of the other place.
    for(const [along,height] of [[1362,9],[13000,914],[1362,9],[13000,914],[6500,300]]){
      T.look(along,height,92,30);T.env.update(.05,T.camera);const settled=T.env.ground.settled;await T.until(()=>T.env.ground.settled,"the ground after a jump");
      const {x,y,z}=T.camera.position,eye={x:spot.x+x*spot.east[0]+z*spot.east[1],y:spot.y+x*spot.east[1]-z*spot.east[0],height:y+spot.height};
      result.shown.push([settled,T.env.ground.shown,chooseTiles(catalogue,{eye,ready:()=>true,factor:LAND_TIERS.low.split,limit:LAYERS}).draw.length]);
    }
    return {...result,ground:T.env.ground};
  });
  console.log(change);assert.deepEqual(change.bare,[],"the ground vanished with another picture quality");
  for(const [settled,shown,due] of change.shown){assert.equal(settled,false,"done before it looked");assert.ok(Math.abs(shown-due)<=6,`${shown} tiles in the picture instead of ${due}`);}
  // The motorway stays in the picture wherever the aircraft goes: from the taxiway, from the runway and after take-off.
  const motorway=await page.evaluate(async()=>{
    await T.until(()=>T.env.scene.getObjectByName("env:airport4"),"the motorway");
    const part=T.env.scene.getObjectByName("env:airport4"),gl=T.renderer.getContext(),result=[];
    const look=()=>{T.step(0);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    for(const [name,along,height,bearing,down] of [["stand",1362,9,2,0],["runway",300,5,20,0],["300 ft",2300,91,30,8],["1000 ft",3000,305,80,16],["below",3900,120,92,12]]){
      T.look(along,height,bearing,down);await T.until(()=>T.env.ground.settled,"the ground, "+name);
      const shown=look(),drawn=part.visible;part.visible=false;const without=look();part.visible=drawn;let changed=0;
      for(let i=0;i<shown.length;i+=4)if(Math.abs(shown[i]-without[i])+Math.abs(shown[i+1]-without[i+1])+Math.abs(shown[i+2]-without[i+2])>12)changed++;
      result.push([name,drawn,changed]);
    }
    return result;
  });
  console.log(motorway);for(const [name,drawn,changed] of motorway)assert.ok(drawn&&changed>150,`the motorway is not to be seen, ${name}: ${changed} points`);
  // What the scenery leaves out because this camera cannot see it is missing nowhere: the same picture as with everything drawn.
  const left=await page.evaluate(()=>{
    const gl=T.renderer.getContext(),named=name=>T.env.scene.getObjectByName("env:"+name),result=[];
    const parts=["airport","airport-2","airport4","plane","plane-2","movers","ground","ground-2","sea"].map(name=>named(name));
    const take=()=>{T.renderer.info.reset();T.renderer.clear();T.renderer.render(T.env.scene,T.camera);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    T.renderer.info.autoReset=false;
    const compare=(low,spoil)=>{
      const some=take(),triangles=T.renderer.info.render.triangles,before=parts.map(o=>[o.visible,o.geometry.drawRange.start,o.geometry.drawRange.count]);
      if(spoil)named("airport").visible=named("airport-2").visible=false;
      const short=spoil?take():some;
      parts.forEach(o=>{o.visible=!/-2$/.test(o.name)&&(low||o.name!=="env:ground");o.geometry.setDrawRange(0,Infinity);});named("airport4").visible=false; // the first one of each now draws all; high up the real ground replaces the apron
      const all=take(),whole=T.renderer.info.render.triangles;
      parts.forEach((o,i)=>{o.visible=before[i][0];o.geometry.setDrawRange(before[i][1],before[i][2]);});
      let other=0;for(let i=0;i<all.length;i+=4)if(Math.abs(short[i]-all[i])+Math.abs(short[i+1]-all[i+1])+Math.abs(short[i+2]-all[i+2])>24)other++;
      return [other,triangles,whole];
    };
    for(const weather of ["clear","rain"]){
      T.env.setWeather(weather);
      for(let i=0;i<40;i++){
        const [along,height]=i<20?[1362,1+i%4*4]:[1362-40*(i-30)*(i%3),i%2?6+i:80+5*i];
        T.look(along,height,i*47,i%5*9-9);T.step(.1);result.push([weather,i,...compare(height<50,false)]);
      }
    }
    T.env.setWeather("clear");T.look(1362,8,182,0);T.step(.1);
    return {result,spoilt:compare(true,true)[0]};
  });
  const saved=1-left.result.reduce((sum,r)=>sum+r[3],0)/left.result.reduce((sum,r)=>sum+r[4],0);
  console.log("left out",Math.round(saved*100)+" %, other points at most",Math.max(...left.result.map(r=>r[2])),"without the airport",left.spoilt);
  assert.ok(left.spoilt>500&&saved>.1,"the test does not see what is missing");
  for(const [weather,i,other] of left.result)assert.ok(other<=20,`${other} points are missing or different, view ${i}, ${weather}`);
  // The graphics context is lost and comes back: the ground as well, from memory.
  const before=asked,again=await page.evaluate(async()=>{
    const gl=T.renderer.getContext(),early=gl.getError(),look=()=>{T.step(0);T.bare();const a=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    T.look(6500,150,20,8);await T.until(()=>T.env.ground.settled,"the ground near the hills");const picture=look();
    const lost=T.renderer.getContext().getExtension("WEBGL_lose_context");lost.loseContext();await new Promise(r=>setTimeout(r,300));lost.restoreContext();
    await new Promise(r=>setTimeout(r,300));await T.until(()=>T.env.ground.settled,"the ground after a lost context");T.step(0);
    const holes=T.holes(),now=look();let other=0;for(let i=0;i<now.length;i+=4)if(Math.abs(now[i+1]-picture[i+1])>12)other++;
    return {holes,held:T.env.ground.held,early,error:gl.getError(),other:other/now.length*4};
  });
  console.log(again);assert.equal(again.holes,0);assert.ok(again.held>20);assert.deepEqual([again.early,again.error],[0,0]);assert.ok(again.other<.03,"another picture after a lost context: "+again.other);assert.equal(asked,before,"fetched again");
  // The lines of the apron lie in one plane with the picture of the ground. Seen at a flat angle some of their points were lost to it, and a line some way off became dashes.
  // What stands on a line covers it, but for the lowest row of its points: a low black block, like a chock.
  const painted=await page.evaluate(async()=>{
    const {toScene}=await import(new URL("src/scene-frame-logic.mjs",document.baseURI)),{STAND:{groundY}}=await import(new URL("src/environment-logic.mjs",document.baseURI)),{THREE,env,camera,renderer}=T,lines=env.scene.getObjectByName("env:apron-marks"),gl=renderer.getContext(),W=960,H=540,result=[];
    const place=(u,v,h)=>{const [x,z]=toScene(u,v,[0,0]);return [x,groundY+h,z];},clear=renderer.getClearColor(new THREE.Color()).getHex(),was=camera.clone(),only=/^env:(ground|apron-marks|pavement|paint|field)/;
    const block=new THREE.Mesh(new THREE.BoxGeometry(.5,.16,.5),new THREE.MeshBasicMaterial({color:0x000000}));block.visible=false;
    renderer.setSize(W,H);renderer.setClearColor(0);camera.aspect=W/H;camera.updateProjectionMatrix();
    const take=()=>{renderer.clear();renderer.render(env.scene,camera);const a=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    const apart=(a,b,i)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    for(const [height,away,bearing] of [[1.7,60,4.7],[1.7,60,0],[1.7,60,1.6],[1.7,60,3.1],[1.7,120,2],[2.5,40,.8],[5,130,1.6],[5,250,0],[5,250,4.7],[20,100,1]]){
      camera.position.set(...place(1392+away*Math.cos(bearing),276+away*Math.sin(bearing),height));camera.lookAt(...place(1392,276,0));camera.updateMatrixWorld();T.step(.05);T.step(0);
      const others=env.scene.children.filter(o=>o.visible&&!only.test(o.name));for(const o of others)o.visible=false;
      lines.visible=false;const bare=take();lines.visible=true;lines.material.depthTest=false;const free=take();lines.material.depthTest=true;const now=take();let points=0,lost=0;
      for(let i=0;i<bare.length;i+=4)if(apart(free,bare,i)>6){points++;if(apart(now,bare,i)<3)lost++;}
      for(const o of others)o.visible=true;result.push({height,away,bearing,points,lost});
    }
    // The blocks stand on points of the lines, found in the lines themselves.
    env.scene.add(block);const at=lines.geometry.getAttribute("position"),through=[];
    for(const [height,away] of [[1.7,8],[1.7,25],[5,12],[5,60],[12,25]])for(let k=0;k<6;k++){
      const n=Math.floor((k+.5)/6*at.count),x=at.getX(n),z=at.getY(n),turn=k*1.1;block.position.set(x,groundY+.08,z);
      camera.position.set(x+away*Math.cos(turn),groundY+height,z+away*Math.sin(turn));camera.lookAt(x,groundY,z);camera.updateMatrixWorld();T.step(.05);T.step(0);
      const others=env.scene.children.filter(o=>o.visible&&o!==block&&!only.test(o.name));for(const o of others)o.visible=false;
      lines.visible=false;const bare=take();block.visible=true;const covered=take();lines.visible=true;const now=take();block.visible=false;const line=take();
      let points=0,shown=0,behind=0;const on=i=>apart(covered,bare,i)>6;
      for(let i=W*4;i<bare.length;i+=4)if(on(i)){points++;if(apart(line,bare,i)>6)behind++;if(on(i-W*4)&&apart(now,covered,i)>3)shown++;} // the first row that is read is the lowest one
      for(const o of others)o.visible=true;through.push({height,away,points,behind,shown});
    }
    env.scene.remove(block);block.geometry.dispose();block.material.dispose();renderer.setSize(320,200);renderer.setClearColor(clear);camera.copy(was);camera.updateMatrixWorld();T.step(0);return {result,through};
  });
  console.log("lines of the apron",painted);
  for(const {height,away,points,lost} of painted.result){assert.ok(points>50,"no lines to be seen");assert.equal(lost,0,`${lost} of ${points} points of the lines are lost to the ground, ${height} m high, ${away} m away`);}
  assert.ok(painted.through.reduce((sum,t)=>sum+t.behind,0)>300,"no line behind the blocks");
  for(const {height,away,points,shown} of painted.through)assert.equal(shown,0,`a line shows through what stands on it: ${shown} of ${points} points, ${height} m high, ${away} m away`);
  // The sea lies below all land. At the airport the land is written into the depth buffer lower than it is, so that the pavement covers it: seen from
  // 2000 ft it then lay behind the sea, and the airport was a pale blue rectangle; the air behind the engines showed the sea as well. These views show land only: without the sea they must be the same.
  const flooded=await page.evaluate(async()=>{
    const {createPavement}=await import(new URL("src/pavement.mjs",document.baseURI));await T.env.pave({createPavement});
    const sea=T.env.scene.getObjectByName("env:sea"),gl=T.renderer.getContext(),result=[];
    const take=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    // The range of the camera of the world, a short one like that of the aircraft, and one that begins farther away.
    for(const [near,far] of [[1,60000],[.1,2000],[15,60000]])for(const [along,height,bearing,down] of [[1362,12,272,30],[1000,150,92,35],[1000,610,92,60],[6000,610,272,32],[9000,914,272,32],[9000,610,182,32]]){
      if(height<near)continue;
      T.camera.near=1;T.camera.far=60000;T.camera.updateProjectionMatrix();T.look(along,height,bearing,down);T.step(.05);await T.until(()=>T.env.ground.settled,"the ground from above");T.step(0);T.camera.near=near;T.camera.far=far;T.camera.updateProjectionMatrix(); // which tiles: chosen for the usual range
      const shown=sea.visible;sea.visible=true;const one=take();sea.visible=false;const other=take();sea.visible=shown;
      let n=0;for(let i=0;i<one.length;i+=4)if(one[i]!==other[i]||one[i+1]!==other[i+1]||one[i+2]!==other[i+2])n++;result.push([near,along,height,n]);
    }
    T.camera.near=1;T.camera.far=60000;T.camera.updateProjectionMatrix();return result;
  });
  console.log("covered by the sea",flooded);for(const [near,along,height,points] of flooded)assert.equal(points,0,`the sea lies over the land, ${height} m above ${along}, near ${near}`);
  // Where the grass beside the pavement ends, the land goes on, and no line may show it. There the pavement is taken away and the same points are looked at again: what
  // comes to light half a metre lower is the land. Only the outermost points of the strip count; farther in it is worn, and is meant to look different.
  const joins=await page.evaluate(async()=>{
    const {toScene}=await import(new URL("src/scene-frame-logic.mjs",document.baseURI)),{STAND}=await import(new URL("src/environment-logic.mjs",document.baseURI));
    const gl=T.renderer.getContext(),mine=o=>/^env:pavement/.test(o.name),result=[],clear=T.renderer.getClearColor(new T.THREE.Color()).clone();T.renderer.setClearColor(0xff00ff);
    const take=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    /** The same picture with only these things in it. */
    const only=keep=>{const off=T.env.scene.children.filter(o=>o.visible&&!keep(o));for(const o of off)o.visible=false;const a=take();for(const o of off)o.visible=true;return a;};
    for(const [tier,time,weather] of [["medium",11,"clear"],["medium",11,"rain"],["medium",22,"clear"],["low",11,"clear"],["medium",11,"fog"],["medium",22,"rain"],["high",22,"fog"]]){
      T.env.setTier(tier);T.env.setTime(time);T.env.setWeather(weather);
      for(const [along,right,height] of [[800,34,12],[800,34,45],[1230,150,30]]){
        const [x,z]=toScene(along,right,[0,0]);T.camera.position.set(x,STAND.groundY+height,z);T.camera.lookAt(x+.01,STAND.groundY,z);T.camera.updateMatrixWorld();
        for(let i=0;i<30;i++)T.step(.5);await T.until(()=>T.env.ground.settled,"the ground beside the pavement");T.step(0);
        const strip=only(mine),land=only(o=>/^env:land/.test(o.name)),paved=k=>!(strip[k]===255&&!strip[k+1]&&strip[k+2]===255);let points=0,most=0;const part=[0,0,0,0];
        const reach=Math.max(1,Math.round(.35/(2*height*Math.tan(25*Math.PI/180)/200)));
        for(let r=reach;r<200-reach;r++)for(let c=reach;c<320-reach;c++){
          const k=4*(r*320+c);if(!paved(k)||paved(k-4*reach)&&paved(k+4*reach)&&paved(k-1280*reach)&&paved(k+1280*reach))continue;
          // Blades stand up and hide different ones half a metre lower. A line is what remains in the mean of some two hundred neighbours.
          for(let i=0;i<3;i++)part[i]+=strip[k+i]-land[k+i];points++;if(++part[3]===200){most=Math.max(most,...part.slice(0,3).map(d=>Math.abs(d)/200));part.fill(0);}
        }
        result.push({tier,time,weather,along,height,points,most:+most.toFixed(2)});
      }
    }
    T.renderer.setClearColor(clear);T.env.setTier("low");T.env.setTime(11);T.env.setWeather("clear");T.step(.05);return result;
  });
  console.log("where the grass of the pavement meets the land",joins);
  for(const j of joins){assert.ok(j.points>=200,"no join to be seen");assert.ok(j.most<=3,`a line shows between the grass beside the pavement and the land, ${j.most} of 255: ${JSON.stringify(j)}`);}
  // The picture for the hot air begins some 30 m away, and ends where the camera of the world ends (haze.mjs reads both from that camera). Looking near the horizon,
  // where sea can be seen as well, it may show none where the usual picture has land. With a camera that ends at 2 km it did.
  const near=await page.evaluate(async()=>{
    const {createViewerPose}=await import(new URL("src/viewer-pose.mjs",document.baseURI)),far=T.camera.clone(),motion={u:0,v:0,height:0,heading:92,pitch:0,roll:0,phase:"parked"};
    const pose=createViewerPose({far,canvas:{height:200},getState:()=>({motion}),runner:null});pose.look(false);
    const world=[pose.camera.near,pose.camera.far],sea=T.env.scene.getObjectByName("env:sea"),gl=T.renderer.getContext(),result=[];
    const take=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);const a=new Uint8Array(320*200*4);gl.readPixels(0,0,320,200,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
    const range=(from,to)=>{T.camera.near=from;T.camera.far=to;T.camera.updateProjectionMatrix();},shows=()=>{sea.visible=true;const one=take();sea.visible=false;const other=take();return one.map((v,i)=>+(v!==other[i]));};
    for(const [along,height,bearing,down] of [[1000,305,92,4],[1000,305,182,2],[6000,610,272,5],[9000,914,182,8]]){
      range(1,60000);T.look(along,height,bearing,down);T.step(.05);await T.until(()=>T.env.ground.settled,"the ground near the horizon");T.step(0);const was=sea.visible,usual=shows(),row=[along,height,bearing];
      for(const end of [world[1],2000]){range(30,end);const now=shows();let n=0;for(let i=0;i<now.length;i+=4)if((now[i]||now[i+1]||now[i+2])&&!(usual[i]||usual[i+1]||usual[i+2]))n++;row.push(n);}
      sea.visible=was;result.push(row);
    }
    range(1,60000);return {world,result};
  });
  console.log("sea over the land near the horizon, usual range and one of 2 km",near);assert.deepEqual(near.world,[1,60000],"the camera of the world does not know its range");
  assert.ok(near.result.some(r=>r[4]>300),"the test does not see it");for(const [along,height,bearing,points] of near.result)assert.ok(points<=20,`the sea lies over the land, ${height} m above ${along} towards ${bearing}: ${points} points`);
  await page.evaluate(()=>T.env.dispose());await page.close();
}
/** The coarsest file comes last and another one fails: the hills are drawn, not the pictures of them, and the failure is told. */
async function lateHills(){
  const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));let broken=true;
  await page.route("**/taiwan/base.*.land",async route=>{await new Promise(r=>setTimeout(r,3000));await route.continue();});
  await page.route("**/taiwan/middle-1-9-3.*.land",route=>broken?route.fulfill({status:404,body:""}):route.continue());
  await page.goto(url,{waitUntil:"domcontentloaded"});await page.evaluate(setUp);
  const late=await page.evaluate(async()=>{
    T.look(1362,8,60,0);let pictures=0;const has=()=>{if(T.env.scene.getObjectByName("env:panorama-left"))pictures++;return T.env.ground.state==="failed"&&T.env.ground.tiles>0;};
    await T.until(has,"the failure");for(let i=0;i<60;i++){T.step(.05);has();await new Promise(r=>setTimeout(r,20));}
    return {pictures,reason:T.progress.get("horizon").reason,ground:T.env.ground};
  });
  console.log(late);assert.equal(late.pictures,0,"the pictures of the horizon stand in front of the real hills");assert.match(late.reason,/404/);assert.equal(late.ground.lost,false);
  broken=false;await page.evaluate(async()=>{T.progress.get("horizon").retry();await T.until(()=>T.env.ground.state==="ready","the missing file");T.env.dispose();});await page.close();
}
/** What draws the ground needs its worker. When that does not start, or is still busy as the coarsest file fails, "try again" begins anew. */
async function noWorker(kind){
  const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));let broken=kind==="slow";
  await page.addInitScript(kind=>{
    const Real=globalThis.Worker;globalThis.landWorkers=0;
    globalThis.Worker=class extends Real{
      constructor(address,options){const ours=options?.type==="module",first=ours&&!globalThis.landWorkers;if(ours)landWorkers++;if(first&&kind==="refused")throw new Error("no worker");super(address,options);this.deaf=first;}
      postMessage(data,...rest){if(!(this.deaf&&data?.detail))super.postMessage(data,...rest);} // the first one never hears of the patterns
    };
  },kind);
  await page.route("**/taiwan/base.*.land",route=>broken?route.fulfill({status:404,body:""}):route.continue());
  await page.goto(url,{waitUntil:"domcontentloaded"});await page.evaluate(setUp);
  const first=await page.evaluate(async()=>{
    T.look(1362,8,60,0);await T.until(()=>T.progress.get("horizon")?.state==="failed"&&T.env.scene.getObjectByName("env:panorama-left"),"the failure");
    return {state:T.env.ground.state,tiles:T.env.ground.shown,reason:T.progress.get("horizon").reason,workers:landWorkers,city:!!T.env.scene.getObjectByName("env:city-left")};
  });
  broken=false;
  const then=await page.evaluate(async()=>{
    const states=[];T.progress.get("horizon").retry();
    await T.until(()=>{const s=T.env.ground.state;if(states.at(-1)!==s)states.push(s);return s!=="loading";},"the ground after another try");
    await T.until(()=>T.env.scene.getObjectByName("env:city-left"),"the city, which had made room for the pictures of the horizon");
    return {states,tiles:T.env.ground.shown,horizon:T.progress.get("horizon").state,panorama:!!T.env.scene.getObjectByName("env:panorama-left"),workers:landWorkers};
  });
  console.log(kind,first,then);assert.equal(first.state,"failed");assert.equal(first.tiles,0);assert.equal(first.city,false,"both sets of distant pictures in memory");
  assert.deepEqual(then.states,["loading","ready"]);assert.ok(then.tiles>0);assert.equal(then.panorama,false);assert.equal(then.horizon,"ready");
  await page.evaluate(()=>T.env.dispose());await page.close();
}
const browser=await chromium.launch({channel:process.env.SMOKE_CHANNEL??"chrome",headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
try{
  const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));
  let broken=null,refused=0;
  await page.route("**/*.land",async route=>{
    if(!broken||!route.request().url().endsWith(broken))return route.continue();
    refused++;await route.fulfill({status:404,body:""});
  });
  await page.goto(url,{waitUntil:"domcontentloaded"});
  broken=await page.evaluate(async()=>{
    const store=await import(new URL("src/land-store.mjs",document.baseURI)),tiles=await import(new URL("src/land-tiles-logic.mjs",document.baseURI));
    const gl=document.createElement("canvas").getContext("webgl2"),format=store.chooseFormat(name=>!!gl.getExtension(name));
    Object.assign(globalThis,{land:await store.openLand({format}),tiles,gl});return land.index.packs.at(-1).file;
  });
  const result=await page.evaluate(async()=>{
    const all=[...land.catalogue.land.keys()],start=performance.now(),have=[];let most=0;
    // Taken over one after the other, as the graphics card does it. Only few wait for that at the same time.
    globalThis.collect=async keys=>{
      const left=new Set(keys),got=[];land.want(keys);
      for(;;){
        most=Math.max(most,land.status.unpacked);let any=false;
        for(const key of left){const t=land.tile(key);if(t){got.push(t);left.delete(key);land.release(key);any=true;}}
        if(!any&&!land.status.busy)return got;
        await new Promise(r=>setTimeout(r,20));
      }
    };
    have.push(...await collect(all));
    const {format}=land,texture=gl.createTexture(),levels=9;gl.bindTexture(gl.TEXTURE_2D_ARRAY,texture);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,levels,format.texture,256,256,8);
    const sizes=new Set();
    have.slice(0,8).forEach((t,layer)=>t.mips.forEach((data,mip)=>{const s=256>>mip;sizes.add(mip+":"+data.length);
      if(format.id==="rgba")gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,mip,0,0,layer,s,s,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
      else gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY,mip,0,0,layer,s,s,1,format.texture,data);}));
    return {format:format.id,seconds:(performance.now()-start)/1000,all:all.length,have:have.length,most,memory:land.status.memory,sizes:[...sizes],error:gl.getError(),status:land.status};
  });
  console.log(result);
  assert.equal(result.error,0,"the graphics card refused a picture");assert.ok(refused>0);
  assert.match(result.status.problem,/404/);assert.ok(result.have<result.all&&result.have>result.all*.8,"the other files came");assert.ok(result.most<=100,result.most+" tiles unpacked at once");
  broken=null;
  const after=await page.evaluate(async()=>{
    const all=[...land.catalogue.land.keys()],before=(await collect([all[0]]))[0];
    land.retry();const have=await collect(all),again=(await collect([all[0]]))[0];
    return {have:have.length,all:all.length,same:before.mesh.every((h,i)=>h===again.mesh[i])&&again.mips[0].length===before.mips[0].length,status:land.status};
  });
  console.log(after);
  assert.equal(after.have,after.all);assert.equal(after.status.problem,null);assert.equal(after.status.received,after.status.total);assert.ok(after.same,"a released tile comes back from memory");
  await page.close();await drawing();await lateHills();await noWorker("refused");await noWorker("slow");
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
