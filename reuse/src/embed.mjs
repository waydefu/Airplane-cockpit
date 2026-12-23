// SPDX-License-Identifier: GPL-2.0-only
// The big files stand in the page as text, 5 characters for 4 bytes (base 85, no quote, backslash, ampersand or <).
export const ALPHABET="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?~`_()[]{}@%$#";
let codes=null;
export function decode85(text,length){
  if(!codes){codes=new Uint8Array(128);for(let i=0;i<85;i++)codes[ALPHABET.charCodeAt(i)]=i;}
  const n=Math.ceil(length/4),out=new Uint8Array(n*4),v=new DataView(out.buffer);
  for(let i=0,at=0;i<n;i++,at+=5)v.setUint32(i*4,((((codes[text.charCodeAt(at)]*85+codes[text.charCodeAt(at+1)])*85+codes[text.charCodeAt(at+2)])*85+codes[text.charCodeAt(at+3)])*85+codes[text.charCodeAt(at+4)])>>>0);
  return out.subarray(0,length);
}
/** Takes the file out of the page; it can be had once, so that the text does not stay in memory. */
export function take(name){
  const e=document.getElementById("file:"+name);if(!e)throw new Error("這個檔案不完整，少了 "+name);
  const text=e.textContent;e.remove();return decode85(text,Number(e.dataset.bytes));
}
