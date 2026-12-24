// node fly.mjs PREFIX WEATHER HOUR HEIGHT_M BEARING DOWN ... (five each)
const {chromium}=await import(process.env.NODE_TOOLS+"/node_modules/playwright/index.mjs");import fs from "node:fs";
const src=fs.readFileSync(process.env.A320_WORK+"/step7/tests/browser-land.mjs","utf8"),i=src.indexOf("const setUp="),j=src.indexOf("async function drawing");
const setUp=eval("("+src.slice(i+12,j).trim().replace(/;$/,"").replaceAll("320,200","720,450").replace('tier:"low"','tier:"high"').replace("Pure","Pure").replace("antialias","antialias").replace("{canvas}","{canvas,preserveDrawingBuffer:true}").replace("fov","fov")+")");
const b=await chromium.launch(),p=await b.newPage();p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(m.type()==="error"||/WebGL/.test(m.text()))console.log(m.text().slice(0,300));});
await p.goto("http://127.0.0.1:8126/",{waitUntil:"domcontentloaded"});await p.evaluate(setUp);
const a=process.argv.slice(3);
for(let k=0;k<a.length;k+=5){const [w,...n]=a.slice(k,k+5),[hour,height,bearing,down]=n.map(Number);
 const png=await p.evaluate(async([w,hour,height,bearing,down])=>{
  T.env.setTime(hour);T.env.setWeather(w);T.look(3000,5,bearing,down);for(const o of T.env.scene.children)if(!/sky|cloud|star/.test(o.name))o.visible=false,o.material&&(o.material.visible=false);const h0=performance.now();
  const end=performance.now()+9000;for(let h=5;performance.now()<end;h=Math.min(height,h+Math.max(20,height/60))){T.look(3000,h,bearing,down);T.step(.4);await new Promise(r=>setTimeout(r,30));}
  await new Promise(r=>setTimeout(r,2500));for(let i=0;i<8;i++){T.step(.4);await new Promise(r=>setTimeout(r,20));}
  console.error("ms",Math.round(performance.now()-h0));return T.renderer.domElement.toDataURL("image/png");},[w,hour,height,bearing,down]);
 fs.writeFileSync(`${process.env.A320_WORK}/shots/fly-${process.argv[2]}-${w}-${hour}-${height}.png`,Buffer.from(png.split(",")[1],"base64"));console.log(w,hour,height);}
await b.close();
