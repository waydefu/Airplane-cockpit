// SPDX-License-Identifier: GPL-2.0-only
// Published dimensions of the A320neo with LEAP-1A engines, and how to measure the model against them.
//
// Only numbers were taken from the documents, no drawing or text. Sources (docs/REFERENCES.zh-TW.md):
//   AC    Airbus, A320 Aircraft Characteristics, Jul 01/26: figure 2-2-0-991-009 sheets 1 and 2 (general dimensions),
//         2-7-0 (doors), 2-12-0-991-055 (LEAP-1A nacelle), 7-2-0 (tyres)
//   TC    EASA type certificate data sheet A.064, issue 63
//   CFM   LEAP-1A fan diameter of 78 in, as CFM and Safran state it
// Everything of the model that is not in this table is a guess (示意).

const INCH=.0254,WIDE=.05,CLOSE=.03; // metres of allowed difference; CLOSE for engines, landing gear and doors
/**
 * [name, what, published metres, source, allowed difference, centimetres by which the upstream model differs]
 * The last number is a record of where the model came from; tests/dimensions.test.mjs measures it again.
 */
export const PUBLISHED=Object.freeze([
  ["length","全長",37.57,"AC 2-2-0, TC",WIDE,4],
  ["span","翼展",35.80,"AC 2-2-0, TC",WIDE,-3],
  ["tailSpan","水平尾翼寬",12.45,"AC 2-2-0, TC",WIDE,20],
  ["bodyWidth","機身寬",3.95,"AC 2-2-0",WIDE,3],
  ["bodyHeight","機身高",4.14,"AC 2-2-0",WIDE,6],
  ["finHeight","垂尾高出機身",5.87,"AC 2-2-0",WIDE,7],
  ["sharkletHeight","鯊鰭小翼高",2.43,"AC 2-2-0",WIDE,-6],
  ["tipFromNose","翼尖最後端距機鼻",23.45,"AC 2-2-0",WIDE,-7],
  ["fairing2","第 2 滑軌整流罩距中心線",4.87,"AC 2-2-0",WIDE,-2],
  ["fairing3","第 3 滑軌整流罩距中心線",8.30,"AC 2-2-0",WIDE,-3],
  ["fairing4","第 4 滑軌整流罩距中心線",11.91,"AC 2-2-0",WIDE,2],
  ["track","主輪距",7.59,"AC 2-2-0",CLOSE,13],
  ["gearWidth","主輪外緣寬",8.95,"AC 2-2-0",CLOSE,8],
  ["wheelbase","軸距",12.64,"AC 2-2-0",CLOSE,-19],
  ["noseGear","鼻輪距機鼻",5.07,"AC 2-2-0",CLOSE,11],
  ["mainTyre","主輪胎直徑 46×17R20",46*INCH,"AC 7-2-0",CLOSE,-8],
  ["noseTyre","鼻輪胎直徑 30×8.8R15",30*INCH,"AC 7-2-0",CLOSE,-1],
  ["engineSide","引擎中心距中心線",5.75,"AC 2-2-0",CLOSE,-12],
  ["engineFront","進氣唇口距機鼻",11.14,"AC 2-2-0",CLOSE,24],
  ["nacelleWidth","短艙寬",2.60,"AC 2-12-0",CLOSE,-3],
  ["nacelleHeight","短艙高",2.52,"AC 2-12-0",CLOSE,3],
  ["primaryNozzle","唇口到主噴口前緣",4.23,"AC 2-12-0",CLOSE,-1],
  ["plug","唇口到尾錐末端",5.44,"AC 2-12-0",CLOSE,-12],
  ["fan","風扇直徑 78 吋",78*INCH,"CFM",CLOSE,-2],
  ["doorFront","前登機門中心距機鼻",5.04,"AC 2-7-0",CLOSE,-1],
  ["doorRear","後登機門中心距機鼻",29.53,"AC 2-7-0",CLOSE,13],
  ["cargoFront","前貨艙門中心距機鼻",8.16,"AC 2-7-0",CLOSE,1],
  ["cargoRear","後貨艙門中心距機鼻",22.69,"AC 2-7-0",CLOSE,-1],
  ["cargoBulk","散裝貨艙門中心距機鼻",26.30,"AC 2-7-0",CLOSE,-2],
  // Not in the list of the first survey, but needed to place the four main tyres and the two of the nose gear.
  ["mainPair","同側兩主輪中心距",.927,"AC 2-2-0",CLOSE,0],
  ["nosePair","兩鼻輪中心距",.50,"AC 2-2-0",CLOSE,0]
].map(([id,name,metres,source,limit,upstream])=>Object.freeze({id,name,metres,source,limit,upstream})));

