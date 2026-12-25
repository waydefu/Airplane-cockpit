# C. Gestures, controls and feedback on phones

General answer, for any phone interface. Researched 2026-12-25. All web pages below were opened on that day unless the row says otherwise.

**Kinds of evidence:** STUDY (published, n given) / STANDARD (W3C) / GUIDELINE (Apple, Google, GOV.UK, USWDS) / PLATFORM (value in shipped code or API reference) / PRACTICE (NN/g, Baymard: own observation, often without n) / OPINION.

**How far the source was read:** [full] opened and read in the relevant part; [abstract] only the abstract was reachable; [second-hand] number taken from another scientific text that reports the paper, because the paper itself is behind a paywall.

## 1. Short answer

1. Tap is the only gesture you may rely on without teaching. Everything else is a shortcut and needs a visible tap alternative.
2. Leave the screen edges to the system. Decide per area which direction scrolls and which direction your control uses.
3. React to the finger within about 85 ms (picture), 70 ms (sound), 50 ms (vibration). A dragged object needs far less delay than a button.
4. Drag controls (slider, knob, wheel) are for "about right". Add +/- or a number field for "exactly".
5. Undo is better than asking. Ask only for rare actions that cannot be undone, and then say exactly what will happen.
6. No control may stay silent when touched: pressed, busy, refused with reason, or done.

## 2. Tap, long press, drag, swipe, pinch: what people find alone

| id | Claim | Number / unit | Source, year | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C1 | People who never used a touch screen try tap and swipe; nobody finds the rest. | Correct gesture for the task: select by tap 70 %; scroll by swipe 45 %; pan 50 %; move an item 65 %. Touch-and-hold: 0 %. Double-tap, touch-and-hold, pinch, spread: "not understood or discovered by any". | Leitão & Silva, CHI 2013 workshop, https://mural.maynoothuniversity.ie/id/eprint/6032/1/PS-Study-Novice.pdf | STUDY n=20 [full] | Age 62-89 (mean 74.2), no touch experience, year about 2012. A lower bound, not today's average user. The paper contradicts itself: it also says 20 % would have solved the pinch/spread tasks. Authors warn that tap and swipe may be "did not know what else to do". |
| C2 | A short animated demonstration directly before the task helps. | Scroll 45 -> 70 %, pan 50 -> 85 %, move 65 -> 80 %, select 70 -> 90 %, stop scrolling 75 -> 85 %. | same | STUDY n=20 + 20, two different groups [full] | Same population. No test of whether it is still remembered later. |
| C3 | Even a gesture most phone owners know is used by few people when a button does the same. | About 3-7 % of users (depending on the Google app) opened the drawer by swipe; the rest pressed the menu button. | Huang & Shah, Android Developers Blog, 2019, https://android-developers.googleblog.com/2019/08/gesture-navigation-backstory.html | PLATFORM team's own usage data, n not published [full] | One gesture, Google apps, before Android 10. |
| C4 | Pinch and double tap on a picture are tried by many experienced phone users, also when the page does not support them; both must be supported. A short visible hint helped. | 40 % of 50 large US mobile shops did not support them; only half of the supporting ones said so. | Baymard, 2016, https://baymard.com/blog/mobile-image-gestures | PRACTICE: moderated tests (n not stated) + benchmark of 50 sites [full] | Product pictures. The share is ten years old. Some non-native speakers did not understand the word "pinch"; use an icon or "double-tap to zoom". The percentages count sites, not people. |
| C5 | Contextual swipe (swipe on a list row) lacks any visible sign, hides the item's name while open, and is expected to mean "delete". Do not hide important or non-destructive actions there; keep one meaning in the whole app. | no number | NN/g, A. Li, 2017, https://www.nngroup.com/articles/contextual-swipe/ | PRACTICE [full] | Lists. |
| C6 | A long-press menu is hidden by default, "people might not know it's there": everything in it must also exist in the main interface. Support it everywhere or nowhere. | rule | Apple HIG, Context menus, https://developer.apple.com/design/human-interface-guidelines/context-menus | GUIDELINE [full] | iOS/iPadOS. |
| C7 | A custom gesture must be discoverable, easy, distinct, and not the only way to do something important. Shortcut gestures add to standard ones, they do not replace them. | rule | Apple HIG, Gestures (last change Oct 2026), https://developer.apple.com/design/human-interface-guidelines/gestures | GUIDELINE [full] | All Apple platforms. |
| C8 | When a gesture is not available, say so. Otherwise people think the app froze or that they did it wrong. | rule | Apple HIG, Gestures, as C7 | GUIDELINE [full] | e.g. a locked object that somebody tries to drag. |
| C9 | To teach an unusual input, an icon next to the place where it works was preferred over a pop-up and over a central tutorial. | preference, no single number | Mayer et al., NordiCHI 2018, http://sven-mayer.com/wp-content/uploads/2018/07/mayer2018communicate.pdf | STUDY n=36, plus 12 expert interviews [abstract page of the full text] | Exotic inputs (finger angle, knuckle). Authors: choose by complexity, novelty and screen size. |
| C10 | Hints: one at a time, at the moment of use, very few words, clearly different from real controls. A series of tips is dismissed. | rule | NN/g, https://www.nngroup.com/articles/mobile-instructional-overlay/ | PRACTICE [full] | In one test, people tried to operate the icons shown in the hint layer. |

