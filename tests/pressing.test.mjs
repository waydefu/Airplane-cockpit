// SPDX-License-Identifier: GPL-2.0-only
// Somebody presses anything at any time, on the stand and all the way to the runway, and the page is loaded again in between. Whoever then only
// follows the guide and the bar of the departure must still get into the air. PRESSING=60 takes that many rounds, PRESSING=61-120 those rounds.
import test from "node:test";
import assert from "node:assert/strict";
import {answerCheck,leaveCheck} from "../src/checklist-read-logic.mjs";
import {CONTROLS} from "../src/controls.mjs";
import {initialDeparture,haltTaxi,heldText,resumeTaxi,setWeather,standRefusal,startDeparture,startTakeoff} from "../src/departure-logic.mjs";
import {departureView} from "../src/departure-view-logic.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {SERVICES} from "../src/ground-services.mjs";
import {nextStep} from "../src/guide.mjs";
import {initialMotion} from "../src/motion-logic.mjs";
import {adjustFcu,initialState,operate,operateDoor,requestService,selectPosition} from "../src/sim.mjs";
import {packSave,restoreState} from "../src/state-save-logic.mjs";
import {newClock} from "../src/clock-logic.mjs";
import {follow} from "./aircraft-kit.mjs";
import {until,wait} from "./motion-kit.mjs";

const [from,to]=(([a,b])=>b?[a,b]:[1,a])((process.env.PRESSING||"6").split("-").map(Number));
// mulberry32, public domain
const random=seed=>n=>{
  let x=seed=seed+0x6D2B79F5|0;
  x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);
  return ((x^x>>>14)>>>0)%n;
};
const AFTER=["pushed","uncoupling","afterStart","askTaxi","taxi","holding","askLineUp","liningUp","askTakeoff","lineUp","takeoff","over"];
/** The engines are what the rest of the way hangs on: turned off after the push-back, only the way back to the stand is left, as the bar says. */
const ENDS_IT=(s,id)=>AFTER.includes(s.departure.stage)&&["Lcutoff","Rcutoff","eng_mode"].includes(id);
/** One press as the page takes it: what is held stays, and away from the stand nobody comes and no door opens. */
function pressAny(flight,pick){
  const {s}=flight,kind=pick(12),one=CONTROLS[pick(CONTROLS.length)];
  if(kind<6)return heldText(s,one.id)||ENDS_IT(s,one.id)||operate(s,one.id,pick(4)?1:-1);
  if(kind<8)return one.positions&&!heldText(s,one.id)&&!ENDS_IT(s,one.id)&&selectPosition(s,one.id,pick(one.positions.length));
  if(kind===8)return standRefusal(s)||requestService(s,SERVICES[pick(SERVICES.length)].id);
  if(kind===9)return standRefusal(s)||operateDoor(s,DOOR_IDS[pick(DOOR_IDS.length)]);
  if(kind===10&&!heldText(s,"alt-sel"))return adjustFcu(s,"altitude",[-1000,1000][pick(2)]);
  if(kind===11&&pick(6)===0)return reload(flight);
  return [haltTaxi,startDeparture,answerCheck,leaveCheck][pick(4)](s);
}
/** The page is loaded again: what the save keeps, standing. */
function reload(flight){
  const {state}=restoreState(JSON.parse(JSON.stringify(packSave({state:flight.s},1).state)));setWeather(state.departure,"clear");
  flight.s=state;flight.clock=newClock();
}
/** Only what the guide and the bar ask for, one press every four seconds. */
function onlyWhatIsAsked(){
  let rest=0,keep;
  return (s,seconds)=>{
    if((rest-=seconds)>0)return;
    rest=4;
    const {main,second,need}=departureView(s),{stage}=s.departure,step=stage==="parked"?nextStep(s,keep):null;
    if(step){keep=step.index;if(!step.waiting)follow(s,step);return;}
    if(main?.does==="go")return need.position===undefined?need.control==="alt-sel"?adjustFcu(s,"altitude",5000-s.altitude):operate(s,need.control):selectPosition(s,need.control,need.position);
    if([main?.does,second?.does].includes("answerCheck"))return answerCheck(s);
    if(main?.does==="parked")return startDeparture(s);
    if(["resumePush","resumeTaxi"].includes(main?.does))return resumeTaxi(s);
    if(main?.does==="lineUp")return startTakeoff(s);
  };
}
test("whatever was pressed before and on the way, the guide and the bar alone lead to the take-off",()=>{
  const pressedIn=new Set();
  for(let seed=from;seed<=to;seed++){
    const pick=random(seed),s=initialState();Object.assign(s,{motion:initialMotion(),departure:initialDeparture(),groundSpoilers:0});
    const flight={s,clock:newClock(),told:[],user:null};
    const upset=times=>{for(let i=0;i<times;i++){pressedIn.add(flight.s.departure.stage);pressAny(flight,pick);wait(flight,[.25,1.3,7][pick(3)]);}};
    try{
      upset(150);
      // Two or three times on the way, wherever it has got to by then, somebody presses about again.
      for(let i=0;i<2+pick(2);i++){
        const some=200+pick(2400);let gone=0;flight.user=onlyWhatIsAsked();
        until(flight,x=>(gone+=.25)>some||x.departure.stage==="takeoff",some+9);flight.user=null;
        if(flight.s.departure.stage==="takeoff")break;
        upset(12);
      }
      flight.user=onlyWhatIsAsked();until(flight,x=>x.departure.stage==="takeoff"&&x.motion.height>100||x.departure.stage==="over",6000);
    }catch(error){error.message+="\n  round "+seed+": "+JSON.stringify([departureView(flight.s).title,departureView(flight.s).detail,flight.s.last]);throw error;}
  }
  if(process.env.SHOW)console.log("pressed in",[...pressedIn].join());
  if(to-from>4)assert.ok(pressedIn.size>=4,[...pressedIn].join());
});
