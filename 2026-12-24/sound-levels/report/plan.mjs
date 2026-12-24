// The proposed rule against the present mix. node plan.mjs <src> <weights.json> x
const {parts,states,views,lufs,loudness,speechLevel,VOICE,VOL}=await import("./levels.mjs");
const db=v=>20*Math.log10(v),IDLE=72.5,rule=L=>L<=90?-25+.4*(L-IDLE):-18+.15*(L-90);
const real={cold:[45,65,66,66,60,57,64],ext:[62,65,66,66,60,57,64],apu:[62.5,76,75,80,86,86,78],packs:[71,76,75,80,86,86,78],start35:[65],idle:[72.5,90,89,99,91,87,90],idleL1:[80]};
const f=(v,d=1)=>(v>=0?"+":"")+v.toFixed(d),now0=lufs(states.idle,"inside");
console.log("idle now",now0.toFixed(1));
const APU={apu:2.2};
for(const [k,row] of Object.entries(real))row.forEach((L,i)=>{
  const v=views[i],s=states[k],now=lufs(s,v),target=rule(L),level=i?APU:{},re=lufs(s,v,{level}),trim=target-re,up=lufs(s,v,{level,aspect:393/851}),ph=lufs(s,v,{level,phone:true})+trim,nowPh=lufs(s,v,{phone:true});
  const bg=target-db(VOL.master),duck=speechLevel(bg,VOICE+db(VOL.atc)),margin=VOICE+db(VOL.atc)-(bg+db(duck));
  const ear=L-20,def=rule(ear);
  console.log([k.padEnd(8),v.padEnd(13),"real",L,"d",f(L-IDLE),"| now",now.toFixed(1),"d",f(now-now0),"| target",target.toFixed(1),"d",f(target+25),"| change",f(target-now),"| apu x2.2:",re.toFixed(1),"trim",f(trim),"upright",f(target-up),"| phone now",nowPh.toFixed(1),"then",ph.toFixed(1),"| speech",f(margin),"duck",db(duck).toFixed(1),i?"| defenders "+ear+" -> "+def.toFixed(1):""].join(" "));
});
for(const [n,L] of Object.entries({"taxi":73,"takeoff":78.5,"climb":74.5,"cruise":73.5,"descent":74,"approach":75,"landing":77,"reverse":80.5,"start before light-off":65,"growl":70,"window open":87,"cabin parked":64,"cabin take-off":78.4,"cabin cruise":78.7,"cabin approach":76,"take-off 30 m neo side":104,"take-off 30 m ceo side":110.5,"take-off beside engine":112,"approach 61 m neo":90.3})){const t=rule(L),bg=t+1.94,duck=speechLevel(bg,VOICE+db(VOL.atc));console.log(n.padEnd(24),L,"d",f(L-IDLE),"target",t.toFixed(1),"speech",f(VOICE+db(VOL.atc)-bg-db(duck)));}
console.log("1:1 with 99 at -16.6: idle",(-16.6-26.5).toFixed(1),"cold",(-16.6-54).toFixed(1));
console.log("voice at the default sliders",(VOICE+db(VOL.atc)+db(VOL.master)).toFixed(1));
for(const base of [64,68,72.5])console.log("if idle were",base,": front 89 ->",(-25+Math.min(.4*(89-base),.4*(90-base))).toFixed(1),"cold",(-25+.4*(45-base)).toFixed(1));
// 30 minutes: 25 inside, 5 at the engine
console.log("30 min",(10*Math.log10((25*10**-2.5+5*10**-1.665)/30)).toFixed(1),"half",(10*Math.log10((10**-2.5+10**-1.665)/2)).toFixed(1));
