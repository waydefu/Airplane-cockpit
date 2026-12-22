#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){ local actual; actual="$(git hash-object "public/assets/a320/$1")"; [[ "$actual" == "$2" ]] || { echo "Asset integrity failure: $1"; exit 1; }; }
check cockpit.glb b9f584c21f00fba72e31aeb08a2a521fd44c14a7
check cockpit-manifest.json e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3
check flightgear-source.tar.gz d327b3b21c7d6ccbe7f50bf3fcf292f1d897260a
check LICENSE.txt 23cb790338e191e29205d6f4123882c0583ef8eb
check NOTICE.txt 9dc48fef1dd13fffbc4ac6dfa51354e6425b81e6
# Built from the files above by scripts/optimize-assets.mjs; rebuild and review before changing these.
check cockpit.opt.glb 5bd3d1b6c223db3be94f5d69789fd728e3121ded
check cockpit.opt.json a3ccc10e1137e7fe25c8c938077cf8486f5887ec
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin.gz 3eb7991aef65bda4a3af9f8ab9f38bbe681780d6
check cockpit.surface.json af7f2e955e21142c02bad9c421258d7392b70d5e
check surface-detail.bin.gz 803cc5b1bb371fc10be0d807828e772b9fafc989
check surface-detail.json 55851e2fc1f0bafb851250621180829d03758e07
# The aircraft from outside, made from the archive above by scripts/build-aircraft.mjs; ground equipment is our own work.
check ../aircraft/aircraft.glb 49cdc72e70d31265e23567b723b3bd21264401d5
check ../aircraft/aircraft.json 2983467319a3e9ad7c3bc67c696ea4b1e34515d2
check ../aircraft/NOTICE.txt 22f86e7e2c2bbcc6bde4f110d50b06c5d0616baf
check ../ground/ground.glb 3f1656fdf487120f51b3cb11998cb7c30f59f456
check ../ground/ground.json b1f7cc4a35ce3e0299bab79ae3a6b1ea1f6216c7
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
