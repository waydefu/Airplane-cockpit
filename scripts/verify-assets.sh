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
check cockpit.opt.glb 1c10ee18813168f0447bdc2ac083963009ebadb1
check cockpit.opt.json d2d7868e75dd0e313d0a66addc51d966dafd0da5
# Baked from the optimized model by scripts/bake-surface.mjs and scripts/build-surface-detail.mjs.
check cockpit.surface.bin.gz c617bb6f458a4734ca2d5c5e6499f7ff39549b9e
check cockpit.surface.json 5f62fd834d047de9e02ffc68bb5ee4a0d5c7106b
check surface-detail.bin.gz f04fec00c0ce8ac77cabf34847290b24096503b7
check surface-detail.json 54d901aa174533870b0532204922ea154dc2b01b
# The aircraft from outside, made from the archive above by scripts/build-aircraft.mjs; ground equipment is our own work.
check ../aircraft/aircraft.glb b3ea01b1b38d42a7ead74570511e656a3edff870
check ../aircraft/equipment.glb 5fe0ee6d81eff0a6c4e63ca6563d5b877bb9aa05
check ../aircraft/aircraft.json 0be05300363588c7efaac32fa983123806a19b0b
check ../aircraft/NOTICE.txt df7b77d81f03c50ae23d2dec70c60d6de32e6bb9
check ../ground/ground.glb 0aef651694aef380ef8c1a21060d4e38a58962b8
check ../ground/ground.json 73289bab3feff341534221c568bb125735ea41f0
check ../ground/NOTICE.txt 1a99b84de93d48da2a16563834b35632028ad0f1
check ../rcss/apron.ktx2 88ccc74fc7687bb01d68c0998eb2b900966d0799
# The ground around Songshan, from public data by scripts/build-land.mjs; index.json holds the checksum of every other file.
check ../../scenery/taiwan/index.json 9a5fb5d6cdc9d400e7c2f8c55a610eeae87b8ce1
check ../../scenery/taiwan/NOTICE.txt 58423e6b26cf76745db8e1692deb8abae040cc50
# The sky, our own work by scripts/sky/build.sh; sky.json holds the checksum of every other file.
check ../sky/sky.json 2ef7136855fd1bbd1f1b0e55059f7774f1d83ff3
check ../sky/NOTICE.txt 964625081b0dc5b0a4d8a92905f769ef8f5f9300
# The parts of three.js on this site, made by scripts/build-three.mjs; three.json holds the checksum of every other file.
check ../../vendor/three-0.186.1/three.json e9893b3aafa35e100a1d79a265b6c0bed5b86c0f
check ../../vendor/three-0.186.1/LICENSE 8ada2a5f982916b0ba4b7a0aa7de347587e745d7
check ../../vendor/three-0.186.1/NOTICE.txt 95030b9f5885c34731b4f13c865c7ae42bc4c74d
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
const vendor=["three-0.186.1"],three="public/vendor/"+vendor[0]+"/",kept=JSON.parse(fs.readFileSync(three+"three.json","utf8")).files;
for(const [name,f] of Object.entries(kept))if(createHash("sha256").update(fs.readFileSync(three+name)).digest("hex")!==f.sha256)fail("three.js file "+name);
for(const name of fs.readdirSync(three,{recursive:true}))if(fs.statSync(three+name).isFile()&&!kept[name]&&!["three.json","LICENSE","NOTICE.txt"].includes(name))fail("three.js file "+name+" is not in three.json");
for(const name of fs.readdirSync("public/vendor"))if(!vendor.includes(name))fail("public/vendor/"+name+" is not a reviewed folder");
// A control may be registered before the model is rebuilt with it as a moving part, but the mark must not go stale.
for(const {id,awaitsModel=false} of CONTROLS)if(awaitsModel===!!(meta.axes[id]&&meta.parts.some(p=>p.control===id)))fail(awaitsModel?"control "+id+" is in the model, remove awaitsModel":"control "+id+" is missing, run scripts/optimize-assets.mjs again");
'
test -s LICENSE
test -s docs/MANUAL.zh-TW.md
echo "All five audited assets and the optimized model with its surface data verified"
