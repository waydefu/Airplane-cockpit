import {readFileSync} from "node:fs";
const kit=await import(process.argv[2]+"/tests/browser-kit.mjs");
const {enter,expectReady,LAYOUTS,browser}=kit,lay=process.argv[3]||"desktop";
const page=await enter(LAYOUTS[lay],{tier:process.argv[4]||"medium",routes:async p=>{await p.addInitScript(()=>{globalThis.n=0;const p=WebGL2RenderingContext.prototype,r=p.clear;p.clear=function(...a){globalThis.n++;return r.apply(this,a);};});}});
await expectReady(page);const t0=Date.now();
for(let i=0;i<40;i++){const s=await page.evaluate(()=>[document.querySelector("#netStatus").hidden,document.querySelector("#netText").textContent,document.querySelector("#netNumbers").textContent,globalThis.n]);
 console.log(((Date.now()-t0)/1000).toFixed(0),...s);if(s[0]&&i>2)break;await page.waitForTimeout(4000);}
await browser?.close?.();process.exit(0);
