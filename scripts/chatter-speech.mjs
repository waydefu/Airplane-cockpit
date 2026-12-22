// SPDX-License-Identifier: GPL-2.0-only
// How the lines of src/chatter-*.mjs are spoken, for scripts/build-chatter.mjs. One entry per cue; a line that is missing
// here is spoken as its English subtitle reads. The spoken form adds and drops no word: tests/chatter.test.mjs compares.

// English: numbers written out (flight numbers in pairs, the usual way in the United States), and between [[ ]] the
// sounds of words that the synthesiser reads wrongly. No exclamation mark after such a word: it would be read aloud.
const ENGLISH={
  "r-turtles-1":["American ten oh nine, there's a report of a turtle on the runway.",
    "Do you want to have it removed first?"],
  "r-turtles-3":["Be advised, thirty feet into the takeoff roll, left side of the centerline, there's another turtle."],
  "r-turtles-5":["Uh, well, he [[ wˈʌz ]] there."],
  "r-cat-3":["That is a new one.",
    "Have a good day. [[ mjˈaʊ ]]."],
  "r-pops-3":["About to depart one right, safe travels."],
  "r-pops-4":["Buh bye."],
  "r-pops-5":["That's your daughter?"],
  "r-pops-7":["Yeah, Commute Air forty-nine seventy-seven."],
  "r-panthers-3":["Delta eighty-nine forty-eight, against my better judgment, when ready, descend."],
  "r-pelican-1":["Twenty-one seventy-nine, sir.",
    "You're not going to believe this, but we are unable, because of a pelican sitting here on the taxiway.",
    "He's not moving."],
  "r-jetpack-1":["Tower, American nineteen ninety-seven, we just passed a guy in a jetpack."],
  "r-jetpack-2":["American nineteen ninety-seven, okay, thank you.",
    "Were they off to your left or right side?"],
  "r-jetpack-3":["Off the left side, maybe three hundred yards or so, about our altitude."],
  "r-jetpack-4":["Only in L.A."],
  "r-jetpack-6":["We've gotten no reports since the one, and that about four minutes ago."],
  "r-gator-1":["There's a, probably six foot gator, sitting on the taxiway."],
  "r-gator-4":["Affirmative, we have the alligator,",
    "and we're going to relocate it outside, the [[ ˌeɪˌoʊˈeɪ ]]."],
  "r-ufo-1":["Was anybody above us, that passed us like thirty seconds ago?"],
  "r-ufo-3":["Okay.",
    "Something did."],
  "r-ufo-6":["Yeah, something just passed over us.",
    "at least two, three thousand feet above us."],
  "r-ufo-8":["[[ dˈaʊtfəl ]]."],
  "r-baltimore-1":["Blue Streak fifty-four thirty-two, getting a T A, but no tag on it."],
  "r-baltimore-2":["Oh, yeah. No, sir. There is just a V F R that you passed, but he's at two thousand three hundred feet indicated.",
    "There's nobody around you at all."],
  "r-baltimore-4":["I mean, we have had alien sightings out there, so."],
  "r-ironman-1":["Connie three sixty-three, possible jet pack man in sight, at position Gate."],
  "r-ironman-4":["Sky West thirty-six twenty-six, use caution.",
    "The jet man is back, let me know if you see him."],
  "r-ironman-5":["Sky West thirty-six twenty-six, did you see the U F O?"],
  "r-ironman-6":["We were looking, but we did not see [[ ˈaɪɚn ]] Man."],
  "r-newdad-3":["Alright, we'll slow down here a little bit, let them go around.",
    "We heard, uh, labor. Piedmont fifty-eight twenty-seven. Congratulations!"],
  "c-boarding-2":["Good day and welcome on board.",
    "This flight is for [[ kˈɪnmˈɛn ]].",
    "Large bags overhead, small ones under the seat, please."],
  "c-destination-2":["This flight is for [[ kˈɪnmˈɛn ]].",
    "If you were expecting [[ pˈʌŋ hˈuː ]], please tell us now, while it is still funny."],
  "c-turtle-plane-2":["In twenty twenty-one, a turtle held up flights at [[ nəɹˈiːtə ]]. One of the jets waiting was painted as a sea turtle. They are family."]
};
// Mandarin: pinyin with the tone as it is spoken, 5 for the neutral tone; one syllable per character.
export const MANDARIN={
  "c-boarding-1":["ge4 wei4 gui4 bin1 nin2 hao3 , huan1 ying2 deng1 ji1 . ben3 ban1 ji1 qian2 wang3 jin1 men2 .",
    "da4 jian4 xing2 li5 qing3 fang4 zai4 shang4 fang1 xing2 li5 gui4 , xiao3 jian4 xing2 li5 qing3 fang4 zai4 qian2 fang1 zuo4 yi2 di3 xia4 .",
    "xie4 xie5 nin2 de5 pei4 he2 ."],
  "c-destination-1":["gen1 nin2 zai4 ci4 que4 ren4 , ben3 ban1 ji1 qian2 wang3 jin1 men2 .",
    "ru2 guo3 nin2 yao4 qu4 de5 shi4 peng2 hu2 , qing3 xian4 zai4 gao4 su4 wo3 men5 .",
    "xian4 zai4 shuo1 , da4 jia1 dou1 hai2 xiao4 de5 chu1 lai2 ."],
  "c-powerbank-1":["xing2 dong4 dian4 yuan2 qing3 sui2 shen1 xi1 dai4 . zai4 fei1 ji1 shang4 bu4 neng2 shi3 yong4 , ye3 bu4 neng2 chong1 dian4 .",
    "ta1 ping2 chang2 hen3 xin1 ku3 , jin1 tian1 jiu4 rang4 ta1 xiu1 xi2 ."],
  "c-safety-1":["qi3 fei1 qian2 , qing3 ji4 hao3 an1 quan2 dai4 , shu4 zhi2 yi3 bei4 , shou1 hao3 can1 zhuo1 .",
    "qing3 kan4 yi2 xia4 li2 nin2 zui4 jin4 de5 jin3 ji2 chu1 kou3 , ta1 ke3 neng2 zai4 nin2 de5 hou4 fang1 .",
    "quan2 ji1 jin4 yan1 , xi2 shou3 jian1 ye3 yi2 yang4 ."],
  "c-captain-1":["ge4 wei4 gui4 bin1 nin2 hao3 , wo3 shi4 ji1 zhang3 , huan1 ying2 da1 cheng2 .",
    "jin1 tian1 you2 fu4 ji1 zhang3 fu4 ze2 cao1 zuo4 , wo3 fu4 ze2 jian1 kong4 , hai2 you3 zhe4 duan4 guang3 bo4 .",
    "wo3 men5 liang3 ge5 dou1 jue2 de5 , zhe4 yang4 fen1 gong1 hen2 hao3 ."],
  "c-slot-1":["ge4 wei4 gui4 bin1 , wo3 shi4 ji1 zhang3 . yin1 wei4 liu2 liang4 guan3 zhi4 , wo3 men5 yao4 zai4 zhe4 li3 duo1 deng3 yi2 xia4 .",
    "zu3 yuan2 zhun3 bei4 hao3 le5 , ka1 fei1 ye2 zhun3 bei4 hao3 le5 , zhi3 cha1 lun2 dao4 wo3 men5 .",
    "gan3 xie4 nin2 de5 nai4 xin1 deng3 hou4 ."],
  "c-ground-crew-1":["jie4 zhe4 ge5 ji1 hui4 , xie4 xie5 ting2 ji1 ping2 shang4 de5 di4 qin2 tong2 ren2 .",
    "chu1 da4 tai4 yang2 de5 shi2 hou4 , ta1 men5 zai4 wai4 mian4 . xia4 da4 yu3 de5 shi2 hou4 , ta1 men5 ye3 zai4 wai4 mian4 .",
    "wo3 men5 zuo4 zai4 li3 mian4 , fu4 ze2 hui1 shou3 ."],
  "c-turtle-plane-1":["gen1 nin2 shuo1 yi2 jian4 zhen1 shi4 . er4 ling2 er4 yi1 nian2 , ri4 ben3 cheng2 tian2 ji1 chang3 de5 pao3 dao4 shang4 , lai2 le5 yi4 zhi1 wu1 gui1 .",
    "zai4 deng3 ta1 de5 fei1 ji1 li3 , you3 yi2 jia4 , zheng4 hao3 cai3 hui4 cheng2 hai3 gui1 .",
    "wo3 men5 cai1 , ta1 deng3 de5 hen2 you2 li3 mao4 . bi4 jing4 shi4 qin1 qi1 ."]
};
/** What the synthesiser gets for each cue of a line, and which of the two kinds it is. */
export const spoken=line=>MANDARIN[line.id]?{mandarin:true,parts:MANDARIN[line.id]}
  :{mandarin:false,parts:ENGLISH[line.id]||line.cues.map(c=>c.en.replaceAll("（略）","").trim())};
