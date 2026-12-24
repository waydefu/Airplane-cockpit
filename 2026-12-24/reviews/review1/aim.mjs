// How far does the clamp of the outside camera turn the picture after environment.update() has already aimed for the unclamped one?
const R=process.env.A320_WORK+"/step4/";
const {outsideViews,writeOutsidePose}=await import(R+"src/views-outside.mjs"),{clampOutside}=await import(R+"src/outside-logic.mjs"),{VEHICLES,placeVehicle}=await import(R+"src/ground-layout.mjs");
const boxes=Object.entries(VEHICLES).map(([id,v])=>{try{return {id,place:{...placeVehicle(id,{phase:"active",progress:.5,docked:true},{})},size:v.size,raisedBy:v.raisedBy||0};}catch{return null;}}).filter(Boolean);
const dir=(p,t)=>{const d=[0,1,2].map(i=>t[i]-p[i]),l=Math.hypot(...d);return d.map(x=>x/l);};
for(const aspect of [2,.46])for(const id of Object.keys(outsideViews)){const w=[];writeOutsidePose(w,id,aspect);
  for(const b of [null,...boxes]){const p=w.slice(0,3),before=[...p];if(!clampOutside(p,b?[b]:[]))continue;const a=dir(before,w.slice(3,6)),c=dir(p,w.slice(3,6));
    console.log(aspect,id,b?.id||"hull/ground/reach","moved",Math.hypot(...p.map((x,i)=>x-before[i])).toFixed(2),"m, turned",(Math.acos(Math.min(1,a[0]*c[0]+a[1]*c[1]+a[2]*c[2]))*57.3).toFixed(1),"deg");}}
