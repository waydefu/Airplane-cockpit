// node fly8.mjs [test] NAME...: from the push-back to the climb, the real page with ?depart, 30 pictures a second.
import {reel} from "./reel.mjs";import fs from "node:fs";
const args=process.argv.slice(2),test=args[0]==="test",names=test?args.slice(1):args,FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),ease=u=>u*u*(3-2*u);
const move=(p0,p1,t0,t1,f0,f1=f0,more={})=>u=>({p:mix(p0,p1,u),t:mix(t0,t1,u),fov:n(f0,f1,u),...more}),PFD=[[-.06,.40,.62],[-.07,.40,.62],[-.55,.236,.592],[-.55,.236,.592]];
const soft=u=>ease(u)*.6+u*.4,glide=(p0,p1,t0,t1,f0,f1,more={})=>u=>({p:mix(p0,p1,soft(u)),t:mix(t0,t1,soft(u)),fov:n(f0,f1,u),...more});
const A=(ty,tz,f0,f1=f0)=>move([.21,.63,.52],[.19,.63,.52],[-2,ty,tz],[-2,ty,tz],f0,f1,{inside:true}),B=(ty,x0=.30,x1=.22,f=36)=>move([x0,.66,0],[x1,.66,0],[-2,ty,0],[-2,ty,0],f,f,{inside:true}); // out of the window: what is not made yet stays below the picture
const LIT=[["NavLogoLtSwtch",1],["DomeLtSwtch",2]]; // as in the clips of ground9.mjs before and after
let FL=[0,0,0];try{const J=JSON.parse(fs.readFileSync("site/public/assets/a320/cockpit.opt.json")),q=J.parts.find(p=>/FlapsLever/.test(p.name));FL=q.min.map((v,i)=>(v+q.max[i])/2);}catch(e){console.log("no lever",e.message);}
const PUSH={p:[-12.5,-2.95,8.5],t:[1.5,.35,-1],fov:[46,44]},FLY={p:[330,-2.6,40],t:[6,.2,0],fov:34},LOCK=(c,u)=>({p:c.p,t:c.t,fov:Array.isArray(c.fov)?n(...c.fov,u):c.fov});
export const clips={
 // fifth cut: every shot has its own way to move
 n_push:{at:"pushback:3",time:4.95,s:9,cam:u=>({frame:"scene",...LOCK(PUSH,u)})},
 n_fan:{at:"pushback:14",time:4.93,s:11.5,adv:2.6,cam:u=>{const a=n(-8,72,soft(u))*Math.PI/180,q=n(4.6,7.6,soft(u));return {p:[9.4-q*Math.cos(a),n(-2.05,-2.7,soft(u)),-5.74-q*Math.sin(a)],t:[n(9.4,10.6,soft(u)),n(-2.14,-1.7,soft(u)),n(-5.74,-4.6,soft(u))],fov:n(33,40,soft(u))};}},
 n_thumb:{at:"uncoupling:74",time:4.95,s:5.6,skip:.3,cam:move([-9.6,-1.75,20.6],[-8.8,-1.8,19.4],[-3,-1.1,8],[-3,-1.0,8],30)},
 n_wheel:{at:"taxi",time:4.97,s:4.4,skip:4,sub:3,shake:.35,cam:move([-3.6,-3.15,-3.4],[-2.6,-3.12,-3.1],[1.2,-2.75,.2],[1.6,-2.75,.2],44)},
 n_tele:{at:"taxi",time:4.97,s:6.5,skip:7,shake:.12,cam:move([-120,-1.6,-26],[-112,-1.5,-20],[3,-.2,0],[3,-.1,0],9.5)},
 n_side:{at:"roll100",time:5.2,s:4.2,skip:1.6,sub:10,shake:.4,cam:u=>({p:[n(-6,13,soft(u)),n(-2.7,-2.3,u),-31],t:[n(5,11,soft(u)),n(-1.0,-.7,u),0],fov:n(34,28,u)})},
 n_flyby:{at:"rotate",time:5.27,s:7,sub:i=>i<55?4:i<72?8:i<135?16:i<160?8:4,shake:.5,cam:u=>{const z=85+79*u*7,h=Math.max(0,(u*7-1.2))**1.5*3,d=Math.hypot(30,322-z,h);return {frame:"scene",aim:true,p:[248,-.2,322],t:[8,n(0,1.5,u),0],fov:Math.min(56,Math.max(11,2*Math.atan(25/d)*57.3))};}},
 n_gear:{at:"rotate",time:5.33,s:6.6,skip:8,shake:.15,cam:u=>({frame:"ship",p:mix([-6,-8.5,-13],[-13,-9.5,-4],soft(u)),t:mix([5,-1.6,0],[4,-1.0,0],soft(u)),fov:n(40,40,u)})},
 n_orbit:{at:"ft2000",time:5.5,s:16,day:t=>n(5.5,5.75,soft(Math.min(1,Math.max(0,(t-1)/12)))),shake:.08,cam:u=>{const a=n(158,-34,soft(u))*Math.PI/180,q=n(28,50,ease(u)),m=Math.sin(Math.PI*u);return {p:[n(8,11,u)+q*Math.cos(a),n(-3.4,2.6,ease(u)),q*Math.sin(a)],t:[n(5,9,u)+4*m,n(.6,3.0,u),0],fov:n(42,44,u)+4*m};}},
 n_away:{at:"ft2000",time:5.66,s:11.6,shake:.05,cam:u=>{const e=.075+.925*u*u*(1.6-.6*u);return {p:[n(21,150,e),n(2.2,13,e),n(-14.5,-9,e)],t:[n(-4,-6,e),n(1.4,4,e),n(-15.5,0,Math.min(1,e*2.2))],fov:n(45,24,soft(u))};}},
 x_dawn:{at:"ft2000",time:5.46,s:13,cam:u=>({p:mix([38,-3,22],[62,8,4],ease(u)),t:mix([4,0,0],[-5,1.7,0],ease(u)),fov:n(38,43,u)})},
 x_start:{at:"pushback:18",time:4.93,s:7.8,adv:3.4,cam:move([3.5,-2.32,-7.3],[5.3,-2.2,-6.2],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],37,33)},
 x_belly:{at:"rotate",time:5.33,s:6.6,skip:8,cam:glide([-19, -10, 2],[-15, -9.5, -5],[5, -0.4, 0],[5, -0.6, 0],38,38,{frame:"ship"})},
 z_b:{at:"rotate",time:5.33,s:6,skip:8,cam:move([1,-7.5,-15],[0,-7,-15],[6.5,-1.8,0],[6.5,-1.8,0],36,36,{frame:"ship"})},
 // the take-off, second cut: one clock for all shots, speed and height never go back
 x_dark:{at:"lineUp",time:5.0,s:7.8,off:"taxi",still:true,view:"captain",cam:A(.78,.50,32,29.5)},
 x_line:{at:"lineUp",time:5.0,s:8.8,off:"taxi",still:true,lampsAt:5.2,cam:u=>({p:mix([-37,-3.0,-.9],[-27.5,-2.95,-.25],u),t:[6,-.4,0],fov:27})},
 x_spool:{at:"takeoff:5",time:5.08,s:4.6,skip:.5,cam:move([4.2,-2.28,-6.55],[5.3,-2.2,-6.05],[9.4,-2.14,-5.72],[9.4,-2.14,-5.72],34)},
 x_n1:{at:"takeoff:8",time:5.1,s:2.6,view:"captain",skip:.7,cam:move([-.10,.41,.0],[-.12,.41,.0],[-.55,.300,.0],[-.55,.300,0],5.6,5.2,{inside:true})},
 x_fan:{at:"takeoff:8",time:5.12,s:5,skip:1.1,cam:move([5.2,-2.2,-5.0],[6.6,-2.17,-5.4],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],37,35)},
 x_go:{at:"takeoff:15",time:5.15,s:3.8,skip:.1,view:"captain",cam:A(.78,.50,30.5,29)},
 x_wheel:{at:"takeoff:22",time:5.17,s:3,skip:.1,cam:move([7.2,-3.0,-3.2],[5.4,-3.0,-2.9],[-12,-3.3,0],[-12,-3.2,0],50)},
 x_hundred:{at:"roll100",time:5.18,s:2,view:"captain",cam:move(...PFD,8.6,8.2,{inside:true})},
 x_low:{at:"roll100",time:5.2,s:2.8,skip:1.6,cam:move([-1,-2.9,-9.0],[2,-2.9,-8.6],[10,-1.6,-4.6],[10,-1.5,-4.6],37)},
 x_nose:{at:"roll100",time:5.22,s:2,skip:4.4,cam:move([-26,-3.0,1],[-20,-3.0,1.3],[6,-.8,0],[6,-.6,0],34)},
 x_v1:{at:"roll100",time:5.23,s:2,view:"captain",skip:7.6,cam:move(...PFD,8.6,8.2,{inside:true})},
 x_cap:{at:"roll100",time:5.24,s:3.5,skip:9.2,view:"captain",cam:A(.78,.50,29.5,28)},
 x_rot:{at:"rotate",time:5.27,s:3.5,cam:move([2.0,-3.5,-9.4],[3.4,-3.6,-8.9],[10,-1.6,-4.8],[10,-1.6,-4.8],42,40,{frame:"ship"})},
 x_up:{at:"rotate",time:5.3,s:6,skip:3,cam:u=>({p:mix([-19,-4.2,-6],[-14,-7.4,-10.5],ease(u)),t:mix([6,1,0],[8,-.6,0],ease(u)),fov:n(38,41,u)})},
 x_climb:{at:"ft500",time:5.42,s:7.4,cam:glide([-32, -3, -17],[-12, -5, -32],[8, 2.6, 0],[10, 3, 0],42,42)},
 // third cut: what the website does with light, sky and small things
 hotB:{at:"pushback:46",time:4.94,s:6.2,adv:1,cam:move([27.4,-2.5,-6.9],[25.6,-2.5,-6.4],[13.5,-1.7,-6.1],[13.5,-1.7,-5.9],16)},
 pushT:{at:"push95",time:4.95,s:6.2,cam:glide([-12, -2.6, 26],[-24, -1.6, 14],[9, 1.8, 0],[6, 1.6, 0],38,38)},
 flapL:{at:"afterStart:8",skip:1.2,change:{lights:{pedestalFlood:.5,flood:.35}},time:4.96,s:3.6,view:"captain",events:[[1.3,"FlapsLever",1]],cam:u=>({p:mix([FL[0]+.22,FL[1]+.30,FL[2]-.10],[FL[0]+.20,FL[1]+.27,FL[2]-.09],u),t:[FL[0]+.022,FL[1]-.012,FL[2]-.021],fov:n(15,14,u),inside:true})},
 flapB:{at:"afterStart:11",time:4.96,s:6.4,skip:.2,adv:4,cam:glide([25.5, -2.7, 13.5],[23.7, -2.6, 9.3],[16, -0.4, 5],[16.4, -0.8, 5.9],40,40)},
 glass:{at:"askTaxi:4",time:4.97,s:5.6,cam:glide([-12.4, 0.5, -9.0],[-13.2, 0.95, -6.0],[-4.0, 1.1, 0.5],[-4.1, 1.1, 0.6],34,34)},
 x_airA:{at:"ft2000",time:5.47,s:7.6,cam:u=>{const a=n(139,171,soft(u))*Math.PI/180,q=n(25,23.5,u);return {p:[4+q*Math.cos(a),n(-2.6,1.2,soft(u)),q*Math.sin(a)],t:[4,.5,0],fov:n(41,38,u)};}},
 x_airB:{at:"ft2000",time:5.5,s:7.6,cam:glide([56,1,-27],[50,6,-30],[4,3.2,2],[0,4,2],40,42)},
 x_airC:{at:"ft2000",time:5.5,s:7.8,hours:[[2,5.66]],cam:glide([40, -1, -32],[25, 4, -37],[15, 2.2, 3],[4, 2.4, 3],46,46)},
 x_airD:{at:"ft2000",time:5.66,s:7.2,view:"captain",cam:A(.80,.50,36,33)},
 x_dawnB:{at:"ft2000",time:5.66,s:13.6,cam:glide([61,-1.5,29],[64,8,-26],[6, 1.5, 0],[4, 3, 0],42,40)},
 fan1:{at:"takeoff:3",time:5.26,s:5,skip:.1,cam:move([4.6,-2.26,-6.35],[5.5,-2.2,-6.0],[9.4,-2.14,-5.72],[9.4,-2.14,-5.72],34)},
 fan2:{at:"roll100",time:5.28,s:3,cam:move([5.9,-2.2,-5.3],[6.3,-2.18,-5.45],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],36)},
 low:{at:"roll100",time:5.30,s:3,cam:move([-1.5,-2.9,-9.3],[.5,-2.9,-9.0],[10,-1.5,-4],[10,-1.4,-4],40)},
 fanR:{at:"rotate",time:5.33,s:4,cam:move([1.5,-3.0,-9.0],[2.5,-3.0,-8.8],[10,-1.4,-4.6],[10,-1.4,-4.6],40)},
 rise:{at:"rotate",time:5.33,s:5,cam:move([-24,-3.2,-7],[-30,-4.2,-9],[6,.3,0],[6,1.8,0],38)},
 lift10:{at:"rotate",time:5.33,s:6,cam:u=>({p:[322,-2.2,470],t:[8,0,0],fov:n(30,34,u),frame:"scene",aim:true})},
 climb10:{at:"ft500",time:5.40,s:4,cam:move([-32,-7,-14],[-28.5,-6.2,-19],[8,0,0],[8,0,0],36)},
 // version 10: the engine from the front, the camera fixed to the aircraft
 fanA:{at:"takeoff:9",time:5.12,s:4,skip:.1,cam:move([4.2,-2.3,-6.6],[4.7,-2.28,-6.5],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],34)},
 fanB:{at:"takeoff:9",time:5.12,s:4,skip:.1,cam:move([5.6,-2.2,-5.0],[5.9,-2.2,-5.1],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],36)},
 fanC:{at:"roll100",time:5.17,s:3,cam:move([3.0,-2.9,-8.4],[3.4,-2.8,-8.2],[10,-1.9,-5.5],[10,-1.9,-5.5],36)},
 fanD:{at:"roll100",time:5.17,s:3,cam:move([5.4,-2.14,-5.74],[6.0,-2.14,-5.74],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],34)},
 fanE:{at:"roll100",time:5.17,s:3,cam:move([-1,-2.9,-9.5],[0,-2.9,-9.3],[10,-1.4,-4],[10,-1.4,-4],40)},
 board:{at:"boarding:150",time:4.51,s:3.4,skip:.3,before:LIT,cam:move([-5.6,-2.55,14.6],[-4.7,-2.35,13.6],[2.6,-1.35,6.6],[2.6,-1.1,6.0],42)},
 boardtop:{at:"boarding:240",time:4.76,s:5.4,skip:.3,before:LIT,cam:glide([-12, -2.8, 16.5],[-6.6, -0.4, 10],[4, 0.9, 2],[3, 0.7, 2.4],38,38)},
 boardbus:{at:"boarding:200",time:4.51,s:3.4,skip:.3,cam:move([-10,-1.2,24],[-9,-1.1,23],[3,-1.6,10],[3,-1.4,9],44)},
 bar:{at:"coupling:19",time:4.8,s:5.4,skip:.5,cam:move([-10.4,-2.9,5.8],[-8.9,-2.75,4.9],[-3.6,-2.4,.3],[-3.0,-2.5,.3],37)},
 tractor:{at:"coupling:38",time:4.63,s:3,skip:.5,cam:move([-8.0,-3.25,-5.2],[-7.2,-3.2,-5.0],[-6.4,-2.7,0],[-5.0,-2.7,0],44)},
 pin:{at:"coupling:50",time:4.64,s:3.4,skip:.3,cam:move([-6.4,-2.5,4.6],[-5.9,-2.55,4.2],[-3.4,-2.8,.6],[-3.3,-2.9,.5],36)},
 wands:{at:"coupling:117",time:4.65,s:3,skip:.3,cam:move([19.5,-2.5,24],[20.5,-2.4,24.5],[9,-1.9,13],[13,-1.8,15],38)},
 tip:{at:"pushback:10",time:4.67,s:3,cam:move([27.5,-2.2,23.5],[26.5,-2.1,23],[14,-1.2,12],[13,-1.2,11],42)},
 unhook:{at:"uncoupling:22",time:4.78,s:3,skip:.5,cam:move([-10,-2.9,-4.4],[-9.4,-2.8,-4.6],[-4,-2.7,0],[-4.6,-2.7,0],38)},
 thumb:{at:"uncoupling:74",time:4.95,s:5.6,skip:.3,cam:move([-15.4,-1.9,20.4],[-14.0,-1.95,18.7],[-3,-.9,6],[-3,-.8,6],38)},
 thumbin:{at:"uncoupling:75",time:4.8,s:3.4,skip:.3,view:"captain",cam:move([.26,.64,.50],[.24,.64,.50],[-.88,.36,2.06],[-.86,.36,2.06],36,33,{inside:true})},
 walkoff:{at:"askTaxi:2",time:4.81,s:6,skip:.2,cam:move([-20,-2.6,24.5],[-19.2,-2.55,23.4],[-4.5,-1.2,9.5],[-3.5,-1.1,8],40)},
