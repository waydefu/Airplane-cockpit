// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: with it the scene is drawn from the pose of the aircraft. What can be proved without a picture.
globalThis.location={search:"?depart"}; // before anything reads the switch
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {createSunTurn,STILL_GAP_MS,TURNING_GAP_MS} from "../src/sun-turn-logic.mjs";

const {DEPART}=await import("../src/depart-switch-logic.mjs");
const {OUR_STAND,RUNWAY,trueBearing}=await import("../src/airport-logic.mjs");
const {KNOT}=await import("../src/air-logic.mjs");
const {createOutlook}=await import("../src/outlook-logic.mjs");
const {poseBetween,poseMatrix,poseOf}=await import("../src/pose-logic.mjs");
const {fromScene,sceneYaw,toScene}=await import("../src/scene-frame-logic.mjs");
const {flightData}=await import("../src/flight-data-logic.mjs");
const {magneticHeading,STAND}=await import("../src/environment-logic.mjs");
const {initialState}=await import("../src/sim.mjs");
const {PLACES,aircraftAt,createFollower,readyAircraft,missedText,systemStep}=await import("../src/depart-script-logic.mjs");
const {parkedAirframe,writeAirframe}=await import("../src/airframe-logic.mjs");
const {noseLegDown}=await import("../src/exterior-lights-logic.mjs");
const {createMotion}=await import("../src/aircraft-logic.mjs");
const {joinLamps,placePavement}=await import("../src/pavement-place-logic.mjs");
const {BAKED_GROUND,LONGEST,layoutPavement,roomAt}=await import("../src/pavement-logic.mjs");
const {setWeather,startDeparture}=await import("../src/departure-logic.mjs");
const {isMoving,needsFrames}=await import("../src/departure-time-logic.mjs");
const {advanceMotion}=await import("../src/motion-logic.mjs");
const {createRunner}=await import("../src/runner.mjs");
const {inMotion,repaint}=await import("../src/displays-logic.mjs");

const DEG=Math.PI/180,near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,what+": "+a+" and "+b);
const POSES=[{u:1392.9,v:263,height:0,heading:90*DEG,pitch:0,roll:0},{u:1401,v:193,height:0,heading:2.4,pitch:0,roll:0},{u:1500,v:0,height:3,heading:2*Math.PI,pitch:.21,roll:0},
  {u:3000,v:4,height:600,heading:.1,pitch:.3,roll:-.35},{u:9000,v:0,height:900,heading:0,pitch:.1,roll:.2}];
const invert=m=>{ // of a turn and a move, column by column
  const o=new Float64Array(16);for(let r=0;r<3;r++)for(let c=0;c<3;c++)o[c*4+r]=m[r*4+c];
  for(let r=0;r<3;r++)o[12+r]=-(o[r]*m[12]+o[4+r]*m[13]+o[8+r]*m[14]);o[15]=1;return o;
};
const apply=(m,[x,y,z])=>[0,1,2].map(r=>m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r]);
function camera(eye,to,fov=50,aspect=2){
  const minus=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>a.map(v=>v/Math.hypot(...a)),back=unit(minus(eye,to)),right=unit(cross([0,1,0],back)),up=cross(back,right);
  const f=1/Math.tan(fov*Math.PI/360),row=(v,k)=>[v[0]*k,v[1]*k,v[2]*k,-dot(v,eye)*k],rows=[row(right,f/aspect),row(up,f),[0,0,0,0],row(back,-1)],m=[];
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)m.push(rows[r][c]);
  return m;
}
const HEAD=[.15,.62,.5];

