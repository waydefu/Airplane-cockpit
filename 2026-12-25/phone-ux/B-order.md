# B. Order and clutter: what is on the screen at all

Research notes, general phone interfaces. Sources opened 2026-12-25 unless marked "abstract only" or "not opened".
Evidence words: **study** (measured, n given), **standard**, **guideline** (platform owner), **practice** (practitioner with own observations), **opinion**.

## 0. Short answer

1. Deciding what is visible matters more than styling. Hidden things are used less, later and less successfully (B1-B7).
2. "Fewer options" is not a law. Hick's law does not support it, and the choice-overload average effect is about zero (B10-B16). The real cost is **visual search**: about 0.08 s per item for a newcomer, nearly nothing for someone who knows the place (B11).
3. So: keep places fixed, group by meaning, make one thing dominant, label icons, and hide only what is rarely needed.
4. Clutter has two parts with two cures: things that do not belong (remove) and things that are badly arranged (reorganise) (B60).
5. One overlay at a time. No measured number of "allowed layers" was found; the limit of one is guideline plus small observational studies (B40-B44).

## 1. Visible against hidden navigation

| id | Finding / rule | Source, year | Evidence | Conditions |
|---|---|---|---|---|
| B1 | On phones hidden navigation was used in 57 % of cases, partly visible ("combo") navigation in 86 % (1.5 times). Desktop: hidden 27 %, visible 48 %, combo 50 %. | NN/g, Pernice & Budiu 2016, https://www.nngroup.com/articles/hamburger-menus/ ; method https://www.nngroup.com/articles/hidden-navigation-methodology/ | study, n=179 (80 phone, 99 desktop), 6 live web sites, remote, UK, Dec 2015 | Web sites, not apps. A fully visible bar was **not** tested on phones. Sites differed in more than the menu. |
| B2 | Hidden navigation: phone tasks 15 % slower than combo; desktop at least 39 % slower. | same | study | as B1 |
| B3 | Content discoverability more than 20 % lower when hidden; perceived difficulty +21 % against visible, +11 % against combo (phone and desktop pooled). | same | study | as B1. The often-quoted "cut almost in half" is the summary line for navigation *use*, mostly desktop, not the discoverability metric. |
| B4 | First use of the menu came about 2 s later on phone, 5-7 s on desktop. | same | study, only marginal (p<0.1) | weak result |
| B5 | Phone advice from the same study: 4 or fewer top-level links, show them all; more than 4, hide some and support the menu with in-page links. | same | practice, drawn from the study | the threshold 4 was not itself tested |
| B6 | Bottom bar instead of side menu: +9 % clicks overall, +30 % clicks on menu items; five entries instead of more raised reach of programmed content; no harm to retention. | Spotify via TechCrunch 2016, https://techcrunch.com/2016/05/03/spotify-ditches-the-controversial-hamburger-menu-in-ios-app-redesign/ | company A/B test told to press; no n, no error | iOS only; Spotify itself did not assume the same for Android. Clicks are not success. |
| B7 | Reports in the same direction: Polar, Zeebox (engagement fell after hiding), Facebook iOS, Redbooth (rose after showing). | L. Wroblewski 2015, https://www.lukew.com/ff/entry.asp?1945 | practice, no sizes given | selected examples, publication bias likely |
| B8 | 2025 update: the three-line icon is now mostly recognised, best in the top-left corner, but recognition was tested, not task time or success. Whether the old penalties are smaller today is unknown. | NN/g 2025, https://www.nngroup.com/articles/hamburger-menu-icon-recognizability/ | study on recognition (n not stated in article) | prediction task on screenshots |
| B9 | Swipe-revealed controls: 144 iOS users knew on average 70.4 % of 28 input methods; awareness of individual swipe-revealed controls ranged 35.4 % to 95.1 % (median 80.2 %). In the lab (n=28, 9 operations) a swipe-revealed control was the first method in 54 % of the 252 possible cases; only 8 of 28 completed everything. | N. Pong, thesis Univ. Lille 2020, https://pepite-depot.univ-lille.fr/LIBRE/EDSPI/2020/50376-2020-Pong.pdf | study, survey n=144, lab n=28 | Apple's own system apps, experienced users (93 % had 2+ years). New or third-party gestures would presumably do worse, not measured. Contradicts "nobody finds gestures": frequent ones are known, rare ones not. |
| B9b | Of hidden gestures catalogued in popular apps, long press, double tap and pinch make up 37.7 % and carry no visual sign; 210 cases sat on plain empty space. | GhostUI, Kweon et al. 2026, https://arxiv.org/pdf/2601.19258 | study of apps (dataset), no users; preprint | counts supply, not user failure |

