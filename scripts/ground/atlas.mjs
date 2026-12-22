// SPDX-License-Identifier: GPL-2.0-only
// The one texture of the ground equipment and crew (2048 x 2048): painted here as SVG, then weathered. Original work.
// No company names, no airline names. Plain surfaces use "paint", whose colour comes from the vertex colours.

export const SIZE = 2048;
/** [x, y, width, height] in pixels. */
export const REGIONS = Object.freeze({
  paint: [0, 0, 640, 640],
  tread: [640, 0, 256, 256],
  belt: [896, 0, 256, 256],
  canvas: [640, 256, 256, 384],
  hazard: [896, 256, 256, 64],
  louver: [896, 320, 256, 192],
  grating: [896, 512, 256, 128],
  tyre: [1152, 0, 128, 256],
  wheel: [1280, 0, 256, 256],
  wheelSmall: [1536, 0, 128, 128],
  glass: [1536, 128, 128, 128],
  lampClear: [1664, 0, 64, 64],
  lampRed: [1728, 0, 64, 64],
  lampAmber: [1792, 0, 64, 64],
  seat: [1856, 0, 192, 128],
  cone: [1664, 64, 64, 192],
  reflector: [1728, 64, 128, 32],
  plate: [1728, 96, 128, 64],
  hose: [1728, 160, 128, 96],
  extinguisher: [1856, 128, 64, 128],
  gauges: [1152, 256, 256, 192],
  gpuSide: [1408, 256, 640, 320],
  tankSide: [0, 640, 1152, 320],
  boxSide: [0, 960, 1024, 384],
  boxDoor: [1024, 960, 384, 384],
  truckFront: [1152, 576, 320, 320],
  truckSide: [1472, 576, 320, 320],
  tugSide: [1408, 960, 640, 224],
  tugFront: [1408, 1184, 320, 192],
  loaderSide: [0, 1344, 1024, 128],
  tractorSide: [1024, 1344, 384, 192],
  cabinet: [1728, 1184, 320, 192],
  bagA: [1792, 576, 256, 160],
  bagB: [1792, 736, 256, 160],
  bagC: [1152, 448, 256, 128],
  // people: each clothing has its own column of the same layout, 160 pixels wide
  suit0: [0, 1536, 512, 512],
  suit1: [512, 1536, 512, 512],
  suit2: [1024, 1536, 512, 512],
  suit3: [1536, 1536, 512, 512]
});
/** Places inside a suit sheet, in pixels of 512: the same for all four, so a person changes clothes by moving the sheet. */
export const SUIT = Object.freeze({
  torso: [0, 0, 384, 208],
  arm: [0, 208, 128, 176],
  leg: [128, 208, 160, 304],
  glove: [0, 384, 64, 64],
  boot: [64, 384, 64, 128],
  face: [288, 208, 224, 128],
  skin: [0, 448, 64, 64],
  helmet: [384, 0, 128, 128],
  muff: [384, 128, 64, 64],
  wand: [448, 128, 64, 64],
  hair: [288, 336, 96, 64],
  strap: [384, 336, 64, 64]
});

const INK = "#1d2022",
  LINE = "#00000055",
  SHINE = "#ffffff66";
function sheet() {
  const out = [];
  // Every place is a picture of its own, so that nothing runs over into its neighbour.
  const pen = name => {
    const [X, Y, W, H] = REGIONS[name],
      own = [];
    out.push(() => `<svg x="${X}" y="${Y}" width="${W}" height="${H}">${own.join("")}</svg>`);
    const api = {
      W,
      H,
      rect: (x, y, w, h, fill, extra = "") => {
        own.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`);
        return api;
      },
      fill: colour => api.rect(0, 0, W, H, colour),
      circle: (x, y, r, fill, extra = "") => {
        own.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`);
        return api;
      },
      path: (d, fill, extra = "") => {
        own.push(`<path d="${d}" fill="${fill}" ${extra}/>`);
        return api;
      },
      text: (x, y, size, words, fill, extra = "") => {
        own.push(
          `<text x="${x}" y="${y}" font-family="Liberation Sans, WenQuanYi Zen Hei" font-size="${size}" font-weight="bold" fill="${fill}" ${extra}>${words}</text>`
        );
        return api;
      },
      // A panel gap: dark line with a light lower edge.
      seam: (x, y, w, h) => {
        api.rect(x, y, w, h, LINE);
        return w > h ? api.rect(x, y + h, w, 1.5, SHINE) : api.rect(x + w, y, 1.5, h, SHINE);
      },
      door: (x, y, w, h) =>
        api
          .seam(x, y, w, 2)
          .seam(x, y + h, w, 2)
          .seam(x, y, 2, h)
          .seam(x + w, y, 2, h)
          .rect(x + w - 26, y + h / 2 - 5, 18, 9, "#26292b")
          .rect(x + w - 25, y + h / 2 - 5, 16, 2, "#fff8"),
      vents: (x, y, w, n, step = 11) => {
        for (let i = 0; i < n; i++)
          api.rect(x, y + i * step, w, step * 0.55, "#14181a").rect(x, y + i * step + step * 0.55, w, 2, "#ffffff70");
        return api;
      }
    };
    return api;
  };
  return {out, pen};
}

