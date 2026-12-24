import fs from "node:fs";const d=process.argv[2];
const {readLevels,smallCut,KTX2_HEAD}=await import(d+"/src/ktx2-logic.mjs");
for(const f of fs.readdirSync(d+"/public/assets/rcss").filter(f=>f.endsWith(".ktx2"))){const w=fs.readFileSync(d+"/public/assets/rcss/"+f);try{console.log(f,smallCut(readLevels(w.subarray(0,KTX2_HEAD),w.length)).drop);}catch(e){console.log(f,e.message);}}
