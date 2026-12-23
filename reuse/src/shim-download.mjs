// SPDX-License-Identifier: GPL-2.0-only
// Stands in for download.mjs of the game: everything lies in this page, nothing is fetched.
import {take} from "./embed.mjs";
export const PRIORITY={code:0,open:1,asked:2,scenery:3,near:4,sharp:5,rest:6},STALL_MS=0;
export class DownloadError extends Error{}
const nameOf=url=>String(url).split("/").pop();
export const readList=async url=>JSON.parse(new TextDecoder().decode(take(nameOf(url))));
export const fetchKept=async url=>take(nameOf(url));
export const fetchBytes=fetchKept,download=fetchKept;
export const openFile=(url,meta)=>({bytes:meta.bytes,received:()=>meta.bytes,whole:async()=>take(nameOf(url)),release(){}});
export const downloads={store:{problem:false},speed:()=>null,distrustLists(){},openFile,readList,fetchKept};
