// Outside shots of the ritual film. Seconds of the film: bars of Vanguard are 1.8 s, a bar begins at 1.8*k-4.9.
const kit=await import("../step7/tests/aircraft-kit.mjs"),sim=await import("../step7/src/sim.mjs");
const ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.5+u*.5,n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
const h=[-17.2,-2.26,3.2],round=(deg,r,up)=>[h[0]+Math.cos(deg*Math.PI/180)*r,h[1]+up,h[2]+Math.sin(deg*Math.PI/180)*r];
const cold=()=>sim.initialState();
const apuStart=()=>{const s=kit.onGroundPower();kit.press(s,"APUMasterBtn");kit.run(s,2);return s;};
const quiet=()=>kit.withApuBleed();
const offered=()=>{const s=kit.withApuBleed();sim.requestService(s,"clearance");kit.run(s,25);return s;};
const starting=()=>{const s=kit.withApuBleed();kit.press(s,"BeaconLtSwtch","eng_mode","Rcutoff");kit.run(s,1);return s;};
export const live=()=>{const s=kit.withBothEngines();kit.press(s,"BeaconLtSwtch");return s;};
const lit=()=>{const s=live();sim.selectPosition(s,"NavLogoLtSwtch",1);kit.press(s,"WingLtSwtch");sim.selectPosition(s,"StrobeLtSwtch",2);for(const id of ["LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"])sim.selectPosition(s,id,2);kit.run(s,8);return s;};
export const FPS=24;
export const shots={
 sleep:{s:5.9,time:5.2,weather:"scattered",from:cold,speed:4,at:u=>({p:mix([-31,-3.3,-19],[-25,-3.05,-14.5],u),t:mix([10,1.2,0],[10,1.0,0],u),fov:30})},
 wheel:{s:3.6,time:5.2,weather:"scattered",from:cold,at:u=>({p:mix([-3.2,-3.62,-3.4],[-1.5,-3.5,-2.65],soft(u)),t:mix([4.5,-3.0,.3],[4.5,-2.7,.2],u),fov:36})},
 tail:{s:3.6,time:5.25,weather:"scattered",from:apuStart,adv:6,speed:4,at:u=>({p:mix([43.5,-2.8,-6.2],[41.5,-1.9,-4.6],soft(u)),t:mix([34,1.6,0],[34.5,1.5,0],u),fov:n(36,32,u)})},
 beacon:{s:4.8,time:5.2,weather:"scattered",from:()=>{const s=quiet();kit.press(s,"BeaconLtSwtch");return s;},at:u=>({p:mix([7.0,-3.55,-2.6],[8.6,-3.5,-1.9],u),t:[13,-2.35,.2],fov:38})},
 man:{s:3.6,time:5.32,weather:"scattered",from:offered,crew:true,adv:1,speed:4,at:u=>({p:mix([-23.4,-2.7,5.6],[-22.0,-2.55,5.1],soft(u)),t:mix([-10,-1.5,1.2],[-10,-1.35,1.2],u),fov:34})},
 fan:{s:7.2,time:5.32,weather:"scattered",from:starting,adv:7,at:u=>({p:mix([5.0,-2.35,-7.6],[7.0,-2.2,-6.15],soft(u)),t:[9.4,-2.14,-5.74],fov:n(33,30,u)})},
 lights:{s:3.2,time:5.2,weather:"scattered",from:lit,at:u=>({p:mix([-21,-3.42,-1.2],[-18.6,-3.4,-.6],u),t:[6,-.6,0],fov:33})},
 dawn:{s:5.44,time:5.62,weather:"scattered",from:live,speed:8,at:u=>{const a=n(207,140,soft(u))*Math.PI/180,r=n(27,30,u);return {p:[9+Math.cos(a)*r,n(-3.25,.6,ease(u)),Math.sin(a)*r],t:[n(9,8,u),n(1.2,.1,u),0],fov:33};}},
 day:{s:6.4,weather:"scattered",from:live,time:5.75,hours:u=>5.75+12.3*(u*.8+ease(u)*.2),speed:60,at:u=>({p:mix([-14.4,-3.1,24.6],[-17,-2.9,22.6],soft(u)),t:mix([11,1.4,0],[10,1.2,0],u),fov:36})},
 face:{s:12.71,time:18.12,weather:"scattered",from:live,crew:true,adv:0,speed:3,at:u=>{const v=Math.min(1,u/.84),e=soft(v);return {p:round(n(205,-8,e),n(3.0,1.0,e)-Math.max(0,(u-.84)/.16)*.16,n(-.35,.0,e)),t:[h[0],h[1]+n(.22,-.02,e),h[2]],fov:36};}}
};
