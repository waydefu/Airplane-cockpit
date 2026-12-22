// SPDX-License-Identifier: GPL-2.0-only
// All pieces for the random radio exchanges and crew announcements, and who speaks in them. Texts: chatter-radio.mjs,
// chatter-cabin.mjs. scripts/build-chatter.mjs renders public/audio/chatter from the same tables.
import {RADIO_PIECES} from "./chatter-radio.mjs";
import {CABIN_PIECES} from "./chatter-cabin.mjs";

export const MANIFEST_FILE="chatter.json";
export const NOTICE_ZH="無線電對話依新聞報導引述的原句，以合成語音重現，不是原始錄音，也不是目前的通話或航機狀態。機組廣播為本站腳本。";
export const LISTEN_ZH="英文為報導引述的原句，語音為合成，不是原始錄音；中文字幕由本站翻譯。";

const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
/**
 * voice: a key of the build script. sound: how it is heard, see SOUND. The voices do not imitate the people who really
 * spoke. `other` is used where the articles do not know who it was, so nobody is called a pilot without reason.
 */
export const ROLES=freeze({
  atc:{voice:"controller",label:"管制員",sound:"radio"},
  atcF:{voice:"woman",label:"管制員",sound:"radio"},
  pilot:{voice:"crew",label:"機組",sound:"radio"},
  pilot2:{voice:"otherCrew",label:"另一架航機組員",sound:"radio"},
  pilot3:{voice:"woman",label:"另一位飛行員",sound:"radio"},
  father:{voice:"crew",label:"爸爸（飛行員）",sound:"radio"},
  daughter:{voice:"woman",label:"女兒（另一架航機機長）",sound:"radio"},
  staff:{voice:"otherCrew",label:"機場人員",sound:"radio"},
  other:{voice:"woman",label:"頻道上的另一個人",sound:"radio"},
  purser:{voice:"purser",label:"示範・座艙長",sound:"cabin"},
  attendant:{voice:"attendant",label:"示範・空服員",sound:"cabin"},
  captain:{voice:"captain",label:"示範・機長",sound:"flightDeck"},
  firstOfficer:{voice:"firstOfficer",label:"示範・副機長",sound:"flightDeck"}
});
/**
 * What the way to the listener does to a voice: the cabin loudspeakers are heard through the open cockpit door, duller but
 * as loud as the pilots. Measured as mixed, 400 to 2600 Hz: cabin -26 to -28 LUFS, captain -26 to -28, avionics and air -37.
 */
export const SOUND=freeze({radio:null,cabin:{type:"lowpass",frequency:2600,gain:1},flightDeck:{type:"highpass",frequency:90,gain:1}});

export const PIECES=freeze([...RADIO_PIECES,...CABIN_PIECES].map(piece=>({...piece,
  lines:piece.lines.map((line,i)=>({...line,id:piece.id+"-"+(i+1),cues:line.cues.map(([en,zh])=>({en,zh}))}))})));

const NAME=source=>source[0].split("，")[0];
/** The line above the subtitle, visible for the whole piece so that nobody takes it for live traffic. */
export const heading=piece=>[piece.label,"合成語音",piece.kind==="radio"?piece.year+" "+piece.place:"機內廣播"].join("・");
/** Who really vouches for a line: articles that copy one another, or the same agency, count once. */
export const origins=({sources},{quotedIn=[]})=>[...new Set(quotedIn.map(key=>{const from=sources[key][2]||key;return from in sources?NAME(sources[from]):from;}))];
/** Said with the line itself when it has only one origin. */
export const weakness=(piece,line)=>{const from=origins(piece,line);return from.length===1?"證據較弱，僅見於 "+from[0]:"";};