## 3. What the systems use to tell gestures apart

| id | Claim | Number / unit | Source | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C11 | Android default thresholds. Match them instead of inventing your own. | long press 400 ms; double tap: second touch within 300 ms (and not under 40 ms), within 100 dp; wait to tell tap from scroll 100 ms; finger may wander 8 dp before it is a drag, 16 dp for paging; pressed look stays 64 ms | AOSP ViewConfiguration.java, https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/master/core/java/android/view/ViewConfiguration.java | PLATFORM [full] | Defaults; makers may overlay them, users can lengthen the long press in accessibility settings. Ask the system at run time. |
| C12 | iOS long press default. | 0.5 s | Apple UIKit, https://developer.apple.com/documentation/uikit/uilongpressgesturerecognizer/minimumpressduration | PLATFORM [full] | Differs from Android by 100 ms. |
| C13 | A double-tap action on a surface makes the single tap there slower, because the system must wait for the possible second tap. | Mobile browsers once added 300-350 ms to each tap; removed with `<meta name="viewport" content="width=device-width">` (Chrome 32, 2014; iOS 9.3, 2016) | J. Archibald, Chrome for Developers, https://developer.chrome.com/blog/300ms-tap-delay-gone-away | PLATFORM [full] | Consequence for design (my inference): do not put tap and double tap with different meanings on the same small control. |
| C14 | On the web, `touch-action` tells the browser which directions it may take. Default: browser takes panning and pinching and your page receives `pointercancel`. | e.g. `pan-y` on a horizontal slider keeps vertical scrolling | MDN, https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/touch-action | GUIDELINE/reference [full] | Set before the gesture starts; a later change has no effect. `none` can block zoom, which hurts people with low vision (WCAG 1.4.4). |
| C15 | `overscroll-behavior: contain` or `none` stops a panel's scroll from passing to the page behind it and stops browser pull-to-refresh. | rule | MDN, https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/overscroll-behavior | reference [full] | Only on scroll containers. |

## 4. Conflicts with system gestures

