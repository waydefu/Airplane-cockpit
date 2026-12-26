// SPDX-License-Identifier: GPL-2.0-only
// Every sound that was improved, one row each, with what it was before. The ids are those of the page on which the two were
// compared. To put a single one back: add its id to PUT_BACK and run scripts/build-audio.sh, which reads the same list and
// cuts its recording as before. tests/audio.test.mjs tries that for every row. Nobody has listened to either in the program yet.
import {hasAc} from "./electrical-logic.mjs";
import {packFlowing,apuBleedOpen} from "./bleed-logic.mjs";
import {yellowPumpRunning,bluePumpRunning} from "./hydraulic-logic.mjs";
import {flapsMoving,slatsMoving} from "./flight-controls-logic.mjs";
import {IDLE_N1,IDLE_N2,LIGHT_OFF_N2} from "./engine-logic.mjs";
import {interpolate} from "./rates-logic.mjs";
import {CRANK_HZ,DING_HZ,GROWL_HZ,LEAP} from "./audio-beds.mjs";
import {bladeNoise,buzzSaw,fanWhine,tailPipe,thrustHum,thrustRoar,tyreNoise,windNoise} from "./audio-moving-logic.mjs";

/** Ids of ITEMS that sound as they did before. */
export const PUT_BACK=Object.freeze([]);

const clamp=v=>Math.min(1,Math.max(0,v)),OFF=Object.freeze({level:0,rate:1});
const on=(test,rate=1)=>({level:test?1:0,rate});
// Percent N2 to Hz and to loudness, measured in a cabin during an engine start (REFERENCES). The growl does not follow the shaft.
const GROWL=[[29.5,136],[33,140],[36,142],[39,147],[42,151],[44,155],[47,162],[50,173],[52,193],[55,197]];
const GROWLS=[[29.5,0],[33,.8],[36,1],[50,1],[52.5,.6],[55,0]],CRANKS=[[4,0],[20,1],[25,1],[28,.16],[34,0]];
const CORE_GROWS=.6; // the core growls louder above idle: with this power of N2 (示意)
/**
 * One engine as layers that follow their own shaft. N1 and N2 in percent.
 * core: broadband noise. shaft: tones of the core shaft and its pump, follow N2. fan: its blades as one hears them go round, follow N1.
 * deep: a deep rush that follows N2 from the first turn on.
 * startAir: the starter's air, which steps back once the engine burns. crank: the hum of the shaft on the starter.
 * burner: the light-off. growl: the low tones after it, for some 24 seconds.
 * wash: the air out of the tail pipe, from light-off to full thrust.
 * roar: what thrust adds above idle. There the tones go on upwards with their shafts, the fan's louder too. hum: its push, felt in the structure. buzz: the buzz-saw of the blade tips. whine: the whistle of the fan.
 */
export function engineLayers({n1,n2,phase,starterTurning}){
  const fast=clamp(n2/IDLE_N2),above=Math.max(1,n2/IDLE_N2),burning=phase==="lit"||phase==="idle";
  if(n2<1.5)return {core:OFF,shaft:OFF,deep:OFF,fan:OFF,startAir:starterTurning?{level:.35,rate:.7}:OFF,crank:OFF,burner:OFF,growl:OFF,roar:OFF,hum:OFF,buzz:OFF,whine:OFF,wash:OFF};
  // Rises from light-off, is strongest a little later and has gone at idle.
  const since=clamp((n2-LIGHT_OFF_N2)/(IDLE_N2-LIGHT_OFF_N2));
  return {
    core:{level:fast**1.6*(burning?1:.6),rate:(.3+.7*fast)*above},
    shaft:{level:fast**.7,rate:Math.max(.05,fast)*above},
    deep:{level:fast**.6*above**CORE_GROWS,rate:Math.max(.05,fast)*above},
    fan:bladeNoise(n1),
    startAir:starterTurning?{level:(.45+.55*clamp(n2/30))*(burning?1-.37*Math.min(1,since*8):1),rate:.75+.5*clamp(n2/50)}:OFF,
    crank:{level:starterTurning?interpolate(CRANKS,n2):0,rate:Math.max(.05,n2/100*LEAP.n2Hz/CRANK_HZ)},
    burner:phase==="lit"?{level:(.45+.55*Math.min(1,since*8))*(1-since)**1.3,rate:.85+.5*since}:OFF,
    growl:phase==="lit"?{level:interpolate(GROWLS,n2),rate:interpolate(GROWL,n2)/GROWL_HZ}:OFF,
    roar:phase==="idle"?thrustRoar(n1):OFF,hum:phase==="idle"?thrustHum(n1):OFF,buzz:phase==="idle"?buzzSaw(n1):OFF,whine:phase==="idle"?fanWhine(n1):OFF,
    wash:burning?tailPipe(n1,phase==="lit"?since:1):OFF
  };
}
/** The same layer of both engines. They never turn at exactly the same speed, and the slight beat between them is heard in reality too. */
const both=(name,layer,{from="engine",...loop})=>Object.fromEntries([0,1].map(i=>["engine"+(i+1)+name,
  {...loop,from:from+(i+1),hear(s){const {level,rate}=engineLayers(s.engines[i])[layer];return {level,rate:rate*(i?1.006:1)};}}]));
