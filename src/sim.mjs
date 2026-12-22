// SPDX-License-Identifier: GPL-2.0-only
// Independent A320 ground interaction mock. Not for real aircraft operation.
export const CONTROL_LABELS=Object.freeze({
BatteryBtn1:"BAT 1",BatteryBtn2:"BAT 2",ExtPwrBtn:"EXT PWR",
APUMasterBtn:"APU MASTER",APUStartBtn:"APU START",APUGenBtn:"APU GEN",APUBleedBtn:"APU BLEED",
IR1ModeKnb:"ADIRS 1",IR2ModeKnb:"ADIRS 2",IR3ModeKnb:"ADIRS 3",
BeaconLtSwtch:"BEACON",SeatBeltSwtch:"SEAT BELTS",ParkBrk:"PARK BRK",
"spd-sel":"FCU SPD",hdg_sel:"FCU HDG","alt-sel":"FCU ALT",
fd1:"FD 1",fd2:"FD 2",ap1:"AP 1",Lcutoff:"ENG MASTER 1",Rcutoff:"ENG MASTER 2",eng_mode:"ENG MODE",
DomeLtSwtch:"DOME LT",AnnunciatorLtSwtch:"ANN LT",OHPMarkLtKnb:"OVHD INTEG LT",
integ_lt:"MAIN PNL INTEG LT",flood_lt_main:"MAIN PNL FLOOD LT",flood_lt_ped:"PED FLOOD LT"
});
// 燈光旋鈕：控制器 → state.lights 欄位。數值是旋鈕位置（0–1），不代表燈具實測亮度。
export const LIGHT_KNOBS=Object.freeze({OHPMarkLtKnb:"overhead",integ_lt:"panel",flood_lt_main:"flood",flood_lt_ped:"pedestalFlood"});
export const DOME_POSITIONS=Object.freeze(["OFF","DIM","BRT"]);
export const ANNUNCIATOR_POSITIONS=Object.freeze(["DIM","BRT","TEST"]);
// 停轉時間與重新啟動門檻是簡化示意值，不是手冊數據。
const APU_START_SECONDS=8,APU_SPOOL_DOWN_SECONDS=16,APU_RESTART_MAX_N=7;
export function initialState(){return {
batteries:[false,false],externalConnected:true,externalPower:false,
apuMaster:false,apuStarting:false,apuAvailable:false,apuSeconds:0,apuN:0,
apuGenerator:true,apuBleed:false,ir:[false,false,false],
beacon:false,seatbelts:false,parkingBrake:true,fd:[false,false],
dome:0,annunciator:1,lights:{panel:.6,overhead:.6,flood:0,pedestalFlood:0},
speed:250,heading:0,altitude:1000,last:"冷艙已就緒，請依序接通電源"
};}
export function hasAc(s){return !!(s.externalPower||(s.apuAvailable&&s.apuGenerator));}
export function hasDc(s){return !!(s.externalPower||s.batteries.some(Boolean)||hasAc(s));}
// APU 轉速（示意）仍在下降，尚未停止。
export function apuSpoolingDown(s){return !!(s.apuN>0&&!s.apuStarting&&!s.apuAvailable);}
// 燈光需要供電：頂燈由 DC，整體背光、泛光與告示燈測試由對應匯流排供應（簡化）。
export function effectiveLighting(s){
const ac=hasAc(s),dc=hasDc(s),l=s.lights;
return {panel:ac?l.panel:0,overhead:ac?l.overhead:0,flood:dc?l.flood:0,pedestalFlood:dc?l.pedestalFlood:0,
dome:dc?s.dome/2:0,annunciator:dc?ANNUNCIATOR_POSITIONS[s.annunciator]:"OFF"};
}
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const cycle=(value,direction,count)=>((value+(direction<0?-1:1))%count+count)%count;
const unlit=powered=>powered?"":"（無電源，不會點亮）";
export function adjustFcu(s,key,delta){
if(!Number.isSafeInteger(delta))return "無效 FCU 增量";
if(!hasAc(s))return "無 AC 電源：無法調整 FCU";
if(key==="speed")s.speed=clamp(s.speed+delta,100,399);
else if(key==="heading")s.heading=((s.heading+delta%360)%360+360)%360;
else if(key==="altitude"){
// FCU 高度窗範圍 100–49000 ft；千呎級調整落在整千，從 100 往上先到 1000。
const base=Math.abs(delta)<1000?s.altitude:(delta>0?Math.floor(s.altitude/1000):Math.ceil(s.altitude/1000))*1000;
s.altitude=clamp(base+delta,100,49000);}
else return "不支援的 FCU 參數";
return key.toUpperCase()+" → "+(key==="heading"?String(s.heading).padStart(3,"0"):s[key]);
}
function stopApu(s){s.apuStarting=false;s.apuAvailable=false;s.apuSeconds=0;s.apuBleed=false;}
export function operate(s,id,direction=1){
let t="";
switch(id){
case "BatteryBtn1":s.batteries[0]=!s.batteries[0];t="BAT 1 → "+(s.batteries[0]?"AUTO":"OFF");break;
case "BatteryBtn2":s.batteries[1]=!s.batteries[1];t="BAT 2 → "+(s.batteries[1]?"AUTO":"OFF");break;
case "ExtPwrBtn":if(!s.externalConnected){t="外部電源未連接";break;}s.externalPower=!s.externalPower;t="EXT PWR → "+(s.externalPower?"ON":"OFF");break;
case "APUMasterBtn":
if(!hasDc(s)&&!s.apuMaster){t="請先接通電池或外部電源";break;}
s.apuMaster=!s.apuMaster;
if(!s.apuMaster)stopApu(s);
t="APU MASTER → "+(s.apuMaster?"ON":"OFF")+(apuSpoolingDown(s)?"（停轉中，示意）":"");break;
case "APUStartBtn":
if(!s.apuMaster||!hasDc(s)){t="需要 APU MASTER 與 DC 供電";break;}
if(s.apuStarting||s.apuAvailable){t="APU 已在啟動或可用狀態";break;}
if(s.apuN>=APU_RESTART_MAX_N){t="APU 仍在停轉（"+Math.round(s.apuN)+"%，示意），請稍候再啟動";break;}
s.apuStarting=true;s.apuSeconds=0;s.apuN=0;t="APU START：模擬啟動程序";break;
case "APUGenBtn":s.apuGenerator=!s.apuGenerator;t="APU GEN → "+(s.apuGenerator?"ON":"OFF");break;
case "APUBleedBtn":
if(!s.apuAvailable&&!s.apuBleed){t="APU 尚未就緒";break;}
s.apuBleed=!s.apuBleed;t="APU BLEED → "+(s.apuBleed?"ON":"OFF");break;
case "IR1ModeKnb":case "IR2ModeKnb":case "IR3ModeKnb":{
// s.ir 是旋鈕的機械位置，沒有電也能轉；慣性資料是否有效另外看供電。
const i=Number(id[2])-1;s.ir[i]=!s.ir[i];t="ADIRS "+(i+1)+" → "+(s.ir[i]?"NAV（示意）":"OFF")+(s.ir[i]&&!hasAc(s)?"（無 AC 電源，尚未運作）":"");break;}
case "BeaconLtSwtch":s.beacon=!s.beacon;t="BEACON → "+(s.beacon?"ON":"OFF");break;
case "SeatBeltSwtch":s.seatbelts=!s.seatbelts;t="SEAT BELTS → "+(s.seatbelts?"ON":"OFF");break;
case "ParkBrk":s.parkingBrake=!s.parkingBrake;t="PARK BRK → "+(s.parkingBrake?"ON":"OFF");break;
case "fd1":case "fd2":{if(!hasAc(s)){t="FD 需先供電";break;}const i=Number(id[2])-1;s.fd[i]=!s.fd[i];t="FD "+(i+1)+" → "+(s.fd[i]?"ON":"OFF")+"（未接入飛行物理）";break;}
case "spd-sel":t=adjustFcu(s,"speed",direction);break;
case "hdg_sel":t=adjustFcu(s,"heading",direction);break;
case "alt-sel":t=adjustFcu(s,"altitude",1000*direction);break;
case "DomeLtSwtch":s.dome=cycle(s.dome,direction,3);t="DOME LT → "+DOME_POSITIONS[s.dome]+unlit(hasDc(s));break;
case "AnnunciatorLtSwtch":s.annunciator=cycle(s.annunciator,direction,3);t="ANN LT → "+ANNUNCIATOR_POSITIONS[s.annunciator]+unlit(hasDc(s));break;
case "OHPMarkLtKnb":case "integ_lt":case "flood_lt_main":case "flood_lt_ped":{
const key=LIGHT_KNOBS[id];s.lights[key]=cycle(Math.round(s.lights[key]*5),direction,6)/5;
t=CONTROL_LABELS[id]+" → "+Math.round(s.lights[key]*100)+"%"+unlit(key==="flood"||key==="pedestalFlood"?hasDc(s):hasAc(s));break;}
case "ap1":t="AP 1 尚未實作，不會啟用自動駕駛";break;
case "Lcutoff":case "Rcutoff":case "eng_mode":t="引擎系統尚未實作，控制器不會啟動引擎";break;
default:t="控制器 "+id+" 尚未接入";break;
}
if(!hasAc(s))s.fd.fill(false);
if(s.apuStarting&&!hasDc(s)){stopApu(s);t+=" · APU 啟動因斷電中止";}
if(s.apuAvailable&&!hasDc(s)){stopApu(s);t+=" · APU 因失去 DC 供電自動停車（示意）";}
s.last=t;return t;
}
export function advance(s,seconds){
if(!Number.isFinite(seconds)||seconds<=0)return false;
if(s.apuStarting&&(!s.apuMaster||!hasDc(s))){stopApu(s);s.last="APU 啟動中止";return true;}
if(s.apuStarting&&s.apuMaster&&hasDc(s)){
s.apuSeconds+=seconds;
s.apuN=Math.min(100,s.apuSeconds/APU_START_SECONDS*100);
if(s.apuSeconds>=APU_START_SECONDS){s.apuSeconds=APU_START_SECONDS;s.apuStarting=false;s.apuAvailable=true;s.last="APU AVAIL（簡化啟動模擬）";return true;}
}else if(apuSpoolingDown(s)){
s.apuN=Math.max(0,s.apuN-seconds*100/APU_SPOOL_DOWN_SECONDS);
if(s.apuN===0){s.last="APU 已停轉（示意）";return true;}
}
return false;
}
export function readouts(s){return {
power:hasAc(s)?"AC POWER":"OFF",external:s.externalPower?"ON":s.externalConnected?"AVAIL":"DISCONNECTED",
apu:s.apuAvailable?"AVAIL":s.apuStarting?"START "+Math.floor(s.apuSeconds/8*100)+"%":apuSpoolingDown(s)?"STOPPING "+Math.round(s.apuN)+"%":s.apuMaster?"MASTER ON":"OFF",
ir:hasAc(s)&&s.ir.some(Boolean)?s.ir.filter(Boolean).length+"/3 NAV（示意）":"OFF",
batteries:s.batteries.map(v=>v?"AUTO":"OFF"),
speed:String(s.speed).padStart(3,"0"),heading:String(s.heading).padStart(3,"0"),altitude:String(s.altitude).padStart(5,"0"),
dome:DOME_POSITIONS[s.dome],annunciator:ANNUNCIATOR_POSITIONS[s.annunciator]
};}
