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

const write=(name,data)=>{const to=path.join(OUT,name);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data);};
for(const [name,from] of [["three.core.min.js","build/three.core.js"],...LIBRARY.map(f=>["jsm/"+f,"examples/jsm/"+f])]){
  const data=source.get("package/"+from);if(!data)throw new Error("Not in the package: "+from);
  // The notes about licences stay in the files, and every file says where it is from.
  const preamble=`/* ${from} of three@${VERSION}, made smaller by terser ${TERSER}. Licences: LICENSE and NOTICE.txt of this folder. */`;
  const {code}=await minify(data.toString("utf8"),{module:true,format:{comments:/@license|SPDX-License|Copyright|MIT License/,preamble}});
  write(name,code+"\n");files[name]={bytes:Buffer.byteLength(code)+1,sha256:sha256(code+"\n"),from,fromSha256:sha256(data)};
}
const elsewhere=Object.fromEntries(ELSEWHERE.map(f=>[f,sha256(source.get("package/"+f))])); // tests/library-hosts.test.mjs compares them
write("LICENSE",source.get("package/LICENSE"));
write("three.json",JSON.stringify({package:"three@"+VERSION,origin:`https://registry.npmjs.org/three/-/three-${VERSION}.tgz`,integrity:INTEGRITY,tool:"terser "+TERSER,files,elsewhere},null,1)+"\n");
console.log(Object.keys(files).length+" files in "+OUT);
