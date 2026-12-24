import fs from "node:fs";import {gunzipSync} from "node:zlib";import {execSync} from "node:child_process";
for(const [n,b] of [["new",fs.readFileSync("public/assets/rcss/airport.bin.gz")],["main",execSync("git show HEAD:public/assets/rcss/airport.bin.gz",{maxBuffer:1e8})]]){
const d=gunzipSync(b),s=d.readUInt32LE(4),j=JSON.parse(d.subarray(8,8+s)),v=k=>{const {offset,length}=j.buffers[k];return Array.from({length},(_,i)=>d.readFloatLE(8+s+offset+i*4));};
const i=v("lights.info"),p=v("lights.position"),c={};for(let k=0;k<i.length;k+=3){const q=i[k+1];c[q]=(c[q]||0)+1;}console.log(n,i.length/3,c);
for(let k=0;k<i.length;k+=3)if([2,4,6].includes(Math.round(i[k+1])))if(n=="new"||k%60==0)console.log(i[k+1],p.slice(k,k+3).map(x=>x.toFixed(0)).join(),i[k+2].toFixed(2));}
