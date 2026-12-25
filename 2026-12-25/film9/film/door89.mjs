import {reel} from "./reel.mjs";
const f=await reel({width:1000,height:620,at:"stand",time:9.5});
console.log(await f.p.evaluate(async()=>{const s=film.getState();const d=await import(new URL('./src/doors-logic.mjs',document.baseURI).href);const k=Object.keys(s).filter(x=>/door/i.test(x));const o=JSON.stringify(s[k[0]]).slice(0,300);const id=d.DOOR_IDS[0];const g=s[k[0]][id];if(typeof g==="object"){for(const n of Object.keys(g))if(typeof g[n]==="number")g[n]=1;}else{s.doors[id]=1;s.doorTargets[id]=1;s.doors.cargoFwd=1;s.doorTargets.cargoFwd=1;}if(g?.target!==undefined)g.target=1;film.stage.setState();return [k,o,d.DOOR_IDS,JSON.stringify(s[k[0]][id])];}));
await f.adv(20);await f.hold();for(let i=0;i<60;i++)await f.p.evaluate(()=>turn(200));
for(const [n,p] of [["open",{p:[-1.6,1.2,5.4],t:[2.4,.3,2.0],fov:30}],["edge",{p:[1.0,.6,5.2],t:[3.0,.4,2.0],fov:26}],["cargo",{p:[3.5,-1.6,-6.5],t:[8.2,-1.2,-1.7],fov:34}]])for(let i=0;i<3;i++)await f.frame(p,`plan/d89-${n}.jpg`);
await f.close();