// cleared to push, and the headset person has said that all is clear: only now the beacon; the tractor is already there
 beacon:{at:"confirmPush:14",time:4.86,s:4.2,skip:.3,before:[["BeaconLtSwtch",0]],events:[[1,"BeaconLtSwtch",1]],cam:move([-4.4,-3.38,-2.8],[-2.7,-3.32,-2.1],[14,-1.95,0],[14,-1.95,0],28)},
// the headset person says that all is clear
 clear:{at:"confirmPush:11",time:4.84,s:5,skip:.2,cam:move([5.0,-2.3,8.6],[4.1,-2.2,7.5],[-.4,-2.3,4.0],[-.4,-2.2,4.0],37)},
 // the chocks go away while the parking brake still holds: he stands between the camera and the wheel when they do
 chocks:{at:"chocks:14",time:4.87,s:6.4,skip:.1,cam:move([-2.0,-2.95,7.2],[-1.8,-2.85,6.8],[-.3,-2.75,.3],[-.1,-2.6,.8],31)},
 couple:{at:"coupling:36",time:4.93,s:4,skip:2,cam:move([-12.6,-2.75,8.6],[-11.8,-2.6,8.0],[-1.6,-1.9,0],[-1.2,-1.8,0],37)},
 towbar:{at:"coupling:88",time:4.93,s:2.6,cam:move([-9.4,-3.3,-4.6],[-8.6,-3.25,-4.2],[-1.5,-3.0,0],[-1.2,-2.9,0],34)},
 pushB:{at:"pushback:6",time:4.9,s:7.4,cam:glide([-27, 5, -20],[-22, -1.4, -16],[4, 1.0, 0],[4, 1.5, 0],38,38)},
 pushA:{at:"pushback:12",time:4.68,s:3.6,cam:move([59,-2.6,-12],[54,-2.4,-11],[26,.4,0],[24,.4,0],36)},
 fan:{at:"pushback:22",time:4.7,s:4.6,adv:4,cam:move([4.6,-2.35,-8.0],[6.9,-2.2,-6.2],[9.4,-2.14,-5.74],[9.4,-2.14,-5.74],33,30)},
 pylon:{at:"pushback:40",time:4.72,s:3,adv:2,cam:move([1.5,-3.0,-13.2],[3.2,-2.9,-12.6],[11.5,-1.7,-5.2],[11.5,-1.7,-5.2],34)},
 hot:{at:"pushback:46",time:4.73,s:3.8,adv:2,cam:move([27.6,-2.62,-6.75],[26.2,-2.62,-6.6],[13.5,-1.75,-6.35],[13.5,-1.75,-6.3],14.5)},
 pushC:{at:"push95",time:4.76,s:3.6,cam:move([-24,6,-22],[-20,5.4,-25],[6,-1,0],[6,-1,0],34)},
 leave:{at:"uncoupling:50",time:5.02,s:3.6,skip:2,cam:move([-19,-2.6,10],[-18,-2.5,9.4],[0,-1.2,0],[0,-1.2,0],40)},
 litgo:{at:"askTaxi:11",time:4.83,s:3.4,skip:.3,before:[["TurnoffLtSwtch",0],["NoseLtSwtch",0]],events:[[.12,"TurnoffLtSwtch",1],[.14,"NoseLtSwtch",1]],cam:move([-25,-3.0,7.6],[-21.5,-2.95,6.2],[5,-.7,1.6],[5,-.6,1.4],33)},
 go:{at:"taxi",time:4.86,s:3,cam:move([-23,-3.1,-3.2],[-22,-3.0,-3.8],[4,-.8,0],[4,-.7,0],34)},
 taxi:{at:"taxi",time:4.97,s:6.8,cam:glide([-32, -2.7, -12],[-14, -2.9, -9.4],[4, 0.4, 0],[5, 0.5, -0.8],38,43)},
 spot:{at:"rotate",time:5.1,s:3,cam:move([-34,1.5,-16],[-34,1.5,-16],[2,-2,0],[2,-2,0],44)},
 nosewheel:{at:"taxi",time:5.05,s:3.6,skip:3,cam:move([-9.5,-3.05,-3.0],[-9.0,-3.0,-2.7],[3,-3.0,0],[3,-2.8,0],46)},
 captaxi:{at:"taxi",time:4.9,s:3.6,skip:8,view:"captain",cam:A(.80,.50,31,30)},
 along:{at:"hold",time:5.12,s:3.6,cam:move([-14,2.4,-30],[-10,2.8,-31],[10,0,0],[12,0,0],34)},
 flaps:{at:"afterStart:11",time:4.79,s:3.6,skip:.6,adv:4.5,cam:move([22.4,-2.55,7.3],[22.0,-2.5,7.0],[18.2,-1.25,6.4],[18.2,-1.25,6.4],38)},
 hold:{at:"hold",time:4.95,s:3.6,cam:move([44,6.5,10],[40,5.8,12],[-12,0,0],[-14,0,0],38)},
 capline:{at:"lineUp",time:5.08,s:3.6,off:"taxi",still:true,view:"captain",cam:B(.87)},
 line:{at:"lineUp",time:5.08,s:11,off:"taxi",still:true,lampsAt:6,cam:u=>{const e=u*.6+ease(u)*.4;return {p:mix([-41,-3.0,-1.3],[-30.5,-2.95,-.35],e),t:[6,-.4,0],fov:27};}},
 behind:{at:"lineUp",time:5.09,s:2.2,still:true,cam:move([47,-1.6,1.4],[45,-1.2,.9],[0,.6,0],[0,.6,0],40)},
 above:{at:"lineUp",time:5.09,s:2.2,still:true,cam:move([4,46,.1],[4,42,.1],[-8,0,0],[-8,0,0],46)},
 caplit:{at:"lineUp",time:5.09,s:2.6,still:true,view:"captain",cam:B(.87,.22,.18)},
 n1up:{at:"takeoff:9",time:5.12,s:3.3,view:"captain",skip:.1,cam:move([-.10,.41,.0],[-.125,.41,.0],[-.55,.300,.0],[-.55,.300,0],5.6,5.0,{inside:true})},
 ewd:{at:"roll100",time:5.17,s:2,view:"captain",cam:move([-.10,.41,.0],[-.12,.41,.0],[-.55,.300,.0],[-.55,.300,0],5.2,5.0,{inside:true})},
 engine:{at:"roll100",time:5.17,s:2.2,cam:move([19,-2.6,9.4],[18,-2.7,9.6],[-6,-2,3],[-6,-2,3],42)},
 cap2:{at:"roll100",time:5.17,s:1.6,skip:9,view:"captain",cam:A(.78,.50,29,28)},
 cap:{at:"roll100",time:5.17,s:2.6,view:"captain",cam:A(.78,.50,30,29)},
 wheel:{at:"roll100",time:5.17,s:2,cam:move([7,-3.0,-3.2],[6,-3.0,-3.0],[-12,-3.3,0],[-12,-3.2,0],50)},
 nose:{at:"roll100",time:5.17,s:2,cam:move([-27,-3.0,.9],[-23.5,-3.0,1.2],[6,-.8,0],[6,-.6,0],34)},
 tail:{at:"roll100",time:5.17,s:2,cam:move([52,2.6,9],[55,3.2,8.4],[0,1,0],[0,1,0],38)},
 skim:{at:"roll100",time:5.17,s:2,cam:move([-6,-2.9,-4.6],[-6,-2.9,-4.6],[-60,-3.2,-5],[-60,-3.2,-5],64)},
 top:{at:"roll100",time:5.17,s:2,cam:move([10,62,.1],[14,56,.1],[10,0,0],[14,0,0],42)},
 fin:{at:"roll100",time:5.17,s:2,cam:move([42,9.5,0],[41,9.2,0],[-30,-1,0],[-30,-1,0],52)},
 pfdroll:{at:"roll100",time:5.17,s:2,view:"captain",cam:move(...PFD,8.6,8.2,{inside:true})},
 v1:{at:"roll100",time:5.17,s:2.4,view:"captain",skip:8.4,cam:move(...PFD,8.6,8.2,{inside:true})},
 capup:{at:"rotate",time:5.21,s:3.2,view:"captain",cam:A(.86,.48,31,31)},
 noseup:{at:"rotate",time:5.21,s:3.6,cam:move([-20,-3.4,-5],[-27,-4.0,-6.4],[6,.4,0],[6,1.6,0],38)},
 retract:{at:"rotate",time:5.21,s:3.6,skip:4,cam:move([-13,-6.5,-9],[-11.6,-7.2,-10.4],[10,-1.5,0],[10,-1.5,0],42)},
 lift:{at:"rotate",time:5.21,s:6,cam:u=>({p:[322,-2.2,470],t:[8,0,0],fov:n(30,34,u),frame:"scene",aim:true})},
 climb:{at:"ft500",time:5.30,s:3.7,cam:move([-32,-7,-14],[-28.5,-6.2,-19],[8,0,0],[8,0,0],36)},
 capsky:{at:"ft500",time:5.30,s:3.7,view:"captain",cam:B(.95,.32,.22)},
 dawn:{at:"ft2000",time:5.40,s:7,cam:u=>({p:mix([40,-1,20],[60,8,3],ease(u)),t:mix([4,0,0],[-5,1.7,0],ease(u)),fov:n(38,42,u)})}};
