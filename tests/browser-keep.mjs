// SPDX-License-Identifier: GPL-2.0-only
// What a phone does to the page: it is closed and opened again, the "back" button, the screen that goes dark, and the
// long frame-rate test, which must keep that from happening.
//   SMOKE_LAYOUT=desktop|phone (default: phone)   SMOKE_PARTS=save,begin,settings,back,screen,frames,cockpit,hands (default: all)
//   SMOKE_PICTURES=folder: also saves the start screen in every size
// All but "frames", "cockpit" and "hands" run without the 3D view, whose model never arrives: nothing here depends on it, and it is quicker.
import assert from "node:assert/strict";
import {TABLET, TABLETS} from "../src/tablet-logic.mjs";
import {HAPTIC_LEVELS, patternOf} from "../src/haptics-logic.mjs";
import {initialRest} from "../src/tablet-phase-logic.mjs";
import {arrived, browser, deckPoint, errors, LAYOUTS, controlIn, enterCold as cold, expectReady, modelPoint, open, part, press, pressTool, sheet, skip, stateOf, system, text, url, view, tabOf} from "./browser-kit.mjs";

const layout = LAYOUTS[process.env.SMOKE_LAYOUT || "phone"], pictures = process.env.SMOKE_PICTURES;
const visible = (page, id) => page.locator("#" + id).isVisible(), eventually = (page, run, arg) => page.waitForFunction(run, arg, {timeout: 8000, polling: 50});
/** A page with a history of its own, a clock that skip() moves, and a screen lock that is only written down. */
async function visit({model = false} = {}) {
  const page = await open(layout);
  page.asked = [];
  page.sent = []; page.on("request", r => { page.asked.push(r.url()); if (r.method() !== "GET" || r.postData()) page.sent.push(r.method() + " " + r.url()); });
  await page.addInitScript(() => {
    if (location.protocol === "about:") return;
    let ahead = 0; const real = performance.now.bind(performance);
    performance.now = () => real() + ahead; globalThis.skipSeconds = s => { ahead += s * 1000; };
    globalThis.held = 0; globalThis.locks = 0;
    const request = async () => {
      const lock = Object.assign(new EventTarget(), {released: false, async release() { if (!lock.released) { lock.released = true; globalThis.held--; lock.dispatchEvent(new Event("release")); } }});
      globalThis.held++; globalThis.locks++; return lock;
    };
    Object.defineProperty(navigator, "wakeLock", {value: {request}, configurable: true});
    if (!localStorage.getItem("a320-settings-v1")) localStorage.setItem("a320-settings-v1", JSON.stringify({tier: "low", coach: true, toolsRest: false}));
  });
  if (!model) await page.route(/\.glb$/, () => {});
  await page.goto("about:blank");
  await page.goto(url, {waitUntil: "domcontentloaded"});
  return page;
}
const ready = page => page.waitForFunction(() => document.querySelector("#panelHint").textContent);
async function reload(page) { await page.reload({waitUntil: "domcontentloaded"}); await ready(page); }
async function set(page, tab, id, position) { await system(page, tab); await press(page, controlIn(id, position)); }
const close = async page => { if (await visible(page, "sidePanel")) await press(page, "#sheetClose"); };

/** The start screen on phones of many sizes, upright and lying, with the bars of the browser: no text lies on another, and all of it can be read. */
const SIZES = [[393, 851], [393, 727], [412, 732], [360, 740], [390, 664], [375, 667], [360, 640], [360, 612], [375, 553], [320, 568], [851, 393], [915, 412], [851, 337], [844, 340], [800, 360], [740, 320], [667, 375], [568, 320], [1280, 800], [1366, 650], [1920, 1080]];
async function everythingFits(page, offer, name = offer ? "offer" : "first") {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    const seen = await page.evaluate(() => {
      const gate = document.getElementById("manualModal"), body = gate.querySelector(".gate-body"), foot = gate.querySelector(".gate-foot");
      const at = el => el.getBoundingClientRect(), notice = body.querySelector(".truth");
      body.scrollTop = 0; const first = at(body.firstElementChild).top, inSight = at(notice).bottom <= at(body).bottom - parseFloat(getComputedStyle(body).paddingBottom) + 1; // above the fade
      body.scrollTop = 1e5; const last = at(notice).bottom - at(body).bottom; body.scrollTop = 0;
      const shown = [...foot.children].filter(el => at(el).height).map(at);
      return {first, inSight, last, gap: at(foot).top - at(body).bottom, foot: at(foot).bottom - innerHeight, wide: document.documentElement.scrollWidth - innerWidth,
        overlaps: shown.some((a, i) => shown.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))};
    });
    const where = width + "x" + height + (offer ? " with the offer " : " ") + JSON.stringify(seen);
    assert.ok(seen.first >= 0 && seen.last <= 1 && seen.gap >= -1 && seen.foot <= 1 && seen.wide <= 0 && !seen.overlaps, where);
    if (offer) assert.ok(seen.inSight, "what this page is not has to be in sight: " + where);
    if (pictures) await page.screenshot({path: `${pictures}/start-${name}-${width}x${height}.png`});
  }
  await page.setViewportSize(layout.viewport);
}

