// SPDX-License-Identifier: GPL-2.0-only
// Reads and writes the plain files of a tar archive. Used for the source archive of the aircraft and by the tests.

/** Map of name to bytes. Folders, links and the marks of macOS are left out. */
export function readTar(tar){
  const files=new Map(),text=(at,n)=>tar.toString("utf8",at,at+n).replace(/\0[^]*$/,"");
  let long=null;
  for(let p=0;p+512<=tar.length&&tar[p];){
    const size=parseInt(text(p+124,12).trim()||"0",8),type=String.fromCharCode(tar[p+156]||48),data=tar.subarray(p+512,p+512+size);
    const name=long??(text(p+345,155)?text(p+345,155)+"/":"")+text(p,100);long=null;
    if(type==="x")long=data.toString("utf8").match(/(?:^|\n)\d+ path=([^\n]*)\n/)?.[1]??null; // only the path matters here
    else if(type==="L")long=data.toString("utf8").replace(/\0.*$/s,"");
    else if(type==="0")files.set(name.replace(/^\.\//,""),data);
    p+=512+Math.ceil(size/512)*512;
  }
  return files;
}
/** Always the same bytes for the same files: sorted, no owner, one date (seconds). */
export function writeTar(files,time){
  const blocks=[];
  for(const [name,data] of [...files].sort(([a],[b])=>a<b?-1:1)){
    if(!/^[\x20-\x7e]{1,100}$/.test(name))throw new Error("Name does not fit: "+name);
    const head=Buffer.alloc(512),octal=(value,at,n)=>head.write(value.toString(8).padStart(n-1,"0"),at);
    head.write(name);octal(0o644,100,8);octal(0,108,8);octal(0,116,8);octal(data.length,124,12);octal(time,136,12);
    head.write("        0",148);head.write("ustar\x0000",257,"latin1");
    head.write(head.reduce((s,b)=>s+b,0).toString(8).padStart(6,"0")+"\0 ",148);
    blocks.push(head,data,Buffer.alloc((512-data.length%512)%512));
  }
  return Buffer.concat([...blocks,Buffer.alloc(1024)]);
}
