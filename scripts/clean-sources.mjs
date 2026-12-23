#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Makes public/assets/a320/flightgear-source.tar.gz and cockpit.glb from the archive of the upstream conversion project,
// without the files whose licence or origin is in doubt, see docs/LICENSE-REVIEW.zh-TW.md. Every other file goes over byte
// for byte. CHANGES.txt inside the new archive lists what is different (GPL-2.0, section 2a).
//
//   A320_TOOLS=/dir/with/node_modules node scripts/clean-sources.mjs UPSTREAM.tar.gz [--out DIR]
//
// UPSTREAM.tar.gz is public/models/a320/flightgear-source.tar.gz of https://github.com/radebit/flight-simulator at commit
// b2afd173081aea5db00031baa1003aa7c46a789a. cockpit.glb is made by the conversion script inside the archive, unchanged,
// with three 0.186.1; from the upstream archive the same script makes the upstream cockpit.glb to the last bit.
// Afterwards: scripts/rebuild-models.mjs, and the new hashes by hand, on purpose, in scripts/verify-assets.sh.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {drawChecklist} from "./draw-checklist.mjs";
import {readTar,writeTar} from "./tar.mjs";

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),args=process.argv.slice(2);
const OUT=args.includes("--out")?path.resolve(args[args.indexOf("--out")+1]):path.join(ROOT,"public/assets/a320");
const UPSTREAM_SHA256="575e1c38d2d3d0a44402fbc6f8705fbd723e18d667dde692fb9bae59ec9a348d",DATE="2026-12-23";
const VENDOR="vendor/flightgear-a320/",CARD=VENDOR+"Models/FlightDeck/res/checklist.png",DRAWING="scripts/draw-checklist.mjs";
const REMOVED={
  [VENDOR+"Sounds/SASA/A320_aircond.wav"]:'its own tag says "Licensed under GPL v3"; upstream as a whole says version 2 only',
  [VENDOR+"Sounds/Cockpit/crc.wav"]:'its own tag says "GPL v3"; it was never used here'
};
const sha256=b=>createHash("sha256").update(b).digest("hex");
if(!process.env.A320_TOOLS)throw new Error("Set A320_TOOLS to a directory containing node_modules");
const tools=path.resolve(process.env.A320_TOOLS),require=createRequire(path.join(tools,"index.js"));

const upstream=fs.readFileSync(args[0]);
if(sha256(upstream)!==UPSTREAM_SHA256)throw new Error("This is not the audited upstream archive");
const files=readTar(zlib.gunzipSync(upstream));
for(const name of Object.keys(REMOVED))if(!files.delete(name))throw new Error(name+" is not in the archive");
if(!files.has(CARD))throw new Error("The card is not in the archive");
files.set(CARD,await drawChecklist(require("sharp")));
files.set(DRAWING,fs.readFileSync(path.join(ROOT,DRAWING)));
files.set("CHANGES.txt",Buffer.from(`Changes to this archive
=======================

This is a MODIFIED version of flightgear-source.tar.gz of https://github.com/radebit/flight-simulator , commit
b2afd173081aea5db00031baa1003aa7c46a789a (SHA-256 ${UPSTREAM_SHA256}).
It holds files of https://github.com/legoboyvdlp/A320-family , commit fec1ecba767c8fffd145337b27012e89c01e3ade , and the
conversion script. Changed on ${DATE} by the Airplane-cockpit project, https://github.com/waydefu/Airplane-cockpit .
Licence: GNU General Public License version 2, ${VENDOR}LICENSE, for the changes too.

Removed
${Object.entries(REMOVED).map(([name,why])=>`  ${name}\n    ${why}`).join("\n")}

Replaced
  ${CARD}
    Upstream's picture looked like a scan of a printed card and named no origin. This one is drawn by
    ${DRAWING}: own words, own arrangement. It is not a checklist and not for flight.

Added
  CHANGES.txt
  ${DRAWING}
    The source of the picture above.

All other files are the same, byte for byte. Names of users and dates of the packed files were left out.
What THIRD_PARTY_NOTICES.md says about retained originals holds with these exceptions.
`));
const archive=zlib.gzipSync(writeTar(files,Date.parse(DATE)/1000),{level:9});

// The flight deck, by upstream's own script from exactly these files.
const work=fs.mkdtempSync(path.join(os.tmpdir(),"a320-convert-"));
try{
  for(const [name,data] of files){const to=path.join(work,name);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,data);}
  fs.symlinkSync(path.join(tools,"node_modules"),path.join(work,"node_modules"));
  execFileSync(process.execPath,["scripts/convert-aircraft.mjs"],{cwd:work,stdio:"inherit"});
  const made=name=>fs.readFileSync(path.join(work,"public/models/a320",name));
  if(sha256(made("cockpit-manifest.json"))!==sha256(fs.readFileSync(path.join(ROOT,"public/assets/a320/cockpit-manifest.json"))))
    throw new Error("The parts of the flight deck are not the same: is three another version than 0.186.1?");
  fs.mkdirSync(OUT,{recursive:true});
  for(const [name,data] of [["flightgear-source.tar.gz",archive],["cockpit.glb",made("cockpit.glb")]]){
    fs.writeFileSync(path.join(OUT,name),data);console.log(name,data.length,"bytes, sha256",sha256(data));
  }
}finally{fs.rmSync(work,{recursive:true,force:true});}
