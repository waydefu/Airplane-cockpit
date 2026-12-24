// Film tool, not part of the site: draws the scenery and the aircraft frame by frame along a camera path.
import {createRequire} from "node:module";import fs from "node:fs";
const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");
export async function stage({width=1920,height=804,state,time=18.6,weather="broken",settle=22,crew=false}){
  const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const p=await b.newPage({viewport:{width:640,height:360}});p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(/^F /.test(m.text()))console.log(m.text().slice(0,300));});
  await p.goto("http://127.0.0.1:8131/",{waitUntil:"domcontentloaded"});
  await p.evaluate(async({width,height,state,time,weather,settle,crew})=>{
    const load=n=>import(new URL("src/"+n,document.baseURI)),THREE=await import("three"),[{createEnvironment},{createOutside},{createTextures},{createProgress},sim]=await Promise.all(["environment.mjs","outside.mjs","textures.mjs","progress-logic.mjs","sim.mjs"].map(load));
    const canvas=document.createElement("canvas"),r=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});r.autoClear=false;r.setPixelRatio(1);r.setSize(320,134);r.outputColorSpace=THREE.SRGBColorSpace;r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.2;
    const cam=new THREE.PerspectiveCamera(35,width/height,.25,60000),progress=createProgress(),tex=createTextures({renderer:r,workers:2}),env=createEnvironment({renderer:r,tier:"high",textures:tex,progress});env.setTime(time);env.setWeather(weather);
    await tex.ready();const out=createOutside({renderer:r,tier:"high",environment:env,pictures:tex,progress});
    cam.position.set(-16,1,-20);cam.lookAt(12,0,0);cam.updateMatrixWorld();
    void env.load(new AbortController().signal);await out.load();out.setState(state);out.setActive(true);tex.levels?.go?.("outside");
    const draw=()=>{out.beforePicture(cam);r.clear();r.render(out.scene,cam);};
    const began=performance.now();while(performance.now()-began<settle*1000){env.update(.1,cam);out.update(.1);draw();await new Promise(q=>setTimeout(q,30));if(performance.now()-began>8000&&!progress.loading.length&&performance.now()-began>14000)break;}
    console.log("F still loading: "+progress.loading.map(x=>x.id)+" failed: "+progress.failed.map(x=>x.id));
    const g=out.scene.getObjectByName('ground');if(g){g.visible=crew;out.setTier('high');}console.log('F crew '+!!g+' '+crew);r.setSize(width,height);
    globalThis.film={haze:()=>out.haze,
      set({time,weather,state:s,crew}){if(crew!==undefined){const g=out.scene.getObjectByName('ground');if(g&&g.visible!==crew){g.visible=crew;out.setTier('high');}}if(time!==undefined)env.setTime(time);if(weather)env.setWeather(weather);if(s)out.setState(state=s);},
      async wait(seconds){for(let i=0;i<seconds*10;i++){env.update(.1,cam);out.update(.1);await new Promise(q=>setTimeout(q,20));}},
      // pose: {p, t, fov, roll}; dt: film time since the last frame; blur: how many moments one frame is made of
      async frame({p,t,fov=35,roll=0,dt=1/24,advance=0,speed=1}){
        cam.position.set(...p);cam.fov=fov;cam.updateProjectionMatrix();cam.up.set(0,1,0);cam.lookAt(...t);if(roll)cam.rotateZ(roll*Math.PI/180);cam.updateMatrixWorld();
        if(advance){sim.advance(state,advance);out.setState(state);}
        env.update(dt*speed,cam);out.update(dt*(globalThis.calm||1));for(const w of [out.scene,env.scene]){const m=w?.getObjectByName?.('env:movers');if(m)m.visible=false;else if(w===out.scene)film.noMovers=!env.scene?.getObjectByName?.('env:movers');}draw();
        const blob=await new Promise(q=>canvas.toBlob(q,"image/jpeg",.96));return new Promise(q=>{const f=new FileReader();f.onload=()=>q(f.result.split(",")[1]);f.readAsDataURL(blob);});
      }
    };
  },{width,height,state,time,weather,settle,crew});
  return {page:p,close:()=>b.close(),set:o=>p.evaluate(o=>film.set(o),o),wait:s=>p.evaluate(s=>film.wait(s),s),
    async frame(pose,file){fs.writeFileSync(file,Buffer.from(await p.evaluate(o=>film.frame(o),pose),"base64"));}};
}
