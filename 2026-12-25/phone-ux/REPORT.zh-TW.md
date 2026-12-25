# 手機介面怎樣才好操作？

整理日期：2026-12-25。這份報告談的是所有手機介面的共通道理，不評論任何產品。

**怎麼讀這份報告**

- 每一條後面都有來源，括號裡是證據的種類：
  - **研究**：有人實際量過。
  - **標準**：國際標準組織（W3C）的規定。網頁無障礙標準叫 WCAG，由低到高分 A、AA、AAA 三級。
  - **官方指引**：Apple、Google 或政府單位的建議或系統預設值。通常沒有附實驗數據。
  - **業者經驗**：顧問公司或產品團隊自己的觀察和資料。
  - **推論**：我們從前面的證據推出來的，沒有人直接測過。
- 有「†」的來源只有一個人讀過，沒有第二個人核對。沒有「†」的都由第二個人查過。
- **關於尺寸**：手機畫面用「單位」算大小，Android 叫 dp，Apple 叫 pt，網頁叫 CSS px。大約 6.3 個單位等於 1 毫米。每支手機的實際大小會有出入，所以重要的按鈕要拿尺在真手機上量。

---

## 1. 十行答案（最重要的在前面）

1. 常用的功能要一直看得到，而且固定在同一個位置。藏起來的功能，比較少人用，也比較難找到。
2. 按鈕要夠大，大約 9 到 10 毫米見方。螢幕角落用約 12 毫米，給年長者用約 14 毫米。
3. 每個功能都要能用「點一下」完成。滑動、長按、兩指縮放只能當捷徑，不能是唯一的方法。
4. 主要動作放在畫面中間到中下方，讓左手和右手都碰得到。不要塞在最底下的角落。
5. 一個畫面只突出一到兩個按鈕。同類的放一起，不相干的拿掉，少用的收到一步之外。
6. 圖示旁邊要有文字。按鈕要寫出會發生什麼事，例如「刪除照片」，不要只寫「確定」。
7. 手指一碰，畫面就要馬上有反應，大約 0.1 秒內。等超過 1 秒要說明正在處理；超過 10 秒要有進度，也要能取消。
8. 讓人可以復原，比一直跳出來問「你確定嗎」更好。只有少見又救不回來的動作才需要問。
9. 字要大、要清楚。內文從 16 到 17 個單位開始，對比至少 4.5 比 1，使用者放大到兩倍時版面不能壞。
10. 找真人、用真手機、做真實的任務來測。每輪約 5 個人，修好之後再測下一輪。

---

## 2. 原則，按照人做的事來分

### 動手之前

