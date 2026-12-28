// SPDX-License-Identifier: GPL-2.0-only
// Keeps the checks that protect main honest: pinned actions, no write access, one gate that waits for every browser job, and no part of a browser test left out.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root=new URL("../",import.meta.url),folder=new URL(".github/workflows/",root);
const read=path=>fs.readFileSync(new URL(path,root),"utf8");
const flows=new Map(fs.readdirSync(folder).filter(f=>/\.ya?ml$/.test(f)).map(f=>[f,read(".github/workflows/"+f)]));
const jobsOf=text=>[...text.slice(text.search(/^jobs:/m)).matchAll(/^ {2}([\w-]+):\s*(?:#.*)?$/gm)].map(m=>m[1]);

test("every action is pinned to a full commit",()=>{
  for(const [f,text] of flows)for(const [,name] of text.matchAll(/uses:\s*(\S+)/g))assert.match(name,/@[0-9a-f]{40}$/,f+": "+name);
});
test("no workflow may write, except to publish the website",()=>{
  for(const [f,text] of flows){
    assert.match(text,/^permissions:\n {2}contents: read$/m,f);
    const rest=f==="pages.yml"?text.replace(/^ {2}(?:pages|id-token): write$/gm,""):text;
    assert.doesNotMatch(rest,/:\s*write\b|write-all|pull_request_target/,f);
  }
});
test("browser-gate waits for every other browser job",()=>{
  const text=flows.get("browser-smoke.yml"),needs=text.match(/^ {4}needs: \[([^\]]+)\]$/m)[1].split(",").map(s=>s.trim());
  assert.deepEqual(needs.sort(),jobsOf(text).filter(j=>j!=="browser-gate").sort());
});
test("the rules of main ask only for checks that run on every pull request",()=>{
  const rules=JSON.parse(read("governance/ruleset-main.json")).rules,asked=rules.find(r=>r.type==="required_status_checks").parameters.required_status_checks.map(c=>c.context);
  const all=[...flows.values()].filter(t=>/^ {2}pull_request:\n(?! {4})/m.test(t)).flatMap(jobsOf);
  for(const name of asked)assert.ok(all.includes(name),name);
});
/** The parts that a browser test has: its default list, or the methods of `const parts={`. */
function partsOf(name) {
  const text = read("tests/" + name + ".mjs"), list = text.match(/const parts=process\.env\.SMOKE_PARTS\?\.split\(","\)\|\|(\[[^\]]+\])/);
  if (list) return JSON.parse(list[1]);
  const body = text.match(/^const parts ?= ?\{\n([^]*?)^\};/m)[1];
  return [...body.matchAll(/^  (?:async )?(\w+)(?:\(|:)/gm)].map(([, part]) => part);
}

test("a browser test in pieces leaves no part out", () => {
  const rows = [...flows.get("browser-smoke.yml").matchAll(/^ +- \{layout: (\w+), test: ([\w-]+), parts: "?(\w+(?:,\w+)*)/gm)], runs = new Map();
  for (const [, layout, name, parts] of rows) {
    const key = layout + " " + name;
    runs.set(key, new Set([...(runs.get(key) || []), ...parts.split(",")]));
  }
  assert.ok(runs.size >= 7, "the rows of the workflow are read: " + [...runs.keys()]);
  for (const [key, parts] of runs) assert.deepEqual([...parts].sort(), partsOf(key.split(" ")[1]).sort(), key);
});

test("the smoke test in pieces leaves no part out", () => {
  const smoke = read("tests/browser-smoke.mjs").match(/^const parts=\{\n([^]*?)^\};/m)[1];
  const all = [...[...smoke.matchAll(/^ {2}async (\w+)\(/gm)].map(m => m[1]), ...[...read("tests/browser-network.mjs").matchAll(/^ {4}"(network:[\w-]+)":/gm)].map(m => m[1])];
  const run = [...flows.get("browser-smoke.yml").matchAll(/^ {12}parts: (\S+)$/gm)].flatMap(m => m[1].split(","));
  assert.ok(all.length >= 22, "the parts are read: " + all);
  assert.deepEqual(run.sort(), all.sort());
});
