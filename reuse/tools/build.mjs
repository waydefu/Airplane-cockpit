// SPDX-License-Identifier: GPL-2.0-only
// node tools/build.mjs [entry] [out]: the page as one file. Reads the game's own modules and assets, never writes there.
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';import {build} from 'esbuild';
import {ALPHABET} from '../src/embed.mjs';
const H=path.dirname(path.dirname(fileURLToPath(import.meta.url))),S=path.dirname(H),GAME=process.env.GAME||S+'/lanes/integrate4',THREE=S+'/tools/node_modules/three';
const entry=path.resolve(process.argv[2]||H+'/src/app.mjs'),out=path.resolve(process.argv[3]||H+'/reuse-test.html'),read=f=>fs.readFileSync(f);
const one=(text,from,to)=>{if(!text.includes(from))throw Error('not found: '+from);return text.replace(from,()=>to);};
const plugin={name:'page',setup(b){
  b.onResolve({filter:/^three$/},()=>({path:THREE+'/build/three.module.js'}));
  b.onResolve({filter:/^three\/addons\//},a=>({path:THREE+'/examples/jsm/'+a.path.slice(13)}));
  b.onResolve({filter:/^@game\//},a=>({path:GAME+'/src/'+a.path.slice(6)}));
  b.onResolve({filter:/(^|\/)download\.mjs$/},()=>({path:H+'/src/shim-download.mjs'}));
  b.onLoad({filter:/lanes\/.*\/src\/materials\.mjs$/},a=>({contents:one(read(a.path).toString(),'try{made=await detailInWorker();}','try{throw 0;}'),loader:'js'})); // no worker: its module is not a file here
  // The decoder runs in the page itself: a worker made from a file opened by a chat app is not allowed everywhere.
  b.onLoad({filter:/KTX2Loader\.js$/},()=>{let s=read(THREE+'/examples/jsm/loaders/KTX2Loader.js').toString();
    s=one(s,'KTX2Loader.BasisWorker = function () {','KTX2Loader.BasisWorker = function (self, BASIS, _EngineFormat, _EngineType, _TranscoderFormat, _BasisFormat) {');
    s=one(s,'	init() {\n\n		if ( ! this.transcoderPending ) {',`	init() {
		if ( ! this.transcoderPending ) {
			const heard=[],waiting=new Map();let id=0;
			const self={addEventListener:(_,f)=>heard.push(f),postMessage:m=>{waiting.get(m.id)?.({data:m});waiting.delete(m.id);}};
			KTX2Loader.BasisWorker(self,BASIS,KTX2Loader.EngineFormat,KTX2Loader.EngineType,KTX2Loader.TranscoderFormat,KTX2Loader.BasisFormat);
			const send=data=>heard.forEach(f=>f({data}));let turn=Promise.resolve();
			this.workerPool={setWorkerLimit(){},dispose(){},postMessage:m=>turn=turn.then(()=>new Promise(r=>setTimeout(r))).then(()=>new Promise(r=>{waiting.set(++id,r);send({...m,id});}))};
			send({type:'init',config:this.workerConfig,transcoderBinary:this.wasm});
			return this.transcoderPending=Promise.resolve();
		}
		if ( ! this.transcoderPending ) {`);
    return {contents:'import BASIS from "basis";\n'+s,loader:'js',resolveDir:THREE+'/examples/jsm/loaders'};});
  b.onResolve({filter:/^basis$/},()=>({path:'basis',namespace:'basis'}));
  b.onLoad({filter:/.*/,namespace:'basis'},()=>({contents:'const process=undefined,require=undefined,__dirname="";\n'+read(THREE+'/examples/jsm/libs/basis/basis_transcoder.js').toString().replace(/if\s*\(typeof exports[\s\S]*$/,'')+'\nexport default BASIS;',loader:'js'}));
}};
const made=await build({entryPoints:[entry],bundle:true,minify:!process.env.PLAIN,format:'iife',target:'es2022',write:false,plugins:[plugin],legalComments:'none',logLevel:'warning',define:{'import.meta.url':'"https://none.invalid/src/x.mjs"','import.meta.resolve':'String'}});
const js=made.outputFiles[0].text.replace(/<\/script/gi,'<\\/script').replace(/<!--/g,'<\\!--');
function encode85(b){const pad=Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]),parts=[];for(let i=0;i<pad.length;i+=4){let n=pad.readUInt32BE(i),s='';for(let k=0;k<5;k++){s=ALPHABET[n%85]+s;n=Math.floor(n/85);}parts.push(s);}return parts.join('');}
const A=GAME+'/public/assets/a320/',files={'cockpit.opt.glb':read(A+'cockpit.opt.glb'),'cockpit.opt.json':read(A+'cockpit.opt.json'),'cockpit.surface.bin.gz':read(A+'cockpit.surface.bin.gz'),'cockpit.surface.json':read(A+'cockpit.surface.json'),'surface-detail.bin.gz':read(A+'surface-detail.bin.gz'),'surface-detail.json':read(A+'surface-detail.json'),'basis_transcoder.wasm':read(THREE+'/examples/jsm/libs/basis/basis_transcoder.wasm')};
const data=Object.entries(files).map(([n,b])=>`<script type="text/plain" id="file:${n}" data-bytes="${b.length}">${encode85(b)}</script>`).join('\n');
const licence=read(GAME+'/LICENSE').toString().replace(/&/g,'&amp;').replace(/</g,'&lt;'),mit=read(THREE+'/LICENSE').toString().replace(/</g,'&lt;');
const page=fs.existsSync(entry.replace(/\.mjs$/,'.html'))?entry.replace(/\.mjs$/,'.html'):H+'/src/index.html';
const html=read(page).toString().replace('<!-- CSP -->',()=>'<meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\' \'unsafe-eval\';style-src \'unsafe-inline\';img-src blob: data:;connect-src \'none\';form-action \'none\';base-uri \'none\'">').replace('@@LICENSE@@',()=>licence).replace('@@MIT@@',()=>mit).replace('<!-- DATA -->',()=>data).replace('<!-- CODE -->',()=>`<script>${js}</script>`);
if(/<script[^>]+src=|<link/i.test(html.slice(0,5000)))throw Error('something would be requested');fs.writeFileSync(out,html);
console.log(out,(html.length/1e6).toFixed(2)+' MB; code',(js.length/1e3).toFixed(0)+' KB');
