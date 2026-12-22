// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {COCKPIT,SHA256_FOR} from "../src/code.mjs";
const read=name=>fs.readFileSync(new URL("../src/"+name,import.meta.url),"utf8");
const importsOf=name=>[...read(name).matchAll(/^import\s[^;]*?from\s*"\.\/([\w-]+\.mjs)"/gms)].map(m=>m[1]);
function reach(names,seen=new Set()){for(const n of names)if(!seen.has(n)){seen.add(n);reach(importsOf(n),seen);}return seen;}

test("every module of the 3D cockpit is fetched, with retries, before it is imported",()=>{
  const page=reach(["app.mjs"]),cockpit=[...reach(["viewer.mjs"])].filter(n=>!page.has(n));
  assert.deepEqual([...COCKPIT].sort(),cockpit.sort());
  for(const name of cockpit)assert.doesNotMatch(read(name),/\bimport\(/,name+" imports something later, which could fail unseen");
});
test("modules fetched on their own import nothing that could fail without a retry",()=>{
  const page=reach(["app.mjs"]);
  for(const name of ["audio.mjs","atc.mjs"])assert.deepEqual(importsOf(name).filter(n=>!page.has(n)),[],name);
});
test("the page uses the small builds of one version of three.js",()=>{
  const map=JSON.parse(fs.readFileSync(new URL("../index.html",import.meta.url),"utf8").match(/<script type="importmap">([^]*?)<\/script>/)[1]).imports;
  // three.module.min.js imports ./three.core.js, which is the large build.
  assert.equal(map[new URL("three.core.js",map.three).href],new URL("three.core.min.js",map.three).href);
  assert.ok(map["three/addons/"].startsWith(map.three.split("/build/")[0]));
  assert.ok(map.three.includes("three@"+SHA256_FOR+"/"),"the checksums of the decoder in src/code.mjs belong to another version");
});
