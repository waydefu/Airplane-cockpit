// SPDX-License-Identifier: GPL-2.0-only
// The "系統" sheet: builds its tabs from the control registry, draws every control as what it is in the cockpit (push
// button, knob, dimmer, switch, lever, handle) and keeps names, pointers and texts current.
import {CONTROL_GROUPS, controlsOfGroup, legend, stateText} from "./controls.mjs";
import {hasAc} from "./electrical-logic.mjs";
import {DIAL, NAME, clockwise, dialPlaces, shapeOf, trackRow} from "./panel-shapes-logic.mjs";
import {TALL, leavesOf} from "./panel-pages-logic.mjs";

function element(tag, attributes = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}
const button = (attributes, ...children) => element("button", {type: "button", ...attributes}, ...children);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const setAttribute = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
const nameOf = control => control.panelLabel || control.label;

/** Our own line drawings. The part that moves has the class "turns". */
function drawing(width, height, content) {
  const el = element("i", {"aria-hidden": "true"}); // the fills are in index.html, which light falls on what in styles.css
  el.innerHTML = `<svg viewBox="${-width / 2} ${-height / 2} ${width} ${height}" style="width:${width}px;height:${height}px">${content}</svg>`;
  return el;
}
const at = (radius, degrees) => {
  const a = degrees * Math.PI / 180;
  return (radius * Math.sin(a)).toFixed(2) + " " + (-radius * Math.cos(a)).toFixed(2);
};
const tick = (degrees, from, to) => `M${at(from, degrees)}L${at(to, degrees)}`;
const RING = 24.5, MARK_END = 29, OVER_END = 69; // radii of the scale around a knob; the last one ends below the upper name
const scale = (first, last) => `M${at(RING, first)}A${RING} ${RING} 0 ${last - first > 180 ? 1 : 0} 1 ${at(RING, last)}`;
const GRIPS = {
  knob: '<rect class="grip" x="-8.5" y="-20.5" width="17" height="41" rx="7"/><path class="groove" d="M0-18V-3"/><path class="mark" d="M0-17V-4"/>',
  handle: '<path class="mark-fill" d="M-5-6L0-22L5-6Z"/><rect class="grip dark" x="-22" y="-7" width="44" height="14" rx="4"/>',
  dimmer: '<circle class="rim" r="16.5"/><circle class="grip ribbed" r="15"/><circle class="rim" r="13"/><path class="groove" d="M0-18V-5"/><path class="mark" d="M0-18V-6"/>',
  encoder: '<circle class="rim" r="20"/><circle class="grip ribbed" r="18"/><circle class="rim" r="15.5"/>'
};
// Round grips look the same all around, so the light on them stays above while they turn.
const SHADES = {dimmer: '<circle class="shade" r="17"/>', encoder: '<circle class="shade" r="20.5"/><circle class="grip top" r="12.5"/>'};
const dial = (kind, lines) =>
  drawing(DIAL, DIAL, `<circle class="cast" cy="4" r="29"/><path class="scale" d="${lines}"/><circle class="base" r="21"/>` +
    `<g class="turns">${GRIPS[kind]}</g>${SHADES[kind] || ""}`);

/** The part of a control that goes to its next position when tapped. */
function body(control, picture, ...more) {
  const text = element("small"), el = button({class: "body", "data-control": control.id}, picture, text, ...more);
  return {el, text, moving: picture.querySelector(".turns")};
}
/** One name of a position; tapping it goes straight there. */
const positionName = (control, index, attributes) => {
  const el = button({class: "name", "data-control": control.id, "data-position": String(index), "aria-pressed": "false", ...attributes});
  el.append(element("span", {}, ...control.positions[index].split(/(?<=\/)/).flatMap(part => [part, document.createElement("wbr")])));
  return el;
};
const group = (control, shape, style, ...children) => element("div",
  {class: "control " + shape, role: "group", "aria-label": control.label, title: control.help, style},
  element("span", {class: "title"}, nameOf(control)), ...children);

function pushButton(control) {
  // The well in the plate, the cap that moves in it, and the lamp behind the cap.
  const lit = element("em"), light = element("i", {}, element("b", {}, lit)), text = element("small");
  const el = button({class: "korry" + (control.motion.cover ? " has-cover" : ""), "data-control": control.id, title: control.help},
    element("span", {}, nameOf(control)), light, text);
  const show = state => {
    const lamp = legend(state, control.id);
    setText(lit, lamp.text);
    setAttribute(light, "data-tone", lamp.tone);
    setText(text, stateText(state, control.id));
  };
  return {el, entries: [{id: control.id, button: el, show}]};
}

