// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import * as L from "../src/environment-logic.mjs";
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||""} ${a} vs ${b}`);
const bearing=(e,n)=>(Math.atan2(e,n)/L.RAD+360)%360;
const root=new URL("../public/assets/rcss/",import.meta.url);

test("stand and runway follow the published RCSS data",()=>{
  assert.equal(L.STAND.icao,"RCSS");assert.equal(L.STAND.elevationFt,18);assert.equal(L.STAND.runwayBearing,92);
  assert.equal(L.STAND.runwayLength,2605);assert.equal(L.STAND.runwayWidth,60);
  // Midpoint of the published thresholds, seen from the stand and converted back.
  const mid=[(121+32/60+22.64/3600+121+33/60+55.53/3600)/2,(25+4/60+12.18/3600+25+4/60+8.89/3600)/2];
  const [a,b]=L.enuToRunway(...L.lonLatToEnu(...mid));near(a,-L.STAND.along,3);near(b,-L.STAND.right,3);
  const t10=L.enuToRunway(...L.lonLatToEnu(121+32/60+22.64/3600,25+4/60+12.18/3600));near(t10[0],-L.STAND.along-1302.5,8);
});
test("instruments get the magnetic heading, the scene stays true",()=>{
  assert.equal(L.STAND.trueHeadingDeg,150);assert.equal(L.magneticHeading(150),155);assert.equal(L.magneticHeading(357),2);assert.equal(L.magneticHeading(-3),2);
  const source=fs.readFileSync(new URL("../src/environment.mjs",import.meta.url),"utf8");
  assert.match(source,/info:Object\.freeze\(\{headingDeg:L\.magneticHeading\(STAND\.trueHeadingDeg\),trueHeadingDeg:STAND\.trueHeadingDeg/);
});
test("Taipei 101 stands at its true bearing and distance, inside the captain's windscreen",()=>{
  const [e,n]=L.lonLatToEnu(121.5649,25.0336),b=bearing(e,n),d=Math.hypot(e,n);
  near(b,162.5,1);near(d,3850,80);const rel=b-L.STAND.trueHeadingDeg;assert.ok(rel>5&&rel<20);
});
test("frames convert both ways and match the cockpit axes",()=>{
  for(const p of [[120,-40,3],[-900,2200,40]]){const w=L.enuToWorld(...p),q=L.worldToEnu(...w);q.forEach((x,i)=>near(x,p[i],1e-6));}
  for(const p of [[10,20],[-400,7]]){const q=L.enuToRunway(...L.runwayToEnu(...p));near(q[0],p[0],1e-9);near(q[1],p[1],1e-9);}
  const ahead=L.directionFromBearing(150,0);near(ahead[0],-1,1e-9);near(ahead[2],0,1e-9);
  const left=L.directionFromBearing(60,0);near(left[2],1,1e-9);
  const [x,,z]=L.enuToWorld(Math.sin(150*L.RAD),Math.cos(150*L.RAD),0);near(x,-1,1e-9);near(z,0,1e-9);
});
test("the sun rises in the east, culminates near noon and sets in the west",()=>{
  const am=L.sunPosition(6),noon=L.sunPosition(12),pm=L.sunPosition(18.2);
  assert.ok(am.elevation>2&&am.elevation<15&&am.bearing>60&&am.bearing<80);assert.ok(noon.elevation>83);assert.ok(pm.elevation>0&&pm.bearing>280&&pm.bearing<300);
  assert.ok(am.morning&&!pm.morning);assert.ok(L.sunPosition(0).elevation<-30);near(L.sunPosition(25).elevation,L.sunPosition(1).elevation,1e-9);
  near(Math.hypot(...pm.direction),1,1e-9);
});
test("light keys always sum to one and change smoothly",()=>{
  let last=null;for(let h=0;h<24;h+=.05){const w=L.keyWeights(h);near(w[0]+w[1]+w[2],1,1e-9);assert.ok(w.every(x=>x>=0));
    if(last&&L.sunPosition(h).elevation>0)w.forEach((x,i)=>assert.ok(Math.abs(x-last[i])<.05,"jump at "+h));last=w;}
  assert.ok(L.keyWeights(6)[0]>.99&&L.keyWeights(12)[1]>.99&&L.keyWeights(18)[2]>.99);
});
test("sky is finite, blue at noon, warm towards a low sun and dark at night",()=>{
  const d=new Float32Array(L.SKY_W*L.SKY_H*4),at=(i,j)=>[...d.slice((j*L.SKY_W+i)*4,(j*L.SKY_W+i)*4+3)];
  const noon=L.computeSky(12,d);assert.ok(d.every(Number.isFinite));const up=at(L.SKY_W-1,20);assert.ok(up[2]>up[0]*1.5);
  const dusk=L.computeSky(18.4,d),toSun=at(0,4);assert.ok(toSun[0]>toSun[2]*1.5);assert.ok(dusk.sunColor[0]>dusk.sunColor[2]*2);assert.ok(L.luma(noon.sunColor)>L.luma(dusk.sunColor));
  const night=L.computeSky(23,d);assert.ok(L.luma(night.ambient)<1e-3);assert.equal(L.luma(night.sunColor),0);
});
test("interior light covers day, night and every weather",()=>{
  for(const w of ["clear","cloudy","rain","fog","nonsense"])for(const h of [0,5.75,12,18.7,22]){const l=L.interiorLight(h,w);
    for(const k of ["sunColor","ambientColor","groundColor","sunDirection"]){assert.equal(l[k].length,3);assert.ok(l[k].every(Number.isFinite));}
    near(Math.hypot(...l.sunDirection),1,1e-6);assert.ok(l.sunIntensity>=0&&l.ambientIntensity>0);}
  assert.equal(L.interiorLight(22).isNight,true);assert.equal(L.interiorLight(12).isNight,false);assert.ok(L.interiorLight(12).sunIntensity>L.interiorLight(12,"rain").sunIntensity*5);
  assert.equal(L.lampFactor(12),0);assert.equal(L.lampFactor(22),1);
});
test("panorama packing is continuous and reversible",()=>{
  for(let r=-179;r<180;r+=.7){const u=L.panoU(r);assert.ok(u>=0&&u<1);near(((L.panoRel(u)-r+540)%360)-180,0,1e-6);}
  assert.ok((L.panoU(20)-L.panoU(19))>4*(L.panoU(170)-L.panoU(169)));
  const rings=L.groundRings(96);assert.equal(rings.length,97);assert.equal(rings[0],L.PANO.ground);for(let i=1;i<rings.length;i++)assert.ok(rings[i]<rings[i-1]);
  for(const v of [0,.3,.7,.95])near(L.cloudRow(L.cloudElevation(v)),v,1e-6);
  // Clouds are looked at from outside in every direction: the same share of the picture everywhere, one seam, at the same place.
  for(const rel of [-100,0,76,170,259.9]){near(L.cloudRel(L.cloudU(rel)),rel,1e-9);near(L.cloudU(rel+1)-L.cloudU(rel),1/360,1e-9);}
  assert.equal(L.cloudU(L.panoRel(0)),0);near(L.cloudU(L.panoRel(1)),1,1e-9);
  const s=L.sectorAngles(128,32);near(s[0],L.PANO.left,1e-9);near(s[128],L.PANO.right,1e-9);near(s[160]-s[0],360,1e-9);
});
test("the sky shows every part of the cloud picture once, where it was baked for",()=>{
  const turns=Array.from({length:81},(_,i)=>i/80),{position,uv,index}=L.skyDome(turns,26);assert.equal(index.length,80*26*6);
  // A column that shows more than its share squeezes the picture into streaks, as the last one once did with all of it.
  for(let k=0;k<index.length;k+=3){const u=index.slice(k,k+3).map(i=>uv[2*i]);assert.ok(Math.max(...u)-Math.min(...u)<.05,"triangle "+k/3);}
  for(let k=0;k<position.length/3;k++){
    const [x,,z]=position.slice(3*k,3*k+3),rel=Math.atan2(-z,-x)*180/Math.PI,off=(L.cloudRel(uv[2*k])-rel)%360;near((off+540)%360-180,0,1e-6);}
  for(let j=0;j<=26;j++)for(let c=0;c<3;c++)assert.equal(position[3*(j*81+80)+c],position[3*j*81+c],"closed without a gap");
});
test("clouds drift slowly, without a jump, and never far from the light they were baked for",()=>{
  assert.equal(L.cloudDrift(0),0);near(L.cloudDrift(60)*360,6,1e-9);let before=0,most=0;
  for(let s=0;s<=7200;s++){const now=L.cloudDrift(s)*360;assert.ok(Math.abs(now-before)<=.1001,"jump at "+s);most=Math.max(most,Math.abs(now));before=now;}
  assert.ok(most>45&&most<=60,String(most));
});
test("PAPI shows four reds from the ground and two whites on a 3 degree path",()=>{assert.equal(L.papiWhite(.3),0);assert.equal(L.papiWhite(3),2);assert.equal(L.papiWhite(5),4);});
test("traffic routes loop at constant speed",()=>{
  const r=L.makeRoute([[0,0],[10,0],[10,10],[0,10]]),o=[0,0,0];assert.equal(r.total,40);r.at(15,o);near(o[0],10,1e-9);near(o[1],5,1e-9);r.at(45,o);near(o[0],5,1e-9);r.at(-5,o);near(o[1],5,1e-9);
});
test("built assets match their manifest and stay inside the budget",()=>{
  const m=JSON.parse(fs.readFileSync(new URL("manifest.json",root)));assert.equal(m.draft,false);let total=0;
  for(const [name,size] of Object.entries(m.files)){assert.equal(fs.statSync(new URL(name,root)).size,size,name);total+=size;}
  assert.deepEqual(m.sha256,Object.fromEntries(Object.keys(m.files).map(name=>[name,createHash("sha256").update(fs.readFileSync(new URL(name,root))).digest("hex")])),"the page refuses files that differ from these hashes");
  // The pictures of the horizon are only fetched when the real ground cannot be had, and then take the place of the city.
  const instead=Object.keys(m.textures).filter(name=>name.startsWith("pano-")),sum=of=>instead.reduce((s,name)=>s+of(m.textures[name]),0);assert.equal(instead.length,3);
  assert.ok(total-sum(t=>t.bytes)<=9.5*1024*1024,"download "+total);const outside=m.textures.apron.gpuBytes; // loaded with the first outside view only
  assert.ok(m.textureBytes-outside-sum(t=>t.gpuBytes)<=45*1024*1024,"textures "+m.textureBytes);assert.ok(outside<=6*1024*1024);
  for(const [name,t] of Object.entries(m.textures)){assert.ok(m.files[name+".ktx2"],name);assert.ok(t.width<=8192&&t.height<=8192&&t.width%4===0&&t.height%4===0);}
  assert.equal(m.stand.trueHeadingDeg,L.STAND.trueHeadingDeg);assert.deepEqual(m.stand.runwayCentre,{...L.STAND.runwayCentre},"rebuild assets after moving the stand");
  assert.ok(fs.existsSync(new URL("NOTICE.txt",root)));
  assert.ok(m.elevationSources.every(s=>/^(srtm|gmted|etopo1)\//.test(s)),"only public domain elevation sources");
});
test("the pictures come out the same no matter which worker makes which part",()=>{
  // With one row of random numbers for each worker, a second build gave other files than the first.
  const text=fs.readFileSync(new URL("../scripts/build-terrain.mjs",import.meta.url),"utf8"),line=start=>text.split("\n").find(l=>l.startsWith(start));
  const make=new Function([line("function rng("),line("let chance="),line("const R01="),line("const seedFor="),"return {R01,seedFor};"].join("\n")),row=(w,job,from)=>{w.seedFor(job,from);return [w.R01(),w.R01(),w.R01()];};
  const one=make(),two=make();row(two,"pano",0);row(two,"city",64);
  assert.deepEqual(row(one,"city",128),row(two,"city",128));
  assert.equal(new Set([["city",0],["city",64],["city",128],["pano",0],["pano",64]].map(([job,from])=>row(one,job,from).join())).size,5);
  assert.match(text,/parentPort\.on\("message",\(\{job,args,a,b\}\)=>\{seedFor\(job,a\);JOBS\[job\]\(args,a,b\);/);assert.doesNotMatch(text,/Math\.random/);
});
