// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createJets,kelvinAt,middleAt,radiusAt,bending,airPast,coveredBy,pictureSize,swirls,keptAt,NIGHT_KEEPS,MAGNIFIED,SOURCES} from "../src/haze-logic.mjs";
import {advance,initialState} from "../src/sim.mjs";
import {TIMES} from "../src/timing-logic.mjs";
import {APU_STARTS,press,run,onGroundPower,withEngine2} from "./aircraft-kit.mjs";

const near=(a,b,within,what)=>assert.ok(Math.abs(a-b)<=within,`${what}: ${a} instead of ${b}`);
/** The simulator and the haze side by side, four states a second as on the page. */
function watch(state,seconds,{rain=false,jets=createJets()}={}){
  for(let i=0;i<seconds*4;i++){advance(state,.25);jets.setState(state);for(let k=0;k<5;k++)jets.update(.05,{rain});}
  return jets;
}
const settle=(state,options)=>{const j=createJets();j.setState(state);for(let i=0;i<600;i++)j.update(.1,options);return j;};
const RUNS=APU_STARTS+5;
const end=jet=>middleAt(jet,jet.length,[]);

test("a cold aircraft has no haze, and a switch alone makes none",()=>{
  const s=onGroundPower();assert.equal(settle(s).jets.some(j=>j.length>0),false);
  press(s,"APUMasterBtn");assert.equal(watch(s,3).jets[0].length,0);
  assert.equal(createJets().update(.1),false,"without a state");
});
test("the haze of the APU comes with its fire, not with the button, and goes with its speed",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");
  const jets=watch(s,.5),[apu]=jets.jets;assert.equal(apu.length,0,"still being turned");
  watch(s,TIMES.apuFlapOpen.value+TIMES.apuStartToAvail.value*.35,{jets});const early=apu.length;assert.ok(early>0);
  watch(s,RUNS,{jets});assert.ok(apu.length>early&&apu.kelvin>400);const full=apu.length;
  press(s,"APUMasterBtn");watch(s,2,{jets});assert.ok(s.apuN>50);assert.ok(apu.length>1&&apu.length<=full,"it still turns");
  watch(s,TIMES.apuSpoolDown.value,{jets});assert.equal(s.apuN,0);assert.ok(apu.length>0&&apu.length<2.5,"a hot pipe goes on shimmering a little: "+apu.length);
  assert.ok(apu.bend[1]>0,"and that air rises");
  watch(s,300,{jets});assert.equal(apu.length,0);
});
test("whoever did not watch finds the heat that belongs to the state",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);const jets=createJets(),[apu]=jets.jets;
  jets.setState(s);jets.update(0);const full=apu.length;assert.ok(full>10,"runs already when the view opens: "+full);
  jets.setState(onGroundPower());jets.update(.05);assert.equal(apu.length,0,"a new flight starts cold");
  jets.setState(s);jets.update(0);press(s,"APUMasterBtn");run(s,300);jets.setState(s);jets.update(.05);assert.ok(apu.length>0,"watched, it cools slowly");
  jets.settle();jets.update(.05);assert.equal(apu.length,0,"back from five minutes in the cockpit");
  press(s,"APUMasterBtn","APUStartBtn");watch(s,RUNS+20,{jets});assert.ok(apu.length>full*.95,"on again");
  const e=withEngine2();createJets().settle();const both=createJets();both.setState(e);both.update(0);assert.ok(both.jets[2].length>8&&both.jets[1].length===0);
});
test("a shut intake stops what a dying APU still blows",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);press(s,"APUMasterBtn");
  run(s,1);const jetsWith=flap=>settle({...s,apu:{...s.apu,flap}}),open=jetsWith(1),shut=jetsWith(0);
  assert.ok(open.jets[0].flow>.5&&shut.jets[0].flow<.1);
});
test("each engine has its own, by exhaust temperature and speed",()=>{
  const s=withEngine2(),jets=settle(s);
  assert.equal(jets.jets[1].length,0,"engine 1 stands");assert.ok(jets.jets[2].length>8);
  press(s,"Rcutoff");watch(s,15,{jets});const later=jets.jets[2].length;assert.ok(later>0&&later<8,"runs down: "+later);
  // Thrust: longer and hotter.
  const idle=settle(withEngine2()).jets[2],strong=withEngine2();Object.assign(strong.engines[1],{n1:84,ff:3000});
  const take=settle(strong).jets[2];assert.ok(take.length>idle.length*1.5&&kelvinAt(take,15)>kelvinAt(idle,15)*1.7);
});
test("temperatures and reach agree with the published figures",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);const [apu]=settle(s).jets;
  // 6-4-1: 300, 200, 150, 120 and 100 °C, taken as above 15 °C. Within a quarter, which is how well the figure can be read.
  for(const [metres,kelvin] of [[3.2,285],[4.8,185],[7,135],[10.2,105],[14,85]])near(kelvinAt(apu,metres),kelvin,kelvin*.27,"APU at "+metres);
  const e=settle(withEngine2()).jets[2],strong=withEngine2();Object.assign(strong.engines[1],{n1:84,ff:3000});const t=settle(strong).jets[2];
  near(kelvinAt(e,14),30,6,"idle");near(kelvinAt(t,27.5),30,6,"take-off");
  near(radiusAt(apu,14),1.4,.4,"half width of the 80 °C contour");near(radiusAt(e,14),1.5,.3,"half width at 40 °C");
});
test("thrust makes the air behind an engine bend more, reach further and go faster",()=>{
  const at=n1=>{const s=withEngine2();Object.assign(s.engines[1],{n1,ff:300+n1*30});return settle(s).jets[2];},all=[20.1,35,60,84].map(at);
  for(let i=1;i<all.length;i++)for(const key of ["angle","length","rush"])assert.ok(all[i][key]>all[i-1][key]||key==="length"&&all[i].length===all[i].source.longest,key+" "+i);
  assert.ok(all[3].angle>all[0].angle*1.3);
});
test("the wind carries it, and so does taxiing",()=>{
  const [aft,left]=airPast({from:90,knots:10},150);assert.ok(aft>2&&left<-4,"from the front left: aft and to the right");
  near(airPast({from:150,knots:10},150)[0],5.14,.01,"headwind");near(airPast({from:150,knots:0},150,8)[0],8,1e-9,"own speed");
  const jets=createJets();assert.equal(jets.speed,0);
  const s=onGroundPower();jets.setState(s);assert.equal(jets.speed,0,"at the stand");press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);
  const calm=settle({...s,wind:{from:90,knots:0}}).jets[0],windy=settle({...s,wind:{from:90,knots:25}}).jets[0];
  near(end(calm)[2],0,1e-9,"no wind");assert.ok(end(windy)[2]<-.8,"bent: "+end(windy)[2]);
  for(const knots of [0,40,90]){const j=settle({...s,wind:{from:240,knots}}).jets[0];assert.ok(end(j).every(Number.isFinite)&&j.length>.7&&Math.abs(end(j)[2])<=j.source.longest,"knots "+knots);}
});
test("it follows the way of the aircraft: turned another way the same wind bends it to the other side, speed lays it aft",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);const wind={from:90,knots:15},going=motion=>settle({...s,wind,motion:{...s.motion,...motion}});
  const stand=end(going({}).jets[0]),turned=end(going({heading:s.motion.heading+Math.PI}).jets[0]);assert.ok(Math.abs(stand[2])>1&&turned[2]*stand[2]<0,`half a turn: ${stand[2]}, ${turned[2]}`);
  const fast=going({phase:"roll",groundSpeed:60}),slow=going({phase:"taxi",groundSpeed:8});assert.equal(fast.speed,60);
  near(fast.air[0]-slow.air[0],52,1e-9,"own speed");near(going({phase:"pushback",groundSpeed:1}).air[0]+1,going({}).air[0],1e-9,"backwards");
  assert.ok(Math.abs(end(fast.jets[0])[2])<Math.abs(end(slow.jets[0])[2])+1e-9&&fast.jets.every(j=>Number.isFinite(j.length)));
});
test("before the lamps of the night three quarters of it are left",()=>{
  assert.equal(keptAt(0),1);assert.equal(keptAt(1),NIGHT_KEEPS);assert.equal(keptAt(3),NIGHT_KEEPS);near(NIGHT_KEEPS,.75,.05,"three quarters");
  assert.ok(keptAt(.5)<1&&keptAt(.5)>NIGHT_KEEPS);
});
test("rain leaves less than half of it",()=>{
  const s=onGroundPower();press(s,"APUMasterBtn","APUStartBtn");run(s,RUNS);
  assert.ok(settle(s,{rain:true}).jets[0].angle<settle(s).jets[0].angle*.5);
});
test("the angle follows the density of air and is said to be larger than life",()=>{
  assert.equal(bending(0),0);assert.ok(bending(100)>bending(50)&&bending(500)<5*bending(100));
  assert.ok(bending(480)<1.2e-3,"below about a thousandth, as calculated");assert.ok(MAGNIFIED>1);
  assert.match(fs.readFileSync(new URL("../src/haze-logic.mjs",import.meta.url),"utf8"),/larger than life\. 示意/);
});
// A camera at the origin that looks along -z, 90 degrees up and down.
const VIEW=[1,0,0,0, 0,1,0,0, 0,0,-1,-1, 0,0,-2,0];
const jet=(from,along=[1,0,0])=>({shown:true,length:4,bend:[0,0,0],source:{from,along,radius:.2,spread:.1}});
test("only the part of the picture behind the hot air is drawn again",()=>{
  const r=[];
  assert.equal(coveredBy([jet([-2,0,-10])],VIEW,[1,1],r),true);assert.ok(r[0]<-.2&&r[0]>-.4&&r[2]>.2&&r[2]<.4&&r[1]<-.02&&r[3]<.2,""+r);assert.ok(r[4]>9&&r[4]<9.9,"what stands before it is left out: "+r[4]);
  assert.equal(coveredBy([jet([-2,0,10])],VIEW,[1,1],r),false,"behind the camera");
  assert.equal(coveredBy([jet([40,0,-10])],VIEW,[1,1],r),false,"beside the picture");
  assert.equal(coveredBy([jet([-2,0,0])],VIEW,[1,1],r),true);assert.deepEqual(r,[-1,-1,1,1,0],"the camera stands in it");
  assert.equal(coveredBy([{...jet([-2,0,-10]),shown:false}],VIEW,[1,1],r),false);
});
test("the second picture stays inside the screen and inside its budget",()=>{
  for(const rect of [[-1,-1,1,1],[-.2,-.1,.3,.2],[.9,.9,1,1],[-1,.2,-.95,.3]])for(const [w,h] of [[1828,822],[822,1828],[641,359]]){
    const p=pictureSize(rect,w,h,.18);assert.ok(p.x>=0&&p.y>=0&&p.x+p.width<=w&&p.y+p.height<=h&&p.width>0&&p.height>0,JSON.stringify(p));
    assert.ok(p.width*p.height*p.scale**2<=.18*w*h+1);
    assert.ok(p.x<=(rect[0]+1)/2*w&&p.x+p.width>=Math.min(w,(rect[2]+1)/2*w));
  }
  assert.equal(pictureSize([-.2,-.1,.2,.1],1828,822,.18).scale,1,"sharp as the picture itself where it is small");
});
test("the swirls repeat without a seam, push nowhere on the whole, and are the same every time",()=>{
  let q=4711;const random=()=>(q=q*16807%2147483647)/2147483647,n=64,d=swirls(n,random);
  let sum=0,step=0,seam=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*2;sum+=d[k]+d[k+1];if(x)step=Math.max(step,Math.abs(d[k]-d[k-2]));else seam=Math.max(seam,Math.abs(d[k]-d[k+2*n-2]));}
  near(sum/d.length,127.5,1.5,"mean");assert.ok(seam<=step,`seam ${seam}, ordinary step ${step}`);
  q=4711;assert.deepEqual(swirls(n,random),d);
});
test("no haze is painted: the shader only shows what lies behind",()=>{
  const code=fs.readFileSync(new URL("../src/haze.mjs",import.meta.url),"utf8"),fragment=code.slice(code.indexOf("const FRAGMENT"),code.indexOf("/** A closed tube"));
  assert.match(fragment,/gl_FragColor=vec4\(c\/max\(count,1\.\)\*lines,/);
  // Bent light also makes it a little brighter or darker, the same for all three colours: a single number around 1, never a colour of its own.
  assert.match(fragment,/float lines=1\.\+clamp\(.*,-1\.,1\.\)\*\$\{LINES/);assert.ok(Number(code.match(/const LINES=([.\d]+)/)[1])<=.2);assert.equal((fragment.match(/vec3 c=/g)||[]).length,1);
  assert.match(code,/low:0/);
  assert.equal(initialState().apuAvailable,false);
});
