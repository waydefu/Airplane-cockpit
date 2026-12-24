import {kit,mk,ground,ctl,dep,size,tow,line,view,save,mot,time} from "./kit.mjs";
const {route,HOLD}=kit;
{ // who, long after the line has been reached
 const f=kit.byHand(400,{speed:2}),{s}=f;f.user=mk.follower();const q=tow.poseAt(route,400,{});s.motion.v=q.v;s.motion.u=q.u+3;ctl.chooseProgram(s);
 for(const t of [5,30,60,60,40]){mk.wait(f,t);const v=view.departureView(s);console.log(s.departure.stage,"way",s.motion.way.toFixed(0),"off",kit.off(s.motion).toFixed(2),"|",v.who,"|",v.moving);}
}
{ // facing the wrong way
 for(const side of [-6,6]){const q=tow.poseAt(route,1300,{}),h=q.heading+Math.PI;const f=kit.byHand(1300,{u:q.u-Math.sin(q.heading)*side,v:q.v+Math.cos(q.heading)*side,heading:h,speed:2}),{s}=f;f.user=null;ctl.askByHand(s,{power:.3});mk.wait(f,2);
 let v=view.departureView(s);const o0=kit.off(s.motion);console.log("facing back, side",side,"|",v.title,"|",v.moving);
 const right=/往右修正/.test(v.title);ctl.askByHand(s,{steer:right?.35:-.35,power:.3});mk.wait(f,4);console.log("  followed the advice: off",o0.toFixed(1),"->",kit.off(s.motion).toFixed(1),view.departureView(s).title);}
 const q=tow.poseAt(route,1300,{});const f=kit.byHand(1300,{u:q.u,v:q.v,heading:q.heading+Math.PI,speed:2}),{s}=f;f.user=null;ctl.askByHand(s,{power:.3});for(let i=0;i<4;i++){mk.wait(f,8);const v=view.departureView(s);console.log("on the line, facing back:",v.title,"|",v.moving);}
}
{ // garbage saves
 const f=kit.byHand(700),{s}=f;const vals=[null,undefined,NaN,Infinity,-1,"x",{},[],1e300,-1e300,true,0];let n=0,bad=0;
 for(const stage of dep.STAGES.map(x=>x.id))for(const key of ["u","v","heading","way","driver","goal","hand","trouble","furthest","byHand","seconds","motion","departure"])for(const val of vals)for(const driver of ["hand","join","route"]){
  const raw=JSON.parse(JSON.stringify(s));raw.departure.stage=stage;raw.motion.driver=driver;if(key==="motion"||key==="departure"){raw[key]=val;}else if(["byHand","seconds"].includes(key))raw.departure[key]=val;else raw.motion[key]=val;
  const x=structuredClone(s),g=mk.moving(structuredClone(s));g.user=null;try{save.restoreDeparture(g.s,raw,[]);dep.setWeather(g.s.departure,"clear");n++;view.departureView(g.s);time.timeLimits(g.s);dep.resumeTaxi(g.s);ctl.askByHand(g.s,{steer:.5,power:1});mk.wait(g,1);for(const k of ["u","v","heading","noseWheel","way","groundSpeed"])if(!Number.isFinite(g.s.motion[k]))throw Error(k+" "+g.s.motion[k]);}catch(e){bad++;console.log(stage,key,String(val),driver,e.message);}
 }
 console.log("garbage saves",n,"bad",bad);
 const raw=JSON.parse(JSON.stringify(s));raw.motion.heading=1e18;const g=mk.moving(structuredClone(s));const d=[];save.restoreDeparture(g.s,raw,d);console.log("heading 1e18 ->",g.s.motion.heading,d);
}
