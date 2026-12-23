// SPDX-License-Identifier: GPL-2.0-only
// What a touch on a tablet changes: awake or asleep, which page, which part of the page. The tablets have a battery of
// their own, so none of this depends on the aircraft's power. 簡化: both tablets always show the same page.
// Pages and drawing are in the other tablet-*-logic.mjs modules. Pure rules.

/** false takes both tablets away as a whole: glass, taps and views. */
export const TABLETS_ON = true;

export const initialTablet = () => ({on: false, page: "", part: 0}); // page "": the first one there is

/** touch: {wake} | {sleep} | {page: id, title} | {part: index, title}. Returns the sentence shown to the user. */
export function touchTablet(s, touch) {
  const t = s.tablet;
  if (touch.wake) { t.on = true; return "平板已開啟（示意內容，不是航空公司的軟體）"; }
  if (touch.sleep) { t.on = false; return "平板已關閉"; }
  if (touch.page !== undefined) { t.page = touch.page; t.part = 0; }
  if (touch.part !== undefined) t.part = touch.part;
  return "平板：" + touch.title;
}
