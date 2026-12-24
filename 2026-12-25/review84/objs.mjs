import {ground,kit,size,tow} from "./kit.mjs";
const R="REPO/";
const tl=await import(R+"src/tug-logic.mjs"),tc=await import(R+"src/tug-crew-logic.mjs"),gl=await import(R+"src/ground-layout.mjs"),ap=await import(R+"src/airport-logic.mjs"),gc=await import(R+"src/ground-crew-logic.mjs"),tp=await import(R+"src/tug-people-logic.mjs");
const {route}=kit,plan=tl.tugPlan(ap.OUR_STAND);
// ship frame at stand 88: x aft, MAIN_X=15.34; z left.  ahead = 15.34-x ; right = -z
const stand=size.parkedAt(ap.OUR_STAND),toRun=(x,z)=>size.pointOf(stand,15.34-x,-z);
export const objects=[];
for(const who of tc.TUG_CREW){const o=tc.newPersonPlace();plan.placeCrew(who,"taxi",300,1000,0,o);objects.push({id:"push crew "+who,u:o.u,v:o.v,r:.3});}
const tug=plan.place("taxi",0,1000,tl.newTugPlace("bar"));objects.push({id:"tractor",u:tug.u,v:tug.v,r:1.1},{id:"tractor bar",u:tug.bar.u,v:tug.bar.v,r:.1});
for(const id of gl.VEHICLE_IDS){if(id==="tug")continue;const o=gl.placeVehicle(id,null,{});const [u,v]=toRun(o.x,o.z);objects.push({id:"vehicle "+id,u,v,r:gl.VEHICLES[id].size[1]/2});}
if(process.argv[1].endsWith("objs.mjs"))for(const o of objects){const s=ground.SOLIDS.filter(()=>true);let d=1e9,w="";for(const {line,radius,id} of s)for(let i=0;i<line.length;i++){const a=line[Math.max(0,i-1)],b=line[i],du=b[0]-a[0],dv=b[1]-a[1],t=Math.max(0,Math.min(1,((o.u-a[0])*du+(o.v-a[1])*dv)/(du*du+dv*dv||1))),x=Math.hypot(o.u-a[0]-t*du,o.v-a[1]-t*dv)-radius;if(x<d){d=x;w=id;}}
 console.log(o.id.padEnd(26),o.u.toFixed(1),o.v.toFixed(1),"pavement",ground.onPavement(o.u,o.v),"nearest solid",w,d.toFixed(1));}