test("with the switch the displays of the parked aircraft say what stand 88 has, as the windows do",()=>{
  assert.equal(DEPART,true);
  near(flightData(initialState(),{}).headingMag,magneticHeading(trueBearing(OUR_STAND.heading)),1e-9,"heading");
});
test("without the switch nothing of it is on",async()=>{
  const {execFileSync}=await import("node:child_process");
  const script='const a=await import("./src/depart-switch-logic.mjs");console.log(a.DEPART)';
  assert.equal(execFileSync(process.execPath,["--input-type=module","-e",script],{cwd:new URL("..",import.meta.url)}).toString().trim(),"false");
  const page=fs.readFileSync(new URL("../src/app.mjs",import.meta.url),"utf8");
  for(const line of page.split("\n").filter(l=>/importCode\("depart"/.test(l)))assert.match(line,/DEPART&&/);
});
test("a moving aircraft asks for the outside what a parked one would, seen from its own frame",()=>{
  // The same question put to an outlook that knows no pose, with the point moved by hand: never "no" where that says "yes".
  let yes=0,no=0;
  for(const pose of POSES){
    const toScene16=poseMatrix(pose,new Float64Array(16)),toShip=invert(toScene16);
    for(let i=0;i<40;i++){
      const a=i*2.39996,to=[HEAD[0]+Math.cos(a),HEAD[1]+.5*Math.sin(i*1.7),HEAD[2]+Math.sin(a)],m=camera(HEAD,to),eye={x:HEAD[0],y:HEAD[1],z:HEAD[2]};
      const moving=createOutlook(),parked=createOutlook();
      assert.equal(moving.look(m,eye,1000,true,toShip),parked.look(m,eye,1000,true));
      const at=apply(toScene16,HEAD);moving.eye.forEach((v,k)=>near(v,at[k],1e-6,"the eye in the scene"));
      for(let k=0;k<30;k++){
        const far=3+(k*37%600),b=k*1.3+i,p=[HEAD[0]+far*Math.cos(b),HEAD[1]+far*.3*Math.sin(k*2.1),HEAD[2]+far*Math.sin(b)],q=apply(toScene16,p);
        const want=parked.sees(...p,1),got=moving.sees(...q,1);
        if(want){assert.equal(got,true);yes++;}else if(!got)no++;
        const box={min:{x:q[0]-2,y:q[1]-2,z:q[2]-2},max:{x:q[0]+2,y:q[1]+2,z:q[2]+2}};
        if(parked.reaches({min:{x:p[0]-.1,y:p[1]-.1,z:p[2]-.1},max:{x:p[0]+.1,y:p[1]+.1,z:p[2]+.1}}))assert.equal(moving.reaches(box),true,"a box around it");
      }
    }
  }
  assert.ok(yes>300&&no>3000,yes+" seen, "+no+" not");
});
test("an outlook notices when only the aircraft has moved",()=>{
  const o=createOutlook(),m=camera(HEAD,[-1,.6,.4]),eye={x:HEAD[0],y:HEAD[1],z:HEAD[2]},toShip=pose=>invert(poseMatrix(pose,new Float64Array(16)));
  const ahead=pose=>apply(poseMatrix(pose,new Float64Array(16)),[-200,-2,60]);
  o.look(m,eye,1000,true,toShip(POSES[0]));assert.equal(o.sees(...ahead(POSES[0]),5),true);
  const was=ahead(POSES[0]);o.look(m,eye,1000,true,toShip(POSES[2]));
  assert.equal(o.sees(...was,5),false);assert.equal(o.sees(...ahead(POSES[2]),5),true);
  // The eye goes with the head and the seat although neither the aircraft nor the direction has changed.
  const moved={x:.3,y:.7,z:.4},want=apply(poseMatrix(POSES[2],new Float64Array(16)),[.3,.7,.4]);o.look(m,moved,1000,true,toShip(POSES[2]));
  o.eye.forEach((v,k)=>near(v,want[k],1e-6,"the eye in the scene"));
  o.look(m,eye,1000,true);assert.equal(o.sees(-200,-2,60,5),true,"and without a pose again");
});
test("single precision is enough: nothing near moves by a tenth of a pixel from picture to picture",()=>{
  // The graphics processor multiplies 32-bit numbers. Points on the ground around the eye, 1000 pixels for a radian.
  const f=Math.fround,ground=STAND.groundY;let worst=0;
  for(const pose of [POSES[0],{...POSES[0],u:100,v:0,heading:0},{...POSES[0],u:2500,v:0,heading:0}]){
    const m=poseMatrix(pose,new Float64Array(16)),view=invert(m),view32=Float32Array.from(view),eye=apply(m,HEAD);
    for(let i=0;i<4000;i++){
      const far=5+(i%200),a=i*2.4,p=[eye[0]+far*Math.cos(a),ground,eye[2]+far*Math.sin(a)].map(f);
      const exact=apply(view,p),single=[0,1,2].map(r=>f(f(f(f(view32[r]*p[0])+f(view32[4+r]*p[1]))+f(view32[8+r]*p[2]))+view32[12+r]));
      worst=Math.max(worst,Math.hypot(...exact.map((v,k)=>v-single[k]))/Math.hypot(...exact.map((v,k)=>v-HEAD[k]))*1000);
    }
  }
  assert.ok(worst<.1,worst+" pixels");
});

const ready=readyAircraft(),there=new Map();
test("every place of the way is reached by leaving from the stand",()=>{
  for(const {id} of PLACES){
    const s=aircraftAt(id,{ready:structuredClone(ready)});assert.ok(s,id);there.set(id,s);
  }
  const m=id=>there.get(id).motion;
  assert.equal(m("stand").phase,"parked");near(m("push60").way,60,.1,"way");near(m("push95").way,95,.1,"way");assert.equal(m("push95").phase,"pushback");
  assert.equal(m("turn").phase,"taxiing");assert.ok(Math.abs(m("turn").noseWheel)>.15,"in a turn");assert.ok(m("hold").v>60&&m("hold").groundSpeed===0);
  near(m("lineUp").v,0,.01,"on the centre line");assert.equal(m("lineUp").groundSpeed,0);assert.ok(m("roll100").airspeed>95*KNOT&&m("roll100").height===0);
  assert.ok(m("rotate").pitch>.13&&m("rotate").height<30);near(m("ft500").height,152.4,.2,"m");near(m("ft2000").height,609.6,.2,"m");
  assert.equal(aircraftAt("nowhere",{ready:structuredClone(ready),missed:()=>assert.fail("nothing flew")}),null);near(aircraftAt("700",{ready:structuredClone(ready)}).motion.way,700,.2,"way");
});
test("a place that the flight does not get to says why, and that is not that there is no such place",()=>{
  for(const [weather,id] of [["fog","ft500"],["fog","ft2000"],["rain","ft2000"]]){
    let ended=null;const prepare=s=>setWeather(s.departure,weather);
    assert.equal(aircraftAt(id,{ready:structuredClone(ready),prepare,missed:s=>{ended=s;}}),null);assert.match(missedText(id,ended),/^到不了「[\d,]+ 呎」：進入雲中/,weather);
  }
  assert.equal(missedText("nowhere",null),"沒有「nowhere」這個位置");assert.match(missedText("800:9",{...initialState()}),/^到不了「800:9」：./);
});
test("the parts seen outside belong to the place already before the first picture writes them",()=>{
  for(const [id,s] of there)assert.deepEqual(s.airframe,writeAirframe(parkedAirframe(),s,Infinity),id);
  const high=there.get("ft2000"),drawn=createMotion();
  assert.deepEqual([high.motion.gear,...high.airframe.gear],[0,0,0,0]);assert.equal(noseLegDown(high),false,"its lamps are dark");
  drawn.setState(there.get("stand"));drawn.update(1);drawn.setState(high);drawn.update(1);
  assert.deepEqual(drawn.shut,[1,1,1],"the doors of the gear are shut");
  assert.deepEqual(there.get("taxi").airframe.gear,[1,1,1]);assert.ok(there.get("taxi").airframe.wheelSpeed[0]>0);
});
test("boarding can be looked at from any second, after the fuel and with the stairs there",()=>{
  const s=aircraftAt("boarding:90",{ready:structuredClone(ready)});
  assert.equal(s.ground.services.boarding.phase,"active");assert.ok(s.load.aboard.passengers>8&&s.load.aboard.passengers<12,s.load.aboard.passengers);
  assert.equal(s.ground.services.stairs.phase,"active");assert.ok(s.load.ended.fuelling,"the fuel came first, as usual");assert.equal(s.motion.phase,"parked");
});
test("while the aircraft moves, at most one picture of a display is made in each frame, and each gets its turn",()=>{
  const s=structuredClone(there.get("turn"));let now=0;
  const runner=createRunner({getState:()=>s,needsFrames:()=>true,isMoving:()=>true,steps:{system:()=>"",motion:()=>[],pose:(state,out)=>poseOf(state.motion,out)}});
  assert.equal(inMotion(s),true);
  const rows=["PFD","ND","EWD","SD","ISIS","TABLET"].map(kind=>({kind,at:-Infinity,count:0,paint(){this.count++;return true;}}));
  for(let i=0;i<120;i++){
    const before=rows.reduce((n,r)=>n+r.count,0);runner.frame(now);repaint(rows,s,now);
    assert.ok(rows.reduce((n,r)=>n+r.count,0)-before<=1);now+=1000/60;
  }
  assert.ok(rows.every(r=>r.count>=3),rows.map(r=>r.kind+" "+r.count).join());assert.ok(rows[0].count>=20,"the attitude: "+rows[0].count);
});
test("a jump is counted, so that nothing is seen on its way there",()=>{
  let s={motion:{...ready.motion}};const runner=createRunner({getState:()=>s,steps:{system:()=>"",pose:(state,out)=>poseOf(state.motion,out)}}),jumps=runner.jumps;
  s={motion:{...ready.motion,u:5}};runner.jumped();assert.equal(runner.jumps,jumps+1);assert.equal(runner.before.u,5);
});
test("in a turn the light goes over from one map of the sun to the next, and no map is made beside a display",()=>{
  const sun=createSunTurn(),frame=1/60;assert.equal(sun.gap(true),STILL_GAP_MS);assert.equal(sun.blend,0);
  for(let t=0;t<3;t+=frame)sun.step(frame,.1*DEG);assert.equal(sun.blend,0,"slower than .3 degrees a second: at once");
  sun.step(frame,5*DEG);assert.equal(sun.blend,TURNING_GAP_MS);assert.equal(sun.gap(false),TURNING_GAP_MS);assert.equal(sun.gap(true),Infinity);
  for(let t=0;t<1.9;t+=frame)sun.step(frame,0);assert.ok(sun.blend>0,"the last map of the turn is gone over to as well");
  for(let t=0;t<.2;t+=frame)sun.step(frame,0);assert.equal(sun.blend,0);
  sun.step(1,1);sun.reset();assert.equal(sun.blend,0);
});
test("the turns do not begin and end all the time on the whole way from the stand into the climb",()=>{
  // 60 pictures a second in real time, turned as viewer-pose.mjs measures it.
  const s=structuredClone(ready),user=createFollower(),sun=createSunTurn(),after={},now={},shown={},begins=[];startDeparture(s);
  const runner=createRunner({getState:()=>s,needsFrames,isMoving,steps:{motion:advanceMotion,pose:(state,out)=>poseOf(state.motion,out),system:(state,seconds)=>systemStep(state,seconds,user)}});
  let at=0;const frame=1000/60;
  for(;s.motion.phase!=="ended"&&at<1.5e6;at+=frame){
    runner.frame(at);if(!needsFrames(s))runner.tick(at);
    poseBetween(runner.before,poseOf(s.motion,after),runner.share,now);
    const was=sun.blend,turned=["heading","pitch","roll"].reduce((sum,key)=>sum+Math.abs(now[key]-(shown[key]??now[key])),0);
    Object.assign(shown,now);sun.step(frame/1000,turned/frame*1000);
    if(sun.blend>was)begins.push(at/1000);
  }
  assert.equal(s.motion.phase,"ended");assert.ok(begins.length>=5&&begins.length<=14,begins.length+" times: "+begins.map(Math.round));
  for(const [i,t] of begins.entries())if(i)assert.ok(t-begins[i-1]>8,"again after "+(t-begins[i-1]).toFixed(1)+" s");
});

test("the pavement stays small",()=>{
  // The plan wanted 40 KB. The lines and faces are cut into shorter pieces so that they do not flicker, which takes the rest.
  const {surface,paint}=placePavement(),bytes=[surface,paint].flatMap(Object.values).reduce((sum,{byteLength})=>sum+byteLength,0);
  assert.ok(bytes<=56*1024,bytes+" bytes");
});
test("the pavement lies in the scene where the aircraft stands on it",()=>{
  const layout=layoutPavement(),{surface,paint}=placePavement(layout),{position,index,apron}=surface,out=[0,0];
  assert.equal(position.length/3,apron.length);assert.ok(index.every(i=>i<apron.length));
  let wide=0; // no long faces, see LONGEST
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){const a=index[i+k],b=index[i+(k+1)%3];wide=Math.max(wide,Math.hypot(position[3*a]-position[3*b],position[3*a+2]-position[3*b+2]));}
  assert.ok(wide<=LONGEST+.01,"longest side "+wide);assert.ok(index.length/3<2500,index.length/3+" faces");
  // Every place of the way: under each main wheel and the nose wheel there is a level face.
  const covered=(x,z)=>{for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>[position[3*index[i+k]],position[3*index[i+k]+2],position[3*index[i+k]+1]]);
    if([a,b,c].some(p=>p[2]<STAND.groundY-1e-4))continue;
    const s=(p,q)=>(q[0]-p[0])*(z-p[1])-(q[1]-p[1])*(x-p[0]),d=[s(a,b),s(b,c),s(c,a)];
    if(d.every(v=>v<=1e-3)||d.every(v=>v>=-1e-3))return true;
  }return false;};
  for(const id of ["push60","push95","turn","taxi","hold","lineUp","roll100"]){
    const m=there.get(id).motion,p=poseMatrix(poseOf(m),new Float64Array(16));
    for(const [ahead,right] of [[0,3.8],[0,-3.8],[12.64,0]]){
      const w=apply(p,[15.34-ahead,STAND.groundY,-right]);near(w[1],STAND.groundY,.01,"the wheel is on the ground");
      assert.ok(covered(w[0],w[2]),id);
    }
  }
  // Faces look up, the paint lies on the runway.
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>[...position.slice(3*index[i+k],3*index[i+k]+3)]);
    assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>-1e-2,"face "+i/3);
  }
  toScene(RUNWAY.length/2,0,out);assert.ok(paint.position.length>1000&&paint.line.length===paint.position.length*2);
  const concrete=apron.reduce((n,x)=>n+(x>0),0);assert.ok(concrete>10&&concrete<apron.length/2,concrete+" corners of concrete");
});
test("no corner is shared between concrete and asphalt, and none of the slope is concrete",()=>{
  const {surface:{position,index,apron}}=placePavement();
  for(let i=0;i<index.length;i+=3){
    const kinds=[0,1,2].map(k=>apron[index[i+k]]);assert.ok(kinds.every(x=>x===kinds[0]),"face "+i/3);
    if([0,1,2].some(k=>position[3*index[i+k]+1]<STAND.groundY-.1))assert.equal(kinds[0],0);
  }
});
test("the taxiways are concrete as measured from above, only the runway is asphalt, and the colour goes on where the ground picture ends",()=>{
  const {surface:{position,index,apron}}=placePavement(),at=[0,0];let runway=0,taxiway=0;
  for(let i=0;i<index.length;i+=3){
    const corners=[0,1,2].map(k=>index[i+k]);if(corners.some(k=>position[3*k+1]<STAND.groundY-.01))continue; // the slope
    const v=corners.reduce((sum,k)=>sum+fromScene(position[3*k],position[3*k+2],at)[1]/3,0),concrete=apron[corners[0]]>0;
    if(Math.abs(v)<30){assert.ok(!concrete,"runway "+v);runway++;}else{assert.ok(concrete,"taxiway "+v);taxiway++;}
  }
  assert.ok(runway>20&&taxiway>100);
  // Sentinel-2: taxiway W .205 .197 .170, the apron before the terminal .226 .212 .181 (docs/REFERENCES.zh-TW.md).
  const [,...rgb]=/vApron>\.5\)alb=vec3\((\.\d+),(\.\d+),(\.\d+)\)/.exec(fs.readFileSync(new URL("../src/pavement.mjs",import.meta.url),"utf8")).map(Number);
  rgb.forEach((c,i)=>assert.ok(c>[.205,.197,.170][i]-.002&&c<[.226,.212,.181][i]+.002,"channel "+i+": "+c));
});
test("the airport file has no taxiway lamps of its own, and ours lie in the taxiways",()=>{
  const data=gunzipSync(fs.readFileSync(new URL("../public/assets/rcss/airport.bin.gz",import.meta.url))),size=data.readUInt32LE(4),{buffers}=JSON.parse(data.subarray(8,8+size));
  const view=(name,Type)=>{const {offset,length}=buffers[name],from=data.byteOffset+8+size+offset;return new Type(data.buffer.slice(from,from+length*Type.BYTES_PER_ELEMENT));};
  const baked={position:view("lights.position",Float32Array),color:view("lights.color",Uint8Array),info:view("lights.info",Float32Array)},{lamps}=placePavement(),all=joinLamps(baked,lamps);
  const blue=c=>{let n=0;for(let i=0;i<c.length;i+=4)if(c[i]===25&&c[i+2]===255)n++;return n;},ours=lamps.position.length/3;
  assert.equal(blue(baked.color),0);assert.equal(blue(all.color),lamps.blue);
  const inZone=(u,v)=>u>0&&u<2605&&Math.abs(v)>8.5&&Math.abs(v)<13.5;
  const zone=({position:p})=>{let n=0;for(let i=0;i<p.length;i+=3)if(inZone(...fromScene(p[i],p[i+2],[])))n++;return n;};
  let own=0;for(let i=0;i<lamps.position.length;i+=3)if(inZone(lamps.position[i],lamps.position[i+2]))own++; // of a taxiway that ends in the runway
  // The AIP of 1 October 2026 lists no touchdown-zone lights at Songshan: those of the file stay out, and nothing else does.
  assert.equal(zone(baked),84);assert.equal(zone(all),own);assert.equal(all.info.length/3,baked.info.length/3-84+ours);
  assert.equal(all.position.length/3,all.color.length/4);
  // Exact, so that no lamp goes missing unseen. 24 blue ones left when the open concrete of the aprons was drawn: they stood in it.
  assert.equal(ours-lamps.blue,197);assert.equal(lamps.blue,82);
  const layout=layoutPavement();
  for(let i=0;i<ours;i++){const room=roomAt(layout,lamps.position[3*i],lamps.position[3*i+2]);assert.ok(i<lamps.blue||room>0,"lamp "+i+": "+room);}
});
test("the ground picture was made around the flight deck on stand 88, so its middle lies in the pavement",()=>{
  const [x,z]=toScene(BAKED_GROUND.u,BAKED_GROUND.v,[0,0]);assert.ok(Math.hypot(x,z)<1,x+" "+z);near(sceneYaw(OUR_STAND.heading),0,.01,"turn");
});