| id | Claim | Number / unit | Source | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C16 | Android back = swipe inward from the left OR the right edge. An app may exclude areas, but only a small part. | at most 200 dp of vertical extent is honoured | Guide: https://developer.android.com/develop/ui/views/touch-and-input/gestures/gesturenav ; limit: View.setSystemGestureExclusionRects, https://developer.android.com/reference/android/view/View | PLATFORM [full] | Android 10+. No limit while the navigation bar is hidden in sticky immersive mode. Meant for e.g. a slider thumb, not for whole pages. |
| C17 | Home and quick-switch (bottom edge) can NOT be excluded. | rule; use getMandatorySystemGestureInsets() | same guide as C16 | PLATFORM [full] | Only immersive mode helps. So no swipe-up control at the bottom edge. |
| C18 | People need days to adapt when a system gesture and an app gesture overlap; carousels triggering Back were the named problem. | 1-3 days | Android blog 2019 (C3) | platform team's studies, n not published [full] | Every attempt to let users tell drawer swipe from Back failed: they opened the drawer when they wanted Back. |
| C19 | Do not define gestures that conflict with system gestures. | rule | Apple HIG Gestures (C7) | GUIDELINE [full] | Apple allows deferring the system gesture only in special cases (immersive, games). |
| C20 | A web page has no official switch for Safari's edge swipe. Developers report that `preventDefault()` on `touchstart` within about 20 px of the edge blocks it; others report it is not reliable. | about 20 CSS px | https://pqina.nl/blog/blocking-navigation-gestures-on-ios-13-4 (2020); open request at W3C: https://lists.w3.org/Archives/Public/public-webapps-github/2025May/0267.html | OPINION / developer report [full] | Do not build on it. Keep horizontal drag controls away from both edges. |

## 5. Alternatives for every gesture (WCAG 2.2)

| id | Claim | Level | Source | Notes |
|---|---|---|---|---|
| C21 | 2.5.1 Pointer Gestures: whatever needs several fingers or a certain path (pinch, swipe, flick) must also work with one finger without a path: tap, double tap, long press. | A | https://www.w3.org/WAI/WCAG22/Understanding/pointer-gestures.html | STANDARD [full]. Examples: +/- buttons beside map pinch; arrows beside a swipe carousel. A keyboard alternative does not count. |
| C22 | 2.5.7 Dragging Movements: whatever is done by dragging must also work without dragging. | AA | https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html | STANDARD, new in 2.2 (2023) [full]. Slider: tap on the track, +/- or a number field. Colour wheel: tap on the place. List order: up/down buttons. Exempt: normal page scrolling; dragging that is essential. |
| C23 | 2.5.2 Pointer Cancellation: act when the finger lifts, not when it lands; sliding off cancels. | A | https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html | STANDARD [full]. Exceptions: on-screen keys, piano, press-and-hold that ends when released. Showing the pressed look at touch-down is fine and wanted. |
| C24 | 2.5.4 Motion Actuation: shake/tilt needs a normal control too, and must be possible to switch off. | A | https://www.w3.org/WAI/WCAG22/Understanding/motion-actuation.html | STANDARD [full]. |
| C25 | Apple says the same for apps: if a swipe dismisses a view, also give a button. | - | https://developer.apple.com/design/human-interface-guidelines/accessibility | GUIDELINE [full]. |

WCAG is written for web content; for native apps it is used by analogy or through national law. Levels were checked against https://www.w3.org/TR/WCAG22/.

## 6. Controls

