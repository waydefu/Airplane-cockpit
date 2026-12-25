import fs from "node:fs";import {gunzipSync} from "node:zlib";
const d=gunzipSync(fs.readFileSync("REPO/public/assets/rcss/airport.bin.gz")),n=d.readUInt32LE(4),j=JSON.parse(d.subarray(8,8+n)).buffers;
const F=(name,T=Float32Array)=>{const {offset,length}=j[name],a=d.byteOffset+8+n+offset;return new T(d.buffer.slice(a,a+length*T.BYTES_PER_ELEMENT));};
const info=F("lights.info"),pos=F("lights.position"),col=F("lights.color",Uint8Array),seen={};
for(let i=0;i<info.length/3;i++){const k=info[3*i+1];if(![2,4,6].includes(k))continue;const key=[k,info[3*i],pos[3*i+1].toFixed(1),[...col.slice(4*i,4*i+3)]].join(" ");seen[key]=(seen[key]||0)+1;}console.log(seen);
const cl=(x,a,b)=>Math.min(b,Math.max(a,x)),ss=(a,b,x)=>{const t=cl((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const paint=(px,g,on,ms=64)=>{px=cl(px,1.6,ms);let sum=0,peak=0;const N=Math.ceil(px)+2;for(let s=0;s<16;s++){const ox=(s%4)/4,oy=(s>>2)/4;for(let y=-N;y<=N;y++)for(let x=-N;x<=N;x++){const u=(x+ox)/px*2,v=(y+oy)/px*2,r=u*u+v*v;if(r>1)continue;const c=Math.min(1,on*g(r));sum+=c/16;peak=Math.max(peak,c);}}return [px.toFixed(1),sum.toFixed(1),peak.toFixed(2)].join("/");};
const size=+process.argv[2]||1;
for(const D of [60,300,1000,2540]){
 const base=1.05+150/(D+60),old=(m,s)=>paint(size*base*m,r=>{const q=1-r;return q*q*q*.55+(1-ss(0,.16,r))*1.25;},2.5*s*cl(1250/(D+260),.22,1.7));
 const gl=size*(8+300/(D+45)),pt=Math.max(1.5,size*base*.55),vc=Math.min(.25,pt*pt/(gl*gl)*.25),glow=paint(gl,r=>{const q=1-r;return q*q*vc/(vc+r)*3.6;},2.5*cl(1500/(D+400),.5,1.7));
 console.log(D,"m  px/sum/peak  main",old(1.9,1.6),"| #95 now",old(1,1),"| in glow",glow);}