function vehicles(pen) {
  pen("paint").fill("#fff");
  const tread = pen("tread").fill("#8d9091");
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const a = (x + y) % 2 ? 45 : -45,
        cx = 16 + x * 32,
        cy = 16 + y * 32;
      tread.path(
        `M${cx - 11} ${cy}Q${cx} ${cy - 7} ${cx + 11} ${cy}Q${cx} ${cy + 7} ${cx - 11} ${cy}`,
        "#c9cccc",
        `transform="rotate(${a} ${cx} ${cy})"`
      );
    }
  const belt = pen("belt").fill("#232527");
  for (let i = 0; i < 16; i++) belt.rect(0, i * 16, 256, 3, "#3b3e40").rect(0, i * 16 + 3, 256, 2, "#121314");
  const canvas = pen("canvas").fill("#dfe2e4");
  for (let i = 0; i < 9; i++) canvas.rect(i * 30, 0, 9, 384, "#d3d7da").rect(i * 30 + 16, 0, 5, 384, "#e9ebec");
  canvas.rect(0, 0, 256, 14, "#9aa0a4").rect(0, 300, 256, 26, "#d9dcd4").rect(0, 302, 256, 22, "#e7ebd8").rect(0, 372, 256, 12, "#8a9094");
  const hazard = pen("hazard").fill("#f0b81c");
  for (let i = -1; i < 9; i++) hazard.path(`M${i * 32} 64L${i * 32 + 16} 64L${i * 32 + 48} 0L${i * 32 + 32} 0Z`, INK);
  pen("louver").fill("#b9bdbe").vents(10, 10, 236, 16, 11);
  const grating = pen("grating").fill("#24272a");
  for (let x = 0; x < 16; x++) grating.rect(x * 16, 0, 4, 128, "#8f9496");
  for (let y = 0; y < 4; y++) grating.rect(0, y * 32, 256, 5, "#a9aeb0");
  const tyre = pen("tyre").fill("#1c1d1e");
  for (let i = 0; i < 16; i++)
    tyre
      .path(`M0 ${i * 16 + 10}L40 ${i * 16 + 2}L40 ${i * 16 + 5}L0 ${i * 16 + 13}Z`, "#0b0b0c")
      .path(`M128 ${i * 16 + 10}L88 ${i * 16 + 2}L88 ${i * 16 + 5}L128 ${i * 16 + 13}Z`, "#0b0b0c");
  tyre.rect(44, 0, 4, 256, "#0b0b0c").rect(80, 0, 4, 256, "#0b0b0c").rect(62, 0, 3, 256, "#0d0d0e");
  const wheel = pen("wheel")
    .fill("#19191a")
    .circle(128, 128, 126, "#1b1c1d")
    .circle(128, 128, 108, "none", 'stroke="#303234" stroke-width="3"')
    .circle(128, 128, 90, "#0e0e0f")
    .circle(128, 128, 78, "#c7cacb")
    .circle(128, 128, 78, "none", 'stroke="#7e8385" stroke-width="5"')
    .circle(128, 128, 48, "#a4a8aa")
    .circle(128, 128, 26, "#d8dadb")
    .circle(128, 128, 14, "#83888a");
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    wheel
      .circle(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62, 8, "#25282a")
      .circle(128 + Math.cos(a + 0.39) * 38, 128 + Math.sin(a + 0.39) * 38, 5, "#54585a");
  }
  pen("wheelSmall")
    .fill("#1a1b1c")
    .circle(64, 64, 62, "#1c1d1e")
    .circle(64, 64, 34, "#d5a61d")
    .circle(64, 64, 26, "#a87f12")
    .circle(64, 64, 12, "#5a5c5d");
  pen("glass").fill("#161c20").path("M0 128L60 0L92 0L24 128Z", "#2b363d");
  pen("lampClear").fill("#e8ecef").circle(32, 32, 30, "#fff").circle(32, 32, 30, "none", 'stroke="#9aa0a4" stroke-width="4"');
  pen("lampRed").fill("#b01c14").rect(4, 4, 56, 56, "#d42a1e");
  pen("lampAmber").fill("#e07b10").rect(4, 4, 56, 56, "#f59a22");
  pen("seat")
    .fill("#25282b")
    .rect(8, 8, 176, 112, "#303539", 'rx="14"')
    .rect(20, 30, 152, 4, "#1a1c1e")
    .rect(20, 62, 152, 4, "#1a1c1e")
    .rect(20, 94, 152, 4, "#1a1c1e");
  pen("cone").fill("#e8541a").rect(0, 52, 64, 44, "#eef0ec").rect(0, 116, 64, 26, "#eef0ec").rect(0, 168, 64, 24, "#1c1c1d");
  const reflector = pen("reflector").fill("#d8dbd4");
  for (let i = 0; i < 4; i++) reflector.rect(i * 32, 0, 16, 32, "#c22318");
  pen("plate")
    .fill("#f2f2ee")
    .rect(3, 3, 122, 58, "none", 'stroke="#25282a" stroke-width="3"')
    .text(64, 26, 17, "限速 25", INK, 'text-anchor="middle"')
    .text(64, 50, 15, "km/h", INK, 'text-anchor="middle"');
  const hose = pen("hose").fill("#1a1b1c");
  for (let i = 0; i < 12; i++) hose.rect(0, i * 8, 128, 3, "#2f3133");
  pen("extinguisher")
    .fill("#b3241b")
    .rect(18, 0, 28, 14, "#202224")
    .rect(12, 50, 40, 30, "#f0efe8")
    .rect(14, 58, 36, 4, "#a33")
    .rect(14, 66, 30, 3, "#555");
  const gauges = pen("gauges").fill("#3a4044").rect(6, 6, 244, 180, "#4a5156", 'rx="6"');
  for (let i = 0; i < 4; i++)
    gauges
      .circle(40 + i * 58, 46, 23, "#e9ebe8")
      .circle(40 + i * 58, 46, 23, "none", 'stroke="#15181a" stroke-width="4"')
      .path(`M${40 + i * 58} 46L${52 + i * 58} ${32 + i * 5}`, "none", 'stroke="#b01c14" stroke-width="3"');
  gauges.rect(20, 84, 120, 44, "#0d1a14").text(26, 114, 26, "115 V 400", "#58e08a");
  for (let i = 0; i < 5; i++) gauges.circle(28 + i * 26, 152, 8, ["#2f9e54", "#c2272d", "#e0a020", "#d8dadb", "#2f9e54"][i]);
  gauges.rect(162, 82, 74, 88, "#c9cdcf").circle(199, 126, 24, "#c2272d").circle(199, 126, 24, "none", 'stroke="#f0c020" stroke-width="7"');
  pen("gpuSide")
    .fill("#eceeea")
    .rect(0, 0, 640, 44, "#2a6b9c")
    .door(28, 70, 170, 200)
    .vents(44, 92, 136, 10, 14)
    .door(222, 70, 190, 200)
    .vents(240, 92, 152, 6, 14)
    .rect(438, 78, 176, 132, "#3b4145")
    .rect(446, 86, 160, 116, "#596066")
    .rect(0, 288, 640, 32, "#34383b")
    .text(24, 33, 28, "GROUND POWER  400 Hz  90 kVA", "#fff")
    .text(244, 226, 20, "小心 高壓電", "#b01c14")
    .path("M560 262L578 230L596 262Z", "#f0c020", 'stroke="#111" stroke-width="3"')
    .path("M580 236L572 250L578 250L574 260L586 246L580 246Z", "#111")
    .rect(438, 226, 100, 40, "#f0f0ea")
    .text(446, 252, 19, "115/200 V", INK);
  const tank = pen("tankSide").fill("#f1f2ef").rect(0, 232, 1152, 88, "#d7dad8").rect(0, 196, 1152, 26, "#c22318");
  for (let i = 1; i < 6; i++) tank.seam(i * 192, 0, 2, 196);
  tank.text(330, 130, 96, "JET A-1", INK).text(792, 92, 40, "禁止煙火", "#b01c14").text(792, 136, 34, "NO SMOKING", "#b01c14");
  for (let i = 0; i < 5; i++) tank.door(24 + i * 226, 240, 196, 68);
  tank
    .path("M86 60L146 120L86 180L26 120Z", "#c22318", 'stroke="#fff" stroke-width="5"')
    .text(86, 138, 44, "3", "#fff", 'text-anchor="middle"')
    .text(330, 176, 26, "UN 1863", INK);
  const box = pen("boxSide").fill("#f3f4f2");
  for (let i = 0; i < 17; i++) box.rect(i * 62, 0, 8, 384, "#dde0df").rect(i * 62 + 8, 0, 3, 384, "#fff");
  box
    .rect(0, 0, 1024, 20, "#c4c9cb")
    .rect(0, 364, 1024, 20, "#a5abad")
    .rect(0, 250, 1024, 34, "#3a9a8c")
    .rect(0, 288, 1024, 10, "#e0a93a")
    .text(330, 160, 76, "空廚服務", "#33474c")
    .text(344, 206, 34, "CATERING SERVICE", "#6b7a7d");
  const roller = pen("boxDoor").fill("#cfd4d5");
  for (let i = 0; i < 24; i++) roller.rect(0, i * 16, 384, 3, "#9ba2a5").rect(0, i * 16 + 3, 384, 2, "#f0f2f2");
  roller.rect(0, 0, 12, 384, "#8b9295").rect(372, 0, 12, 384, "#8b9295").rect(166, 344, 52, 14, "#25282a");
  pen("truckFront")
    .fill("#fff")
    .rect(20, 26, 280, 130, "#141a1e", 'rx="16"')
    .path("M60 156L150 26L200 26L110 156Z", "#29353c")
    .seam(0, 176, 320, 3)
    .rect(50, 194, 220, 44, "#1a1d1f", 'rx="8"')
    .vents(58, 200, 204, 3, 12)
    .rect(0, 262, 320, 58, "#33383b")
    .rect(12, 196, 30, 40, "#1a1d1f")
    .rect(278, 196, 30, 40, "#1a1d1f")
    .rect(110, 276, 100, 30, "#f2f2ee")
    .rect(152, 160, 5, 18, "#111");
  pen("truckSide")
    .fill("#fff")
    .rect(70, 30, 170, 120, "#141a1e", 'rx="14"')
    .path("M110 150L190 30L214 30L134 150Z", "#29353c")
    .seam(56, 10, 3, 262)
    .seam(252, 10, 3, 262)
    .seam(56, 272, 198, 3)
    .rect(214, 172, 28, 10, "#1b1e20")
    .rect(0, 288, 320, 32, "#33383b")
    .seam(0, 200, 320, 2);
  pen("tugSide")
    .fill("#fff")
    .seam(0, 84, 640, 3)
    .door(30, 104, 150, 90)
    .vents(46, 118, 116, 5, 13)
    .door(200, 104, 180, 90)
    .door(400, 104, 130, 90)
    .rect(0, 204, 640, 20, "#2c3033")
    .rect(40, 24, 200, 40, "#1d2224")
    .vents(48, 30, 184, 3, 11);
  pen("tugFront")
    .fill("#fff")
    .vents(70, 26, 180, 7, 12)
    .seam(10, 120, 300, 3)
    .rect(0, 150, 320, 42, "#2c3033")
    .rect(16, 30, 36, 36, "#1a1d1f")
    .rect(268, 30, 36, 36, "#1a1d1f")
    .rect(120, 128, 80, 18, "#f2f2ee");
  const loader = pen("loaderSide")
    .fill("#fff")
    .door(560, 14, 150, 88)
    .vents(576, 28, 116, 5, 13)
    .door(730, 14, 130, 88)
    .seam(0, 108, 1024, 3)
    .rect(0, 112, 1024, 16, "#2c3033");
  loader.text(40, 72, 40, "BELT LOADER", INK).text(372, 70, 26, "載重 900 kg", INK);
  pen("tractorSide")
    .fill("#fff")
    .door(16, 26, 116, 110)
    .vents(28, 40, 88, 6, 14)
    .seam(150, 0, 3, 150)
    .door(236, 26, 130, 110)
    .rect(0, 156, 384, 36, "#2c3033");
  pen("cabinet")
    .fill("#dfe2e1")
    .door(10, 12, 140, 160)
    .door(168, 12, 140, 160)
    .rect(30, 40, 60, 40, "#f0c020")
    .path("M60 46L78 74L42 74Z", "#111")
    .text(190, 60, 20, "接地", INK)
    .text(190, 84, 17, "BONDING", INK);
  const bag = (name, colour, dark) => {
    const p = pen(name).fill(colour);
    for (let i = 1; i < 7; i++) p.rect((i * p.W) / 7, 6, 3, p.H - 12, dark).rect((i * p.W) / 7 + 3, 6, 2, p.H - 12, "#fff3");
    p.rect(0, 0, p.W, 5, dark)
      .rect(0, p.H - 5, p.W, 5, dark)
      .rect(p.W * 0.42, 8, p.W * 0.16, 7, "#111")
      .rect(p.W * 0.8, p.H * 0.3, 14, 40, "#f1f1ec");
  };
  bag("bagA", "#7d2a30", "#541a1f");
  bag("bagB", "#2c4a63", "#1a2f42");
  bag("bagC", "#3b3d40", "#222426");
}

