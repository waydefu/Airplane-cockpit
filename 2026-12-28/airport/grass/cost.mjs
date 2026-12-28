// node cost.mjs tier rounds : CPU ms of the software renderer per picture of the scenery alone, old (8192) and new (8182) in turn
import {open} from "./h.mjs";import {views} from "./views.mjs";
const [tier="medium",rounds="5",names="near,near5,runway5,cockpit,far,stand,air"]=process.argv.slice(2);
const P=[];for(const port of [8192,8182]){const {b,p}=await open(port,{w:844,h:390,tier});P.push({b,p});}
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
for(const n of names.split(",")){const v={...views[n],time:+(process.env.TIME??11)},R=[[],[]];
 for(const {p} of P)await p.evaluate(async v=>{const {env,camera,place,step,until}=T;env.setTime(v.time??11);env.setWeather("clear");camera.fov=50;camera.updateProjectionMatrix();camera.position.set(...place(...v.from));camera.lookAt(...place(...v.to));camera.updateMatrixWorld();for(let i=0;i<12;i++){step(1);await new Promise(r=>setTimeout(r,60));}await until(()=>env.ground.settled);},v);
 for(let i=0;i<+rounds;i++)for(const j of i%2?[1,0]:[0,1])R[j].push(await P[j].p.evaluate(()=>{const gl=T.renderer.getContext(),px=new Uint8Array(4),draw=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);};draw();const t=performance.now();for(let k=0;k<12;k++)draw();return (performance.now()-t)/12;}));
 console.log(tier,n,med(R[0]).toFixed(1),med(R[1]).toFixed(1),"new/old",med(R[0].map((a,i)=>R[1][i]/a)).toFixed(3),R[0].map((a,i)=>(R[1][i]/a).toFixed(2)).join(" "));}
for(const {b} of P)await b.close();
