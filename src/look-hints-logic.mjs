// SPDX-License-Identifier: GPL-2.0-only
// 去看: from where the user can watch what goes on, and what there is to be seen. A proposal in the list of the countdown;
// the picture goes there only for a press. Pure rules; look-away.mjs goes there and back.

const RIGHT = "outTerminal";
const HINTS = Object.freeze({
  apu: {view: "main", text: "下方螢幕：APU 的轉速與溫度"},
  inertial: {view: "captain", text: "機長的螢幕：姿態先回來，航向後到"},
  engine1: {view: "main", text: "中間的螢幕：N2、EGT 與燃油流量"},
  engine2: {view: "main", text: "中間的螢幕：N2、EGT 與燃油流量"},
  power: {view: "outFront", text: "機頭下方：電源線與電源車人員"},
  stairs: {view: "outFrontLeft", text: "左前門：登機梯靠上、機門打開"},
  boarding: {view: "outFrontLeft", text: "左前門：旅客從接駁車走上登機梯"},
  loadForward: {view: RIGHT, text: "前貨艙：行李一件件上輸送帶"},
  loadAft: {view: RIGHT, text: "後貨艙：行李一件件上輸送帶"},
  fuelling: {view: RIGHT, text: "右翼下方：加油車與油管"},
  catering: {view: RIGHT, text: "右前門：空廚車的車廂升起"},
  clearance: {view: "outFront", text: "機頭前方：耳機員與指揮員"}
});
/** {view, text} for a procedure of procedures-logic.mjs, or null. view: one of views.mjs or views-outside.mjs. */
export const hintFor = id => Object.hasOwn(HINTS, id) ? HINTS[id] : null;
