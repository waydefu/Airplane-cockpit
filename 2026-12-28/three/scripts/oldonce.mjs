import {settings,kit,phaseIs,msg,phase,R} from "./common.mjs";
import fs from "node:fs";
const page=await kit.open(kit.LAYOUTS.phone);await settings(page);let n=0;
await page.route(u=>u.host==="127.0.0.1:8395"&&(u.pathname==="/"),r=>n++?r.continue():r.fulfill({body:fs.readFileSync(R+"/old/index.html"),contentType:"text/html; charset=utf-8"}));
await page.goto("http://127.0.0.1:8395/",{waitUntil:"domcontentloaded"});await page.waitForTimeout(1000);await page.locator("#enterButton").click();
await phaseIs(page,["ready","error"],120000);console.log(await phase(page),await msg(page));
await page.locator("#retryButton").click();await page.waitForTimeout(3000);await phaseIs(page,["ready","error"],120000);console.log("after the button:",await phase(page),await msg(page),"documents",n);process.exit(0);