### Number of tabs
| id | Rule | Source | Evidence | Conditions |
|---|---|---|---|---|
| B17 | Bottom navigation bar: 3 to 5 destinations of equal importance, compact width, same on all screens. Larger screens: rail instead. A drawer holds more than 5 but "isn't as ideal". | Android developers 2026, https://developer.android.com/develop/ui/compose/components/navigation-bar and https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns | guideline | top-level places, not actions |
| B18 | Apple: as few tabs as the app needs; avoid overflow because a More tab makes content harder to reach and notice; keep a customisable default at five or fewer; keep the bar visible except under a modal; do not remove or disable tabs. | Apple HIG Tab bars, last change June 2026, https://developer.apple.com/design/human-interface-guidelines/tab-bars | guideline | The text opened no longer states "three to five" as a general rule; third-party copies of older text do. |
| B19 | No study found that compares 3, 4, 5, 6 tabs on phones. The number comes from width and touch size, not from memory. NN/g gives the same reason: more than 5 do not fit with adequate targets. | https://www.nngroup.com/articles/mobile-navigation-patterns/ (2015) | practice | |

## 2. How many choices: what Hick, Miller and "choice overload" really say

| id | Finding | Source | Evidence | Conditions |
|---|---|---|---|---|
| B10 | Review of the literature: Hick's law speaks *against*, not for, "less is better"; choice reaction time in interface tasks can often be taken as constant; study visual search and decision instead. | Liu, Gori, Rioul, Beaudouin-Lafon, Guiard, CHI 2020, https://doi.org/10.1145/3313831.3376878 (abstract via HAL and OpenAlex; full text blocked) | study (review); abstract only | |
| B11 | Menu time model. Unknown or moving positions: 0.30 s + 0.08 s per item (R2=0.99). Known, stable positions: 0.24 s + 0.08 s x log2(n) (R2=0.98). Pointing time comes on top. | Cockburn, Gutwin, Greenberg, CHI 2007, https://grouplab.cpsc.ucalgary.ca/grouplab/uploads/Publications/Publications/2007-PredictiveModelMenus.CHI.pdf | study, calibration n=8, check n=18 | desktop menus of 2-12 text items with mouse; constants not verified on phones |
| B11a | My arithmetic from B11 (not in the paper), without pointing: 5 items 0.70 s new / 0.43 s expert; 10 items 1.10 / 0.51 s. For the expert one list of 16 (0.56 s) beats two steps of 4 (0.80 s); for the newcomer the two steps look faster (1.24 against 1.58 s), but only if group names are clear. | derived | calculation | illustrates why splitting helps newcomers and costs regulars |
| B12 | Jam study: of 242 shoppers passing 24 jams 60 % stopped, with 6 jams 40 %; 30 % against 3 % then bought. Chocolate study: 48 % against 12 % chose chocolate as payment. | Iyengar & Lepper 2000, https://faculty.washington.edu/jdb/345/345%20Articles/Iyengar%20&%20Lepper%20(2000).pdf | study, field and lab | buying among similar goods, no search or filter; not interface controls |
| B13 | Meta-analysis: 63 conditions, 50 experiments, N=5,036, mean effect "virtually zero" with large variance; no sufficient conditions found. | Scheibehenne, Greifeneder, Todd 2010, https://doi.org/10.1086/651235 (abstract; summary https://www.sciencedaily.com/releases/2010/01/100119121425.htm) | study, meta-analysis | consumer choice |
| B14 | Later meta-analysis: 99 observations, N=7,202: overload does occur when the set is complex, the task hard, the user unsure what he wants, or wants to spend little effort. | Chernev, Boeckenholt, Goodman 2015, https://www.kellogg.northwestern.edu/academics-research/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual/ (abstract) | study, meta-analysis | B13 averages everything, B14 models the moderators; that is the reason they differ. The dispute is still open (e.g. https://arxiv.org/pdf/2212.03931 argues tests are underpowered). |
| B15 | 7±2 is about holding things in memory, and Miller closes by doubting that the sevens belong together. Cowan 2001: about 4 chunks (3-5); Miller's number was "a rough estimate and a rhetorical device". | Miller 1956, https://psychclassics.yorku.ca/Miller/ ; Cowan 2001, https://doi.org/10.1017/s0140525x01003922 (abstract) | study (review) | says nothing about visible menu items; NN/g explicitly calls the 7-item menu a misconception: https://www.nngroup.com/articles/short-term-memory-and-web-usability/ |
| B16 | 3-click rule: earliest print found is a 2001 book without data; Porter's UIE study found neither more drop-out nor less satisfaction past 3 clicks. | NN/g 2019, https://www.nngroup.com/articles/3-click-rule/ (Porter's page is no longer reachable) | practice reporting a study | sample "44 users, 620 tasks" seen only second-hand, not verified |
| B16b | Depth and breadth: more depth harmed search, but a medium structure beat the broadest one. | Larson & Czerwinski, CHI 1998, https://doi.org/10.1145/274644.274649 (abstract) | study, n not seen | web, desktop, 512 end pages |
| B16c | W3C advice for people with cognitive disabilities: five or fewer main choices per screen; remove what is not needed; extra ones under a clearly named "more". | COGA Usable 2021, 4.6.3, https://www.w3.org/TR/coga-usable/ | guideline (W3C Note, not normative) | no measured basis for "five" given there |

