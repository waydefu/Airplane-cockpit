// SPDX-License-Identifier: GPL-2.0-only
// Keeps the promises of docs/ARCHITECTURE.zh-TW.md: who may depend on whom, module size, and a complete module list.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const folder=new URL("../src/",import.meta.url);
const modules=new Map(fs.readdirSync(folder).filter(f=>f.endsWith(".mjs")).map(f=>[f,fs.readFileSync(new URL(f,folder),"utf8")]));
const statics=text=>[...text.matchAll(/^\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']/gm)].map(m=>m[1]);
const dynamic=text=>[...text.matchAll(/import\(["']([^"']+)["']\)/g)].map(m=>m[1]);
const imports=new Map([...modules].map(([f,text])=>[f,[...statics(text),...dynamic(text)]]));
const local=f=>imports.get(f).filter(i=>i.startsWith("./")).map(i=>i.slice(2));

test("imports exist and form no cycle",()=>{
  const done=new Set();
  const visit=(f,path)=>{
    assert.ok(modules.has(f),path.at(-1)+" imports missing "+f);
    assert.ok(!path.includes(f),"cycle: "+[...path,f].join(" > "));
    if(done.has(f))return;
    for(const next of local(f))visit(next,[...path,f]);
    done.add(f);
  };
  for(const f of modules.keys())visit(f,[]);
});
test("rules and tables stay free of three.js, the page and the modules that draw",()=>{
  const pure=f=>/-logic\.mjs$|^controls|^sim\.mjs$/.test(f);
  const reached=new Set(),visit=f=>{if(!reached.has(f)){reached.add(f);local(f).forEach(visit);}};
  [...modules.keys()].filter(pure).forEach(visit);
  for(const f of reached){
    assert.deepEqual(imports.get(f).filter(i=>!i.startsWith("./")),[],f);
    assert.doesNotMatch(modules.get(f),/\b(?:document|window)\./,f);
  }
});
test("modules stay readable in size",()=>{
  // Older modules above the limit may shrink but not grow. Do not add new ones.
  const older={"viewer.mjs":500,"displays-logic.mjs":430};
  for(const [f,text] of modules)assert.ok(text.split("\n").length<=(older[f]||400),f+" is too long: split it by purpose");
});
test("the module table of the architecture guide is complete",()=>{
  const guide=fs.readFileSync(new URL("../docs/ARCHITECTURE.zh-TW.md",import.meta.url),"utf8");
  const table=guide.slice(guide.indexOf("## 模組"),guide.indexOf("## 新增一個控制器"));
  const listed=[...table.matchAll(/`([\w-]+\.mjs)`/g)].map(m=>m[1]).sort();
  assert.deepEqual(listed,[...modules.keys()].sort());
});
