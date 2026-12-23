// SPDX-License-Identifier: GPL-2.0-only
// Keeps new files readable and the words in the interface the same everywhere.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root=new URL("../",import.meta.url),read=f=>fs.readFileSync(new URL(f,root),"utf8");
const filesIn=(folder,ending)=>fs.readdirSync(new URL(folder,root)).filter(f=>ending.test(f)).map(f=>folder+f);
const MAX_LINE=260;
// Files with denser lines from before this rule, and drawing tables of the asset scripts. They may shrink; add no more.
const DENSE=new Set(["scripts/bake-surface.mjs","scripts/build-terrain.mjs","src/environment-shaders.mjs","src/environment.mjs"]);

test("new files have lines that fit on a screen",()=>{
  for(const f of ["src/","scripts/","scripts/aircraft/","scripts/ground/","scripts/land/"].flatMap(folder=>filesIn(folder,/\.mjs$/))){
    const long=read(f).split("\n").findIndex(line=>line.length>MAX_LINE);
    if(DENSE.has(f))assert.ok(long>=0,f+" is readable now: take it off the list");
    else assert.ok(long<0,f+":"+(long+1)+" is too long, break it up");
  }
});
test("one thing has one name in the interface and the manual",()=>{
  const WORDS=[[/發動機/,"引擎"],[/擋輪塊|輪檔/,"輪擋"],[/著陸燈/,"降落燈"],[/後推時/,"推出時"]];
  for(const f of ["index.html","docs/MANUAL.zh-TW.md",...filesIn("src/",/\.mjs$/)]){
    const text=read(f);
    for(const [wrong,right] of WORDS)assert.doesNotMatch(text,wrong,f+": write "+right);
  }
});
test("every picture of the documents is used, and every picture that is used exists",()=>{
  const used=new Set(["README.md",...filesIn("docs/",/\.md$/)].flatMap(f=>[...read(f).matchAll(/images\/([\w-]+\.jpg)/g)].map(m=>m[1])));
  assert.deepEqual([...used].sort(),fs.readdirSync(new URL("docs/images/",root)).sort());
});
test("nothing that sticks or floats over the 3D picture is painted in one opaque colour",()=>{
  // Chromium would leave out a part of the picture, and the wrong one: a black band where nothing covers it.
  const css=read("styles.css").replace(/\/\*[^]*?\*\//g,"").replace(/@media[^{]*\{|@keyframes[^{]*\{/g,""),found=[];
  for(const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
    const [,colour]=/(?:^|;)background(?:-color)?:(#[0-9a-f]{3,6}|var\(--[\w-]+\))(?:;|$)/.exec(body)||[];
    if(!colour||!/position:(absolute|sticky|fixed)/.test(body)||/::?(before|after)/.test(selector)||/^\.(gate|noscript)\b/.test(selector.trim()))continue; // the pages before the cockpit cover all of it
    if(!/^var\(--(sheet|dock)-bg\)$/.test(colour))found.push(selector.trim()+" "+colour);
  }
  assert.deepEqual(found,[]);
  for(const [,,alpha] of css.matchAll(/--(sheet|dock)-bg:rgb\([\d ]+\/([\d.]+)\)/g))assert.ok(Number(alpha)<1);
  assert.equal([...css.matchAll(/--(sheet|dock)-bg:rgb\(/g)].length,4,"by day and after dark");
});
test("text can be read in bright sunlight: at least 4.5 to 1, by day and after dark",()=>{
  const css=read("styles.css"),block=start=>Object.fromEntries([...css.slice(css.indexOf(start)).split("}")[0].matchAll(/(--[\w-]+):(#[0-9a-f]{6})/g)].map(m=>[m[1],m[2]]));
  const day=block(":root{"),night={...day,...block(".deck[data-light=night]{")};
  const light=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>{const [low,high]=[light(a),light(b)].sort((x,y)=>x-y);return (high+.05)/(low+.05);};
  const ON={"--plate-hi":["--engraved","--state"],"--plate":["--engraved","--state"],"--cap":["--engraved","--act"],"--sheet":["--engraved","--soft","--act","--green","--amber"],
    "--night":["--engraved","--soft","--act","--green"],"--glass-hi":["--engraved","--soft","--state","--green","--amber","--blue"],"--act-deep":["--ink"],
    "--act-hi":["--ink"],"--on":["--on-ink"],"--on-hi":["--on-ink"],"--glass":["--readout","--green","--amber"]};
  for(const [name,colours] of Object.entries({day,night}))for(const [ground,texts] of Object.entries(ON))for(const text of texts)
    assert.ok(contrast(colours[ground],colours[text])>=4.5,name+": "+text+" on "+ground+" is "+contrast(colours[ground],colours[text]).toFixed(1));
});
test("nothing glows, and what leads the eye moves once",()=>{
  const css=read("styles.css"),shadows=[...css.matchAll(/(?:text-shadow|--name-light):([^;}]*)/g)].map(m=>m[1]);
  // 0 0 2px is the light of a name on the panel after dark.
  for(const value of shadows)for(const [,blur] of value.matchAll(/0 0 (\d+)px/g))assert.ok(Number(blur)<=2,"a glow: "+value);
  assert.doesNotMatch(css,/drop-shadow|animation:[^;}]*\b(?:infinite|[2-9]|\d\d)[;}]/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\*,:before,:after\{animation:none!important/);
});
