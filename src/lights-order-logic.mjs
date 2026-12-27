// SPDX-License-Identifier: GPL-2.0-only
// Which light and which sign is switched on when, and by whom: the only list of it. The departure asks for them in this order
// (departure-logic.mjs), the switches ask here whether they may shine now (exterior-lights-logic.mjs), and the manual shows
// the same table, which tests/lights-order.test.mjs compares. Pure rules; the sources are in REFERENCES, section 15.
//
// Two kinds: what may be on beside the ground crew, and what dazzles them and has to wait until the headset person has given
// the signal and walked away, but for the short answer to that signal, see answersWithLight(). Off always works.
import {headsetNear} from "./tug-crew-logic.mjs";
import {UNCOUPLING} from "./tug-logic.mjs";

const CREW = "機組", CABIN = "客艙組員";
const outside = field => ({get: s => Number(s.exteriorLights[field]), put: (s, i) => {s.exteriorLights[field] = i;}});
const landing = side => ({get: s => s.exteriorLights.landing[side], put: (s, i) => {s.exteriorLights.landing[side] = i;}});
const field = name => ({get: s => Number(s[name])});

/**
 * One row for each light and moment. id: its control, "" where the cockpit has none. label: as on the panel. when, who: for the manual.
 * beside: it may shine beside the ground crew. at: the moment in which the departure asks for it: stand, push, clear (to push), taxi, runway or
 * takeoff; "" is never asked for. want: the position it is asked to have at least. For what dazzles, lit: the first position in
 * which it shines, dark: the one it is put to for the crew, and put(s, position).
 */
export const LIGHTS = Object.freeze([
  {id: "NavLogoLtSwtch", label: "NAV & LOGO", beside: true, at: "stand", want: 1, when: "停機位上有交流電就開，整趟都開著", who: CREW, get: s => s.exteriorLights.navLogo},
  {id: "DomeLtSwtch", label: "DOME 等駕駛艙燈", beside: true, at: "", when: "需要時；晚上起飛前調暗", who: CREW},
  {id: "", label: "客艙燈", beside: true, at: "", when: "上下客時全亮；晚上起飛前調暗", who: CABIN},
  {id: "WingLtSwtch", label: "WING", beside: true, at: "", when: "要看機翼前緣有沒有結冰時", who: CREW},
  {id: "SeatBeltSwtch", label: "SEAT BELTS", beside: true, at: "push", want: 1, when: "加完油、推出前轉到 ON", who: CREW, ...field("seatbelts")},
  {id: "NoSmokingSwtch", label: "NO SMOKING", beside: true, at: "push", want: 1, when: "推出前在 AUTO：起落架放下時亮，收起時熄", who: CREW, ...field("noSmoking")},
  {id: "EmerExtLtSwtch", label: "EMER EXIT LT", beside: true, at: "push", want: 1, when: "推出前在 ARM：平常不亮，斷電時自動亮", who: CREW, ...field("emergencyLights")},
  {id: "BeaconLtSwtch", label: "BEACON", beside: true, at: "clear", want: 1, when: "收到後推許可、耳機員說地面淨空之後，亮到引擎停妥", who: CREW, ...field("beacon")},
  {id: "NoseLtSwtch", label: "NOSE → TAXI", beside: false, at: "taxi", want: 1, lit: 1, dark: 0, when: "耳機員走開、收到滑行許可之後", who: CREW, ...outside("nose")},
  {id: "TurnoffLtSwtch", label: "RWY TURN OFF", beside: false, at: "taxi", want: 1, lit: 1, dark: 0, when: "和 NOSE → TAXI 一起", who: CREW,
    get: s => Number(s.exteriorLights.turnoff), put: (s, i) => {s.exteriorLights.turnoff = i === 1;}},
  {id: "StrobeLtSwtch", label: "STROBE → ON", beside: false, at: "runway", want: 2, lit: 2, dark: 1, when: "收到進跑道許可，進跑道之前", who: CREW, ...outside("strobe")},
  {id: "LandingLtSwtch", label: "LAND L", beside: false, at: "takeoff", want: 2, lit: 2, dark: 1, when: "收到起飛許可之後", who: CREW, ...landing(0)},
  {id: "LandingLtRSwtch", label: "LAND R", beside: false, at: "takeoff", want: 2, lit: 2, dark: 1, when: "和 LAND L 一起", who: CREW, ...landing(1)},
  {id: "NoseLtSwtch", label: "NOSE → T.O", beside: false, at: "takeoff", want: 2, lit: 1, dark: 0, when: "收到起飛許可之後", who: CREW, ...outside("nose")}
].map(Object.freeze));

