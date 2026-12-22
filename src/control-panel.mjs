// SPDX-License-Identifier: GPL-2.0-only
// The "系統" sheet: builds its tabs, buttons and steppers from the control registry and keeps their texts current.
import {CONTROLS, CONTROL_GROUPS, controlById, legend, stateText} from "./controls.mjs";

function element(tag, attributes = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}
const button = (attributes, ...children) => element("button", {type: "button", ...attributes}, ...children);

function pushButton(control) {
  const light = element("i"), text = element("small");
  const el = button({class: "korry", "data-control": control.id, title: control.help},
    element("span", {}, control.panelLabel || control.label), light, text);
  return {id: control.id, button: el, light, text};
}

/** One button for each position, so a lever can be set directly instead of tapping through its positions. */
function positionRow(control) {
  const text = element("small"), choices = element("div", {role: "group", "aria-label": control.label});
  const entries = control.positions.map((name, index) => {
    const el = button({"data-control": control.id, "data-position": String(index), "aria-pressed": "false"}, name);
    choices.append(el);
    return {id: control.id, index, button: el};
  });
  entries[0].text = text; // the state text belongs to the row, one entry is enough to keep it current
  const row = element("div", {class: "position-row", title: control.help},
    element("span", {}, control.panelLabel || control.label), text, choices);
  return {row, entries};
}

function stepperRow(control) {
  const step = (delta, sign, word) => button(
    {"data-adjust": control.target, "data-delta": String(delta), "aria-label": control.stepper + word}, sign);
  return element("div", {class: "fcu-row", title: control.help},
    element("span", {}, control.panelLabel),
    step(-control.step, "−", "減少"), element("output", {id: control.target + "Readout"}), step(control.step, "+", "增加"));
}

/** Fills the tab list and the panel holder. Call before ui.mjs binds the tabs. Returns an entry for every button:
 * {id, button, …} for a push button, {id, index, button, …} for one position of a control with several. */
export function buildControlPanel(tabs, holder) {
  const buttons = [];
  CONTROL_GROUPS.forEach((group, index) => {
    const members = CONTROLS.filter(c => c.group === group.id), steppers = members.some(c => c.stepper);
    tabs.append(button({role: "tab", "data-tab": group.id, "aria-selected": String(index === 0)}, group.title));
    const plate = element("div", {class: steppers ? "plate fcu" : "plate", role: "tabpanel", "data-panel": group.id});
    for (const control of members) {
      if (control.stepper) { plate.append(stepperRow(control)); continue; }
      if (control.positions) {
        const {row, entries} = positionRow(control);
        plate.append(row);
        buttons.push(...entries);
        continue;
      }
      const entry = pushButton(control);
      plate.append(entry.button);
      buttons.push(entry);
    }
    holder.append(plate);
  });
  return buttons;
}

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

function refreshPosition(entry, state) {
  const pressed = String(controlById(entry.id).position(state) === entry.index);
  if (entry.button.getAttribute("aria-pressed") !== pressed) entry.button.setAttribute("aria-pressed", pressed);
}
function refreshLamp(entry, state) {
  const lamp = legend(state, entry.id);
  setText(entry.light, lamp.text);
  if (entry.light.dataset.tone !== lamp.tone) entry.light.dataset.tone = lamp.tone;
}

/** Writes lamps and state texts; touches the page only where something changed. The guide's next control gets a
 * highlight: `nextId`, and only its position `nextPosition` if it has several. */
export function refreshControlPanel(buttons, state, nextId, nextPosition) {
  for (const entry of buttons) {
    if (entry.index === undefined) refreshLamp(entry, state);
    else refreshPosition(entry, state);
    if (entry.text) setText(entry.text, stateText(state, entry.id));
    entry.button.classList.toggle("is-next", entry.id === nextId && (entry.index === undefined || entry.index === nextPosition));
  }
}