// Clothing: [vest, trousers, sleeves, helmet, skin, hair]. Plain safety wear with reflective bands.
const SUITS = [
  ["#d4e02c", "#24324a", "#2b3b57", "#f4f4f0", "#c99a78", "#1b1613"],
  ["#f26a1e", "#2f3336", "#3a3f43", "#f0c020", "#b98560", "#15110f"],
  ["#d4e02c", "#3a3a34", "#c9d62a", "#2a6b9c", "#d2a483", "#241a14"],
  ["#f26a1e", "#1f2a44", "#e8e9e4", "#f4f4f0", "#c08f6b", "#191411"]
];
function suit(pen, index) {
  const [vest, trousers, sleeve, helmet, skin, hair] = SUITS[index],
    p = pen("suit" + index),
    band = "#e4e7e2";
  const at = name => SUIT[name],
    fill = (name, colour) => {
      const [x, y, w, h] = at(name);
      p.rect(x, y, w, h, colour);
      return [x, y, w, h];
    };
  // torso: unrolled, the back in the middle of the sheet, the front (with the zip) at both ends
  let [x, y, w, h] = fill("torso", vest);
  for (const s of [0.18, 0.32, 0.68, 0.82])
    p.rect(x + w * s - 11, y, 22, 104, "#d9dcd6")
      .rect(x + w * s - 11, y, 3, 104, "#9aa09a")
      .rect(x + w * s + 8, y, 3, 104, "#9aa09a");
  for (const v of [104, 146])
    p.rect(x, y + v, w, 20, band)
      .rect(x, y + v, w, 2, "#8f958f")
      .rect(x, y + v + 18, w, 2, "#8f958f");
  p.rect(x, y, 5, h, "#33383a")
    .rect(x + w - 5, y, 5, h, "#33383a")
    .rect(x, y + 192, w, 16, "#1c1f21")
    .rect(x + 24, y + 116, 40, 26, "#0002")
    .rect(x + w - 64, y + 116, 40, 26, "#0002");
  p.text(x + w / 2, y + 86, 26, "地勤", "#33383a", 'text-anchor="middle"');
  for (const u of [0.08, 0.25, 0.42, 0.58, 0.75, 0.92])
    p.path(
      `M${x + w * u} ${y + 168}Q${x + w * u + 6} ${y + 120} ${x + w * u - 4} ${y + 60}`,
      "none",
      'stroke="#00000018" stroke-width="5"'
    );
  [x, y, w, h] = fill("arm", sleeve);
  p.rect(x, y + 92, w, 14, band).rect(x, y + h - 10, w, 10, "#0004");
  for (const v of [40, 62, 128])
    p.path(`M${x} ${y + v}Q${x + w / 2} ${y + v + 10} ${x + w} ${y + v}`, "none", 'stroke="#00000030" stroke-width="4"');
  [x, y, w, h] = fill("leg", trousers);
  p.rect(x, y + 206, w, 16, band)
    .rect(x + 10, y + 70, 40, 54, "#0002")
    .rect(x + w - 50, y + 70, 40, 54, "#0002");
  for (const v of [128, 146, 164, 270, 284])
    p.path(`M${x} ${y + v}Q${x + w / 2} ${y + v + 12} ${x + w} ${y + v}`, "none", 'stroke="#00000038" stroke-width="5"');
  fill("glove", "#2a2d2f");
  [x, y, w, h] = fill("boot", "#17191a");
  p.rect(x, y + h - 14, w, 14, "#0a0a0a");
  // face: unrolled, the nose in the middle
  [x, y, w, h] = fill("face", skin);
  p.rect(x, y, w, 26, hair)
    .rect(x, y, 58, 84, hair)
    .rect(x + w - 58, y, 58, 84, hair);
  for (const s of [-1, 1])
    p.rect(x + w / 2 + s * 17 - 8, y + 52, 16, 6, "#f0ece4")
      .circle(x + w / 2 + s * 17, y + 55, 3.4, "#1a1210")
      .rect(x + w / 2 + s * 17 - 9, y + 43, 18, 4, hair)
      .rect(x + w / 2 + s * 17 - 9, y + 50, 18, 2, "#3a2a20");
  p.path(`M${x + w / 2 - 6} ${y + 76}Q${x + w / 2} ${y + 82} ${x + w / 2 + 6} ${y + 76}`, "none", 'stroke="#7d5640" stroke-width="3"')
    .rect(x + w / 2 - 11, y + 92, 22, 4, "#8e4f42")
    .rect(x, y + 108, w, 20, "#0000001c");
  fill("skin", skin);
  [x, y, w, h] = fill("helmet", helmet);
  p.rect(x, y + h - 20, w, 6, "#0003").rect(x, y + 40, w, 5, "#0001");
  fill("muff", "#c2272d");
  p.rect(at("muff")[0] + 12, at("muff")[1] + 12, 40, 40, "#25282a");
  fill("wand", "#ff7a1a");
  fill("hair", hair);
  fill("strap", "#202325");
}