export const lightsAt = moment => LIGHTS.filter(({at}) => at === moment);
export const isMissing = ({get, want}, s) => get(s) < want;
/** What dazzles the crew, each control once. */
export const DAZZLING = Object.freeze(LIGHTS.filter(({beside, id}, i) => !beside && LIGHTS.findIndex(row => row.id === id) === i));
export const isLit = ({get, lit}, s) => get(s) >= lit;

const nameOf = ({label}) => label.split(" → ")[0];
const toAuto = ({id}) => id === "StrobeLtSwtch"; // AUTO does not shine on the ground
/** What the user does to put out this light; alone: without its name. */
export const howOff = (row, alone = false) => toAuto(row) ? (alone ? "" : "把 " + nameOf(row) + " ") + "轉回 AUTO" : "關掉" + (alone ? "" : " " + nameOf(row));
/** The first light that dazzles and is on, or undefined. */
export const dazzlingNow = s => DAZZLING.find(row => isLit(row, s));
/** Signs that wait: the seat belts stay open while it is fuelled. */
export const waitsForFuel = ({id}, s) => id === "SeatBeltSwtch" && Boolean(s.ground.services.fuelling);

/** On the stand: somebody goes to the power socket or comes back, or the start is prepared and watched from before the nose. */
const atStand = ({services, startClearance}) => startClearance || Boolean(services.clearance) || Boolean(services.power) && services.power.phase !== "active";
/** The ground crew works at the nose, or is about to. */
export const crewNear = s => s.departure.stage === "parked" ? atStand(s.ground) : headsetNear(s.departure.stage, s.departure.seconds);
const dazzles = (id, position) => DAZZLING.some(row => row.id === id && position >= row.lit);
const COMING = ["clearing", "cabinReady"];
/** "" or why this control may not be put there now. */
export function lightRefusal(s, id, position) {
  if (!dazzles(id, position) || !crewNear(s)) return "";
  const {stage} = s.departure;
  if (stage === "parked") return "先不要開：地勤在機頭前工作，燈會照到他們的眼睛";
  if (COMING.includes(stage)) return "先不要開：地勤正要到機頭前工作，燈會照到他們的眼睛";
  return "先不要開：耳機員還在機頭前，燈會照到他的眼睛。" + (stage === "afterStart" ? "他正在走開，等幾秒" : "等後推與拆拖車做完，他就會走開");
}
/**
 * The captain's answer to the pin and the thumb of the headset person: the taxi light flashes once. 示意: some crews wave instead. It is the
 * one light that shines while he is there, because it is meant for him, is short, and he stands far beside its beam.
 */
export const answersWithLight = s => s.departure.stage === "uncoupling" && s.departure.seconds >= UNCOUPLING.answer[0] && s.departure.seconds < UNCOUPLING.answer[1];
/** Really switches it, so the knob, the lamp and the displays show it. Until he has gone nobody else can switch it on. */
export const flashTaxiLight = s => {s.exteriorLights.nose = answersWithLight(s) ? 1 : 0;};
/** What is added to the answer on the stand, where everything may be tried while nobody is at the nose. */
export const lightHint = (s, id, position) => s.departure.stage === "parked" && dazzles(id, position) ? "（可以先試；實際上要等地勤走開才開）" : "";
/** "" or why nobody goes to the nose now. */
export const noseRefusal = s => dazzlingNow(s) ? "機頭前的地勤會被燈照到，請先" + howOff(dazzlingNow(s)) : "";
/** Puts out what dazzles, for a crew that is there all of a sudden: after a jump, or in a save from before this rule. Returns what it did, or "". */
export function crewLightsOff(s) {
  const lit = DAZZLING.filter(row => isLit(row, s)), off = lit.filter(row => !toAuto(row));
  for (const row of lit) row.put(s, row.dark);
  return lit.length ? [off.length && "已關掉 " + off.map(nameOf).join("、"), lit.length > off.length && "STROBE 轉回 AUTO", "免得照到地勤"].filter(Boolean).join("，") : "";
}
