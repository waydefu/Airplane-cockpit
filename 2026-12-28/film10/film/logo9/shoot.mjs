// node film/logo9/shoot.mjs still OUT.png PART SECOND [SAMPLES] [W] | node film/logo9/shoot.mjs PART FROM TO OUTDIR   (W, SAMPLES, HI: height of the picture)
import {createRequire} from "node:module";import fs from "node:fs";import path from "node:path";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const here=path.dirname(new URL(import.meta.url).pathname),a=process.argv.slice(2),b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}),p=await b.newPage({viewport:{width:640,height:360}});
p.on("pageerror",e=>console.log("ERR",e.message));p.on("console",m=>{if(!/GPU stall/.test(m.text())&&(m.type()==="error"||m.type()==="warning"))console.log(m.text().slice(0,900));});
await p.route("http://film/**",r=>{const u=new URL(r.request().url()).pathname;if(u==="/")return r.fulfill({contentType:"text/html",body:`<!doctype html><meta charset=utf-8><link rel=stylesheet href="/font/fontsource-noto-sans-tc/package/400.css"><script type=importmap>{"imports":{"three":"/three/three.module.min.js"}}</script><canvas></canvas><script type=module src="/stage.mjs"></script>`});
  const f=u.startsWith("/font/")?here+"/../../"+u:here+u;return r.fulfill({path:f,contentType:/js$/.test(u)?"text/javascript":/css$/.test(u)?"text/css":/json$/.test(u)?"application/json":"application/octet-stream"});});
await p.goto("http://film/?lang="+(process.env.FILM||"zh"));await p.waitForFunction(()=>window.ready,null,{timeout:60000});
const W=Number(process.env.W||(a[0]==="still"?a[5]:0)||640),H=Number(process.env.HI||Math.round(W*.41875/2)*2),draw=async(part,t,n,file)=>{const d=await p.evaluate(q=>draw(...q),[part,t,n,W,H]);fs.writeFileSync(file,Buffer.from(d,"base64"));};
if(a[0]==="still"){const list=a[3].split(",");for(const t of list){const t0=Date.now();await draw(a[2],Number(t),Number(a[4]||6),a[1].replace("%",t));console.log(t,Date.now()-t0,"ms");}}
else{const [part,from,to,out]=a;fs.mkdirSync(out,{recursive:true});for(let i=Number(from);i<Number(to);i++)await draw(part,i/30,Number(process.env.SAMPLES||8),`${out}/${String(i).padStart(4,"0")}.png`);}
await b.close();
