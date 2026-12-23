// SPDX-License-Identifier: GPL-2.0-only
// Drawing tools shared by all display pages: colours, stroke lettering, lines, boxes, gauges and valves.
// Pages are laid out on a 512 x 512 grid. No three.js, no DOM: testable in node.
// The one table of colours for everything that is shown on glass. They are calmer than pure screen colours, as on photographs
// of the real units; each has one meaning. materials.mjs adds what the glass and the time of day do to them.
export const COLORS=Object.freeze({bg:"#0c0f11",off:"#07090a",well:"#050708",white:"#e4e8e6",green:"#5ad272",cyan:"#66c6de",amber:"#e8a03c",
red:"#ec6250",yellow:"#e8d65a",magenta:"#d77bdb",sky:"#2b6a93",ground:"#70462a",grey:"#434a51",dim:"#98a1a6",
scale:"#c3c9cb",frame:"#6a7279",plate:"#30363b",needle:"#8fe6a0",segment:"#e0ab4a",clock:"#d9d5c6"});
/** Widths on the 512 grid. From frame over scale and letters to needle: the more it matters, the stronger. */
export const LINES=Object.freeze({tick:1.5,frame:1.7,scale:1.9,symbol:2.4,arc:2.6,reference:3.6,needle:4});
/** How much smaller the figures behind the decimal point are; they stand on the same line. */
const DECIMALS=.82,decimalAt=text=>/^\d+\.\d+$/.test(text)?text.indexOf("."):Infinity;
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
const shades=new Map(),shade=(hex,k)=>{
  const key=hex+k;let s=shades.get(key);
  if(!s)shades.set(key,s="#"+[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k)).toString(16).padStart(2,"0")).join(""));
  return s;
};
const strokes=new Map(Object.entries(GLYPHS).map(([k,v])=>[k,v.split("|").map(l=>l.split(" ").map(p=>[+p[0],+p[1]]))]));
export const canWrite=text=>[...text].every(ch=>ch===" "||strokes.has(ch));
const ADVANCE=5.9;
/** Seven segments in a figure 10 wide and 20 high: a top, b and c right, d bottom, e and f left, g middle. */
export const SEGMENTS=Object.freeze({0:"abcdef",1:"bc",2:"abdeg",3:"abcdg",4:"bcfg",5:"acdfg",6:"acdefg",7:"abc",8:"abcdefg",9:"abcdfg"});
const SEGMENT_STEP=14,HALF=.95,NIB=.35,BARS=Object.fromEntries(Object.entries({a:[1,1,9,1],b:[9,1,9,10],c:[9,10,9,19],d:[1,19,9,19],e:[1,10,1,19],f:[1,1,1,10],g:[1,10,9,10]}).map(([name,[x0,y0,x1,y1]])=>{
  const flat=y0===y1,point=(along,across)=>flat?[along,y0+across]:[x0+across,along],from=(flat?x0:y0)+NIB,to=(flat?x1:y1)-NIB;
  return [name,[point(from,0),point(from+HALF,-HALF),point(to-HALF,-HALF),point(to,0),point(to-HALF,HALF),point(from+HALF,HALF)]];
}));
export function textWidth(text,size){
  if(!text.length)return 0;
  const small=Math.max(0,text.length-1-decimalAt(text));
  return ((text.length-small)*ADVANCE+(small*ADVANCE-1.9)*(small?DECIMALS:1))*size/6;
}
/** Lines end square cut or as c.lineCap says; only letters and needles have round ends. */
export function createPen(c,trace){
  const line=(color,width,...pts)=>{
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);
    c.stroke();
  };
  /** Many separate marks [x1,y1,x2,y2] of one kind, drawn in one go. */
  const marks=(color,width,list)=>{
    if(!list.length)return;
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();
    for(const [x1,y1,x2,y2] of list){c.moveTo(x1,y1);c.lineTo(x2,y2);}
    c.stroke();
  };
  // y is the vertical centre of the capitals; align 0 left, .5 centre, 1 right.
  const text=(value,x,y,size,color,align=0,weight=color===COLORS.red?.175:.165)=>{ // red is the darkest colour, so it is the boldest
    value=String(value);trace?.push({text:value,color});
    const point=decimalAt(value),foot=y+size/2,cap=c.lineCap;
    let k=size/6,x0=x-textWidth(value,size)*align;
    c.strokeStyle=color;c.lineWidth=Math.max(1.6,size*weight);c.lineCap="round";c.beginPath();
    for(let i=0;i<value.length;i++){
      const g=strokes.get(value[i]);
      if(g)for(const l of g)for(let j=0;j<l.length;j++){
        const px=x0+l[j][0]*k,py=foot+(l[j][1]-6)*k;
        j?c.lineTo(px+(l.length===2&&l[0]===l[1]?.01:0),py+.01):c.moveTo(px,py);
      }
      x0+=ADVANCE*k;
      if(i===point)k*=DECIMALS;
    }
    c.stroke();c.lineCap=cap;
  };
  /**
   * Figures of seven segments, as in the small windows; the segments that are not lit can just be seen. x: the middle, or
   * the left edge with align 0; y: the middle of the height. A point or a colon stands in the gap between two figures.
   */
  const segments=(value,x,y,height,color,align=.5)=>{
    trace?.push({text:value,color});
    const k=height/20,figures=[...value].filter(ch=>SEGMENTS[ch]).length,gaps=value.length-figures;
    let at=x-(figures*SEGMENT_STEP-4+gaps*3)*k*align;const lit=[],rest=[],dots=[];
    for(const ch of value){
      if(ch==="."||ch===":"){for(const v of ch==="."?[9.2]:[-4,4])dots.push([at-2.2*k,y+v*k]);at+=3*k;continue;}
      for(const [name,bar] of Object.entries(BARS))(SEGMENTS[ch]?.includes(name)?lit:rest).push(bar.map(([u,v])=>[at+u*k,y+(v-10)*k]));
      at+=SEGMENT_STEP*k;
    }
    for(const [list,fill] of [[rest,shade(color,.11)],[lit,color]]){
      c.fillStyle=fill;c.beginPath();
      for(const bar of list){bar.forEach(([u,v],i)=>i?c.lineTo(u,v):c.moveTo(u,v));c.closePath();}
      c.fill();
    }
    for(const [u,v] of dots)c.fillRect(u-.9*k,v-.9*k,1.8*k,1.8*k);
  };
  /** Pointer: round ends, brighter and stronger than all scales. */
  const needle=(x1,y1,x2,y2,width=LINES.needle)=>{const cap=c.lineCap;c.lineCap="round";line(COLORS.needle,width,x1,y1,x2,y2);c.lineCap=cap;};
  /** Fixed yellow mark of one or more lines [x1,y1,x2,y2]. It has a dark rim, to stand out from what moves behind it. */
  const reference=(...marks)=>{for(const m of marks)line(COLORS.well,LINES.reference+2,...m);for(const m of marks)line(COLORS.yellow,LINES.reference,...m);};
  /** Sky and ground: lightest at the horizon (y = 0), a little darker `depth` away from it. */
  const half=(color,x,w,depth)=>{
    const g=c.createLinearGradient(0,0,0,depth);
    if(g){g.addColorStop(0,shade(color,1.07));g.addColorStop(.3,color);g.addColorStop(1,shade(color,.86));}
    c.fillStyle=g||color;c.fillRect(x,Math.min(0,3*depth),w,3*Math.abs(depth)); // no gradient: only in the tests
  };
  const zh=(value,x,y,size,color,align="left")=>{
    trace?.push({text:value,color});
    c.font="600 "+size+"px B612,\"Noto Sans TC\",\"PingFang TC\",\"Microsoft JhengHei\",\"Noto Sans CJK TC\",sans-serif";
    c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;c.fillText(value,x,y);
  };
  const box=(x,y,w,h,color,width=LINES.frame,fill)=>{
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
  return {c,line,marks,text,segments,needle,reference,half,zh,box,poly,arc,clip,mark};
}

