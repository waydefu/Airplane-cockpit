// SPDX-License-Identifier: GPL-2.0-only
// A static server that behaves like GitHub Pages (ranges, compression, cache lifetime) and can misbehave on purpose.
// Used by the tests of downloads; also handy by hand: node tests/net-server.mjs 8000
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {fileURLToPath} from "node:url";
const TYPES={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".md":"text/markdown",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".mp3":"audio/mpeg",".wav":"audio/wav",".woff2":"font/woff2",".gz":"application/gzip",".wasm":"application/wasm"};
const ROOT=fileURLToPath(new URL("..",import.meta.url));

/**
 * fault({path, from, count}) is asked for every request; count is the number of earlier ones for that path. It may return
 * a status, "refuse", "stall", {drop:n} to break off after n bytes (until(): not before what it returns is done), {slow:[n,ms]} to send n bytes every ms,
 * {bytes:Buffer} to send something else, or nothing.
 */
export async function startServer({root=ROOT,port=0,fault=()=>null,ranges=true}={}){
  const counts=new Map(),log=[],sockets=new Set();
  const server=http.createServer((request,response)=>{
    const name=decodeURIComponent(new URL(request.url,"http://x").pathname).replace(/\/$/,"/index.html").slice(1),file=path.join(root,name);
    const count=counts.get(name)||0;counts.set(name,count+1);
    const asked=ranges&&/^bytes=(\d+)-(\d*)$/.exec(request.headers.range||""),from=asked?Number(asked[1]):0;
    const entry={path:name,from,sent:0,cache:request.headers["cache-control"]||""};log.push(entry);
    const wrong=server.fault({path:name,from,count});
    if(wrong==="refuse"){request.socket.destroy();return;}
    if(wrong==="stall")return;
    if(typeof wrong==="number"){response.writeHead(wrong).end();return;}
    if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){response.writeHead(404).end();return;}
    let body=wrong?.bytes||fs.readFileSync(file);const total=body.length;
    const headers={"Content-Type":TYPES[path.extname(file)]||"application/octet-stream","Cache-Control":"max-age=600",ETag:'"'+total+"-"+fs.statSync(file).mtimeMs+'"',"Accept-Ranges":ranges?"bytes":"none"};
    if(asked){
      const to=Math.min(total,asked[2]?Number(asked[2])+1:total);
      if(from>=total){response.writeHead(416,{"Content-Range":"bytes */"+total}).end();return;}
      body=body.subarray(from,to);headers["Content-Range"]="bytes "+from+"-"+(to-1)+"/"+total;
    }else if(/\.(html|mjs|js|css|json|md)$/.test(name)&&/gzip/.test(request.headers["accept-encoding"]||"")){body=zlib.gzipSync(body);headers["Content-Encoding"]="gzip";}
    headers["Content-Length"]=body.length;response.writeHead(asked?206:200,headers);
    if(wrong?.drop!==undefined){entry.sent=wrong.drop;response.write(body.subarray(0,wrong.drop),async()=>{await wrong.until?.();setTimeout(()=>request.socket.destroy(),20);});return;}
    if(wrong?.slow){
      const [n,ms]=wrong.slow,timer=setInterval(()=>{const part=body.subarray(entry.sent,entry.sent+n);entry.sent+=part.length;if(part.length)response.write(part);else{clearInterval(timer);response.end();}},ms);
      response.on("close",()=>clearInterval(timer));return;
    }
    entry.sent=body.length;response.end(body);
  });
  server.fault=fault;server.on("connection",s=>{sockets.add(s);s.on("close",()=>sockets.delete(s));});
  await new Promise(resolve=>server.listen(port,"127.0.0.1",resolve));
  return {url:"http://127.0.0.1:"+server.address().port+"/",log,
    /** Replaces the misbehaviour from now on. */
    set fault(f){server.fault=f;counts.clear();},
    close(){for(const s of sockets)s.destroy();return new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log((await startServer({port:Number(process.argv[2])||8000})).url);
