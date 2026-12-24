// Outside shots of the ritual film. Seconds of the film: bars of Vanguard are 1.8 s, a bar begins at 1.8*k-4.9.
const kit=await import("../filmsrc/tests/aircraft-kit.mjs"),sim=await import("../filmsrc/src/sim.mjs");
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
const navs=()=>{const s=kit.onGroundPower();kit.press(s,"WingLtSwtch");return s;};
const nav=s=>{sim.selectPosition(s,"NavLogoLtSwtch",1);return s;};
const waiting=()=>nav(offered()),flashing=()=>{const s=nav(quiet());kit.press(s,"BeaconLtSwtch");return s;};
const turning=()=>nav(starting()),running=()=>nav(live());
const rolling=()=>{const s=running();kit.press(s,"TurnoffLtSwtch");sim.selectPosition(s,"NoseLtSwtch",1);kit.run(s,2);return s;};
export const blazing=()=>{const s=rolling();kit.press(s,"WingLtSwtch");sim.selectPosition(s,"StrobeLtSwtch",2);for(const id of ["LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"])sim.selectPosition(s,id,2);kit.run(s,8);return s;};
// the marshaller's head and the way it looks, measured from pictures: straight in front is 6 degrees
const m=[-17.2,-2.335,3.25],about=(deg,r,up)=>[m[0]+Math.cos(deg*Math.PI/180)*r,m[1]+up,m[2]+Math.sin(deg*Math.PI/180)*r];
const unlit=()=>kit.withBothEngines();
const everything=s=>{kit.press(s,"BeaconLtSwtch","TurnoffLtSwtch","WingLtSwtch");sim.selectPosition(s,"NavLogoLtSwtch",1);sim.selectPosition(s,"StrobeLtSwtch",2);for(const id of ["LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"])sim.selectPosition(s,id,2);kit.run(s,8);return s;};
const FZ=Number(process.env.FZ||-.8);
const apuTurns=()=>{const s=nav(kit.onGroundPower());kit.press(s,"APUMasterBtn","APUStartBtn");for(let i=0;i<400&&s.apuN<18;i++)sim.advance(s,.25);return s;};
const fires=()=>{const s=turning();for(let i=0;i<900&&!(s.engines[1].n1>13);i++)sim.advance(s,.25);return s;};
export const shots={
 apuout:{s:2.75,time:4.86,weather:"scattered",from:apuTurns,adv:12,speed:2,at:u=>({p:mix([37.5,1.0,3.9],[37.0,1.0,3.3],soft(u)),t:mix([36.0,1.4,0],[35.95,1.4,0],u),fov:21})},
 hot:{s:3.65,time:5.12,weather:"scattered",from:fires,adv:6,speed:2,at:u=>({p:mix([27.6,-2.62,-6.75],[26.2,-2.62,-6.6],soft(u)),t:mix([13.5,-1.75,-6.35],[13.5,-1.75,-6.3],u),fov:14.5})},
 day:{s:6.4,weather:"scattered",from:blazing,time:5.75,hours:u=>5.75+12.3*(u*.8+ease(u)*.2),speed:60,at:u=>({p:mix([-14.4,-3.1,24.6],[-17,-2.9,22.6],soft(u)),t:mix([11,1.4,0],[10,1.2,0],u),fov:36})},
 fire:{s:3.15,time:18.65,weather:"scattered",from:unlit,mid:[1.28,everything],speed:6,at:u=>{const a=n(31,24,soft(u))*Math.PI/180,r=n(13.6,11.2,soft(u));return {p:[-4-Math.cos(a)*r,-3.5,Math.sin(a)*r],t:[n(3.4,2.6,u),n(.75,.5,u),n(FZ,FZ-.3,u)],fov:41};}},
 sleep:{s:5.9,time:4.8,weather:"scattered",from:cold,speed:4,at:u=>({p:mix([-31,-3.3,-19],[-25,-3.05,-14.5],u),t:mix([10,1.2,0],[10,1.0,0],u),fov:30})},
 wheel:{s:3.6,time:4.8,weather:"scattered",from:cold,at:u=>({p:mix([-3.2,-3.62,-3.4],[-1.5,-3.5,-2.65],soft(u)),t:mix([4.5,-3.0,.3],[4.5,-2.7,.2],u),fov:36})},
 nav:{s:3.6,time:4.82,weather:"scattered",from:navs,mid:[.12,nav],at:u=>({p:mix([13.6,-.35,21.5],[14.6,-.1,20.3],soft(u)),t:mix([24.5,1.2,8.2],[24.8,1.5,7.6],u),fov:38})},
 man:{s:1.8,time:4.9,weather:"scattered",from:waiting,crew:true,adv:1,speed:4,at:u=>({p:mix([-23.2,-2.68,5.5],[-22.4,-2.6,5.2],u),t:[-10,-1.45,1.2],fov:34})},
 beacon:{s:4.2,time:4.9,weather:"scattered",from:flashing,at:u=>({p:mix([-9.5,-3.3,-7.2],[-8.3,-3.2,-6.4],u),t:[6,-.9,.4],fov:36})},
 fan:{s:5.4,time:5.0,weather:"scattered",from:turning,adv:9,at:u=>({p:mix([5.0,-2.35,-7.6],[7.0,-2.2,-6.15],soft(u)),t:[9.4,-2.14,-5.74],fov:n(33,30,u)})},
 taxi:{s:.9,time:5.0,weather:"scattered",from:rolling,at:u=>({p:mix([-22,-3.42,-1.3],[-21.3,-3.42,-1.15],u),t:[6,-.6,0],fov:31})},
 blaze:{s:2.4,time:5.0,weather:"scattered",from:blazing,at:u=>({p:mix([-20.6,-3.42,-1.0],[-18.6,-3.4,-.6],u),t:[6,-.6,0],fov:31})},
 dawn:{s:5.44,time:5.62,weather:"scattered",from:blazing,speed:8,at:u=>{const a=n(207,140,soft(u))*Math.PI/180,r=n(27,30,u);return {p:[9+Math.cos(a)*r,n(-3.25,.6,ease(u)),Math.sin(a)*r],t:[n(9,8,u),n(1.2,.1,u),0],fov:33};}},
 face:{s:12.71,time:18.12,weather:"scattered",from:live,crew:true,speed:3,at:u=>{const v=Math.min(1,u/.76),e=soft(v)*(1-v)+ease(v)*v,q=Math.max(0,(u-.76)/.24);return {p:about(n(205,6,e),n(3.0,1.02,e)-q*.16,n(-.28,.0,e)),t:[m[0],m[1]+n(.28,.03,e)*(1-e)+0*e,m[2]],fov:36};}}
};