### Slider
| id | Claim | Number / unit | Source, year | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C26 | Use a slider only where "about" is good enough. Fingers often nudge the value while lifting. | no number | NN/g 2015, https://www.nngroup.com/articles/gui-slider-controls/ | PRACTICE [full] | Longer range on a narrow track = harder. |
| C27 | Even careful people do not hit the exact value. | exact value hit in 13.4 % of trials (best person 19.1 %), although corrections were allowed; systematic offset under 4 % of the range, depending on position; 3.5-3.8 s per setting; only 13.2 % of first touches were outside the thumb, so most people grab and drag | Colley, Mayer, Henze, CHI 2019, https://www.medien.ifi.lmu.de/pubdb/publications/pub/colley2019investigatingthe/colley2019investigatingthe.pdf | STUDY n=20, 8080 settings [full] | Nexus 5X, sitting, range 0-100. Visible thumb: faster, more corrections. Slim bar: more exact. Horizontal: less distortion than vertical; no difference in time. |
| C28 | Tap-a-point scales and buttons beat drag sliders for answering questions on phones. | Sliders: more missing answers, lower response rate on phones, longer times | Funke 2015/16, https://doi.org/10.1177/0894439315575477 ; Toepoel & Funke 2018, https://ideas.repec.org/a/taf/mpopst/v25y2018i2p112-122.html | STUDY (web experiments; n not in the abstract) [abstract] | Surveys. Reason given: drag-and-drop against point-and-click. |
| C29 | Show the value above or beside the slider, not under it (the finger covers it). | rule | NN/g 2015 (C26) | PRACTICE [full] | |
| C30 | Minimum left, maximum right (or bottom/top). Prefer horizontal. For a wide range add a number field and a stepper. | rule | Apple HIG Sliders, https://developer.apple.com/design/human-interface-guidelines/sliders | GUIDELINE [full] | "Leading side" is right in right-to-left languages. |
| C31 | Slider and exact field must be linked, and the effect visible at once; if the effect takes longer, a slider is the wrong control. | at most 0.1 s | NN/g Laubheimer, https://www.nngroup.com/articles/sliders-knobs/ | PRACTICE [full] | Add a mark for the default value and a reset. |

### Knob, dial, wheel, stepper, toggle
| id | Claim | Number / unit | Source, year | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C32 | A knob drawn on glass is slower than a real knob, and a one-finger knob overshoots more. | Real knobs 20 % faster on average. Two-finger knob: about as few overshoots as a real one, but slower than one-finger. One-finger knob gets worst when people do not look at it. | Voelker et al., ITS 2015, https://almeida.informatik.rwth-aachen.de/publications/voelker2015c.pdf | STUDY n=20 [full] | 7 cm knob on a 55-inch table, not a phone. Does NOT compare knob with slider. |
| C33 | Turning is hard with linear input; many apps therefore add a hidden vertical drag, which users do not find. A knob fits when the value itself is an angle or direction; otherwise use a slider. | rule | NN/g (C31) | PRACTICE [full] | Written mainly about mouse and trackpad. |
| C34 | A free-spinning wheel was the slowest way to enter a date on a phone. | drop-down 6.31 s, radio buttons 8.83 s, wheel 13.25 s; errors not significantly different | Romikaitytė et al., CHIRA 2022, https://www.scitepress.org/Papers/2022/115778/115778.pdf | STUDY 277 records, online, on phones [full] | Mean age 23. Authors say their wheel was set too sensitive; a better wheel may do better. |
| C35 | Which date control is best depends on the task. | Near dates: calendar beat text entry and drop-downs. General: list slower than typing, accuracy high for all. | US Census 2026 (n=1000), https://www.census.gov/library/working-papers/2026/adrm/rsm2026-08.html ; Census 2023, mobile, https://www.census.gov/library/working-papers/2023/adrm/rsm2023-11.html | STUDY [abstract] | 2026: near dates, not said to be phone only. Known dates such as a birthday: let people type. |
| C36 | Picker: for medium to long lists in an order people can predict; short list = menu; very long = searchable list. Coarser steps where possible (15 min instead of 1). Keep the picker in the same view. | rule | Apple HIG Pickers, https://developer.apple.com/design/human-interface-guidelines/pickers | GUIDELINE [full] | |
| C37 | Stepper: for few, small steps; the value must stand next to it; add a field when large changes are likely. | rule | Apple HIG Steppers, https://developer.apple.com/design/human-interface-guidelines/steppers | GUIDELINE [full] | |
| C38 | Toggle: works at once, no Save button. Label says what is true when it is on. State not by colour alone. An added "Off" next to it can be misread. | rule | NN/g, https://www.nngroup.com/articles/toggle-switch-guidelines/ ; Apple HIG Toggles, https://developer.apple.com/design/human-interface-guidelines/toggles | PRACTICE + GUIDELINE [full] | If the change needs "Submit", use a checkbox. |

## 7. Feedback: time

