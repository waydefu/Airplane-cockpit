#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
check(){ local actual; actual="$(git hash-object "public/assets/a320/$1")"; [[ "$actual" == "$2" ]] || { echo "Asset integrity failure: $1"; exit 1; }; }
check cockpit.glb b9f584c21f00fba72e31aeb08a2a521fd44c14a7
check cockpit-manifest.json e6aad61c33116bb8e8bbfac11e7b03fff5c4c2d3
check flightgear-source.tar.gz d327b3b21c7d6ccbe7f50bf3fcf292f1d897260a
check LICENSE.txt 23cb790338e191e29205d6f4123882c0583ef8eb
check NOTICE.txt 7c9de627abb6757981c239f39f36dc02eed4b915
# Built from the files above by scripts/optimize-assets.mjs; rebuild and review before changing these.
check cockpit.opt.glb 26a10f88c4601c7afb6687e24d7651d457d3f863
check cockpit.opt.json e5f049831c3b0f5d7d49c84c68a93fb258eb4e48
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin.gz 920aadef62d4edf2804b65c1edbd87e81e95d747
check cockpit.surface.json 9dbdbb544741a554729559be3379bf8f4fd30ff4
check surface-detail.bin.gz 55712d8bcc61ed19df07b27342818da3d0c08fa0
check surface-detail.json a4ffe8e28b80bbc6535b119d459d571ce71f9597
# The aircraft from outside, made from the archive above by scripts/build-aircraft.mjs; ground equipment is our own work.
check ../aircraft/aircraft.glb 82a75c7eb39696711978f6eda71a380cd740c547
check ../aircraft/aircraft.json 704242a5125c9f42cd061058adaa15cff0c79148
check ../aircraft/NOTICE.txt 22bcee2ed7909b2f41e5e9cb6323bc2486b52f98
check ../ground/ground.glb 3f1656fdf487120f51b3cb11998cb7c30f59f456
check ../ground/ground.json f2bace1151624607d58fa3760beb8ce090a607a6
check ../ground/NOTICE.txt 1a99b84de93d48da2a16563834b35632028ad0f1
check ../rcss/apron.ktx2 ad4ba064c85ee6c0c34d444e4c85fa164b54e259
# The ground around Songshan, from public data by scripts/build-land.mjs; index.json holds the checksum of every other file.
check ../../scenery/taiwan/index.json b4142c4abaae29a7c70cd17be36601782eacd39c
check ../../scenery/taiwan/NOTICE.txt da8349a115bc580e5dfb2a9785f047d526a6b2cb
# The sky, our own work by scripts/sky/build.sh; sky.json holds the checksum of every other file.
check ../sky/sky.json 44f71f89f29804ac97db649feeb5d18499e57c3f
check ../sky/NOTICE.txt b1c33e9635b543d1e7eedd765c3433455653e08e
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
const land="public/scenery/taiwan/",list=JSON.parse(fs.readFileSync(land+"index.json","utf8")).packs;
for(const p of list)if(createHash("sha256").update(fs.readFileSync(land+p.file)).digest("hex")!==p.sha256)fail("scenery file "+p.file);
const sky="public/assets/sky/",made=JSON.parse(fs.readFileSync(sky+"sky.json","utf8")).files;
for(const [name,f] of Object.entries(made))if(createHash("sha256").update(fs.readFileSync(sky+name)).digest("hex")!==f.sha256)fail("sky file "+name);
for(const name of fs.readdirSync(sky))if(!made[name]&&name!=="sky.json"&&name!=="NOTICE.txt")fail("sky file "+name+" is not in sky.json");
// A control may be registered before the model is rebuilt with it as a moving part, but the mark must not go stale.
for(const {id,awaitsModel=false} of CONTROLS)if(awaitsModel===!!(meta.axes[id]&&meta.parts.some(p=>p.control===id)))fail(awaitsModel?"control "+id+" is in the model, remove awaitsModel":"control "+id+" is missing, run scripts/optimize-assets.mjs again");
'
test -s LICENSE
test -s docs/MANUAL.zh-TW.md
echo "All five audited assets and the optimized model with its surface data verified"
