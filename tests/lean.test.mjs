// SPDX-License-Identifier: GPL-2.0-only
// When nothing has to be drawn, and which pictures may shrink: outlook-, ambient- and picture-levels-logic.mjs, cutTo().
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gunzipSync} from "node:zlib";
import {WINDOWS,MARGIN,createOutlook} from "../src/outlook-logic.mjs";
import {FLASHING,LEAST_PIXELS,ROAD_EVERY,createAmbient,flashingLamps,glow} from "../src/ambient-logic.mjs";
import {EASE_MS,KEEP_MS,createPlaces,easedLevel,levelsBetween} from "../src/picture-levels-logic.mjs";
import {cutTo,glbPictures,readLevels} from "../src/ktx2-logic.mjs";
import {watchGraphics} from "../src/graphics-watch.mjs";

const POINT_VS=fs.readFileSync(new URL("../src/environment-shaders.mjs",import.meta.url),"utf8");
const read=name=>fs.readFileSync(new URL("../public/assets/"+name,import.meta.url));
function airport(){
  const data=gunzipSync(read("rcss/airport.bin.gz")),size=data.readUInt32LE(4),json=JSON.parse(data.subarray(8,8+size));
  return name=>{const {offset,length,type}=json.buffers[name];assert.equal(type,"Float32Array");return Array.from({length},(_,i)=>data.readFloatLE(8+size+offset+i*4));};
}
/** Projection times view, column by column, of a camera at `eye` that looks towards `to`. fov: vertical, in degrees. */
function camera(eye,to,fov=50,aspect=2){
  const minus=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=a=>a.map(v=>v/Math.hypot(...a)),back=unit(minus(eye,to)),right=unit(cross([0,1,0],back)),up=cross(back,right);
  const f=1/Math.tan(fov*Math.PI/360),row=(v,k)=>[v[0]*k,v[1]*k,v[2]*k,-dot(v,eye)*k];
  const rows=[row(right,f/aspect),row(up,f),[0,0,0,0],row(back,-1)],m=[];
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)m.push(rows[r][c]);
  return m;
}
const look=(eye,to,inside=true,fov)=>{const o=createOutlook();o.look(camera(eye,to,fov),{x:eye[0],y:eye[1],z:eye[2]},1000,inside);return o;};
const HEAD=[.15,.62,.5];

