import fs from "node:fs";const m=JSON.parse(fs.readFileSync("../glasspix/inside.json"));
const o=m.find(o=>/fabric2/.test(o.m));
for(const s of [1,-1])for(let y=.0;y<.9;y+=.1){let r=[[9,-9],[9,-9]],n=0,zs=[];for(let i=0;i<o.q.length;i+=3){const [x,Y,z]=o.q.slice(i,i+3);if(z*s>0&&Y>=y&&Y<y+.1){n++;zs.push(z*s);r[0]=[Math.min(r[0][0],x),Math.max(r[0][1],x)];r[1]=[Math.min(r[1][0],z*s),Math.max(r[1][1],z*s)];}}zs.sort((a,b)=>a-b);console.log(s,y.toFixed(1),n,"x",r[0],"z",r[1],"median z",zs[n>>1]);}
const names=new Set(m.filter(o=>{for(let i=0;i<o.q.length;i+=3)if(o.q[i]>.45&&o.q[i]<.75&&o.q[i+1]>.6&&o.q[i+1]<.85&&Math.abs(o.q[i+2]-.6)<.35)return 1;}).map(o=>o.n+":"+o.m));console.log([...names].join(" "));
