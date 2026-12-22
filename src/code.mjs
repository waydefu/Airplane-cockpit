// SPDX-License-Identifier: GPL-2.0-only
// Fetches program files before they are imported. A browser remembers a failed import for as long as the page lives, so
// nothing is imported until every file has arrived and lies in the browser's cache.
import {fetchBytes} from "./download.mjs";

/** What outside.mjs imports beyond the cockpit; tests/outside.test.mjs compares this list with the source. */
export const OUTSIDE=["outside","outside-material","outside-shadow","aircraft","aircraft-lamps","aircraft-lights","aircraft-logic","aircraft-names","aircraft-parts",
  "ground","ground-cables","ground-crew-logic","ground-layout","ground-lines","ground-path-logic","ground-people","ground-pick","ground-shown-logic","ground-vehicles"].map(name=>name+".mjs");

/** Resolves when all files are in the browser's cache. */
export async function fetchCode(files){
  const abort=new AbortController();
  try{await Promise.all(files.map(file=>fetchBytes(new URL("./"+file,import.meta.url).href,{signal:abort.signal})));}
  catch(error){abort.abort();throw error;}
}
