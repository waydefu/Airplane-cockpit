// SPDX-License-Identifier: GPL-2.0-only
// node tools/build.mjs [out.html]: the page as one file. Imports must stand on one line at its start, exports name one thing each.
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
const ROOT=path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))),'src'),out=process.argv[2]||path.join(ROOT,'../rain-test.html'),entry=process.argv[3]||'rain-app.mjs',page=process.argv[4]||'rain.html',read=f=>fs.readFileSync(f,'utf8'),done=new Map(),busy=new Set(),order=[];
function visit(file){
  if(done.has(file))return done.get(file);if(busy.has(file))throw Error('circular import '+file);busy.add(file);let s=read(file);const names=[],id='m'+(done.size+busy.size)+'_'+path.basename(file).replace(/\W/g,'_');
  s=s.replace(/^import\s+(.+?)\s+from\s+["'](\.[^"']+)["'];?/gm,(_,what,from)=>{const m=visit(path.resolve(path.dirname(file),from));return what[0]==='{'?`const ${what.replace(/\sas\s/g,':')}=${m};`:`const ${what}=${m}.default;`;});
  s=s.replace(/^export default /gm,()=>{names.push('default:__d');return 'const __d=';}).replace(/^export (async function|function|const|class) (\{[^}]+\}|\w+)/gm,(_,k,n)=>{names.push(...n.replace(/[{}\s]/g,'').split(',').map(x=>x.split(':').pop()));return k+' '+n;});
  if(/^(import|export)\b/m.test(s))throw Error(file+': an import or export the builder does not understand');
  order.push(`const ${id}=(()=>{\n${s}\nreturn {${names.join(',')}};})();`);busy.delete(file);done.set(file,id);return id;
}
visit(path.join(ROOT,entry));const js=order.join('\n').replace(/<\/script/gi,'<\\/script'),licence=read('REPO/LICENSE').replace(/&/g,'&amp;').replace(/</g,'&lt;');
const html=read(path.join(ROOT,page)).replace('<!-- SPDX',()=>'<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src blob: data:;connect-src \'none\';form-action \'none\';base-uri \'none\'">\n<!-- SPDX').replace('@@LICENSE@@',()=>licence).replace(/<script type="module"[^>]*><\/script>/,()=>`<script>"use strict";(()=>{\n${js}\n})();</script>`);
if(/<script[^>]+src=|<link/i.test(html))throw Error('something would be requested');fs.writeFileSync(out,html);console.log(out,(html.length/1024).toFixed(0)+' KB, gzip '+(zlib.gzipSync(html,{level:9}).length/1024).toFixed(0)+' KB');
