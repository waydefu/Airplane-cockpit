// node clips.mjs NAME...: moving pictures for the animatic, 12 a second
import {reel} from "./reel.mjs";import fs from "node:fs";
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),ease=u=>u*u*(3-2*u),FPS=Number(process.env.FPS||12),W=Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const move=(p0,p1,t0,t1,f0,f1=f0,more={})=>u=>({p:mix(p0,p1,u),t:mix(t0,t1,u),fov:n(f0,f1,u),...more});
export const clips={
 sleep:{cold:true,time:4.8,s:6,still:true,cam:move([-31,-3.0,-19],[-26,-2.85,-15.5],[10,1.2,0],[10,1.1,0],30)},
 cap:{at:"roll100",time:5.4,s:1.6,view:"captain",cam:()=>null},
 capup:{at:"rotate",time:5.4,s:2,view:"captain",cam:()=>null},
 pfd:{at:"roll100",time:5.4,s:1.4,view:"captain",cam:move([-.06,.40,.62],[-.07,.40,.62],[-.55,.236,.592],[-.55,.236,.592],8.6,8.2,{inside:true})},
 ewd:{at:"roll100",time:5.4,s:1.2,view:"captain",cam:move([-.08,.42,.0],[-.10,.41,.0],[-.55,.301,.0],[-.55,.300,0],5.6,5.2,{inside:true})},
 skim:{at:"roll100",time:5.25,s:1.6,cam:move([-6,-2.9,-4.6],[-6,-2.9,-4.6],[-60,-3.2,-5],[-60,-3.2,-5],64)},
 wing:{at:"roll100",time:5.25,s:1.4,cam:move([9,.9,-2.3],[9,.9,-2.3],[19,.2,-17],[19,.4,-17],50,50,{frame:"ship"})},
 top:{at:"roll100",time:5.25,s:1.6,cam:move([10,62,.1],[14,56,.1],[10,0,0],[14,0,0],42)},
 fin:{at:"roll100",time:5.25,s:1.4,cam:move([42,9.5,0],[41,9.2,0],[-30,-1,0],[-30,-1,0],52)},
 gear:{at:"rotate",time:5.25,s:2,cam:move([27,-3.0,-8.5],[28,-3.0,-9],[15,-2.2,0],[15,-1.6,0],44)},
 noseup:{at:"rotate",time:5.25,s:2,cam:move([-20,-3.4,-5],[-26,-3.9,-6],[6,.4,0],[6,1.4,0],38)},
 bank:{at:"ft500",time:5.36,s:2.5,cam:move([6,3,-52],[14,4,-50],[10,0,0],[10,0,0],34)},
 line7:{at:"lineUp",time:5.25,s:4.2,off:true,still:true,cam:move([-39,-3.0,-3.2],[-35.4,-3.0,-2.8],[6,-.4,0],[6,-.4,0],27)},
 hit7:{at:"lineUp",time:5.25,s:3.6,off:true,still:true,lampsAt:1.75,cam:move([-34.5,-2.9,-2.6],[-31,-2.9,-1.9],[6,-.4,0],[6,-.5,0],27)},
 capline:{at:"lineUp",time:5.25,s:2.2,off:true,still:true,view:"captain",cam:()=>null},
 cap7:{at:"roll100",time:5.25,s:1.6,view:"captain",cam:()=>null},
 pfd7:{at:"roll100",time:5.25,s:1.4,view:"captain",cam:move([-.06,.40,.62],[-.07,.40,.62],[-.55,.236,.592],[-.55,.236,.592],8.6,8.2,{inside:true})},
 v17:{at:"roll100",time:5.25,s:1.6,view:"captain",skip:Number(process.env.SKIP||8.6),cam:move([-.06,.40,.62],[-.07,.40,.62],[-.55,.236,.592],[-.55,.236,.592],8.6,8.2,{inside:true})},
 capup7:{at:"rotate",time:5.25,s:2,view:"captain",cam:()=>null},
 retract:{at:"rotate",time:5.25,s:2.5,skip:Number(process.env.SKIP2||4),cam:move([-13,-6.5,-9],[-12,-7,-10],[10,-1.5,0],[10,-1.5,0],42)},
 noon:{cold:true,time:12,s:2.5,still:true,cam:move([-29,-3.0,-17.5],[-27.5,-2.9,-16.5],[10,1.2,0],[10,1.1,0],30)},
 sleep2:{cold:true,time:4.8,s:5.5,still:true,cam:move([-3.2,-3.0,-4.4],[-1.0,-2.9,-3.6],[4.5,-2.6,.3],[4.5,-2.4,.2],38)},
 dark:{cold:true,time:4.8,s:6,still:true,view:"captain",cam:move([.62,.60,.42],[.36,.56,.36],[-.55,.36,.12],[-.55,.36,.12],56,52,{inside:true})},
 apu:{at:"stand",time:4.86,s:7,cam:move([42.2,.2,-5.4],[41.0,.5,-4.4],[35.2,1.5,0],[35.3,1.6,0],30,28)},
 push:{at:"push60",time:4.95,s:5.5,cam:move([-23,-3.0,8.5],[-19,-2.7,9.5],[0,-1.2,0],[2,-1.0,0],36)},
 pushup:{at:"push60",time:4.95,s:4,cam:move([-24,-2.6,-9],[-22,-2.4,-10],[4,-1,0],[4,-.8,0],36)},
 taxi:{at:"taxi",time:5.05,s:5,cam:move([50,5,-13],[44,3.6,-15],[-4,0,0],[-4,0,0],36)},
 line:{at:"lineUp",time:5.25,s:3,off:true,still:true,cam:move([-37,-3.0,-3.0],[-35.4,-3.0,-2.8],[6,-.4,0],[6,-.4,0],27)},
 hit:{at:"lineUp",time:5.25,s:4.5,off:true,still:true,lampsAt:1.3,cam:move([-24,-3.0,-3.4],[-21.5,-3.0,-2.6],[4,-.9,0],[4,-1.0,0],36)},
 hitb:{at:"lineUp",time:5.25,s:3.5,off:true,still:true,lampsAt:1.3,cam:move([-34.5,-2.9,-2.6],[-31,-2.9,-1.9],[6,-.4,0],[6,-.5,0],27)},
 behind:{at:"lineUp",time:5.25,s:3,still:true,cam:move([47,-1.6,1.4],[45,-1.2,.9],[0,.6,0],[0,.6,0],40)},
 tail:{at:"roll100",time:5.25,s:3,cam:move([52,2.6,9],[56,3.4,8],[0,1,0],[0,1,0],38)},
 engine:{at:"roll100",time:5.25,s:2.5,cam:move([19,-2.6,9.4],[18,-2.7,9.6],[-6,-2,3],[-6,-2,3],42)},
 wheel:{at:"roll100",time:5.25,s:2.5,cam:move([7,-3.0,-3.2],[6,-3.0,-3.0],[-12,-3.3,0],[-12,-3.2,0],50)},
 nose:{at:"roll100",time:5.25,s:2.5,cam:move([-27,-3.0,-4],[-24,-3.0,-4.2],[6,-.8,0],[6,-.6,0],34)},
 lift:{at:"rotate",time:5.3,s:5,cam:u=>({p:[322,-2.2,470],t:[8,0,0],fov:n(30,34,u),frame:"scene",aim:true})},
 lift2:{at:"rotate",time:5.3,s:4,cam:move([45,-2.6,12],[50,-3.4,14],[4,.6,0],[2,1.2,0],34)},
 climb:{at:"ft500",time:5.32,s:4.5,cam:move([-32,-7,-14],[-28,-6,-20],[8,0,0],[8,0,0],36)},
 dawn:{at:"ft2000",time:5.36,s:9,cam:u=>({p:mix([40,-1,20],[62,9,1],ease(u)),t:mix([4,0,0],[-6,2,0],ease(u)),fov:n(38,42,u)})},
 empty:{at:"ft2000",time:5.36,s:6,cam:u=>({p:[278.3-2.2,-2.6,n(-900,-894,u)],t:[278.3,-1.2,-600],fov:36,frame:"scene"})},
 inside:{at:"roll100",time:5.25,s:2.5,view:"captain",cam:()=>null}};
const names=process.argv.slice(2);let r=null;
for(const name of names){const c=clips[name],dir=`${process.env.OUT||"clips"}/${name}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(!r)r=await reel({width:W,height:H,at:c.at,time:c.time,cold:c.cold});else{await r.set({time:c.time});if(c.at)await r.go(c.at);}
  await r.see(c.view||"outFront");await r.p.waitForTimeout(3000);await r.hold();if(!c.still)await r.run();if(c.off){await r.lamps(false);console.log(JSON.stringify(await r.p.evaluate(()=>film.getState().exteriorLights)));}
  const N=Math.round(c.s*FPS),t0=Date.now();for(let k=0;k<(c.skip||0)*20;k++)await r.frame(c.cam(0),null,50);if(c.skip)console.log('skipped',JSON.stringify(await r.where()));for(let k=0;k<(c.skip?0:14);k++){if(c.off)await r.lamps(false);await r.frame(c.cam(0),null,20);};
  for(let i=0;i<N;i++){if(c.off)await r.lamps(!!c.lampsAt&&i/FPS>=c.lampsAt);await r.frame(c.cam(i/(N-1)),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);}
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await r.where()));await r.free();}
await r.close();