| id | Claim | Number / unit | Source, year | Evidence | Conditions and limits |
|---|---|---|---|---|---|
| C39 | Virtual button: recommended delay between touch and feedback. | vibration 5-50 ms, sound 20-70 ms, picture 30-85 ms. Judged quality fell clearly between 70 and 100 ms (vibration, sound) and between 100 and 150 ms (picture). 300 ms worst for all. | Kaaresoja, Brewster, Lantz, ACM TAP 2014, https://doi.org/10.1145/2611387 [abstract]; method in Kaaresoja's thesis, 2016, https://theses.gla.ac.uk/7075/ [full] | STUDY n=24 | Laboratory, button simulator held in the hand, 23 of 24 were Nokia staff. Best measured replacement for the old "100 ms". |
| C40 | People notice delay on a tap at about 60-70 ms, on a dragged object far earlier. | Tap: 64 ms average (20-100 by person); drag: 6 ms average (2.4-11.4); later study: tap 69 ms, drag 11 ms | Ng et al. 2012 and Jota et al. 2013, reported in Kaaresoja's thesis (C39); Deber et al. 2015, https://doi.org/10.1145/2702123.2702300, reported in https://arxiv.org/html/2408.02525v1 | STUDY [second-hand] | Special fast screens and a comparison with 1 ms. "Can notice" is not "is disturbed". Finger dragging was performed worse as delay grew, worst with small or far targets (Jota abstract). |
| C41 | The three limits 0.1 / 1 / 10 s. | 0.1 s = feels immediate; 1 s = flow of thought holds; 10 s = attention holds | Nielsen 1993, https://www.nngroup.com/articles/response-times-3-important-limits/ | OPINION with roots in Miller 1968 and Card 1991 [full] | Old rule of thumb for computers in general; not measured on phones. Order of magnitude is right, the first limit is generous for touch (C39, C40). |
| C42 | On the move attention breaks earlier than 10 s. | continuous attention on the phone 4-8 s in the street, about 14 s in the laboratory; up to 8 looks away while one page (avg 16 s) loaded | Oulasvirta et al., CHI 2005, https://www.interruptions.net/literature/Oulasvirta-CHI05-p919-oulasvirta.pdf | STUDY n=28 [full] | Keypad phones, slow network, 2005. The "4-second" title describes hard situations, not all use. |
| C43 | Web target: next picture after a tap. | good up to 200 ms, poor above 500 ms (75th percentile of visits) | web.dev INP, updated 2025, https://web.dev/articles/inp | GUIDELINE [full] | A target that real sites can reach, set with regard to weak devices, not a limit of perception. The older RAIL model asked for 100 ms (https://web.dev/articles/rail). The two therefore do not contradict each other. |
| C44 | Always give a custom button a pressed look, otherwise people wonder whether the touch was accepted. | rule | Apple HIG Buttons, https://developer.apple.com/design/human-interface-guidelines/buttons | GUIDELINE [full] | |

## 8. Animation

| id | Claim | Number / unit | Source | Evidence | Conditions |
|---|---|---|---|---|---|
| C45 | Short. Too long is the usual mistake. | small feedback about 100 ms; large change such as a sheet 200-300 ms; 400 ms is very slow; 500 ms feels like a drag. Leaving a bit faster than entering (300 in, 200-250 out). | NN/g 2020, https://www.nngroup.com/articles/animation-duration/ | PRACTICE [full], no experiment | |
| C46 | Material 3 offers 16 steps. | short 50-200 ms, medium 250-400, long 450-600, extra long 700-1000 | https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md | GUIDELINE [full] | Longer than NN/g advises; meant for large areas. Rule in both: longer distance = longer time. |
| C47 | Do not make people wait for an animation; let them interrupt it; avoid motion on frequent actions. | rule | Apple HIG Motion, https://developer.apple.com/design/human-interface-guidelines/motion | GUIDELINE [full] | |
| C48 | Respect "reduce motion". Motion started by the user must be possible to switch off. | WCAG 2.3.3, AAA | https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html | STANDARD [full] | Can cause nausea, dizziness, migraine. |

