import fs from "node:fs";const {PIECES}=await import(process.argv[2]+"/src/chatter-scripts.mjs");const c=JSON.parse(fs.readFileSync(process.argv[2]+"/public/audio/chatter/chatter.json"));
console.log(JSON.stringify(PIECES[0]).slice(0,500));console.log(JSON.stringify(Object.entries(c.clips).slice(0,2)));
const len=p=>{let s=0;(p.lines||[]).forEach((l,i)=>{const id=Object.keys(c.clips).find(k=>k===p.id+"-"+(i+1)||k===p.id+"-"+(i+1)+".mp3");const e=c.clips[id];const d=e?.seconds??e?.duration??(typeof e==="number"?e:0);s+=d+((l.wait||[0])[0]||0);});return s;};
console.log(PIECES.map(p=>[p.id,p.lines?.length,+len(p).toFixed(1)]).sort((a,b)=>a[2]-b[2]).slice(0,12).join(" | "));