/** The angle between two positions, for a knob that a finger is turning. */
const angleAt = (degrees, at) => {
  const below = Math.min(Math.floor(at), degrees.length - 2);
  return degrees[below] + (degrees[below + 1] - degrees[below]) * (at - below);
};
/**
 * Draws the moving part with turn(position): where the state says, or while a finger holds it where the finger is.
 * Returns {show(position), hold(position, or null to let go)}; a held position may lie between two others.
 */
function holding(turn) {
  let held = false, now = 0;
  return {
    show(position) { now = position; if (!held) turn(now); },
    hold(at) { held = at !== null; turn(held ? at : now); }
  };
}
const slideOf = (control, area, hold, way) => ({id: control.id, area, hold, way, last: control.positions ? control.positions.length - 1 : null});

/** Entries of a control with position names: its body, which shows the state, and every name. */
function withNames(control, main, names, moving) {
  const show = state => {
    const now = control.position(state);
    const words = stateText(state, control.id), name = control.positions[now];
    moving.show(now);
    setText(main.text, words);
    setAttribute(main.el, "aria-label", control.label + "，現在在 " + name + (words === name ? "" : "（" + words + "）") + "，按一下換到下一個位置");
  };
  return [{id: control.id, button: main.el, show}, ...names.map((el, index) => ({
    id: control.id, index, button: el, show: state => setAttribute(el, "aria-pressed", String(control.position(state) === index))
  }))];
}

function dialControl(control) {
  const degrees = control.motion.stops.map(d => clockwise(control.motion, d)), {places, above, below} = dialPlaces(degrees);
  // A name above the others is joined to its place on the scale by a line between them.
  const lines = scale(degrees[0], degrees.at(-1)) + degrees.map((d, i) => tick(d, RING, places[i].column === "over" ? OVER_END : MARK_END)).join("");
  const main = body(control, dial(control.motion.kind, lines));
  const names = places.map((p, i) => positionName(control, i, {"data-column": p.column, style: `--y:${p.y}px;--text:${p.text}px`}));
  const oneWay = places[0].column === "top" ? " one-way" : "";
  const el = group(control, "dial" + oneWay, `--above:${above}px;--below:${below}px`, main.el, ...names);
  const moving = holding(at => { main.moving.style.transform = `rotate(${angleAt(degrees, at)}deg)`; });
  return {el, entries: withNames(control, main, names, moving), slide: slideOf(control, el, moving.hold)};
}

function trackControl(control) {
  const {motion, positions} = control, last = positions.length - 1, height = positions.length * NAME;
  const lever = motion.kind === "lever", row = index => trackRow(motion, index);
  const y = index => (row(index) - last / 2) * NAME;
  const picture = lever
    ? drawing(36, height, `<rect class="base" x="-5" y="${-last * NAME / 2 - 9}" width="10" height="${last * NAME + 18}" rx="5"/>` +
      `<path class="scale" d="${positions.map((_, i) => `M9 ${y(i)}H16`).join("")}"/>` +
      '<g class="turns"><rect class="cast" x="-20" y="-11" width="40" height="28"/><rect class="grip top" x="-15" y="-9" width="30" height="18" rx="4"/><path class="groove" d="M-10 0H10"/></g>')
    : drawing(36, height, '<circle class="cast" cy="3" r="20"/><path class="collar" d="M-7.5-13h15l7.5 13-7.5 13h-15l-7.5-13Z"/><circle class="base" r="9"/><rect class="stem" x="-4" y="0" width="8" height="1"/>' +
      '<circle class="turns grip ball" r="8.5"/>');
  const stem = picture.querySelector(".stem"), main = body(control, picture);
  const names = positions.map((_, i) => positionName(control, i, {style: `grid-row:${row(i) + 1}`}));
  const reach = lever ? NAME : last > 1 ? 34 : 50; // a switch stops short of its names
  const el = group(control, positions.length < TALL ? "track" : "track tall", "", element("div", {class: "face"}, main.el, element("div", {class: "names"}, ...names)));
  const moving = holding(at => {
    const place = (row(at) - last / 2) * reach;
    main.moving.style.transform = `translateY(${place}px)`;
    if (stem) stem.style.transform = `scaleY(${place})`;
  });
  return {el, entries: withNames(control, main, names, moving), slide: slideOf(control, el, moving.hold, (row(1) - row(0)) * reach)};
}

