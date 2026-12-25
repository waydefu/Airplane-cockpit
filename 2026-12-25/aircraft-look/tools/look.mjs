import fs from "node:fs";import {createHash} from "node:crypto";import {fork} from "node:child_process";import {M,Earcut,folder} from "./base.mjs";
const S="SCRATCH/";
const m=M.loadModel(folder,Earcut),h=createHash("sha256").update(JSON.stringify([m.triangles.map(t=>[t.object,...t.corners.flatMap(c=>c.p.map(x=>+x.toFixed(5)))])])).digest("hex").slice(0,16),out=S+"seen-"+h+".json";
if(process.argv[2]!==undefined){const k=+process.argv[2],r=M.lookOut(m.triangles,i=>i%4===k);fs.writeFileSync(out+"."+k,JSON.stringify([[...r.seen],[...r.rare]]));}
else if(!fs.existsSync(out)){await Promise.all([0,1,2,3].map(k=>new Promise((ok,no)=>fork(process.argv[1],[k]).on("exit",c=>c?no(c):ok()))));
 const p=[0,1,2,3].map(k=>JSON.parse(fs.readFileSync(out+"."+k)));fs.writeFileSync(out,JSON.stringify({seen:p[0][0].map((_,i)=>p.some(q=>q[0][i])?1:0),rare:p[0][1].map((_,i)=>p.some(q=>q[1][i])?1:0)}));}
if(process.argv[2]===undefined)console.log(out);