**0. 先寫下三件事：誰在用、在什麼情況下用、最常做的三件事是什麼。**
- 為什麼：新手和天天用的人需要的東西不同。把所有功能攤開、位置固定，熟手比用選單快 34 %，但新手沒有明顯好處。這是電腦和滑鼠的實驗，18 個人。
- 來源：[CommandMaps，2012](https://scispace.com/pdf/improving-command-selection-with-commandmaps-1efcj7xneh.pdf)（研究）
- 注意：另外列一張「很少用、但一用就很急」的清單，例如緊急停止。只看使用次數，這些功能會被排到最後。（推論）

### 2.1 拿著

**1. 不要假設大家只用一種方式拿手機。**
- 數字：2013 年在公共場所看了 780 個正在碰螢幕的人：單手 49 %，一手托著、另一手點 36 %。作者後來更正說單手「不到五成」。2026 年的實驗發現拿法跟著任務變：捲動時 70 % 單手，打字時只有 4 % 單手。後者只有 23 個人，坐著測。
- 為什麼：人會隨時換手，自己也沒注意到。只為一種拿法設計，換個動作就不好用。
- 來源：[Hoober 2013](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)、[Hoober 2017](https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php)（業者經驗，現場觀察）；[Stellmacher 等，2026](https://umtl.cs.uni-saarland.de/paper_preprints/stellmacher-et-al-phone-touch-pre-print-chi-2026.pdf)（研究）

**2. 重要的動作要能用一隻手完成。**
- 數字：228 個人裡，66 % 希望大部分操作用一隻手就好；想要兩隻手的只有 9 %。這是 2006 年的調查，看方向就好。
- 來源：[Karlson 等，2006](https://www.cs.umd.edu/hcil/trs/2006-02/2006-02.pdf)（研究）

**3. 主要動作放在中間到中下方，最好做得寬一點。**
- 數字：拇指不換手就能舒服碰到的範圍，平均約 36 平方公分。手機變大，這個範圍沒有跟著變大。最大的那支測試機，只占正面的 26 % 左右（我們的計算）。測了 4 支手機、16 個人。
- 為什麼：最底下、靠拇指根部的角落其實不好按，因為拇指要彎得很厲害。人也喜歡看和碰畫面中央。
- 來源：[Le 等，2018](https://www.medien.ifi.lmu.de/pubdb/publications/pub/le2018fingersrange/le2018fingersrange.pdf)、[Trudeau 等，2012](https://stacks.cdc.gov/view/cdc/194429)（研究）；[Hoober 2017，第 2 篇](https://www.uxmatters.com/mt/archives/2017/05/design-for-fingers-touch-and-people-part-2.php)（業者經驗）；[Apple](https://developer.apple.com/design/human-interface-guidelines/designing-for-ios)（官方指引）

**4. 左手和右手都要好用。**
- 數字：單手操作的人裡，有 33 % 用左手拇指，比左撇子的比例（約一成）高很多。
- 怎麼做：重要按鈕置中或拉成整排寬。做不到，就讓使用者選左邊或右邊。
- 來源：[Hoober 2013](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)（業者經驗）；[Karlson 等，2006](https://www.cs.umd.edu/hcil/trs/2006-02/2006-02.pdf)（研究者的建議）†

**5. 不要讓人長時間重複同一個拇指動作，也不要逼人一直單手撐著。**
- 為什麼：一份整理 45 篇研究的報告說，單手拿時手腕和拇指的肌肉通常更用力。它也提醒證據品質不高，看不出「用多久就會受傷」。
- 來源：[Toh 等，2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5546699/)（研究）†

### 2.2 看

**6. 內文的字從 16 到 17 個單位開始，次要文字約 14。**
- 數字：iPhone 的預設是 17，最小 11。中文字筆畫多，在剛好看得見的極限下，要比英文字母大 1.3 到 1.8 倍。
- 注意：中文 16 到 17 這個數字是合理的起點，不是研究結論。實際要在真手機上看。
- 來源：[Apple 字型](https://developer.apple.com/design/human-interface-guidelines/typography)（官方指引）；[中文字辨識，2007](https://doi.org/10.1167/iovs.06-1195)（研究）

**7. 使用者把字放大到兩倍時，內容不能被切掉或疊在一起。**
- 數字：標準要求 200 %。一個大型 app 的資料顯示，約 18 % 的人用比預設大的字。
- 怎麼做：空間不夠時，把左右並排改成上下排，讓文字換行，不要截斷。
- 來源：[WCAG 1.4.4，AA](https://www.w3.org/TR/WCAG22/)（標準）；[Widgetsmith 開發者，2026](https://www.david-smith.org/blog/2026/03/12/display-zoom-stats/)（業者經驗）；[Apple 字型](https://developer.apple.com/design/human-interface-guidelines/typography)（官方指引）†

**8. 文字和背景要有足夠的明暗差。**
- 數字（對比，也就是明暗差的倍數）：一般文字至少 4.5 比 1。大字（24 px，或 18.5 px 粗體）至少 3 比 1。用來認出按鈕或狀態的圖示和線條至少 3 比 1。小字最好做到 7 比 1。
- 為什麼：這是最常見的錯誤。一百萬個網站首頁裡，83.9 % 有對比不足的文字。
- 來源：[WCAG 2.2](https://www.w3.org/TR/WCAG22/)（標準）；[WebAIM，2026](https://webaim.org/projects/million/)（研究，自動檢查）；[Apple 深色模式](https://developer.apple.com/design/human-interface-guidelines/dark-mode)（官方指引）

**9. 不要只靠淺灰線條來分區或表示狀態。**
- 為什麼：四周很亮時，眼睛更難分辨相近的淺色。兩個淺色之間的差別，要比在暗處再大約 60 %，才看得出來。這是 36 個人在實驗室看色塊的結果，不是在太陽下讀字。
- 來源：[滑鐵盧大學，2026](https://cs.uwaterloo.ca/~dvogel/gi2026/papers/1075b.pdf)（研究；套用到線條是推論）

**10. 不要只用顏色傳達意思，要加上文字、形狀或圖示。**
- 數字：歐洲男性約 8 %、華人和日本男性約 4 到 6.5 % 分不清某些紅和綠。
- 來源：[WCAG 1.4.1，A](https://www.w3.org/TR/WCAG22/)（標準）；[Birch，2012](https://doi.org/10.1364/JOSAA.29.000313)（研究）

**11. 字放在照片、影片或會動的畫面上時，下面要墊東西。**
- 數字：白字下面墊半透明黑底。如果背後可能全白，黑底至少要約 54 % 濃才到 4.5 比 1，約 65 % 才到 7 比 1（計算結果）。
- 怎麼做：用最糟的那張圖、最糟的位置來檢查。
- 來源：[NN/g 圖上的文字](https://www.nngroup.com/articles/text-over-images/)（業者經驗）

**12. 深色或淺色跟著系統設定走。**
- 數字：115 個人裡，用深色、用淺色、兩種都用，大約各三分之一。
- 為什麼：小字用「淺底深字」通常比較好讀，但不是每個研究都這麼說。介面一定要深色時，就把小字放大、加粗一點。後面這個做法是推論。
- 來源：[NN/g](https://www.nngroup.com/articles/dark-mode-users-issues/)（業者經驗）；[Piepenbrock 等](https://doi.org/10.1177/0018720813515509)（研究）

**13. 中文每行約 17 到 40 個字，行與行之間留半個到一個字高。**
- 注意：這是書本排版的慣例。手機上行短、字小，行距可以略小。
- 來源：[W3C 中文排版需求](https://www.w3.org/TR/clreq/)（標準組織的說明文件，不是實驗）

**14. 會一直變的數字，用等寬數字，並替最長的數值留好位置。**
- 為什麼：不然數字會左右跳。（沒有找到量過這件事的研究。）
- 來源：[MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric)（技術文件）

**15. 留空間給翻譯。**
- 數字：10 個字元以內的英文短字，翻成其他歐洲語言平均會變成 2 到 3 倍長。中文本來就短，翻成別的語言通常會變長。
- 來源：[W3C 翻譯後的文字長度](https://www.w3.org/International/articles/article-text-size)（標準組織的說明文件，引用 IBM 的舊數據）†

### 2.3 找

**16. 主要去處要直接看得到。**
- 數字：在手機網站上，選單完全藏起來時 57 % 的情況有人用；露出一部分時是 86 %。藏起來時，手機上的任務多花 15 % 時間。測了 179 個人、6 個網站，2016 年發表。
- 注意：這個研究沒有在手機上測「全部露出」的選單。
- 來源：[NN/g，2016](https://www.nngroup.com/articles/hamburger-menus/)（研究）

**17. 底部分頁放三到五個，每個都有文字。**
- 為什麼：再多，每個就太窄、不好按。這是版面寬度的限制，不是記憶力的限制。沒有研究比較過三、四、五、六個哪個最好。
- 來源：[Android 導覽列](https://developer.android.com/develop/ui/compose/components/navigation-bar)、[Apple 分頁列](https://developer.apple.com/design/human-interface-guidelines/tab-bars)（官方指引）

**18. 圖示要配文字。**
- 數字：只有圖示，看懂的比例是 45 %；加上文字變成 78 %。65 歲以上從 38 % 升到 71 %。36 個人、60 個圖示，2011 年。大家熟悉的圖示現在會好一些。
- 來源：[Leung 等，2011](https://www.cs.ubc.ca/labs/edapt/papers/leung2011.pdf)（研究）

**19. 位置固定，不要讓系統自己重新排。**
- 數字：不變的選單，比會自己變動的選單快。如果要能改，讓使用者自己改：27 個人裡有 55 % 最喜歡這種。
- 來源：[Findlater 和 McGrenere，2004](https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf)（研究，電腦）

**20. 依意思分組。**
- 數字：依意思排的選單，找一個項目要 3.34 秒；亂排要 4.23 秒。把不相干的東西框在一起，反而更慢。
- 怎麼做：先對齊，再用空白分開，最後才用線和框。
- 來源：[Brumby 和 Zhuang，2015](https://discovery.ucl.ac.uk/id/eprint/1499240/1/DuncanBrumby_Visual%20Grouping_paper359final.pdf)（研究，電腦）；[NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)（業者經驗）†

**21. 一個畫面最多突出一到兩個按鈕。危險的動作不要做成主要按鈕的樣子。**
- 來源：[Apple 按鈕](https://developer.apple.com/design/human-interface-guidelines/buttons)（官方指引）

**22. 少用的功能收到一步之外，名字寫清楚。最多兩層。**
- 為什麼：53 個人裡，45 % 希望沒用到的功能收起來，只有 25 % 希望整個拿掉。一起使用的功能不要拆開。
- 來源：[McGrenere，2000](https://www.dgp.toronto.edu/~joanna/papers/chi2000_poster_paper.pdf)（研究，電腦）；[NN/g 漸進揭露](https://www.nngroup.com/articles/progressive-disclosure/)（業者經驗）

**23. 可以按的東西要看起來可以按。**
- 數字：按鈕看起來不像按鈕時，找到目標多花 22 % 的時間。71 個人，電腦網頁。
- 所以：清理畫面時，不要連「這裡可以按」的線索也一起清掉。
- 來源：[NN/g，2017](https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/)（研究）

**24. 一次只蓋一層面板。要有看得到的關閉鈕，系統的返回也要能關掉它。**
- 為什麼：疊了好幾層時，有人想關最上面一層，結果全部關掉，不知道自己在哪裡。觀察了 8 個人。
- 例外：一個警告可以出現在已經打開的面板上。
- 來源：[NN/g，2022](https://www.nngroup.com/articles/accidental-overlay-dismissal/)（研究，小型）；[Apple 面板](https://developer.apple.com/design/human-interface-guidelines/sheets)（官方指引）

**25. 還需要看後面的內容時（地圖、影片、相機），面板只蓋一部分，後面要能繼續操作。**
- 來源：[Apple 面板](https://developer.apple.com/design/human-interface-guidelines/sheets)、[Apple 地圖](https://developer.apple.com/design/human-interface-guidelines/maps)（官方指引；套用到影片和相機是推論）

**26. 只有看內容最重要的時候，才把控制項藏起來。點一下就要能叫回來。**
- 數字：Android 播放器預設 5 秒後隱藏。這只是預設值，沒有找到研究支持。使用者可以在系統裡把時間延長到 2 分鐘。
- 來源：[Apple 全螢幕](https://developer.apple.com/design/human-interface-guidelines/going-full-screen)、[Android 沉浸模式](https://developer.android.com/design/ui/mobile/guides/layout-and-content/immersive-content)、[Android 播放器](https://developer.android.com/reference/androidx/media3/ui/PlayerControlView)（官方指引）

**27. 清單和連結，把能分辨的字放在最前面。**
- 數字：第一眼大約只看到前兩個字詞。80 個人、20 個英文連結；最好的連結，光看前 11 個字元就有 85 % 的人猜對內容。
- 來源：[NN/g，2009](https://www.nngroup.com/articles/first-2-words-a-signal-for-scanning/)（研究）

**28. 覺得畫面亂，先分清楚是哪一種亂。**
- 一種是有不該出現的東西，要拿掉。另一種是東西對、排得不好，要重新排。
- 目前沒有「多亂算太亂」的及格線。請用「找到某個按鈕要幾秒」來比較修改前後。
- 來源：[Lewis 和 Sauro，2024](https://measuringu.com/wp-content/uploads/2024/06/2024_MeasuringThePerceivedClutterOfWebsites.pdf)（研究，對象是有廣告的網站；這裡只借用它的分法）
- 補充：訂一條規則，每加一個按鈕，就要決定哪一個退場。沒有這條規則，清好的畫面會慢慢再變亂。（推論）

### 2.4 碰

**29. 按鈕約 9 到 10 毫米見方，大約 58 到 60 個單位。**
- 數字：研究建議單次點擊至少 9.2 毫米，連續點不同的鍵 9.6 毫米。清單每列也要 9 到 10 毫米高。
- 系統的底線比較小：Apple 預設 44、Android 48，實際約 7 和 7.6 毫米。看得到的圖示可以比較小，但可以按的範圍要夠大。
- 來源：[Parhi 等，2006](https://www.cs.umd.edu/hcil/trs/2006-11/2006-11.pdf)（研究，20 個人）；[Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)、[Google](https://support.google.com/accessibility/android/answer/7101858)（官方指引）

**30. 有些情況要更大。**
- 角落：約 12 毫米。來源：[Hoober 2017，第 3 篇](https://www.uxmatters.com/mt/archives/2017/07/design-for-fingers-touch-and-people-part-3.php)（業者經驗）
- 年長者：至少 14 毫米。來源：[Leitão 和 Silva，2012](https://mural.maynoothuniversity.ie/6045/1/PS-Target-Spacing.pdf)（研究，40 個人，65 到 95 歲）
- 邊走邊用：放大約 40 %。走路時錯誤從 23 % 升到 30 %；把 6.74 毫米的按鈕放大到 9.5 毫米，幾乎補回來。只放大字沒有幫助。來源：[Schildbach 和 Rukzio，2010](https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf)（研究，16 個人；另一個研究沒有發現走路的影響）

**31. 按鈕之間留空隙，約 8 個單位以上。**
- 注意：空隙救不了太小的按鈕。
- 來源：[Google](https://support.google.com/accessibility/android/answer/7101858)（官方指引）

**32. 靠邊的按鈕，要就完全貼齊邊緣，不然就離遠一點。**
- 數字：按鈕中心離側邊至少約 6.4 毫米，離底邊至少約 6 毫米。貼齊邊緣的長方形按鈕反而更準。
- 注意：只測過一支沒有保護殼的手機，用食指。不同研究對螢幕邊緣的看法不一。
- 來源：[Kasahara 等，2026](https://arxiv.org/pdf/2602.22454)（研究）

**33. 滑動和拖拉的控制項不要放在螢幕邊緣。**
- 為什麼：Android 從左右邊緣往內滑是「返回」，底部往上滑是「回主畫面」。底部的手勢，app 不能關掉。
- 來源：[Android 手勢導覽](https://developer.android.com/develop/ui/views/touch-and-input/gestures/gesturenav)（官方指引）

**34. 每個手勢都要有「點一下」的替代方法。**
- 數字：Google 自己的 app 裡，只有約 3 到 7 % 的人用滑的打開側邊選單，其他人都按按鈕。從沒用過觸控螢幕的年長者，沒有人自己發現長按。
- 怎麼做：地圖縮放旁邊放「＋」「－」；滑桿可以點軌道或輸入數字；清單排序有上下按鈕。
- 來源：[Google，2019](https://android-developers.googleblog.com/2019/08/gesture-navigation-backstory.html)（業者經驗）；[年長新手研究](https://mural.maynoothuniversity.ie/id/eprint/6032/1/PS-Study-Novice.pdf)（研究，20 個人）；[WCAG 2.5.1，A](https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html)、[2.5.7，AA](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html)（標準）

**35. 手指放開時才執行。手指滑開就取消。**
- 為什麼：按錯的人還有機會反悔。按下去時先變色是好的。鋼琴鍵、按住才動作的按鈕是例外。
- 來源：[WCAG 2.5.2，A](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html)（標準）

**36. 滑桿只用在「差不多就好」的時候。**
- 數字：20 個人仔細調，剛好調到指定數值的只有 13.4 %。
- 怎麼做：需要準確時，加上「＋」「－」或數字欄。
- 來源：[Colley 等，2019](https://www.medien.ifi.lmu.de/pubdb/publications/pub/colley2019investigatingthe/colley2019investigatingthe.pdf)（研究）

**37. 數值和名稱放在控制項的上面或旁邊，不要放下面。**
- 為什麼：手指會蓋住下面。
- 來源：[NN/g 滑桿](https://www.nngroup.com/articles/gui-slider-controls/)（業者經驗）；[Vogel 和 Baudisch，2007](https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf)（研究，證實手指遮住小目標會造成大量錯誤）

**38. 選對控制項。**
- 旋鈕：適合角度、方向、左右平衡。其他數值用滑桿、加減鈕或數字欄比較安全。需要準確時，讓人能用兩指轉。來源：[NN/g](https://www.nngroup.com/articles/sliders-knobs/)（業者經驗）、[Voelker 等，2015](https://almeida.informatik.rwth-aachen.de/publications/voelker2015c.pdf)（研究，大型桌面螢幕，不是手機）
- 開關：一切換就生效，不需要再按儲存。文字說明「打開時」是什麼狀態。來源：[NN/g](https://www.nngroup.com/articles/toggle-switch-guidelines/)（業者經驗）
- 日期：已知的日期（例如生日）讓人打字；最近的日期用月曆。不要用轉輪選早就知道的日期。來源：[Romikaitytė 等，2022](https://www.scitepress.org/Papers/2022/115778/115778.pdf)（研究，測的是一種自製的網頁轉輪）

**39. 少讓人打字。**
- 數字：手機打字平均每分鐘約 36 個英文字。
- 怎麼做：叫出對的鍵盤。在 iPhone 6S 上，數字鍵盤每個鍵的面積約是一般鍵盤的 5 倍。欄位名稱放在上方。允許自動填入。姓名、地址、電子郵件關掉自動修正。同一個流程裡不要問兩次同樣的資料。
- 來源：[Palin 等，2019](https://www.pokristensson.com/pubs/PalinEtAlMobileHCI2019.pdf)（研究）；[Baymard，2015](https://baymard.com/blog/mobile-touch-keyboards)（業者經驗）；[web.dev](https://web.dev/articles/sign-in-form-best-practices)（官方指引）；[WCAG 3.3.7，A](https://www.w3.org/TR/WCAG22/)（標準）

**40. 登入不要考記憶力。**
- 數字：一份多家公司參加的業界統計說，用通行密鑰（用指紋或臉解鎖，不用打密碼）登入，成功率 93 %；密碼加驗證碼這類傳統方式是 78 %。公布的單位本身在推廣這項技術。
- 來源：[FIDO 聯盟，2026](https://fidoalliance.org/wp-content/uploads/2026/10/Passkey-Index-October-2026.pdf)（業者經驗）†；[WCAG 3.3.8，AA](https://www.w3.org/TR/WCAG22/)（標準）

**41. 濕手、戴手套時，觸控不可靠。**
- 數字：螢幕濕的時候，約 21 % 的手勢失敗；點一下平均要試 2 次。人數很少，用的是 2013 年的手機。
- 怎麼做：如果真的會在這種情況下使用，準備不靠觸控的方法，例如實體鍵或聲音，並且容易復原。
- 來源：[RainCheck，2018](https://mynkgoel.github.io/pdfs/raincheck.pdf)（研究；手套的部分是推論）

### 2.5 等

**42. 一碰就要有反應。**
- 數字：畫面反應建議在 30 到 85 毫秒內，聲音 20 到 70 毫秒，震動 5 到 50 毫秒。畫面慢於 100 到 150 毫秒，大家就明顯覺得品質變差。1000 毫秒是 1 秒。
- 被手指拖著走的東西要更快，慢一點點就看得出來。
- 來源：[Kaaresoja 等，2014](https://doi.org/10.1145/2611387)（研究，24 個人，實驗室）

**43. 依等待的長短，給不同的說明。**
- 不到 1 秒：不用放載入動畫。2 到 10 秒：顯示正在處理。超過 10 秒：顯示進度，並且可以取消。
- 來源：[NN/g 骨架畫面](https://www.nngroup.com/articles/skeleton-screens/)、[Nielsen，1993](https://www.nngroup.com/articles/response-times-3-important-limits/)（業者經驗；老規則，不是在手機上量的）

**44. 主要內容要快點出現。**
- 數字：網頁最大的那塊內容，2.5 秒內出現算好；點了之後，畫面 200 毫秒內更新算好。目標是四次造訪裡至少三次做到。
- 來源：[LCP](https://web.dev/articles/lcp)、[INP](https://web.dev/articles/inp)（官方指引）†

**45. 動畫要短，而且不能擋住人。**
- 數字：小回饋約 0.1 秒，大面板約 0.2 到 0.3 秒，0.4 秒已經偏慢。
- 怎麼做：動畫播到一半也能繼續操作。使用者開了「減少動態效果」，就改成淡入淡出。畫面一秒內不要閃超過三次。
- 來源：[NN/g，2020](https://www.nngroup.com/articles/animation-duration/)（業者經驗，沒有實驗）；[Apple 無障礙](https://developer.apple.com/design/human-interface-guidelines/accessibility)（官方指引）；[WCAG 2.3.1，A](https://www.w3.org/TR/WCAG22/)（標準）

**46. 網路不好時，說清楚還能做什麼、資料存了沒有。**
- 怎麼做：用平常的話，例如「連上網路後會自動送出」。能看的照樣能看。不要把整個畫面變灰。使用者做的事先排隊，網路回來再送。
- 來源：[web.dev 離線設計](https://web.dev/articles/offline-ux-design-guidelines)（官方指引，2016）†

**47. 人離開再回來，要回到原來的地方。**
- 數字：使用中被打斷不常見，電話約占 3 %，切換 app 約 8 %。但是被電話打斷的那次，最多會拖到四倍時間。這是 2012 年的資料。
- 怎麼做：保留位置、捲動的地方和填到一半的內容。轉動手機也不能讓內容消失。
- 來源：[Leiva 等，2012](https://interruptions.net/literature/Leiva-MobileHCI12.pdf)（研究）；[Android 品質要求](https://developer.android.com/docs/quality-guidelines/core-app-quality)（官方指引）

**48. 走在路上的人，會一直把眼睛移開。**
- 數字：在熱鬧的街上，每次看手機不到 6 秒；在實驗室是 8 到 16 秒。28 個人，2005 年，量的是等網頁載入的時候。
- 怎麼做：把事情切成小步驟，讓人看一眼就能接著做。這是推論。
- 來源：[Oulasvirta 等，2005](https://www.interruptions.net/literature/Oulasvirta-CHI05-p919-oulasvirta.pdf)（研究）

### 2.6 做錯

**49. 可以復原的動作，不要跳出來問。少見又救不回來的，才問。**
- 為什麼：同樣的視窗看多了，人會不看就按。這個習慣還會帶到長得像的重要警告上。
- 怎麼做：真的危險時，視窗要長得不一樣。
- 來源：[Apple 警告](https://developer.apple.com/design/human-interface-guidelines/alerts)（官方指引）；[Vance 等，2019](https://par.nsf.gov/servlets/purl/10176924)（研究，電腦上的安全警告）
- 注意：沒有找到直接比較「復原」和「確認」哪個好的實驗。

**50. 確認視窗要說清楚是什麼東西、會怎樣。按鈕用動詞。**
- 例子：「刪除這 3 張照片？刪除後無法復原。」按鈕是「刪除照片」和「保留」。
- 來源：[Apple 用字](https://developer.apple.com/design/human-interface-guidelines/writing)（官方指引）；[NN/g 確認視窗](https://www.nngroup.com/articles/confirmation-dialog/)（業者經驗）†

**51. 危險的按鈕不要放在常用的按鈕旁邊。**
- 怎麼做：拉開距離、外觀不同、可以復原，三個一起用。只放遠一點不夠，因為人會換手去按。
- 注意：沒有人測過要隔幾毫米才安全。
- 來源：[NN/g，2021](https://www.nngroup.com/articles/proximity-consequential-options/)（業者經驗）

**52. 有「復原」按鈕的訊息，不要自己消失。**
- 怎麼做：讓它留到使用者關掉。如果一定會消失，要另外留一條路，例如垃圾桶或歷史紀錄。
- 來源：[Flutter，引用 Google 的設計規範](https://docs.flutter.dev/release/breaking-changes/snackbar-with-action-behavior-update)、[Apple 無障礙](https://developer.apple.com/design/human-interface-guidelines/accessibility)（官方指引；「另外留一條路」是推論）

**53. 不能按的按鈕，要說原因。最好讓它能按，按了再說缺什麼。**
- 為什麼：變灰的按鈕看不清楚，也不說原因，人會以為壞了。
- 來源：[英國政府設計系統](https://design-system.service.gov.uk/components/button/)、[美國政府設計系統，2023](https://github.com/uswds/uswds/wiki/Disabled-States-Research-Findings-2023)（官方指引）

**54. 錯誤訊息放在出錯的地方。用白話說發生什麼、現在該怎麼做。已經打的字要留著。**
- 來源：[NN/g 錯誤訊息](https://www.nngroup.com/articles/error-message-guidelines/)（業者經驗）†；[WCAG 3.3.3，AA](https://www.w3.org/TR/WCAG22/)（標準）

**55. 錢、法律和個人資料的動作，要能復原、能檢查，或先確認。三個至少要有一個。**
- 來源：[WCAG 3.3.4，AA](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html)（標準）

**56. 不要騙人按下去。「拒絕」要和「同意」一樣容易找到。**
- 數字：2020 年查了 240 個熱門的免費 Android app，95 % 至少有一種誘導手法。589 個人看示範影片，55 % 沒看出來，20 % 不確定。
- 來源：[Di Geronimo 等，2020](https://fpalomba.github.io/pdf/Conferencs/C45.pdf)（研究）†

### 2.7 學

**57. 先讓介面好懂，不要靠教學補救。**
- 數字：70 個人用 4 個簡單的 app。看過開場教學的人成功率 91 %，跳過的人 94 %，差別不明顯。看過的人反而覺得比較難。
- 例外：真的很複雜、和以前用過的都不一樣時，教學有幫助。最好在用到的當下才教。
- 來源：[NN/g，2020](https://www.nngroup.com/articles/mobile-tutorials/)、[Andersen 等，2012](https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf)（研究；後者用電腦遊戲測，量的是使用時間，不是好不好懂）

**58. 提示一次一個、一兩句話、用到時才出現。已經會的人不要再提示。**
- 來源：[Apple 提供協助](https://developer.apple.com/design/human-interface-guidelines/offering-help)（官方指引）

**59. 照手機原本的習慣做，尤其是「返回」。**
- 怎麼做：返回要能關掉蓋上來的面板、取消篩選、回到上一步。
- 數字：59 % 的購物網站，返回鍵至少有一種做法和大家的期待不同。
- 來源：[Baymard，2020](https://baymard.com/blog/back-button-expectations)（業者經驗）；[Android 導覽原則](https://developer.android.com/guide/navigation/principles)、[Apple 手勢](https://developer.apple.com/design/human-interface-guidelines/gestures)（官方指引）

**60. 一長串的步驟，一頁問一件事。**
- 怎麼做：可以回上一步，離開會自動存，最後有一頁檢查。先不放進度條測測看；需要時，寫「第 3 題，共 9 題」就好。常用的人要有更快的路。
- 來源：[英國政府設計系統](https://design-system.service.gov.uk/patterns/question-pages/)（官方指引）；[NN/g 步驟精靈](https://www.nngroup.com/articles/wizards/)（業者經驗）

**61. 預設值要適合大多數人。**
- 為什麼：很少人去改設定。一份舊資料說不到 5 %，但那是一個電腦軟體，看方向就好。
- 怎麼做：選大多數人會選、風險低的。常改的選項放在它影響的東西旁邊，不要藏在設定裡。
- 來源：[Android 設定](https://developer.android.com/design/ui/mobile/guides/patterns/settings)（官方指引）；[Spool，2011](https://archive.uie.com/brainsparks/2011/09/14/do-users-change-their-settings/)（業者經驗）

**62. 要權限或要送通知，等使用者用到那個功能再問。**
- 數字：沒來由就跳出來的瀏覽器通知請求，約 99 % 沒有被接受。改成使用者做了動作才問，舊使用者 24 %、新使用者 56 % 接受。
- 來源：[Mozilla，2019](https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/)（研究，大多是電腦）；[Android 權限](https://developer.android.com/training/permissions/requesting)（官方指引）
- 注意：提示、紅點、同意視窗和廣告加起來會太多。要有人負責管總數。（推論）

**63. 不要以為每個人都會自己亂按亂試。**
- 數字：20 到 49 歲的人，86 % 把「自己試」列為前三種學習方法；65 歲以上只有 33 %。94 個人，2012 年。
- 怎麼做：讓「怎麼做」的步驟隨時找得到，並且讓人看到可以復原。
- 來源：[Leung 等，2012](https://www.cs.ubc.ca/labs/edapt/papers/leung2012.pdf)（研究）

**64. 給熟手捷徑，但不要當成唯一的路。**
- 怎麼做：在他用慢的方法做完之後，提示一次快的方法。
- 來源：[NN/g，2024](https://www.nngroup.com/articles/ui-accelerators/)（業者經驗）

**65. 改版要慢慢來。**
- 為什麼：位置一變，熟手一開始會變慢。連系統手勢改變，大家也要 1 到 3 天才適應。
- 怎麼做：先預告、說明好處、給說明，暫時讓人切回舊版，持續看反應。Google 說這樣做的那次改版，評價比其他改版好；但他們沒有公布數字，也不是對照實驗。
- 來源：[Google，2019](https://android-developers.googleblog.com/2019/08/gesture-navigation-backstory.html)（業者經驗）；[Google Drive 改版，2013](https://static.googleusercontent.com/media/research.google.com/en//pubs/archive/41221.pdf)（業者經驗）†

**66. 看不到畫面的人也要能用。**
- 怎麼做：每個按鈕都要有念得出來的名稱和種類。朗讀順序和看到的順序一樣。狀態改變要念出來。
- 數字：使用螢幕朗讀軟體的人裡，91.3 % 也在手機上用。
- 來源：[Apple VoiceOver](https://developer.apple.com/design/human-interface-guidelines/voiceover)（官方指引）；[WebAIM 調查](https://webaim.org/projects/screenreadersurvey10/)（研究，自願填答）
- 法律：歐盟的無障礙法涵蓋電子商務、銀行、交通、電子書等服務，2025 年 6 月 28 日起適用，部分極小型企業除外。要在歐洲推出服務，請問懂法律的人。來源：[歐盟執委會](https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/disability/european-accessibility-act-eaa_en)（官方說明）†、[律師事務所說明](https://www.gtlaw.com/en/insights/2025/7/european-accessibility-act-compliance-what-businesses-in-the-eu-market-need-to-know)（業者經驗）†

---

## 3. 直的、橫的；網頁、安裝的 app

### 直拿和橫拿

| 項目 | 直拿 | 橫拿 |
| --- | --- | --- |
| 缺的是什麼 | 寬度。幾乎所有手機都不到 600 個單位寬 | 高度。幾乎所有手機都不到 480 個單位高 |
| 常見用途 | 捲動、打字、通話、看地圖 | 看影片、玩遊戲；拍照兩種都有 |
| 手 | 單手、托著、雙手都有 | 多半兩手，拇指落在左右兩側 |
| 控制項 | 中間到中下方；去處放在底部 | 左右兩側，內容放中間（**推論**，沒有手機研究畫過這張圖） |
| 上下長條 | 可以有上下兩條 | 上下各一條會吃掉太多高度，考慮移到側邊（推論） |
| 鏡頭缺口 | 多半在上方 | 移到左側或右側，兩邊都要留安全距離 |
| 返回手勢 | 左右邊緣 | 還是在左右邊緣。側邊放按鈕可以，不要在那裡放要橫向滑動的東西 |
| 文字 | 16 到 17 單位的字，一行約 20 到 22 個中文字 | 一行會有 45 個字以上，要限制文字欄的寬度 |
| 鍵盤 | 蓋住下半部 | 剩下的高度更少，要特別測 |

- 橫著用雙手時，點擊比直著單手快約 7 %，手機也比較不晃。只有 10 個人，而且拿法和方向同時改變，分不出是哪個造成的。[Trudeau 等，2016](https://stacks.cdc.gov/view/cdc/202344)（研究）
- 除非真的必要，不要鎖死方向。[WCAG 1.3.4，AA](https://www.w3.org/TR/WCAG22/)（標準）
- 依照「現在有多少空間」來排版，不要依照機型。[Apple 版面](https://developer.apple.com/design/human-interface-guidelines/layout)、[Android 視窗大小](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes)（官方指引）
- 背景可以鋪滿到邊緣，文字和按鈕要留在安全區裡。[Android 滿版顯示](https://developer.android.com/design/ui/mobile/guides/layout-and-content/edge-to-edge)（官方指引）
- 摺疊手機：重要的東西避開摺線；打開或合上時，功能和狀態不變。[Apple iPhone Duo](https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo)（官方指引）

### 網頁和安裝的 app

| 項目 | 網頁 | 安裝的 app |
| --- | --- | --- |
| 系統的字體大小 | 預設不會跟著變。新版 Chrome 可以要求跟著變，iPhone 可以用 Apple 的系統字型樣式；Safari 和 Firefox 還沒有通用做法 | 用系統的文字樣式就會跟著變 |
| 可以看到的高度 | 瀏覽器的上下列會出現和消失。不要用舊的「100vh」算高度，它會比看得到的範圍高 | 比較固定，但要避開系統列 |
| 全螢幕 | Android 可以；iPhone 上一般網頁元素不行 | 可以 |
| 鎖定方向 | Android 的 Chrome 可以，iPhone 不行 | 手機上可以 |
| 震動 | Android 的 Chrome 可以；iPhone 沒有這個功能。不要靠震動傳達訊息 | 可以，但要能關掉 |
| 邊緣滑動 | 是瀏覽器和系統的返回，沒有可靠的方法關掉 † | 左右邊緣可以保留一小段，底部不行 |
| 鍵盤 | 預設會蓋住固定在底部的按鈕。輸入欄的字至少 16 px，iPhone 才不會自動放大畫面 † | 系統可以幫忙調整版面，還是要測 |
| 縮放 | 不要禁止兩指放大 | 提供字體大小或跟隨系統 |
| 加到主畫面 | iOS 26 起，加到主畫面的網站預設會用沒有瀏覽器列的方式打開；使用者可以關掉 | 不適用 |

來源：[MDN 相容性資料](https://github.com/mdn/browser-compat-data)、[網頁字體大小說明](https://drafts.csswg.org/css-env-1/explainers/env-preferred-text-scale.md)、[高度單位](https://web.dev/blog/viewport-units)、[Chrome 鍵盤行為](https://developer.chrome.com/blog/viewport-resize-behavior)、[Safari 26](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/)（技術文件）。
瀏覽器變得很快，動工前要再查一次。2026 年 11 月時，iPhone 處理鍵盤的新方法還在測試版，而且有人回報仍有問題。

WCAG 原本是為網頁寫的。W3C 說它也可以用在 app 上，並正在寫說明。[W3C 行動裝置](https://www.w3.org/WAI/standards-guidelines/mobile/)（標準）†

---

## 4. 流傳很廣，但是錯了或走樣的說法

| 常聽到的 | 實際上 |
| --- | --- |
| 「49 % 的人單手用手機」 | 是 2013 年在公共場所的觀察。作者自己不要大家這樣引用。[來源](https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php) |
| 「75 % 的人單手操作」 | 抄錯了。原文是 75 % 用「一隻拇指」點，包括另一隻手托著的人。[來源](https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php) |
| 「所有東西都放到底部」 | 只對一半。拇指根部旁的底部角落最難按，拇指自然放著的位置最好按。[來源](https://stacks.cdc.gov/view/cdc/194429) |
| 「螢幕邊緣最好按」 | 這是滑鼠的規則。觸控的研究互相矛盾，要看有沒有貼齊邊緣。[來源](https://arxiv.org/pdf/2602.22454) |
| 「48 dp 就是 9 毫米」 | 照 dp 的定義算是 7.6 毫米。[來源](https://support.google.com/accessibility/android/answer/7101858) |
| 「符合標準的 24 px 就夠大了」 | 那是無障礙的底線，不是手指覺得舒服的大小。[來源](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| 「任何東西都要在三下之內找到」 | 44 個人的測試：點 12 下的人，並沒有比點 3 下的更常放棄。但這不表示多的步驟沒有代價。[來源](https://articles.centercentre.com/three_click_rule/) |
| 「選單最多 7 項，因為人只能記 7 個」 | 那個研究講的是記憶，不是看得見的選單。[來源](https://www.nngroup.com/articles/short-term-memory-and-web-usability/) |
| 「希克定律證明選項越少越好」 | 一篇回顧說，這個定律反而不支持這種說法。真正花時間的是用眼睛找。[來源](https://doi.org/10.1145/3313831.3376878) |
| 「選擇太多，人就不選了」 | 50 個實驗平均起來，效果幾乎是零。選項複雜、又不知道自己要什麼時才會發生。[來源](https://doi.org/10.1086/651235)、[另一份](https://www.kellogg.northwestern.edu/academics-research/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual/) |
| 「400 毫秒的多爾蒂門檻」 | 我們在 1982 年的原文找不到 400 毫秒。它說的是 1 秒以下。[文章副本](https://jlelliotton.blogspot.com/p/the-economic-value-of-rapid-response.html) † |
| 「骨架畫面感覺比較快」（先顯示灰色方塊） | 常被引用的研究沒有發現明顯差別。[來源](https://doi.org/10.1145/3232078.3232086) |
| 「大家看手機只有 4 秒的注意力」 | 是 2005 年在熱鬧街上等網頁時量的，不是人的極限。[來源](https://www.interruptions.net/literature/Oulasvirta-CHI05-p919-oulasvirta.pdf) |
| 「深色模式晚上看比較清楚」 | 瞄一眼的測試中，暗處的深底淺字反而最差。但有些眼睛混濁（例如白內障）的人適合深色 †。[來源](https://doi.org/10.1016/j.apergo.2016.11.001) |
| 「40 歲以上有 35 % 對動畫敏感」 | 那個調查測的是平衡感，沒有測動畫。[來源](https://doi.org/10.1001/archinternmed.2009.66) † |
| 「新的對比算法 APCA 已經是標準」 | 不是。下一版標準的草案說算法「還沒決定」。[來源](https://www.w3.org/TR/wcag-3.0/) |
| 「手機上的理解力只有電腦的一半」 | 後來 276 人的研究沒有發現實際差別，但難的文章讀得比較慢。所以文字要更白話。[來源](https://www.nngroup.com/articles/mobile-content/) † |
| 「測 5 個人就能找到 85 % 的問題」 | 85 % 是平均。同一個研究中，最差的一組只找到 55 %。5 個人適合多輪測試，不適合只測一次。[來源](https://humanfactors.com/newsletters/enough_is_enough.asp) |
| 「SUS 68 分就是 68 %」 | 不是百分比。68 是平均，代表普通。[來源](https://pmc.ncbi.nlm.nih.gov/articles/PMC9437782/) |
| 「第一下點對，87 % 會成功」 | 找不到原始資料。記錄第一下點哪裡是好方法，但不要引用這個數字。 |

---

## 5. 檢查表：25 題，回答「是」或「否」

拿一個畫面，在真手機上做。答「否」的就是要處理的地方。數字是起點，不是保證。

**拿和碰**
1. 換成左手或右手，都能按到主要按鈕，不用調整手機嗎？
2. 用尺量，常用按鈕的可按範圍，長和寬都有約 9 毫米以上嗎？
3. 角落的按鈕，或給年長者用的按鈕，有再大一點嗎（12 到 14 毫米）？
4. 每個滑動、長按、拖拉、縮放，都有「點一下」就能做到的方法嗎？
5. 螢幕邊緣和底部，都沒有需要滑動或拖拉的控制項嗎？
6. 手指按著時，還看得到正在改的數值嗎？
7. 需要準確數字的地方，除了滑桿，還有加減鈕或輸入欄嗎？

**看**

8. 用平常拿手機的距離，不瞇眼、不拿近，內文讀得出來嗎？
9. 最淡的字、最糟的背景，對比還有 4.5 比 1 嗎？
10. 把畫面變成黑白，還看得出哪個是選取、哪個是錯誤嗎？
11. 把系統字體開到最大，沒有字被切掉或疊住嗎？（網頁請把文字放大到兩倍。）
12. 直的、橫的都試過，按鈕沒有被鏡頭缺口、系統列或鍵盤蓋住嗎？

**找**

13. 沒看過的人，5 秒內說得出這個畫面是做什麼的嗎？
14. 把截圖弄模糊，最明顯的還是最重要的東西嗎？
15. 特別突出的按鈕，不超過兩個嗎？
16. 除了大家都懂的圖示，每個圖示都有文字嗎？
17. 常用的功能都直接看得到，而且位置不會自己改變嗎？
18. 同時蓋在內容上的面板，最多只有一層嗎？

**等和做錯**

19. 每次觸碰，都馬上看得到反應嗎？
20. 等待超過 1 秒時會說正在處理，超過 10 秒時有進度和取消嗎？
21. 接一通電話、轉一下手機或斷一下網路，回來後位置和填到一半的內容都還在嗎？
22. 按錯了，能一步復原嗎？救不回來的動作，會先說清楚後果嗎？
23. 危險的按鈕離常用按鈕夠遠，長得也不一樣嗎？
24. 按鈕不能用或出錯時，會說原因和下一步嗎？

**學**

25. 第一次用的人，沒有教學、沒有人幫忙，也能做完最重要的那件事，並且用「返回」離開嗎？

（第 8、13 題的做法是我們訂的簡單測法，不是研究出來的標準。）

---

## 6. 怎麼找幾個人來測，要量什麼

### 測之前

1. **寫 3 到 5 個任務。** 說目標，不說步驟，也不要用畫面上的字。例如說「你想讓字大一點，請試試看」，不要說「請打開字體設定」。[NN/g](https://www.nngroup.com/articles/task-scenarios-usability-testing/)（業者經驗）†
2. **先說好什麼叫「完成」。** [NN/g](https://www.nngroup.com/articles/success-rate-the-simplest-usability-metric/)（業者經驗）†
3. **找對的人。** 要像真正的使用者，不要找做這個產品的人。盡量包括左撇子、年長者、平常用大字的人。
4. **用真手機。** 最好是他自己用了三個月以上的。用外面的相機拍手指，不要只錄畫面。[NN/g](https://www.nngroup.com/articles/mobile-usability-testing/)（業者經驗）
5. **顧好隱私。** 用別人的手機分享畫面時，私人訊息可能跑出來。要先徵得同意，並關掉通知。[英國政府團隊，2025](https://mhclgdigital.blog.gov.uk/2025/08/18/understanding-elections-user-journeys-lessons-from-in-person-mobile-testing/)（業者經驗；關通知是推論）†

### 要幾個人

| 目的 | 人數 | 說明 |
| --- | --- | --- |
| 找問題 | 每輪約 5 人，測、修、再測，做幾輪 | 只測一輪 5 個人不夠。10 個人一次，平均找到 95 %，最差也有約 80 %。[Faulkner，2003](https://humanfactors.com/newsletters/enough_is_enough.asp)（研究）、[Nielsen](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/)（業者經驗） |
| 使用者差別很大 | 每一種人約 3 到 4 人 | 例如新手和天天用的人。[Nielsen](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/)（業者經驗） |
| 得到可靠的百分比 | 約 40 人 | 誤差仍有上下 15 %。約 30 人把握較低。[NN/g](https://www.nngroup.com/articles/summary-quant-sample-sizes/)（業者經驗，計算） |
| 看學得多快 | 同一群人，同樣的任務做 5 到 10 次 | 到時間不再變短為止。要做可靠的統計，需要 30 到 40 人。[NN/g](https://www.nngroup.com/articles/measure-learnability/)（業者經驗） |

### 測的時候

- 請他邊做邊說在想什麼。不要幫忙，不要問「你喜歡嗎」，看他做什麼。
- 要量時間時，就不要請他邊做邊說，因為會變慢。
- 中間故意打斷 30 秒，看他回來後知不知道做到哪裡。
- 至少做一次站著、單手、在明亮的地方。
- 兩個人分開看錄影再比對。不同的人會看到不同的問題。

（這幾點是我們綜合整理的做法。）

### 要記什麼

| 記什麼 | 怎麼看 |
| --- | --- |
| 不用幫忙，有沒有做完 | 最重要的一項。5 個人時寫「5 人中 3 人」，不要寫 60 % |
| 第一下點哪裡 | 點錯，表示位置或名稱不對 |
| 按錯、按不到、不小心觸發的次數 | 表示按鈕太小、太近，或和系統手勢衝突 |
| 按「返回」和迷路的次數 | 表示找不到路，或以為在別的地方 |
| 花多少時間 | 用來比較修改前後，單看一個數字沒有意義 |
| 怎麼拿、有沒有換手 | 表示重要的東西放得太遠 |
| 每個任務做完問一題：1（很難）到 7（很簡單） | 一般平均約 5.3 到 5.6，不是 4。這個平均只在搜尋結果裡看到。[問法](https://www.nngroup.com/articles/measuring-perceived-usability/)（業者經驗） |
| 全部做完填 SUS（10 個問題，0 到 100 分） | 平均 68，80.8 以上算很好。健康類 app 平均 76.64，去掉健身類後是 68.05。[Hyzy 等，2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9437782/)（研究） |
| 隔天或一週後再做一次 | 看記不記得 |

### 測完之後

- 先修「很多人遇到，而且做不下去」的問題。
- 一次改一批，用同樣的任務再測。
- 已經在用的人，剛改完會先變慢。給他們幾天再量。
- 找按鈕、找路的問題，在室內測就很夠。光線、走路、單手、打斷，要到真實環境測。[Kjeldskov 和 Skov，2014](https://vbn.aau.dk/ws/files/201676914/Kjeldskov_C80.pdf)（研究）

---

## 7. 找不到的，和還有爭議的

### 找不到可靠答案

**拿和碰**
- 現在 6 到 7 吋的手機，一般人平常怎麼拿。現場的大型觀察停在 2017 年以前。
- 橫拿、用兩隻拇指時，哪些位置最舒服。沒有手機的研究。
- 危險按鈕要離多遠才安全。
- 沒有邊框或曲面的手機，多常會誤觸。
- 現在的手機在濕手、戴手套、貼保護貼時的表現。
- 一般人自己會發現哪些手勢的比例。

**看**
- 繁體中文在手機上最好的字級。
- 在大太陽下讀手機，深色和淺色哪個好。
- 數字跳多快還讀得到。

**找和等**
- 底部放三、四、五、六個分頁，哪個最好。
- 控制項該幾秒後自動隱藏。
- 面板最多可以蓋住地圖或影片的多少。
- 畫面「太亂」的及格線，以及只清理畫面、不改其他東西的前後比較。
- 手機動畫的最佳長度。

**做錯和學**
- 「復原」和「先確認」的直接比較實驗。
- 變灰的按鈕，和按了會說明的按鈕，在手機上的比較。
- 手機使用者怎麼從新手變熟手，以及一般 app 裡小提示有沒有用。

**法規**
- 台灣的政府網站和 app 有無障礙設計規範。我們只查到草案和說明會資料，沒有找到正式條文，也沒有確認數字和適用範圍。要做政府案子，請直接向數位發展部確認。

### 有爭議

- **螢幕邊緣**：有的研究說邊緣比較容易錯，有的說比較準。目前最好的解釋是：貼齊邊緣好，靠近但沒貼齊不好。
- **走路的影響**：有的研究發現錯誤變多，有的沒有。要看走路的難度和按鈕大小。
- **圖示要不要文字**：研究支持加文字。Apple 在工具列上偏好大家熟悉的圖示。差別在於使用者是不是第一次看到。
- **深色或淺色**：多數研究支持淺底深字，但 2024 年一個 30 人的研究，深色稍微快一點。
- **進度步驟條**：有人說一定要顯示，英國政府的經驗是大多數人沒看到。
- **震動**：有研究說能幫助打字，另一個 12 人的研究沒有發現差別。當成可以關掉的選項就好。
- **收起來或全部攤開**：收起來幫新手，攤開幫熟手。每個產品要自己決定先照顧誰。

### 使用這份報告時請記得

- 很多數字來自 2005 到 2012 年的舊手機、電腦，或 20 人以下的實驗。請看方向，不要當成精準的規定。
- 大多數研究來自歐美，用的是英文。
- 官方指引很有用，因為大家習慣了，但通常沒有附上證據。
- 有幾篇論文要付費，我們只讀到摘要。
- 最後的判斷，還是要看你自己的使用者在真手機上做得如何。