## 9. Vibration and sound

| id | Claim | Number / unit | Source | Evidence | Conditions |
|---|---|---|---|---|---|
| C49 | Vibration can improve typing on glass, close to real keys ... | significant gain in accuracy and speed, still and in a train | Hoggan, Brewster, Johnston, CHI 2008, https://doi.org/10.1145/1357054.1357300 | STUDY, n not in the abstract [abstract] | Devices of 2008. |
| C50 | ... but a later study found no significant effect, and nearly half of the people asked wanted neither sound nor vibration. | 29.9 words/min without, 28.7 with vibration, difference not significant; a little over one third wanted vibration only | Castellucci & MacKenzie 2013, https://www.yorku.ca/mack/mhci2013d.html | STUDY n=12; poll n=92 in online forums [full] | Why different from C49: other phones, other measures, people used to touch by 2013. Conclusion: a comfort option, not a requirement. |
| C51 | "Less is more": subtle for frequent events, stronger for important ones; a buzzy vibration is worse than none. | key click 10-20 ms; a cheap motor rings on for 20-50 ms | Android, https://developer.android.com/develop/ui/views/haptics/haptics-principles (Oct 2026) | GUIDELINE [full] | |
| C52 | Give each vibration one meaning, combine it with picture or sound, make it possible to switch off. | rule | Apple HIG Haptics, https://developer.apple.com/design/human-interface-guidelines/playing-haptics | GUIDELINE [full] | |
| C53 | Web page on Android: `navigator.vibrate()` works in Chrome and Samsung Internet, needs an earlier touch on the page, may be mute in silent or do-not-disturb mode. Firefox removed it in version 129. | on/off times in ms only, no strength | W3C, status 2026, https://www.w3.org/TR/vibration/ ; MDN, https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate ; support table https://github.com/Fyrd/caniuse/blob/main/features-json/vibration.json | STANDARD draft + reference [full] | W3C text: not expected to become a Recommendation in its present form. |
| C54 | Web page on iPhone: no vibration API; WebKit opposes it. Only exception: the native switch `<input type="checkbox" switch>` gives a tap feeling when the user operates it (Safari 18, iOS 18). | - | https://webkit.org/blog/15865/webkit-features-in-safari-18-0/ ; W3C as C53 | PLATFORM [full] | Libraries that triggered it by script: one library says it stopped with iOS 26.5 (https://unpkg.com/ios-haptics@3.1.1/README.md). Apple's 26.5 notes do not mention it. WebKit bug 285120 (fixed, Jan 2025) says it should need a user's touch. So: never carry information by vibration on the web. |
| C55 | Sound: silent mode must silence non-essential sounds; do not stop the user's music. | rule | Apple HIG Playing audio, https://developer.apple.com/design/human-interface-guidelines/playing-audio | GUIDELINE [full] | On the web, sound is generally blocked until the first touch: https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay |
| C56 | Click sounds irritate, also other people nearby. | 7 of the poll's commenters called them annoying | Castellucci & MacKenzie 2013 (C50) | STUDY, comments [full] | Self-selected forum users. |

## 10. Preventing errors, undo, confirmation

