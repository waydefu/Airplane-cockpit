// SPDX-License-Identifier: GPL-2.0-only
// Real exchanges between controllers and crews that became known through the news. The English is quoted: only words that
// the named articles print as spoken, nothing added, cuts marked （略）. No rights in the quoted words are claimed; the
// translation and all other text are ours. Names of private persons are left out on purpose.
//
// Adding one: every line needs an article that prints it, a line in scripts/chatter-speech.mjs if it holds numbers or
// letters, and its sound from scripts/build-chatter.mjs. tests/chatter.test.mjs checks the rest.

// Seconds from the end of the previous transmission to the reply. The sources of these ranges: docs/REFERENCES.zh-TW.md.
const QUICK=[.6,1.4]; // short readback or chat
const PLAIN=[1.2,2.6]; // simple answer
const THINK=[2.4,4.4]; // looks something up, or is puzzled
const CUT=[1.6,2.6]; // stands for time that was left out
/**
 * sources: [name and date, address, origin]. origin only when the article takes its words from somebody else: the key of
 * that article, or a name. Articles with the same origin prove a line only once, see weakness() in chatter-scripts.mjs.
 * quotedIn: keys of the articles that print this line; pauseSource: the article that describes the pause before it.
 */
const line=(role,wait,quotedIn,cues,pauseSource)=>({role,wait,cut:wait===CUT,quotedIn:quotedIn.split(" "),pauseSource,cues});
const piece=(about,lines)=>({...about,kind:"radio",label:"真實通話重現",year:Number(about.date.slice(0,4)),lines});

