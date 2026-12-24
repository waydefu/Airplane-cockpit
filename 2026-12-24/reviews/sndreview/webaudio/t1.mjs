import {make,wait,nodes,pose,initialState} from "./h.mjs";
const kit=await import(process.env.A320_WORK+"/snd/tests/aircraft-kit.mjs");
const s=kit.withBothEngines();
async function setup(place,opt){const x=make(opt);await x.audio.unlock();x.audio.setPlace(place,pose("outFrontLeft"));x.audio.sync(s,initialState());
 for(let i=0;i<200&&!(x.audio.costs.get("engineOutside")?.bytes&&x.audio.pending.length===0);i++)await wait(50);return x;}
// power that reaches the speaker from the outside engine recording (jets), dB relative
const isJet=n=>n.kind==="source"&&n.live&&n.started&&n.buffer&&Math.abs(n.buffer.duration-22)<.2;
function jet(T){let p=0;for(const n of nodes)if(isJet(n)&&!(n.stopped<=T)){let g=1,o=n;while(o=o.outputs?.[0]){if(o.gain&&o.kind==="gain")g*=o.gain.at(T);if(o.kind==="c")break;}p+=g*g;}return 10*Math.log10(p+1e-12);}
{
 const x=await setup("outside");console.log("pending",x.audio.pending,[...x.audio.failures]);
 const c=x.ctx;c.currentTime=100;x.audio.sync(s);x.audio.setEar(pose("outFrontLeft"));c.currentTime=110;
 console.log("front",jet(110).toFixed(1));
 x.audio.setEar(pose("outWing"),true);const a=[];for(const d of [0,.1,.2,.3])a.push(d+":"+jet(110+d).toFixed(1));console.log("->wing",a.join(" "));
 c.currentTime=110.3;x.audio.setEar(pose("outEngine"),true);const b=[];for(const d of [0,.05,.1,.15,.2,.5,1,3])b.push(d+":"+jet(110.3+d).toFixed(1));console.log("->engine after .3 s",b.join(" "));
}
{
 const x=await setup("outside"),c=x.ctx;c.currentTime=100;x.audio.sync(s);x.audio.setEar(pose("outFrontLeft"));c.currentTime=110;
 x.audio.setEar(pose("outEngine"),true);console.log("direct front->engine",[0,.1,.2,.3,.5,1,3].map(d=>d+":"+jet(110+d).toFixed(1)).join(" "));
}
{ // late file
 let open;const gate={"engine-outside.mp3":new Promise(r=>open=r)};
 const x=make({gate});await x.audio.unlock();x.audio.setPlace("inside");x.audio.sync(s,initialState());await wait(6000);
 console.log("pending",x.audio.pending);
 const c=x.ctx;c.currentTime=100;x.audio.setPlace("outside",pose("outEngine"));c.currentTime=105;console.log("before",jet(105).toFixed(1));open();for(let i=0;i<100&&x.audio.pending.length;i++)await wait(50);
 console.log("late jet",[.05,.1,.2,.3,.5].map(d=>d+":"+jet(105+d).toFixed(1)).join(" "));
}
process.exit(0);
