import {reel} from "./reel.mjs";
const r=await reel({width:320,height:134,at:"uncoupling:52",time:5.02});
const look=()=>r.p.evaluate(()=>{let o=null;film.stage.scene?.traverse?.(x=>{if(x.name==="ground:tug")o=x;});const s=film.getState();return [o?o.children[0].matrix.elements[12].toFixed(3):"no tug",s.departure.stage,s.departure.seconds.toFixed(3),s.departure.held];});
for(const at of process.argv.slice(2)){await r.go(at);await r.run();await r.p.waitForTimeout(3000);await r.hold();const out=[];let a=await look();for(let k=0;k<36;k++){await r.frame({p:[-19,-2.6,10],t:[0,-1.2,0],fov:40},null,1000/30);const b=await look();out.push((b[0]-a[0]).toFixed(3)+"@"+b[2]);a=b;}console.log(at,a.join(" "),"\n",out.join(" "));await r.free();}
await r.close();