## 3. Hierarchy and one primary action

| id | Rule | Source | Evidence |
|---|---|---|---|
| B20 | One or two prominent buttons per view; more raise the effort of deciding. Mark the preferred choice by style, not size. Never give the primary look to a destructive action. | Apple HIG Buttons, https://developer.apple.com/design/human-interface-guidelines/buttons | guideline |
| B21 | Toolbar: only one primary action, trailing side; at most three groups; the rest in More, and More only if really needed. | Apple HIG Toolbars, https://developer.apple.com/design/human-interface-guidelines/toolbars | guideline |
| B22 | A floating action button carries the single most important action, one per level; secondary actions in the top bar or beside their content; rarely needed ones in overflow. | Android developers, layout page as B17 | guideline |
| B23 | At most 3 sizes, 3 contrast steps, 2 primary + 2 secondary colours; more space around the most important thing; use boxes only if spacing is not enough, since they add clutter. | NN/g 2021, https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ | opinion/practice, no measurement |
| B24 | Weak signs of "this can be pressed" cost 22 % more time and 25 % more eye fixations. No visible difference where density was low, layout traditional and targets high-contrast. | NN/g 2017, https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/ | study, n=71, 9 page pairs, eye tracking, **desktop** |
| B25 | Decluttering by removing signifiers is therefore false economy. | inference from B24 | |

## 4. Grouping

| id | Finding | Source | Evidence | Conditions |
|---|---|---|---|---|
| B30 | Menus ordered by meaning: 3.34 s against 4.23 s in random order (about 21 % faster). Visible group boxes helped with larger groups (6 items: 3.04 s; 3 items: 3.62 s). Boxes around *unrelated* items made it slower (4.51 against 3.95 s). | Brumby & Zhuang, CHI 2015, https://discovery.ucl.ac.uk/id/eprint/1499240/1/DuncanBrumby_Visual%20Grouping_paper359final.pdf | study, n=36, eye tracking | word menus on a monitor |
| B31 | Icons that stand apart in colour from their neighbours are found almost independently of how many there are; similar colours make time grow with number (8, 16, 24 icons). | Trapp & Wienrich 2018, https://pmc.ncbi.nlm.nih.gov/articles/PMC6191407/ | study, n=18 and n=36, touch screens | laptop with touch screen, abstract colours; study 2 drew a life-size iPhone 6 |
| B32 | Poor alignment together with poor local density hurt search time most; alignment and grouping drove preference. | Parush, Nadir, Shtub 1998, https://doi.org/10.1207/s15327590ijhc1004_3 (abstract) | study, n not seen | desktop GUI, 1990s |
| B33 | Align, indent, group by space, container or line. | Apple HIG Layout, https://developer.apple.com/design/human-interface-guidelines/layout | guideline | |