/** A framed box with a name and rows of [value, unit, colour]. */
export function valueBox(p, x, y, w, name, rows, nameColor = COLORS.white) {
  p.box(x, y, w, rows.length ? 23 + rows.length * 20 : 22, COLORS.frame, LINES.frame, COLORS.bg);
  p.text(name, x + w / 2, y + 12, name.length > 6 ? 10.5 : 12.5, nameColor, .5);
  rows.forEach(([value, unit, color], i) => {
    p.text(value, x + w * .56, y + 32 + i * 19, 13.5, color || COLORS.green, 1);
    p.text(unit, x + w * .64, y + 32 + i * 19, 10.5, COLORS.cyan);
  });
}

/** Valve: a circle with a bar along the pipe when open, across it when shut. `pipe` is "vertical" or "horizontal". */
export function valve(p, x, y, open, color = COLORS.green, pipe = "vertical", r = 12) {
  p.arc(x, y, r, 0, Math.PI * 2, color, LINES.symbol);
  const alongX = (pipe === "horizontal") === open;
  if (alongX) p.line(color, LINES.arc, x - r, y, x + r, y);
  else p.line(color, LINES.arc, x, y - r, x, y + r);
}

/** Pump: a square with a bar when it runs, a dash when it does not, "LO" when it should but cannot. */
export function pump(p, x, y, mode, size = 24) {
  const color = mode === "run" ? COLORS.green : COLORS.amber;
  p.box(x - size / 2, y - size / 2, size, size, color, LINES.symbol);
  if (mode === "run") p.line(color, 2.8, x, y - size / 2, x, y + size / 2);
  else if (mode === "off") p.line(color, 2.8, x - size / 4, y, x + size / 4, y);
  else p.text("LO", x, y, size * .42, color, .5);
}

/** Round gauge. `value` null draws an amber XX: the value is unknown or not simulated. */
export function gauge(p, x, y, r, value, fraction, redFrom = 1) {
  const from = -Math.PI * 1.12, to = Math.PI * .12, at = f => from + (to - from) * Math.min(1, Math.max(0, f));
  const known = value !== null, color = known ? COLORS.scale : COLORS.amber;
  p.arc(x, y, r, from, at(known ? redFrom : 1), color, LINES.arc);
  if (known && redFrom < 1) p.arc(x, y, r, at(redFrom), to, COLORS.red, 4);
  for (const a of [from, to]) p.line(color, LINES.scale, x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8), x + Math.cos(a) * r, y + Math.sin(a) * r);
  if (known) {
    const a = at(fraction);
    p.needle(x + Math.cos(a) * r * .5, y + Math.sin(a) * r * .5, x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6));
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
