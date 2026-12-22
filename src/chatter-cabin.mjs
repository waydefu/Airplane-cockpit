// SPDX-License-Identifier: GPL-2.0-only
// Announcements of the crew, written for this project: Mandarin first, then short English. They fit an aircraft that
// stands at the gate, copy no airline, and say nothing about the present state of this aircraft.
// needs: facts that must be true before the piece may come, see aircraftFacts() in chatter-logic.mjs. Cabin crew are heard
// through the open cockpit door. By the time the engines run it is shut and locked, so their pieces need engineOff.
// The spoken form of the Mandarin lines is in scripts/chatter-speech.mjs.

/** wait: seconds of silence before the line, [least, most]. */
const line=(role,wait,cues)=>({role,wait,cues});
const piece=(about,lines)=>({label:"原創",...about,kind:"cabin",lines});

export const CABIN_PIECES=[
  piece({id:"c-boarding",title:"歡迎登機",theme:"boarding",needs:["doorOpen", "engineOff"],
    description:"登機時的一般廣播。",
    note:"正常廣播，用詞依台灣習慣，不取自任何航空公司。航點與航路許可情境一致。"},[
    line("purser",0,[
      ["Good day and welcome on board. This flight is for Kinmen.","各位貴賓您好，歡迎登機。本班機前往金門。"],
      ["Please put large bags in the overhead bins and small ones under the seat in front.","大件行李請放在上方行李櫃，小件行李請放在前方座椅底下。"],
      ["Thank you.","謝謝您的配合。"]]),
    line("attendant",[.9,1.6],[
      ["Good day and welcome on board.","各位貴賓您好，歡迎登機。"],
      ["This flight is for Kinmen.","本班機前往金門。"],
      ["Large bags overhead, small ones under the seat, please.","大件行李請放上方，小件行李請放座椅底下。"]])
  ]),
  piece({id:"c-destination",title:"再次確認目的地",theme:"boarding",needs:["doorOpen", "engineOff"],
    description:"登機時確認班機與目的地，語氣認真。",
    note:"確認目的地是常見做法，後半句是玩笑。"},[
    line("purser",0,[
      ["We would like to confirm once more: this flight is for Kinmen.","跟您再次確認，本班機前往金門。"],
      ["If you were expecting Penghu, please tell us now.","如果您要去的是澎湖，請現在告訴我們。"],
      ["For the moment, we can all still laugh about it.","現在說，大家都還笑得出來。"]]),
    line("attendant",[.9,1.6],[
      ["This flight is for Kinmen.","本班機前往金門。"],
      ["If you were expecting Penghu, please tell us now, while it is still funny.","如果您要去的是澎湖，請趁現在還好笑的時候告訴我們。"]])
  ]),
  piece({id:"c-powerbank",title:"行動電源今天休息",theme:"safety",needs:["engineOff"],
    description:"行動電源的使用提醒。",
    note:"內容依據台灣自 2026 年 4 月起的規定（機上禁止使用行動電源或為它充電）；後半句是玩笑。規定若有變動，這段要下架重寫。",
    reference:"https://udn.com/news/story/7266/9428049"},[
    line("purser",0,[
      ["Please keep your power bank with you. It must not be used or charged on board.","行動電源請隨身攜帶。在飛機上不能使用，也不能充電。"],
      ["It works hard every day. Today it has the day off.","它平常很辛苦，今天就讓它休息。"]]),
    line("attendant",[.9,1.6],[
      ["Please keep your power bank with you. It must not be used or charged on board. Today, it has the day off.","行動電源請隨身攜帶，機上不能使用，也不能充電。它今天放假。"]])
  ]),
  piece({id:"c-safety",title:"起飛前安全提醒",theme:"safety",needs:["engineOff"],
    description:"安全帶、椅背、緊急出口與禁菸。",
    note:"正常廣播。安全帶、椅背、緊急出口與禁菸依據航空器飛航作業管理規則第 45、107 條，用詞重新撰寫。只提醒起飛前要做的事，不表示本機即將起飛，也不代表安全帶燈號的狀態。",
    reference:"https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=K0090041"},[
    line("purser",0,[
      ["Before departure, please fasten your seat belt, put your seat back upright, and stow your table.","起飛前，請繫好安全帶，豎直椅背，收好餐桌。"],
      ["Please find your nearest emergency exit. It may be behind you.","請看一下離您最近的緊急出口，它可能在您的後方。"],
      ["Smoking is not allowed anywhere on board. That includes the toilets.","全機禁菸，洗手間也一樣。"]]),
    line("attendant",[.9,1.6],[
      ["Before departure, please fasten your seat belt and put your seat back upright.","起飛前，請繫好安全帶，豎直椅背。"],
      ["Your nearest exit may be behind you. No smoking, please.","最近的出口可能在您後方。全機禁菸。"]])
  ]),
  piece({id:"c-captain",title:"機長問候",theme:"captain",needs:["engineOff"],
    description:"機長介紹今天的分工，副機長補充。",
    note:"全部虛構。兩位飛行員輪流負責操作與監控是真實做法。沒有提到飛行時間、天氣或跑道。"},[
    line("captain",0,[
      ["Ladies and gentlemen, this is your captain. Welcome on board.","各位貴賓您好，我是機長，歡迎搭乘。"],
      ["Today the first officer does the flying. I monitor, and I make this announcement.","今天由副機長負責操作，我負責監控，還有這段廣播。"],
      ["We both find this a very good arrangement.","我們兩個都覺得，這樣分工很好。"]]),
    line("firstOfficer",[1.4,2.6],[
      ["Good day from the first officer. I fly, the captain talks.","副機長向各位問好。我負責飛，機長負責講。"],
      ["It works very well.","我們配合得很好。"]])
  ]),
  piece({id:"c-slot",title:"流量管制，稍候片刻",theme:"captain",needs:["engineOff"],
    description:"因流量管制在停機位多等一下，機長說明。",
    note:"正常廣播。流量管制是常見原因；這是示範，不代表目前真有延誤，也不給時間或數字。"},[
    line("captain",0,[
      ["Ladies and gentlemen, this is your captain. Because of air traffic flow control, we will wait here a little longer.","各位貴賓，我是機長。因為流量管制，我們要在這裡多等一下。"],
      ["The crew is ready. The coffee is ready. It is just not our turn.","組員準備好了，咖啡也準備好了，只差輪到我們。"],
      ["Thank you for your patience.","感謝您的耐心等候。"]]),
    line("firstOfficer",[1.2,2],[
      ["We have a short wait because of air traffic flow control.","因為流量管制，我們要稍候片刻。"],
      ["The crew is ready, and so is the coffee.","組員準備好了，咖啡也是。"]])
  ]),
  piece({id:"c-ground-crew",title:"謝謝地勤",theme:"captain",needs:["engineOff"],
    description:"機長向停機坪上的地勤道謝。",
    note:"全部虛構。不代表窗外此刻有地勤作業。"},[
    line("captain",0,[
      ["A word of thanks to our colleagues on the apron.","借這個機會，謝謝停機坪上的地勤同仁。"],
      ["When it is hot, they are outside. When it rains, they are also outside.","出大太陽的時候，他們在外面。下大雨的時候，他們也在外面。"],
      ["We sit inside, and we wave.","我們坐在裡面，負責揮手。"]]),
    line("firstOfficer",[1,1.8],[
      ["Thank you to our ground crew. Sun or rain, they are outside. We wave.","謝謝我們的地勤。晴天雨天，他們都在外面。我們揮手。"]])
  ]),
  piece({id:"c-turtle-plane",title:"海龜飛機等烏龜",theme:"animal",
    description:"2021 年 9 月，日本成田機場的跑道上來了一隻烏龜，等候起飛的班機裡，有一架正好彩繪成海龜。",
    note:"事實：約 30 公分的烏龜使跑道暫停使用，彩繪成海龜的客機也在等候，報導見來源。沒有通話紀錄，所以寫成機長說故事；最後一句是玩笑。",
    label:"真實事件改編",sources:{news:["Aviation Wire（日文），2021-09-25","https://www.aviationwire.jp/archives/235429"]}},[
    line("captain",0,[
      ["A true story while we are here. In 2021, a turtle walked onto a runway at Narita, in Japan.","跟您說一件真事。二〇二一年，日本成田機場的跑道上，來了一隻烏龜。"],
      ["Among the aircraft waiting for it was one painted as a sea turtle.","在等牠的飛機裡，有一架，正好彩繪成海龜。"],
      ["We like to think it waited politely. They are family.","我們猜，它等得很有禮貌。畢竟是親戚。"]]),
    line("firstOfficer",[1.2,2],[
      ["In 2021, a turtle held up flights at Narita. One of the jets waiting was painted as a sea turtle. They are family.","2021 年，一隻烏龜讓成田機場的班機等了一會兒。等候的飛機裡，有一架彩繪成海龜。畢竟是親戚。"]])
  ])
];
