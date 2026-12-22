// SPDX-License-Identifier: GPL-2.0-only
// Tablet page 關於: what this tablet is and what it cannot do.
const line = (label, value, tone = "") => ({label, value, tone});

export const ABOUT_PAGE = {
  id: "about", on: true, title: "關於", parts: ["這台平板"],
  note: "本專案自製的示意畫面，不是 Airbus 或航空公司的軟體",
  rows: () => [
    line("用途", "地面展示，不可用於飛行"),
    line("資料", "全部來自模擬中的飛機狀態"),
    line("左右平板", "顯示同一頁（簡化）"),
    line("電源", "自帶電池，電量沒有模擬"),
    line("航圖、性能、飛行計畫", "尚未實作", "amber")
  ]
};
