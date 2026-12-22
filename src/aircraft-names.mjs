// SPDX-License-Identifier: GPL-2.0-only
// Names and explanations for the parts that do not move, shown when someone taps them. Movable parts carry theirs in
// aircraft-parts.mjs. Pure, no three.js.

const side=p=>p.z>=0?"左":"右",engine=p=>p.z>=0?"1 號":"2 號";
/** Regions of the large skin pieces: the first test that matches a point wins. Metres, see aircraft-parts.mjs. */
const FUSELAGE=[
  [p=>p.x<-.95,"雷達罩","機鼻的複合材料外罩，後面是氣象雷達天線，雷達波可以穿過。"],
  [p=>p.x>34.2,"APU 排氣口","輔助動力單元在機尾裡，廢氣從尾錐末端排出。"],
  [p=>p.x>26&&p.y>2.35,"垂直安定面","讓機頭保持對準前進方向，後緣是方向舵。"],
  [p=>p.x>31&&p.y<1.2&&Math.abs(p.z)<1.4,"機尾 APU 艙","裡面是輔助動力單元，在地面供電並提供引氣。"],
  [p=>p.x>9.3&&p.x<19.6&&p.y<-1.35,"機腹整流罩","罩住中央翼盒、空調組件和主起落架艙，讓氣流順暢。"],
  [p=>p.x>11.3&&p.x<13.3&&p.y>-.35&&p.y<1.15,"翼上緊急出口","撤離時由此走到機翼上，再沿紅色箭頭從後緣滑下。"],
  [p=>p.y>1.6,"機身上部","上方的小鰭片是通訊天線，紅燈是防撞燈。"],
  [()=>true,"機身","鋁合金加壓機身，客艙在上層，貨艙在下層。"]
];
const WING=[
  [p=>Math.abs(p.z)<2.6,"翼根","機翼由這裡接到機身下的中央翼盒，油箱也在翼盒裡。"],
  [()=>true,"機翼","翼面就是整體油箱的外壁。上表面黑線以內才是可以踩踏的範圍。"]
];
const region=(list,p,prefix="")=>{const [,name,text]=list.find(([test])=>test(p));return {name:prefix+name,text};};

/** Objects of the upstream model by the beginning of their name; the first match wins. */
const OBJECTS=[
  [/^Wings/,p=>region(WING,p,side(p))],
  [/^Fuselage/,p=>region(FUSELAGE,p)],
  [/^CabinWindows/,()=>["客艙窗","三層壓克力板，中層的小孔平衡壓力並減少起霧。"]],
  [/^Windsheild/,()=>["駕駛艙風擋","六片多層玻璃，通電加熱防止結冰和起霧。"]],
  [/^Sharklet/,p=>[side(p)+"鯊鰭小翼","減少翼尖渦流，節省燃油。左側是紅色航行燈，右側是綠色。"]],
  [/^Hstabs/,p=>[side(p)+"水平安定面","可調整角度來配平俯仰，後緣是升降舵。"]],
  [/^AOASensor/,()=>["攻角感測器","隨氣流轉動的小葉片，量測機身與氣流的夾角，靠近時要小心，飛行時會加熱。"]],
  [/^Antenna/,()=>["天線","供無線電通話和導航使用。"]],
  [/^AvionicsVentDoor/,()=>["電子艙通風口","讓電子設備的冷卻空氣進出機身。"]],
  [/^OutflowValve/,()=>["排氣活門","客艙壓力由它控制，在地面時全開。"]],
  [/^RatDoor/,()=>["衝壓空氣渦輪艙門","失去全部主要電力時，小螺旋槳會從這裡放出，驅動藍液壓系統。"]],
  [/^Intake/,p=>[engine(p)+"引擎進氣道","地面運轉時會把人和物品吸入，慢車時前方約 3 公尺內都是危險區。"]],
  [/^Exhaust/,p=>[engine(p)+"引擎噴口","熱燃氣由中間噴出，外圈是風扇送出的冷空氣。慢車時後方數十公尺仍有危險。"]],
  [/^Pylon/,p=>[engine(p)+"引擎吊架","把引擎掛在機翼下，燃油、引氣和電線也從裡面通過。"]],
  [/^Reverser/,p=>[engine(p)+"反推力裝置整流罩","落地後向後滑開，把風扇氣流導向前方幫助減速。這裡只能檢視。"]],
  [/^GuideVanes/,p=>[engine(p)+"引擎導流葉片","固定不動，把風扇送出的旋轉氣流導直，再由外圈噴口排出。"]],
  [/^EngineLEAP/,p=>[engine(p)+"引擎短艙","CFM LEAP-1A 渦輪扇引擎，外罩可以打開檢修。"]],
  [/^MLGWheels/,p=>[side(p)+"主輪","每側兩個輪胎，輪內是碳纖維煞車。停機時會放輪擋。"]],
  [/^NLGWheels/,()=>["鼻輪","兩個小輪胎，可以轉向，推車時由拖桿或抱輪車帶動。"]],
  [/^NLG.*Door|^MLG.*Door/,()=>["起落架艙門","收起起落架時關上，讓機腹保持平順。"]],
  [/^NLG/,()=>["前起落架","可轉向的減震支柱，上面裝有滑行燈和起飛燈。"]],
  [/^MLGCables/,p=>[side(p)+"主起落架煞車管線","把液壓送到每個輪子的煞車。"]],
  [/^MLG|^SideStay/,p=>[side(p)+"主起落架","油氣式減震支柱承受大部分機重，向內收進機腹。"]],
  [/^SpoilerActuator/,p=>[side(p)+"擾流板致動器","用液壓把擾流板向上推起。"]],
  [/^CargoDoorActuators/,()=>["貨艙門致動器","黃液壓系統的壓力由此推開貨艙門。"]],
  [/^Static-Elements/,p=>Math.abs(p.z)>2.6?[side(p)+"翼內部結構","擾流板或襟翼打開後才看得到的部分。"]:["機身內部結構","艙門或艙蓋打開後才看得到的部分。"]]
];
/** Name and text for a point {x,y,z} on a fixed object of the model. */
export function nameOfFixed(object,point){
  const found=OBJECTS.find(([test])=>test.test(object));
  if(!found)return {name:"機體",text:"機身結構的一部分。"};
  const r=found[1](point);
  return Array.isArray(r)?{name:r[0],text:r[1]}:r;
}
