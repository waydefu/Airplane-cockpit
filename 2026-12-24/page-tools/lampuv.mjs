process.env.SMOKE_CHANNEL="";const {browser}=await import(process.env.A320_WORK+"/step4/tests/browser-kit.mjs");
import fs from "node:fs";
const src=fs.readFileSync(process.env.A320_WORK+"/step4/tests/browser-land.mjs","utf8"),i=src.indexOf("const setUp=")+12,setUp=eval("("+src.slice(i,src.indexOf("\n};\n",i)+2)+")");
const page=await browser.newPage();await page.goto("http://127.0.0.1:8123/",{waitUntil:"domcontentloaded"});await page.evaluate(setUp);
const r=await page.evaluate(async()=>{T.look(1362,8,60,0);await T.until(()=>T.env.scene.getObjectByName("env:ground"),"ground");
 const THREE=await import("three"),m=T.env.scene.getObjectByName("env:ground"),{pavementMesh,layoutPavement}=await import(new URL("src/pavement-logic.mjs",document.baseURI)),{toScene}=await import(new URL("src/scene-frame-logic.mjs",document.baseURI));
 const l=pavementMesh(layoutPavement()).lamps,out=[],ray=new THREE.Raycaster();m.updateMatrixWorld();m.material.side=2;
 for(let i=0;i<l.position.length/3;i++){const p=toScene(l.position[3*i],l.position[3*i+2],[0,0]);ray.set(new THREE.Vector3(p[0],50,p[1]),new THREE.Vector3(0,-1,0));const h=ray.intersectObject(m)[0];out.push([i<l.blue?"b":"g",l.position[3*i],l.position[3*i+2],h?.uv?.x??-1,h?.uv?.y??-1]);}
 return out;});
fs.writeFileSync(process.env.A320_WORK+"/lampuv.json",JSON.stringify(r));console.log(r.length,r.slice(0,3));await browser.close();
