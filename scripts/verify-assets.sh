#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){ local actual; actual="$(git hash-object "public/assets/a320/$1")"; [[ "$actual" == "$2" ]] || { echo "Asset integrity failure: $1"; exit 1; }; }
check cockpit.glb 96e8edd4575fdcc25d477836942c68d2c939f0be
check cockpit-manifest.json e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3
check flightgear-source.tar.gz 5575fd7d30f1460e0646f75c294ee6257f8c046a
check LICENSE.txt 23cb790338e191e29205d6f4123882c0583ef8eb
check NOTICE.txt d2597b2d8f60b5661fb8f7cd9b165e44758ed230
# Five more recordings of the same upstream commit, for public/audio/a320; reviewed together with sources.json there.
check flightgear-audio-source.tar.gz 3554784ecd1a0a06efc45a4b6e639953c60d44f4
# Built from the files above by scripts/optimize-assets.mjs; rebuild and review before changing these.
check cockpit.opt.glb d6eab32f8bf839b2d932ef15e4e55e58bcff2156
check cockpit.opt.json 0b8290cfd36ec77376cedc0bc043a13d110d10e5
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin.gz 920aadef62d4edf2804b65c1edbd87e81e95d747
check cockpit.surface.json cb271f57168c9de2ec90c733ab7137eb5c3162f2
check surface-detail.bin.gz 55712d8bcc61ed19df07b27342818da3d0c08fa0
check surface-detail.json 026426d5fdf2abb25ef65093747b68a68d2a2289
# The aircraft from outside, made from the archive above by scripts/build-aircraft.mjs; ground equipment is our own work.
check ../aircraft/aircraft.glb 49cdc72e70d31265e23567b723b3bd21264401d5
check ../aircraft/aircraft.json 24b3b74752f079a28b8553639409b5350ca5c8e1
check ../aircraft/NOTICE.txt 22f86e7e2c2bbcc6bde4f110d50b06c5d0616baf
check ../ground/ground.glb 3f1656fdf487120f51b3cb11998cb7c30f59f456
check ../ground/ground.json f2bace1151624607d58fa3760beb8ce090a607a6
check ../ground/NOTICE.txt 1a99b84de93d48da2a16563834b35632028ad0f1
check ../rcss/apron.ktx2 ad4ba064c85ee6c0c34d444e4c85fa164b54e259
# The derived model must name the audited source it was made from and describe the model next to it.
node --input-type=module -e '
import fs from "node:fs";
import {createHash} from "node:crypto";
import {CONTROLS} from "./src/controls.mjs";
const dir="public/assets/a320/",sha=f=>createHash("sha256").update(fs.readFileSync(dir+f)).digest("hex");
const meta=JSON.parse(fs.readFileSync(dir+"cockpit.opt.json","utf8")),fail=m=>{console.error("Asset consistency failure: "+m);process.exit(1);};
if(meta.sourceSha256!==sha("cockpit.glb"))fail("cockpit.opt.json names another source model");
if(meta.sha256!==sha("cockpit.opt.glb")||meta.bytes!==fs.statSync(dir+"cockpit.opt.glb").size)fail("cockpit.opt.json describes another model");
for(const f of ["cockpit.surface.json","surface-detail.json"])if(JSON.parse(fs.readFileSync(dir+f,"utf8")).modelHash!==meta.sha256)fail(f+" was made for another model, run its script again");
// A control may be registered before the model is rebuilt with it as a moving part, but the mark must not go stale.
for(const {id,awaitsModel=false} of CONTROLS)if(awaitsModel===!!(meta.axes[id]&&meta.parts.some(p=>p.control===id)))fail(awaitsModel?"control "+id+" is in the model, remove awaitsModel":"control "+id+" is missing, run scripts/optimize-assets.mjs again");
'
test -s LICENSE
test -s docs/MANUAL.zh-TW.md
echo "All five audited assets and the optimized model with its surface data verified"
