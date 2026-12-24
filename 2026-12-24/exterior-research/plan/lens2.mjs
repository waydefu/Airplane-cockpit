// Read only: what colour the project's own painter gives the glass of the wing tip lamps, and which chart they use.
import path from "node:path";import {createRequire} from "node:module";import {pathToFileURL} from "node:url";
const [S,folder,tools]=process.argv.slice(2),I=p=>import(pathToFileURL(path.join(S,p)).href);
const require=createRequire(path.join(tools,"index.js")),sharp=require("sharp");
const {Earcut}=await import(pathToFileURL(path.join(path.dirname(require.resolve("three")),"../src/extras/Earcut.js")).href);
const {loadModel,texelSize}=await I("scripts/aircraft/model.mjs"),{makeCharts}=await I("scripts/aircraft/atlas.mjs"),{loadSkins,createPainter}=await I("scripts/aircraft/livery.mjs");
const {triangles:all,placards}=loadModel(folder,Earcut);
const skins=await loadSkins(folder,sharp),paint=createPainter({skins,triangles:all,placards,windows:[]});
const skin=all.filter(t=>t.object!=="Windsheild");makeCharts(skin,texelSize,2048);
const mid=t=>[0,1,2].map(k=>t.corners.reduce((s,c)=>s+c.p[k],0)/3),uv=t=>[0,1].map(k=>t.corners.reduce((s,c)=>s+c.uv[k],0)/3),out=[0,0,0];
const rows=new Map();
for(const t of skin){if(!/^(Sharklet|Fuselage)/.test(t.object)||!/^glass/.test(t.colour.material))continue;
 const own=paint(t,mid(t),t.corners[0].n,uv(t),.01,[0,0,0]).map(Math.round).join(),o=t.chart.triangles[0],real=o.object+"/"+o.colour.material+(o.corners[0].p[2]>=0?"/left":"/right"),shown=paint(o,mid(o),o.corners[0].n,uv(o),.01,[0,0,0]).map(Math.round).join();
 const k=[t.colour.material,t.corners[0].p[2]>=0?"left":"right","colour "+t.colour.slice?.(0,3)??"", "own "+own,"chart of "+real,"shown "+shown].join(" ; ");rows.set(k,(rows.get(k)||0)+1);}
for(const [k,n] of [...rows].sort())console.log(n,k);