/** APU start in the order starter motor, light-off, run-up; n is the simulated speed 0–1. The durations are the simulator's. */
export function apuStartLayers(starting,n){
  if(!starting)return {motor:OFF,light:OFF};
  return {motor:{level:n<.5?clamp(.5+n*2):clamp(1-(n-.5)*4),rate:.25+1.5*n},light:{level:n<.14?0:clamp((n-.14)*8)*clamp(1-(n-.3)*1.6),rate:.9+.5*n}};
}
/** The START button is on and the intake flap opens: nothing turns yet. */
const apuFlapOpening=s=>s.apuN===0&&(s.apu.phase==="waiting"||s.apu.phase==="starting");
const apuStart=s=>apuStartLayers(s.apu.phase==="starting",s.apuN/100);
const packs=s=>packFlowing(s,0)+packFlowing(s,1);

// What one movement of a control sounds like: a list of [sample, gain, rate, delay in seconds]. rnd() gives 0–1.
// A second sound of a button is its release; the page does not tell when the finger is lifted, so it comes after a fixed time.
const vary=(rnd,rate,decibels)=>[10**((2*rnd()-1)*decibels/20),1+(2*rnd()-1)*rate];
const single=(sample,gain,rate,decibels)=>rnd=>{const [g,r]=vary(rnd,rate,decibels);return [[sample,gain*g,r,0]];};
const before=(sample,gain,rate)=>rnd=>[[sample,gain,rate||.96+.08*rnd(),0]];

/**
 * An item is {now, before}, each with
 *   samples  recordings in public/audio/a320: file; loopStart, loopEnd (seconds, from sources.json); long: seconds of the
 *            loop that is made from the short one (steady: false if it must not run backwards); slots, strokes: see strokes()
 *   loops    sample: a recording, or a sound of audio-beds.mjs or audio-synth.mjs; gain; place: loudness [inside, outside];
 *            hear(state): level 0–1 and playback rate; from: a source of mix-logic.mjs, left out for what is everywhere;
 *            leak: how much is added inside when all is open, in proportion to the opening; fade: seconds [in, out]; runUp: [first share of the pitch, seconds];
 *            fromStart: begins with what stands before the loop; bus: volume control, "cockpit" if left out;
 *            alert: a warning, which is never lowered while somebody speaks (there is none yet)
 *   clicks   what a movement sounds like, see audio-samples.mjs for who uses which
 * sinks: [share of the pitch, seconds]: it slowly gets that much lower while it runs. All levels are our own choice (示意).
 */
