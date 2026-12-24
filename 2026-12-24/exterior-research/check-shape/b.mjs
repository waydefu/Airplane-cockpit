const {loadObjects}=await import(process.env.A320_WORK+"/step7/scripts/aircraft/model.mjs");
const o=loadObjects(process.env.A320_WORK+"/tarcmp/new/vendor/flightgear-a320/Models/Fuselage/res");
for(const q of o)if(/Apu|^Door[LR]|MLGCables|StaticEl|Antenna|Exit/i.test(q.name)){const r=[0,1,2].map(k=>{const v=q.verts.map(p=>p[k]);const a=Math.min(...v),b=Math.max(...v);return (k?a:a+2.329).toFixed(2)+".."+(k?b:b+2.329).toFixed(2)});console.log(q.name,r.join(" | "));}
