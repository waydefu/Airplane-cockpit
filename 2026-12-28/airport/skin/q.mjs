import {load} from "./dec.mjs";const nodes=await load("new");
console.log(Object.keys(nodes).join(" "));
const all=Object.values(nodes).flat();const c={};for(const p of all)c[p[3]]=(c[p[3]]||0)+1;console.log("kinds(metal byte)",c);
const wing=all.filter(p=>p[3]===2);
for(const z of [5.21,9.08,12.13,13.55])for(const side of [1,-1]){const x0={5.21:14,9.08:15.62,12.13:16.9,13.55:17.52}[z];const s=wing.filter(p=>Math.abs(p[2]-side*z)<.5&&p[0]>x0-1.5&&p[0]<x0+1.5);const ys=s.map(p=>p[1]);console.log("z",side*z,"n",s.length,"y",Math.min(...ys).toFixed(2),Math.max(...ys).toFixed(2));}
