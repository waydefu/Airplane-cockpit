// Runs in the page. Everything visible of the interface over the picture.
()=>{
 const deck=document.querySelector("#simulator"),W=innerWidth,H=innerHeight;
 const vis=e=>{if(!e.getClientRects().length)return false;const c=getComputedStyle(e);if(c.visibility==="hidden"||+c.opacity===0)return false;const r=e.getBoundingClientRect();return r.width>1&&r.height>1&&r.right>0&&r.bottom>0&&r.left<W&&r.top<H&&!(c.clipPath!=="none"&&c.clipPath.includes("50%"));};
 const shown=e=>{for(let x=e;x&&x!==deck;x=x.parentElement){if(!vis(x)&&getComputedStyle(x).display!=="contents")return false;}return true;};
 const all=[...deck.querySelectorAll("*")].filter(e=>e.id!=="world"&&!e.closest("svg")&&!e.closest(".guide-mark")&&!e.closest("#departPanel")&&shown(e));
 const paints=e=>{const c=getComputedStyle(e);return c.backgroundImage!=="none"||!/, 0\)$|transparent/.test(c.backgroundColor)||e.tagName==="CANVAS";};
 const clip=e=>{let r=e.getBoundingClientRect(),b={l:r.left,t:r.top,r:r.right,b:r.bottom};for(let p=e.parentElement;p&&p!==deck;p=p.parentElement){if(getComputedStyle(p).overflowY!=="visible"){const q=p.getBoundingClientRect();b={l:Math.max(b.l,q.left),t:Math.max(b.t,q.top),r:Math.min(b.r,q.right),b:Math.min(b.b,q.bottom)};}}return b;};
 const S=4,cols=Math.ceil(W/S),rows=Math.ceil(H/S),grid=new Uint8Array(cols*rows);
 for(const e of all.filter(paints)){const b=clip(e);for(let y=Math.max(0,Math.floor(b.t/S));y<Math.min(rows,b.b/S);y++)for(let x=Math.max(0,Math.floor(b.l/S));x<Math.min(cols,b.r/S);x++)grid[y*cols+x]=1;}
 let n=0,m=0,mt=0;for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const g=grid[y*cols+x];n+=g;const fx=(x+.5)/cols,fy=(y+.5)/rows;if(W>H?fx>1/3&&fx<2/3&&fy>.25&&fy<.7:fy>.2&&fy<.6){mt++;m+=g;}}
 const inside=(e,x,y)=>{const h=document.elementFromPoint(x,y);return !!h&&(h===e||e.contains(h));};
 const press=all.filter(e=>e.matches("button,a[href],input,summary,.taxi-pad,label.switch")&&!(e.matches("label input"))&&!e.closest("[inert]"));
 const targets=[];
 for(const e of press){const b=clip(e),cx=(b.l+b.r)/2,cy=(b.t+b.b)/2;if(b.r-b.l<4||b.b-b.t<4||!inside(e,cx,cy))continue;
  const go=(dx,dy)=>{let k=0;while(k<400&&inside(e,cx+dx*(k+1),cy+dy*(k+1)))k++;return k;};
  targets.push({name:(e.getAttribute("aria-label")||e.textContent||e.id).trim().replace(/\s+/g," ").slice(0,16),w:go(-1,0)+go(1,0)+1,h:go(0,-1)+go(0,1)+1,x:Math.round(b.l),y:Math.round(b.t),panel:!!e.closest("#sidePanel"),hw:!!e.closest(".plate")});}
 const parse=s=>[...s.matchAll(/rgba?\(([^)]+)\)/g)].map(m=>{const [r,g,b,a=1]=m[1].split(/[\s,/]+/).filter(Boolean).map(Number);return {r,g,b,a};});
 const L=({r,g,b})=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
 const cr=(a,b)=>{const [x,y]=[L(a),L(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
 const over=(t,u)=>({r:t.r*t.a+u.r*(1-t.a),g:t.g*t.a+u.g*(1-t.a),b:t.b*t.a+u.b*(1-t.a),a:1});
 const texts=[],WHITE={r:255,g:255,b:255,a:1};
 const walk=document.createTreeWalker(deck,NodeFilter.SHOW_TEXT);
 for(let t;t=walk.nextNode();){const s=t.textContent.trim(),e=t.parentElement;if(!s||!all.includes(e)||e.closest("canvas"))continue;const b=clip(e);if(b.b-b.t<4||b.r-b.l<4)continue;
  const c=getComputedStyle(e);let stack=[],solid=false;for(let p=e;p&&p!==deck&&!solid;p=p.parentElement){const q=getComputedStyle(p),g=q.backgroundImage.includes("url(")?[]:parse(q.backgroundImage),bc=parse(q.backgroundColor)[0];if(g.length){stack.push(g);if(g.every(k=>k.a>.9))solid=true;}if(bc&&bc.a>0){stack.push([bc]);if(bc.a>.9)solid=true;}}
  // the worst: light behind what lets it through
  let under=[solid?null:WHITE];for(const layer of stack.reverse())under=layer.flatMap(k=>under.map(u=>over(k,u||{r:16,g:22,b:28,a:1}))).slice(0,16);
  const fg=parse(c.color)[0];if(!fg||fg.a===0)continue;texts.push({s:s.slice(0,14),px:parseFloat(c.fontSize),bold:+c.fontWeight>=600,cr:Math.min(...under.map(u=>cr(over(fg,u||WHITE),u||WHITE))),hw:!!e.closest(".plate"),bare:!stack.length});}
 const layers=["#sidePanel","#waitList","#departMore",".grip-bar","#partCard"].filter(s=>{const e=deck.querySelector(s);return e&&shown(e);});
 const min=(a,f)=>a.length?a.reduce((p,q)=>f(q)<f(p)?q:p):null,free=targets.filter(t=>!t.hw),smallest=min(free,t=>Math.min(t.w,t.h)),small=min(texts,t=>t.px),dim=min(texts,t=>t.cr);
 return {cover:+(100*n/grid.length).toFixed(1),middle:+(100*m/mt).toFixed(1),count:targets.length,under57:free.filter(t=>Math.min(t.w,t.h)<56.5).length,under44:targets.filter(t=>Math.min(t.w,t.h)<43.5).length,layers,smallest:smallest&&`${smallest.name} ${smallest.w}×${smallest.h}`,font:small&&`${small.px} ${small.s}`,under14:texts.filter(t=>t.px<14&&!t.hw).length,contrast:dim&&`${dim.cr.toFixed(1)} ${dim.s}`,bare:texts.filter(t=>t.bare).map(t=>t.s),primary:targets.filter(t=>{const e=document.elementFromPoint(t.x+t.w/2,t.y+t.h/2)?.closest("button");return e&&(e.matches(".solid,#coachGo")&&!e.closest(".is-here"));}).map(t=>t.name),targets};
}
