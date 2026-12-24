import {panesOf} from "../glass/src/cockpit-glass-logic.mjs";import fs from "node:fs";
const t=JSON.parse(fs.readFileSync("panes.json")).flat().map(c=>c.q);for(const p of panesOf(t))console.log(p.normal.map(x=>x.toFixed(3)),p.distance.toFixed(3),p.middle.map(x=>x.toFixed(2)),p.edges.map(e=>(e[0]*p.middle[0]+e[1]*p.middle[1]+e[2]*p.middle[2]+e[3]).toFixed(2)).join(" "));