const wob=(t,s,a)=>a*(Math.sin(t*1.7+s)+.6*Math.sin(t*3.1+s*2.3)+.35*Math.sin(t*6.7+s*1.7));
const alive=(c,u)=>{const q=c.cam(Math.min(1,Math.max(0,u)));if(!c.shake)return q;const T=u*c.s,d=Math.hypot(...q.p.map((v,i)=>q.t[i]-v)),k=c.shake*q.fov/40*.0035*d;return {...q,t:[q.t[0]+wob(T,1,k),q.t[1]+wob(T,2,k),q.t[2]+wob(T,3,k)],roll:(q.roll||0)+wob(T,5,c.shake*.12)};};
let r=null;
for(const name of names){const c=clips[name],dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(!r)r=await reel({width:W,height:H,at:c.at,time:c.time,gpu:c.at.startsWith("boarding")});else{await r.set({time:c.time});await r.go(c.at);}
  await r.see(c.view||"outFront");await r.p.waitForTimeout(3000);await r.hold();if(!c.still)await r.run();if(c.change)await r.change(c.change);if(c.off)await r.lamps(c.off==="taxi"&&"taxi");for(const e of c.before||[])await r.push(...[e].flat());const wait=[...(c.events||[])];
  const N=Math.round(c.s*FPS)+1,t0=Date.now(),log=[];for(let k=0;k<(c.skip||0)*20;k++){await r.frame(c.cam(0),null,50,k<(c.skip||0)*20-10);if(!(k%5))await new Promise(q=>setTimeout(q,350));}for(let k=0;k<(c.skip?0:14);k++){if(c.off)await r.lamps(c.off==="taxi"&&"taxi");await r.frame(c.cam(0),null,20);}
  for(let i=0;i<N;i++){if(c.off)await r.lamps(c.lampsAt&&i/FPS>=c.lampsAt?true:c.off==="taxi"&&"taxi");while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}for(const [s,h] of c.hours||[])if(i===Math.round(s*FPS)||test&&i&&Math.floor(i/5)===Math.floor(s*FPS/5))await r.set({time:h});if(c.day)await r.set({time:c.day(i/FPS),fine:true});if(c.adv&&i)await r.adv(c.adv/FPS);const KEEP=[0,1,2,3,4].map(k=>Math.round(k*(N-1)/4)),keep=!test||KEEP.includes(i);if(test&&!keep&&i%5)continue;
    const sub=typeof c.sub==="function"?c.sub(i):c.sub;
    if(sub&&!test){for(let k=0;k<sub-1;k++)await r.frame(alive(c,(i+k/sub*.6)/(N-1)),`${dir}/${String(i).padStart(4,"0")}_${k}.jpg`,k?1000/FPS/sub*.6:1000/FPS*(1-.6*(sub-1)/sub));}
    await r.frame(alive(c,(i+(sub?(sub-1)/sub*.6:0))/(N-1)),keep?(test?`${dir}/${name}-${KEEP.indexOf(i)}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,sub&&!test?1000/FPS/sub*.6:1000/FPS*(test?5:1));const w=await r.where();if(test&&keep)console.log(name,i,JSON.stringify(w.at),w.h,w.gs);log.push([w.n1[0],+w.gs.toFixed(2),+w.h.toFixed(2),+w.pitch.toFixed(2)]);}
  fs.writeFileSync(`plan/log-${test?"test-":""}${name}.json`,JSON.stringify(log));
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await r.where()));await r.free();}
await r.close();
