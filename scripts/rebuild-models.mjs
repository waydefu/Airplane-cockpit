#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Everything that depends on the tables in src/ and on the scripts for the models, in the right order, and then the
// hashes in verify-assets.sh. Look at the differences and at new screenshots before committing the result.
//
//   A320_TOOLS=... KTX_BIN=... A320_CACHE=... node scripts/rebuild-models.mjs [cockpit] [outside] [hashes]
//
// Without a name all three run. Each script keeps finished work in A320_CACHE: start again after an interruption.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// The surface data belong to one exact cockpit model, so the first list always runs as a whole.
const STEPS = {
  cockpit: ["optimize-assets.mjs", "bake-surface.mjs", "build-surface-detail.mjs", "bake-cabin-light.mjs"],
  outside: ["build-aircraft.mjs", "bake-lamp-sight.mjs", "build-ground.mjs"]
};
const wanted = process.argv.slice(2);
for (const name of wanted) if (name !== "hashes" && !STEPS[name]) throw new Error("Unknown step: " + name);

for (const [name, scripts] of Object.entries(STEPS))
  if (!wanted.length || wanted.includes(name))
    for (const script of scripts) execFileSync(process.execPath, [path.join(ROOT, "scripts", script)], {cwd: ROOT, stdio: "inherit"});

// Only what the scripts above make gets a new hash. The audited sources and the licences are changed by hand, on purpose.
const MADE = /^(cockpit\.opt|cockpit\.surface|surface-detail|cabin-light|\.\.\/aircraft\/aircraft|\.\.\/aircraft\/equipment|\.\.\/ground\/ground)\.\w/;
const list = path.join(ROOT, "scripts/verify-assets.sh");
const text = fs.readFileSync(list, "utf8").replace(/^check (\S+) ([0-9a-f]{40})$/gm, (line, file, old) => {
  if (!MADE.test(file)) return line;
  const now = execFileSync("git", ["hash-object", "public/assets/a320/" + file], {cwd: ROOT, encoding: "utf8"}).trim();
  if (now !== old) console.log("new hash:", file, now);
  return "check " + file + " " + now;
});
fs.writeFileSync(list, text);
execFileSync("bash", [list], {cwd: ROOT, stdio: "inherit"});