| id | Claim | Number / unit | Source | Evidence | Conditions |
|---|---|---|---|---|---|
| C57 | No alert for common actions that can be undone, even deleting. An alert for uncommon destructive actions that cannot be undone. | rule | Apple HIG Alerts, https://developer.apple.com/design/human-interface-guidelines/alerts | GUIDELINE [full] | NN/g agrees: https://www.nngroup.com/articles/confirmation-dialog/ (reviewed 2026) |
| C58 | People get used to dialogs, and the habit carries over to important dialogs that look similar. | lower attention and lower adherence to a warning never seen before | Vance et al., SOUPS 2019, https://par.nsf.gov/servlets/purl/10176924 | STUDY, online experiment [abstract and introduction] | Security warnings on computers. The effect depends on similar look: the rare, dangerous question should look different. |
| C59 | Making people do something with the important text (not only colouring it) helps against habit. | 2 to 3 times more likely to decide correctly | Bravo-Lillo et al., SOUPS 2013, https://microsoft.com/en-us/research/wp-content/uploads/2016/02/a6_Bravo-Lillo.pdf | STUDY, 3 online experiments [abstract and parts] | Costs time each time; keep for the rare, dangerous case. |
| C60 | Text of a confirmation: name the thing and the consequence; buttons with verbs ("Delete file" / "Keep file"), not Yes/No or OK; no destructive default. | rule | NN/g (C57); Apple HIG Alerts and Buttons | PRACTICE + GUIDELINE [full] | |
| C61 | Legal, money, data and tests: reversible, or checked, or confirmed. One of the three is enough. | WCAG 3.3.4, AA | https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html | STANDARD [full] | |
| C62 | Undo: say what will be undone, show the result, allow several steps. Standard iOS: shake, three-finger swipe left. | rule | Apple HIG Undo and redo, https://developer.apple.com/design/human-interface-guidelines/undo-and-redo | GUIDELINE [full] | The shake is hidden and not enough alone (C24). |
| C63 | A message with Undo must stay long enough. Sources disagree. | Android library defaults: 1.5 s short, 2.75 s long. Flutter, citing Material 3: a message with an action stays until dismissed. Apple: avoid controls that vanish on a timer. | https://github.com/material-components/material-components-android/blob/master/lib/java/com/google/android/material/snackbar/SnackbarManager.java ; https://docs.flutter.dev/release/breaking-changes/snackbar-with-action-behavior-update ; Apple HIG Accessibility (C25) | PLATFORM + GUIDELINE [full] | The later rule wins for messages that carry an action. If it vanishes, keep a second way back (trash, history). WCAG 2.2.1 (A) on time limits points the same way. |

## 11. Buttons that cannot be used right now

| id | Claim | Source | Evidence | Conditions |
|---|---|---|---|---|
| C64 | Avoid disabled buttons: poor contrast, no reason given, people think it is broken. Keep the button active and explain when it is pressed. | GOV.UK, https://design-system.service.gov.uk/components/button/ ; USWDS 2023, https://github.com/uswds/uswds/wiki/Disabled-States-Research-Findings-2023 | GUIDELINE; USWDS is a literature review, no user test [full] | Allowed by USWDS: while a request is running; to show that an option exists but is not free now (a taken date). Then say why, in text beside it. Phones have no hover, so a tooltip on hover never appears. |
| C65 | Show when a command cannot be carried out, and why. | Apple HIG Feedback, https://developer.apple.com/design/human-interface-guidelines/feedback | GUIDELINE [full] | |
| C66 | People double-tap ordinary buttons (habit, no quick feedback, tremor). Ignore the second one for actions that send. | GOV.UK (C64) | PRACTICE: seen in a real service, invitations were sent twice [full] | First give quick feedback, then add the block. |

## 12. Waiting, empty, error

