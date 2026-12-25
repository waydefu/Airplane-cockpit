# A. Hands and touch (general phone interfaces)

Compiled 2026-12-25. Every row was read in the source itself (paper, author copy, official page) unless marked **[abstract only]** or **[secondary]**. **[calc]** = my own arithmetic. **[inference]** = my conclusion from the cited rows, not a finding.

Unit help **[calc]**: 1 dp is defined as roughly 1/160 inch (https://developer.android.com/training/multiscreen/screendensities), so nominally 1 mm = 6.3 dp. 7 mm = 44 dp, 9.2 mm = 58 dp, 9.6 mm = 60 dp, 12 mm = 76 dp, 14 mm = 88 dp. Real phones deviate; measure on a device.

## 1. How people hold phones

| id | Claim | Evidence, year, source | Conditions / limits |
|---|---|---|---|
| A01 | Of people touching the screen: one hand 49 %, cradled (one hand holds, other touches) 36 %, two hands/two thumbs 15 %. | Observation in public: 1,333 observations, 780 of them touching the screen. Hoober 2013. https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php | Late 2012, US-type public places, not homes/offices; small phones (largest was a Galaxy Note 2). Number of distinct people not counted. The author himself says percentages must not be read as "x % of people prefer". |
| A02 | "49 % hold one-handed" is a distorted copy. The same author disowned casual use of the old article in 2017 and restated: fewer than 50 % hold with one hand, 36 % cradle, 10 % hold in one hand and tap with a finger of the other, 75 % touch with one thumb only. | Hoober 2017 (adds 651 observations in schools, offices, homes). https://www.uxmatters.com/mt/archives/2017/03/design-for-fingers-touch-and-people-part-1.php | "75 % one thumb" does NOT mean 75 % one-handed: it includes cradled thumb use. |
| A03 | When typing, 41 % hold with both hands and use two thumbs. | Hoober 2017, part 2. https://www.uxmatters.com/mt/archives/2017/05/design-for-fingers-touch-and-people-part-2.php | Practitioner data, method only outlined. |
| A04 | Grip follows the TASK. Share holding with one hand: scrolling 69.6 %, typing 4.3 %, maps 56.5 %, video 8.7 %, landscape gaming 0 %, photo 13 %, selfie 82.6 %, calling 100 %. | Lab study n=23, Pixel 7 (155.6 x 73.2 mm) in a soft case, 207 grasps. Stellmacher et al., CHI 2026. https://umtl.cs.uni-saarland.de/paper_preprints/stellmacher-et-al-phone-touch-pre-print-chi-2026.pdf | Seated, one device, 91 % right-handed. Best modern numbers found. Orientation went with task: scroll, type, call, map 100 % portrait; video and gaming 100 % landscape; photo 43.5/56.5. |
| A05 | People change grip often and without noticing it, e.g. scroll with one hand, cradle for reach, two thumbs to type, back again. | Hoober 2013 and 2017 (as above). | Qualitative. **No source gives a rate** (changes per minute/session); Hoober names this as an open question. |
| A06 | Portrait dominates. Even among two-thumb users 90 % were in portrait, 10 % landscape. | Hoober 2013. | The share relates only to the two-handed group, not to all use. Video, camera and games are the exceptions (A04). |
| A07 | On large phones ("phablets") both hands are used 70 % of the time, one hand 25 %; most frequent hold (35 %) is one hand holding + index finger of the other; thumb(s) still do 60 % of tapping. | Hoober & Shank, reported by Josh Clark 2015. https://alistapart.com/article/how-we-hold-our-gadgets/ **[secondary]** original paywalled | ca. 2014 devices. "Phablet" of then = ordinary size today, so A01 probably overstates one-hand use on current phones **[inference]**. |
| A08 | People WANT one hand: 66 % would prefer one hand for most interaction, 9 % two hands, 23 % no preference. 45 % said they use one hand for nearly everything, 19 % two. 63 % of two-hand users said they do so because the interface forces it. | Survey n=228. Karlson, Bederson, Contreras-Vidal 2006. https://www.cs.umd.edu/hcil/trs/2006-02/2006-02.pdf | Pre-iPhone; keypad phones and PDAs. Preference likely survives, percentages may not. |
| A09 | Walking/carrying pushes to one hand: of 48 phone users at an airport 74 % dialled with one hand; most one-handed users had the other hand occupied (65 %). | Field observation, same 2006 paper. | One airport, dialling on keypad phones. |
| A10 | Two-handed landscape hold: throughput +9 %, movement time -7 % (261 vs 281 ms), taps 4 % more precise, phone wobble 36-63 % lower than one-handed portrait. | Lab n=10. Trudeau et al. 2016, Applied Ergonomics. https://stacks.cdc.gov/view/cdc/202344 | Small sample; grip and orientation changed together, so the effect cannot be assigned to one of them. |
| A11 | Error by input posture, standing still, small on-screen keys: landscape index finger 12.0 %, landscape two thumbs 18.0 %, portrait index 25.5 %, portrait one thumb 27.7 %, portrait two thumbs 30.1 %. | Lab n=20. Music & Murray-Smith 2016, Human-Computer Interaction. https://www.dcs.gla.ac.uk/~rod/publications/MusMur16.pdf | Landscape keys were slightly larger, authors name that as possible cause. Targets were small vs. finger. |
| A12 | Apple: people hold iPhone in one or both hands and switch orientation as needed. | HIG "Designing for iOS", live page 2026. https://developer.apple.com/design/human-interface-guidelines/designing-for-ios | Guideline, no data. |

## 2. Reach

| id | Claim | Evidence, year, source | Conditions / limits |
|---|---|---|---|
| A13 | The thumb's comfortable area (no grip change) stays about the same size however large the phone is: 33.6 / 41.9 / 35.2 / 35.0 cm2 on four phones from 4 to 5.96 inch (mean 36.4 cm2); no correlation with phone size (r = -.30, n.s.). A larger phone adds only out-of-reach area: 44 % of the front face on the smallest phone, 26 % on the largest **[calc]** (33.6 of 76.6 cm2; 35.0 of 132.2 cm2 body front). | Motion-capture lab n=16. Le et al., CHI 2018. https://www.medien.ifi.lmu.de/pubdb/publications/pub/le2018fingersrange/le2018fingersrange.pdf | Right-handed, age 19-30, seated, one-handed portrait. Area counted if at least 25 % of participants reached it, i.e. generous. The upper corner opposite the thumb was not reachable without grip change. Four devices only. |
| A14 | Same finding earlier: large devices do not slow the thumb inside its reach, they just have more regions "inappropriate for one-handed" placement. | Lab, Karlson et al. 2006 (A08 link). | Four device models of 2005. |
| A15 | If people may touch anywhere, they use an even smaller "sweet area": taps 23.6 cm2, swipes 30.1 cm2 on average, always inside the comfortable area. Its centre moves toward the upper left as the phone grows. | In-the-wild, 45.9 million touch events, 607 devices. Mayer, Le, Funk, Henze 2019 (year from the LMU file name). https://www.medien.ifi.lmu.de/pubdb/publications/pub/mayer2019findingthe/mayer2019findingthe.pdf | Two casual game apps used as instrument, portrait only; grip not known; fits R2 only .3-.8; the averages span 3.5-10.1 inch devices. |
| A16 | Reachable area can be calculated from screen size, hand size and index finger position on the back (quadratic curve). | n=20. Bergstrom-Lehtovirta & Oulasvirta, CHI 2014. https://doi.org/10.1145/2556288.2557354 **[abstract only]** | One-handed. |
| A17 | "Lowest = easiest" is WRONG for the corner under the thumb. For right thumbs the bottom-right corner next to the thumb base gives the poorest performance (thumb too bent); best are keys at relaxed thumb position. | n=10. Trudeau et al. 2012, J. Biomechanics. https://stacks.cdc.gov/view/cdc/194429 . Agrees: Karlson 2006 ("too close" rather than "too far"), Parhi 2006 (SE and left side most difficult). | One hand, right-handed, small phones. |
| A18 | Avoid repeated thumb travel on the diagonal that needs bending: upper-left <-> lower-right for a right thumb (mirror for left). | Karlson 2006; Trudeau et al. 2012 Human Factors n=20 (https://stacks.cdc.gov/view/cdc/193322): better in adduction-abduction than flexion-extension. | Repetitive input. Vertical/horizontal movement suits both hands. |
| A19 | Reaching the far top corner makes people tilt and twist the phone; the larger the phone, the more movement; one-handed on the largest phone was rated least comfortable. | Lab n=16, iPhone 4/5/6/6+. Eardley et al., CHI 2017. https://research-information.bris.ac.uk/ws/files/113115808/Anne_Roudaut_Understanding_Grip_Shifts_How_Form_Factors_Impact_Hand_Movements_on_Mobile_Phones.pdf | Right-handed, seated. Lying down gives the most phone movement, then sitting, then standing (Eardley CHI 2018, https://doi.org/10.1145/3173574.3173776 **[abstract only]**). |
| A20 | Apple: controls in the middle or bottom of the display are easier and more comfortable to reach. | HIG "Designing for iOS" (A12). | Guideline. |
| A21 | iOS ships a feature ("Reachability") that pulls the top half down for one-handed portrait use - platform-level admission that the top is out of reach. | https://support.apple.com/en-us/guide/iphone/reachability-iph145eba8e9/15.0/ios/15.0 | Opt-in; do not rely on it. |
| A22 | Counter-position: people prefer to touch and look at the CENTRE, not the bottom, and do use top-corner Back buttons constantly by shifting grip. The coloured "thumb-zone" charts overstate the case. | Hoober 2017 parts 1-2. | Practitioner, own tests. Compatible with A13: reach without regrip vs. what people do when they regrip. |
| A23 | Landscape, two thumbs: **no study found that maps comfortable reach on phones.** From geometry and tablet observation (thumbs land at the sides; sides and near corners easy, centre and far edge hard) controls belong at left and right sides, content in the middle. | Tablet: Clark 2015 (A07 link); Android team 2021: large screens are held by the side, hence side navigation rail https://android-developers.googleblog.com/2021/05/whats-new-in-foldables-tablets-and.html | **[inference]** for phones. Test it. |

## 3. Left / right hand

| id | Claim | Evidence | Conditions |
|---|---|---|---|
| A24 | One-handed touching was done with the LEFT thumb in 33 % of cases, far above the ~10 % left-handed. Hand used is not handedness. | Hoober 2013. | A01 limits. A 2026 lab study found the non-dominant hand rarer in general, but 46 % of one-hand map holds (6 of 13) (A04). |
| A25 | Non-preferred thumb is slower and less accurate; test with both hands. | n=40, 25 positions, 5 sizes. Perry & Hourcade, Graphics Interface 2008. https://graphicsinterface.org/?p=4902 **[abstract only]** | Small touch devices of 2008. |
| A26 | Left-handers were significantly faster with, and preferred, a left-side scrollbar. | Inkpen et al. 2006, IJHCI, four small studies. https://www.dgp.toronto.edu/~dearman/papers/2006-LeftScrolling-IJHCI.pdf | Pen on PDA, few participants (F(1,6) in one study); indicates direction only. |
| A27 | Remedy proposed by the researchers: place objects centrally so both hands work, or make layout configurable. | Karlson 2006. | Recommendation. |

## 4. Target size and spacing

| id | Claim | Evidence, year, source | Conditions / limits |
|---|---|---|---|
| A28 | At least **9.2 mm** for single taps, **9.6 mm** for series of taps (keypads), with one thumb. Errors stop falling from 9.6 mm (single) and 7.7 mm (series) on; SPEED still improves up to the largest size tested. | Lab n=20. Parhi, Karlson, Bederson 2006. https://www.cs.umd.edu/hcil/trs/2006-11/2006-11.pdf | Right-handed, standing still, young (mean 25.7), PDA with pen-type screen. 9.2 mm was not itself tested; it was derived from hit spread + ratings. "1 cm" at NN/g (2019, https://www.nngroup.com/articles/touch-target-size/) is a rounding of this same study, not separate proof. |
| A29 | Under time pressure errors rise steeply below 15 mm and exceed 40 % below 8 mm. | In the wild, 120.6 million touches, 91,731 installations. Henze, Rukzio, Boll 2011. https://doi.org/10.1145/2037373.2037395 (read at https://typeset.io/pdf/100-000-000-taps-analysis-and-improvement-of-touch-4jul17t16a.pdf) | Circles, fast tapping game used as instrument; authors: absolute rates do not transfer, relative differences should. Comparable size: Parhi 5 %, Perry 12.3 %, here 14.2-18.9 %. |
| A30 | Apple: default 44x44 pt, minimum 28x28 pt (iOS/iPadOS); buttons need a hit region of at least 44x44 pt. | HIG Accessibility and Buttons, live 2026. https://developer.apple.com/design/human-interface-guidelines/accessibility , https://developer.apple.com/design/human-interface-guidelines/buttons | Many summaries still know only "44". No study cited. Physically about 7 mm (Henze 2011 gives 6.74 mm for the iPhone of that time), i.e. below A28. |
| A31 | Android/Material: at least 48x48 dp, at least 8 dp apart; visible icon may be smaller (24 dp) if touch area is padded. | https://support.google.com/accessibility/android/answer/7101858 ; https://developer.android.com/develop/ui/compose/accessibility/api-defaults ; https://web.dev/articles/accessible-tap-targets (2020) | Google says 48 dp is "about 9 mm"; by its own dp definition it is 7.6 mm **[calc]**. So 48 dp does not reliably reach 9.2 mm. Material 3's own page could not be read (needs JavaScript). |
| A32 | WCAG 2.2 SC 2.5.8 (AA): 24x24 CSS px, or smaller if a 24 px circle centred on it touches no other target/circle. Exceptions: spacing, equivalent, inline, user agent, essential. | Standard, W3C 2023. https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | Legal/access FLOOR for all pointers including mouse. W3C says larger touch sizes were known from research but not used as threshold. About 3.8 mm at nominal phone density **[calc]**: not a touch comfort size. |
| A33 | WCAG 2.2 SC 2.5.5 (AAA): 44x44 CSS px. W3C recommends aiming for it on important controls. | https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html | Exceptions for equivalent, inline, user agent, essential. |
| A34 | Size by position: about 7 mm at screen centre, up to 12 mm in corners; list rows at least 9-10 mm high because taps drift to the sides. | Hoober 2017 parts 1 and 3. https://www.uxmatters.com/mt/archives/2017/07/design-for-fingers-touch-and-people-part-3.php | Practitioner, contains 95 % of taps; raw data not published. Parhi found the same tendency only in comfort ratings and spread; error rate did not differ by region. |
| A35 | Older adults: accuracy falls below **14 mm** for taps; swipe targets 17.5 mm for >97 % accuracy (significant loss only below 10.5 mm). | n=40 (65-95 years, mean 77). Leitao & Silva 2012. https://mural.maynoothuniversity.ie/6045/1/PS-Target-Spacing.pdf | Day-care centres, little touch experience. 17.5 mm tap targets were slower than 14 mm. |
| A36 | Spacing evidence conflicts: no significant effect of gaps on older adults' performance (A35 study), but Apple asks ~12 pt around controls with a visible frame, ~24 pt around frameless ones; Google 8 dp; WCAG accepts spacing in place of size. | as linked | Likely reason: that study counted hits on a target; guidelines worry about hitting the NEIGHBOUR. NN/g: gap cannot rescue a target that is too small. |
| A37 | Small targets tire: elderly users fatigued quickly and tapped slower on 3 mm than 9 mm buttons. | Xiong & Muraki 2016, SpringerPlus. https://doi.org/10.1186/s40064-016-2877-y **[abstract only]** | Elderly, right hand. |
| A38 | Longer thumbs miss more, not thicker ones: thumb length explains about 12 % of touch error variance, most at the bottom corners. Slightly more errors on the larger phone. | n=27, 2 phones, 54,000 touches. MobileHCI 2019, https://doi.org/10.1145/3338286.3340115 ; https://di.ku.dk/english/news/2020/size-does-matter-people-with-longer-thumbs-mistype-on-their-phones-more-often/ | One-handed. |

## 5. Edges and corners - sources DISAGREE

| id | Claim | Evidence | Conditions |
|---|---|---|---|
| A39 | Edges are worse: 31.7 % errors at the border vs 17.6 % in the centre (HTC Wildfire, targets < 12 mm); moving to the border costs as much as shrinking a target from 11 to 8 mm. | Henze 2011 (A29). | Circles, time pressure, phones with raised frame. |
| A40 | Near-edge targets slow reaction on touch, unlike the desktop where edges are fast. | Two experiments. Avrahami, CHI 2015. https://doi.org/10.1145/2702123.2702439 **[abstract only]** | So the desktop "infinite edge" (Fitts) rule does not carry over. |
| A41 | Edges are better: edge targets had the highest accuracy although centre was rated easier and more comfortable. | Perry & Hourcade 2008 (A25) **[abstract only]** | Thumb, square targets. |
| A42 | Resolution: a rectangular target that TOUCHES the edge gains accuracy (finger pressed on target and frame together); a target near but not at the edge is disturbed up to about 6 mm. Either sit flush, or keep the centre >= 6.4 mm (side) / 6.0 mm (bottom) away. | Kasahara, Yamanaka, Miyashita, CHI 2026, n=15 in first experiment. https://arxiv.org/pdf/2602.22454 | Pixel 6a without case, flat bezel, INDEX finger, left and bottom edges only. Authors attribute the older results to raised frames and round targets. Not tested with thumbs. |
| A43 | Older parallel advice: extend targets on the thumb side all the way to the edge, because taps drift outward there. | Parhi 2006. | Right column for right-handers. |
| A44 | Cases, raised or curved edges can make the last millimetres untouchable: pad inward. | Hoober 2017 part 3. | Practitioner. |
| A45 | Android reserves inward swipes from left and right edges (Back) and swipes at the bottom (Home/switch). Apps can exclude areas for Back but cannot opt out of the bottom gesture. | https://developer.android.com/training/gestures/gesturenav | Put no sliders, drags or swipe-only controls there. A plain tap target is less affected **[inference]**. |

## 6. Finger covers target, offset

| id | Claim | Evidence | Conditions |
|---|---|---|---|
| A46 | Bare finger on very small targets fails: up to 81 % errors at 2.6 mm; showing the covered spot in a callout above the finger cut errors on 2.6 and 5.2 mm targets to 4-14 %. | Vogel & Baudisch, CHI 2007, n=12. https://projects.csail.mit.edu/hci-reading/papers/chi2007-vogel.pdf | Index finger, PDA. Basis for magnifiers and key pop-ups. |
| A47 | People aim with the TOP of the finger (what they see), the screen registers the contact underneath: about 4 mm systematic offset, 1.6 mm with a corrected model. | Holz & Baudisch, CHI 2011, three studies. https://doi.org/10.1145/1978942.1979308 **[abstract only]** | Offset depends on finger angle and person. |
| A48 | On phones hits drift toward a point near the lower right (0.9-1.5 cm from the right, 1.35-2.4 cm from the bottom). Correcting it reduced errors by 7.8 % relative (13.39 -> 12.34 %). | Henze 2011. | Grip unknown; direction fits a right thumb. Small gain: size matters more than correction. |
| A49 | Put label, value and feedback above or beside the control, not under or directly below it; feedback must be visible around the finger. | Hoober 2017 part 2, from A46-A47. | Principle well supported; exact clearance **not found**. |

## 7. Accidental touches

| id | Claim | Evidence | Conditions |
|---|---|---|---|
| A50 | Accidental touches have recognisable patterns: a filter rejected 79.6 % of them while losing 0.8 % of intended ones. | Matero & Colley (Nokia), DIS 2012. https://doi.org/10.1145/2317956.2318031 **[abstract only]** | Layout advice of the paper not readable. |
| A51 | Hands always rest somewhere: 23 people showed varied contact on all edges; two avoided the screen by resting thumbs on the case lip. | Stellmacher 2026 (A04). | Keep functions that hurt off the side borders where fingers wrap **[inference]**. |
| A52 | Keep consequential actions away from routine ones: "Watch" and "Archive" side by side is given as the bad example; extra space and visual difference as the good one. | NN/g, Laubheimer 2021. https://www.nngroup.com/articles/proximity-consequential-options/ ; same advice Hoober 2017 part 3 | Practitioner. **No controlled study on phones with a distance in mm found.** |
| A53 | Apple: undoable common deletes need no alert; uncommon irreversible ones do, with Cancel, and Cancel/destructive not as an easy default. | HIG Alerts. https://developer.apple.com/design/human-interface-guidelines/alerts | Guideline. |

## 8. Walking, load, wet, cold

| id | Claim | Evidence | Conditions |
|---|---|---|---|
| A54 | Walking: time per target +31 %, errors 23 % -> 30 % of taps (often quoted as "23 % more" - it is about 7 percentage points). Enlarging targets from 6.74 mm by 20 % cut errors by 30 %, and by 40 % (= 9.4 mm **[calc]**) almost cancelled the walking penalty. Larger TEXT did not help. | n=16. Schildbach & Rukzio 2010. https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/Papers/Prof_Rukzio/2010/SchildbachMobileHCI2010.pdf | One thumb, real track with obstacles. People also walk ~25 % slower. |
| A55 | Contradiction: Perry & Hourcade 2008 (n=40) and Karlson & Bederson 2008 found no walking effect. Newer: Music & Murray-Smith 2016 (n=20) error rose with walking in all 5 postures. | links A25, A11; https://www.microsoft.com/en-us/research/wp-content/uploads/2008/01/p1399-karlson.pdf | Easy self-paced loops vs. realistic or paced walking explains part. |
| A56 | Walking with bags: thumb error 4.2 mm (+40 %); index-finger accuracy down to 48.1 %; no posture was safe. Authors: radius at least 4.2 mm (= 8.4 mm wide). | n=18. Ng, Brewster, Williamson, CHI 2014. https://eprints.gla.ac.uk/117068/1/117068.pdf | Targets 5 x 8 mm, a bag in each hand, paced walking. |
| A57 | Water: gesture errors 0 % dry -> 21.3 % wet; taps needed 2.13 attempts instead of 1.03. Rain disturbs after ~20 s. | RainCheck, Tung et al. ICMI 2018, n=12 (gestures), n=5 (taps, not significant). https://mynkgoel.github.io/pdfs/raincheck.pdf | One 2013 phone (Nexus 5), 45 dp buttons. Current phones may cope better - no data found. |
| A58 | Cold: colder thumb = more errors one-handed (R2 .73, p = .02); no error effect for the index finger in two-handed use; throughput lower in both. | n=24, cold chamber, Galaxy S4. Goncalves et al. 2016. https://zenodo.org/record/1109625/files/article.pdf | Abstract and "highlights" box contradict each other; the results section supports the version given here. Bare hands. |

## 9. Where actions should sit (synthesis, **[inference]** from ids given)

1. **Primary, frequent:** portrait - middle to lower-middle, wide enough for either thumb, not only in the bottom corner (A13, A17, A20, A22, A24, A27). Landscape two-thumb - left and right sides at resting thumb height (A23, untested).
2. **Secondary:** top and bottom bars; bottom one flush to the safe area or with >= 6 mm inset (A34, A42, A45). Full-width rows beat small icons at the far side.
3. **Rare / menu:** top corners are acceptable, but larger (up to 12 mm) (A34).
4. **Dangerous:** never beside a frequent action, not in the thumb's resting area or where the holding hand wraps the edge; add distance, visual difference and undo; confirmation only for rare irreversible actions (A51-A53). "Hard to reach" alone is no protection: people tilt and regrip, which lowers precision exactly there (A19).
5. **Sizes:** aim at 9-10 mm (about 56-60 dp/pt) for what is used often, on the move or in series; platform 44 pt/48 dp as lower limit; 12-14 mm for corners and older users; 24 CSS px is only the compliance floor.

## 10. Popular rules checked

- "49 % one-handed": see A01/A02 (2013, snapshot in public, says nothing about preference).
- "75 % use one hand": wrong copy of "75 % use one thumb" (A02).
- "Everything to the bottom": only half right (A17, A22).
- "Screen edges are fast (Fitts)": desktop rule; on touch disputed (A39-A42).
- "48 dp = 9 mm": Google's text; by definition of dp 7.6 mm (A31).
- "Apple minimum 44 pt": the current HIG table lists 44 as default and 28 as minimum on iOS (A30), while the Buttons page still says at least 44.
- "Fat fingers": length of thumb, occlusion and parallax matter, not thickness (A38, A46, A47).

## 11. Looked for, not found

- Rate of grip changes per minute/session.
- Representative field observation of holding on today's 6-7 inch phones (after ca. 2015), or home use; only the 2026 lab study.
- Measured comfortable thumb-reach map for phones held in landscape with two thumbs.
- A modern study of left-handed users with thumbs. A Utrecht thesis (n=135, mirrored layout, https://studenttheses.uu.nl/handle/20.500.12932/50033) exists, but the page refused access; its result is not used.
- Tested minimum distance (mm) between a dangerous and a harmless action.
- Error rates for accidental touches on bezel-less or curved phones: only patents and forum posts.
- Wet-screen data for current phones; glove/screen-protector data (not searched in depth).
- Reach on folding phones when open.
- Full texts behind paywall: Bergstrom-Lehtovirta 2014, Avrahami 2015, Holz 2011, Matero 2012, Perry 2008, Park 2008, Hoober/Shank, Fei (Alibaba) thumb accuracy.
- Material 3 page text (JavaScript only); Google support/Android developer pages used in its place.

## 12. Seems to belong to nobody

- Camera cut-outs, rounded corners and safe areas as limits for control placement.
- Pain/fatigue from long thumb use (repetitive strain), session length.
- Physical accessories: cases, screen protectors, pop-grips.
- User-adjustable control size, position and side as a feature of its own (W3C encourages offering larger target options).
- Real physical size: dp, pt and CSS px do not guarantee mm; nobody measures on devices.
- Motor impairment, tremor, one-handed people beyond the WCAG minimum.
- Hover/precision differences between lift-off and press-down activation, drag cancelling.
