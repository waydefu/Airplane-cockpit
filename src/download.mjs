// SPDX-License-Identifier: GPL-2.0-only
// All downloads of the site. A connection that stalls or drops is picked up where it stopped, everything shares one line
// ordered by importance, finished parts are kept by store.mjs, and nothing is trusted before size and checksum agree.
import {STALL_MS,IDLE_MS,QUIET_MS,STALL_COUNTS,PAUSES_MS,PRIORITY,MAX_REQUESTS,PIECE,partSize,room,addRange,gaps,heldBytes,split,parseContentRange,isFinalStatus,createMeter} from "./download-logic.mjs";
import {createStore} from "./store.mjs";
export {STALL_MS,PRIORITY};

/**
 * `message` is a sentence for the user. final: trying again cannot help. damaged: the bytes are not the audited ones.
 * stalled: nothing came until the time limit.
 */
export class DownloadError extends Error{
  constructor(message,{final=false,damaged=false,stalled=false}={}){super(message);this.name="DownloadError";this.final=final||damaged;this.damaged=damaged;this.stalled=stalled;}
}
const now=()=>performance.now();
const online=()=>globalThis.navigator?.onLine!==false;
const fileName=url=>new URL(url).pathname.split("/").pop();
const absolute=url=>new URL(url,globalThis.document?.baseURI).href;