export const RADIO_PIECES=[
  piece({id:"r-kennedy",title:"生了沒？",theme:"baby",date:"2026-04-04",place:"紐約甘迺迪機場",placeEn:"New York JFK",controllers:"us-federal",
    description:"一架從牙買加飛來的客機降落時，機上有位旅客生產。到了地面，管制員關心了一下，順便建議名字。",
    note:"母子平安，航空公司表示沒有宣告緊急狀況。寶寶後來是否真的叫這個名字，沒有查到。",
    cuts:"這段地面通話完整。先前進場時的通話沒有收錄。",
    sources:{wing:["View from the Wing，2026-04","https://viewfromthewing.com/baby-born-as-flight-lands-at-jfk-air-traffic-control-says-name-the-baby-kennedy/"],
      upworthy:["Upworthy，2026-04","https://www.upworthy.com/pn-baby-born-jfk-air-traffic-control-kennedy-name/"],
      vice:["VICE，2026-04","https://www.vice.com/en/article/a-passenger-gave-birth-just-before-landing-at-jfk-and-the-audio-fully-delivers/"],
      global:["Global News，2026-04","https://globalnews.ca/news/11766433/pregnant-passenger-gives-birth-in-flight-jfk/"]}},[
    line("atc",0,"wing upworthy",[["Caribbean five, ground.","Caribbean 5，這裡是地面管制。"]]),
    line("pilot",QUICK,"wing upworthy",[["Yes sir, go ahead.","是，請說。"]]),
    line("atc",PLAIN,"wing upworthy vice global",[["Is it out yet?","生出來了沒？"]]),
    line("pilot",PLAIN,"wing upworthy vice global",[["Yes, sir.","對，生了。"]]),
    line("atc",PLAIN,"wing upworthy vice",[["All right. Tell her she's got to name it Kennedy.","好。跟她說，名字一定要取甘迺迪。"]]),
    line("pilot",[1.4,2.4],"wing upworthy vice global",[["Ahh, Kennedy. Will do.","啊，甘迺迪。一定轉達。"]]),
    line("atc",QUICK,"wing upworthy",[["All right. Have a good day.","好，祝您愉快。"]])
  ]),
  piece({id:"r-turtles",title:"牠剛才還在",theme:"animal",date:"2011-06-29",place:"紐約甘迺迪機場",placeEn:"New York JFK",controllers:"us-federal",
    description:"大約 150 隻龜爬上跑道和滑行道，要找地方產卵。塔台和幾架飛機在頻道上互相通報。",
    note:"龜由工作人員移到海灘。最後一句是誰說的，報導只寫「身分不明的人」。",
    cuts:"兩處刪節：塔台通報與起飛之間，以及最後兩句之前。最後兩句來自另一篇報導，先後順序是推定的。",
    weak:"第 2、6、7 句只有 CBS New York 一個出處，第 2 句報導只寫「一位飛行員」，依上下文當成同一架飛機。第 3 到 5 句的兩個出處是同一篇 AP 稿。NBC New York 把「跑道上還有一隻」寫成塔台告知機組的話，這裡採用 AP 的版本。",
    sources:{cbs:["CBS News／AP，2011-06-29","https://www.cbsnews.com/news/turtles-on-runway-cause-delays-at-jfk-airport/","美聯社（AP）"],
      cbsny:["CBS New York，2011-06-29","https://www.cbsnews.com/newyork/news/jfk-turtles-explain-runway-crawl-on-twitter/"],
      nbcny:["NBC New York，2011-06-29","https://www.nbcnewyork.com/news/local/turtles-jfk-airport-delays-runway/1900949/"],
      spokesman:["The Spokesman-Review／AP，2011-06-29","https://www.spokesman.com/stories/2011/jun/29/nyc-airport-invaded-turtles/","美聯社（AP）"]}},[
    line("atc",0,"cbsny nbcny",[["American 1009, there's a report of a turtle on the runway.","American 1009，有人回報跑道上有一隻烏龜。"],["Do you want to have it removed first?","要不要先把牠移走？"]]),
    line("pilot",PLAIN,"cbsny",[["Sure.","好啊。"]]),
    line("pilot",CUT,"cbs spokesman",[["Be advised, 30 feet into the takeoff roll, left side of the centerline, there's another turtle.","通知一下，起飛滑行大約 30 呎的地方，中心線左邊，還有一隻烏龜。"]]),
    line("atc",PLAIN,"cbs spokesman",[["There's another one on the runway?","跑道上還有一隻？"]]),
    line("pilot",[1.6,2.8],"cbs spokesman",[["Uh, well, he was there.","呃，牠剛才還在。"]]),
    line("pilot2",CUT,"cbsny",[["We've got a couple of turtles storming the access road here off our right.","我們右邊有幾隻烏龜，正在攻占聯絡道路。"]]),
    line("other",PLAIN,"cbsny",[["Do we really use the word storming about a turtle?","講烏龜，真的能用「攻占」這個詞嗎？"]])
  ]),
  piece({id:"r-cat",title:"客艙裡有狀況",theme:"animal",date:"2026-11-20",place:"波士頓羅根機場",placeEn:"Boston Logan",controllers:"us-federal",
    description:"一架準備起飛的客機，忽然要求先停一下。",
    note:"貓跑出提籠，抓回去之後飛機照常出發，準時抵達。",
    cuts:"一處刪節：等待的那幾分鐘，管制員的指示沒有原文。",
    weak:"最後一句各家聽寫略有不同：CNN「Have a good day」，Fox 與 Ynet「And have a good day」，The Mary Sue「You have a good day」。採用 CNN 版本；Boston 25 只證實「That is a new one」。",
    sources:{cnn:["CNN／KCTV5，2026-11-22","https://www.kctv5.com/2026/11/22/cat-escapes-kennel-delta-flight-right-before-takeoff-we-got-situation/"],
      fox:["Fox News，2026-11","https://www.foxnews.com/travel/worst-nightmare-delta-flight-comes-sudden-halt-due-cabin-disruption"],
      ynet:["Ynet，2026-11","https://www.ynetnews.com/travel/article/byfrt1x1mg"],
      marysue:["The Mary Sue，2026-11","https://www.themarysue.com/delta-pilot-asks-bostons-tower-to-hold-the-plane-over-a-situation-in-the-cabin-then-the-controller-signs-off-with-you-have-a-good-day-meow/"],
      boston25:["Boston 25 News，2026-11","https://www.boston25news.com/news/local/not-your-typical-carry-on-loose-cat-causes-commotion-flight-leaving-logan-airport/4YIYQ7VQMVFF7BQZXXGXMM4IWQ/"]}},[
    line("pilot",0,"cnn fox ynet",[["We got a situation in the cabin.","我們客艙裡有點狀況。"],["We need to hold somewhere for a minute.","得找個地方停一下。"]]),
    line("pilot",CUT,"cnn fox ynet marysue",[["Thanks for accommodating.","謝謝你們通融。"],["We had a cat loose in the cabin.","剛才有隻貓在客艙裡跑出來了。"]]),
    line("atc",THINK,"cnn ynet marysue fox boston25",[["That is a new one.","這個我倒是第一次聽到。"],["Have a good day. Meow.","祝您愉快。喵。"]])
  ]),
  piece({id:"r-pops",title:"老爸？",theme:"family",date:"2026-09-01",place:"華盛頓杜勒斯機場",placeEn:"Washington Dulles",controllers:"us-federal",
    description:"一位飛行員在頻道上講話，另一架飛機的機長聽出來，那是她爸爸。",
    note:"父女兩人事後很樂意受訪。這裡不列出姓名。",
    cuts:"通話連續。錄音最後還有兩句關於結婚的玩笑，牽涉私事，沒有收錄。",
    weak:"完整逐句只有 One Mile at a Time 一個出處。GodTube 證實第 1、5 句，第 8 句寫法不同（Aren't you a proud papa?）；第 9 句另有當地電視台證實，但那則報導的網址含有姓名，所以不列出。",
    sources:{mile:["One Mile at a Time，2026-09","https://onemileatatime.com/news/pilot-dad-daughter-cross-paths-atc-frequency/"],
      godtube:["GodTube，2026-10","https://www.godtube.com/watch/?v=GGPGDWNX"]}},[
    line("daughter",0,"mile godtube",[["Pops?","老爸？"]]),
    line("father",PLAIN,"mile",[["Hello, where you at?","哈囉，妳在哪裡？"]]),
    line("daughter",QUICK,"mile",[["About to depart 1R, safe travels.","正要從 1R 跑道起飛，一路平安。"]]),
    line("father",QUICK,"mile",[["Buh-bye.","掰掰。"]]),
    line("atc",PLAIN,"mile godtube",[["That's your daughter?!","那是你女兒？！"]]),
    line("father",QUICK,"mile",[["Apparently.","看來是。"]]),
    line("daughter",QUICK,"mile",[["Yeah, CommuteAir 4977.","對，CommuteAir 4977。"]]),
    line("atc",PLAIN,"mile",[["So your daughter's a pilot, aren't you proud, papa?","女兒也是飛行員，老爸你不驕傲嗎？"]]),
    line("father",[1.6,2.8],"mile",[["Sort of.","算是啦。"]]),
    line("atc",PLAIN,"mile",[["Is she still living in your house?","她還住在你家嗎？"]]),
    line("father",PLAIN,"mile",[["Oh no, but she is on my cell phone plan.","沒有，不過她的手機還掛在我的門號方案底下。"]])
  ]),
  piece({id:"r-panthers",title:"先等兩個小時",theme:"sport",date:"2024-06-12",place:"加拿大艾德蒙頓",placeEn:"Edmonton, Canada",controllers:"canada",
    description:"冰球總決賽打完兩場，客隊的包機正要飛進主隊的城市。管制員跟機組開了一個玩笑。",
    note:"純屬玩笑，飛機照常下降落地。客隊是佛羅里達美洲豹（Panthers）。沒有查到有人因此受罰。",
    cuts:"三處刪節。客隊機組當時怎麼回答，報導沒有引述；問比分的是大約五分鐘後另一架飛機。",
    weak:"第 3 句（前半）與第 6 句只有 Global News 一個出處；第 6 句 Sports Illustrated 寫 can。"
      +"第 4、5 句 Sportskeeda 說是兩位管制員，Toronto Hockey Daily 說是客隊機組，這裡依 Global News 與 Daily Hive：另一架飛機問，管制員答。Toronto Hockey Daily 註明取材自 Sportskeeda，所以這兩句都只算一個出處。"
      +"第 7 句 Global News（so they would have to divert, but I didn't see them there）與 Daily Hive（I've threatened them with a hold until they'd have to divert）的聽寫不同。",
    sources:{global:["Global News，2024-06","https://globalnews.ca/news/10565455/edmonton-oilers-florida-panthers-flight/"],
      si:["Sports Illustrated，2024-06","https://www.si.com/nhl/panthers-plane-air-traffic-control-edmonton-oilers"],
      hive:["Daily Hive，2024-06","https://dailyhive.com/edmonton/edmonton-air-traffic-controller-troll-panthers-oilers"],
      sportskeeda:["Sportskeeda，2024-06","https://sportskeeda.com/us/nhl/news-that-s-act-war-serious-hockey-fans-there-nhl-fans-react-canadian-air-traffic-controllers-joke-panthers-pilots-ahead-game-3"],
      outkick:["OutKick，2024-06","https://www.outkick.com/sports/air-traffic-control-jokes-diverting-panthers-plane-edmonton"],
      hockeydaily:["Toronto Hockey Daily（原 Maple Leafs Daily），2024-06","https://www.torontohockeydaily.com/nhl-team/edmonton-oilers/canadian-air-traffic-controller-plays-prank-on-panthers-plane-before-game-3","sportskeeda"]}},[
    line("atc",0,"global hive outkick",[
      ["I've got about a two-hour hold for you,","你們大概要在空中等待兩個小時，"],
      ["or whatever it would take for you to be low enough on fuel that you'll have to divert from Edmonton.","或是等到油量夠低，只好轉降別的地方，不來艾德蒙頓。"]]),
    line("atc",[2.6,4.4],"global hive si",[["Mention it to your passengers.","跟你們的乘客說一聲。"],["Maybe they'll figure it out.","也許他們會聽懂。"]],"hockeydaily"),
    line("atc",CUT,"global",[["Delta 8948, against my better judgment, when ready, descend.","Delta 8948，雖然我明知不該，準備好就可以下降。"]]),
    line("pilot2",CUT,"sportskeeda hockeydaily",[["You got a score on the hockey game?","冰球賽現在幾比幾？"]]),
    line("atc",PLAIN,"sportskeeda",[["Game's tomorrow.","比賽是明天。"]]),
    line("pilot2",CUT,"global",[["Maybe you could divert them.","也許你可以叫他們轉降。"]]),
    line("atc",PLAIN,"si outkick sportskeeda",[["I threatened them with a hold until they would have to divert.","我已經威脅過了，要讓他們等到非轉降不可。"]])
  ]),
  piece({id:"r-pelican",title:"你一定不會相信",theme:"animal",date:"2022-04-28",place:"聖地牙哥機場",placeEn:"San Diego",controllers:"us-federal",
    description:"一架客機在滑行道上停了下來，機組向塔台說明原因。",
    note:"鵜鶘沒有受傷，後來有機場人員開車過去請牠離開。飛機準時落地。",
    cuts:"第一句有三處刪節，是報導原本就省略的。NBC 在最後一句後面也有刪節號。",
    weak:"三句都只有 NBC 7 San Diego（KNSD）一個出處；WFTV 引用的就是這家電視台。另一家（KSWB）的聽寫略有不同。",
    sources:{nbc:["NBC 7 San Diego，2022-04","https://www.nbcsandiego.com/news/local/pelican-blocks-plane-from-takeoff-at-san-diego-airport/2933418/"],
      wftv:["WFTV／Cox，2022-04-29","https://www.wftv.com/news/trending/pelican-sitting-tarmac-delays-planes-flight/LXMLYGB3WZCUZFVWMRD5GD6I3E/","nbc"]}},[
    line("pilot",0,"nbc wftv",[
      ["2179 sir （略）","這裡是 2179（略）"],
      ["You're not going to believe this but we are unable because of a pelican sitting here on the taxiway （略）","你一定不會相信，我們沒辦法照做，因為有一隻鵜鶘坐在滑行道上（略）"],
      ["He's not moving. （略）","牠一動也不動。（略）"]]),
    line("atc",[2.6,4.4],"nbc",[["Roger.","收到。"]],"nbc"),
    line("pilot",[.5,1.1],"nbc wftv",[["You got somebody that can come down and move him out of the way?","可以派人下來把牠請走嗎？"],["He might be injured from the last wake turbulence or something.","牠可能被剛才的尾流還是什麼的弄傷了。"]],"nbc")
  ]),
  piece({id:"r-jetpack",title:"剛剛有個人飛過去",theme:"jetpack",date:"2020-08-30",place:"洛杉磯機場",placeEn:"Los Angeles LAX",controllers:"us-federal",
    description:"一架客機在大約 3000 呎的高度準備降落，機組向塔台回報了一件怪事。",
    note:"那到底是什麼，始終沒有查明；FBI 後來認為可能是氣球。沒有人受傷。錄音由美國航空總署（FAA）依資訊公開法釋出。",
    cuts:"兩處刪節：第二架目擊飛機的回報、塔台對後方航機的提醒沒有收錄；最後四句是幾分鐘後與另一架飛機的對話。",
    weak:"「Only in LA」多數媒體寫是一位飛行員說的，CBS 與部分中文報導寫是塔台。最後四句只有 The War Zone 一個出處，依據 FAA 釋出的錄音。各家對距離與左右的聽寫有小差異。",
    sources:{warzone:["The War Zone，2020-09-01","https://www.twz.com/36096/airline-pilots-landing-at-lax-report-a-guy-in-jetpack-flying-alongside-them-on"],
      warzone2:["The War Zone，2020-09-29（FAA 完整錄音）","https://www.twz.com/36786/heres-the-faa-report-and-full-audio-from-the-mysterious-jetpack-guy-incident-near-lax"],
      abc7:["ABC7 Los Angeles，2020-09-01","https://abc7.com/post/pilot-landing-at-lax-reports-guy-in-jetpack-flying-near-plane/6398152/"],
      cbsla:["CBS Los Angeles，2020-09-01","https://www.cbsnews.com/losangeles/news/jet-pack-lax-airport-flight-airlines/"],
      fox:["Fox News，2020-09-01","https://www.foxnews.com/us/fbi-investigating-report-guy-jetpack-flying-3000-feet-lax-only"]}},[
    line("pilot",0,"warzone abc7 cbsla fox",[["Tower, American 1997, we just passed a guy in a jetpack.","塔台，American 1997，我們剛剛從一個揹著噴射背包的人旁邊經過。"]]),
    line("atc",THINK,"warzone abc7 cbsla",[["American 1997, OK, thank you.","American 1997，好的，謝謝。"],["Were they off to your left or right side?","他在你們的左邊還是右邊？"]]),
    line("pilot",PLAIN,"warzone abc7 cbsla",[["Off the left side, maybe 300 yards or so, about our altitude.","左邊，大概 300 碼，高度跟我們差不多。"]]),
    line("pilot3",CUT,"warzone fox cbsla",[["Only in LA.","只有洛杉磯才有這種事。"]]),
    line("pilot2",CUT,"warzone2",[["Jetpack still out there?","那個噴射背包還在嗎？"]]),
    line("atc",THINK,"warzone2",[["We've gotten no reports since the one and that about four minutes ago.","只接到那一次回報，之後就沒有了，大概是四分鐘前。"]]),
    line("pilot2",PLAIN,"warzone2",[["Bizarre.","真詭異。"]]),
    line("atc",QUICK,"warzone2",[["Agreed.","同感。"]])
  ]),
  piece({id:"r-gator",title:"六呎？",theme:"animal",date:"2026-03-20",place:"美國薩凡納機場",placeEn:"Savannah, Georgia",controllers:"us-federal",
    description:"一架客機準備出發，滑行道上卻已經有客人趴在那裡。",
    note:"短吻鱷由機場人員帶走，沒有受傷。AOA 是機場的航空器活動區。最後說話的是地面上的機場人員，不是機組。",
    cuts:"第一句的（略）是報導裡的刪節號，也可能只是停頓；最後一句是過了一會兒才說的。",
    weak:"全部四句只有 WSB-TV 一個出處。最後說話的人，報導只寫「另一位官員」，依內容判斷是地面上的機場人員。",
    sources:{wsb:["WSB-TV，2026-04-02","https://www.wsbtv.com/news/local/atlanta/alligator-delays-delta-flight-taking-off-georgia-airport/5EBPSSBQDBBFHI3XH7NDUZTVQQ/"]}},[
    line("pilot",0,"wsb",[["There's a （略） probably six-foot gator sitting on the taxiway.","滑行道上有一隻（略）大概六呎長的短吻鱷。"]]),
    line("atc",THINK,"wsb",[["Six foot?","六呎？"]]),
    line("pilot",PLAIN,"wsb",[["Yeah, he's about six foot.","對，大概六呎。"],["Just laid down.","牠剛剛趴下了。"]]),
    line("staff",CUT,"wsb",[["Affirmative, we have the alligator,","沒錯，鱷魚在我們這裡，"],["and we're going to relocate it outside the AOA.","我們會把牠移到航空器活動區外面。"]])
  ]),
  piece({id:"r-ufo",title:"剛才是誰飛過去？",theme:"sky",date:"2018-02-24",place:"美國亞利桑那州上空",placeEn:"Over Arizona",controllers:"us-federal",
    description:"一架小型噴射機的機組想知道，剛才從頭上飛過去的是誰。",
    note:"那是什麼，始終沒有查明，沒有人主張是外星人。錄音經美國航空總署（FAA）確認為真。Google balloon 指當時在高空測試的網路氣球，Google 母公司後來表示不是他們的。",
    cuts:"三處刪節：前後兩架飛機的回報相隔幾分鐘；第二架的回報只取開頭與高度；接著問是不是氣球。",
    weak:"氣球那句誰問誰答，各家不同：Phoenix New Times 與 The War Zone 說別人問、American 機組答；ABC 說相反。採用前者。喊「UFO」的人身分不明，ABC 第一次聽寫為「It's a UFO」。",
    sources:{phoenix:["Phoenix New Times，2018-03-09","https://www.phoenixnewtimes.com/news/pilots-for-american-airlines-and-phoenix-air-reported-a-ufo-over-arizona-10218181/"],
      abc:["ABC News／6abc，2018-03-30","https://6abc.com/3276910/"],
      warzone:["The War Zone，2018-03-09","https://www.twz.com/19095/listen-in-as-a-learjet-and-an-airbus-encounter-a-mystery-craft-high-over-arizona"],
      fortune:["Fortune，2018-03-29","https://fortune.com/2018/03/29/american-airlines-pilots-ufo/"]}},[
    line("pilot",0,"phoenix abc",[["Was anybody above us that passed us like 30 seconds ago?","大概 30 秒前，是不是有誰從我們上面飛過去？"]]),
    line("atc",THINK,"phoenix abc warzone fortune",[["Negative.","沒有。"]]),
    line("pilot",[2.6,4.4],"abc fortune phoenix",[["OK.","好。"],["Something did.","可是真的有東西。"]],"phoenix"),
    line("other",PLAIN,"phoenix abc",[["UFO!","幽浮！"]]),
    line("pilot",QUICK,"phoenix abc warzone fortune",[["Yeah.","對啊。"]]),
    line("pilot2",CUT,"abc phoenix warzone fortune",[["Yeah, something just passed over us （略）","對，剛剛有東西從我們上面飛過去（略）"],["at least two, three thousand feet above us.","至少比我們高兩、三千呎。"]]),
    line("other",CUT,"phoenix warzone",[["Was it a Google balloon?","是不是 Google 的氣球？"]]),
    line("pilot2",PLAIN,"phoenix warzone abc",[["Doubtful.","不太像。"]]),
    line("other",PLAIN,"phoenix warzone abc",[["UFO!","幽浮！"]])
  ]),
  piece({id:"r-baltimore",title:"飛機怪怪的",theme:"sky",date:"2026-11-21",place:"美國巴爾的摩附近",placeEn:"Near Baltimore",controllers:"us-federal",
    description:"一架客機的防撞系統顯示附近有飛機，可是看不到是誰。管制員給了一個意料之外的解釋。",
    note:"TA 是防撞系統的航情警示，tag 是螢幕上標示對方資料的小標籤。管制員說雷達上附近沒有別的飛機；警示原因不明，機組也沒有看到任何怪東西。",
    cuts:"前段通話連續。後面還有另一位飛行員的故事與換頻道的對話，沒有收錄。",
    weak:"完整逐句只有 View from the Wing 一個出處；另外兩家證實關於外星人的那句與「講給家人聽」的意思，IBTimes 對錄音用「據稱」。",
    sources:{wing:["View from the Wing，2026-11-25","https://viewfromthewing.com/american-airlines-pilot-received-a-cockpit-alert-an-air-traffic-control-says-theyve-had-alien-sightings-out-there/"],
      letsfly:["Live and Let's Fly，2026-11-25","https://liveandletsfly.com/american-eagle-pilot-alien-sightings-atc/"],
      ibtimes:["IBTimes UK，2026-11-24","https://www.ibtimes.co.uk/audio-captures-baltimore-atc-telling-american-airlines-flight-5432-we-have-had-alien-sightings-out-1834383"]}},[
    line("pilot",0,"wing",[["Blue Streak 5432, getting a TA but no tag on it.","Blue Streak 5432，我們收到航情警示，但上面沒有資料標籤。"]]),
    line("atcF",[.4,1],"wing",[["Oh, yeah. No, sir. There is just a VFR that you passed, but he's at 2,300 feet indicated.","喔，對。沒有，先生。你們剛經過一架目視飛行的飛機，不過它顯示在 2300 呎。"],["There's nobody around you at all.","你們周圍完全沒有別人。"]],"wing"),
    line("pilot",[.4,1],"wing",[["Gotcha.","了解。"],["And the airplane's being weird.","那就是飛機怪怪的。"]],"wing"),
    line("atcF",[.4,1],"wing letsfly ibtimes",[["I mean, we have had alien sightings out there, so...","其實，那一帶有人看過外星人，所以……"]],"wing"),
    line("pilot",[.4,1],"wing",[["Really?","真的？"]],"wing"),
    line("atcF",[.4,1],"wing",[["Yeah. Yeah, pretty much you're right in the Martin State area.","對。對，你們差不多就在 Martin State 機場那一帶。"],["There's been a couple of them that have, uh, gotten those.","有好幾架，呃，都遇過這種情形。"]],"wing"),
    line("pilot",[.4,1],"wing",[["That's, uh, it's a good story to tell my family.","這個，呃，回家講給家人聽，是個好故事。"],["I like that.","我喜歡。"]],"wing")
  ]),
  piece({id:"r-ironman",title:"他又回來了",theme:"jetpack",date:"2021-07-28",place:"洛杉磯機場附近",placeEn:"Near Los Angeles",controllers:"us-federal",
    description:"上一次噴射背包事件過後不到一年，一架貨機又在洛杉磯看到了什麼。",
    note:"同樣沒有查明；FBI 認為不太可能是真人。貨機的紀錄來自美國航空總署（FAA）依資訊公開法釋出的錄音。",
    cuts:"兩處刪節。貨機與客機兩段來自不同媒體，前後相接是推定的，中間對其他飛機的提醒沒有收錄；管制員第一次呼叫客機時，對方怎麼回答沒有引述。",
    weak:"前三句只有 NBC 一個出處。後三句 Global News 引用 CBS，所以只算一個聽寫；NBC 另一篇報導的最後一句是「we didn't see the Iron Man」。NBC 寫 7 月 29 日，其他寫 28 日。",
    sources:{cbsla:["CBS Los Angeles，2021-07-28","https://www.cbsnews.com/losangeles/news/another-possible-jet-pack-sighting-reported-near-lax"],
      nbcla:["NBC Los Angeles，2021-10-06","https://www.nbclosangeles.com/investigations/lax-jet-pack-man-sightings-airport-ufo-air-traffic-control-jetpack-reports-rocket-man/2708392/"],
      global:["Global News，2021-07","https://globalnews.ca/news/8073471/lax-jetpack-man-iron-ufo-airport/","cbsla"]}},[
    line("pilot",0,"nbcla",[["Connie 363, possible jet pack man in sight at position Gate.","Connie 363，在 Gate 這個位置看到疑似噴射背包人。"]]),
    line("atcF",PLAIN,"nbcla",[["Was he off your left or right, sir?","他在你們左邊還是右邊？"]]),
    line("pilot",PLAIN,"nbcla",[["Uh, right wing, red outfit.","呃，右翼那邊，穿紅色衣服。"]]),
    line("atcF",CUT,"cbsla global",[["SkyWest 3626, use caution.","SkyWest 3626，請注意。"],["The jet man is back, let me know if you see him.","噴射人又回來了，看到他請告訴我。"]]),
    line("atcF",CUT,"cbsla global",[["SkyWest 3626, did you see the UFO?","SkyWest 3626，你們有看到那個幽浮嗎？"]]),
    line("pilot2",PLAIN,"cbsla global",[["We were looking, but we did not see Iron Man.","我們有在找，但是沒看到鋼鐵人。"]])
  ]),
  piece({id:"r-newdad",title:"借過一下",theme:"baby",date:"2026-04",place:"美國夏洛特機場",placeEn:"Charlotte",controllers:"us-federal",
    description:"駕駛艙裡搭便機的一位機長，太太正要生了。機組問，能不能先走。",
    note:"他趕上了兒子出生。Piedmont 是前面那架飛機的航空公司，不是地名。報導於 2026 年 4 月，確切日期沒有查到。",
    cuts:"報導引述的三句，中間是否有刪節，報導沒有說明。",
    weak:"V101.9 取材自 WSOC，所以實際上只有一個出處。",
    sources:{wsoc:["WSOC-TV，2026-04-09","https://www.wsoctv.com/news/local/air-traffic-control-clears-way-dad-flying-sons-birth/7UICUW6VBZHXTPTAWOAALWXXFU/"],
      v1019:["V101.9，2026-04-15","https://v1019.com/2026/04/15/charlotte-pilot-makes-sons-birth-after-air-traffic-controllers-clear-path-home/","wsoc"]}},[
    line("pilot",0,"wsoc v1019",[["Hey, we got somebody who's, uh, onboard whose wife is in labor.","嘿，我們機上有個人，呃，他太太要生了。"],["Can we get around Piedmont?","可以讓我們先過 Piedmont 嗎？"]]),
    line("atc",QUICK,"wsoc v1019",[["Yeah, man, we can do that!","好啊，兄弟，沒問題！"]],"wsoc"),
    line("pilot2",PLAIN,"wsoc v1019",[["Alright, we'll slow down here a little bit, let them go around.","好，我們這邊慢一點，讓他們先過。"],["We heard, uh, labor. Piedmont 5827. Congratulations!","我們聽到，呃，要生了。Piedmont 5827。恭喜！"]])
  ])
];
