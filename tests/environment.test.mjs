// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import * as L from "../src/environment-logic.mjs";
import {STANDS,fromRunwayFrame} from "../src/airport-logic.mjs";
import {parkedAt,pointOf} from "../src/aircraft-size-logic.mjs";
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,`${msg||""} ${a} vs ${b}`);
const bearing=(e,n)=>(Math.atan2(e,n)/L.RAD+360)%360;
const root=new URL("../public/assets/rcss/",import.meta.url);

test("stand and runway follow the published RCSS data",()=>{
  assert.equal(L.STAND.icao,"RCSS");assert.equal(L.STAND.elevationFt,18);assert.equal(L.STAND.id,"88");near(L.STAND.runwayBearing,92.22,1e-9);
  assert.equal(L.STAND.runwayLength,2605);assert.equal(L.STAND.runwayWidth,60);
  // Midpoint of the published thresholds, seen from the stand and converted back.
  const mid=[(121+32/60+22.64/3600+121+33/60+55.53/3600)/2,(25+4/60+12.18/3600+25+4/60+8.89/3600)/2];
  const [a,b]=L.enuToRunway(...L.lonLatToEnu(...mid));near(a,-L.STAND.along,3);near(b,-L.STAND.right,3);
  const t10=L.enuToRunway(...L.lonLatToEnu(121+32/60+22.64/3600,25+4/60+12.18/3600));near(t10[0],-L.STAND.along-1302.5,1);near(t10[1],-L.STAND.right,1);
  // The published place of stand 88 is where its nose wheel stands, 5 m behind the flight deck.
  const [ahead,right]=L.enuToRunway(...L.lonLatToEnu(121+33/60+12.0/3600,25+4/60+1.6/3600));near(ahead,0,30,"stand");near(right,0,30,"stand");
});
test("one conversion between the runway frame and the axes of a scene, with its turn",()=>{
  // The scene as it was until 2026: laid out along 92 degrees, where the runway runs along 92.22. By hand: threshold 28 lies 1302.5 m
  // from the middle, turned by .22 degrees 1302.49 m along and 5.00 m to the right, less the place of the stand.
  const before={runwayBearing:92,runwayLength:2605,along:60,right:300},[a,b]=L.runwayToScene([2605,0],before);
  near(a,1302.49-60,.02);near(b,5.001-300,.02);near(L.runwayToScene([0,0],before)[1],-5.001-300,.02);
  for(const stand of [before,L.STAND])for(const p of [[-3000,-790],[1302,-383],[5000,340]]){const q=L.sceneToRunway(L.runwayToScene(p,stand),stand);near(q[0],p[0],1e-6);near(q[1],p[1],1e-6);}
  // Our scene lies along the runway itself, around the flight deck of the aircraft on stand 88.
  const deck=pointOf(parkedAt(STANDS["88"]),15.34);L.runwayToScene(deck).forEach(x=>near(x,0,1e-6));
  const [p,q]=[[100,-300],[2500,-300]].map(x=>L.runwayToScene(x));near(q[0]-p[0],2400,1e-9);near(q[1],p[1],1e-9);
  // The same place by way of latitude and longitude, as the real ground has it.
  // The published places of the thresholds give the same bearing to a hundredth of a degree, half a metre out here; the turn would be 11.
  for(const at of [[0,0],[2605,0],[1295,-383],[4200,0]]){const [lat,lon]=fromRunwayFrame(at),[x,y]=L.enuToRunway(...L.lonLatToEnu(lon,lat)),want=L.runwayToScene(at);near(x,want[0],.6);near(y,want[1],.6);}
});
test("instruments get the magnetic heading, the scene stays true",()=>{
  near(L.STAND.trueHeadingDeg,182.22,1e-9);near(L.magneticHeading(L.STAND.trueHeadingDeg),187.22,1e-9);assert.equal(L.magneticHeading(150),155);assert.equal(L.magneticHeading(357),2);assert.equal(L.magneticHeading(-3),2);
  const source=fs.readFileSync(new URL("../src/environment.mjs",import.meta.url),"utf8");
  assert.match(source,/info:Object\.freeze\(\{headingDeg:L\.magneticHeading\(STAND\.trueHeadingDeg\),trueHeadingDeg:STAND\.trueHeadingDeg/);
});
test("Taipei 101 stands at its true bearing and distance, left of the nose, inside the captain's windows",()=>{
  const [e,n]=L.lonLatToEnu(121.5649,25.0336),b=bearing(e,n),d=Math.hypot(e,n);
  near(b,162.5,1);near(d,3886,60);const rel=b-L.STAND.trueHeadingDeg;near(rel,-19.7,1);assert.ok(rel>L.PANO.left&&rel<L.PANO.right);
});
test("frames convert both ways and match the cockpit axes",()=>{
  for(const p of [[120,-40,3],[-900,2200,40]]){const w=L.enuToWorld(...p),q=L.worldToEnu(...w);q.forEach((x,i)=>near(x,p[i],1e-6));}
  for(const p of [[10,20],[-400,7]]){const q=L.enuToRunway(...L.runwayToEnu(...p));near(q[0],p[0],1e-9);near(q[1],p[1],1e-9);}
  const nose=182.22,ahead=L.directionFromBearing(nose,0);near(ahead[0],-1,1e-9);near(ahead[2],0,1e-9);
  const left=L.directionFromBearing(nose-90,0);near(left[2],1,1e-9);
  const [x,,z]=L.enuToWorld(Math.sin(nose*L.RAD),Math.cos(nose*L.RAD),0);near(x,-1,1e-9);near(z,0,1e-9);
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
test("in the twilight the lamps rule until the sky has become as bright, and go out only with the day",()=>{
  // 3.4 lux where civil twilight begins, 400 at sunrise; a stand has 20.
  near(L.skyLux(-6),3.4,1e-9);near(L.skyLux(0),400,1e-9);assert.ok(L.skyLux(-3)>25&&L.skyLux(-3)<50);
  const sky=.07,ground=h=>L.lampsOnGround(h,sky)*L.STAND_LIGHT.level;
  for(const h of [0,3,4.3,4.6,21])assert.equal(L.lampsOnGround(h,.043),1,"night, "+h);
  // Before the picture of the sky has come, or when it never does, nothing says how bright the sky is shown: the lamps are as bright as they are switched on.
  for(let h=0;h<24;h+=.05)assert.equal(L.lampsOnGround(h,null),L.lampFactor(h),"no picture of the sky, "+h);
  assert.ok(ground(4.95)>1.8*sky,"5 degrees below the horizon the lamps rule");assert.ok(ground(5.05)>1.3*sky);assert.ok(ground(5.2)<ground(5.05));
  for(let h=6.5;h<=17.5;h+=.25)assert.equal(L.lampsOnGround(h,.2),0,"day, "+h);
  let last=1;for(let h=4.3;h<6;h+=1/60){const now=L.lampsOnGround(h,sky);assert.ok(now<=last+1e-9&&last-now<.1,"no jump at "+h);last=now;}
});
test("under clouds the picture is exposed longer, as a camera does, and only by day",()=>{
  // Measured on the picture: the apron under clouds has to come near the one in the sun (L 55 to 65 against 55).
  for(const h of [9,11,14]){
    const clear=L.exposureFor(h);for(const w of ["few","scattered"])assert.equal(L.exposureFor(h,w),clear,w);
    assert.ok(L.exposureFor(h,"broken")<clear*1.1,"half a sky of clouds is still a day with sun");
    assert.ok(L.exposureFor(h,"cloudy")>clear*2.1,"cloudy at "+h);assert.ok(L.exposureFor(h,"cloudy")<clear*3,"not so long that white paint loses its form");
  }
  for(const h of [21.5,0,3])for(const w of Object.keys(L.WEATHERS))assert.equal(L.exposureFor(h,w),L.exposureFor(h),"night, "+w);
  for(const w of ["cloudy","rain","fog"]){let last=L.exposureFor(4,w);for(let h=4;h<21;h+=1/60){const now=L.exposureFor(h,w);assert.ok(Math.abs(now/last-1)<.04,w+" jumps at "+h);last=now;}}
});
test("while the sun is low the clouds change the exposure as before, or the flight deck, which is measured against it, would go dark",()=>{
  for(const w of ["cloudy","rain","fog"]){
    const o=L.WEATHERS[w].overcast;for(const el of [-8,0,3,5])assert.equal(L.longerUnderCloud(o,el),1,w+" at "+el);
    assert.ok(L.longerUnderCloud(o,40)>1.7);let last=1;for(let el=0;el<=90;el++){const now=L.longerUnderCloud(o,el);assert.ok(now>=last);last=now;}
  }
  for(const el of [0,20,80])assert.equal(L.longerUnderCloud(0,el),1,"no clouds");
});
test("panorama packing is continuous and reversible",()=>{
  for(let r=-179;r<180;r+=.7){const u=L.panoU(r);assert.ok(u>=0&&u<1);near(((L.panoRel(u)-r+540)%360)-180,0,1e-6);}
  assert.ok((L.panoU(20)-L.panoU(19))>4*(L.panoU(170)-L.panoU(169)));
  const rings=L.groundRings(96);assert.equal(rings.length,97);assert.equal(rings[0],L.PANO.ground);for(let i=1;i<rings.length;i++)assert.ok(rings[i]<rings[i-1]);
  const s=L.sectorAngles(128,32);near(s[0],L.PANO.left,1e-9);near(s[128],L.PANO.right,1e-9);near(s[160]-s[0],360,1e-9);
});
test("the climb leads out of the fog into clouds and over them into the sun",()=>{
  assert.equal(L.weatherAt("fog"),L.WEATHERS.fog);const out=L.weatherAt("fog",[1,0]),over=L.weatherAt("rain",[0,1]);
  near(out.sun,L.WEATHERS.cloudy.sun,1e-9);near(out.visibility,L.WEATHERS.cloudy.visibility,1e-6);assert.equal(over.rain,0);near(over.sun,1,1e-9);assert.equal(over.wet,1,"the ground stays wet");
  assert.ok(L.weatherAt("clear",[0,1]).visibility>=L.WEATHERS.clear.visibility);
  const c=L.hueOf([.9,.5,.2],[.3,.3,.3],1);near(L.luma(c),.3,1e-9);assert.ok(c[0]>c[2]*4);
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
  const three=part=>{const names=Object.keys(m.textures).filter(name=>name.startsWith(part));assert.equal(names.length,3);return of=>names.reduce((s,name)=>s+of(m.textures[name]),0);},sum=three("pano-"),city=three("city-");
  assert.ok(total<=9*1024*1024,"download with both "+total);
  assert.ok(total-sum(t=>t.bytes)<=8.5*1024*1024,"download "+total);const outside=m.textures.apron.gpuBytes; // loaded with the first outside view only
  assert.ok(m.textureBytes-outside-sum(t=>t.gpuBytes)<=45*1024*1024,"textures "+m.textureBytes);assert.ok(outside<=6*1024*1024);
  assert.ok(m.textureBytes-outside-city(t=>t.gpuBytes)<=45*1024*1024,"textures without the real ground"); // environment.mjs lets go of the city then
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
  // What a worker is given, it has to be allowed to keep: a constant there stopped every build at its first worker.
  const names=/\(\{([\w,]+)\}=workerData\.ctx\)/.exec(text)[1].split(",");assert.ok(names.length>5);
  for(const name of names)assert.match(text,new RegExp("^let [^;]*\\b"+name+"\\b","m"),name+" cannot be set");
});
test("the pictures of the ground hold concrete as a pure grey, and the shader gives it its colour back",()=>{
  const read=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8"),builder=read("scripts/build-terrain.mjs");
  assert.match(builder,/const writeSurface=.*v\/L\.CONCRETE_TINT\[c\]/);assert.equal(builder.match(/writeSurface\(out,/g).length,2,"the wide picture and the sharp one"); // they are mixed in one shader
  assert.equal(read("src/environment-shaders.mjs").match(/vec3 alb=a\.rgb\*vec3\(\$\{L\.CONCRETE_TINT\.map/g)?.length,1);
  const [r,g,b]=L.CONCRETE_TINT;assert.ok(r===1&&g<r&&b<g,"warm, and never brighter than the picture");
});
