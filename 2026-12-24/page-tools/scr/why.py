# makes an instrumented copy of the "pages" test: where every redraw after the last change of weather comes from
import sys
d=sys.argv[1];s=open(d+"/tests/browser-screens.mjs").read()
a='await page.emulateMedia({reducedMotion:"reduce"});await page.waitForTimeout(3000);'
i=s.rindex(a)
new='''await page.emulateMedia({reducedMotion:"reduce"});
    {const cdp=await page.context().newCDPSession(page);await cdp.send("Emulation.setCPUThrottlingRate",{rate:Number(process.env.SLOW||1)});}
    {let last=await page.evaluate(()=>drawCalls);const t0=Date.now(),line=[];while(Date.now()-t0<14000){await page.waitForTimeout(500);const n=await page.evaluate(()=>drawCalls);line.push(((Date.now()-t0)/1000).toFixed(1)+":"+(n-last));last=n;}console.log("DRAWS",line.join(" "));}
    process.exit(0);
'''
s=s[:i]+new+s[i+len(a):]
open(d+"/tests/zz-why.mjs","w").write(s)
