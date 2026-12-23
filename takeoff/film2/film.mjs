// node film.mjs OUT at:skip:seconds:speed FROM TO : 30 pictures a second; skip seconds of the way first
import fs from "node:fs";import {serve,launch,enter,settle} from "WORK/lanes/tmp-view/kit.mjs";
const W="WORK/takeoff/film2/",[,,out,plan,from,to]=process.argv,[at,,seconds,speed]=plan.split(":").map((x,i)=>i?+x:x),skip=+plan.split(":")[1];
fs.mkdirSync(W+"film/"+out,{recursive:true});const s=await serve("WORK/lanes/tmp-view/trial/",W+"new-ov"),b=await launch(),each=60/30*speed,n=Math.round(seconds/speed*30);
try{const p=await enter(b,s.url+"?depart&panel=0&at="+at,{width:1280,height:720,settings:{time:10}});await settle(p);
  await p.evaluate(()=>{steps(60,1000/60,true);[...document.querySelectorAll("#departPanel button")].find(b=>b.textContent==="執行離場").click();});
  if(skip)await p.evaluate(k=>steps(k,1000/60,true),skip*60);
  if(+from)await p.evaluate(k=>steps(k,1000/60,true),+from*each);
  const t0=Date.now();for(let i=+from;i<Math.min(n,+to);i++){
    const r=await p.evaluate(k=>{if(k>1)steps(k-1,1000/60,true);return shot("image/jpeg",.92);},each);if(!r){console.log("nothing at",i);break;}
    fs.writeFileSync(W+`film/${out}/${String(i).padStart(4,"0")}.jpg`,Buffer.from(r.url.split(",")[1],"base64"));if(i%50===0)console.log(i,"of",n,((Date.now()-t0)/1000|0)+" s","draws",r.n);}
  console.log("done",from,to);
}finally{await b.close();s.close();}
