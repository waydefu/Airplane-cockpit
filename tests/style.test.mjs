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