/**
 * Metres of every dimension above. objects: [{name, faces:[[p,p,p,...]]}], the points in cockpit metres (+x aft, +y up,
 * +z left). Works on the upstream objects and on the finished triangles alike.
 */
export function measure(objects){
  const box=(names,test=()=>true)=>{
    const low=[1e9,1e9,1e9],high=[-1e9,-1e9,-1e9];
    for(const {name,faces} of objects)if(names.test(name))for(const face of faces)for(const p of face)if(test(p))
      for(let k=0;k<3;k++){low[k]=Math.min(low[k],p[k]);high[k]=Math.max(high[k],p[k]);}
    if(low[0]>high[0])throw new Error("Nothing to measure: "+names);
    return {low,high,size:high.map((x,k)=>x-low[k]),middle:high.map((x,k)=>(x+low[k])/2)};
  };
  /** The outline at x, without the thin things that stand out of it: only points for which `test` holds. */
  const slice=(names,x,test)=>{
    const points=[];
    for(const {name,faces} of objects)if(names.test(name))for(const face of faces)face.forEach((p,k)=>{
      const q=face[(k+1)%face.length];
      if((p[0]-x)*(q[0]-x)<0){const f=(x-p[0])/(q[0]-p[0]);points.push([x,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f]);}
    });
    const kept=points.filter(test),range=k=>[Math.min(...kept.map(p=>p[k])),Math.max(...kept.map(p=>p[k]))];
    return {y:range(1),z:range(2)};
  };
  const nose=box(/^(Fuselage|Radome)$/).low[0],aft=(names,test)=>box(names,test).middle[0]-nose;
  const body=slice(/^Fuselage$/,6,()=>true),fin=box(/^(Fuselage|Rudder)$/).high[1];
  const left=box(/^MLGWheelsL$/),right=box(/^MLGWheelsR$/),front=box(/^NLGWheels$/);
  // The two tyres of a leg lie on either side of its middle.
  const pair=(names,all)=>box(names,p=>p[2]>all.middle[2]+.02).middle[2]-box(names,p=>p[2]<all.middle[2]-.02).middle[2];
  const lip=box(/^IntakeLEAPL$/),axis=[lip.middle[1],lip.middle[2]],nacelle=/^(EngineLEAP|Reverser.DoorLEAP|IntakeLEAP)L?$|^FanCowl1[LR]$/;
  const widest=[1.2,1.4,1.6].map(x=>lip.low[0]+x),reach=(k,other,near)=>widest.map(x=>{
    const s=slice(nacelle,x,p=>p[2]>0&&Math.abs(p[other]-axis[other-1])<near)[k];return s[1]-s[0];
  });
  const fairing=n=>box(new RegExp("^FairingL"+n+"$")).middle[2],tip=box(/^Sharklet$/,p=>p[2]>0);
  return {
    length:box(/^(Fuselage|Rudder|Exhaust.*)$/).high[0]-nose,span:box(/^(Wings|Sharklet)$/).size[2],tailSpan:box(/^(Hstabs|Elevator.)$/).size[2],
    bodyWidth:body.z[1]-body.z[0],bodyHeight:body.y[1]-body.y[0],finHeight:fin-body.y[1],
    sharkletHeight:tip.size[1],tipFromNose:tip.high[0]-nose,fairing2:fairing(1),fairing3:fairing(2),fairing4:fairing(3),
    track:left.middle[2]-right.middle[2],gearWidth:left.high[2]-right.low[2],wheelbase:left.middle[0]-front.middle[0],noseGear:front.middle[0]-nose,
    mainTyre:left.size[0],noseTyre:front.size[0],engineSide:axis[1],engineFront:lip.low[0]-nose,
    // Beside the strakes and the pylon, where the cowl is widest and highest.
    nacelleWidth:Math.max(...reach("z",1,.3)),nacelleHeight:Math.max(...reach("y",2,.35)),
    primaryNozzle:box(/^Exhaust2LEAPL$/).low[0]-lip.low[0],plug:box(/^Exhaust3LEAPL$/).high[0]-lip.low[0],fan:box(/^FanLEAPL$/).size[1],
    doorFront:aft(/^DoorL1$/),doorRear:aft(/^DoorL4$/),cargoFront:aft(/^Cargo1$/),cargoRear:aft(/^Cargo2$/),cargoBulk:aft(/^Cargo3$/),
    mainPair:pair(/^MLGWheelsL$/,left),nosePair:pair(/^NLGWheels$/,front)
  };
}
/** Throws unless every dimension lies within its limit. */
export function checkDimensions(measured){
  const wrong=PUBLISHED.filter(d=>!(Math.abs(measured[d.id]-d.metres)<=d.limit));
  if(wrong.length)throw new Error("Not as published: "+wrong.map(d=>d.id+" "+measured[d.id].toFixed(3)+" instead of "+d.metres.toFixed(3)).join(", "));
}
