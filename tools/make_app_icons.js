// iOS·안드로이드 앱 아이콘·시작 화면 만들기 — icons/icon.svg(원본) → app/android·app/ios 안 그림 파일 (2026-11)
// 실행: node tools/make_app_icons.js   (Playwright의 크롬으로 그려요. 웹 아이콘은 tools/make_icons.js)
//
// 왜?  npx cap add로 만든 앱 프로젝트에는 Capacitor 기본 아이콘(파란 X)이 들어 있어서, 우리 아이콘으로 바꿔요.
//   안드로이드
//     mipmap-*/ic_launcher.png            옛날 폰용 네모 아이콘 (48·72·96·144·192px, 둥근 모서리 판 그대로)
//     mipmap-*/ic_launcher_round.png      동그란 아이콘을 쓰는 폰용 (동그라미로 자른 것)
//     mipmap-*/ic_launcher_foreground.png 요즘 폰(적응형 아이콘)의 앞 그림 (108dp 판 가운데 66dp 안에 그림, 바탕은 투명)
//       + values/ic_launcher_background.xml 바탕색 = 국방색 #34411F
//     drawable*/splash.png                 앱이 켜질 때 잠깐 보이는 화면 (국방색 바탕 + 가운데 아이콘)
//   iOS
//     AppIcon-512@2x.png (1024px)  iOS가 모서리를 직접 둥글게 잘라서, 모서리 없이 꽉 채우고 투명한 곳이 없어야 해요
//     Splash.imageset (2732px)     시작 화면
// 원본 그림을 바꾸면 이 파일과 make_icons.js를 둘 다 다시 돌려요.
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const RES = path.join(ROOT, "app", "android", "app", "src", "main", "res");
const IOS = path.join(ROOT, "app", "ios", "App", "App", "Assets.xcassets");
const MIL2 = "#34411F";

const svg = fs.readFileSync(path.join(ROOT, "icons", "icon.svg"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
// 판(둥근 모서리 국방색) 없이 그림만, 가운데로 s배 크기
const drawingOnly = s => svg
  .replace(/<rect id="plate"[^>]*\/>/, "")
  .replace(/(<g fill="none" stroke="#D9CFA8")/, `<g transform="translate(${256 - 256 * s} ${256 - 256 * s}) scale(${s})">$1`)
  .replace(/<\/svg>\s*$/, "</g></svg>");
// 모서리 없이 꽉 찬 판 + 그림 s배 (iOS·동그라미용)
const fullBleed = s => drawingOnly(s).replace(/(<\/defs>)/, '$1<rect width="512" height="512" fill="url(#bg)"/>');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  let n = 0;
  // html: 그릴 내용(512 기준 svg), w·h: 크기, bg: 바탕(없으면 투명), round: 동그라미로 자르기, icon: 시작 화면처럼 바탕 위 가운데에 비율로
  const shot = async (out, w, h, { src = svg, bg = null, round = false, icon = null } = {}) => {
    await p.setViewportSize({ width: w, height: h });
    const size = icon ? Math.round(Math.min(w, h) * icon) : Math.min(w, h);
    const el = src.replace('width="512" height="512"', `width="${size}" height="${size}"`);
    await p.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;background:${bg || "transparent"}">
      <div style="width:${size}px;height:${size}px;${round ? "border-radius:50%;overflow:hidden;" : ""}line-height:0">${el}</div></body></html>`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await p.screenshot({ path: out, omitBackground: !bg, clip: { x: 0, y: 0, width: w, height: h } });
    n++;
  };

  // ---------- 안드로이드 ----------
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    await shot(path.join(RES, `mipmap-${d}`, "ic_launcher.png"), 48 * k, 48 * k);
    await shot(path.join(RES, `mipmap-${d}`, "ic_launcher_round.png"), 48 * k, 48 * k, { src: fullBleed(0.86), round: true });
    // 적응형 아이콘: 108dp 판에서 바깥 21dp씩은 폰이 잘라 낼 수 있어요 → 그림을 66/108(≈0.66) 안에
    await shot(path.join(RES, `mipmap-${d}`, "ic_launcher_foreground.png"), 108 * k, 108 * k, { src: drawingOnly(0.66) });
  }
  fs.writeFileSync(path.join(RES, "values", "ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<!-- 적응형 아이콘 바탕색 = 국방색 (tools/make_app_icons.js) -->\n<resources>\n    <color name="ic_launcher_background">${MIL2}</color>\n</resources>\n`);
  // 시작 화면: 원래 파일 크기 그대로 국방색 바탕 + 가운데 아이콘(짧은 변의 28%)
  for (const dir of fs.readdirSync(RES).filter(x => x.startsWith("drawable"))) {
    const f = path.join(RES, dir, "splash.png");
    if (!fs.existsSync(f)) continue;
    const buf = fs.readFileSync(f), w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);   // PNG 머리에서 가로·세로 읽기
    await shot(f, w, h, { bg: MIL2, icon: 0.28 });
  }

  // ---------- iOS ----------
  await shot(path.join(IOS, "AppIcon.appiconset", "AppIcon-512@2x.png"), 1024, 1024, { src: fullBleed(0.9), bg: MIL2 });
  for (const f of fs.readdirSync(path.join(IOS, "Splash.imageset")).filter(x => x.endsWith(".png")))
    await shot(path.join(IOS, "Splash.imageset", f), 2732, 2732, { bg: MIL2, icon: 0.22 });

  await b.close();
  console.log(`✓ 앱 아이콘·시작 화면 ${n}개 만들었어요`);
})();
