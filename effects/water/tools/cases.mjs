// SPDX-License-Identifier: GPL-2.0-only
const pic=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
export default {
  /** Start page, looking, every control once. */
  async look({p,c,say,shot,small,still,bad}){
    await shot(p,'home');say('home',await small());await p.tap('#goLook');await still();await pic(p);say('ready',await p.evaluate(()=>outside.frame.samples.map(i=>i.kind.id+' '+i.createMs+' ms')));await p.waitForTimeout(3000);await shot(p,'look');say('small targets',await small());
    const yaw=()=>p.evaluate(()=>[outside.frame.head.yaw,outside.frame.head.pitch,outside.frame.head.fov].map(v=>+v.toFixed(1))),s=await c.newCDPSession(p),at=(...a)=>a.map(([x,y],id)=>({x,y,id}));
    const send=(type,pts)=>s.send('Input.dispatchTouchEvent',{type,touchPoints:pts});const a=await yaw();await send('touchStart',at([120,160]));for(const x of [140,160,190])await send('touchMove',at([x,150]));await send('touchEnd',[]);const b=await yaw();await send('touchStart',at([150,150],[200,150]));for(const d of [10,25,40])await send('touchMove',at([150-d,150],[200+d,150]));await send('touchEnd',[]);const d=await yaw();say('drag',a,'->',b,'pinch ->',d);
    if(!(b[0]>a[0]&&b[1]>a[1]&&d[2]<b[2]))bad.push('drag or pinch went the wrong way');
    await p.tap('#next');await p.waitForTimeout(1500);await shot(p,'scene2');say(await p.textContent('#sceneTitle'),await p.textContent('#line'));
    await p.fill('#hours','18.6');await p.fill('#weather','4');await p.waitForTimeout(2500);say(await p.textContent('#hoursText'),await p.textContent('#weatherText'),await p.evaluate(()=>outside.frame.world.cover.toFixed(2)));await shot(p,'sliders');
    for(const o of ['city','sky','weather','all']){await p.evaluate(o=>document.querySelector(`#only [data-v=${o}]`).click(),o);await p.waitForTimeout(500);await pic(p);if(o!=='all')await shot(p,'only-'+o);}
    for(const w of ['old','split','new']){await p.tap(`#way [data-v=${w}]`);await p.waitForTimeout(400);await pic(p);say(w,await p.evaluate(()=>JSON.stringify([outside.frame.tune.out,outside.frame.split,document.querySelector('#cut').hidden])));await shot(p,'way-'+w);}
    await p.tap('#open');await p.waitForTimeout(300);await shot(p,'more');say('more',await small());await p.tap('#clouds [data-v=sky-cheap]');await p.waitForTimeout(300);await still();await pic(p);say('cards',await p.evaluate(()=>outside.frame.samples.map(i=>i.kind.id).join()));await p.tap('#close');
    say('wide',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),'gl',await p.evaluate(()=>outside.frame.gl.getError()));
  },
  /** The scenes of the tour, as large as given, without the controls. */
  async tour({p,say,shot,still}){
    await p.tap('#goLook');await still();await p.addStyleTag({content:'#deck,#head{visibility:hidden}'});
    for(const i of (process.env.SCENES||'0,1,2,3,4,5,6,7').split(',').map(Number)){await p.evaluate(i=>{outside.goto(i);},i);await p.waitForTimeout(Number(process.env.MS)||4000);await pic(p);await shot(p,'tour'+i);say(i);}
  },
  /** The whole automatic test with made-up picture times (a phone of middling strength), so that every level is really created, drawn and freed. */
  async auto({p,say,shot,small,bad,shape}){
    await p.evaluate(()=>{const MS=({ids,level,size,tune})=>(3.5+(ids.length?(level==='high'?24:12.1)-(tune.clouds<1)*2-(tune.out>0)*3-tune.cull*2-(tune.tiny?3:0):0))*(size==='fine'?1.36:1);
      window.paceHook={refresh:1000/120,ms:o=>MS(o),gaps:o=>{const w=MS(o)*o.times,r=1000/120;return Array(130).fill(Math.max(1000/60,Math.ceil(w/r)*r));}};
      window.gone=[];const f=()=>{const o=outside.frame;if(o&&outside.mode==='busy'){const b=o.bytes();gone.push((b.samples.reduce((a,x)=>a+x.texture+x.buffer,0)/1e6)|0);}setTimeout(f,300);};f();});
    await p.tap('#goTest');let was='',t=Date.now(),n=0;
    for(;;){const s=await p.evaluate(()=>({m:outside.mode,now:document.querySelector('#now').textContent}));if(s.m!=='busy')break;if(s.now!==was){was=s.now;say(was);if(++n===6)await shot(p,'busy');if(n===8||n===10){const v=p.viewportSize();await p.setViewportSize({width:v.height,height:v.width});}}if(Date.now()-t>Number(process.env.MOST||200000)){bad.push('not done in time');break;}await p.waitForTimeout(400);}
    say('mode',await p.evaluate(()=>outside.mode));await shot(p,'result');say('small',await small());
    say(await p.textContent('#headline'));say(await p.evaluate(()=>[...document.querySelectorAll('#lines li')].map(l=>l.textContent).join('\n')));const text=await p.inputValue('#text');say('\n'+text+'\n');
    if(!/原 15.6×1｜新 8.6×1/.test(text))bad.push('unexpected result');if(!/轉向 2 次/.test(text))bad.push('turning the phone over is not in the text');if(/沒釋放|繪圖錯誤|中斷/.test(text))bad.push('leak, GL error or stop in the text');
    await p.tap('#copy');await p.waitForTimeout(300);say(await p.textContent('#copied'),'same',await p.evaluate(async()=>(await navigator.clipboard.readText())===document.querySelector('#text').value).catch(e=>e.message));
    await p.evaluate(()=>document.querySelector('#copy').scrollIntoView());await shot(p,'result2');say('wide',await p.evaluate(()=>document.querySelector('#result').scrollWidth-innerWidth),'left',await p.evaluate(()=>{const b=outside.frame.bytes();return JSON.stringify([b.samples.length,b.frame,b.cockpit,localStorage.length,Math.max(...gone)]);}));
  },
  /** Nothing made up: this machine is far too slow, so the test must find that out by itself and end. */
  async real({p,say,bad}){
    await p.tap('#goTest');let was='',t=Date.now();for(;;){const s=await p.evaluate(()=>({m:outside.mode,now:document.querySelector('#now').textContent}));if(s.m!=='busy')break;if(s.now!==was){was=s.now;say(was);}if(Date.now()-t>200000){bad.push('not done in time');break;}await p.waitForTimeout(400);}
    say(await p.textContent('#headline'));say('\n'+await p.inputValue('#text'));if(!/✕/.test(await p.inputValue('#text')))bad.push('wrong verdict');
  },
  /** A slow phone (made-up times). Then leaving the page, losing the context, stopping. */
  async slow({p,say,shot,bad}){
    const done=()=>p.waitForFunction(()=>outside.mode!=='busy',null,{timeout:250000}),out=async n=>{say(n,await p.evaluate(()=>[outside.mode,document.querySelector('#headline').textContent,...[...document.querySelectorAll('#lines li')].map(l=>l.textContent)].join(' | ')));};
    await p.evaluate(()=>{window.paceHook={ms:({ids})=>ids.length?55:9,gaps:({ids})=>Array(60).fill(ids.length?55:1000/60),refresh:1000/60};});await p.tap('#goTest');await done();await out('slow');if(!/還沒達到目標/.test(await p.textContent('#headline')))bad.push('slow phone: wrong words');await shot(p,'slow');
  },
  async trouble({p,say,shot,bad,PAGE}){
    const done=()=>p.waitForFunction(()=>outside.mode!=='busy',null,{timeout:100000}),out=async n=>{say(n,await p.evaluate(()=>[outside.mode,document.querySelector('#headline').textContent,...[...document.querySelectorAll('#lines li')].map(l=>l.textContent)].join(' | ')));};
    await p.evaluate(()=>{window.paceHook={ms:()=>8,gaps:()=>Array(60).fill(1000/60),refresh:1000/60};});await p.tap('#goTest');await p.waitForFunction(()=>/一項一項比/.test(document.querySelector('#now').textContent));
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});await done();await out('hidden');if(!/離開了這一頁/.test(await p.textContent('#lines')))bad.push('hidden page not said');
    await p.evaluate(()=>document.querySelector('#again').click());await p.waitForTimeout(1500);await p.tap('#stop');await done();await out('stopped');if(!/你按了停止/.test(await p.textContent('#lines')))bad.push('stop not said');
    await p.evaluate(()=>document.querySelector('#again').click());await p.waitForFunction(()=>/一項一項比/.test(document.querySelector('#now').textContent));say('kept',await p.evaluate(()=>localStorage.getItem('a320-outside-test')));
    const kept=await p.evaluate(()=>localStorage.getItem('a320-outside-test'));await p.evaluate(()=>outside.frame.gl.getExtension('WEBGL_lose_context').loseContext());await done();await out('lost');await shot(p,'lost');if(!/收走/.test(await p.textContent('#lines')))bad.push('lost context not said');
    await p.evaluate(t=>localStorage.setItem('a320-outside-test',t),kept);await p.reload();await shot(p,'earlier');if(!await p.isVisible('#earlier'))bad.push('record of the broken test not shown');
  }
};
