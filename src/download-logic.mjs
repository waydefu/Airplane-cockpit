// SPDX-License-Identifier: GPL-2.0-only
// Rules behind the downloads: order, size of the parts, when to try again, measured speed. No network, no DOM: tested in Node.
export const STALL_MS=30000; // a request that delivers nothing for this long is given up; slow but living ones never are
/** A request that delivers nothing for this long no longer keeps others waiting, and one that stalls counts as several
 *  failures: it has already cost half a minute. A file that never comes is given up after about 100 seconds. */
export const IDLE_MS=8000,STALL_COUNTS=3;
/** When a small file has a second address, that one is asked as well once the first has sent nothing for this long. */
export const QUIET_MS=6000;
export const PAUSES_MS=Object.freeze([1000,2000,4000,8000,15000]); // before each new try; any received byte starts the row again
/**
 * Lower goes first. Everything shares one line, so that on a slow connection the order is real. open: needed to open the
 * cockpit; asked: the user has just asked for it and waits, such as the aircraft from outside; hills: the coarsest
 * ground, small, and without it there is no horizon; scenery: what else can be seen through the windows; near: the apron around the aircraft, which only outside views show; sharp: the large pictures of
 * the cockpit; rest: those of the scenery.
 */
export const PRIORITY=Object.freeze({code:0,open:1,asked:2,hills:3,scenery:4,near:5,sharp:6,rest:7});
/** A finished part survives a reload. Parts take a few seconds each, so little is lost, and fast connections get few requests. */
export const PART_MIN=256*1024,PART_MAX=8*1024*1024,PART_SECONDS=2.5;
/** Longer parts are stored in pieces of this size while they arrive. */
export const PIECE=512*1024;
export const partSize=speed=>Math.round(Math.min(PART_MAX,Math.max(PART_MIN,(speed||0)*PART_SECONDS)));
/** Bytes that may be under way at once: two parts hide the round trip, more would let late things overtake early ones. */
export const room=speed=>2*partSize(speed);
export const MAX_REQUESTS=6; // as many as browsers open to one HTTP/1.1 host: beyond that a request would stall in their queue

// ---- byte ranges: sorted lists of [from,to), never touching each other
export function addRange(list,from,to){
  const out=[];
  for(const [a,b] of list){if(b<from||a>to)out.push([a,b]);else{from=Math.min(from,a);to=Math.max(to,b);}}
  out.push([from,to]);return out.sort((x,y)=>x[0]-y[0]);
}
export function gaps(list,from,to){
  const out=[];
  for(const [a,b] of list){if(b<=from)continue;if(a>=to)break;if(a>from)out.push([from,a]);from=Math.max(from,b);}
  if(from<to)out.push([from,to]);
  return out;
}
export const heldBytes=(list,from,to)=>list.reduce((sum,[a,b])=>sum+Math.max(0,Math.min(b,to)-Math.max(a,from)),0);
export function split(from,to,size){
  const out=[];
  while(to-from>size*1.5){out.push([from,from+size]);from+=size;} // no tiny last part
  if(from<to)out.push([from,to]);
  return out;
}
export function parseContentRange(text){
  const m=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(text||"");
  return m?{from:Number(m[1]),to:Number(m[2])+1,total:Number(m[3])}:null;
}
/** Statuses that a second try cannot change. */
export const isFinalStatus=status=>status>=400&&status<500&&status!==408&&status!==425&&status!==429;

// ---- speed
/** Bytes per second over the last seconds in which a request was under way; pauses between requests do not count. */
export function createMeter({windowMs=10000,least=48*1024}={}){
  let active=0,clock=0,last=0,samples=[];
  const tick=now=>{if(active)clock+=Math.max(0,now-last);last=now;};
  const trim=()=>{while(samples.length&&samples[0].at<clock-windowMs)samples.shift();};
  return {
    begin(now){tick(now);active++;},
    end(now){tick(now);active=Math.max(0,active-1);},
    add(bytes,now){tick(now);samples.push({at:clock,bytes});trim();},
    /** null until there is enough to judge by. */
    speed(now=last){
      tick(now);trim();
      const bytes=samples.reduce((s,x)=>s+x.bytes,0),span=Math.min(windowMs,clock);
      return bytes<least&&span<windowMs?null:bytes/Math.max(.02,span/1000);
    }
  };
}
/**
 * Remaining time for the screen. A raw estimate jumps with every gust; this one follows downwards at once, upwards only
 * when the difference is clear, and is rounded the coarser the longer it takes. A clear drop in speed counts at once.
 */
export function createEstimate(){
  let speed=null,shown=null,last=null;
  return {
    update(left,measured,now){
      if(measured===null||!Number.isFinite(measured))return {speed,seconds:shown};
      const weight=speed===null||last===null||measured<speed/2?1:1-Math.exp(-(now-last)/8000);
      speed=speed===null?measured:speed+(measured-speed)*weight;last=now;
      if(speed<2000)return {speed,seconds:null}; // practically standing still: no honest number
      const raw=left/speed,step=raw>90?30:raw>20?10:5,next=Math.max(step,Math.ceil(raw/step)*step);
      if(shown===null||next<shown||next>shown*1.25+step)shown=next;
      return {speed,seconds:shown};
    },
    reset(){shown=null;last=null;}
  };
}
