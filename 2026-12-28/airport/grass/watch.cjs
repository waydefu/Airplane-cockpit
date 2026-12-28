// node -r watch.cjs test.mjs: nothing is changed, only said which requests to the library fail or take long
const {chromium}=require("/opt/node-tools/node_modules/playwright"),launch=chromium.launch.bind(chromium);let n=0;
const see=p=>{const id=++n,at=new Map(),short=u=>u.replace(/^.*\/npm\//,"npm:"),host=u=>/jsdelivr/.test(u);
 p.on("request",r=>host(r.url())&&at.set(r,Date.now()));
 p.on("requestfinished",r=>{if(!at.has(r))return;const t=Date.now()-at.get(r);at.delete(r);if(t>3000)console.log("CDN slow",id,t+" ms",short(r.url()));});
 p.on("requestfailed",r=>{if(!at.has(r))return;console.log("CDN failed",id,Date.now()-at.get(r)+" ms",short(r.url()),r.failure()?.errorText);at.delete(r);});
 p.on("response",r=>host(r.url())&&r.status()>=400&&console.log("CDN status",id,r.status(),short(r.url())));
 p.context().newCDPSession(p).then(async c=>{await c.send("Network.enable");const url=new Map();let told=0;c.on("Network.requestWillBeSent",e=>url.set(e.requestId,e.request.url));
  c.on("Network.loadingFailed",e=>{if(host(url.get(e.requestId)||"")&&told++<4)console.log("CDP",JSON.stringify(e));});c.on("Network.responseReceivedExtraInfo",e=>{if(host(url.get(e.requestId)||"")&&e.statusCode>=400&&told++<6)console.log("CDP status",e.statusCode,JSON.stringify(e.headers).slice(0,500));});}).catch(()=>{});
 p.on("close",()=>{for(const [r,t] of at)console.log("CDN never came",id,Date.now()-t+" ms",short(r.url()));});
 const wait=p.waitForFunction.bind(p);p.waitForFunction=async(...a)=>{try{return await wait(...a);}catch(e){console.log("PAGE",id,await p.evaluate(()=>[document.querySelector("#loadStatus")?.dataset.phase,document.querySelector("#loadStatus")?.textContent,document.querySelector("#netText")?.textContent]).catch(x=>x.message),[...at].map(([r,t])=>"waiting "+(Date.now()-t)+" ms "+short(r.url())));throw e;}};};
chromium.launch=async o=>{const b=await launch(o),ctx=b.newContext.bind(b);b.newContext=async x=>{const c=await ctx(x);c.on("page",see);return c;};return b;};