## 5. Progressive disclosure

| id | Finding / rule | Source | Evidence | Conditions |
|---|---|---|---|---|
| B34 | Show what is needed often, put the rest one step away under a name that says what is there. More than 2 levels usually works badly. Do not split things people use together. | NN/g 2006, https://www.nngroup.com/articles/progressive-disclosure/ | practice | pre-smartphone |
| B35 | Blocking advanced functions for beginners: faster learning, better test after; the group with everything spent almost a quarter of its time recovering from errors that were blocked for the others. | Carroll & Carrithers 1984, https://doi.org/10.1145/358198.358218 (abstract) | study, small (n=12 and "21 % faster" only seen in secondary text) | word processor, novices |
| B36 | Reduced menu that learns automatically: on a small screen it helps speed and satisfaction even more than on a large one if predictions are good, but people then know less of what else exists. | Findlater & McGrenere, CHI 2008, https://doi.org/10.1145/1357054.1357249 (abstract) | study, n=36 | simulated small screen, pre-touch |
| B37 | Of 265 first-level Word 97 functions people knew 51 % and used 27 % on average; 45 % wanted unused ones tucked away, only 25 % wanted them removed. | McGrenere 2000, https://www.dgp.toronto.edu/~joanna/papers/chi2000_poster_paper.pdf | study, n=53 | desktop; asks for "tuck away", not "delete" |
| B38 | Everyone uses a different subset: automatic short menus in Office 2000 were judged a failure by their makers, since hidden items had to be searched in two passes. Usage logs: 5 commands gave about 32 % of all use, then a long flat tail. | J. Harris, Microsoft 2006, https://learn.microsoft.com/en-us/archive/blogs/jensenh/combating-the-perception-of-bloat-why-the-ui-part-3-2 and https://learn.microsoft.com/en-us/archive/blogs/jensenh/no-distaste-for-paste-why-the-ui-part-7 | practice, builder's own data | desktop |
| B39 | Apple: always-visible top of the hierarchy is what people most likely use; at most one disclosure button per view; submenu one level deep, about five items. | HIG Disclosure controls, Menus, https://developer.apple.com/design/human-interface-guidelines/disclosure-controls , .../menus | guideline | "one disclosure button" is written for the button style, not list accordions |

## 6. Recognition, icons and labels

| id | Finding | Source | Evidence | Conditions |
|---|---|---|---|---|
| B45 | Real phone icons, meaning understood: icon only 45 %, icon + label 78 %, label only 79 %. Ages 20-39: 52 to 86 %; 65+: 38 to 71 %. | Leung, McGrenere, Graf 2011, https://www.cs.ubc.ca/labs/edapt/papers/leung2011.pdf | study, n=36, 60 icons shown on paper | first contact, icons before 2010; familiar icons today probably better |
| B46 | Icon close in meaning to its function 84 %, far 51 %. | same | study | |
| B47 | Icon-only much slower and more help calls in session 1, nearly level by session 2; ease of use rated best for icon + label. | Wiedenbeck 1999, https://doi.org/10.1080/014492999119129 (abstract) | study, n not seen in abstract | desktop. So labels matter most for new and occasional users. |
| B48 | Outlook 98: non-experts hardly used the toolbar (except Delete) until the important buttons got text; changing or moving the icons had not helped. | J. Harris, Microsoft 2005, https://learn.microsoft.com/en-us/archive/blogs/jensenh/the-importance-of-labels | practice, builder | desktop, no figures |
| B49 | Labels always visible, above all in navigation; few icons are universal (home, print, search). | NN/g 2014, https://www.nngroup.com/articles/icon-usability/ | practice | |
| B49b | Apple is split: tab bars *with* labels; toolbars prefer simple recognisable symbols, text where a symbol is unclear. | HIG Tab bars / Toolbars (as above) | guideline | difference: tabs are places, toolbars hold widely known actions |
| B49d | Android's component does not always follow the label advice: in its default mode all labels show only with 3 items or fewer; from 4 items on only the selected one is labelled, unless `labeled` is set. | Material Components, https://github.com/material-components/material-components-android/blob/master/docs/components/BottomNavigation.md | platform default | designer must switch labels on |
| B49c | "88 % with, 60 % without label" (UserTesting, 35 users, 190 Android icons) is quoted widely; the original page now answers 404 and could not be opened. Use B45 instead. | https://www.usertesting.com/blog/user-friendly-ui-icons/ | not verified | |