test("the windows of the rules cover the panes of the scene",()=>{
  // Every corner of the glass that shows rain lies in the plane and within the margin of one of the windows.
  const at=airport()("panes.position"),span=pane=>[0,1,2].map(i=>[Math.min(...pane.map(p=>p[i]))-MARGIN/2,Math.max(...pane.map(p=>p[i]))+MARGIN/2]);
  const boxes=WINDOWS.map(span);assert.equal(WINDOWS.length,7);assert.ok(at.length>=54);
  for(let i=0;i<at.length;i+=3)assert.ok(boxes.some(b=>b.every(([from,to],k)=>at[i+k]>=from&&at[i+k]<=to)),at.slice(i,i+3).join());
});
test("the outside is left out only with every window beyond one edge of the picture",()=>{
  assert.equal(look(HEAD,[-1,.6,.4]).open,true,"ahead");assert.equal(look(HEAD,[.6,.62,1.5]).open,true,"to the side");
  assert.equal(look(HEAD,[.1,-1,.2]).open,false,"at the pedestal");assert.equal(look(HEAD,[2,-.4,0]).open,false,"at the floor behind");
  assert.equal(look([-9,2,4],[0,1,0],false).open,true,"from outside nothing is in the way");
  // Whatever the direction: a corner of a window that is in the picture keeps it open.
  let closed=0;
  for(let i=0;i<2000;i++){
    const a=i*2.39996,h=Math.sin(i*1.7),eye=[HEAD[0]+.1*Math.sin(i),HEAD[1]+.1*Math.cos(i),HEAD[2]*(i&1?1:-1)],to=[eye[0]+Math.cos(a),eye[1]+h*1.3,eye[2]+Math.sin(a)];
    const m=camera(eye,to,30+i%40),o=createOutlook();o.look(m,{x:eye[0],y:eye[1],z:eye[2]},1000,true);
    const inView=WINDOWS.flat().some(([x,y,z])=>{const clip=[0,1,3].map(r=>m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r]);return clip[2]>0&&Math.abs(clip[0])<=clip[2]&&Math.abs(clip[1])<=clip[2];});
    if(inView)assert.equal(o.open,true,"pose "+i);if(!o.open)closed++;
  }
  assert.ok(closed>200,"it does close: "+closed);
});
test("a place outside counts only behind a window and in the picture",()=>{
  const ahead=look(HEAD,[-1,.6,.4]);
  assert.equal(ahead.sees(-200,-2,60,5),true);assert.equal(ahead.sees(200,-2,60,5),false,"behind the aircraft");
  assert.equal(ahead.sees(-20,-40,0,1),false,"below the glareshield");assert.equal(ahead.sees(-20,-40,0,60),true,"but not if it is that large");
  assert.equal(look(HEAD,[.1,-1,.2]).sees(-200,-2,60,5),false);
  assert.equal(look([-9,2,4],[0,1,0],false).sees(20,0,-8,1),true);
});
test("looking up at the overhead panel, the ground is left out and what is tall stays",()=>{
  const box=(x,y,z,s=1)=>({min:{x:x-s,y:-4,z:z-s},max:{x:x+s,y,z:z+s}}),up=look([.82,.10,0],[.1,1,0],true,60);assert.equal(up.open,true);
  assert.equal(up.reaches(box(0,-3.9,0,5000)),false,"the apron");assert.equal(up.reaches(box(-300,3,40)),false,"a car");
  assert.equal(up.reaches(box(-20,40,20)),true,"a tower next to it");assert.equal(up.reaches(box(0,5,0,30)),true,"right above");
  assert.equal(look(HEAD,[-1,.6,.4]).reaches(box(0,-3.9,0,5000)),true,"straight ahead");assert.equal(look([-9,2,4],[0,1,0],false).reaches(box(0,-3.9,0,5000)),true);
});
test("lamps flash in the rules as they do in the shader",()=>{
  // The numbers of the shader that glow() repeats; whoever changes one has to change the other.
  for(const part of ["fract(uTime*.72+info.z)","max(uOn,.55)*smoothstep(.80,.88,t)*(1.-smoothstep(.93,1.,t))*2.2","uOn*step(.94,fract(uTime*2.-info.z*.5))*2.5",
    "uOn*smoothstep(.10,.0,abs(fract(uTime*.125+info.z)-.5))*2.6"])assert.ok(POINT_VS.includes(part),part);
  for(const kind of FLASHING){const seen=Array.from({length:4000},(_,i)=>glow(kind,.3,i/100,1));assert.ok(Math.min(...seen)<.01&&Math.max(...seen)>2);}
  assert.equal(glow(1,0,5,1),glow(1,0,9,1));assert.equal(glow(4,0,.48,0),0,"switched off");
  const view=airport(),lamps=flashingLamps(view("lights.position"),view("lights.info"));
  // 13: seven at the ends of the runway and six beacons. The parked aircraft that stood where the charts have none took theirs with them.
  assert.ok(lamps.length>10&&lamps.every(l=>FLASHING.includes(l.kind)&&Number.isFinite(l.x+l.y+l.z+l.phase)));
});
test("a calm scene asks for a picture only when something in view has moved visibly",()=>{
  const all=()=>true,none=()=>false,outlook=sees=>({open:true,pixels:1000,eye:[0,0,0],sees}),car={x:100,z:0,turn:0,radius:4};
  const ambient=createAmbient(),now={time:0,on:0,drift:.5,y:-3};ambient.setMovers([car]);
  assert.equal(ambient.differs(now,outlook(all)),true,"nothing has been drawn yet");ambient.drawn(now);
  assert.equal(ambient.differs(now,outlook(all)),false);
  car.x+=.02;assert.equal(ambient.differs(now,outlook(all)),false,"a fifth of a pixel");
  car.x+=.06;assert.equal(ambient.differs(now,outlook(all)),true);assert.equal(ambient.differs(now,outlook(none)),false,"out of view");
  assert.equal(ambient.differs(now,{...outlook(all),open:false}),false);ambient.drawn(now);assert.equal(ambient.differs(now,outlook(all)),false);
  car.turn+=.1;assert.equal(ambient.differs(now,outlook(all)),true,"turning on the spot");ambient.drawn(now);
  const drift=now.drift+LEAST_PIXELS*1.1/1000/(2*Math.PI);assert.equal(ambient.differs({...now,drift},outlook(none)),true,"clouds");
  assert.equal(ambient.differs({...now,drift},{...outlook(none),up:.4}),false,"clouds low in the picture seem slower");
  ambient.setLamps([{x:50,y:0,z:0,kind:4,phase:0,drawn:0}]);
  assert.equal(ambient.differs({...now,time:.48,on:1},outlook(all)),true);assert.equal(ambient.differs({...now,time:.48,on:0},outlook(all)),false);
});
test("the place that was left keeps its large pictures for a minute",()=>{
  const places=createPlaces();
  assert.equal(places.go("inside",0),false);assert.equal(places.go("outside",1000),true);
  assert.equal(places.isIdle("outside",1e9),false);assert.equal(places.isIdle("inside",1000+KEEP_MS-1),false);assert.equal(places.isIdle("inside",1000+KEEP_MS),true);
  places.go("inside",2e5);assert.equal(places.isIdle("inside",2e5),false);assert.equal(places.isIdle("outside",2e5+KEEP_MS/2),false);
  const other=createPlaces();assert.equal(other.isIdle("outside",5e5),false,"never seen: a minute from now");assert.equal(other.isIdle("outside",5e5+KEEP_MS),true);
});
test("returning mipmaps come into view step by step",()=>{
  assert.equal(levelsBetween(1024,4096),2);assert.equal(levelsBetween(4096,1024),-2);assert.equal(levelsBetween(0,4096),0);
  assert.equal(easedLevel(2,0),2);assert.equal(easedLevel(2,EASE_MS/2),1);assert.equal(easedLevel(2,EASE_MS),null);
});
test("a picture is cut to a size and stays a complete file",()=>{
  const whole=new Uint8Array(read("rcss/apron.ktx2")),levels=readLevels(whole,whole.length),u32=(b,o)=>new DataView(b.buffer,b.byteOffset).getUint32(o,true);
  const cut=cutTo(whole,1024),now=readLevels(cut,cut.length),dropped=levels.length-now.length;
  assert.equal(Math.max(u32(cut,20),u32(cut,24)),1024);assert.equal(Math.max(u32(whole,20),u32(whole,24))>>dropped,1024);assert.ok(dropped>0&&cut.length<whole.length*.5);
  now.forEach((l,i)=>assert.deepEqual(cut.subarray(l.offset,l.offset+l.size),whole.subarray(levels[i+dropped].offset,levels[i+dropped].offset+l.size)));
  assert.equal(cutTo(whole,1<<20).length,whole.length);
});
test("pictures are found in every model file, wherever they lie",()=>{
  for(const [name,count] of [["a320/cockpit.opt.glb",10],["aircraft/aircraft.glb",4],["aircraft/equipment.glb",0],["ground/ground.glb",1]]){
    const whole=new Uint8Array(read(name)),found=glbPictures(whole);assert.equal(found.length,count,name);
    for(const {from,length} of found){const file=whole.subarray(from,from+length);assert.ok(readLevels(file,length).length>3&&readLevels(cutTo(file,1024),length).length>3);}
  }
});
test("the page answers every loss of the graphics context, also while no 3D view listens",()=>{
  const canvas=new EventTarget(),heard=[],send=name=>{const event=new Event(name,{cancelable:true});canvas.dispatchEvent(event);return event.defaultPrevented;};
  const graphics=watchGraphics(canvas,{onBack:()=>heard.push(graphics.lost)});assert.equal(graphics.lost,false);
  for(let i=0;i<3;i++){assert.equal(send("webglcontextlost"),true);assert.equal(graphics.lost,true);send("webglcontextrestored");assert.equal(graphics.lost,false);}
  assert.deepEqual(heard,[false,false,false]);
});
test("the dark shell behind the rear wall lies just outside the cockpit model",()=>{
  const source=fs.readFileSync(new URL("../src/viewer-backdrop.mjs",import.meta.url),"utf8"),at=name=>Number(new RegExp("\\b"+name+"=(-?[\\d.]+)").exec(source)[1]);
  const {parts}=JSON.parse(read("a320/cockpit-manifest.json")),most=i=>Math.max(...parts.map(p=>p.max[i])),least=i=>Math.min(...parts.map(p=>p.min[i]));
  for(const [edge,model] of [[at("REAR"),most(0)],[at("TOP"),most(1)],[-at("BOTTOM"),-least(1)]])assert.ok(edge>model&&edge<model+.1,edge+" "+model);
  assert.ok(at("FRONT")>Math.max(...WINDOWS.slice(0,-1).flat().map(p=>p[0])),"in front of a window");
});
test("the highest direction in view is never underrated",()=>{
  let open=0;
  for(const inside of [true,false])for(let k=0;k<300;k++){
    const yaw=k*2.399,pitch=-1.4+2.8*((k*.618)%1),c=Math.cos(pitch),seen=look(HEAD,[HEAD[0]+Math.cos(yaw)*c,HEAD[1]+Math.sin(pitch),HEAD[2]+Math.sin(yaw)*c],inside);if(!seen.open)continue;
    open++;
    for(let i=0;i<200;i++){
      const y=-1+2*((i*.7548+k*.31)%1),turn=i*2.399,h=Math.sqrt(1-y*y);
      if(seen.sees(HEAD[0]+Math.cos(turn)*h*1e4,HEAD[1]+y*1e4,HEAD[2]+Math.sin(turn)*h*1e4))assert.ok(y<=seen.up+1e-6,`${inside} ${k}: ${y} over ${seen.up}`);
    }
  }
  assert.ok(open>350);
  assert.ok(look(HEAD,[-1,.6,.4]).up<.75,"from the seat, ahead: "+look(HEAD,[-1,.6,.4]).up);
});
test("cars on the motorway ask for ten pictures a second, only with their lamps lit and only while it is in view",()=>{
  const ambient=createAmbient(),at=(time,on)=>({time,on,drift:.5,y:-3}),see=yes=>({open:true,pixels:1000,eye:[0,0,0],up:1,sees:()=>yes});ambient.setRoad([0,0,-400]);
  ambient.drawn(at(0,1));assert.equal(ambient.differs(at(.033,1),see(true)),false);assert.equal(ambient.differs(at(ROAD_EVERY+.001,1),see(true)),true);
  assert.equal(ambient.differs(at(1,1),see(false)),false,"out of view");assert.equal(ambient.differs(at(1,0),see(true)),false,"by day");
});
