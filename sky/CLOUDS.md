# Clouds by data: amount, kind, height
Owner, 2026-12-23: 「要分多雲少雲，雲的形狀與高度都有資料可查」. This sheet is binding for the sky; where it differs from section 3 of TARGET.md, this one holds.

## 1. Amount (eighths of the sky, as airports report it)
| our button | report | eighths | says |
|---|---|---|---|
| 晴朗 | NSC / CAVOK | 0, at most a thin high veil | blue |
| 少雲 | FEW | 1-2 | single heads, wide blue |
| 疏雲 | SCT | 3-4 | cloud and blue about equal |
| 多雲 | BKN | 5-7 | more cloud than blue, holes |
| 陰天 | OVC | 8 | no blue; structure in the base |
rain, thunderstorm and fog are weather ON TOP of an amount, not an amount. 「裂雲」 of the first version is 多雲 (BKN) at middle height; 火燒雲 and 藍調時刻 are light, not weather.
Measure: share of the sky covered, seen from the ground over the whole dome (weighted by solid angle), must lie inside the eighths of its name.

## 2. Kinds and heights (WMO International Cloud Atlas; own words)
| kind | level (tropics) | form | elements as seen |
|---|---|---|---|
| Ci cirrus | high, 6-18 km | white threads, hair, silky bands, no shading | - |
| Cc cirrocumulus | high | fine white grains and ripples, no shading | under 1 deg |
| Cs cirrostratus | high | thin veil, halo around the sun possible | - |
| Ac altocumulus | middle, 2-8 km | field of rounded pieces or rolls, lit side and shaded side | 1-5 deg |
| As altostratus | middle, often higher | grey-blue sheet, sun as through ground glass, no halo | - |
| Ns nimbostratus | middle, reaching down | dark, diffuse from rain, sun gone, torn low pieces below | - |
| Sc stratocumulus | below 2 km | grey-white slabs or rolls with dark parts | over 5 deg |
| St stratus | below 2 km | even grey layer, sometimes torn | - |
| Cu cumulus | base below 2 km | sharp outline, cauliflower top, flat darker base | - |
| Cb cumulonimbus | base below 2 km, top into the high level | tower, smooth or fibrous anvil, very dark base | - |
Taiwan (25 N) lies between tropics and temperate: temperate levels are middle 2-7 km, high 5-13 km. In winter use the lower, in summer the higher (our choice).

## 3. What Songshan really reports (own count, sky/metar/stat.py)
Reports of RCSS 2021-2025, one per full hour, 41,278 hours (archive: Iowa Environmental Mesonet). Heights in feet above the airport. Biggest amount named in a report:
| 06-18 local | none | FEW | SCT | BKN | OVC |
|---|---|---|---|---|---|
| Dec-Feb | 1.5 % | 14.6 | 8.0 | 75.5 | 0.4 |
| Mar-May | 1.5 | 11.9 | 10.1 | 76.1 | 0.3 |
| Jun-Aug | 0.1 | 10.8 | 17.3 | 71.4 | 0.4 |
| Sep-Nov | 0.2 | 19.6 | 14.3 | 65.6 | 0.3 |
| lowest BKN or OVC layer (25 / 50 / 75 %) | Dec-Feb 2,200 / 3,200 / 5,000 | Mar-May 2,400 / 4,000 / 8,000 | Jun-Aug 3,500 / 8,000 / 18,000 | Sep-Nov 2,500 / 4,000 / 7,000 | |
- 80 % of all hours have TWO OR MORE layers, 55 % three or more. One single layer is the exception.
- The lowest layer is nearly always FEW, middle value 1,800 ft (half between 1,200 and 2,000).
- Taipei is a cloudy place: a cloudless sky is rare. OVC is hardly used by the observers; a closed sky is mostly two BKN layers, so do not read 0.3 % as "overcast is rare".
- July and August: cumulonimbus named in 1 % of the reports at 09:00, 4 % at 12:00, 21 % at 15:00, 5 % at 18:00. None in December to February.
- Rain, typical: FEW 500 ft, BKN 1,200-2,000 ft, BKN 2,500-3,500 ft.
- Limits: the archive tells amount and height, the KIND only for Cb and TCU. Which kind stands at which height is our reading of section 2. A higher layer hidden by a lower one is not reported.

## 4. Presets (made-up weather in the frame of the numbers; the page says 示意)
| button | layers (amount, kind, base ft) | reports like it |
|---|---|---|
| 晴朗 | Ci thin 25,000 | NSC |
| 少雲 | FEW Cu 2,500; Ci thin 25,000 | FEW025, the most frequent report in every season |
| 疏雲 | FEW Cu 2,000; SCT Cu/Sc 3,500 | FEW020 SCT035 |
| 多雲, summer | FEW Cu 2,500; BKN Ci/Cs 25,000 | FEW025 BKN250 |
| 多雲, autumn and spring (picture o01-o03, o22-o25) | FEW Cu 2,000; BKN Ac 10,000 | Ac height is our choice inside 2-7 km |
| 多雲, winter monsoon | FEW 1,200; BKN Sc 2,500; BKN Sc 4,000 | FEW012 BKN025 BKN040 |
| 陰天 | BKN Sc 2,500; OVC As 8,000 | our combination |
| 下雨 | FEW St torn 500; BKN Sc 1,800; OVC Ns 3,000 | FEW005 BKN018 BKN030 |
| 雷雨 (later) | FEW 1,500; SCT Cb 2,000; BKN 6,000 | July and August afternoons |

## 5. What the check must test
1. Share of the dome covered lies inside the eighths. 2. Every layer sits at its height: climbing through 2,500 ft passes the 2,500 ft layer, not another. 3. Elements have the width of their kind. 4. At least two layers move and are lit separately. 5. The report of the page (METAR-like text, ATIS, tower) names the same amount and height as the picture. 6. The same table feeds picture, light, report and turbulence: one source, in a *-logic.mjs with a test.
If the present build can not hold all of it: first amount and height of the presets 少雲, 多雲 (autumn), 陰天 and 下雨, the others as a list of what is missing in RESULT.md.

## 6. The first version against this (sky.json, 09:40 UTC)
| field | base-top km | cover in the file | by the eighths that is | so |
|---|---|---|---|---|
| fair (button 晴朗) | 1.53-1.97 | .18 | FEW | belongs to 少雲; 晴朗 needs an almost empty sky; base 5,000 ft, reports say about 2,500 |
| broken (裂雲) | 2.70-3.06 | .48 | SCT | name says BKN: needs .63-.88 (goal in TARGET 76-93 %) |
| closed (多雲) | 1.48-2.09 | .87 | BKN, upper end | fits 多雲 in amount; 陰天 with 8/8 is missing |
| burning, layers, streaks | 3.4-4.4 | .48 / .25 / .03 | SCT / FEW / none | kind changes with the HOUR: at dusk 晴朗 changes from cumulus at 1.5 km to altocumulus at 3.8 km. Amount, kind and height belong to the weather; the hour changes only light |
`cover` in the file may count differently from the eighths seen over the dome: measure it, do not trust the number.
Only one low or middle layer plus one high picture is drawn at a time; 80 % of the hours at Songshan have two or more reported.