## 7. Layers: sheets, dialogs, overlays, full screen

| id | Finding / rule | Source | Evidence | Conditions |
|---|---|---|---|---|
| B40 | One sheet at a time; one popover at a time, nothing over it but an alert; one alert at a time; several modals at once create clutter and load. | Apple HIG Sheets, Modality, Popovers, https://developer.apple.com/design/human-interface-guidelines/sheets , .../modality , .../popovers | guideline | |
| B41 | Stacked overlays: users closed the whole stack instead of the top one and lost their place; happened in several apps incl. a map list + detail sheet. | NN/g 2022, https://www.nngroup.com/articles/accidental-overlay-dismissal/ | study, qualitative, n=8, phones | tells that it happens, not how often |
| B42 | Sheets: visible Close button **and** system Back must both close it; do not rely on swipe-down; short tasks only; never as replacement for pages. | NN/g 2023, https://www.nngroup.com/articles/bottom-sheet/ | practice | |
| B43 | Content still needed while the panel is open (map, video, camera): non-modal, partial sheet; content can be operated behind it. Modal with scrim only if the user must decide first. | NN/g as B42; Apple Sheets (non-modal sheet, medium detent, grabber); Material components (standard = no scrim, modal = scrim) https://github.com/material-components/material-components-android/blob/master/docs/components/BottomSheet.md | guideline | default half-expanded ratio in the Android component is 0.5 (a default, not a recommendation) |
| B44 | Map: keep the selected place visible beside its card; do not let non-interactive elements cover the map; cluster points and add detail only on zoom; give controls a stroke or shadow. | Apple HIG Maps, https://developer.apple.com/design/human-interface-guidelines/maps | guideline | |
| B44b | Google Maps Android went in 2024 from most full-screen pages to sheets with the map showing, and from five bottom tabs to three. Reason in Google's own words not found. | 9to5Google 2024, https://9to5google.com/2024/07/14/google-maps-android-redesign/ (opened); tabs https://9to5google.com/2024/05/16/new-google-maps-bottom-bar/ (search result only) | trade press | shows direction, not effect |
| B44c | Full-page app-install interstitial: 9 % pressed the button, 69 % left; removing it raised 1-day active mobile web users by 17 %, installs -2 %. | Google 2015, https://developers.google.com/search/blog/2015/07/google-case-study-on-app-download-interstitials | company experiment, no n | unrequested promotion on the web; not valid for panels the user opened |
| B44d | Ads over 30 % of the height of the main content on a mobile page fall below the acceptance line (30, 35, 50 % tested). | Coalition for Better Ads, https://www.betterads.org/mobile-ad-density-higher-than-30/ | industry standard from consumer ratings | measured on page length, **not** screen; only ads. Do not use as limit for controls. |
| B44e | Content-to-chrome ratio on a phone: 13:1 called reasonable, 2:1 miserly, for sticky headers. | NN/g 2021, https://www.nngroup.com/articles/sticky-headers/ | opinion, two examples | useful as a metric, not a threshold |

