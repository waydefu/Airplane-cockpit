# D. Reading, seeing and the device (phone interfaces of any kind)

Accessed 2026-12-25. "Opened" = I read the source or its database abstract myself. Evidence grade: study / standard / guideline / practice / opinion.
Items marked (ABSTRACT) were read as abstract only; (DERIVED) = my own arithmetic from cited numbers, not a published finding.
Units: pt = Apple point, sp/dp = Android, px = CSS px. All three are nominally about 1/160 inch (0.16 mm) on a phone, but the real size varies by device.

## 1. Text size

| id | claim | evidence, conditions | source |
|---|---|---|---|
| D01 | iOS: default text 17 pt, minimum 11 pt. Thin custom fonts need more than that. | guideline, current; same table in Accessibility page | https://developer.apple.com/design/human-interface-guidelines/typography |
| D02 | iOS Body is 17 pt on 22 pt leading at default; user range 14 to 23 pt standard, 28 pt and up in the accessibility sizes. Caption 2 stays 11 pt at small settings, never lower. | guideline, spec table | same |
| D03 | Material 3: body 16/24 (large), 14/20 (medium), 12/16 (small); labels 14/20, 12/16, 11/16 sp. Smallest role = 11 sp. | guideline, token files by Google (m3.material.io itself is script-only, so read from Google's repositories) | https://github.com/material-components/material-components-android/blob/master/docs/theming/Typography.md ; https://github.com/material-components/material-web/blob/main/tokens/versions/v0_192/_md-sys-typescale.scss |
| D04 | Reading speed is at its maximum when the x-height covers about 0.2 to 2 degrees; below 0.2 degrees (12 arcmin, 1.4 mm at 40 cm; about 9 pt print in Times) speed falls quickly. | review of studies, 2011; normal vision, Latin, good contrast | https://legge.dl8.umn.edu/sites/legge.psych.umn.edu/files/2020-08/Legge%20Bigelow%202011%20Does%20size%20matter%20for%20reading%3F%20A%20review%20of%20findings%20from%20vision%20science%20and%20typography.pdf |
| D05 | (DERIVED) With the review's mean x-height ratio 0.46, nominal 0.16 mm per unit and 36 cm distance: 16 units = 11 arcmin, 17 = 12, 14 = 10, 11 = 8. So 16 to 17 sits right at the edge of full reading speed; 11 to 12 is below it and fits short labels only. | arithmetic, not a study | from D04, D06 |
| D06 | People hold phones at 36.2 cm (messages, n=129) and 32.2 cm (web, n=100); range 17.5 to 60 cm. A newer study: 37.1 and 36.1 cm; presbyopes 41/40 cm vs non-presbyopes 34/34 cm (n=53 / 107). | studies 2011 and 2025 (ABSTRACT); own phones | https://pubmed.ncbi.nlm.nih.gov/21499163/ ; https://doi.org/10.1111/opo.13410 |
| D07 | "Use 18 pt or larger": eye tracking, n=104, sizes 10 to 26 pt, line spacing 0.8 to 1.8, Arial, Wikipedia. Fixations got shorter as size grew; comprehension better at 18 and 26; spacing 0.8 and 1.8 marginally worse. | study 2016 (ABSTRACT). Long articles on a website, not phones: do not copy the number to a phone, where the eye is closer | https://doi.org/10.1145/2858036.2858204 |
| D08 | Larger text did NOT compensate for walking: reading got slower, and 120/140 % text gave no gain because of extra scrolling. Larger TARGETS did help (+40 % size almost cancelled the walking effect). | study 2010, n=16, small phone of that time | https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf |
| D09 | One or two words read at a glance: 4 mm beats 3 mm; lowercase needed 26 % more time than uppercase; condensed 11.2 % more than regular width. Bigger is what counts; does not justify all-caps for sentences. | study (Sawyer, Dobres et al., MIT AgeLab) as reported by NN/g; participant number not on that page | https://www.nngroup.com/articles/glanceable-fonts/ |
| D10 | Older adults prefer larger text, but there is a size beyond which readability falls again. | systematic review 2022 (ABSTRACT) | https://doi.org/10.3389/fpsyg.2022.931646 |

Disagreement: D01/D03 allow 11, D04/D05 say 11 is below full reading speed. Both can be right: the platforms speak of a lowest legible label, the vision studies of continuous reading.

## 2. Chinese text (Traditional where possible)

| id | claim | evidence, conditions | source |
|---|---|---|---|
| D11 | The smallest readable size of Chinese characters was 4.68 (simple) to 5.99 arcmin (complex) against 3.4 to 3.7 for Latin capitals, i.e. 1.3 to 1.8 times larger; single hardest sampled character 6.90. | study 2007, 6 observers (acuity part) + 26 (defocus); Simplified set, single characters, best contrast. Threshold, not comfort | https://doi.org/10.1167/iovs.06-1195 (read as PDF at the author's site czgclinic.pku.edu.cn) |
| D12 | (DERIVED) At 36 cm a 12-unit Chinese character is about 18 arcmin, only 2.6 times the threshold of the hardest sampled one; at 17 units 3.7 times. Hence: Chinese at 11 to 12 is a risk; treat 16 to 17 as body, 14 as secondary. Traditional has more strokes than the tested set, so the margin is smaller still. | arithmetic + judgement | from D06, D11 |
| D13 | China's senior-friendly app rule (2021): main text at least 18 dp/pt in senior mode; app must let text reach at least 30 dp/pt; line spacing at least 1.3; sans-serif advised; contrast 4.5:1 (3:1 above 18). Mobile web: offer at least one large size of 18 dp/pt or more. | official norm, Simplified Chinese, seniors. Read in the Shanghai 2021 edition and a hosted copy of the national annexes, not on the ministry's site | https://www.sheitc.sh.gov.cn/cmsres/6b/6bde84892eb143258aa38e79afcac8b0/cde2c764215080660302af0d10f8e55d.docx |
| D14 | On a 5.5-inch phone with free viewing distance, size of Traditional characters did not significantly change reading performance: people move the phone. | study (Huang and Li 2017); SEARCH SUMMARY ONLY, publisher page not reachable | https://doi.org/10.1007/978-3-319-58536-9_3 |
| D15 | Larger Chinese size and spacing are preferred by older people, but the largest settings gave more errors and slower reading. | study, Hou et al., online 2018 (ABSTRACT); numbers behind paywall | https://www.cambridge.org/core/journals/ageing-and-society/article/abs/larger-chinese-text-spacing-and-size-effects-on-older-users-experience/C2F98C618E5630B055783C2BC999A809 |
| D16 | Line length: 10 characters minimum, books 17 to 40, horizontal maximum 48. WCAG 1.4.8 (AAA): 40 for CJK, 80 for others. | W3C Group Note Draft of 4 Nov 2026 (typesetting practice, not an experiment); standard | https://www.w3.org/TR/clreq/ ; https://www.w3.org/TR/WCAG22/ |
| D17 | Line gap 50 to 100 % of the character size = line height 1.5 to 2.0. More than one full character gives no further benefit; short lines or small text may take less. | same note | https://www.w3.org/TR/clreq/ |
| D18 | On-screen Chinese proofreading: best trade-off of time and errors at 36 characters per line and 1.5 line spacing. | study 2014 (ABSTRACT), desktop screen | https://doi.org/10.1177/0018720813499368 |
| D19 | No comma, full stop, closing bracket or closing quote at the start of a line; no opening bracket/quote at the end. Taiwan and Hong Kong centre commas and stops in the square, the Mainland puts them in the corner: choose a TC font and mark the language. | W3C note | https://www.w3.org/TR/clreq/ |
| D20 | Stroke width helps small Japanese text up to 10 to 15 % of the character size, then no more. | study 2017 (ABSTRACT), Japanese, reading aloud, n not given in abstract | https://www.jstage.jst.go.jp/article/jieij/101/10/101_474/_article/-char/en |
| D21 | Subtitles in Traditional Chinese: 16 characters per line, 2 lines, up to 9 characters per second for adults (7 for children). | practice, Netflix; usable as an upper bound for text that disappears by itself | https://partnerhelp.netflixstudios.com/hc/en-us/articles/215994807-Chinese-Traditional-Timed-Text-Style-Guide |

(DERIVED) A phone 360 to 390 units wide with 16-unit margins holds about 20 to 22 Chinese characters of 16 to 17 units: inside the 17 to 40 range. In landscape a full-width line gives 45 to 50: limit the column.

## 3. Weight, line height, Latin line length

| id | claim | evidence | source |
|---|---|---|---|
| D22 | Avoid Ultralight, Thin and Light; use Regular to Bold. Avoid tight leading for three or more lines. | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/typography |
| D23 | Layout must survive a user setting line height 1.5, paragraph spacing 2, letter spacing 0.12, word spacing 0.16 em without loss (AA). This is a tolerance test, NOT a recommended style, although often quoted so. | standard, WCAG 2.2 SC 1.4.12; web content; scripts without a property are exempt from it | https://www.w3.org/TR/WCAG22/ |
| D24 | WCAG 1.4.8: line spacing at least 1.5, not justified, at most 80 characters; level AAA, and a user mechanism suffices. | standard | same |
| D25 | Short lines helped readers with dyslexia: reading 27 % faster on a small device, less than half the backward jumps. | study 2013, high-school students with dyslexia; not proof for everyone | https://doi.org/10.1371/journal.pone.0071161 |
| D26 | Myth check "mobile comprehension is half of desktop": Singh et al. (2010, privacy policies) found a loss; NN/g repeated it with 276 participants, 1,629 article readings: no practical difference (+3 points on phone), but hard texts took about 30 ms per word longer. Consequence: plain wording matters more on a phone. | study, NN/g 2016 | https://www.nngroup.com/articles/mobile-content/ |

## 4. Contrast, WCAG and APCA

| id | claim | evidence | source |
|---|---|---|---|
| D27 | Text 4.5:1; large text (18 pt = about 24 px, or 14 pt bold = about 18.5 px) 3:1. AAA: 7:1 and 4.5:1. No rounding: 4.499 fails. Large for CJK means "equivalent size", not a defined number. | standard. Ratio was derived from 20/40 vision, so it is a floor for indoor viewing, says nothing about sun | https://www.w3.org/TR/WCAG22/ ; https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html |
| D28 | Icons, control outlines and states needed to recognise a control: 3:1 against neighbours. | standard SC 1.4.11 | https://www.w3.org/TR/WCAG22/ |
| D29 | Apple: never below 4.5:1, aim for 7:1 with custom colours, above all for small text (stated in the dark mode page). | guideline | https://developer.apple.com/design/human-interface-guidelines/dark-mode |
| D30 | Android: 4.5:1 below 18 sp (below 14 sp bold), else 3:1. | guideline | https://developer.android.com/guide/topics/ui/accessibility/apps |
| D31 | State of APCA: not part of any standard. WCAG 3 Working Draft of 10 Sept 2026 says the contrast algorithm is "yet to be determined" (assumes size/weight will matter). APCA was exploratory and left the draft in July 2023. Apple's HIG nevertheless names it as a popular second measure. | standard draft opened; history from A. Roselli, April 2026 | https://www.w3.org/TR/wcag-3.0/ ; https://adrianroselli.com/2026/04/wcag3-contrast-as-of-april-2026.html ; https://developer.apple.com/design/human-interface-guidelines/accessibility |
| D32 | Low contrast is the most common detectable error: 83.9 % of one million home pages, Feb 2026 (79.1 % in 2025). | automated survey; home pages, not only phones | https://webaim.org/projects/million/ |

Practical: pass WCAG 2.2, use APCA only as an additional check for thin or dark-mode text.

## 5. Dark interfaces

| id | claim | evidence | source |
|---|---|---|---|
| D33 | Dark text on light is read better; the advantage grows linearly as size shrinks (8, 10, 12, 14 pt tested). Authors: avoid light-on-dark with small text. | study, Human Factors (online 2013, print 2014) (ABSTRACT), proofreading, normal sight | https://doi.org/10.1177/0018720813515509 |
| D34 | Same advantage for young (18 to 33) and older (60 to 85) adults. | study 2013 (ABSTRACT; ages via NN/g) | https://doi.org/10.1080/00140139.2013.790485 |
| D35 | At a glance: light-on-dark was worst in near-darkness; in daylight-like light polarity made no difference. So dark mode is not "better at night" for reading. | study 2017 (ABSTRACT) | https://doi.org/10.1016/j.apergo.2016.11.001 |
| D36 | Against: 7 of 7 readers with cloudy eye media (e.g. cataract) read faster light-on-dark (Legge 1985, via NN/g). A 2025 dashboard eye-tracking study found dark better at medium task difficulty and lower felt workload. | small/other task | https://www.nngroup.com/articles/dark-mode/ ; https://imotions.com/blog/publications/an-eye-tracking-study-on-the-effects-of-dark-and-light-themes-on-user-performance-and-workload/ |
| D37 | Use: of 115 phone users about 1/3 dark, 1/3 light, 1/3 both. People expect the system setting to decide; Apple advises against an app-own switch. | survey NN/g; guideline Apple | https://www.nngroup.com/articles/dark-mode-users-issues/ ; https://developer.apple.com/design/human-interface-guidelines/dark-mode |
| D38 | Battery: dark saved 67 % at full brightness, only 14 % at 30 %. | Purdue study as reported by NN/g; OLED | same NN/g |

Consequence: follow the system; where the interface must be dark (video, camera, night), make small text larger and a little heavier instead of dimmer.

## 6. Sun and bright surroundings

| id | claim | evidence | source |
|---|---|---|---|
| D39 | The bright SURROUNDINGS, not only reflections, reduce what can be told apart. Between surround 35 and 2000 cd/m2 the just-noticeable difference grew about 60 % at the light end (L*=95); differences among near-whites suffer most. | study 2026, n=36, laboratory, colour patches on a phone, not text | https://cs.uwaterloo.ca/~dvogel/gi2026/papers/1075b.pdf |
| D40 | Test in sun and in the dark; in bright surroundings colours look darker and more muted. | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/color |

Consequence: never show borders or states only by pale grey on white; aim for 7:1 if used outdoors (judgement; no phone-reading study in sun found).

## 7. Text over pictures, video, moving scenes

| id | claim | evidence | source |
|---|---|---|---|
| D41 | Contrast must hold at the WORST place of the worst picture. Means: half-transparent plate, gradient, blur, shadow or outline. In one example a 30 % black box was not enough for 3:1 (large text), 50 % was; compare D42. | practice NN/g (2015, reviewed 2026); W3C failure F83 | https://www.nngroup.com/articles/text-over-images/ ; https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html |
| D42 | (DERIVED) White text on a black plate over pure white needs plate opacity of about 54 % for 4.5:1 and 65 % for 7:1 (sRGB blending); 42 % for 3:1. | arithmetic with the WCAG formula, see note at the end | - |

## 8. Colour vision

| id | claim | evidence | source |
|---|---|---|---|
| D43 | Red-green deficiency: about 8 % of men and 0.4 % of women of European origin; 4 to 6.5 % of Chinese and Japanese men. | review 2012 (ABSTRACT) | https://doi.org/10.1364/JOSAA.29.000313 |
| D44 | Never colour alone; add shape, text or icon (level A). Apple names red-green and blue-orange as hard pairs. | standard SC 1.4.1; guideline | https://www.w3.org/TR/WCAG22/ ; https://developer.apple.com/design/human-interface-guidelines/accessibility |

## 9. Numbers that change

| id | claim | evidence | source |
|---|---|---|---|
| D45 | Use equal-width digits (font-variant-numeric: tabular-nums) so that the number does not jump sideways; needs a font that has them. Reserve room for the longest value (judgement). | technical reference; no reading study found | https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric |
| D46 | Information that updates by itself beside other content must be pausable, hideable or have adjustable rate, unless essential (level A). | standard SC 2.2.2 | https://www.w3.org/TR/WCAG22/ |
| D47 | Short state messages must reach a screen reader without moving focus. | standard SC 4.1.3 | https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html |

## 10. Wording

| id | claim | evidence | source |
|---|---|---|---|
| D48 | Button = verb saying what happens ("Send", "Add to Cart"); fewest words; same word for the same thing; "tap", not "click". | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/writing |
| D49 | Name the action instead of "OK". | practice NN/g; GOV.UK says the same: text describes the action | https://www.nngroup.com/articles/ok-cancel-or-cancel-ok/ ; https://design-system.service.gov.uk/components/button/ |
| D50 | People see about the first 2 words (tested as first 11 characters) of a list item. Best link: 85 % knew the target from 11 characters; for 35 % of links nobody had an idea. Put the distinguishing word first. | study NN/g 2009; English, desktop web lists; no number of participants on the page | https://www.nngroup.com/articles/first-2-words-a-signal-for-scanning/ |
| D51 | Do not put a timer on messages people need; prefer an explicit dismissal. | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/accessibility |

Verb first in Chinese: no study found; the guideline carries over naturally because Chinese commands start with the verb (judgement).

## 11. User text size

| id | claim | evidence | source |
|---|---|---|---|
| D52 | 18 % of users of one large iPhone app had text larger than default (March 2026); Display Zoom only 1.9 %. Dutch research: more than a fifth enlarge text on both systems. The W3C explainer cites about 37 % (Android) and 34 % (iOS) with ANY change, up or down. | practice data; one developer, one country (2023); self-selected | https://www.david-smith.org/blog/2026/03/12/display-zoom-stats/ ; https://appt.org/en/stats/font-size ; https://drafts.csswg.org/css-env-1/explainers/env-preferred-text-scale.md |
| D53 | Text must grow to 200 % without loss (AA). Android 14+ scales to 200 %, non-linearly (large text grows less): use sp also for line height, never add sp values. | standard; platform | https://www.w3.org/TR/WCAG22/ ; https://developer.android.com/about/versions/14/features |
| D54 | At large sizes: stack instead of side by side, fewer columns, wrap instead of cutting off, scale meaningful icons; tab titles need not grow as much. | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/typography |
| D55 | WEB DIFFERS: the system text size normally has NO effect on pages in Safari iOS, and usually none in Chrome Android. Browser page zoom does. A web page needs its own size control or the new env(preferred-text-scale) (proposal; support not checked). Android WebView in an app does scale text. | W3C CSSWG explainer | https://drafts.csswg.org/css-env-1/explainers/env-preferred-text-scale.md |
| D56 | Do not forbid zoom (user-scalable=no): fails people with low vision; WCAG requires 200 %, MDN advises 500 %. | standard/reference | https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport |

## 12. Shape of the screen, bars, orientation

| id | claim | evidence | source |
|---|---|---|---|
| D57 | Width classes on Android: under 600 dp = 99.96 % of phones in portrait. HEIGHT under 480 dp = 99.78 % of phones in landscape. So phone landscape = a height problem. | platform data | https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes |
| D58 | Lay out by available space, not by device type or orientation. | guideline Apple, Android | https://developer.apple.com/design/human-interface-guidelines/layout |
| D59 | Do not lock to one orientation unless essential (AA). Android 16+ ignores locks on displays of 600 dp or wider (small side); from target 37 no opt-out. Phones below that are not affected. | standard; platform | https://www.w3.org/TR/WCAG22/ ; https://developer.android.com/about/versions/16/behavior-changes-16 ; https://developer.android.com/about/versions/17/behavior-changes-17 |
| D60 | 1,330 devices: landscape time is mostly short bursts (e.g. typing), except media apps, which are mostly used in landscape. | study 2013 (ABSTRACT); old phones | https://doi.org/10.1145/2493190.2493230 |
| D61 | Background goes to the edges, text and controls stay inside the safe area. In landscape the insets move to left and right. Safe area is not a margin: use max(margin, inset). | guideline + platform | https://webkit.org/blog/7929/designing-websites-for-iphone-x/ ; https://developer.android.com/design/ui/mobile/guides/layout-and-content/edge-to-edge |
| D62 | Android: edge-to-edge is forced for apps targeting 15, no opt-out when targeting 16. Keep taps and drags out of the system gesture zones. | platform | https://developer.android.com/about/versions/15/behavior-changes-15 ; .../16/behavior-changes-16 |
| D63 | Web: 100vh is taller than the visible area while browser bars show. svh = bars shown, lvh = bars hidden, dvh = current. Chrome 108, Safari 15.4, Firefox 101. Put must-see controls inside 100svh; dvh changes while scrolling. | platform | https://web.dev/blog/viewport-units ; https://github.com/mdn/browser-compat-data |
| D64 | Chrome on Android from 135 (Feb 2025 guide) draws under the gesture bar; bottom bars need env(safe-area-inset-bottom). | platform | https://developer.chrome.com/docs/css-ui/edge-to-edge |
| D65 | Safari iOS 26 changed the bars; several WebKit bug reports about fixed bottom elements and dvh. Not verified one by one: test on a real device. | bug reports (search result level) | https://bugs.webkit.org/show_bug.cgi?id=300965 |

## 13. Keyboard

| id | claim | evidence | source |
|---|---|---|---|
| D66 | By default the keyboard covers the page: only the visual viewport shrinks (Safari iOS always; Chrome Android since 108). Fixed bottom buttons are hidden, viewport units do not change. Chrome: interactive-widget=resizes-content; else the visualViewport API. | platform 2022 | https://developer.chrome.com/blog/viewport-resize-behavior |
| D67 | iOS zooms in when a field with text smaller than 16 px gets focus; engine constant is 16. The present main branch skips zooms that would change scale by less than 10 %. | source code of WebKit (Dec 2026); released versions may differ | https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/API/ios/WKWebViewIOS.mm |
| D68 | Give each field the matching keyboard (number, e-mail, URL). | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/virtual-keyboards |

## 14. Small phones, foldables, one hand

| id | claim | evidence | source |
|---|---|---|---|
| D69 | Must work at 320 px width without sideways scrolling (AA; maps, video, games, tables excepted). | standard SC 1.4.10 | https://www.w3.org/TR/WCAG22/ |
| D70 | Zoomed displays: most on small iPhones (SE 4.9 %, mini 4.6 %) and large ones; zoom shrinks the usable units further. | practice data 2026 | https://www.david-smith.org/blog/2026/03/12/display-zoom-stats/ |
| D71 | iPhone Duo (Apple's foldable): outer screen wider and shorter; system bars move to the side; insets are asymmetric; keep key items off the fold; same functions in every pose; avoid big rearrangement when folding. | guideline Apple 2026 | https://developer.apple.com/design/human-interface-guidelines/designing-for-iphone-duo |
| D72 | Android foldables: inner screens are roughly 1:1 or 4:3; the fold may hide part of the display; state must survive folding and turning. | guideline | https://developer.android.com/develop/ui/compose/layouts/adaptive/foldables/learn-about-foldables ; https://developer.android.com/docs/quality-guidelines/core-app-quality |
| D73 | One-handed modes pull the top half down (iOS Reachability: swipe down at the bottom edge, portrait; Android one-handed mode). They sit in settings: a help for users, not an excuse for controls at the top. Do not use a downward swipe at the bottom edge for yourself. | platform help; second half judgement. Share of users: not found | https://support.apple.com/guide/iphone/reach-the-top-iph145eba8e9/ios ; https://support.google.com/accessibility/android/answer/12652418 |

## 15. Motion, screen readers, switches

| id | claim | evidence | source |
|---|---|---|---|
| D74 | Respect "reduce motion": replace slides and zooms by fades, no depth or blur animation, less bounce; never carry meaning by motion alone. Web: prefers-reduced-motion. | guideline; WCAG 2.3.3 (AAA) | https://developer.apple.com/design/human-interface-guidelines/accessibility ; https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion |
| D75 | "35 % of adults over 40 are sensitive to animation" is a distorted copy. The source measured 35.4 % with a failed balance test (US, 2001-04, n=5,086); it did not test animation. | study 2009 (ABSTRACT) | https://doi.org/10.1001/archinternmed.2009.66 |
| D76 | No more than 3 flashes in one second (level A). | standard SC 2.3.1 | https://www.w3.org/TR/WCAG22/ |
| D77 | 91.3 % of screen reader users use one on a phone; 58 % prefer an app to the web site for common tasks. | survey WebAIM, Dec 2023 / Jan 2024, n=1,539, self-selected | https://webaim.org/projects/screenreadersurvey10/ |
| D78 | Every control needs a spoken name and role; same reading order as the visual one; group related items; announce changes; hide decoration. Same work serves Switch Control and Voice Control. | guideline Apple, Android | https://developer.apple.com/design/human-interface-guidelines/voiceover ; https://developer.android.com/guide/topics/ui/accessibility/apps |
| D79 | Every gesture needs a visible button alternative. | guideline Apple | https://developer.apple.com/design/human-interface-guidelines/accessibility |

## 16. Web page or installed app

| topic | web page iOS | web page Android | web app on Home Screen | native app |
|---|---|---|---|---|
| system text size (D55) | no effect | usually none | not checked | yes, if text styles / sp are used |
| element full screen (D80) | not on iPhone (iPad only, with fixed overlay button) | yes, after a user tap | iPhone: standalone removes browser bars, status bar stays; Android manifest "fullscreen" hides system bars too | yes |
| lock orientation (D81) | no | yes (Chrome 38+, Firefox 144+) | manifest "orientation": not in Safari | yes on phones |
| vibration (D82) | no | Chrome yes, Firefox no | same | yes |
| keep screen on (D83) | 16.4+ | yes | iOS: works in standalone only from 18.4 | yes |

| id | claim | source |
|---|---|---|
| D80-D83 | table above | https://github.com/mdn/browser-compat-data (Element.requestFullscreen, ScreenOrientation.lock, Navigator.vibrate, WakeLock, manifest orientation); https://web.dev/learn/pwa/app-design |
| D84 | Since iOS 26 every site added to the Home Screen opens as a web app by default, manifest or not; the user can switch it off. | https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |
| D85 | Full screen: hide bars only when content is the focus, bring them back with a tap, keep essential controls. Do not end full screen on your own. If edge swipes cause accidental exits, native apps may ask for two swipes. | https://developer.apple.com/design/human-interface-guidelines/going-full-screen |

## Looked for and not found
- Any study that gives one best size for Traditional Chinese on a phone. Huang 2019 (Int J Ind Ergon, doi 10.1016/j.ergon.2018.10.002) and Huang, Rau and Liu 2009 (doi 10.1016/j.ergon.2008.09.004) exist; text not reachable. The "1.0 mm at 35 cm" threshold is quoted second-hand only.
- Study of reading text on a phone in real sunlight, light against dark theme.
- Limit on how fast a changing number may update and still be read. MIL-STD-1472 is often cited; text not reachable, FAA chapter 5 opened: no such number found.
- Experiment that isolates "verb first" on buttons, in English or Chinese.
- Study on numbers jumping (proportional vs equal-width digits).
- Origin of "light text on dark is bad for astigmatism"; share of people using one-handed modes; share of the screen covered by the keyboard in landscape.
- Taiwan's app accessibility test guide (Ministry of Digital Affairs): a search summary says 4.5:1 / 3:1 and 200 % text; the pages refused access, so not used as a claim.
- Visible height of current Safari/Chrome in landscape from an official source.
- A phone-reading experiment for Latin line length in adults without dyslexia. The usual "45 to 75 characters" was not traced.

## Seems to belong to nobody
- Legal duty (EU accessibility act, Taiwan and China rules): which apps must comply.
- Reading while moving, trembling or in a vehicle.
- Translation: same button in Chinese, English, German; length and wrapping.
- System interruptions: calls, notifications, battery saver, low brightness, heat dimming.
- Sound and vibration as second channel for people who cannot look.
- Control size at large text settings: when text doubles, who gives way?

Note to D42: plate of black with opacity a over white gives sRGB value 1-a; contrast of white = 1.05 / (L(1-a) + 0.05).
