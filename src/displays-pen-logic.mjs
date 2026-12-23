// SPDX-License-Identifier: GPL-2.0-only
// Drawing tools shared by all display pages: colours, stroke lettering, lines, boxes, gauges and valves.
// Pages are laid out on a 512 x 512 grid. No three.js, no DOM: testable in node.
export const COLORS=Object.freeze({bg:"#05080b",off:"#030405",white:"#f2f4f5",green:"#25e645",cyan:"#22d3f5",amber:"#ff9a1f",
red:"#ff2f2f",yellow:"#ffee2e",grey:"#4a545e",dim:"#7d8a94",magenta:"#ff6bea",sky:"#1b7fd0",ground:"#80461c",dark:"#141a1f"});
// ---- Stroke lettering: original single-line glyphs on a 4 x 6 grid ("xy" pairs), so the displays
// look the same on every device and stay sharp at any canvas size.
const GLYPHS={
"0":"10 30 41 45 36 16 05 01 10","1":"11 20 26","2":"01 10 30 41 42 06 46","3":"01 10 30 41 42 33 44 45 36 16 05|13 33",
"4":"36 30 04 44","5":"40 00 02 32 43 45 36 16 05","6":"40 20 02 05 16 36 45 43 32 02","7":"00 40 16",
"8":"13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33","9":"44 13 02 01 10 30 41 44 26 06",
A:"06 20 46|14 34",B:"03 33 44 45 36 06 00 30 41 42 33",C:"41 30 10 01 05 16 36 45",D:"00 20 42 44 26 06 00",E:"40 00 06 46|03 33",
F:"40 00 06|03 33",G:"41 30 10 01 05 16 36 45 43 23",H:"00 06|40 46|03 43",I:"20 26",J:"40 45 36 16 05 04",K:"00 06|40 03 46",
L:"00 06 46",M:"06 00 23 40 46",N:"06 00 46 40",O:"10 30 41 45 36 16 05 01 10",P:"06 00 30 41 42 33 03",Q:"10 30 41 45 36 16 05 01 10|24 46",
R:"06 00 30 41 42 33 03|23 46",S:"41 30 10 01 02 13 33 44 45 36 16 05",T:"00 40|20 26",U:"00 05 16 36 45 40",V:"00 26 40",
W:"00 16 22 36 40",X:"00 46|40 06",Y:"00 23 40|23 26",Z:"00 40 06 46",
"-":"03 43","+":"03 43|21 25","/":"06 40",".":"26 26",":":"22 22|25 25","<":"30 03 36",">":"10 43 16","(":"30 21 25 36",")":"10 21 25 16",
"%":"06 40|00 10 11 01 00|35 45 46 36 35","°":"10 20 31 22 12 01 10","=":"02 42|04 44","·":"23 23"};
const strokes=new Map(Object.entries(GLYPHS).map(([k,v])=>[k,v.split("|").map(l=>l.split(" ").map(p=>[+p[0],+p[1]]))]));
export const canWrite=text=>[...text].every(ch=>ch===" "||strokes.has(ch));
const ADVANCE=5.9;
export const textWidth=(text,size)=>text.length?(text.length*ADVANCE-1.9)*size/6:0;
export function createPen(c,trace){
  const line=(color,width,...pts)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);
    c.stroke();
  };
  // y is the vertical centre of the capitals; align 0 left, .5 centre, 1 right.
  const text=(value,x,y,size,color,align=0,weight=.145)=>{
    value=String(value);trace?.push({text:value,color});
    const k=size/6,x0=x-textWidth(value,size)*align,y0=y-size/2;
    c.strokeStyle=color;c.lineWidth=Math.max(1.5,size*weight);c.beginPath();
    for(let i=0;i<value.length;i++){
      const g=strokes.get(value[i]);
      if(g)for(const l of g)for(let j=0;j<l.length;j++){
        const px=x0+(i*ADVANCE+l[j][0])*k,py=y0+l[j][1]*k;
        j?c.lineTo(px+(l.length===2&&l[0]===l[1]?.01:0),py+.01):c.moveTo(px,py);
      }
    }
    c.stroke();
  };
  const zh=(value,x,y,size,color,align="left")=>{
    trace?.push({text:value,color});
    c.font="600 "+size+"px \"Noto Sans TC\",\"PingFang TC\",\"Microsoft JhengHei\",\"Noto Sans CJK TC\",sans-serif";
    c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;c.fillText(value,x,y);
  };
  const box=(x,y,w,h,color,width=2,fill)=>{
    if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
    if(width){c.strokeStyle=color;c.lineWidth=width;c.strokeRect(x,y,w,h);}
  };
  const poly=(pts,fill,stroke,width=2)=>{
    c.beginPath();for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);c.closePath();
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  };
  const arc=(x,y,r,a,b,color,width=2)=>{c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(x,y,r,a,b);c.stroke();};
  const clip=(x,y,w,h,draw)=>{c.save();c.beginPath();c.rect(x,y,w,h);c.clip();draw();c.restore();};
  const mark=(x=256,align=.5)=>text("DEMO · NOT FOR FLIGHT",x,501,8.5,COLORS.dim,align,.14);
  return {c,line,text,zh,box,poly,arc,clip,mark};
}