### Controls that hide themselves
| id | Rule | Source | Evidence |
|---|---|---|---|
| B50 | Hide bars only when content is the focus; bring back with a known action (tap, swipe down); keep visible what is essential for the task; the user decides when full screen ends. | Apple HIG Going full screen, https://developer.apple.com/design/human-interface-guidelines/going-full-screen | guideline |
| B51 | Use immersive mode only if the gain is more than extra space; one obvious action (tap) returns controls and system bars; never hide system bars for good. | Android, https://developer.android.com/design/ui/mobile/guides/layout-and-content/immersive-content | guideline |
| B52 | Actual default: Android's media player controls disappear 5000 ms after the last touch; 0 = never. | Media3 PlayerControlView, https://developer.android.com/reference/androidx/media3/ui/PlayerControlView | platform default, no study given |
| B53 | Android lets users lengthen "time to take action" to 10 s, 30 s, 1 min, 2 min. YouTube has its own timer and can follow the device setting. | https://support.google.com/accessibility/android/answer/9426889 ; https://support.google.com/youtube/answer/6087602 | platform behaviour |
| B54 | A time limit set by content must be possible to turn off, adjust or extend (with exceptions). WCAG does not mention disappearing controls expressly; applying it to them is my reading. | WCAG 2.2, 2.2.1 (A), https://www.w3.org/TR/WCAG22/ | standard |
| B55 | Focused element must not be entirely hidden by the author's own content (sticky bars, sheets). | WCAG 2.2, 2.4.11 (AA) | standard, keyboard focus |

## 8. Consistency of place

| id | Finding | Source | Evidence | Conditions |
|---|---|---|---|---|
| B56 | Static menu faster than one that rearranges itself; most people preferred the one they arrange themselves. | Findlater & McGrenere, CHI 2004, https://www.cs.ubc.ca/labs/edapt/papers/findlater2004.pdf | study, n=27 | desktop split menu |
| B57 | All commands shown flat in fixed places: for people who know them 34 % faster than menus, 25 % faster than the Ribbon; errors 0.6 % against 9 % and 5 %. For novices no significant gain. | Scarr et al., CHI 2012 (CommandMaps), https://scispace.com/pdf/improving-command-selection-with-commandmaps-1efcj7xneh.pdf | study, n=18 | mouse, big screen; when the window was shrunk, a full-size pop-up beat scaling everything down (1.54 against 2.65 s) |
| B58 | Repeated navigation in the same order (3.2.3, AA), same function named the same (3.2.4, AA). | WCAG 2.2 | standard | sets of web pages |
| B59 | When space changes, show less or more but do not change function. | Apple HIG Layout | guideline | |

## 9. Is it "too messy"? Measurable signs

| id | Sign | Source | Evidence |
|---|---|---|---|
| B60 | Questionnaire with 5 items in 2 factors: *content clutter* (irrelevant matter, too much space) and *design clutter* (unpleasant layout, too much text, visual noise); the two factors explain 45 % of the variance in overall clutter. Overall score of the 57 sites: 5th-95th percentile 20-45 on a 0-100 scale, maximum 50 (design clutter up to 65). Clutter hit perceived appearance about five times as hard as perceived usability. | Lewis & Sauro 2024, https://measuringu.com/wp-content/uploads/2024/06/2024_MeasuringThePerceivedClutterOfWebsites.pdf | study, n=2,761, US | web sites from memory; authors warn against transferring to other interfaces |
| B61 | Image measures (feature congestion, subband entropy, edge density) track search performance; number and spread of colours counts as well. | Rosenholtz, Li, Nakano 2007, https://doi.org/10.1167/7.2.17 (abstract; code https://dspace.mit.edu/handle/1721.1/37593); confirmed on photos by Henderson et al. 2009, https://ualresearchonline.arts.ac.uk/id/eprint/21102/1/jov-9-1-32.cleaned.pdf | study | complex images, not apps; no pass mark exists |
| B62 | On 99 mobile screens, clutter, number of dominant colours, (lack of) symmetry and contrast explained 40 % of felt complexity; more clutter went with lower beauty (r = -.32). Tight packing hurt less than on desktop. | Miniukovich & De Angeli 2014, in thesis https://iris.unitn.it/retrieve/4428babf-9533-4673-b270-55d7adbd29f9/aesthetics_thesis_v1.2.12_final_1.pdf | study | impression in the first moment, Android apps of 2014 |
| B63 | Clutter is a problem to the degree that it costs performance; combine image measure, task time, eye tracking and rating. Too little information is also a failure. | Moacdieh & Sarter 2015 (online 2014), https://doi.org/10.1177/0018720814541145 (abstract) | study (review) |
| B64 | Squint / blur test: blur the screenshot (5, 10, 20 px); what stands out must be what matters. Do it with real content, a loud picture can upset the order. | NN/g 2021 as B23 | practice |

