#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Draws public/icons/*.png from public/icons/icon.svg. Needs Playwright like the browser tests.
import fs from "node:fs";
import {chromium} from "playwright";

const DIR = new URL("../public/icons/", import.meta.url), drawing = fs.readFileSync(new URL("icon.svg", DIR), "utf8");
// Systems that cut an icon to their own shape get it on a full square: no round corners of our own underneath.
const square = drawing.replace(' rx="112"', "");
// size in pixels, name, drawing. The drawing stays within the 80 % that every shape keeps, so one serves for "maskable" too.
const ICONS = [[192, "icon-192", drawing], [512, "icon-512", drawing], [512, "icon-maskable-512", square], [180, "apple-touch-icon", square]];
const browser = await chromium.launch({channel: process.env.SMOKE_CHANNEL ?? "chrome"});
try {
  const page = await browser.newPage();
  for (const [size, name, svg] of ICONS) {
    await page.setViewportSize({width: size, height: size});
    await page.setContent("<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>" + svg);
    const bytes = await page.screenshot({path: new URL(name + ".png", DIR).pathname, omitBackground: true});
    console.log(name, size, bytes.length, "bytes");
  }
} finally { await browser.close(); }
