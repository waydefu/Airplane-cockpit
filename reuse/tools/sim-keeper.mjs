import {createKeeper} from '../src/keeper.mjs';import {CASES,poseOf} from '../src/pose.mjs';
for(const [W,H] of [[1828,822],[822,1828]])for(const c of CASES){const k=createKeeper(),b=poseOf('captain'),ty=Math.tan(b.fov*Math.PI/360),tx=ty*W/H;let uncovered=0,log='';
 for(let i=-8;i<c.frames;i++){if(i===0){k.count.strips=k.count.rush=k.count.pixels=k.count.pictures=k.count.frames=0;}const [y,p]=c.at(Math.max(0,i));if(c.sun&&i>0&&i%c.sun===0)k.dirty();const r=k.frame({yaw:b.yaw+y,pitch:b.pitch+p,tx,ty},W,H);if(i>=0)log+=r.draw.length;}
 console.log(W,c.id,JSON.stringify(k.count),(k.count.pixels/W/H/c.frames).toFixed(2),log);}
