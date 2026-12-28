// node film/cand.mjs GROUP: first and last picture of camera moves to choose from -> plan/cand/NAME-0.jpg, -1.jpg
import fs from "node:fs";import {reel} from "./reel.mjs";fs.mkdirSync("plan/cand",{recursive:true});
const S={ // name: at, hour, frame, [p0,t0,fov0],[p1,t1,fov1], more
 air:{open:{at:"ft2000",time:5.5},list:[
  ["airB3","ft2000",5.5,"level",[[41,0,-21],[-2,3.2,4],40],[[34,7,-24],[-6,4.2,3],43]],
  ["airC3","ft2000",5.55,"level",[[40,-1,-32],[15,2.2,3],46],[[25,4,-37],[4,2.4,3],46]],
  ["airA3","ft2000",5.47,"level",[[-11,-3,17],[6,1.2,0],40],[[-20,.5,3.4],[4,1.2,0],38]]]},
 push:{open:{at:"pushback:6",time:4.9,gpu:false},list:[
  ["pushB3","pushback:6",4.9,"level",[[-27,5,-20],[4,1.0,0],38],[[-22,-1.4,-16],[4,1.5,0],38]],
  ["pushT3","push95",4.95,"level",[[-12,-2.6,26],[9,1.8,0],38],[[-24,-1.6,14],[6,1.6,0],38]],
  ["glass3","askTaxi:4",4.97,"level",[[-12.4,.5,-9.0],[-4.0,1.1,.5],34],[[-13.6,1.1,-4.8],[-4.2,1.1,.8],34]],
  ["bar3","coupling:19",4.8,"level",[[-12.4,-2.95,7.6],[-1.5,-.5,0],40],[[-9.6,-2.8,4.6],[-1.2,-.6,0],41]]]},
 stand:{open:{cold:true,time:4.46,weather:"clear"},list:[
  ["sleep3",0,4.46,"scene",[[-20,7,-31],[7,1.4,0],36],[[-17,-.6,-22],[6,1.9,0],36]],
  ["navG1","nav",4.7,"scene",[[15.2,.42,-18.9],[18.1,.62,-16.05],25],[[16.0,.62,-18.6],[18.0,.52,-15.98],17]],
  ["navT","nav",4.72,"scene",[[45,1.2,0],[14,2.2,0],42],[[56,5.4,0],[14,2.6,0],44]],
  ["navQ","nav",4.72,"scene",[[-22,-2.6,9],[6,1.6,0],44],[[-27,2.6,-7],[8,1.4,0],44]]]},
 serve:{open:{at:"boarding:240",time:4.76},list:[
  ["board3","boarding:240",4.76,"level",[[-12,-2.8,16.5],[4,.9,2],38],[[-6.6,-.4,10],[3,.7,2.4],38]]]}};
const g=S[process.argv[2]],r=await reel({still:true,width:480,height:202,view:"outFront",...g.open});let last=null,nav=false;
for(const [name,at,time,frame,a,b,m={}] of g.list){
 await r.set({time});if(at==="nav"){if(!nav){for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.skip(3);await r.push("NavLogoLtSwtch",1);nav=true;}}else if(at&&at!==last){await r.go(at);last=at;}
 await r.see("outFront");await r.p.waitForTimeout(2500);await r.hold();if(at&&at!=="nav")await r.run();const pose=([p,t,fov])=>({frame,p,t,fov});
 for(let k=0;k<(m.skip||0)*10;k++)await r.frame(pose(a),null,100);for(let i=0;i<14;i++)await r.frame(pose(a),null,i<8?33:250);
 await r.frame(pose(a),`plan/cand/${name}-0.jpg`,33);for(let i=0;i<4;i++)await r.frame(pose(b),null,60);await r.frame(pose(b),`plan/cand/${name}-1.jpg`,33);await r.free();console.log(name);}
await r.close();
