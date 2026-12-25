# E - Learning, finding the way, and testing (phone interfaces in general)

Research date: 2026-12-25 (UTC). English notes for the group.

How to read this file
- "opened" = I read the source itself (page or PDF). "via" = I read a secondary source that reports it; the original could not be opened. "excerpt only" = seen only in a search-tool excerpt. Anything "excerpt only" must not be used as a firm number.
- Evidence classes: study / standard / guideline / practice (practitioner with own data or long practice) / opinion.
- Where the evidence comes from web, desktop or games and not from phones in general, the row says so.

## 1. First use, onboarding, tutorials

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E1 | Reading an up-front card tutorial did not help: task success 91 % (read) vs 94 % (skipped), p=0.443, n.s.; time 93.5 s vs 85.2 s, n.s.; perceived ease on a 1-7 scale LOWER after the tutorial, 4.92 vs 5.49, p=0.047. | Study, n=70 (35 per group), between subjects, remote unmoderated, 4 little-known simple iPhone apps, opened. Tutorial reading time was not even counted. Limits: iOS only, simple apps, first use only, p close to .05. | NN/g 2020 https://www.nngroup.com/articles/mobile-tutorials/ |
| E2 | Tutorials pay only when the thing is complex and unlike what people know. In the most complex of three products, in-context tutorials gave +29 % use time and +75 % progress; in the two simpler ones no significant gain in engagement. | Study, >45,000 users (13,158 / 22,417 / 9,743), multivariate live test, opened. CONDITION: three computer games on desktop in 2012; measured is staying and progress, not ease. Transfer to phones is an inference. | Andersen et al., CHI 2012 https://grail.cs.washington.edu/projects/game-abtesting/chi2012/chi2012.pdf |
| E3 | Same study: instructions given at the moment of need beat an up-front manual (+16 % time, +40 % progress), again only in the complex product. A help button on demand helped in the complex one, had no effect in the second, and a negative one in the third. | As E2 | as E2 |
| E4 | Onboarding, if needed at all: quick, optional, interactive ("Teach through interactivity"); prefer a set of context tips to one single flow; a skipped tutorial is not shown again but stays easy to find (help, account or settings); do not explain the system or the device. | Guideline (Apple HIG, change log June 2024), opened | https://developer.apple.com/design/human-interface-guidelines/onboarding |
| E5 | Fix the design first, onboard second. Instructional onboarding only for new or unfamiliar interaction; no customising of looks before use; ask only for data needed to start, say why, offer skip. | Practice (NN/g 2020), opened; based partly on E1 | https://www.nngroup.com/articles/mobile-app-onboarding/ |
| E6 | Tips: one or two sentences, for features of at most three actions; hide the tip from people who already used the feature; space tips, e.g. one per 24 h; no advertising in tips. | Guideline (Apple HIG, tips added Sept 2023), opened. Numbers are Apple's judgement, no study cited. | https://developer.apple.com/design/human-interface-guidelines/offering-help |
| E7 | Overlays that annotate the whole screen get dismissed fast and unread. One hint, for one interaction, when the user reaches it; make the hint look different from real controls (some test users tried to operate the picture). | Practice, NN/g 2014, observation without counts, opened | https://www.nngroup.com/articles/mobile-instructional-overlay/ |
| E8 | Help that is pulled by a signal of need works better than help that is pushed; it must be easy to dismiss AND to call back; show it beside the step, require no memorising. | Practice, NN/g 2023, no counts given, opened. Agrees with E3. | https://www.nngroup.com/articles/onboarding-tutorials/ |
| E9 | "Paradox of the active user": people start at once, do not read manuals, and do not invest in learning even when it would save time later. | Study-based concept: Carroll & Rosson 1987 (IBM observations, early 1980s; office computers), read via Nielsen 1998, opened | https://www.nngroup.com/articles/paradox-of-the-active-user/ |

