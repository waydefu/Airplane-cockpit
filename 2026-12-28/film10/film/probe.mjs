import {reel} from "./reel.mjs";
const r=await reel({width:640,height:268,at:"takeoff:15",time:5.15,gpu:false});await r.see("captain");await r.p.waitForTimeout(2500);await r.hold();const pose={p:[.32,.685,.5],t:[-2,.13,.38],fov:54.5,inside:true};for(let i=0;i<4;i++)await r.frame(pose,i==3?"plan/test/probe.jpg":null,33);
console.log(await r.p.evaluate(async()=>{const T=await import("three"),c=film.camera,out=[];let root=null;const seen=new Set();for(const k in film.craft){}
 const scenes=[film.stage.scene];for(const o of [film.craft?.cockpit,film.craft?.interior,film.craft?.scene,film.craft?.camera?.parent])if(o)scenes.push(o);let top=c;while(top.parent)top=top.parent;scenes.push(top);
 const pts={plate:[1180/1920,520/804],plate2:[1165/1920,520/804],plate3:[1212/1920,522/804],dcdu:[1190/1920,778/804],capt:[1187/1920,426/804]};
 out.push("keys "+Object.keys(film.craft).join(","));out.push("scenes "+scenes.map(s=>s.name+":"+s.type+":"+s.children.length).join(" | "));
 for(const [n,[x,y]] of Object.entries(pts)){const q=new T.Raycaster();q.setFromCamera(new T.Vector2(x*2-1,1-y*2),c);for(const s of new Set(scenes)){let h=[];try{h=q.intersectObject(s,true);}catch(e){out.push("err "+e.message);}
  for(const k of h.slice(0,3)){const chain=[];let o=k.object;while(o&&chain.length<4){chain.push(o.name||o.type);o=o.parent;}out.push(n+" "+k.distance.toFixed(3)+" "+chain.join("<")+" mat="+(k.object.material?.name)+" tris="+(k.object.geometry.index?.count/3)+" p="+k.point.toArray().map(v=>v.toFixed(3)));}}}
 return out.join("\n");}));await r.close();
