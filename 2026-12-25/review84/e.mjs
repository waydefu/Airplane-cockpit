import {ground,tow} from "./kit.mjs";
// nearest distance from pavement (fine grid along pavement) to solids of kind fence/building
const seg=(p,a,b)=>{const du=b[0]-a[0],dv=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*du+(p[1]-a[1])*dv)/(du*du+dv*dv||1)));return Math.hypot(p[0]-a[0]-t*du,p[1]-a[1]-t*dv);};
for(const sol of ground.SOLIDS){let best=[1e9];const us=sol.line.map(p=>p[0]),vs=sol.line.map(p=>p[1]);
 for(let u=Math.min(...us)-60;u<=Math.max(...us)+60;u+=3)for(let v=Math.min(...vs)-60;v<=Math.max(...vs)+60;v+=3){if(!ground.onPavement(u,v))continue;for(let i=1;i<sol.line.length;i++){const d=seg([u,v],sol.line[i-1],sol.line[i])-sol.radius;if(d<best[0])best=[+d.toFixed(1),u|0,v|0];}}
 console.log(sol.id,sol.what,best.join(" "));}
