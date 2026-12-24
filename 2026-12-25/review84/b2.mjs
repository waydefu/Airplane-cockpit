import {kit,mk,hand,ground,ctl,dep,size,tow} from "./kit.mjs";
const {route,HOLD}=kit;
const pose=tow.poseAt(route,HOLD-15,{}),h=pose.heading+.8;const f=kit.byHand(HOLD-15,{heading:h}),{s}=f;
mk.wait(f,2);console.log(s.departure.stage,s.motion.way,s.motion.goal,s.motion.trouble,s.motion.brakes,s.motion.hand);
mk.wait(f,10);console.log(s.departure.stage,s.motion.way,s.motion.goal,s.motion.trouble);
