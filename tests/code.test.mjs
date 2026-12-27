// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {PARTS,LIBRARY,SHA256_FOR} from "../src/code.mjs";
const read=name=>fs.readFileSync(new URL("../src/"+name,import.meta.url),"utf8");
const sources=name=>[...read(name).matchAll(/^\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']/gm)].map(m=>m[1]);
const importsOf=name=>sources(name).filter(from=>from.startsWith("./")).map(from=>from.slice(2));
function reach(names,seen=new Set()){for(const n of names)if(!seen.has(n)){seen.add(n);reach(importsOf(n),seen);}return seen;}
const page=reach(["app.mjs"]),cockpit=reach(["viewer.mjs"]);

test("every module is fetched, with retries, before it is imported",()=>{
  const there={cockpit:page,outside:new Set([...page,...cockpit]),sound:page,radio:page,chatter:new Set([...page,...reach(["atc.mjs"])]),departure:new Set([...page,...cockpit]),walk:page,begin:page,depart:new Set([...page,...cockpit])};
  assert.deepEqual(Object.keys(PARTS),Object.keys(there));
  for(const [part,list] of Object.entries(PARTS)){
    assert.deepEqual([...list].sort(),[...reach([list[0]])].filter(n=>!there[part].has(n)).sort(),part);
    assert.match(read("code.mjs"),new RegExp(part+':\\(\\)=>import\\("\\./'+list[0].replace(".","\\.")+'"\\)'),"the first module of "+part+" is the one that is imported");
    for(const name of list)assert.doesNotMatch(read(name),/\bimport\(/,name+" imports something later, which could fail unseen");
  }
});
test("what is only seen from outside does not hold up the cockpit",()=>{
  for(const name of PARTS.outside)assert.ok(!page.has(name)&&!cockpit.has(name),name);
  assert.ok(PARTS.outside.includes("aircraft.mjs")&&PARTS.outside.includes("ground.mjs"));
});
test("the addons of three.js that the program imports are fetched with the cockpit",()=>{
  const used=new Set([...PARTS.cockpit,...PARTS.outside].flatMap(sources).filter(from=>from.startsWith("three/addons/")).map(from=>from.slice("three/addons/".length)));
  assert.ok(used.size>=4);for(const name of used)assert.ok(LIBRARY.includes(name),name+" is missing in src/code.mjs");
});
test("the page uses the small builds of one version of three.js",()=>{
  const map=JSON.parse(fs.readFileSync(new URL("../index.html",import.meta.url),"utf8").match(/<script type="importmap">([^]*?)<\/script>/)[1]).imports;
  // three.module.min.js imports ./three.core.js, which is the large build.
  assert.equal(map[new URL("three.core.js",map.three).href],new URL("three.core.min.js",map.three).href);
  assert.ok(map["three/addons/"].startsWith(map.three.split("/build/")[0]));
  assert.ok(map.three.includes("three@"+SHA256_FOR+"/"),"the checksums of the decoder in src/code.mjs belong to another version");
});