Disagreement E1 vs E2: not a real contradiction. Simple app = tutorial is effort without return. Complex, unfamiliar system = guidance at the moment of need returns something. Both agree that up-front reading is the weakest form.

## 2. Mental models and conventions

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E10 | "Users spend most of their time on other sites" (Jakob's Law): people expect yours to work like those they know. | Opinion/practice, Nielsen 2000, web; a principle, not a measured number, opened | https://www.nngroup.com/articles/end-of-web-design/ |
| E11 | Mental models are beliefs, not facts; on mismatch, either change the system to fit or make the model clear with labels and guidance. Innovate only where clearly better. | Practice, NN/g 2024, opened | https://www.nngroup.com/articles/mental-models/ |
| E12 | Android: system Back (gesture or button) goes back through history and can leave the app; Up arrow in the top bar never leaves the app; inside the app the two behave the same; fixed start screen = last screen before leaving. | Guideline (Android developers), opened | https://developer.android.com/guide/navigation/principles |
| E13 | iOS: Back button at top plus swipe back; swipe down or a top-bar button closes a modal/sheet. Use standard Back/Close symbols and behaviour. A custom gesture must never be the only way to an important action. | Guideline (Apple HIG: toolbars, modality, sheets, gestures, designing for iOS), opened | https://developer.apple.com/design/human-interface-guidelines/modality ; https://developer.apple.com/design/human-interface-guidelines/gestures |
| E14 | Other Android/iOS differences named by Google: title left-aligned by default on Android; Android trends to a close icon where iOS uses text such as Cancel/Done; segmented controls become tabs; no chevron on list rows, few dividers; system bars differ. Bottom navigation is common to both, 5 items or fewer. | Guideline (Android), opened | https://developer.android.com/design/ui/mobile/guides/foundations/translate-designs |
| E15 | Back is used about 50 % more than Home on Android. After a change of the system gesture people needed 1-3 days to adapt; at first they triggered Back when swiping a carousel. Only about 3-7 % of users opened a drawer by swiping; the rest tapped the menu button. | Practice, Google's own data 2019, no n published, opened | https://android-developers.googleblog.com/2019/08/gesture-navigation-backstory.html |

## 3. Finding the way, flows, back and exit, search

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E16 | "Three clicks" is not a law: no more quitting after 3 clicks than after 12; the share of dissatisfied users stayed between 46 % and 61 % at all path lengths; failing to find is what frustrates. | Study, 44 users, 620 tasks, >8,000 clicks, web on desktop, 2003, opened | https://articles.centercentre.com/three_click_rule/ |
| E17 | Hidden navigation costs: discoverability more than 20 % lower than visible/partly visible navigation; on phones task time 15 % longer than with a combination of visible and hidden. | Study, n=179, 6 live websites, phone and desktop, 2016, opened. Ease ratings are for both devices together. | https://www.nngroup.com/articles/hamburger-menus/ |
| E18 | Follow what LOOKS like a new page: on phones, users expect Back to close a full overlay, undo a filter, return to the previous step. 59 % of shops fail in at least one of 4 back-button patterns, 37 % for overlays, 27 % for filters. | Practice with own data, Baymard 2020, e-commerce sites, opened | https://baymard.com/blog/back-button-expectations |
| E19 | Expanded section moved to the top of the screen looks like a new page; people press Back and leave. Let Back collapse it, or do not scroll. | Practice, NN/g 2015, opened | https://www.nngroup.com/articles/mobile-accordions/ |
| E20 | Always give an obvious way out of a modal; one sheet at a time; pair Done with Cancel or Back; if closing loses work, ask and offer to save. Name the modal's task in its title. | Guideline, Apple HIG, opened | https://developer.apple.com/design/human-interface-guidelines/sheets |
| E21 | Multi-step guidance suits newcomers and rare processes; it annoys people who do the task often: give those a faster way and reuse earlier choices as defaults. Show steps and current position, allow back, allow leave-and-resume, label buttons with the action. | Practice, NN/g 2017, opened | https://www.nngroup.com/articles/wizards/ |
| E22 | Start with one question per page, with a back link and a "Continue" button; test WITHOUT a progress indicator first. | Guideline, GOV.UK Design System (current), opened | https://design-system.service.gov.uk/patterns/question-pages/ |
| E23 | A 12-step progress bar was not seen by most users and confused or intimidated some; after removal completion rates were unchanged. | Practice, UK Carer's Allowance 2014, opened. LIMIT: before/after on the live service, author says in the comments it was not an A/B test; no numbers published. | https://designnotes.blog.gov.uk/2014/07/07/do-less-problems-as-shared-spaces/ |
| E24 | For long transactions over several sessions use a task list: named tasks starting with a verb, status on each (completed / to do), shown at start and at each return. Simplify first; often no list is needed. | Guideline, GOV.UK, opened | https://design-system.service.gov.uk/patterns/complete-multiple-tasks/ |
| E25 | A "check your answers" page at the end served users better than showing completed answers in every section; removing the latter left completion unchanged. | Practice, UK Carer's Allowance 2014, opened | https://userresearch.blog.gov.uk/6-case-studies-using-research-and-data-to-improve-a-live-service/ |
| E26 | Search: one clearly identified place; show scope; default to the wider scope; results while typing; recent and suggested terms. | Guideline, Apple HIG, opened | https://developer.apple.com/design/human-interface-guidelines/searching ; .../search-fields |
| E27 | More than two levels of "show more" usually go badly; people get lost between levels. | Practice, NN/g 2006, desktop time, opened | https://www.nngroup.com/articles/progressive-disclosure/ |
| E28 | Waiting: show progress above about 1 s; looped animation 2-10 s; percent done from 10 s. | Practice, NN/g 2014, opened (probably also another subject) | https://www.nngroup.com/articles/progress-indicators/ |

Disagreement on "show where one is": NN/g (E21) says show all steps; GOV.UK (E22/E23) found a step bar unseen and unneeded. Reason, as far as visible: NN/g speaks about configuration wizards, mostly seen on wide screens; GOV.UK about linear question forms with branches, where the number of steps is not fixed. Common ground: a clear page title, a way back, a review at the end, status when people return.

## 4. Interruptions, short sessions, divided attention

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E29 | On the move, one continuous look at the phone fell from 8-16 s (lab, cafe) to under 6 s (busy street, escalator); on the busy street about 8 looks away during one page load vs fewer than 1 in the lab; 51 % of loading time was spent looking at the surroundings vs 5 %. | Study, n=28 (20-26 and 41-47 years), field, 2005, old phones, average page wait 16 s, measured DURING waiting for a page, opened. So "4-second bursts" is not an attention span and not a law for reading. | https://www.interruptions.net/literature/Oulasvirta-CHI05-p919-oulasvirta.pdf |
| E30 | Interruptions of an app are rare (phone calls about 3 %, app switching about 8 %, at most 10 % of daily use) but expensive: finishing can take up to 4 times as long. | Study, log data, 3,611 Android users, 1.5 years, 2012, opened. "Up to" is the maximum, not the average. | https://interruptions.net/literature/Leiva-MobileHCI12.pdf |
| E31 | Average app session under one minute, almost one hour per day in total (>4,100 Android users). | Study, 2011, abstract in excerpt only (publisher pages refused). NN/g 2015 gives 72 s on phones vs 150 s on desktop, opened. | https://researchr.org/publication/BohmerHSKB11 ; https://www.nngroup.com/articles/mobile-ux/ |
| E32 | On return put people exactly where they were, including scroll position and half-filled input. Android quality rule: same state on return from recent apps and after lock; a short absence (minutes) = same state, longer = as close as possible or start screen. | Guideline, Android core app quality + Apple HIG "Launching", opened | https://developer.android.com/docs/quality-guidelines/core-app-quality ; https://developer.apple.com/design/human-interface-guidelines/launching |
| E33 | Users expect rotation or a short switch to another app to change nothing; the system may still end the app in between, so state must be saved actively. | Guideline, Android, opened | https://developer.android.com/topic/libraries/architecture/saving-states |

## 5. Settings and defaults, notifications, permissions

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E34 | Fewer than 5 % of users had changed ANY setting (150+ settings in Word); programmers and designers often changed over 40 %. Users assumed the maker had a reason for each default. | Practice, Spool 2011 about much older data; "several hundred" self-selected settings files, desktop, no paper, opened. Direction reliable, number old and not from phones. | https://archive.uie.com/brainsparks/2011/09/14/do-users-change-their-settings/ |
| E35 | Few settings; good defaults; rare choices in settings, frequent ones next to the thing they change; do not duplicate system settings. | Guideline, Apple HIG 2024 and Android (both say it), opened | https://developer.apple.com/design/human-interface-guidelines/settings |
| E36 | Default = what most people would choose, neutral, low risk, little battery/data, interrupts only if important. From 15 settings on: group under sub-screens. | Guideline, Android, opened | https://developer.android.com/design/ui/mobile/guides/patterns/settings |
| E37 | Unasked notification prompts are refused: about 99 % not accepted, 48 % actively denied. After a rule that the prompt may only follow a user's action, first-time acceptance 24 % (existing users) and 56 % (new users). | Study by the maker, Firefox telemetry 2019, 0.1 % sample of release users; 1.45 billion prompts in one month, opened. Browser, mostly desktop; self-selection explains part of the rise. | https://blog.mozilla.org/futurereleases/2019/11/04/restricting-notification-permission-prompts-in-firefox/ |
| E38 | Runtime permission requests on Android: 84 % granted, 16 % denied (microphone 23 %, calendar 10 %). Main reasons for denying: "the app shouldn't need this" 41 %, "it will still work without" 40 %, "can grant it later" 40 %. | Study, n=157, 6 weeks, in the field, 2017, opened. Participants knew they were in a study. | https://research.google.com/pubs/archive/46261.pdf |
| E39 | Adding a reason raised approval by 12 % on average; what the reason said had no observable effect. So a reason is effective even when empty: the honest wording is the designer's duty. | Study, n=772, online with screenshots, iOS style, 2014, opened | https://blues.cs.berkeley.edu/wp-content/uploads/2014/07/p91-tan.pdf |
| E40 | Ask when the user starts the feature; always allow "no"; go on with reduced function; do not nag. On Android a second "Deny" is final: the system no longer shows the dialog. | Guideline + platform behaviour, Android, opened. Apple says the same on timing (privacy page). | https://developer.android.com/training/permissions/requesting |
| E41 | Android 13+: notifications of a newly installed app are off until permitted; let people get to know the app first and ask after an action of theirs (e.g. tap on a bell). | Platform rule/guideline, opened | https://developer.android.com/develop/ui/views/notifications/notification-permission |
| E42 | People get many notifications: median 56 per day (n=278, 2016, Android); 63.5 per day (n=15, 2014). | Studies, first opened, second quoted in it | https://www.interruptions.net/literature/Pielot-MobileHCI18.pdf |
| E43 | Holding a notification back to a natural break (on average 4 min) cut the response time by 49.7 %. | Study, 687,840 users, 3 weeks, Yahoo Japan Android app, 2017, opened | https://www.interruptions.net/literature/Tsubouchi-UbiComp17.pdf |

## 6. Forms and typing

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E44 | Phone typing averages 36.2 words per minute with 2.3 % uncorrected errors; two thumbs 38.0, one finger 29.2. Auto-correct users were faster (43.4); users of word prediction slower. | Study, 37,370 volunteers, 2019, transcription test, opened. Self-selected from a typing-test site, young; correlation, not cause; English sentences only. | https://www.pokristensson.com/pubs/PalinEtAlMobileHCI2019.pdf |
| E45 | Every avoided field counts: take data from the system, prefill, offer a choice in place of typing, check each value at once, never prefill passwords. | Guideline, Apple HIG, opened | https://developer.apple.com/design/human-interface-guidelines/entering-data |
| E46 | Call the matching keyboard (type="email", "tel", inputmode="numeric") and autocomplete; label above the field, not a placeholder as label; do not ask twice for email/password; offer show password. | Guideline, web.dev, opened | https://web.dev/articles/sign-in-form-best-practices |
| E47 | A numeric keyboard makes each key's hit area 521 % larger than on the standard layout; 54 % of 48 big mobile shops did not use fitting keyboards everywhere; turn auto-correct off for names, addresses, email (79 % did not). | Practice with own data, Baymard 2015, e-commerce, opened; benchmark is old | https://baymard.com/blog/mobile-touch-keyboards |
| E48 | Checking a field when the user leaves it: success +22 %, errors -22 %, satisfaction +31 %, time -42 % against checking after submit. Relative changes, best variant. | Study, n=22, one registration form, desktop, 2009, opened. Small and old: take the direction, not the numbers. | https://alistapart.com/article/inline-validation-in-web-forms/ |
| E49 | WCAG 2.2: do not ask again in the same process for what was already entered (3.3.7, A); no memory test for login without alternative (3.3.8, AA); help in the same place on every page (3.2.6, A); same order of navigation (3.2.3, AA); say how to correct an error (3.3.3, AA); legal, money and data actions reversible, checked or confirmed (3.3.4, AA). | Standard, W3C Oct 2023, opened | https://www.w3.org/TR/WCAG22/ |

## 7. Beginners and daily users, older people

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E50 | Shortcuts are additional ways, never the only one: beginners can overlook them, daily users adopt them. Teach one shortcut right after the user did the action the slow way; hover hints do not exist on touch. | Practice, NN/g 2024, opened. Apple HIG gestures says the same. | https://www.nngroup.com/articles/ui-accelerators/ |
| E51 | Trial and error is among the top three ways to learn for 86 % of younger adults (20-49) but only 33 % of older ones (65+). Older people want exact steps and mostly prefer a manual, though many find it hard to use. Reasons against trying: frustration, unwanted changes. | Study, survey n=131 plus field study n=6, 2012, opened. Generations change; today's 65+ may differ. | https://www.cs.ubc.ca/labs/edapt/papers/leung2012.pdf |
| E52 | Consequence (my inference from E51, not measured): safe trying needs visible undo and an easy way back; step-by-step help should stay reachable. | Inference | - |
| E53 | Older users make more mistakes; advice is larger text and targets, tolerant input, clear correction. | Practice, NN/g, 123 people 65+, 3 rounds 2001-2019, 5 countries, opened; article gives no success or time numbers | https://www.nngroup.com/articles/usability-for-senior-citizens/ |
| E54 | Undo: many steps back, show what was undone, say beforehand what will be undone. | Guideline, Apple HIG, opened | https://developer.apple.com/design/human-interface-guidelines/undo-and-redo |

## 8. How to find out whether it is easy to operate

| Id | Claim | Evidence and conditions | Source |
|---|---|---|---|
| E55 | What the "5 users" rule says: found = N(1-(1-L)^n), with L=31 % average chance that one user shows a given problem; so 5 users find about 85 %. Meant as several rounds (3 x 5 with fixes between), for similar users; with distinct groups 3-4 (two groups) or at least 3 (more groups) each. | Practice/model, Nielsen 2000 after Nielsen & Landauer 1993, web/software, opened | https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/ |
| E56 | A single group of 5 is a gamble: average 85 %, but range 55 % to nearly 100 %; 10 users: 95 % average, at least 82 %; 15 users: 97 %, at least 90 %. | Study, Faulkner 2003: 60 users, one web time sheet, 100 random draws, VIA a newsletter summary (original refused). % is of problems found by all 60, not of all existing. | https://humanfactors.com/newsletters/enough_is_enough.asp |
| E57 | On large websites with free tasks the first five found only 35 % of problems. | Study, Spool & Schroeder 2001, VIA the same newsletter. Differs from 85 % because L falls when tasks and paths vary. | as E56 |
| E58 | To MEASURE (rates, times), not to find problems: about 40 people; 95 % confidence, +-15 % margin. About 30 = 90 %; below 20 risky. | Practice (calculated), NN/g 2021, opened. An older NN/g page (2006) said 20 with 90 % confidence and +-19 %; the 2021 page replaces it. | https://www.nngroup.com/articles/summary-quant-sample-sizes/ |
| E59 | Success rate: share who finish; define "done" before; if partly done, report levels as words with their own share, do not average invented numbers. | Practice, NN/g 2001, reviewed 2021, opened | https://www.nngroup.com/articles/success-rate-the-simplest-usability-metric/ |
| E60 | Tasks: realistic, doable, without the words of the interface and without listing the steps; let people do it, not say how they would. | Practice, NN/g 2014, opened | https://www.nngroup.com/articles/task-scenarios-usability-testing/ |
| E61 | SUS: 10 questions after the session, 0-100, NOT percent. Average 68 (SD 12.5; 446 studies, about 5,000 answers). School grades: C = 65.0-71.0, B from 74.1, A from 80.8, A+ from 84.1 (top 4 %). | Practice benchmark, Sauro & Lewis, read in Lewis' slides 2020 and in a 2022 journal paper, both opened. Mixed products, largely not phones. | https://torchi.wildapricot.org/resources/Documents/2020-Apr-7%20Jim%20Lewis%20-%20Perceived%20Usability%20-%20slides.pdf ; https://pmc.ncbi.nlm.nih.gov/articles/PMC9437782/ |
| E62 | Reference for phone apps: health apps 68.05 (SD 14.05) without fitness apps, 76.6 with them (117 scores, 114 apps). Known products: Excel 56.5, iPhone 78.5, Google search 93.4. | Studies: Hyzy et al. 2022, opened; Kortum & Bangor 2013 (>1,000 users) via Lewis' slides | as E61 |
| E63 | SEQ: one question after each task, 1 (very difficult) to 7 (very easy). Average about 5.3-5.6; NOT 4. | Format opened at NN/g. The average is from MeasuringU (>400 tasks, >10,000 users), EXCERPT ONLY: site refuses automated reading. Check before quoting. Real phone-app values, opened: 4.92 and 5.49 (E1). | https://www.nngroup.com/articles/measuring-perceived-usability/ ; https://measuringu.com/?p=140 |
| E64 | Learning is measured by repetition: same people, same task, 5-10 rounds until time stays flat, gaps as long as in real use; report first-time value and plateau separately. | Practice, NN/g, opened (publication year not noted) | https://www.nngroup.com/articles/measure-learnability/ |
| E65 | Heuristics: one evaluator finds about 35 % of the problems (6 projects); use 3-5 independent ones. | Study by the author, Nielsen 1994, not touch interfaces, opened | https://www.nngroup.com/articles/how-to-conduct-a-heuristic-evaluation/theory-heuristic-evaluations/ |
| E66 | Nielsen's 10 heuristics (1990 with Molich, reworked 1994 from 249 problems, texts 2020): status visible, real-world language, freedom/undo, consistency, error prevention, recognise not recall, flexible for experts, minimal, help with errors, help. Not made for touch. | Practice, opened | https://www.nngroup.com/articles/ten-usability-heuristics/ |
| E67 | Mobile checklist: 13 heuristics (the 10 + skills, pleasant and respectful interaction, privacy), 230 points, 72 of them mobile-specific. Tried out with only 2 designers and 10 users (40-60 years) on a tablet: serious problems 6 to 3. | Study, small, 2014, opened | https://pmc.ncbi.nlm.nih.gov/articles/PMC4177852/ |
| E68 | Different evaluators see different things: 4 evaluators watching the same 4 recordings; only 20 % of 93 problems were seen by all, 46 % by just one. So let two people watch and compare. | Study, Jacobsen, Hertzum & John 1998, EXCERPT ONLY (publisher refused) | https://test01.ku.dk/:obvius/pureproxy/3974268/en/publications/the-evaluator-effect-in-usability-tests |
| E69 | Lab or field? A realistic lab found 36 of 37 problems in 34 hours of work, the field 23 in 65 hours. A review ten years later: the question is not if, but when and how to go out. Other studies found more in the field. | Study 2004 (one hospital system) and review 2014, opened. Lab is fine for finding buttons and paths; go out for light, walking, one hand, interruptions. | https://vbn.aau.dk/ws/files/201676914/Kjeldskov_C80.pdf |
| E70 | On the phone: real device, the participant's own type of phone (used for at least 3 months), an outside camera that shows the fingers, both cellular and Wi-Fi. | Practice, NN/g 2014, opened. The part on weak screen recorders is outdated. | https://www.nngroup.com/articles/mobile-usability-testing/ |

### What to record on a phone in the hand (put together from E17, E29-E33, E55-E70; the list itself is my synthesis)
1. Finished without help? 2. First tap: right or wrong. 3. Wrong taps, near misses, unwanted gestures, use of Back. 4. Time. 5. SEQ after each task, SUS at the end. 6. How held, which hand, change of grip, thumb covering content. 7. Return after an interruption of 30 s on purpose: does the person know where he was? 8. Same task again a day or a week later. 9. Once walking or standing, with one hand, in bright light.

## 9. Popular sayings checked
- "3 clicks": refuted by the only published test found (E16).
- "5 users are enough": a model for finding problems over several rounds, not for measuring, not for one round (E55-E57).
- "68 is 68 %": wrong; it is the middle of the distribution (E61).
- "4-second attention on phones": looks during a page wait in a busy street in 2005 (E29).
- "95 % never change settings": one old desktop program, self-selected (E34).
- "First click right = 87 % success, else 46 %" (Bailey & Wolfson): repeated widely. I could NOT open the original; publisher page answered with an error. A related paper by the same author reports a ratio of 1.9, range 1.4-2.7 (excerpt only). Use as a method (log the first tap), not as a number.

## 10. Looked for, not found or not reachable
- General rate at which phone users skip or later remember a tutorial: no neutral study found; only single-company A/B tests told by vendors (a video service without its 4 slides: about +10 % logins, +6 % sign-ups, >160,000 people; excerpt only, page not readable).
- Original of Faulkner 2003, Spool & Schroeder 2001, Bailey & Wolfson, Bangor et al. 2009 (adjective scale), Boehmer 2011: servers refused (403/404/503).
- MeasuringU pages (SUS, SEQ, average completion rate): refuse automated reading. The often-quoted average completion rate of 78 % is therefore NOT confirmed.
- A controlled test "real phone in the hand versus phone frame on a computer" with numbers.
- Effect of checklists and of progress bars on phone set-up flows, measured independently.
- Novice-to-expert transition on phones, in numbers (survey by Cockburn et al. 2014 not reachable).
- Field experiment on context tips in ordinary phone apps.
- Newer replication of learning preferences of older people (E51 is from 2012).

## 11. Seems to belong to nobody
- Update shock: what a redesign does to daily users (cf. 1-3 days in E15); how to announce and phase changes.
- Offline and bad network: what the user sees, what is kept.
- Several devices, changing the phone, signing in again.
- Language length, right-to-left, input methods other than Latin keyboards; nearly all studies here are in English or from Western countries.
- Deceptive patterns: E37-E39 show acceptance can be raised by empty reasons; ethics need an owner.
- Situations in which a phone must not demand attention (walking, driving).