**Checklist of signs (combination of the above; the list is mine, thresholds only where sourced):** time to find a named control, and whether it grows with the number of items on screen (B11, B31); share of people who open the hidden menu at all (B1); wrong closes and "lost my place" events (B41); more than two prominent buttons (B20); more than one layer over content (B40); more than three toolbar groups (B21); share of controls not used in logs (B37, B38); icon-meaning test without label (B45); content-to-chrome ratio (B44e); clutter questionnaire before and after (B60); blur test (B64).

## 10. Order of work for cleaning up a screen
Assembled from the sources; the sequence as a whole has not been tested as one method.
1. List every visible element. Log how often each is used, by how many people, and in which situation (B38). Watch out: a used thing may be an accidental tap, a rare thing may be vital in an emergency.
2. Split: does not belong (remove), belongs but rarely (move one step away, clear name), belongs always (keep, fixed place) (B60, B34, B37).
3. Do not separate things that are used together (B34).
4. Group the rest by meaning, align, separate by space first and lines last (B30, B32, B23).
5. Make one action dominant (B20).
6. Reduce the number of colours and near-equal weights (B61, B62), but keep the signs that something can be pressed (B24).
7. Put text on icons except for the handful everyone knows (B45).
8. Allow one layer over content; decide modal or not; Close + Back (B40-B43).
9. Freeze places. Let the user rearrange, not the machine (B56).
10. Measure before and after with the same tasks (B63). Expect experienced users to be slower at first because places changed (follows from B11).

## 11. Where sources disagree
- **Labels:** Apple toolbars prefer symbols, NN/g and the studies want text. Studies test first contact; Apple relies on known system symbols and lack of space.
- **Fewer against flat:** progressive disclosure (B34, B35) helps newcomers; flat fixed layouts (B57) help regulars. Resolution: what regulars use often stays visible.
- **Choice overload:** B13 against B14, see table.
- **Hiding:** B2 measured a cost, yet B5 accepts it for more than 4 entries. Showing all is only better while things stay big enough to hit and content keeps room.
- **Menu icon:** 2016 costs against 2025 recognition; nobody seems to have repeated the 2015 time measurement.

## 12. Looked for, not found
- A phone study comparing 3, 4, 5, 6 tabs, or a fully visible bar against a hidden menu inside native apps with published n.
- A measured maximum of layers or of covered screen share over map, video or camera.
- A study that justifies any auto-hide time (3 s, 5 s). Only defaults.
- Any validated pass/fail limit for clutter on a phone screen, or a search time per item measured on a phone with real interfaces.
- A controlled published before/after experiment of only decluttering an app screen. Company stories change several things at once.
- Reasons of the Google Maps and iOS Camera teams in their own words.
- Material 3 web pages (m3.material.io) are script-only and could not be read; Android developer pages were used instead.
- Full texts: Liu 2020, Scheibehenne 2010, Chernev 2015, Parush 1998, Wiedenbeck 1999, Findlater 2008, Moacdieh 2015, Carroll 1984 (abstracts only).

## 13. Belongs to nobody?
- **Reorganisation shock:** what happens to regular users when places move, and how to introduce a changed layout.
- **Priority by situation:** the same screen needs different things at different moments (task state), not one fixed ranking.
- **Rare but urgent controls:** usage counts rank them last. Needs a safety rule beside frequency.
- **System bars, notches, keyboard and gesture zones** eating the space the layout counted on; stack of app bar + browser bar.
- **Growth over time:** who may add a button; without a rule every cleaned screen fills up again (only the Office history documents it, B38).
- **Large text and long languages** break a tidy layout (labels in B45 need room).
- **Panels started by the system or by the product itself** (tips, badges, consent, promotions) compete with user-opened ones; nobody owns the total.
