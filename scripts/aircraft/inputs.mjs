// SPDX-License-Identifier: GPL-2.0-only
// A fingerprint of everything in this repository that shapes aircraft.glb and equipment.glb. The build stores it in aircraft.json and
// tests/aircraft.test.mjs compares it, so a forgotten rebuild is noticed. Texts in src/aircraft-parts.mjs may change
// freely: there only the numbers count. src/model-pack-logic.mjs is the format in which glb.mjs writes the file.
import fs from "node:fs";
import {createHash} from "node:crypto";
import {AIRCRAFT_PARTS,RIVETED,writePartPose} from "../../src/aircraft-parts.mjs";
import {LAMPS} from "../../src/aircraft-lamps.mjs";
import {MOTION,POSES} from "./model.mjs";

const SCRIPTS=["build-aircraft","bake-aircraft","raytrace","aircraft/ac3d","aircraft/atlas","aircraft/engine","glb","pictures","repeat-blocks","../src/model-pack-logic","aircraft/livery","aircraft/model"];
export function modelInputs(){
  const parts=AIRCRAFT_PARTS.map(p=>[p.id,p.with,p.pivot,p.axis,Object.values(POSES).map(state=>writePartPose(p,state,MOTION,{}))]);
  const texts=[...SCRIPTS,...SHAPES].map(name=>fs.readFileSync(new URL("../"+name+".mjs",import.meta.url),"utf8"));
  return createHash("sha256").update(JSON.stringify([parts,LAMPS,RIVETED,texts])).digest("hex");
}
// What gives the upstream model its published dimensions, and the shapes of our own.
const SHAPES=["aircraft/dimensions","aircraft/nose","aircraft/parts","aircraft/round","aircraft/shapes","aircraft/cowls","aircraft/accessories","aircraft/hatches","aircraft/mend","aircraft/seals","aircraft/seams","aircraft/wear","aircraft/wells",
  "aircraft/fairing","aircraft/finish","aircraft/fittings","aircraft/lamps","aircraft/nodes","aircraft/openings","aircraft/pieces","aircraft/rolling","aircraft/smooth","aircraft/tyres",
  "../src/access-parts","../src/service-parts","../src/aircraft-fit","../src/aircraft-linkage-logic"];
