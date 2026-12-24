// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 關於: what this tablet is, what it cannot do, and how its pages turn by themselves.
import {PHASES} from "./tablet-phase-logic.mjs";
const line = (label, value, tone = "") => ({label, value, tone});
const PARTS = [
  {title: "這台平板", rows: () => [
    line("用途", "網頁展示，不可用於飛行"),
    line("資料", "模擬中的飛機狀態與計畫值"),
    line("左右平板", "顯示同一頁（簡化）"),
    line("電源", "自帶電池，電量沒有模擬"),
    line("航圖、性能計算、降落", "尚未實作", "amber")
  ]},
  {title: "自動換頁", rows: s => [
    line("現在的階段", PHASES[s.tablet.phase].title),
    line("何時換頁", "階段改變時，換一次"),
    line("自己選的頁", "不會被換走"),
    line("藍點", "現在這個階段的頁"),
    line("恢復自動", "點有藍點的頁，或關閉再開")
  ]}
];

export const ABOUT_PAGE = {
  id: "about", on: true, title: "關於", parts: PARTS.map(part => part.title),
  note: "自製示意畫面，不是 Airbus 或航空公司軟體",
  rows: (s, part) => PARTS[part].rows(s)
};