export const svg = () => {
  const {out, pen} = sheet();
  vehicles(pen);
  for (let i = 0; i < 4; i++) suit(pen, i);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" fill="#888"/>${out.map(draw => draw()).join("")}</svg>`;
};

/** Paints the sheet and weathers it with `noise(x, y, octaves, seed)`; returns raw RGBA. */
export async function paintAtlas(sharp, noise) {
  const {data} = await sharp(Buffer.from(svg())).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  const people = REGIONS.suit0[1],
    clamp = v => Math.max(0, Math.min(255, v));
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const k = (y * SIZE + x) * 4;
      let dirt;
      if (y >= people) dirt = 0.9 + 0.16 * noise(x * 0.06, y * 0.06, 3, 501);
      else {
        // Broad stains, vertical run-off, fine scratches and specks.
        const run = noise(x * 0.07, y * 0.008, 3, 511),
          stain = noise(x * 0.013, y * 0.013, 4, 512),
          speck = noise(x * 0.35, y * 0.35, 2, 513);
        dirt =
          1.0 -
          0.13 * Math.max(0, run - 0.54) * 2 -
          0.12 * Math.max(0, stain - 0.5) * 2 -
          (speck > 0.78 ? 0.06 : 0) -
          0.02 * noise(x * 0.5, y * 0.02, 1, 514);
      }
      data[k] = clamp(data[k] * dirt);
      data[k + 1] = clamp(data[k + 1] * dirt * 0.998);
      data[k + 2] = clamp(data[k + 2] * (dirt * 1.02 - 0.02));
      data[k + 3] = 255;
    }
  return data;
}
