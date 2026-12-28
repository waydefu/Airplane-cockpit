// node cost.mjs tier rounds : CPU ms of the software renderer per picture of the scenery alone, old (8192) and new (8182) in turn
import {open} from "./h.mjs";import {views} from "./views.mjs";import {variants} from "./variants.mjs";
// variants in turn with the old one
const [tier="medium",rounds="5",names="near,near5,runway5,cockpit,far,stand,air"]=process.argv.slice(2);
const L=["old",...Object.keys(variants)],P=[];for(const n of L){const {b,p}=await open(n==="old"?8192:8182,{w:844,h:390,tier,edits:variants[n]||null});P.push({b,p});}
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
for(const n of names.split(",")){const v={...views[n],time:+(process.env.TIME??11)},R=L.map(()=>[]);
 for(const {p} of P)await p.evaluate(async v=>{const {env,camera,place,step,until}=T;env.setTime(+(v.time??11));env.setWeather("clear");camera.fov=50;camera.updateProjectionMatrix();camera.position.set(...place(...v.from));camera.lookAt(...place(...v.to));camera.updateMatrixWorld();for(let i=0;i<12;i++){step(1);await new Promise(r=>setTimeout(r,60));}await until(()=>env.ground.settled);},v);
 for(let i=0;i<+rounds;i++)for(const j of i%2?[...L.keys()].reverse():L.keys())R[j].push(await P[j].p.evaluate(()=>{const gl=T.renderer.getContext(),px=new Uint8Array(4),draw=()=>{T.renderer.clear();T.renderer.render(T.env.scene,T.camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);};draw();const t=performance.now();for(let k=0;k<12;k++)draw();return (performance.now()-t)/12;}));
 for(let j=1;j<L.length;j++)console.log(tier,n,L[j],med(R[0].map((a,i)=>R[j][i]/a)).toFixed(3));}
for(const {b} of P)await b.close();
