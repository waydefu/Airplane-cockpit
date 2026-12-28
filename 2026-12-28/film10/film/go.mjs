// node film/go.mjs test|shoot: the start of the roll from the captain's seat: levers, instruments and the runway over them
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv[2],test=arg==="test",FPS=30,W=Number(process.env.W||640),H=Math.round(W*.41875/2)*2,S=3.9;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),soft=u=>{const e=u*u*(3-2*u);return e*.6+u*.4;};
const C={a:[[.60,.80,.32],[.38,.72,.44],[-2,.10,.30],[-2,.20,.40],50,49],b:[[.36,.70,.50],[.28,.67,.50],[-2,.33,.36],[-2,.39,.40],56,53]};
const r=await reel({width:W,height:H,at:"takeoff:15",time:5.15,gpu:false});await r.see("captain");await r.p.waitForTimeout(3000);await r.hold();await r.run();
const at=(k,u)=>{const c=C[k],e=soft(u);return {p:mix(c[0],c[1],e),t:mix(c[2],c[3],e),fov:n(c[4],c[5],e),inside:true};};
if(test){for(let i=0;i<14;i++)await r.frame(at("a",0),null,20);for(const k in C)for(const u of [0,1]){for(let i=0;i<4;i++)await r.frame(at(k,u),null,33);const t0=Date.now();await r.frame(at(k,u),`plan/test/go-${k}-${u}.jpg`,33);console.log(k,u,Date.now()-t0,"ms");}
 console.log(await r.p.evaluate(()=>[film.canvas.width,film.canvas.height,film.renderer.getPixelRatio(),film.camera.view?.offsetX]),JSON.stringify(await r.where()));}
else{const dir=`${process.env.OUT||"clips15"}/n_go`,log=[],N=Math.round(S*FPS)+1;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});for(let i=0;i<14;i++)await r.frame(at(arg,0),null,20);
 for(let i=0;i<N;i++){await r.frame(at(arg,i/(N-1)),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);const w=await r.where();log.push([w.n1[0],+w.gs.toFixed(2),+w.h.toFixed(2),+w.pitch.toFixed(2)]);}fs.writeFileSync("plan/log-n_go.json",JSON.stringify(log));}
console.log("DONE");await r.close();
