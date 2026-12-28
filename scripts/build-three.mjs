#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Makes public/vendor/three-<version>/ from the npm package of three.js: the parts that the page loads from this site.
//
//   npm pack three@0.186.1
//   A320_TOOLS=/dir/with/node_modules node scripts/build-three.mjs three-0.186.1.tgz [--out DIR]
//
// Tool: terser 5.48.0 (BSD-2-Clause), in A320_TOOLS. Another version may give other bytes; it is refused.
// Not made here, see docs/LICENSE-REVIEW.zh-TW.md: build/three.module.js and the Basis Universal decoder, which this site
// does not distribute. src/library-hosts.mjs says where the page gets them.
// LICENSE and three.json are written by this script, NOTICE.txt by hand. scripts/verify-assets.sh compares the files with three.json.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import {readTar} from "./tar.mjs";
import {LIBRARY} from "../src/code.mjs";

const VERSION="0.186.1",TERSER="5.48.0";
const INTEGRITY="sha512-blFeqb49wRCSGUGj7gtpfnSGHy2lwDk94RhUmS1c/hTby70kvChbWpkJ4Pm1390LqzzvTmzgXKHPEafJwCb8jA=="; // as published on npm
const ELSEWHERE=["build/three.module.js","examples/jsm/libs/basis/basis_transcoder.js","examples/jsm/libs/basis/basis_transcoder.wasm"];
const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),args=process.argv.slice(2);
const OUT=args.includes("--out")?path.resolve(args[args.indexOf("--out")+1]):path.join(ROOT,"public/vendor/three-"+VERSION);
const tools=createRequire(path.join(process.env.A320_TOOLS||ROOT,"package.json")),{minify}=tools("terser");
if(tools("terser/package.json").version!==TERSER)throw new Error("Needs terser "+TERSER);
const packed=fs.readFileSync(args[0]),sha256=data=>createHash("sha256").update(data).digest("hex");
if("sha512-"+createHash("sha512").update(packed).digest("base64")!==INTEGRITY)throw new Error("This is not the package three@"+VERSION+" of npm");
const source=readTar(zlib.gunzipSync(packed)),files={};

/**
 * CatmullRomCurve3 with its CubicPoly follows an answer on Stack Overflow under CC BY-SA 3.0, which does not go with GPL-2.0-only
 * (docs/LICENSE-REVIEW.zh-TW.md), and the page never uses it. three.module.js passes the name on, so an empty class keeps it.
 * Stops when the passage is not exactly the one that was looked at: then somebody has to look again.
 */
const CUT={from:"function CubicPoly() {",last:"class CatmullRomCurve3 extends Curve {",end:"\n}\n",sha256:"6b06f9d13573031e9fc526144b77de03cfb6cf9fc8b91f7c9ce3137370355aa5"};
const PLACEHOLDER=`class CatmullRomCurve3 extends Curve {
	constructor() { throw new Error( 'CatmullRomCurve3 was taken out of this copy of three.js, see NOTICE.txt' ); }
}
`;
function withoutCurve(text){
  const start=text.indexOf(CUT.from),last=text.indexOf(CUT.last,start),end=text.indexOf(CUT.end,last)+CUT.end.length;
  const found=start>=0&&last>start&&end>last,sum=found&&sha256(text.slice(start,end));
  if(sum!==CUT.sha256)throw new Error("The passage with CatmullRomCurve3 is "+(found?"another one: "+sum:"not found")+". Look at it again, see CUT in this script");
  const rest=text.slice(0,start)+PLACEHOLDER+text.slice(end);
  if(/CubicPoly|initCatmullRom|initNonuniform|9489736|NoEbVM/.test(rest))throw new Error("There is more of CubicPoly in three.core.js than the passage that is cut");
  return rest;
}
const CHANGES={"three.core.min.js":{change:withoutCurve,changed:"CatmullRomCurve3 taken out"}};
const write=(name,data)=>{const to=path.join(OUT,name);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data);};
for(const [name,from] of [["three.core.min.js","build/three.core.js"],...LIBRARY.map(f=>["jsm/"+f,"examples/jsm/"+f])]){
  const data=source.get("package/"+from);if(!data)throw new Error("Not in the package: "+from);
  const {change=text=>text,changed}=CHANGES[name]||{};
  // The notes about licences stay in the files, and every file says where it is from.
  const preamble=`/* ${from} of three@${VERSION}, made smaller by terser ${TERSER}${changed?"; changed: "+changed:""}. Licences: LICENSE and NOTICE.txt of this folder. */`;
  const {code}=await minify(change(data.toString("utf8")),{module:true,format:{comments:/@license|SPDX-License|Copyright|MIT License/,preamble}});
  write(name,code+"\n");files[name]={bytes:Buffer.byteLength(code)+1,sha256:sha256(code+"\n"),from,fromSha256:sha256(data),...changed&&{changed}};
}
const elsewhere=Object.fromEntries(ELSEWHERE.map(f=>[f,sha256(source.get("package/"+f))])); // tests/library-hosts.test.mjs compares them
write("LICENSE",source.get("package/LICENSE"));
write("three.json",JSON.stringify({package:"three@"+VERSION,origin:`https://registry.npmjs.org/three/-/three-${VERSION}.tgz`,integrity:INTEGRITY,tool:"terser "+TERSER,files,elsewhere},null,1)+"\n");
console.log(Object.keys(files).length+" files in "+OUT);
