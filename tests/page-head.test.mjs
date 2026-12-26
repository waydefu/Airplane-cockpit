// SPDX-License-Identifier: GPL-2.0-only
// The page as others see it: installed on a home screen, and as a preview of a shared link.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const ROOT = new URL("../", import.meta.url), read = name => fs.readFileSync(new URL(name, ROOT)), html = read("index.html").toString();
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));
const tags = name => [...html.matchAll(new RegExp("<" + name + "\\s[^>]*>", "g"))].map(m => attributes(m[0]));
const link = rel => tags("link").find(l => l.rel === rel)?.href, meta = name => tags("meta").find(m => m.property === name || m.name === name)?.content;
const pngSize = bytes => { assert.equal(bytes.toString("latin1", 1, 4), "PNG"); return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]; };
function jpegSize(bytes) {
  for (let i = 2; i < bytes.length; i += 2 + bytes.readUInt16BE(i + 2)) if ([0xc0, 0xc1, 0xc2].includes(bytes[i + 1])) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
}

test("the manifest opens this page and names icons that exist", () => {
  const url = new URL(link("manifest"), ROOT), manifest = JSON.parse(fs.readFileSync(url, "utf8"));
  assert.equal(new URL(manifest.start_url, url).href, ROOT.href); assert.equal(new URL(manifest.scope, url).href, ROOT.href);
  assert.ok(manifest.name && manifest.short_name.length <= 12 && manifest.display === "fullscreen");
  assert.equal(manifest.theme_color, meta("theme-color"));
  let sum = 0;
  for (const {src, sizes, type} of manifest.icons) {
    const bytes = fs.readFileSync(new URL(src, url)); sum += bytes.length;
    assert.equal(type, "image/png"); assert.equal(pngSize(bytes).join("x"), sizes, src);
  }
  assert.ok(manifest.icons.some(i => i.sizes === "192x192") && manifest.icons.some(i => i.sizes === "512x512") && manifest.icons.some(i => i.purpose === "maskable"));
  assert.ok(sum < 100000, "icons have " + sum + " bytes");
  assert.deepEqual(pngSize(read(link("apple-touch-icon"))), [180, 180]); assert.ok(read(link("icon")).length < 2000);
});
test("the picture of a shared link is small and not loaded by the page", () => {
  const image = new URL(meta("og:image")), file = "public/share/preview.jpg";
  assert.ok(image.href.endsWith("/Airplane-cockpit/" + file)); assert.equal(image.href, meta("og:url") + file);
  const bytes = read(file); assert.ok(bytes.length <= 150 * 1024, bytes.length + " bytes");
  assert.deepEqual(jpegSize(bytes).map(String), [meta("og:image:width"), meta("og:image:height")]);
  for (const name of ["og:title", "og:description", "og:type", "og:image:alt", "twitter:card"]) assert.ok(meta(name), name);
  const users = [...fs.readdirSync(new URL("src/", ROOT)).map(f => "src/" + f), "styles.css"].filter(f => read(f).includes("share/")); assert.deepEqual(users, []);
  assert.equal(html.split("share/preview.jpg").length, 2, "only named in the tag");
});
