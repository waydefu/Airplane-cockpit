// SPDX-License-Identifier: GPL-2.0-only
// Pure UI logic: what each push-button legend shows, and the next step of the simplified ground demo.
import {hasAc,LIGHT_KNOBS,DOME_POSITIONS,ANNUNCIATOR_POSITIONS} from "./sim.mjs";
const OFF={text:"OFF",tone:"white"},ON={text:"ON",tone:"blue"},NONE={text:"",tone:"none"};
// Airbus "dark cockpit": a normal, automatic state has no light.
export function legend(s,id){
  switch(id){
    case "BatteryBtn1":return s.batteries[0]?NONE:OFF;
    case "BatteryBtn2":return s.batteries[1]?NONE:OFF;
    case "ExtPwrBtn":return s.externalPower?ON:s.externalConnected?{text:"AVAIL",tone:"green"}:NONE;
    case "APUMasterBtn":return s.apuMaster?ON:NONE;
    case "APUStartBtn":return s.apuAvailable?{text:"AVAIL",tone:"green"}:s.apuStarting?ON:NONE;
    case "APUGenBtn":return s.apuGenerator?NONE:OFF;
    case "APUBleedBtn":return s.apuBleed?ON:NONE;
    case "IR1ModeKnb":case "IR2ModeKnb":case "IR3ModeKnb":return s.ir[Number(id[2])-1]?{text:"NAV",tone:"white"}:OFF;
    case "BeaconLtSwtch":return s.beacon?ON:OFF;
    case "SeatBeltSwtch":return s.seatbelts?ON:OFF;
    case "ParkBrk":return s.parkingBrake?ON:OFF;
    case "fd1":return s.fd[0]?{text:"FD",tone:"green"}:NONE;
    case "fd2":return s.fd[1]?{text:"FD",tone:"green"}:NONE;
    case "DomeLtSwtch":return {text:DOME_POSITIONS[s.dome],tone:"white"};
    case "AnnunciatorLtSwtch":return {text:ANNUNCIATOR_POSITIONS[s.annunciator],tone:"white"};
    default:return id in LIGHT_KNOBS?{text:Math.round(s.lights[LIGHT_KNOBS[id]]*100)+"%",tone:"white"}:NONE;
  }
}
// Plain-language state under each button; a dark legend alone would be ambiguous to newcomers.
export function stateText(s,id){
  const on=v=>v?"開啟":"關閉";
  switch(id){
    case "BatteryBtn1":return s.batteries[0]?"自動":"關閉";
    case "BatteryBtn2":return s.batteries[1]?"自動":"關閉";
    case "ExtPwrBtn":return s.externalPower?"供電中":s.externalConnected?"可接通":"未連接";
    case "APUMasterBtn":return on(s.apuMaster);
    case "APUStartBtn":return s.apuAvailable?"已就緒":s.apuStarting?"啟動 "+Math.floor(s.apuSeconds/8*100)+"%":"未啟動";
    case "APUGenBtn":return s.apuGenerator?"自動":"關閉";
    case "APUBleedBtn":return on(s.apuBleed);
    case "IR1ModeKnb":case "IR2ModeKnb":case "IR3ModeKnb":return s.ir[Number(id[2])-1]?(hasAc(s)?"導航":"等待供電"):"關閉";
    case "BeaconLtSwtch":return on(s.beacon);
    case "SeatBeltSwtch":return on(s.seatbelts);
    case "ParkBrk":return s.parkingBrake?"已設定":"已放開";
    case "fd1":return on(s.fd[0]);
    case "fd2":return on(s.fd[1]);
    case "DomeLtSwtch":return "頂燈";
    case "AnnunciatorLtSwtch":return "指示燈";
    case "OHPMarkLtKnb":return "頂板背光";
    case "integ_lt":return "主面板背光";
    case "flood_lt_main":return "主面板泛光";
    case "flood_lt_ped":return "操縱台泛光";
    default:return "";
  }
}
export const STEPS=Object.freeze([
  {id:"BatteryBtn1",view:"power",text:"接通 1 號電池",done:s=>s.batteries[0]},
  {id:"BatteryBtn2",view:"power",text:"接通 2 號電池",done:s=>s.batteries[1]},
  {id:"ExtPwrBtn",view:"power",text:"接上地面電源，螢幕會亮起",done:s=>hasAc(s)},
  {id:"IR1ModeKnb",view:"overhead",text:"把 1 號慣性系統轉到 NAV",done:s=>s.ir[0]},
  {id:"IR2ModeKnb",view:"overhead",text:"把 2 號慣性系統轉到 NAV",done:s=>s.ir[1]},
  {id:"IR3ModeKnb",view:"overhead",text:"把 3 號慣性系統轉到 NAV",done:s=>s.ir[2]},
  {id:"APUMasterBtn",view:"apu",text:"打開 APU 主開關",done:s=>s.apuMaster},
  {id:"APUStartBtn",view:"apu",text:"啟動 APU，約需 8 秒",done:s=>s.apuStarting||s.apuAvailable},
  {id:"APUBleedBtn",view:"apu",text:"等 APU 就緒後，接通 APU 引氣",done:s=>s.apuBleed,wait:s=>!s.apuAvailable}
]);
export function nextStep(s){
  const index=STEPS.findIndex(step=>!step.done(s));
  if(index<0)return null;
  const step=STEPS[index];
  return {index,total:STEPS.length,id:step.id,view:step.view,text:step.text,waiting:!!step.wait?.(s)};
}
export function clockText(hours){
  const minutes=((Math.round(hours*60)%1440)+1440)%1440;
  return String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
}
// Songshan local time (UTC+8, no daylight saving) independent of the visitor's own zone.
export function taipeiHours(date){return ((date.getUTCHours()+8)%24)+date.getUTCMinutes()/60;}
export function benchmarkVerdict(r){
  if(!r||r.samples<120)return "樣本太少，請重新測試";
  if(r.avgFps>=58&&r.p1Fps>=50)return "穩定 60 幀";
  if(r.avgFps>=55)return "接近 60 幀，偶爾掉幀";
  return "未達 60 幀";
}
