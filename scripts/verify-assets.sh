#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){ local actual; actual="$(git hash-object "public/assets/a320/$1")"; [[ "$actual" == "$2" ]] || { echo "Asset integrity failure: $1"; exit 1; }; }
check cockpit.glb b9f584c21f00fba72e31aeb08a2a521fd44c14a7
check cockpit-manifest.json e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3
check flightgear-source.tar.gz d327b3b21c7d6ccbe7f50bf3fcf292f1d897260a
check LICENSE.txt 23cb790338e191e29205d6f4123882c0583ef8eb
check NOTICE.txt 08dd1fa47a208bae8dee49b311de9eb14651d2d2
# Five more recordings of the same upstream commit, for public/audio/a320; reviewed together with sources.json there.
check flightgear-audio-source.tar.gz 3554784ecd1a0a06efc45a4b6e639953c60d44f4
# Built from the files above by scripts/optimize-assets.mjs; rebuild and review before changing these.
check cockpit.opt.glb 4251308e474551f764b76b641f85dd7e88fc18fd
check cockpit.opt.json fbb0547a47803ed870c1bb6d89d800d566e07d9a
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin 595a3ea964165b13193f6aa3f3a960113704a9bf
check cockpit.surface.json b8ad6608edd1b2e6b0b90a05d318322ae5f807c6
check surface-detail.bin.gz bc5b9d7edc2b8ea9796a6df111a3271cdcc89fb5
check surface-detail.json 0ca83206b907c7dc56ffc714eab28249899cf365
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