export function createDownloads({stallMs=STALL_MS,idleMs=IDLE_MS,quietMs=QUIET_MS,pauses=PAUSES_MS,store=createStore()}={}){
  let arrived=-Infinity; // when the last bytes came, whatever they belong to
  const meter=createMeter(),files=new Map(),troubles=new Set();
  // The small lists, kept as text: a 3D view that is built again needs no connection for them. doubts counts how often a
  // file was not the one its list describes: the site may have been updated, so from then on no older list will do.
  const lists=new Map();let doubts=0;
  const distrust=()=>{doubts++;lists.clear();};

  // ---- the line: strict order, few large requests at a time, many small ones
  // While something the user has asked for is arriving, nothing less important begins beside it: it would take its share of
  // the connection. A request that falls silent no longer counts, so nobody waits for a dead one.
  const waiting=[];let active=0,underWay=0,asked=0;
  function advance(){
    while(waiting.length&&(!active||active<MAX_REQUESTS&&underWay+waiting[0].size<=room(meter.speed(now()))&&(!asked||waiting[0].priority<=PRIORITY.asked))){
      const job=waiting.shift(),mine=job.priority===PRIORITY.asked?1:0;let counted=true;active++;underWay+=job.size;asked+=mine;
      job.start(()=>{if(!counted)return;counted=false;active--;underWay-=job.size;asked-=mine;advance();});
    }
  }
  /** Resolves to a function that must be called when the request is over, or no longer worth waiting for. */
  function enter(size,priority,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted){reject(signal.reason);return;}
      const leave=()=>{waiting.splice(waiting.indexOf(job),1);reject(signal.reason);advance();};
      const job={size,priority,start(done){signal?.removeEventListener("abort",leave);resolve(done);}};
      signal?.addEventListener("abort",leave,{once:true});
      let at=waiting.length;while(at&&waiting[at-1].priority>priority)at--;
      waiting.splice(at,0,job);advance();
    });
  }

  // ---- one request
  /** Hands the response to open(), which may return false to decline it, and then every chunk to take(). idle(), quiet(): nothing came for that long. */
  async function request(url,{signal,headers,cache,idle,quiet=()=>{}},open,take){
    signal?.throwIfAborted();
    const local=new AbortController(),stop=()=>local.abort();let timer=0,idleTimer=0,quietTimer=0,stalled=false;
    const alive=()=>{
      clearTimeout(timer);timer=setTimeout(()=>{stalled=true;stop();},stallMs);
      clearTimeout(idleTimer);idleTimer=setTimeout(idle,idleMs);
      clearTimeout(quietTimer);quietTimer=setTimeout(quiet,quietMs);
    };
    signal?.addEventListener("abort",stop);alive();
    try{
      const response=await fetch(url,{signal:local.signal,headers,cache});
      alive();
      if(response.status===416)distrust(); // the file there is shorter than ours
      if(!response.ok)throw new DownloadError("伺服器回應 "+response.status+"（"+fileName(url)+"）",{final:isFinalStatus(response.status),damaged:response.status===416});
      if(open(response)===false)return;
      const reader=response.body.getReader();
      for(;;){const {done,value}=await reader.read();if(done)break;alive();arrived=now();take(value);}
    }catch(error){
      if(signal?.aborted)throw signal.reason;
      if(stalled)throw new DownloadError("超過 "+Math.round(stallMs/1000)+" 秒沒有收到資料（"+fileName(url)+"）",{stalled:true});
      if(error instanceof DownloadError)throw error;
      throw new DownloadError("網路連線中斷（"+fileName(url)+"）"); // fetch does not say more
    }finally{clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(quietTimer);signal?.removeEventListener("abort",stop);stop();}
  }

  // ---- trying again
  /** A pause that ends early when the connection returns or the page is looked at again. */
  function pause(ms,signal){
    return new Promise((resolve,reject)=>{
      const page=globalThis.document;
      const end=()=>{clearTimeout(timer);globalThis.removeEventListener?.("online",end);page?.removeEventListener("visibilitychange",seen);signal?.removeEventListener("abort",end);
        if(signal?.aborted)reject(signal.reason);else resolve();};
      const seen=()=>{if(!page.hidden)end();};
      const timer=setTimeout(end,ms);
      globalThis.addEventListener?.("online",end);page?.addEventListener("visibilitychange",seen);signal?.addEventListener("abort",end);
    });
  }
  /** Repeats run() after transient failures. Progress starts the count again, and being offline does not count at all. */
  async function persist(run,signal,progress=()=>0){
    const trouble={message:""};
    try{
      for(let failures=0;;){
        const before=progress();
        try{return await run();}
        catch(error){
          if(signal?.aborted||!(error instanceof DownloadError)||error.final)throw error;
          if(progress()>before)failures=0;
          if(online()&&failures>=pauses.length)throw error;
          trouble.message=error.message;troubles.add(trouble);
          await pause(pauses[Math.min(failures,pauses.length-1)],signal);
          if(online())failures+=error.stalled?STALL_COUNTS:1;
        }finally{if(progress()>before)troubles.delete(trouble);}
      }
    }finally{troubles.delete(trouble);}
  }

  // ---- files of known size
  const storedAs=href=>new URL(href).pathname.split("/").slice(-2).join("/");
  /**
   * An audited file that can be fetched in any order: need() for a range, whole() for all of it, checked. The same file
   * object is returned until release(), so a failed or cancelled download goes on where it stopped.
   * url, bytes: required. sha256: without it nothing is stored and only the size is checked. what: name in messages.
   * name: what the browser store calls it, for files whose address changes with every version; the store then finds the old one.
   */
  function openFile(url,{bytes,sha256,what="",name:known}){
    const href=absolute(url),key=href+"#"+(sha256||bytes);
    if(files.has(key))return files.get(key);
    const name=known||storedAs(href),listeners=new Set();
    let data=null,held=[],segments=[],restored=null,stream=null,plain=false,fresh=false,checked=false,copy=0,saving=null;
    const damaged=text=>{distrust();return new DownloadError(what+text+"（"+fileName(href)+"）",{damaged:true});};
    const has=(from,to)=>!gaps(held,from,to).length;
    function take(chunk,at){
      if(at+chunk.length>bytes)throw damaged("大小與已審核版本不符");
      data.set(chunk,at);held=addRange(held,at,at+chunk.length);
      for(const listener of listeners)listener(heldBytes(held,0,bytes));
    }
    async function restore(){
      await saving;
      held=[];data=new Uint8Array(bytes); // one buffer of the final size: a phone never holds the file twice
      for(const part of await store.parts(name,sha256))if(part.from+part.bytes.length<=bytes)take(part.bytes,part.from);
    }
    /** Starts over. What is still under way belongs to the refused copy: it ends itself and nobody waits for it. */
    async function reset(){copy++;held=[];segments=[];stream=null;plain=checked=false;fresh=true;await saving;await store.drop(name,sha256);}

    async function transfer(segment,priority,signal){
      let at=segment.from,kept=at,follow=null;const mine=copy,buffer=data;
      // Long parts are stored piece by piece: a fast start followed by a slow stretch must not lose megabytes on a reload.
      const keep=()=>{
        if(mine!==copy||at<=kept)return;
        const from=kept;kept=at;saving=Promise.all([saving,store.put(name,sha256,from,buffer.slice(from,at))]); // nobody waits for the disk
      };
      await persist(async()=>{
        const done=await enter(segment.to-at,priority,signal);meter.begin(now());
        try{
          const all=at===0&&segment.to===bytes;
          // Ranges bypass the browser's own cache: it would make parallel requests for one address wait for each other.
          // Without our store it is all there is; then it keeps the smaller files, though not the model.
          await request(href,{signal,idle:done,headers:all?{}:{Range:"bytes="+at+"-"+(segment.to-1)},cache:fresh?"reload":store.problem?"default":"no-store"},response=>{
            if(response.status===206){
              const range=parseContentRange(response.headers.get("Content-Range"));
              if(!range||range.total!==bytes)throw damaged("大小與已審核版本不符");
              if(range.from!==at||range.to>segment.to)throw new DownloadError("伺服器送來錯誤的區段（"+fileName(href)+"）");
              return true;
            }
            const length=Number(response.headers.get("Content-Length"));
            if(length&&length!==bytes&&!response.headers.get("Content-Encoding"))throw damaged("大小與已審核版本不符");
            if(!all){ // this server ignores ranges: one plain stream from the start serves everybody
              plain=true;
              if(stream&&stream!==segment){follow=stream;return false;}
              stream=segment;segment.from=0;segment.to=bytes;
            }
            at=kept=0;return true;
          },chunk=>{
            if(mine!==copy)throw new DownloadError("已由新的下載取代",{final:true});
            meter.add(chunk.length,now());take(chunk,at);at+=chunk.length;if(at-kept>=PIECE)keep();});
          if(!follow&&at<segment.to)throw new DownloadError("下載提早結束（"+fileName(href)+"）");
        }finally{meter.end(now());done();}
      },signal,()=>at).finally(keep);
      if(follow)await follow.promise;
    }
    function begin(from,to,priority,signal){
      const segment={from,to,promise:null};
      segments.push(segment);
      segment.promise=transfer(segment,priority,signal).finally(()=>{segments=segments.filter(s=>s!==segment);if(stream===segment)stream=null;});
      segment.promise.catch(()=>{}); // whoever needs the range hears of it below
      return segment;
    }
    /** Resolves when the bytes [from,to) are there. Only what is neither held nor under way is requested. */
    async function need(from,to,{priority=PRIORITY.rest,signal}={}){
      await (restored||=restore());
      const own=new Set();
      for(;;){
        signal?.throwIfAborted();
        if(has(from,to))return;
        const covered=segments.reduce((list,s)=>addRange(list,s.from,s.to),held);
        for(const [a,b] of gaps(covered,from,to)){
          if(plain){if(!stream)own.add(begin(0,bytes,priority,signal));break;}
          // The browser's own cache only keeps what is asked for one after the other, so without a store: no parallel parts.
          for(const [c,d] of split(a,b,store.problem?bytes:partSize(meter.speed(now()))))own.add(begin(c,d,priority,signal));
        }
        const mine=segments.filter(s=>s.to>from&&s.from<to);
        let failed=null,silent;
        // Whichever is first: the requests are over, or they have passed this range on their way to a later end.
        const passed=new Promise(resolve=>{silent=file.listen(()=>{if(has(from,to))resolve();});});
        try{await Promise.race([Promise.all(mine.map(s=>s.promise.catch(error=>{failed||=s;throw error;}))),passed]);}
        catch(error){if(signal?.aborted||own.has(failed))throw error;} // an earlier caller cancelled or ran out of tries: ask again
        finally{silent();}
      }
    }
    /** The complete file. If it is not the audited one, everything is thrown away and fetched once more past all caches. */
    async function whole(options){
      for(let second=false;;second=true){
        try{
          await need(0,bytes,options);
          if(await matches(data,sha256)){checked=true;return data;}
          throw damaged("內容與已審核版本不符");
        }catch(error){
          if(!error.damaged)throw error;
          await reset();if(second)throw error;
        }
      }
    }
    const file={need,whole,bytes,
      get data(){return data;},
      get left(){return bytes-heldBytes(held,0,bytes);},
      /** Counts how often everything was thrown away: what was built from an earlier copy should be built again. */
      get copy(){return copy;},
      /** True when the bytes have been compared with the checksum. */
      get checked(){return checked;},
      /** True when the server ignores ranges, so that the file only comes as one stream from the start. */
      get plain(){return plain;},
      /** Throws everything away, also from the store: for bytes that turn out to be unreadable before they could be checked. */
      reset,
      received:(from=0,to=bytes)=>heldBytes(held,from,to),
      restored:()=>restored||=restore(),
      listen(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
      /** Lets go of the bytes in memory; the browser store keeps them. received() still answers, need() starts from the store. */
      release(){if(segments.length&&!has(0,bytes))return;files.delete(key);data=restored=null;}
    };
    files.set(key,file);return file;
  }
  async function matches(data,sha256){
    if(!sha256||!globalThis.crypto?.subtle)return true; // plain http: only the size can be compared
    return [...new Uint8Array(await crypto.subtle.digest("SHA-256",data))].map(b=>b.toString(16).padStart(2,"0")).join("")===sha256;
  }

  /** A whole audited file as Uint8Array. Throws DownloadError with a sentence for the user; an abort stays an AbortError. */
  async function download(url,{bytes,sha256,signal,what="模型",name,priority=PRIORITY.open,onProgress}){
    const file=openFile(url,{bytes,sha256,what,name}),silent=onProgress?file.listen(onProgress):null;
    try{const data=await file.whole({priority,signal});file.release();return data;}finally{silent?.();}
  }
  /**
   * Small files of unknown size, into and out of the browser's own cache. sha256: checked, and fetched anew once if wrong.
   * others: further addresses of the same file, on other sites. cameFrom(address) is told which one it came from.
   */
  async function fetchBytes(url,{signal,cache,size=32*1024,priority=PRIORITY.code,sha256,others=[],cameFrom=()=>{}}={}){
    const addresses=[url,...others].map(absolute);
    async function get(href,cache,signal,quiet){
      const done=await enter(size,priority,signal),chunks=[];
      try{await request(href,{signal,cache,quiet,idle:done},()=>true,chunk=>chunks.push(chunk));}finally{done();}
      const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());
      if(await matches(bytes,sha256))return bytes;
      if(cache!=="reload")return get(href,"reload",signal,quiet);
      // Elsewhere nothing is new: a pinned version stays as it is, so somebody on the way has answered instead.
      if(others.length)throw new DownloadError("收到的是別的網頁，不是需要的檔案（"+fileName(href)+"）",{final:true});
      throw new DownloadError("內容與已審核版本不符（"+fileName(href)+"）",{damaged:true});
    }
    /** Every address has its turn when one before it fails or falls silent. The first right answer ends the others. */
    const ask=()=>new Promise((resolve,reject)=>{
      const all=new AbortController(),stop=()=>all.abort(signal.reason);let asked=0,open=0,worth=null; // worth: of all failures one after which another try may help
      const end=(how,value)=>{signal?.removeEventListener("abort",stop);how(value);all.abort();};
      function next(){
        if(asked===addresses.length||all.signal.aborted)return;
        const href=addresses[asked++];open++;let turn=()=>{turn=()=>{};next();};
        get(href,cache,all.signal,()=>turn()).then(bytes=>{if(all.signal.aborted)return;cameFrom(href);end(resolve,bytes);},error=>{
          if(signal?.aborted||!(error instanceof DownloadError)){if(!all.signal.aborted||signal?.aborted)end(reject,signal?.aborted?signal.reason:error);return;}
          if(!worth||worth.final)worth=error;
          open--;turn();if(!open)end(reject,worth);
        });
      }
      if(signal?.aborted){reject(signal.reason);return;}
      signal?.addEventListener("abort",stop);next();
    });
    return persist(ask,signal);
  }
  /** The same for a file that a 3D view needs again when it is built once more: it is kept in the browser store as well. */
  async function fetchKept(url,options){
    const {sha256}=options,name=storedAs(absolute(url)),held=(await store.parts(name,sha256)).find(part=>!part.from);
    if(held&&await matches(held.bytes,sha256))return held.bytes;
    const bytes=await fetchBytes(url,options);void store.put(name,sha256,0,bytes); // nobody waits for the disk
    return bytes;
  }
  /** Small JSON lists that name the audited files. Read past the cache once a file has turned out to be another version. */
  async function readList(url,signal){
    const href=absolute(url),before=doubts;
    if(lists.has(href))return JSON.parse(lists.get(href));
    const read=async cache=>{
      const text=new TextDecoder().decode(await fetchBytes(href,{signal,cache,priority:PRIORITY.open})),list=JSON.parse(text);
      if(before===doubts)lists.set(href,text);
      return list;
    };
    try{return await read(before?"reload":"default");}
    catch(error){if(!(error instanceof SyntaxError))throw error;}
    try{return await read("reload");}
    catch(error){if(error instanceof SyntaxError)throw new DownloadError("檔案清單無法讀取（"+fileName(href)+"）",{damaged:true});throw error;}
  }
  return {
    openFile,download,readList,fetchBytes,fetchKept,store,
    /** For whoever notices that lists or files belong to different versions of the site. */
    distrustLists:distrust,
    /** Bytes per second, or null while unknown. */
    speed:()=>meter.speed(now()),
    /** Why some download is waiting to be tried again, or null. Not worth a word while others go on. */
    get trouble(){if(online()&&now()-arrived<3000)return null;for(const t of troubles)return online()?t.message:"沒有網路";return null;}
  };
}
export const downloads=createDownloads();
export const {openFile,download,readList,fetchBytes,fetchKept}=downloads;
