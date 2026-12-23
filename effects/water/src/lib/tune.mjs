// SPDX-License-Identifier: GPL-2.0-only
// What was changed to make the picture cheaper. Every change can be switched while the page runs; the samples read the live object.
export const OLD=Object.freeze({clouds:1,layer:false,out:0,samples:4,cull:false,mirror:false,veil:false,glass:false,pour:false,tiny:false,water:false});
export const NEW=Object.freeze({clouds:.5,layer:true,out:.75,samples:2,cull:true,mirror:true,veil:true,glass:true,pour:true,tiny:false,water:true});
/** Changes that keep the look, in the order of the plan. Each is one A/B pair: the old picture without and with it. */
export const CHANGES=Object.freeze([
  {id:"clouds",title:"雲算小張",note:"雲圖每邊再減一半",set:{clouds:.5}},
  {id:"layer",title:"雲底下不蓋雲層",note:"在雲底下時，雲直接畫進天空",set:{layer:true}},
  {id:"out",title:"窗外畫 3/4",note:"窗外每邊 0.75、反鋸齒 2 倍，座艙和玻璃不變；折射改讀它",set:{out:.75,samples:2}},
  {id:"cull",title:"只送看得到的",note:"房屋小塊挑選、近處才有車身、停機坪只畫自己那塊",set:{cull:true}},
  {id:"mirror",title:"倒影隔張畫",note:"離地 200 公尺以上不畫倒影",set:{mirror:true}},
  {id:"veil",title:"雨幕算簡單",note:"平滑的部分只在格點上算",set:{veil:true}},
  {id:"glass",title:"玻璃算簡單",note:"玻璃上的座艙倒影先存起來；乾玻璃用短的算法",set:{glass:true}},
  {id:"pour",title:"水痕隔張更新",note:"玻璃上的水每兩張更新一次",set:{pour:true}}
]);
/** Variants of the new picture, to see where to go next if it is still too slow, or what more quality would cost. */
export const FURTHER=Object.freeze([
  {id:"two3",title:"窗外再小（0.67）",set:{out:.67}},
  {id:"half",title:"窗外一半（0.5）",set:{out:.5}},
  {id:"four",title:"窗外反鋸齒 4 倍",set:{samples:4}},
  {id:"crisp",title:"雲清楚一點（0.7）",set:{clouds:.7}}
]);