/** A framed box with a name and rows of [value, unit, colour]. */
export function valueBox(p, x, y, w, name, rows, nameColor = COLORS.white) {
  p.box(x, y, w, 20 + rows.length * 20, COLORS.grey, 2, COLORS.bg);
  p.text(name, x + w / 2, y + 12, name.length > 6 ? 11 : 12.5, nameColor, .5);
  rows.forEach(([value, unit, color], i) => {
    p.text(value, x + w * .56, y + 32 + i * 19, 13.5, color || COLORS.green, 1);
    p.text(unit, x + w * .64, y + 32 + i * 19, 10.5, COLORS.cyan);
  });
}

/** Valve: a circle with a bar along the pipe when open, across it when shut. `pipe` is "vertical" or "horizontal". */
export function valve(p, x, y, open, color = COLORS.green, pipe = "vertical", r = 12) {
  p.arc(x, y, r, 0, Math.PI * 2, color, 2.6);
  const alongX = (pipe === "horizontal") === open;
  if (alongX) p.line(color, 2.6, x - r, y, x + r, y);
  else p.line(color, 2.6, x, y - r, x, y + r);
}

/** Pump: a square with a bar when it runs, a dash when it does not, "LO" when it should but cannot. */
export function pump(p, x, y, mode, size = 24) {
  const color = mode === "run" ? COLORS.green : COLORS.amber;
  p.box(x - size / 2, y - size / 2, size, size, color, 2.6);
  if (mode === "run") p.line(color, 2.8, x, y - size / 2, x, y + size / 2);
  else if (mode === "off") p.line(color, 2.8, x - size / 4, y, x + size / 4, y);
  else p.text("LO", x, y, size * .42, color, .5);
}

/** Round gauge. `value` null draws an amber XX: the value is unknown or not simulated. */
export function gauge(p, x, y, r, value, fraction, redFrom = 1) {
  const from = -Math.PI * 1.12, to = Math.PI * .12, at = f => from + (to - from) * Math.min(1, Math.max(0, f));
  const known = value !== null, color = known ? COLORS.white : COLORS.amber;
  p.arc(x, y, r, from, at(known ? redFrom : 1), color, 2.6);
  if (known && redFrom < 1) p.arc(x, y, r, at(redFrom), to, COLORS.red, 4);
  for (const a of [from, to]) p.line(color, 2.6, x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8), x + Math.cos(a) * r, y + Math.sin(a) * r);
  if (known) {
    const a = at(fraction);
    p.line(COLORS.green, 4, x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .5, x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
  }
  p.text(known ? value : "XX", x, y + (known ? r * .72 : 4), r > 40 ? 17 : 15, known ? COLORS.green : COLORS.amber, .5);
}

/**
 * Pages describe what they show as `fields`: [name, read(state)] pairs. The same list decides whether a repaint
 * is needed and supplies the values for painting, so a page can never show something it does not watch.
 * `read` must not allocate: it runs for every frame.
 */
export const perEngine = (name, read) => [[name + "1", s => read(s, 0)], [name + "2", s => read(s, 1)]];
export const readFields = (fields, s) => Object.fromEntries(fields.map(([name, read]) => [name, read(s)]));
