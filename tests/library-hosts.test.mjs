// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {registerHooks} from "node:module";
import {LIBRARY,PARTS} from "../src/code.mjs";
import {VERSION,decoderAddress,fetchDecoder,outsideFiles} from "../src/library-hosts.mjs";
const root=new URL("../",import.meta.url),read=name=>fs.readFileSync(new URL(name,root)),sha=data=>createHash("sha256").update(data).digest("hex");
const map=JSON.parse(read("index.html").toString().match(/<script type="importmap">([^]*?)<\/script>/)[1]).imports;
const folder="public/vendor/three-"+VERSION+"/",about=JSON.parse(read(folder+"three.json"));

test("three.js comes from this site, in one version",()=>{
  assert.equal(map.three,"./src/three.mjs?three="+VERSION);assert.equal(map["three/core"],"./"+folder+"three.core.min.js");assert.equal(map["three/addons/"],"./"+folder+"jsm/");
  assert.equal(about.package,"three@"+VERSION);
  assert.deepEqual(Object.keys(about.files).sort(),["three.core.min.js",...LIBRARY.map(f=>"jsm/"+f)].sort());
  for(const [name,f] of Object.entries(about.files)){const data=read(folder+name);assert.equal(data.length,f.bytes,name);assert.equal(sha(data),f.sha256,name);}
});
test("the licences of all that is built in are published with it",()=>{
  const notice=read(folder+"NOTICE.txt").toString();assert.match(read(folder+"LICENSE").toString(),/three\.js authors[^]*Permission is hereby granted/);
  for(const words of [/earcut[^]*Mapbox/,/ktx-parse[^]*Don McCurdy/,/BSD License[^]*Yann Collet/,/meshoptimizer[^]*Arseny Kapoulkine/])assert.match(notice,words);
});
test("what this site may not distribute is not in it",()=>{
  assert.deepEqual(fs.readdirSync(new URL("public/vendor/",root)),["three-"+VERSION]);
  const there=fs.readdirSync(new URL("public/vendor/",root),{recursive:true}).map(String);
  assert.deepEqual(there.filter(f=>/basis|three\.module|wasm$/.test(f)),[]);
  for(const f of there.filter(f=>f.endsWith(".js")))assert.doesNotMatch(read("public/vendor/"+f).toString(),/google\/filament|glTF-Sample-Viewer/,f);
});
test("the curve whose licence does not fit is taken out of the core, and nothing here needs it",async()=>{
  const core=read(folder+"three.core.min.js").toString();
  // Names of the methods and of the class: terser keeps the first, the error of the placeholder the second.
  assert.doesNotMatch(core,/initCatmullRom|initNonuniformCatmullRom|centripetal|curveType/);assert.match(core.slice(0,400),/changed: CatmullRomCurve3 taken out/);
  assert.match(about.files["three.core.min.js"].changed,/CatmullRomCurve3/);assert.match(read(folder+"NOTICE.txt").toString(),/modified version of three\.js/);
  // The part that draws passes every name of the core on, so the name has to stay; whoever uses it is told why it does nothing.
  const {CatmullRomCurve3}=await import(new URL(folder+"three.core.min.js",root));assert.throws(()=>new CatmullRomCurve3([]),/taken out of this copy of three\.js/);
  const own=["src/","tests/",folder+"jsm/"].flatMap(d=>fs.readdirSync(new URL(d,root),{recursive:true}).map(f=>d+f)).filter(f=>/\.m?js$/.test(f)&&!f.endsWith("library-hosts.test.mjs"));
  assert.ok(own.length>LIBRARY.length);for(const f of own)assert.doesNotMatch(read(f).toString(),/CatmullRom/,f);
});
test("the rest has two pinned sources, and both get the same core",()=>{
  const files=outsideFiles();assert.equal(files.length,3);
  for(const {url,others,sha256} of files){
    assert.match(sha256,/^[0-9a-f]{64}$/);assert.equal(others.length,1);
    assert.deepEqual([url,...others].map(u=>new URL(u).host),["cdn.jsdelivr.net","unpkg.com"]);
    for(const u of [url,...others])assert.ok(u.includes("/three@"+VERSION+"/"),u);
    // build/three.module.js asks for ./three.core.js beside it.
    if(url.endsWith("three.module.js"))for(const u of [url,...others])assert.equal(map[new URL("three.core.js",u).href],map["three/core"]);
  }
});
test("the checksums belong to this version of three.js",()=>{
  // scripts/build-three.mjs writes them down from the package whose integrity it has checked.
  assert.deepEqual(Object.fromEntries(outsideFiles().map(f=>[f.url.split("@"+VERSION+"/")[1],f.sha256])),about.elsewhere);
});
test("the page that starts to use this asks for the changed modules at a new address",()=>{
  // For ten minutes after a release a browser may still hold the old ones, which look for three.js where this site has none.
  for(const name of ["code","download","download-logic","textures","land-store","library-hosts","three"])assert.equal(map["./src/"+name+".mjs"],"./src/"+name+".mjs?three="+VERSION);
  assert.equal(Object.keys(map).length,12);
});
test("the host that worked is asked first on the next visit",async t=>{
  const kept=new Map(),storage={getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,v)};
  t.after(()=>{delete globalThis.localStorage;});Object.defineProperty(globalThis,"localStorage",{value:storage,configurable:true});
  const visit=async n=>(await import("../src/library-hosts.mjs?visit="+n)).outsideFiles(),host=f=>new URL(f.url).host;
  const first=await visit(1);assert.equal(host(first[0]),"cdn.jsdelivr.net");first[1].cameFrom(first[1].url);assert.equal(kept.size,0,"nothing to remember");
  first[0].cameFrom(first[0].others[0]);
  for(const f of await visit(2)){assert.equal(host(f),"unpkg.com");assert.equal(new URL(f.others[0]).host,"cdn.jsdelivr.net");}
  for(const key of kept.keys())kept.set(key,"evil.example");assert.equal(host((await visit(3))[0]),"cdn.jsdelivr.net","only the two hosts count");
  storage.getItem=storage.setItem=()=>{throw new Error("denied");};
  const [f]=await visit(4);assert.equal(host(f),"cdn.jsdelivr.net");f.cameFrom(f.others[0]);
});
test("the decoder is taken from the source that answered",async t=>{
  const asked=[],real=globalThis.fetch;t.after(()=>{globalThis.fetch=real;});
  globalThis.fetch=async url=>{asked.push(new URL(url).host);return new Response("",{status:403});};
  await assert.rejects(fetchDecoder(),/伺服器回應 403/);
  assert.deepEqual([...new Set(asked)].sort(),["cdn.jsdelivr.net","unpkg.com"]);
  const own="http://x/"+folder+"jsm/libs/basis/basis_transcoder.wasm"; // as KTX2Loader asks for it
  assert.equal(new URL(decoderAddress(own)).host,"cdn.jsdelivr.net","nothing came: as before");assert.equal(decoderAddress("blob:x/y"),"blob:x/y");
});
test("the core can be used before the part that draws is there, and every name of three.js exists afterwards",async()=>{
  registerHooks({resolve:(name,context,next)=>name==="three/core"?{url:new URL(folder+"three.core.min.js",root).href,format:"module",shortCircuit:true}:next(name,context)});
  const three=await import("../src/three.mjs"),core=await import("three/core");
  assert.equal(new three.Vector3(1,2,3).length(),new core.Vector3(1,2,3).length());assert.equal(three.WebGLRenderer,undefined);
  const late=Object.keys(three).filter(name=>name!=="complete"&&!(name in core)),renderer=Object.fromEntries(late.map(name=>[name,{}]));
  three.complete(renderer);for(const name of late)assert.equal(three[name],renderer[name],name);
  // Only what is imported after the part that draws may use it: the cockpit, and what builds on the finished view.
  const names=f=>{const text=read("src/"+f).toString();
    return [...[...text.matchAll(/^import \{([^}]*)\} from "three"/gm)].flatMap(m=>m[1].split(",").map(n=>n.trim().split(" ")[0])),...[...text.matchAll(/\bTHREE\.([A-Za-z]\w*)/g)].map(m=>m[1])];};
  assert.ok(names("tug-model.mjs").length&&names("viewer.mjs").includes("WebGLRenderer"));
  for(const [part,list] of Object.entries(PARTS))for(const f of list)for(const name of names(f)){
    assert.ok(name in three,f+" imports "+name+", which src/three.mjs does not have");
    if(!["cockpit","outside"].includes(part))assert.ok(name in core,f+" may be imported before "+name+" is there");
  }
});
