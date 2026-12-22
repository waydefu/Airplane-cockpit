// SPDX-License-Identifier: GPL-2.0-only
// The "地勤" sheet: one button for every service and every door, built from their tables. Like the control panel it only
// builds and refreshes elements; the page decides what a press does (data-service → requestService, data-door → operateDoor).
import {DOOR_IDS} from "./doors-logic.mjs";
import {doorName, doorStatus, serviceStatus} from "./ground-panel-logic.mjs";
import {SERVICES} from "./ground-services.mjs";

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

/** Fills two empty elements of class "list". Returns the entries for refreshGroundPanel(). */
export function buildGroundPanel(services, doors) {
  const entries = [...SERVICES.map(({id, label}) => row("service", id, label)), ...DOOR_IDS.map(id => row("door", id, doorName(id)))];
  for (const entry of entries) (entry.kind === "service" ? services : doors).append(entry.button);
  return entries;
}

const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

/** Writes the state texts; touches the page only where something changed. `nextId`: the service the guide asks for. */
export function refreshGroundPanel(entries, state, nextId) {
  for (const {kind, id, button, text, action} of entries) {
    const now = kind === "service" ? serviceStatus(state, id) : doorStatus(state, id);
    setText(text, now.text);
    setText(action, now.action);
    if (text.dataset.tone !== now.tone) text.dataset.tone = now.tone;
    // Not `disabled`: a press still answers with the reason, and the focus is not lost.
    const idle = String(!now.action);
    if (button.getAttribute("aria-disabled") !== idle) button.setAttribute("aria-disabled", idle);
    button.classList.toggle("is-next", kind === "service" && id === nextId);
  }
}
