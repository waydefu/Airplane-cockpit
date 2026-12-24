// Read only: loads the unpacked upstream model with the project's own code and looks at the charts of the lamp glass.
import path from "node:path";import {createRequire} from "node:module";import {pathToFileURL} from "node:url";
const [S,folder,tools]=process.argv.slice(2),I=p=>import(pathToFileURL(path.join(S,p)).href);
const require=createRequire(path.join(tools,"index.js"));
const {Earcut}=await import(pathToFileURL(path.join(path.dirname(require.resolve("three")),"../src/extras/Earcut.js")).href);
const {loadModel,texelSize,surfaceOf}=await I("scripts/aircraft/model.mjs"),{makeCharts}=await I("scripts/aircraft/atlas.mjs");
const {triangles:all}=loadModel(folder,Earcut);
const skin=all.filter(t=>/^Sharklet|^Fuselage/.test(t.object));makeCharts(skin,texelSize,2048);
const seen=new Map();
for(const t of skin){if(!/^glass/.test(t.colour.material))continue;const k=t.object+" "+t.colour.material+" side "+(t.corners[0].p[2]>=0?"left(+z)":"right(-z)")+" lamp "+surfaceOf(t)[2];
 const c=t.chart,own=c.triangles[0];const v=seen.get(k)||{n:0,charts:new Set()};v.n++;v.charts.add([own.object,own.colour.material,own.corners[0].p[2]>=0?"+z":"-z",own.texture].join("/"));seen.set(k,v);}
for(const [k,v] of seen)console.log(k,v.n,"painted by",[...v.charts].join(" | "));
