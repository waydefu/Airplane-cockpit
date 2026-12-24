import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");const t0=Date.now(),say=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1)+"s",...a);
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const stop=setTimeout(async()=>{say("time limit");await b.close();process.exit(2);},54000);
const p=await b.newPage({viewport:{width:640,height:360}});p.on("pageerror",e=>say("ERR",e.message));p.on("console",m=>{if(/^F /.test(m.text())||m.type()==="error")say(m.text().slice(0,300));});
await p.goto("http://127.0.0.1:8126/",{waitUntil:"domcontentloaded"});
const out=await p.evaluate(async()=>{
 const load=n=>import(new URL("src/"+n,document.baseURI)),THREE=await import("three"),{createEnvironment}=await load("environment.mjs"),{createOutside}=await load("outside.mjs"),{createTextures}=await load("textures.mjs"),{createProgress}=await load("progress-logic.mjs"),{createSim}=await load("sim.mjs").catch(()=>({}));
 const canvas=document.createElement("canvas"),r=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});r.autoClear=false;r.setPixelRatio(1);r.setSize(160,90);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.2;
 const cam=new THREE.PerspectiveCamera(45,16/9,1,60000),progress=createProgress(),tex=createTextures({renderer:r,workers:2}),env=createEnvironment({renderer:r,tier:"high",textures:tex,progress});env.setTime(17.4);env.setWeather("scattered");
 await tex.ready();const at=performance.now(),out=createOutside({renderer:r,tier:"high",environment:env,pictures:tex,progress});
 cam.position.set(-16,1,-20);cam.lookAt(12,0,0);cam.updateMatrixWorld();
 void env.load(new AbortController().signal);await out.load().then(()=>console.log("F aircraft"),e=>console.log("F fail "+e));
 const s=(await load("sim.mjs"));console.log("F sim exports "+Object.keys(s).join());const make=s.initialState||s.createState||s.newState;if(make)try{out.setState(typeof make==="function"?make():make);}catch(e){console.log("F state "+e);}
 out.setActive(true);tex.levels?.go?.("outside");
 const step=dt=>{env.update(dt,cam);out.update(dt);r.clear();r.render(out.scene,cam);r.getContext().finish();const a=new Uint8Array(4);r.getContext().readPixels(0,0,1,1,r.getContext().RGBA,r.getContext().UNSIGNED_BYTE,a);};
 while(performance.now()-at<16000){step(.1);await new Promise(q=>setTimeout(q,50));}
 console.log("F state "+JSON.stringify({land:env.ground,sky:env.sky}).slice(0,250));
 const m={};for(const [n,w,h,c] of [["1080p",1920,1080,4],["4K",3840,2160,2]]){r.setSize(w,h);const list=[];for(let i=0;i<c;i++){cam.position.x+=.05;cam.updateMatrixWorld();const a=performance.now();step(1/30);list.push(Math.round(performance.now()-a));}
  const a=performance.now(),blob=await new Promise(q=>canvas.toBlob(q,"image/png"));m[n]={list,pngMs:Math.round(performance.now()-a),bytes:blob.size,calls:r.info.render.calls,tri:r.info.render.triangles};console.log("F "+n+JSON.stringify(m[n]));if(n==="1080p")m.png=await new Promise(q=>{const f=new FileReader();f.onload=()=>q(f.result);f.readAsDataURL(blob);});}
 return m;});
fs.writeFileSync(new URL("frame.png",import.meta.url),Buffer.from(out.png.split(",")[1],"base64"));say("saved");clearTimeout(stop);await b.close();
