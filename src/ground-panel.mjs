// SPDX-License-Identifier: GPL-2.0-only
// The "地勤" sheet: one button for every service and every door, and how much is to come on board, built from their tables. Like the control panel it only
// builds and refreshes elements; the page decides what a press does (data-service → requestService, data-door → operateDoor,
// data-load → changeLoad).
import {DOOR_IDS} from "./doors-logic.mjs";
import {amountStatus, doorName, doorStatus, serviceStatus} from "./ground-panel-logic.mjs";
import {SERVICES} from "./ground-services.mjs";
import {LOADS, TASKS} from "./load-logic.mjs";

function row(kind, id, name) {
  const button = document.createElement("button"),
    words = document.createElement("span"),
    text = document.createElement("em"),
    action = document.createElement("small");
  button.type = "button";
  button.dataset[kind] = id;
  words.append(name, text);
  button.append(words, action);
  return {kind, id, button, text, action};
}

/** How many of one thing: − and + large enough for a finger, with the number between them. Its two entries share the texts. */
function amountRow(id) {
  const box = document.createElement("div"), words = document.createElement("span"), text = document.createElement("em"), value = document.createElement("output");
  box.className = "amount";
  words.append(LOADS[id].label, text);
  const key = step => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.load = id;
    button.textContent = step < 0 ? "−" : "＋";
    button.setAttribute("aria-label", LOADS[id].label + (step < 0 ? "減少" : "增加"));
    return {kind: "load", id, step, button, text, value};
  };
  const entries = [key(-1), key(1)];
  box.append(words, entries[0].button, value, entries[1].button);
  return {box, entries};
}
/** The first service of the table that brings it: its amount stands below that one, seen before a press there locks it. */
const FIRST = Object.fromEntries(SERVICES.filter(({id}) => TASKS[id]).reverse().map(({id}) => [TASKS[id].load, id]));

/** Fills two empty elements of class "list". Returns the entries for refreshGroundPanel(). */
export function buildGroundPanel(services, doors) {
  const entries = [];
  for (const {id, label} of SERVICES) {
    const entry = row("service", id, label), load = TASKS[id]?.load;
    services.append(entry.button);
    entries.push(entry);
    if (!load || FIRST[load] !== id) continue;
    const amount = amountRow(load);
    services.append(amount.box);
    entries.push(...amount.entries);
  }
  for (const id of DOOR_IDS) {
    const entry = row("door", id, doorName(id));
    doors.append(entry.button);
    entries.push(entry);
  }
  return entries;
}

const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

const setIdle = (button, on) => {
  if (button.getAttribute("aria-disabled") !== String(on)) button.setAttribute("aria-disabled", String(on));
};

/** Writes the state texts; touches the page only where something changed. `nextId`: the service the guide asks for. */
export function refreshGroundPanel(entries, state, nextId) {
  for (const {kind, id, step, button, text, action, value} of entries) {
    if (kind === "load") {
      const now = amountStatus(state, id);
      setText(text, now.text);
      setText(value, now.value);
      setIdle(button, step < 0 ? !now.less : !now.more);
      continue;
    }
    const now = kind === "service" ? serviceStatus(state, id) : doorStatus(state, id);
    setText(text, now.text);
    setText(action, now.action);
    if (text.dataset.tone !== now.tone) text.dataset.tone = now.tone;
    // Not `disabled`: a press still answers with the reason, and the focus is not lost.
    setIdle(button, !now.action);
    button.classList.toggle("is-next", kind === "service" && id === nextId);
  }
}
