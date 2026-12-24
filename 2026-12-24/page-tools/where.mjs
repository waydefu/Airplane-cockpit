import {STEPS} from "./ui/src/guide.mjs";import {controlById} from "./ui/src/controls.mjs";import fs from "node:fs";
const m=JSON.parse(fs.readFileSync(process.env.A320_WORK+"/ui/public/assets/a320/cockpit.opt.json"));const P=new Map(m.parts.map(p=>[p.name,p]));
const {CONTROLS}=await import("./ui/src/controls.mjs");const by={};
for(const c of CONTROLS){const p=P.get(c.id);if(!p||c.unavailable)continue;const q=p.min.map((v,i)=>((v+p.max[i])/2).toFixed(2));(by[c.views[0]]||=[]).push(c.id+"("+q+")");}
for(const [k,v] of Object.entries(by))console.log(k,v.join(" "));