| id | Claim | Number / unit | Source | Evidence | Conditions |
|---|---|---|---|---|---|
| C67 | Under 1 s show nothing special (a flash disturbs). 2-10 s: spinner or skeleton. Over 10 s: progress with an estimate and a way to stop. | s | NN/g, https://www.nngroup.com/articles/skeleton-screens/ ; Nielsen 1993 (C41) | PRACTICE [full] | "Nothing special" concerns the loader; the pressed look must still come at once. |
| C68 | Skeleton screens are not proven better than spinners. | Skeleton scored higher on average, but no comparison was significant; first-time users found the article faster with the spinner | Mejtoft et al., ECCE 2018, https://doi.org/10.1145/3232078.3232086 | STUDY, n not in abstract [abstract] | Often quoted as proof for skeletons; the abstract says it is not. A company test (Viget 2017, n=136) is reported to show the opposite; the page refused access, so not checked. |
| C69 | Doing something shortens the felt wait compared with reading. | doing something or a plain progress bar was judged shorter than reading; doing and reading were more enjoyable than the bar | van Nimwegen & van Rijn 2022, https://doi.org/10.1145/3552327.3552329 | STUDY n=410, mobile website [abstract] | "Longer waits". |
| C70 | Progress bar: honest, moving, steady pace, in the same place, with Cancel where harmless. | rule | Apple HIG Progress indicators, https://developer.apple.com/design/human-interface-guidelines/progress-indicators | GUIDELINE [full] | "90 % in 5 seconds and the last 10 % in 5 minutes" feels deceptive. |
| C71 | Error message: beside the cause, plain words, what happened, what to do now; keep what was typed; do not blame; not before the person has finished. | rule | NN/g, https://www.nngroup.com/articles/error-message-guidelines/ ; WCAG 3.3.1 (A) and 3.3.3 (AA) | PRACTICE + STANDARD [full] | |
| C72 | Empty state: say that it is empty and why, what will appear here, and give the first step. Never show "nothing found" while still loading. | rule | NN/g, https://www.nngroup.com/articles/empty-state-interface-design/ | PRACTICE [full] | |
| C73 | Status messages must reach screen readers without moving the focus. | WCAG 4.1.3, AA | https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html | STANDARD [full] | |

## 13. Popular rules and what the original says

- **"Doherty threshold: 400 ms"** (often quoted for any interface). The brief by Doherty & Thadhani (IBM, 1982, https://jlelliotton.blogspot.com/p/the-economic-value-of-rapid-response.html, a copy) speaks of response "below one second". Its example compares 3 s with 0.3 s: 180 against 371 transactions per hour, programmers at mainframe terminals. I found no 400 ms limit in that text.
- **"0.1 / 1 / 10 seconds"**: 1968-1993, reasoned rules of thumb, not a touch experiment. See C39-C42.
- **"Skeleton screens feel faster"**: see C68.
- **"4-second bursts"**: true for walking in a busy street with a 2005 phone, see C42.
- **"60 fps / 16 ms"** in RAIL is a frame budget, not a limit for reaction to touch.

## 14. Looked for and not found

1. A study of which gestures ordinary, experienced phone users discover alone (long press, double tap, two fingers), with percentages. Only first-time older users (C1), usage data (C3) and observation (C4).
2. A phone study that compares knob, slider, stepper and typing directly. C32 is a table, real against virtual.
3. A controlled experiment of undo against confirmation (time, losses). The advice rests on habituation studies plus expert rules.
4. A controlled test of disabled against explaining buttons on phones. USWDS and GOV.UK rely on review and practice.
5. A measured rate of accidental Back swipes in apps. Google names the problem without a rate.
6. An experiment for the best animation length on phones; the ms values are practice.
7. The full text of Deber 2015, Jota 2013, Ng 2012, Hoggan 2008, Mejtoft 2018, Funke 2016, Toepoel 2018 (paywall). Marked in the tables.
8. Material 3 web pages (m3.material.io) could not be read by the tools (built by script). Google's own code repository, Android documentation and Flutter notes were used instead.
9. Apple's own statement that iOS 26.5 changed the switch vibration.
10. A percentage of users who switch vibration off, from a representative sample.

## 15. Important, seems to belong to nobody

- **Interruptions:** call, app switch, screen lock, reload. Is the half-done state kept? (With C42, this happens constantly.)
- **The finger hides what it moves:** value read-outs, magnifier, offset. Partly here (C29), partly touch-target subject.
- **Several touches at once:** a resting second finger or palm, and holding the phone while the other hand drags.
- **Wet or cold fingers, gloves, screen protector, cracked glass.**
- **In-app browsers** (page opened inside a chat app): own gestures and bars, partly other rules.
- **Right-to-left languages:** slider, swipe and Back directions mirror.
- **Screen readers take over the gestures:** swipe and double tap get another meaning; custom drag areas may become unusable.
- **Users' own settings:** long-press time, reduce motion, vibration off, 3-button navigation instead of gestures. The interface should ask the system for them.
