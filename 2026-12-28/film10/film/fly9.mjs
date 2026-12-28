// node fly8.mjs [test] NAME...: from the push-back to the climb, the real page with ?depart, 30 pictures a second.
import {reel} from "./reel.mjs";import fs from "node:fs";
const args=process.argv.slice(2),test=args[0]==="test",names=test?args.slice(1):args,FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),ease=u=>u*u*(3-2*u);
const move=(p0,p1,t0,t1,f0,f1=f0,more={})=>u=>({p:mix(p0,p1,u),t:mix(t0,t1,u),fov:n(f0,f1,u),...more}),PFD=[[-.06,.40,.62],[-.07,.40,.62],[-.55,.236,.592],[-.55,.236,.592]];
const A=(ty,tz,f0,f1=f0)=>move([.21,.63,.52],[.19,.63,.52],[-2,ty,tz],[-2,ty,tz],f0,f1,{inside:true}),B=(ty,x0=.30,x1=.22,f=36)=>move([x0,.66,0],[x1,.66,0],[-2,ty,0],[-2,ty,0],f,f,{inside:true}); // out of the window: what is not made yet stays below the picture
const LIT=[["NavLogoLtSwtch",1],["DomeLtSwtch",2]]; // as in the clips of ground9.mjs before and after
export const clips={
 board:{at:"boarding:150",time:4.51,s:3.4,skip:.3,before:LIT,cam:move([-5.6,-2.55,14.6],[-4.7,-2.35,13.6],[2.6,-1.35,6.6],[2.6,-1.1,6.0],42)},
 boardtop:{at:"boarding:240",time:4.52,s:3.4,skip:.3,before:LIT,cam:move([-3.6,1.5,7.4],[-3.1,1.35,6.8],[2.7,.55,2.8],[2.7,.55,2.6],36)},
 boardbus:{at:"boarding:200",time:4.51,s:3.4,skip:.3,cam:move([-10,-1.2,24],[-9,-1.1,23],[3,-1.6,10],[3,-1.4,9],44)},
 bar:{at:"coupling:19",time:4.62,s:3,skip:.5,cam:move([-9.6,-2.9,5.2],[-9.0,-2.8,5.0],[-3.6,-2.6,.3],[-3.0,-2.6,.3],36)},
 tractor:{at:"coupling:38",time:4.63,s:3,skip:.5,cam:move([-8.0,-3.25,-5.2],[-7.2,-3.2,-5.0],[-6.4,-2.7,0],[-5.0,-2.7,0],44)},
 pin:{at:"coupling:50",time:4.64,s:3.4,skip:.3,cam:move([-6.4,-2.5,4.6],[-5.9,-2.55,4.2],[-3.4,-2.8,.6],[-3.3,-2.9,.5],36)},
 wands:{at:"coupling:117",time:4.65,s:3,skip:.3,cam:move([19.5,-2.5,24],[20.5,-2.4,24.5],[9,-1.9,13],[13,-1.8,15],38)},
 tip:{at:"pushback:10",time:4.67,s:3,cam:move([27.5,-2.2,23.5],[26.5,-2.1,23],[14,-1.2,12],[13,-1.2,11],42)},
 unhook:{at:"uncoupling:22",time:4.78,s:3,skip:.5,cam:move([-10,-2.9,-4.4],[-9.4,-2.8,-4.6],[-4,-2.7,0],[-4.6,-2.7,0],38)},
 thumb:{at:"uncoupling:75",time:4.8,s:3.4,skip:.3,cam:move([-14.6,-1.9,19.4],[-14.0,-1.95,18.8],[-3,-.9,6],[-3,-.8,6],38)},
 thumbin:{at:"uncoupling:75",time:4.8,s:3.4,skip:.3,view:"captain",cam:move([.26,.64,.50],[.24,.64,.50],[-.88,.36,2.06],[-.86,.36,2.06],36,33,{inside:true})},
 walkoff:{at:"askTaxi:2",time:4.81,s:6,skip:.2,cam:move([-20,-2.6,24.5],[-19.2,-2.55,23.4],[-4.5,-1.2,9.5],[-3.5,-1.1,8],40)},
// cleared to push, and the headset person has said that all is clear: only now the beacon; the tractor is already there
 beacon:{at:"confirmPush:14",time:4.655,s:2.6,skip:.3,before:[["BeaconLtSwtch",0]],events:[[1,"BeaconLtSwtch",1]],cam:move([-3.6,-3.38,-2.5],[-2.6,-3.34,-2.1],[14,-1.95,0],[14,-1.95,0],27)},
// the headset person says that all is clear
 clear:{at:"confirmPush:11",time:4.655,s:3.4,skip:.2,cam:move([4.6,-2.3,8.0],[4.2,-2.25,7.6],[-.4,-2.3,4.0],[-.4,-2.25,4.0],37)},
 // the chocks go away while the parking brake still holds: he stands between the camera and the wheel when they do
 chocks:{at:"chocks:14",time:4.66,s:6.4,skip:.1,cam:move([-2.0,-2.95,7.2],[-1.8,-2.85,6.8],[-.3,-2.75,.3],[-.1,-2.6,.8],31)},
 couple:{at:"coupling:36",time:4.93,s:4,skip:2,cam:move([-12.6,-2.75,8.6],[-11.8,-2.6,8.0],[-1.6,-1.9,0],[-1.2,-1.8,0],37)},
 towbar:{at:"coupling:88",time:4.93,s:2.6,cam:move([-9.4,-3.3,-4.6],[-8.6,-3.25,-4.2],[-1.5,-3.0,0],[-1.2,-2.9,0],34)},
 pushB:{at:"pushback:6",time:4.66,s:4,cam:move([-21,.9,-15],[-19,1.3,-16.5],[3,-1.1,0],[4,-1.0,0],36)},
 pushA:{at:"pushback:12",time:4.68,s:3.6,cam:move([59,-2.6,-12],[54,-2.4,-11],[26,.4,0],[24,.4,0],36)},
 fan:{at:"pushback:22",time:4.7,s:4.6,adv:4,cam:move([4.6,-2.35,-8.0],[6.9,-2.2,-6.2],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],33,30)},
 pylon:{at:"pushback:40",time:4.72,s:3,adv:2,cam:move([1.5,-3.0,-13.2],[3.2,-2.9,-12.6],[11.5,-1.7,-5.2],[11.5,-1.7,-5.2],34)},
 hot:{at:"pushback:46",time:4.73,s:3.8,adv:2,cam:move([27.6,-2.62,-6.75],[26.2,-2.62,-6.6],[13.5,-1.75,-6.35],[13.5,-1.75,-6.3],14.5)},
 pushC:{at:"push95",time:4.76,s:3.6,cam:move([-24,6,-22],[-20,5.4,-25],[6,-1,0],[6,-1,0],34)},
 leave:{at:"uncoupling:50",time:5.02,s:3.6,skip:2,cam:move([-19,-2.6,10],[-18,-2.5,9.4],[0,-1.2,0],[0,-1.2,0],40)},
 litgo:{at:"askTaxi:11",time:4.83,s:3.4,skip:.3,before:[["TurnoffLtSwtch",0],["NoseLtSwtch",0]],events:[[.12,"TurnoffLtSwtch",1],[.14,"NoseLtSwtch",1]],cam:move([-25,-3.0,7.6],[-21.5,-2.95,6.2],[5,-.7,1.6],[5,-.6,1.4],33)},
 go:{at:"taxi",time:4.86,s:3,cam:move([-23,-3.1,-3.2],[-22,-3.0,-3.8],[4,-.8,0],[4,-.7,0],34)},
 taxi:{at:"taxi",time:4.88,s:4,cam:move([-28,-2.9,-9.6],[-21.5,-2.95,-7.4],[4,-.6,0],[4,-.55,0],35)}, // not from behind: the grass strips beside the taxiway show there
 spot:{at:"rotate",time:5.1,s:3,cam:move([-34,1.5,-16],[-34,1.5,-16],[2,-2,0],[2,-2,0],44)},
 nosewheel:{at:"taxi",time:5.05,s:3.6,skip:3,cam:move([-9.5,-3.05,-3.0],[-9.0,-3.0,-2.7],[3,-3.0,0],[3,-2.8,0],46)},
 captaxi:{at:"taxi",time:4.9,s:3.6,skip:8,view:"captain",cam:A(.80,.50,31,30)},
 along:{at:"hold",time:5.12,s:3.6,cam:move([-14,2.4,-30],[-10,2.8,-31],[10,0,0],[12,0,0],34)},
 flaps:{at:"afterStart:11",time:4.79,s:3.6,skip:.6,adv:4.5,cam:move([22.4,-2.55,7.3],[22.0,-2.5,7.0],[18.2,-1.25,6.4],[18.2,-1.25,6.4],38)},
 hold:{at:"hold",time:4.95,s:3.6,cam:move([44,6.5,10],[40,5.8,12],[-12,0,0],[-14,0,0],38)},
 capline:{at:"lineUp",time:5.08,s:3.6,off:"taxi",still:true,view:"captain",cam:B(.87)},
 line:{at:"lineUp",time:5.08,s:11,off:"taxi",still:true,lampsAt:6,cam:u=>{const e=u*.6+ease(u)*.4;return {p:mix([-41,-3.0,-1.3],[-30.5,-2.95,-.35],e),t:[6,-.4,0],fov:27};}},
 behind:{at:"lineUp",time:5.09,s:2.2,still:true,cam:move([47,-1.6,1.4],[45,-1.2,.9],[0,.6,0],[0,.6,0],40)},
 above:{at:"lineUp",time:5.09,s:2.2,still:true,cam:move([4,46,.1],[4,42,.1],[-8,0,0],[-8,0,0],46)},
 caplit:{at:"lineUp",time:5.09,s:2.6,still:true,view:"captain",cam:B(.87,.22,.18)},
 n1up:{at:"takeoff:9",time:5.12,s:3.3,view:"captain",skip:.1,cam:move([-.10,.41,.0],[-.125,.41,.0],[-.55,.300,.0],[-.55,.300,0],5.6,5.0,{inside:true})},
 ewd:{at:"roll100",time:5.17,s:2,view:"captain",cam:move([-.10,.41,.0],[-.12,.41,.0],[-.55,.300,.0],[-.55,.300,0],5.2,5.0,{inside:true})},
 engine:{at:"roll100",time:5.17,s:2.2,cam:move([19,-2.6,9.4],[18,-2.7,9.6],[-6,-2,3],[-6,-2,3],42)},
 cap2:{at:"roll100",time:5.17,s:1.6,skip:9,view:"captain",cam:A(.78,.50,29,28)},
 cap:{at:"roll100",time:5.17,s:2.6,view:"captain",cam:A(.78,.50,30,29)},
 wheel:{at:"roll100",time:5.17,s:2,cam:move([7,-3.0,-3.2],[6,-3.0,-3.0],[-12,-3.3,0],[-12,-3.2,0],50)},
 nose:{at:"roll100",time:5.17,s:2,cam:move([-27,-3.0,.9],[-23.5,-3.0,1.2],[6,-.8,0],[6,-.6,0],34)},
 tail:{at:"roll100",time:5.17,s:2,cam:move([52,2.6,9],[55,3.2,8.4],[0,1,0],[0,1,0],38)},
 skim:{at:"roll100",time:5.17,s:2,cam:move([-6,-2.9,-4.6],[-6,-2.9,-4.6],[-60,-3.2,-5],[-60,-3.2,-5],64)},
 top:{at:"roll100",time:5.17,s:2,cam:move([10,62,.1],[14,56,.1],[10,0,0],[14,0,0],42)},
 fin:{at:"roll100",time:5.17,s:2,cam:move([42,9.5,0],[41,9.2,0],[-30,-1,0],[-30,-1,0],52)},
 pfdroll:{at:"roll100",time:5.17,s:2,view:"captain",cam:move(...PFD,8.6,8.2,{inside:true})},
 v1:{at:"roll100",time:5.17,s:2.4,view:"captain",skip:8.4,cam:move(...PFD,8.6,8.2,{inside:true})},
 capup:{at:"rotate",time:5.21,s:3.2,view:"captain",cam:A(.86,.48,31,31)},
 noseup:{at:"rotate",time:5.21,s:3.6,cam:move([-20,-3.4,-5],[-27,-4.0,-6.4],[6,.4,0],[6,1.6,0],38)},
 retract:{at:"rotate",time:5.21,s:3.6,skip:4,cam:move([-13,-6.5,-9],[-11.6,-7.2,-10.4],[10,-1.5,0],[10,-1.5,0],42)},
 lift:{at:"rotate",time:5.21,s:6,cam:u=>({p:[322,-2.2,470],t:[8,0,0],fov:n(30,34,u),frame:"scene",aim:true})},
 climb:{at:"ft500",time:5.30,s:3.7,cam:move([-32,-7,-14],[-28.5,-6.2,-19],[8,0,0],[8,0,0],36)},
 capsky:{at:"ft500",time:5.30,s:3.7,view:"captain",cam:B(.95,.32,.22)},
 dawn:{at:"ft2000",time:5.40,s:7,cam:u=>({p:mix([40,-1,20],[60,8,3],ease(u)),t:mix([4,0,0],[-5,1.7,0],ease(u)),fov:n(38,42,u)})}};