/** The places of all buttons at the foot of the start screen, at every size. With the Tab key one comes from each to one below it or on its right. */
async function places(page) {
  const all = {};
  for (const [width, height] of SIZES) {
    await page.setViewportSize({width, height});
    const seen = all[width + "x" + height] = await page.evaluate(() => [...document.querySelectorAll("#manualModal .gate-foot button")].map(el => [el, el.getBoundingClientRect()]).filter(([, {height}]) => height)
      .map(([el, {left, top, right, bottom}]) => [el.id || el.dataset.begin, ...[left, top, right, bottom].map(Math.round)]));
    seen.slice(1).forEach(([id, left, top], i) => { const [before, , , right, bottom] = seen[i]; assert.ok(top >= bottom - 1 || left >= right - 1, `${width}x${height}: ${id} comes after ${before}`); });
  }
  await page.setViewportSize(layout.viewport);
  return all;
}

const parts = {
  async save() {
    const page = await visit(); await ready(page);
    assert.equal(await visible(page, "resumeButton"), false); assert.equal(await text(page, "enterButton"), "進入駕駛艙");
    await everythingFits(page, false); await cold(page);
    await set(page, "elec", "BatteryBtn1"); await set(page, "elec", "BatteryBtn2"); await set(page, "elec", "ExtPwrBtn");
    await sheet(page, "ground"); await press(page, '[data-service="fuelling"]');
    await set(page, "apu", "APUMasterBtn"); await set(page, "apu", "APUStartBtn"); await skip(page, 22);
    const before = await text(page, "apuReadout"); assert.match(before, /^START [3-6]\d%$/);
    await reload(page);
    assert.match(await text(page, "resumeWhen"), /^上次離開：剛才$/);
    assert.match(await text(page, "resumeWhat"), /^外部電源供電、APU 啟動中、地勤「加油」進行中、引導第 \d+／\d+ 步。$/);
    assert.equal(await text(page, "enterButton"), "從冷艙開始");
    for (const id of ["resumeButton", "enterButton"]) { const box = await page.locator("#" + id).boundingBox(); assert.ok(box.height >= 44, id); assert.ok(box.y + box.height <= layout.viewport.height, id); }
    await everythingFits(page, true);
    // A wrong tap loses nothing; then the flight goes on, but not before the cockpit is there or something is touched.
    await cold(page); assert.equal(await text(page, "powerReadout"), "OFF"); await reload(page);
    await press(page, "#resumeButton"); await skip(page, 30);
    const resumed = Number(/\d+/.exec(await text(page, "apuReadout"))[0]); assert.ok(resumed >= Number(/\d+/.exec(before)[0]) && resumed < 100, resumed + " after " + before);
    assert.equal(await text(page, "powerReadout"), "AC POWER"); await system(page, "elec"); assert.equal(await stateOf(page, "BatteryBtn1"), "自動");
    await set(page, "light", "DomeLtSwtch", 1); await skip(page, 50); assert.equal(await text(page, "apuReadout"), "AVAIL");
    // In the middle of an engine start.
    await set(page, "apu", "APUBleedBtn"); await sheet(page, "ground"); await press(page, '[data-service="clearance"]'); await skip(page, 100); await skip(page, 100); // the hose is on by now: it is taken off and stowed first
    await set(page, "eng", "eng_mode", 2); await set(page, "eng", "Rcutoff"); await skip(page, 30);
    assert.match(await text(page, "enginesReadout"), /^N2 [3-5]\d%$/, await text(page, "targetInfo")); await reload(page);
    assert.match(await text(page, "resumeWhat"), /2 號引擎啟動中/); await press(page, "#resumeButton");
    assert.match(await text(page, "enginesReadout"), /^N2 [3-6]\d%$/); await set(page, "light", "DomeLtSwtch", 0); await skip(page, 60);
    assert.equal(await text(page, "enginesReadout"), "1/2 慢車");
    // Reset takes the saved flight away, rubbish in the storage is as good as nothing.
    await system(page, "elec"); if (!await visible(page, "resetButton")) await press(page, '[data-tab="guide"]');
    await press(page, "#resetButton"); await reload(page); assert.equal(await visible(page, "resumeButton"), false);
    for (const rubbish of ["{", "null", '{"v":1,"at":1,"state":{"engines":"no"}}', '{"v":99,"at":1e12,"state":{}}']) {
      await page.evaluate(value => localStorage.setItem("a320-save", value), rubbish); await reload(page);
      assert.equal(await visible(page, "resumeButton"), false, rubbish);
    }
    assert.ok(!page.asked.some(address => address.includes("share/")), "the preview picture belongs to other sites");
    await page.close();
  },
  // A flight that begins further on: from the start screen, with a flight there already, without a connection, and from the cockpit.
  async begin() {
    const page = await visit(), choice = "#beginChoice [data-begin=", label = () => text(page, "enterButton"), asksFor = name => page.asked.some(address => address.includes(name));
    const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("a320-save")));
    await ready(page); assert.equal(await page.locator(choice + "cold]").getAttribute("aria-pressed"), "true"); assert.ok(!asksFor("begin-state-logic"), "only who wants it fetches it");
    for (const box of await page.locator("#beginChoice button").all()) { const {width, height} = await box.boundingBox(); assert.ok(width >= 44 && height >= 44, width + "x" + height); }
    // It cannot be fetched: that is said, and the cold aircraft is still there to be chosen.
    const file = "**/src/begin-state-logic.mjs*", isTold = () => page.waitForFunction(() => !document.getElementById("beginNote").hidden, null, {timeout: 60000}), first = await places(page);
    await page.route(file, route => route.abort()); await press(page, choice + "runway]"); await press(page, "#enterButton");
    await isTold(); assert.deepEqual(await places(page), first, "the note moves nothing"); assert.match(await text(page, "beginNote"), /沒有載入成功/); assert.equal(await label(), "進入駕駛艙"); await everythingFits(page, false, "note");
    await page.unroute(file); await press(page, choice + "runway]"); assert.equal(await visible(page, "beginNote"), false); assert.match(await page.locator("#manualModal .lead").textContent(), /跑道 10/);
    await eventually(page, () => document.querySelector("[data-lamp=ExtPwrBtn] em").textContent === ""); // the picture shows the lamps of that aircraft
    await press(page, "#enterButton"); await eventually(page, () => document.getElementById("manualModal").hidden);
    assert.equal(await text(page, "enginesReadout"), "2/2 慢車"); await eventually(page, () => /等待起飛許可/.test(document.querySelector(".depart strong")?.textContent)); assert.equal(await visible(page, "coach"), false, "the guide is over");
    await set(page, "light", "DomeLtSwtch", 1); await page.waitForTimeout(2600); assert.equal((await kept()).state.departure.stage, "askTakeoff");
    // Neither another choice nor the question moves anything that can be tapped, whether the flight is old or not.
    for (const days of [3, 0]) {
      await page.evaluate(at => { const save = JSON.parse(localStorage.getItem("a320-save")); addEventListener("pagehide", () => localStorage.setItem("a320-save", JSON.stringify({...save, at}))); }, Date.now() - days * 864e5); await reload(page);
      assert.equal(await page.locator("#enterButton").getAttribute("class"), days ? "solid" : "quiet"); const there = await places(page);
      await press(page, choice + "push]"); assert.deepEqual(await places(page), there, "another choice, " + days); await press(page, "#enterButton"); assert.match(await label(), /^放棄/); assert.deepEqual(await places(page), there, "the question, " + days);
    }
    // The note that a beginning has not come moves nothing either.
    await page.route(file, route => route.abort()); await reload(page); await press(page, choice + "push]"); const before = await places(page);
    await press(page, "#enterButton"); await page.waitForTimeout(500); await press(page, "#enterButton"); await isTold(); assert.deepEqual(await places(page), before, "the note above the offer"); await page.unroute(file);
    // There is a flight now, and it is not given up without a question. Whoever chooses anew is asked anew.
    await reload(page); assert.match(await text(page, "resumeWhat"), /2 具引擎慢車/); await press(page, choice + "boarded]"); assert.equal(await label(), "從登機完成開始"); await everythingFits(page, true, "begin");
    // A key that is held down repeats itself: that is one press, and does not answer the question. Pressed again it does.
    const hold = async id => { await page.locator(id).focus(); for (let i = 0; i < 25; i++) { await page.keyboard.down("Enter"); await page.waitForTimeout(40); } await page.keyboard.up("Enter"); };
    await hold("#enterButton"); assert.ok(await visible(page, "manualModal"), "a held key does not answer the question"); assert.equal(await label(), "放棄，從登機完成開始"); await press(page, choice + "boarded]"); assert.equal(await label(), "從登機完成開始");
    await page.locator("#enterButton").dblclick(); assert.ok(await visible(page, "manualModal"), "a double tap does not answer the question"); assert.equal(await label(), "放棄，從登機完成開始"); await everythingFits(page, true, "ask");
    await press(page, choice + "push]"); assert.equal(await label(), "從準備後推開始"); assert.match(await text(page, "resumeWhen"), /^上次離開/); await press(page, choice + "boarded]"); await press(page, "#enterButton");
    assert.equal((await kept()).state.departure.stage, "askTakeoff", "still there"); await page.waitForTimeout(500); await press(page, "#enterButton"); await eventually(page, () => document.getElementById("manualModal").hidden);
    assert.match(await text(page, "coachCount"), /^\d+\/\d+$/); assert.ok(await visible(page, "coach"), "the guide goes on"); assert.equal(await text(page, "apuReadout"), "AVAIL"); await page.waitForTimeout(2600); assert.equal((await kept()).state.departure.stage, "parked");
    // From the cockpit: the cold aircraft with one press as before, another one after a question that goes away by itself.
    const restart = "#restartChoice [data-begin="; await system(page, "guide"); assert.equal(await text(page, "resetButton"), "重設為冷艙"); await press(page, restart + "push]"); assert.equal(await text(page, "resetButton"), "跳到準備後推");
    await press(page, "#resetButton"); assert.equal(await text(page, "resetButton"), "確定重新開始"); assert.equal(await text(page, "powerReadout"), "AC POWER"); await page.waitForTimeout(6300); assert.equal(await text(page, "resetButton"), "跳到準備後推");
    const lines = () => page.locator("#resetButton").evaluate(el => { const words = document.createRange(); words.selectNodeContents(el); return new Set([...words.getClientRects()].map(({top}) => Math.round(top))).size; });
    if (await page.evaluate(() => matchMedia("(max-aspect-ratio:1/1)").matches)) for (const width of [390, 360, 320]) { await page.setViewportSize({width, height: 740}); assert.equal(await lines(), 1, "it does not break inside a word, " + width); }
    await page.setViewportSize(layout.viewport);
    await page.locator("#resetButton").dblclick(); assert.equal(await text(page, "resetButton"), "確定重新開始", "a double tap does not answer here either"); assert.equal((await kept()).state.departure.stage, "parked");
    await press(page, restart + "push]"); assert.equal(await text(page, "resetButton"), "跳到準備後推"); await hold("#resetButton"); assert.equal(await text(page, "resetButton"), "確定重新開始", "nor does a held key"); assert.equal((await kept()).state.departure.stage, "parked");
    await page.locator("#resetButton").press("Enter"); await eventually(page, () => /已從準備後推/.test(document.getElementById("targetInfo").textContent)); await eventually(page, () => /停在 88/.test(document.querySelector(".depart strong")?.textContent));
    assert.equal(await page.locator(".depart .solid").textContent(), "開始後推"); if (pictures) await page.screenshot({path: `${pictures}/restart.png`});
    await press(page, restart + "cold]"); await press(page, "#resetButton"); assert.equal(await text(page, "powerReadout"), "OFF"); assert.equal(await text(page, "coachCount"), "1/18"); await page.waitForTimeout(300); assert.equal(await kept(), null);
    await page.close();
  },
  // How strong the phone vibrates: the old switch is carried over, a choice is felt at once and kept; a browser that cannot do it says so.
  async settings() {
    const page = await visit(), chosen = () => page.locator("#hapticChoice .is-current").textContent(), felt = () => page.evaluate(() => window.felt.splice(0));
    const open = async () => { await cold(page); await part(page, "settings", "touch"); };
    await page.addInitScript(() => { window.felt = []; Object.defineProperty(Navigator.prototype, "vibrate", {configurable: true, value: pattern => { window.felt.push(pattern); return true; }}); });
    await page.evaluate(() => localStorage.setItem("a320-settings-v1", JSON.stringify({haptic: false}))); await reload(page); await open(); assert.equal(await chosen(), "關"); assert.equal(await visible(page, "hapticNone"), false);
    const [strong, off] = [HAPTIC_LEVELS.at(-1).id, HAPTIC_LEVELS[0].id]; await press(page, `[data-haptic=${strong}]`); assert.deepEqual(await felt(), [patternOf("push", strong)], "it is felt when it is chosen");
    await page.waitForTimeout(150); await press(page, `[data-haptic=${off}]`); assert.deepEqual(await felt(), []); await press(page, "[data-haptic=light]"); await reload(page); await open(); assert.equal(await chosen(), "輕", "kept");
    if (pictures) await page.screenshot({path: `${pictures}/settings.png`});
    // On the runway the altitude cannot be chosen any more. However long it is asked for, one press is told once, and the next one again.
    await reload(page); await press(page, "#beginChoice [data-begin=runway]"); await press(page, "#enterButton"); await eventually(page, () => document.getElementById("manualModal").hidden); await system(page, "fcu"); await page.waitForTimeout(500);
    await page.evaluate(() => { window.told = 0; new MutationObserver(() => { window.told++; }).observe(document.getElementById("targetInfo"), {childList: true}); }); await felt();
    const plus = page.locator("[data-adjust=altitude]").last(), knob = page.locator(controlIn("alt-sel"));
    const once = async what => { await page.waitForTimeout(300); assert.deepEqual([await felt(), await page.evaluate(() => window.told)], [[patternOf("refused", "light")], 1], what); await page.evaluate(() => { window.told = 0; }); };
    await plus.hover(); await page.mouse.down(); await page.waitForTimeout(1500); await page.mouse.up(); await once("held down"); await plus.click(); await once("pressed again");
    const {x, y, width, height} = await knob.boundingBox(); await page.mouse.move(x + width / 2, y + height / 2); await page.mouse.down(); for (let up = 0; up <= 90; up += 6) { await page.mouse.move(x + width / 2, y + height / 2 - up); await page.waitForTimeout(40); } await page.mouse.up(); await once("turned with the finger");
    // Choosing a control is felt as well, and what comes right after it is not lost.
    await page.evaluate(async () => { const {vibrate} = await import(new URL("./src/haptics.mjs", location.href)); vibrate("detent"); document.querySelector("[data-adjust=altitude]").click(); });
    await page.waitForTimeout(300); assert.deepEqual(await felt(), [patternOf("detent", "light"), patternOf("refused", "light")]);
    await page.addInitScript(() => { delete Navigator.prototype.vibrate; }); await reload(page); await open(); assert.equal(await visible(page, "hapticRow"), false); assert.match(await text(page, "hapticNone"), /iPhone/);
    if (pictures) await page.screenshot({path: `${pictures}/settings-none.png`});
    await page.close();
  },
  async back() {
    const page = await visit(), here = page.url(), closed = id => eventually(page, id => document.getElementById(id).hidden, id);
    await cold(page); await page.waitForTimeout(400);
    const entries = () => page.evaluate(() => history.length), first = await entries();
    await sheet(page, "systems"); await page.waitForTimeout(400); await page.goBack(); await closed("sidePanel"); assert.equal(page.url(), here);
    for (let i = 0; i < 6; i++) { await sheet(page, "settings"); await page.waitForTimeout(300); await press(page, "#sheetClose"); await page.waitForTimeout(300); }
    assert.ok(await entries() <= first + 1, "entries are left behind");
    // A dialog over the panel: one step each.
    await sheet(page, "settings"); if (!await visible(page, "aboutButton")) await press(page, '[data-show-part="about"]');
    await press(page, "#aboutButton"); await page.waitForTimeout(400);
    await page.goBack(); await closed("aboutModal"); assert.ok(await visible(page, "sidePanel")); await page.goBack(); await closed("sidePanel");
    // Nothing is open: ask first. Whoever goes on is asked again.
    const hint = () => eventually(page, () => /再返回一次/.test(document.getElementById("targetInfo").textContent));
    await set(page, "elec", "BatteryBtn1"); await close(page); await page.waitForTimeout(400); await page.goBack(); await hint(); assert.match(await text(page, "targetInfo"), /進度已存/); assert.equal(page.url(), here);
    await set(page, "elec", "BatteryBtn2"); await close(page); await page.waitForTimeout(400); await page.goBack(); await hint(); await page.goBack(); await page.waitForURL("about:blank");
    // Back again, and a reload in the middle of an open panel: the start screen has nothing to ask.
    await page.goto(url); await cold(page); await sheet(page, "systems"); await page.waitForTimeout(400); await reload(page); await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => history.state?.a320Layer ?? 0), 0); await page.goBack(); await page.waitForURL("about:blank");
    await page.close();
  },
  async screen() {
    const page = await visit(), held = () => page.evaluate(() => globalThis.held), until = n => eventually(page, n => globalThis.held === n, n);
    await ready(page); await page.waitForTimeout(500); assert.equal(await held(), 0, "not on the start screen");
    await cold(page); await until(1); await skip(page, 605); await until(0);
    await sheet(page, "settings"); await until(1); assert.equal(await page.evaluate(() => globalThis.locks), 2);
    if (!await visible(page, "awakeToggle")) await press(page, '[data-show-part="picture"]');
    await press(page, "#awakeToggle"); await until(0); await reload(page); await cold(page); await page.waitForTimeout(500); assert.equal(await held(), 0, "the setting is kept");
    await page.close();
  },
  // The long frame-rate test: what it says while it runs, stopping it, the text, and that it ends when nobody looks.
  async frames() {
    const page = await visit({model: true}), PART = 4; // seconds instead of a minute
    await page.route("**/src/long-bench-logic.mjs", async route => {
      const response = await route.fetch(), body = (await response.text()).replace("PART_SECONDS=60", "PART_SECONDS=" + PART);
      assert.ok(body.includes("PART_SECONDS=" + PART)); await route.fulfill({response, body});
    });
    await reload(page); await cold(page); await expectReady(page); await sheet(page, "settings");
    await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", {configurable: true, value: {async writeText(text) { if (globalThis.refuse) throw new Error("not allowed"); globalThis.copied = text; }}}); });
    if (!await visible(page, "longBenchButton")) await press(page, '[data-show-part="picture"]');
    const says = (id, pattern) => page.waitForFunction(([id, source]) => new RegExp(source).test(document.getElementById(id).textContent), [id, pattern.source], {timeout: 60000, polling: 50});
    const before = await page.evaluate(() => globalThis.held), start = () => press(page, "#longBenchButton");
    const asked = page.asked.length; await start(); await says("longBenchNote", /測試中：.*15 分鐘/); assert.equal(await page.locator("#benchButton").isDisabled(), true, "two tests at once");
    await eventually(page, n => globalThis.held === n, before + 1); assert.equal(await text(page, "longBenchButton"), "停止測試");
    await says("longBenchNote", /上一段：平均 [\d.]+ 幀/);
    await start(); await says("longBenchResult", /中途按了停止/); const told = await text(page, "longBenchResult");
    for (const pattern of [/第 1 段/, /第 2 段/, /機內，\d\d:\d\d，.*畫質 low/, /時間太短/, /網頁讀不到溫度/]) assert.match(told, pattern);
    assert.equal(await page.evaluate(() => globalThis.held), before, "the screen stays on after the test"); assert.equal(await page.locator("#benchButton").isDisabled(), false);
    await press(page, "#longBenchCopy"); await says("longBenchNote", /已複製/); assert.equal(await page.evaluate(() => globalThis.copied), told);
    await page.evaluate(() => { globalThis.refuse = true; }); await press(page, "#longBenchCopy"); await says("longBenchNote", /請長按/);
    assert.equal(await page.evaluate(() => getSelection().toString().replace(/\s/g, "")), told.replace(/\s/g, ""), "the text is marked for a copy by hand");
    if (pictures) await page.locator("#sidePanel").screenshot({path: `${pictures}/long-test.png`});
    // Hidden: nothing is drawn, so nothing can be measured. What there was is told on return, without the time in between.
    const hide = on => page.evaluate(on => { Object.defineProperty(document, "hidden", {configurable: true, get: () => on}); document.dispatchEvent(new Event("visibilitychange")); }, on);
    const free = () => page.waitForFunction(() => !document.getElementById("longBenchButton").disabled, null, {timeout: 60000});
    await free(); const from = Date.now(), AWAY = 20000; await start(); await says("longBenchNote", /上一段/); await hide(true); await page.waitForTimeout(AWAY); await hide(false); await says("longBenchResult", /畫面被切走或螢幕關掉，所以中斷/);
    const inSight = (Date.now() - from - AWAY) / 1000;
    const seconds = Number((await text(page, "longBenchResult")).match(/跑了 0 分 (\d+) 秒/)[1]); assert.ok(seconds >= PART - 1 && seconds <= inSight + 1, `seconds: ${seconds} of ${inSight}`);
    // Another weather makes other pictures: the minutes could not be compared. And a GPU that is lost gives none at all.
    await free(); await start(); await says("longBenchNote", /上一段/); await page.evaluate(() => document.querySelector('[data-weather="rain"]').click()); await says("longBenchResult", /中途改了視角、時間、天氣或畫質/); assert.match(await text(page, "longBenchResult"), /，晴朗，/, "the weather it was measured in");
    await free(); await start(); await says("longBenchNote", /上一段/); await page.evaluate(() => document.querySelector("#world").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()); await says("longBenchResult", /3D 畫面停住|效能測試已取消/);
    await free(); assert.equal(await page.locator("#benchButton").isDisabled(), false);
    assert.deepEqual(page.asked.slice(asked).filter(address => !address.startsWith(new URL(url).origin) && !/^(blob|data|about):/.test(address)), [], "something was asked for elsewhere"); assert.deepEqual(page.sent, [], "something was sent");
    await page.close();
  },
  // With the 3D view: the lamps of the cockpit and the aircraft go on together.
  async cockpit() {
    const page = await visit({model: true}); await cold(page); await expectReady(page);
    await set(page, "elec", "BatteryBtn1"); await set(page, "elec", "ExtPwrBtn"); await sheet(page, "ground"); await press(page, '[data-service="stairs"]');
    await sheet(page, "views"); await press(page, '[data-view="overhead"]'); await reload(page); await press(page, "#resumeButton"); await expectReady(page);
    assert.equal(await page.locator('[data-view="overhead"]').getAttribute("aria-pressed"), "true"); assert.equal(await text(page, "powerReadout"), "AC POWER");
    // Two minutes for the stairs and five seconds for the door. In two jumps: one tick makes up 120 seconds at most (runner.mjs).
    await skip(page, 100); await skip(page, 30); await sheet(page, "ground"); await eventually(page, () => /請登機梯離開/.test(document.querySelector('[data-service="stairs"]').textContent));
    // Back brings the hidden interface.
    await press(page, "#sheetClose"); await pressTool(page, "hideButton"); await page.waitForTimeout(400); await page.goBack();
    await eventually(page, () => document.getElementById("showButton").hidden); assert.ok(await page.locator(".dock").isVisible());
    await page.close();
  },
  // A control selected in the 3D cockpit, and what is done to the tablets there: closed one by one, and there again later.
  async hands() {
    const page = await visit({model: true}), here = page.url(), touch = layout.hasTouch, SETTLE = 800, last = async () => { await page.goBack(); await page.waitForTimeout(SETTLE); assert.equal(page.url(), here); };
    const tap = async ({x, y}) => { await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)); await page.waitForTimeout(SETTLE); await arrived(page); };
    const shown = () => page.evaluate(() => [".grip-bar", ".grip-back", "#sidePanel"].filter(s => !document.querySelector(s).hidden).join(" "));
    await cold(page); await expectReady(page); await set(page, "elec", "BatteryBtn1"); await set(page, "elec", "ExtPwrBtn"); await close(page);
    // Buttons this close to each other make the picture come closer to a finger first; a mouse is precise enough.
    await view(page, "overhead"); const button = await modelPoint(page, "overhead", "Eng1BleedBtn"), nearer = touch ? ".grip-back" : "", both = (".grip-bar " + nearer).trim();
    const knob = !touch ? await modelPoint(page, "overhead", "XbleedKnb") : await page.evaluate(async ({x, y}) => { // where it lies once the picture is closer to the button
      const load = name => import(new URL("./src/" + name, document.baseURI).href), {createPlaces, project} = await load("aim-logic.mjs"), {writePose, POSE_SIZE} = await load("views.mjs"), {initialState} = await load("sim.mjs");
      const places = createPlaces(await (await fetch("./public/assets/a320/cockpit.opt.json")).json()), size = {width: innerWidth, height: innerHeight}, pose = writePose(new Float64Array(POSE_SIZE), "overhead", innerWidth / innerHeight), dock = document.querySelector(".dock").getBoundingClientRect();
      if (dock.height > dock.width) pose[7] = Math.round(innerWidth - dock.left) / 2; else pose[8] = Math.round(innerHeight - dock.top) / 2;
      return project(places.closer("Eng1BleedBtn", initialState(), pose, size, x, y), places.centre("XbleedKnb", initialState()), size);
    }, button);
    const select = async () => { await view(page, "overhead"); if (touch) { await tap(button); assert.equal(await shown(), nearer); } await tap(knob); assert.equal(await shown(), both); };
    await select(); await page.locator(".grip-keys button:visible").nth(2).click(); assert.equal(await stateOf(page, "XbleedKnb"), "OPEN"); await page.waitForTimeout(SETTLE);
    await last(); assert.equal(await shown(), nearer, "the bar first"); if (touch) { await last(); assert.equal(await shown(), "", "then the usual distance"); }
    assert.equal(await stateOf(page, "XbleedKnb"), "OPEN", "back undoes nothing");
    // A panel puts the bar away by itself. Over the close view, back closes the panel, then it leads to the usual distance.
    await select(); await sheet(page, "systems"); await page.waitForTimeout(SETTLE); assert.equal(await shown(), (nearer + " #sidePanel").trim());
    await last(); assert.equal(await shown(), nearer); if (touch) { await last(); assert.equal(await shown(), ""); }
    await last(); assert.match(await text(page, "targetInfo"), /再返回一次/);
    // The bar outlives the hidden interface, and lies on top of it.
    await select(); await pressTool(page, "hideButton"); await page.waitForTimeout(SETTLE); assert.equal(await shown(), both);
    await last(); if (touch) await last(); assert.equal(await shown(), ""); assert.ok(await visible(page, "showButton")); await last(); assert.ok(!await visible(page, "showButton"));
    // Inertial selector, dimmer, annunciator, tablet: other than in the cold aircraft, also after a reload in front of the tablet.
    await set(page, "irs", "IR1ModeKnb", 2); await set(page, "light", "AnnunciatorLtSwtch", 0); await page.locator('[data-turn="integ_lt"]').last().click(); await close(page);
    await view(page, "tablet"); const [a, b, , d] = TABLETS[0].corners, glass = (px, py) => deckPoint(page, "tablet", a.map((x, i) => x + (b[i] - x) * px / TABLET[0] + (d[i] - x) * py / TABLET[1]));
    await tap(await glass(512, 380)); await tap(await glass(...tabOf("ground"))); await tap(await glass(954, 164));
    const saved = async () => (await page.evaluate(() => { dispatchEvent(new Event("pagehide")); return JSON.parse(localStorage.getItem("a320-save")); })), before = await saved();
    assert.deepEqual(before.state.tablet, {on: true, page: "ground", part: 1, phase: "power", chosen: true, rest: initialRest()}); assert.deepEqual(before.state.ir, [2, 0, 0]); assert.equal(before.state.crossBleed, 2); assert.equal(before.state.lights.panel, .8); assert.equal(before.state.annunciator, 0);
    assert.ok(before.state.standby.isisSeconds > 1); assert.equal(before.seat, "tablet");
    await reload(page); assert.equal(await page.evaluate(() => document.getElementById("simulator").classList.contains("is-reading")), false);
    await press(page, "#resumeButton"); await expectReady(page); await page.waitForTimeout(SETTLE);
    assert.ok(await page.evaluate(() => document.getElementById("simulator").classList.contains("is-reading")), "the tablet in view again: the interface makes room");
    const after = await saved();
    for (const part of ["tablet", "ir", "crossBleed", "lights", "annunciator", "batteries", "externalPower"]) assert.deepEqual(after.state[part], before.state[part], part);
    assert.ok(after.state.standby.isisSeconds >= before.state.standby.isisSeconds, "it goes on, not from the beginning");
    // The readout follows with the next tick, which a busy machine may give later than skip() waits. Without the skipped time it would take ten seconds and more.
    await skip(page, 30); await page.waitForFunction(() => /ATT/.test(document.querySelector("#irsReadout").textContent), null, {timeout: 5000}).catch(() => {}); assert.match(await text(page, "irsReadout"), /ATT/, "the attitude is there half a minute after the knob was turned");
    await tap(await glass(70, 164)); assert.equal((await saved()).state.tablet.part, 0, "the glass shows the page that was left");
    await page.close();
  }
};
try {
  for (const name of process.env.SMOKE_PARTS?.split(",") || Object.keys(parts)) {
    const begun = Date.now(); await parts[name](); console.log(name, "passed in", ((Date.now() - begun) / 1000).toFixed(1) + " s");
  }
  assert.deepEqual(errors, [], "browser page errors");
} finally { await browser.close(); }
