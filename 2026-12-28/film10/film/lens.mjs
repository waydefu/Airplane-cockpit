// node film/lens.mjs : is the lens of the outside camera shifted, and where does a point straight ahead land?
import {reel} from "./reel.mjs";
const r=await reel({still:true,width:640,height:268,cold:true,time:5.7,view:"outFront"});await r.hold();
const m=[-17.2,-2.335,3.25];for(let i=0;i<3;i++)await r.frame({frame:"scene",p:[m[0]+1,m[1],m[2]],t:m,fov:36,near:.2},null,20);
console.log(JSON.stringify(await r.p.evaluate(()=>{const out=[];film.stage.scene.traverse(o=>{if(o.isCamera)out.push([o.name,o.type,o.projectionMatrix.elements.map(x=>+x.toFixed(3)),o.view]);});const rc=film.canvas.getBoundingClientRect();
 const men=[];film.stage.scene.traverse(o=>{if(/marshal|crew|man|head/i.test(o.name)&&men.length<40){const e=o.matrixWorld.elements;men.push([o.name,+e[12].toFixed(2),+e[13].toFixed(2),+e[14].toFixed(2)]);}});
 return {out,cam:film.camera.type,pe:film.camera.projectionMatrix.elements,view:film.camera.view,canvas:[film.canvas.width,film.canvas.height,rc.x,rc.y,rc.width,rc.height],men};})));await r.close();