let r=null;
for(const name of names){const c=clips[name],dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(!r)r=await reel({width:W,height:H,at:c.at,time:c.time,gpu:c.at.startsWith("boarding")});else{await r.set({time:c.time});await r.go(c.at);}
  await r.see(c.view||"outFront");await r.p.waitForTimeout(3000);await r.hold();if(!c.still)await r.run();if(c.off)await r.lamps(c.off==="taxi"&&"taxi");for(const e of c.before||[])await r.push(...[e].flat());const wait=[...(c.events||[])];
  const N=Math.round(c.s*FPS)+1,t0=Date.now();for(let k=0;k<(c.skip||0)*20;k++)await r.frame(c.cam(0),null,50);for(let k=0;k<(c.skip?0:14);k++){if(c.off)await r.lamps(c.off==="taxi"&&"taxi");await r.frame(c.cam(0),null,20);}
  for(let i=0;i<N;i++){if(c.off)await r.lamps(c.lampsAt&&i/FPS>=c.lampsAt?true:c.off==="taxi"&&"taxi");while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}if(c.adv&&i)await r.adv(c.adv/FPS);const keep=!test||i===0||i===N>>1||i===N-1;if(test&&!keep&&i%5)continue;
    await r.frame(c.cam(i/(N-1)),keep?(test?`${dir}/${name}-${i===0?0:i===N-1?2:1}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,1000/FPS*(test?5:1));}
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await r.where()));await r.free();}
await r.close();
