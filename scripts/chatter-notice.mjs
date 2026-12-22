#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Writes public/audio/chatter/NOTICE.txt from src/chatter-scripts.mjs, so that every quotation keeps its source.
//   node scripts/chatter-notice.mjs     (build-chatter.mjs does it too)
import {writeFileSync} from "node:fs";
import {PIECES} from "../src/chatter-scripts.mjs";

const OFFICE={"us-federal":"controllers: expected to be staff of the FAA, a US federal agency (not checked for each airport)",canada:"controllers: NAV CANADA, not US federal staff"};
const about=p=>[`${p.id}  ${p.title}  ${p.date}, ${p.placeEn}（${p.place}）`,
  ...Object.values(p.sources).map(([name,url])=>`  ${name}\n    ${url}`),
  "  "+OFFICE[p.controllers],"  刪節 cuts: "+p.cuts,...(p.weak?["  證據較弱 weak proof: "+p.weak]:[])].join("\n");
const radio=PIECES.filter(p=>p.kind==="radio"),retold=PIECES.filter(p=>p.kind==="cabin"&&p.sources);

export const notice=()=>`隨機對話與機組廣播：來源與授權 / Random radio exchanges and crew announcements: sources and licences

無線電對話：英文為新聞報導引述的真實通話原句，節錄並標明刪節，出處逐段列於下方。語音為合成，不是原始錄音，也沒有
使用任何錄音、影片或他人的字幕。中文字幕為本站翻譯。這些引句不屬於本專案的 GPL 授權範圍，本專案不主張任何權利。
與松山機場、各航空公司、各管制單位及 FAA 無關，也未經其認可。沒有人拿原始錄音逐句比對過；合成的音檔只以語音辨識與
量測檢查，尚沒有人實際聽過。
Radio pieces: short quotations of real radio traffic as printed in the press, excerpted, cuts marked, sources listed
below. The speech is synthetic. No recording, video or third-party subtitle was used. The Chinese subtitles are our own
translation. The quoted words are not covered by this project's GPL licence and no rights in them are claimed. Not
connected with or endorsed by Songshan Airport, any airline, any control unit or the FAA. The words were not compared with
the original recordings; our clips were checked by speech recognition and measurement only, nobody has listened to them.

機組廣播：本專案自行撰寫，GPL-2.0-only。「海龜飛機等烏龜」只有事件是真的。
Crew announcements: written for this project, GPL-2.0-only. In the story of the sea turtle aircraft only the event is real.

想要求移除某一段，請到專案的問題頁 / To ask for the removal of a piece: https://github.com/waydefu/Airplane-cockpit/issues

Texts: src/chatter-radio.mjs, src/chatter-cabin.mjs; spoken forms: scripts/chatter-speech.mjs; renderer:
scripts/build-chatter.mjs. Everything except the quoted words is GPL-2.0-only, as the rest of this project.

Speech was synthesised with Piper (piper-tts 1.9.2, GPL-3.0-or-later, https://pypi.org/project/piper-tts/), radio colour,
noise and squelch with ffmpeg. Both were only used as tools; none of their code and none of the voice models is distributed.
The voices do not imitate the people who spoke.

Voices, from https://huggingface.co/rhasspy/piper-voices (revision 97f2183611472245675bc257b5849a85ad0e853e).
Dataset licences as stated in each MODEL_CARD, read on 2026-12-22:

  role                                  voice             dataset                                      licence        training
  controller                            john (medium)     https://librivox.org                         public domain  fine-tuned from kristin
  controller, pilots, others (woman)    kristin (medium)  https://librivox.org                         public domain  from scratch
  crew                                  mike (medium)     https://github.com/OHF-Voice/voice-datasets  CC0            fine-tuned from rdh (CC0)
  other crew, airport, first officer    joe (medium)      https://github.com/OHF-Voice/voice-datasets  CC0            fine-tuned from rdh (CC0)
  cabin crew in English                 cori (high)       https://librivox.org                         public domain  from scratch
  purser and captain in Mandarin        chaowen (medium)  https://github.com/OHF-Voice/voice-datasets  CC0            fine-tuned, see below

chaowen was fine-tuned from a voice trained on the Hi-Fi Multi-Speaker English TTS Dataset (Hi-Fi TTS) by Evelina Bakhturina,
Vitaly Lavrukhin, Boris Ginsburg and Yang Zhang, NVIDIA, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/),
https://www.openslr.org/109/ . Changes: used as training data; the clips here are new synthetic speech, not recordings of it.
chaowen 的基礎語音以上述 CC BY 4.0 資料集訓練，依授權在此署名。它帶有中國大陸口音；台灣班機也會以台語、客語廣播，這裡沒有。

Sources of the radio pieces:

${radio.map(about).join("\n\n")}

Source of the announcement that retells an event:

${retold.map(p=>`${p.id}  ${p.title}\n`+Object.values(p.sources).map(([name,url])=>`  ${name}\n    ${url}`).join("\n")).join("\n\n")}

Checksums and measured durations are in chatter.json.
`;
export const writeNotice=()=>writeFileSync(new URL("../public/audio/chatter/NOTICE.txt",import.meta.url),notice());
if(process.argv[1]?.endsWith("chatter-notice.mjs"))writeNotice();
