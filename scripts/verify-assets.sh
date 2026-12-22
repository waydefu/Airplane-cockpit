#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){ local actual; actual="$(git hash-object "public/assets/a320/$1")"; [[ "$actual" == "$2" ]] || { echo "Asset integrity failure: $1"; exit 1; }; }
check cockpit.glb b9f584c21f00fba72e31aeb08a2a521fd44c14a7
check cockpit-manifest.json e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3
check flightgear-source.tar.gz d327b3b21c7d6ccbe7f50bf3fcf292f1d897260a
check LICENSE.txt 23cb790338e191e29205d6f4123882c0583ef8eb
check NOTICE.txt 47ffd01436e0fbc35b818aea9eb324a27916039c
# Built from the files above by scripts/optimize-assets.mjs; rebuild and review before changing these.
check cockpit.opt.glb 50511ac2fa48d6634d6d4c8c4434c1849ad53fa6
check cockpit.opt.json e2fcfdb1f23273aabf947e88e10540b3bc406476
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin 79088943a11004e377e3ba36154af77673bd7037
check cockpit.surface.json 39bf802d141b181aee5d1694547705bcd927c399
check surface-detail.bin.gz 2e5f9ca484cca7b4a2c1b7eb607fd20d89cd7ce7
check surface-detail.json a852fa0d9810c5d8972eb295ca2a5ce4de9cff72
# The aircraft from outside, made from the archive above by scripts/build-aircraft.mjs; ground equipment is our own work.
check ../aircraft/aircraft.glb 25bbd77dccf42e8cc79ea271eb91a05e59c190f1
check ../aircraft/aircraft.json ce727d68d4de8964d9760b04078613969802ea0b
check ../aircraft/NOTICE.txt 22f86e7e2c2bbcc6bde4f110d50b06c5d0616baf
check ../ground/ground.glb 886e7e18eed46fd668bfe65539b175b7db275036
check ../ground/ground.json 3a73fb21d553c284ecf369b3fd24b0a1b5ff67d3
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