/** − and + of a dimmer go one level at a time and stop at the ends. */
function dimmerControl(control) {
  const degrees = control.motion.stops, last = degrees.length - 1;
  const main = body(control, dial("dimmer", scale(degrees[0], degrees[last]) + tick(degrees[0], RING, MARK_END) + tick(degrees[last], RING, MARK_END)));
  const level = element("b", {class: "level"});
  const step = (by, sign, word) => button({class: "step", "data-turn": control.id, "aria-label": control.label + word}, sign);
  const steps = [step(-1, "−", " 調暗"), step(1, "+", " 調亮")];
  const moving = holding(at => { main.moving.style.transform = `rotate(${angleAt(degrees, at)}deg)`; });
  const show = state => {
    const now = control.position(state);
    moving.show(now);
    setText(level, control.positions[now]);
    setText(main.text, stateText(state, control.id));
    setAttribute(main.el, "aria-label", control.label + "，現在 " + control.positions[now] + "，按一下轉一格");
  };
  const ends = [0, last].map((end, i) => ({id: control.id, step: i ? 1 : -1, button: steps[i],
    show: state => setAttribute(steps[i], "aria-disabled", String(control.position(state) === end))}));
  const el = group(control, "dimmer", "", main.el, level, element("div", {class: "steps"}, ...steps));
  return {el, entries: [{id: control.id, button: main.el, show}, ...ends], slide: slideOf(control, el, moving.hold)};
}

/** A knob that only selects a target value: the window above it shows what is selected, never what the aircraft does. */
function encoderControl(control) {
  const {target, step, stepper} = control, main = body(control, dial("encoder", "")), readout = element("output", {id: target + "Readout"});
  main.el.setAttribute("aria-label", stepper + "旋鈕，按一下加一格");
  const adjust = (delta, sign, word) => button(
    {class: "step", "data-adjust": target, "data-delta": String(delta), "aria-label": stepper + word}, sign);
  const el = group(control, "encoder", "", readout, main.el,
    element("div", {class: "steps"}, adjust(-step, "−", "減少"), adjust(step, "+", "增加")));
  setText(main.text, "選定" + stepper);
  const show = state => {
    main.moving.style.transform = `rotate(${state[target] / step * 11.25 % 360}deg)`;
    setAttribute(readout, "data-dark", String(!hasAc(state))); // like the FCU of the 3D cockpit
  };
  return {el, entries: [{id: control.id, button: main.el, show}], slide: slideOf(control, el, () => {})}; // the state itself follows the finger
}

const BUILD = {push: pushButton, dial: dialControl, track: trackControl, dimmer: dimmerControl, encoder: encoderControl};

/**
 * Fills the tab list and the panel holder. Call before ui.mjs binds the tabs. Each tab is a row of leaves, plates that
 * fit on a phone. Returns {entries, slides}. An entry for everything that can be tapped: {id, button, show(state)} for a
 * control itself, with `index` for one of its positions and with `step` for the − and + of a dimmer. A slide for
 * everything that a finger can move, see bindSlides() in panel-slide.mjs.
 */
export function buildControlPanel(tabs, holder) {
  const entries = [], slides = [];
  CONTROL_GROUPS.forEach(({id, title}, index) => {
    const words = /^\p{Script=Han}{4}$/u.test(title) ? [title.slice(0, 2), element("wbr"), title.slice(2)] : [title];
    tabs.append(button({role: "tab", "data-tab": id, "aria-selected": String(index === 0)}, ...words));
    const leaves = leavesOf(controlsOfGroup(id)).map(rows => {
      const parts = rows.flatMap((row, at) => row.map(control => {
        const part = BUILD[shapeOf(control)](control);
        if (control.place) part.el.style.gridArea = at + 1 + "/" + control.place[1] + (part.el.matches(".tall") ? "/auto/span 2" : ""); // row / column
        entries.push(...part.entries);
        if (part.slide) slides.push(part.slide);
        return part.el;
      }));
      const mixed = rows[0][0].place ? " mixed" : rows[0].length > 4 ? " five" : "";
      return element("div", {class: "plate" + mixed}, ...parts);
    });
    holder.append(element("div", {class: "leaves", role: "tabpanel", "data-panel": id}, ...leaves));
  });
  return {entries, slides};
}

/** Brings the panel up to date; touches the page only where something changed. The guide's next control gets a
 * highlight: `nextId`, and only its position `nextPosition` if it has several. */
export function refreshControlPanel(entries, state, nextId, nextPosition) {
  for (const entry of entries) {
    entry.show(state);
    entry.button.classList.toggle("is-next", entry.id === nextId && !entry.step && entry.index === nextPosition);
  }
}