export const ITEMS=Object.freeze({
  starter:{
    now:{loops:both("StartAir","startAir",{sample:"startAir",gain:.16,place:[1,1.6],fade:[1.2,1.6]})},
    before:{samples:{starter:{file:"starter.mp3",loopStart:.149977,loopEnd:4.649977}},
      loops:{starter:{sample:"starter",gain:.4,place:[1,0],fade:[1.5,2.5],hear:s=>on(s.engines.some(e=>e.starterTurning))}}}
  },
  lightoff:{now:{loops:{...both("Burner","burner",{sample:"burner",gain:.16,place:[1,1.7],fade:[.8,.6]}),
    ...both("Growl","growl",{sample:"growl",gain:.375,place:[1,.75],fade:[.6,.6]}),...both("Crank","crank",{sample:"crank",gain:.12,place:[1,.6]})}},before:{}},
  "idle-inside":{ // calculated: noise with the octaves of two cabin recordings that fit the LEAP-1A, and its tones. The deep ones are not in those recordings (示意).
    // An open door makes them louder here. The same tones from outside would add to these or cancel them, as chance has it.
    now:{loops:{
      ...both("Core","core",{sample:"rumble",gain:.052,place:[1,0]}),...both("Deep","deep",{sample:"deep",gain:.032,place:[1,0],leak:3}),
      ...both("Shaft","shaft",{sample:"shaft",gain:.045,place:[1,0]}),...both("Fan","fan",{sample:"fan",gain:.1,place:[1,0]}),
      ...both("Wash","wash",{sample:"wash",gain:.05,place:[1,0]})}},
    before:{samples:{engineInside:{file:"engine-inside.mp3",loopStart:.149977,loopEnd:5.149977}},
      loops:both("Core","core",{sample:"engineInside",gain:.5,place:[1,0]})}
  },
  "idle-outside":{
    now:{samples:{engineOutside:{file:"engine-outside.mp3",loopStart:.149977,loopEnd:6.049977,long:22}},loops:{
      ...both("CoreOutside","core",{sample:"engineOutside",gain:.212,place:[0,1],from:"jet",leak:1}),...both("DeepOutside","deep",{sample:"deep",gain:.14,place:[0,1],from:"jet"}),
      ...both("ShaftOutside","shaft",{sample:"shaft",gain:.072,place:[0,1]}),...both("FanOutside","fan",{sample:"fan",gain:.243,place:[0,1],from:"inlet"}),
      ...both("WashOutside","wash",{sample:"wash",gain:.078,place:[0,1],from:"pipe"})}},
    before:{samples:{engineOutside:{file:"engine-outside.mp3",loopStart:.149977,loopEnd:6.049977}},
      loops:both("CoreOutside","core",{sample:"engineOutside",gain:.45,place:[0,1],from:"jet",leak:1})}
  },
  // The aircraft under way. Engines and wheels are heard outside too; there the camera goes with the aircraft, so the wind does not.
  moving:{now:{loops:{
    ...both("Thrust","roar",{sample:"roar",gain:.185,place:[1,0],fade:[1,.8]}),...both("ThrustOutside","roar",{sample:"roar",gain:.16,place:[0,1],from:"plume",fade:[1,.8]}),
    ...both("Hum","hum",{sample:"body",gain:.255,place:[1,0],fade:[1,.8]}),...both("HumOutside","hum",{sample:"body",gain:.3,place:[0,1],from:"jet",fade:[1,.8]}),
    ...both("Buzz","buzz",{sample:"buzz",gain:.04,place:[1,1],from:"buzz",fade:[1,.8]}),
    ...both("Whine","whine",{sample:"whine",gain:.125,place:[1,0],fade:[.6,.8]}),...both("WhineOutside","whine",{sample:"whine",gain:.262,place:[0,1],from:"inlet",fade:[.6,.8]}),
    tyres:{sample:"road",gain:.34,place:[1,0],hear:tyreNoise},tyresOutside:{sample:"road",gain:.1,place:[0,1],from:"belly",hear:tyreNoise},
    airstream:{sample:"airflow",gain:.33,place:[1,0],hear:windNoise}}},before:{}},
  "apu-start":{now:{loops:{
    apuMotor:{sample:"apuMotor",gain:.07,place:[2,1.4],from:"apu",hear:s=>apuStart(s).motor},
    apuLight:{sample:"burner",gain:.09,place:[2,1.1],from:"apu",hear:s=>apuStart(s).light},
    // The motor of the intake flap: that it is heard is only known from a simulator, its pitch is a guess.
    apuFlap:{sample:"flapMotor",gain:.035,place:[2,1],from:"apu",fade:[.4,.4],runUp:[.5,.4],hear:s=>on(apuFlapOpening(s),.72)}}},before:{}},
  "apu-run":{ // the running APU is not a loop of this table: its run-up is scheduled in one go by audio.mjs
    now:{samples:{apu:{file:"apu.mp3",loopStart:.149977,loopEnd:2.871066,long:18}},
      loops:{apuAir:{sample:"airflow",gain:.07,place:[2,1.1],from:"apu",fade:[1,.8],hear:s=>on(apuBleedOpen(s),1.5)}}},
    before:{samples:{apu:{file:"apu.mp3",loopStart:.149977,loopEnd:2.871066}}}
  },
  aircond:{
    now:{samples:{aircond:{file:"aircond.mp3",loopStart:.149977,loopEnd:3.551338,long:17}},loops:{
      aircond:{sample:"aircond",gain:.6,place:[1,0],fade:[3,1.5],hear:s=>({level:[0,.75,1][packs(s)],rate:1})},
      airflow:{sample:"airflow",gain:.25,place:[1,0],fade:[3,1.5],hear:s=>({level:[0,.7,1][packs(s)],rate:1})}}},
    before:{samples:{aircond:{file:"aircond.mp3",loopStart:.149977,loopEnd:3.551338}},
      loops:{aircond:{sample:"aircond",gain:.6,place:[1,0],fade:[3,2],hear:s=>({level:[0,.75,1][packs(s)],rate:1})}}}
  },
  avionics:{
    now:{samples:{avionics:{file:"avionics.mp3",loopStart:.149977,loopEnd:4.068345,long:19}},
      loops:{avionics:{sample:"avionics",gain:.5,place:[1,0],fade:[2.5,1.4],hear:s=>on(hasAc(s))}}},
    before:{samples:{avionics:{file:"avionics.mp3",loopStart:.149977,loopEnd:4.068345}},
      loops:{avionics:{sample:"avionics",gain:.32,place:[1,0],fade:[2.5,1.4],hear:s=>on(hasAc(s))}}}
  },
  pump:{ // one recording for both. Half as loud for the blue one: how much of it is heard in the flight deck is not known
    now:{samples:{pump:{file:"pump.mp3",loopStart:.149977,loopEnd:1.964036,long:17}},loops:{
      yellowPump:{sample:"pump",gain:.18,from:"belly",place:[.5,1],fade:[.35,.7],runUp:[.45,.3],hear:s=>on(yellowPumpRunning(s))},
      bluePump:{sample:"pump",gain:.09,from:"belly",place:[.5,1],fade:[.35,.7],runUp:[.45,.3],hear:s=>on(bluePumpRunning(s),1.003)}}},
    before:{loops:{
      yellowPump:{sample:"oldPump",gain:.12,place:[.5,1],fade:[.5,.7],hear:s=>on(yellowPumpRunning(s))},
      bluePump:{sample:"oldPump",gain:.12,place:[.5,1],fade:[.5,.7],hear:s=>on(bluePumpRunning(s),1.06)}}}
  },
  ptu:{ // half as loud as that of older aircraft: the A320neo has dampers against the barking (REFERENCES); how much they take away is a guess
    now:{samples:{ptu:{file:"ptu.mp3",slots:[[0,.44],[.44,.44],[.88,.48],[1.36,1.06]],strokes:11}},
      loops:{ptu:{sample:"ptu",gain:.3,from:"ptu",place:[.8,1],fade:[.02,.15],fromStart:true,hear:s=>on(s.hydraulics.ptuRunning)}}},
    before:{samples:{ptu:{file:"ptu.mp3",loopStart:.149977,loopEnd:1.449388}},
      loops:{ptu:{sample:"ptu",gain:.5,place:[.8,1],fade:[.05,.15],hear:s=>on(s.hydraulics.ptuRunning)}}}
  },
  flaps:{ // about 560 and 1120 Hz in three cabin recordings of older A320s, a little lower towards the end of the way
    now:{loops:{flaps:{sample:"flapMotor",gain:.2,from:"belly",place:[.6,1],fade:[.25,.3],runUp:[.35,.4],sinks:[.96,8],hear:s=>on(flapsMoving(s)||slatsMoving(s))}}},
    before:{samples:{flaps:{file:"flaps.mp3",loopStart:.149977,loopEnd:3.649977}},
      loops:{flaps:{sample:"flaps",gain:.35,place:[.35,1],fade:[.3,.4],hear:s=>on(flapsMoving(s)||slatsMoving(s))}}}
  },
  // The unit runs as long as it stands there connected, whether or not the aircraft uses its power.
  gpu:{now:{loops:{gpu:{sample:"gpu",gain:.23,bus:"ambient",place:[1.8,1],from:"gpu",fade:[2,2],hear:s=>on(s.externalConnected)}}},
    before:{loops:{gpu:{sample:"oldGpu",gain:.3,bus:"ambient",place:[1.8,1],from:"gpu",fade:[2,2],hear:s=>on(s.externalConnected)}}}},
  // The motorway beside the airport, by its spectrum; inside louder than a real closed flight deck
  // lets it in, for the speaker of a phone; outside it must leave room for the APU.
  apron:{now:{loops:{apron:{sample:"road",gain:.19,place:[1.55,.42],bus:"ambient",from:"apron"}}},before:{loops:{apron:{sample:"apron",gain:.3,bus:"ambient",from:"apron"}}}},
  rain:{now:{loops:{rain:{sample:"rain",gain:.6,bus:"ambient"}}},before:{loops:{rain:{sample:"oldRain",gain:.6,bus:"ambient"}}}},

  button:{
    now:{samples:{button:{file:"button.wav"},button2:{file:"button2.wav"}},clicks:{button(rnd,count){
      const sample=(count+(rnd()<.2))%2?"button2":"button",[g,r]=vary(rnd,.05,1.5),level=sample==="button2"?.55:.5;
      return [[sample,level*g,r,0],[sample,level*g*.5,r*1.12,.095+.03*rnd()]];
    }}},
    before:{samples:{button:{file:"button.wav"}},clicks:{button:before("button",.5)}}
  },
  fcu:{
    now:{samples:{fcu:{file:"fcu.wav"}},clicks:{fcu(rnd){const [g,r]=vary(rnd,.04,1.5);return [["fcu",.45*g,r,0],["fcu",.16*g,r*1.15,.08+.02*rnd()]];}}},
    before:{samples:{fcu:{file:"fcu.wav"}},clicks:{fcu:before("fcu",.45)}}
  },
  switch:{now:{samples:{switch:{file:"switch.wav"}},clicks:{switch:single("switch",.4,.05,2)}},
    before:{samples:{switch:{file:"switch.wav"}},clicks:{switch:before("switch",.4)}}},
  rotary:{ // a heavier detent than that of an encoder
    now:{clicks:{rotary(rnd){const [g,r]=vary(rnd,.05,1.5);return [["knob",.4*g,.62*r,0],["switch",.1*g,.7*r,.012]];}}},
    before:{clicks:{rotary:before("switch",.4)}}
  },
  knob:{ // a brightness knob turns without detents and clicks only at its ends
    now:{samples:{knob:{file:"knob.wav"}},clicks:{knob:single("knob",.3,.06,2),dimmerEnd:single("knob",.3,.06,2)}},
    before:{samples:{knob:{file:"knob.wav"}},clicks:{knob:before("knob",.3),dimmer:before("knob",.3)}}
  },
  thrust:{now:{samples:{lever:{file:"lever.wav"}},clicks:{thrust:single("lever",.55,.04,1.5)}},
    before:{samples:{lever:{file:"lever.wav"}},clicks:{thrust:before("lever",.55)}}},
  flaplever:{
    now:{samples:{flaplever:{file:"flaplever.wav"}},clicks:{flapLever(rnd){const [g,r]=vary(rnd,.04,1.5);
      return [["slide",.16*g,1.1*r,0],["flaplever",.6*g,r,.1+.02*rnd()]];}}},
    before:{clicks:{flapLever:before("lever",.55)}}
  },
  levers:{
    now:{clicks:{
      speedBrake(rnd){const [g,r]=vary(rnd,.04,1.5);return [["slide",.3*g,.8*r,0],["lever",.4*g,.8*r,.2]];},
      parkBrake(rnd){const [g,r]=vary(rnd,.04,1.5);return [["knob",.4*g,.5*r,0],["slide",.14*g,.75*r,.02],["lever",.42*g,.68*r,.2]];}}},
    before:{clicks:{speedBrake:before("lever",.55),parkBrake:before("lever",.55)}}
  },
  master:{ // lifted, then thrown
    now:{clicks:{master(rnd){const [g,r]=vary(rnd,.04,1.5);return [["switch",.36*g,1.15*r,0],["switch",.8*g,.82*r,.12+.02*rnd()]];}}},
    before:{clicks:{master:before("lever",.55)}}
  },
  // One for the seat belts; before an announcement a higher one of 587 Hz comes first. ready is no sound of the aircraft: 523 and
  // 659 Hz, softer and rising, so that nobody takes it for a call from the cabin. A guess.
  chime:{
    now:{clicks:{chime:()=>[["ding",.35,1,0]],call:()=>[["ding",.29,587/DING_HZ,0],["ding",.29,1,1.03]],ready:()=>[["ding",.15,523/DING_HZ,0],["ding",.15,659/DING_HZ,.16]]}},
    before:{samples:{chime:{file:"chime.mp3"}},clicks:{chime:()=>[["chime",.35,1,0]],call:()=>[["chime",.29,.84,0]],ready:()=>[["chime",.15,.9,0],["chime",.15,1.13,.16]]}}
  },
  relay:{
    now:{samples:{relay:{file:"relay.wav"},relayBattery:{file:"relay-battery.wav"}},clicks:{
      relay:single("relay",.6,.03,1),relayBattery:single("relayBattery",.35,.03,1),
      relayGen(rnd){const [g,r]=vary(rnd,.03,1);return [["relay",.42*g,1.08*r,0]];}}},
    before:{samples:{relay:{file:"relay.wav"}},
      clicks:{relay:before("relay",.6,1),relayGen:before("relay",.42,1.08),relayBattery:before("relay",.21,1.25)}}
  }
});
