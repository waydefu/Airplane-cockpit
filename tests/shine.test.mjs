import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {PAINT,POLISHED,SHINE_AGAIN,SHINE_SIZE,TUBE_FROM,UNDERNEATH,groundTone} from "../src/outside-shine-logic.mjs";
import {OUR_STAND,POINTS} from "../src/airport-logic.mjs";
import {GLARE,GRAIN,crackPattern,stonePattern} from "../src/ground-grain-logic.mjs";

const read=name=>fs.readFileSync(new URL("../"+name,import.meta.url),"utf8"),random=q=>()=>(q=q*16807%2147483647)/2147483647;
const mean=(d,from,step)=>{let s=0,n=0;for(let i=from;i<d.length;i+=step,n++)s+=d[i];return s/n;};

test("the cheapest quality has neither the small picture of the sky nor the grain of the ground",()=>{
  assert.equal(SHINE_SIZE.low,0);
  assert.match(read("src/ground-grain.mjs"),/uFine\.value=id==="low"\?0:id==="high"\?2:1;if\(id==="low"/);
  assert.match(read("src/aircraft.mjs"),/if\(tier!=="low"\)[^\n]*polish\(/);
  for(const [file,count] of [["src/pavement.mjs",2],["src/environment-shaders.mjs",1]])assert.ok(read(file).split("uFine>.5").length-1>=count,file+" asks before it adds grain");
  assert.match(read("src/environment-outside.mjs"),/if\(uFine>\.5/);
});
test("the medium quality, which most phones have, saves the readings that cost most",()=>{
  const grain=read("src/ground-grain.mjs"),shine=read("src/outside-shine.mjs"),paint=read("src/outside-material.mjs");
  assert.match(grain,/if\(uFine>1\.5\)\{a=texture2D\(uStones[^\n]*\n\s*else\{if\(level<[\d.]+\)a=mix\(textureLod\(/,"it chooses the smaller copy itself, and only near the eye");
  const simple=/if\(shine<1\.5\)\{([^]*?return[^;]*;)/.exec(shine)[1];
  assert.equal(simple.split("texture(shadowMap").length-1,1,"one reading of the shadow");assert.doesNotMatch(simple,/uApron/,"and none of the apron");
  assert.match(paint,/metal>\.5&&\(shine>1\.5\|\|rough<\.35\)/,"fan blades keep the plain gradient");
});
test("all of it together takes less than 2 MB on the GPU, and the sky is not drawn anew in every picture",()=>{
  const small=x=>x*4/3,bytes=small(SHINE_SIZE.high**2*8)+small(GRAIN.stones**2*4)+small(GRAIN.lines**2);
  assert.ok(bytes<2e6,"bytes "+bytes);assert.ok(SHINE_SIZE.medium<SHINE_SIZE.high);
  assert.ok(SHINE_AGAIN.light>=.1&&SHINE_AGAIN.clouds>=1);
});
test("paint is recognised by the value that the model writes, and no metal of the model has it",()=>{
  const model=read("scripts/aircraft/model.mjs");
  assert.ok(model.includes(String(PAINT.was).replace(/^0/,"")),"the model still writes "+PAINT.was);
  assert.ok(PAINT.rough<PAINT.belly&&PAINT.belly<PAINT.was);
  for(const [,rough,metal] of POLISHED)assert.ok(metal>.5&&Math.abs(rough-PAINT.was)>.02);
  assert.ok(POLISHED[0][0].test("NLGSlidingTubeAxle")&&POLISHED[0][0].test("MLGSlidingTubeAxleL")&&!POLISHED[0][0].test("NLGWheels"));
  assert.ok(TUBE_FROM>.25,"the axle of a main leg is about 0.2 m thick");
});
test("hidden faces that look down get daylight back from the apron, and never more than open ones",()=>{
  const paint=read("src/outside-material.mjs"),term=/\+daylight\*\(\(\.5-\.5\*n\.y\)\*\(1\.-open\)\*\$\{UNDERNEATH\.toFixed\(3\)\}\)/;
  assert.match(paint,/if\(shiny\)\{groundColor\*=groundTone;daylight\*=groundTone;\}/,"asphalt sends back less than concrete, to hidden faces as well");
  assert.match(paint,term,"the lamps of the stand are in groundLamp");
  // With what the occlusion leaves it is never more than an open face gets.
  for(let open=0;open<=1;open+=.1)assert.ok(open+(1-open)*UNDERNEATH<=1);assert.ok(UNDERNEATH>.3);
});
test("the belly shows pale concrete on the stand and dark asphalt on the runway",()=>{
  assert.equal(groundTone(OUR_STAND.v),1);assert.equal(groundTone(POINTS.N1.v),1);assert.ok(groundTone(0)<.5);
  let last=0;for(let v=0;v<300;v+=5){const t=groundTone(v);assert.ok(t>=last&&t===groundTone(-v));last=t;}
});
test("far away the patterns average to nothing: neither lighter nor darker, no direction, and few cracks",()=>{
  const stones=stonePattern(GRAIN.stones,random(5)),cracks=crackPattern(GRAIN.lines,random(77));
  for(const channel of [0,1,2])assert.ok(Math.abs(mean(stones,channel,4)-128)<2,"channel "+channel+" "+mean(stones,channel,4));
  const share=mean(cracks,0,1)/255;assert.ok(share>.002&&share<.03,"cracks "+share);
});
test("the patterns repeat without a seam",()=>{
  const size=GRAIN.stones,d=stonePattern(size,random(5)),tone=(x,y)=>d[(y*size+x)*4+2];let across=0,inside=0;
  for(let y=0;y<size;y++){across+=Math.abs(tone(0,y)-tone(size-1,y));inside+=Math.abs(tone(100,y)-tone(101,y));}
  assert.ok(across<inside*1.6,`${across} over the edge, ${inside} inside`);
  const n=GRAIN.lines,c=crackPattern(n,random(77));let edge=0,all=0;
  for(let y=0;y<n;y++){edge+=Math.abs(c[y*n]-c[y*n+n-1]);for(let x=1;x<n;x++)all+=Math.abs(c[y*n+x]-c[y*n+x-1]);}
  assert.ok(edge<=6*all/(n-1)+255,`${edge} over the edge, ${all/(n-1)} on average`);
});
test("no part of the scene is drawn a second time for the reflections",()=>{
  const shine=read("src/outside-shine.mjs");
  assert.equal(shine.split("renderer.render(").length-1,1);assert.match(shine,/renderer\.render\(scene,camera\)/);
  assert.equal(shine.split("scene.add(").length-1,1);
});
test("the glare of the ground has a limit, for the sun and for the masts",()=>{
  const grain=read("src/ground-grain.mjs");assert.match(grain,/float atMost\(float x,float most\)\{return x\/\(1\.\+x\/most\);\}/);
  const used=grain.match(/[^ ]*sheen\(o,v,[^;]*;/g).filter(line=>line.includes("shine_")||line.includes("atMost"));assert.equal(used.length,2);
  for(const line of used)assert.match(line,/atMost\(.*GLARE\.(sun|lamp)/);
  assert.ok(GLARE.lamp<=.2&&GLARE.sun<=.6,"more, and it is a white sheet again");
});
