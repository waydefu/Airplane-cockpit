// node frames.mjs url tier : time per picture (software drawing), calls, triangles, at the same places
const [url,tier]=process.argv.slice(2);process.env.REEL_URL=url;const {reel}=await import("./reel.mjs");
const POSE={side:{p:[18.5,-1.9,17],t:[18.5,-2,5.9],fov:44},wide:{p:[34,0,24],t:[17,-1,2],fov:42},rear:{p:[42,-1.4,10.5],t:[13.5,-1.9,5.9],fov:20}};
const r=await reel({width:915,height:412,at:"uncoupling:50",time:11,weather:"few",view:"outTail",tier,settle:60});
for(const place of ["uncoupling:50","roll100"]){if(place!=="uncoupling:50"){await r.go(place);await new Promise(q=>setTimeout(q,6000));}
 await r.hold();
 for(const [n,pose] of Object.entries(POSE)){const o=await r.p.evaluate(async pose=>{window.pose={...pose,frame:"ship"};const gl=film.renderer.getContext(),px=new Uint8Array(4),list=[];let tri=0,calls=0;
  for(let i=0;i<46;i++){film.again();film.renderer.info.autoReset=false;film.renderer.info.reset();const a=performance.timeOrigin+0,t0=Date.now();const real=new Date;turn(40);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);if(i>5)list.push(Date.now()-t0);tri=Math.max(tri,film.renderer.info.render.triangles);calls=Math.max(calls,film.renderer.info.render.calls);await new Promise(q=>setTimeout(q,0));}
  list.sort((a,b)=>a-b);return {median:list[20],p90:list[36],tri,calls};},pose);console.log(url.slice(-5),tier,place,n,JSON.stringify(o));}
 await r.free();}
await r.close();
