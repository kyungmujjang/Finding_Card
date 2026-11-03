// 앱 아이콘 PNG 만들기 — icons/icon.svg(원본)를 크기별 PNG로 바꿔요.
// 실행: node tools/make_icons.js   (Playwright의 크롬으로 그려요. 설치된 chromium을 써요)
//   icon-180.png (아이폰 홈 화면), icon-192.png·icon-512.png (안드로이드·PWA),
//   icon-maskable-512.png (안드로이드가 동그라미 등으로 잘라 써요 → 모서리 없이 바탕을 꽉 채우고 그림을 조금 작게)
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const svg = fs.readFileSync(path.join(ROOT, "icons", "icon.svg"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
// maskable: 둥근 모서리 판(rx)을 없애서 꽉 채우고, 그림 전체를 80%로 줄여 가운데에 (안전 영역 안에 들어가게)
const maskable = svg
  .replace(/<rect id="plate"[^>]*\/>/, '<rect width="512" height="512" fill="url(#bg)"/>')
  .replace(/(<g fill="none" stroke="#D9CFA8")/, '<g transform="translate(51.2 51.2) scale(.8)">$1')
  .replace(/<\/svg>\s*$/, "</g></svg>");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const shot = async (src, size, out) => {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${src.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
    await p.screenshot({ path: path.join(ROOT, "icons", out), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    console.log("만듦:", out);
  };
  await shot(svg, 180, "icon-180.png");
  await shot(svg, 192, "icon-192.png");
  await shot(svg, 512, "icon-512.png");
  await shot(maskable, 512, "icon-maskable-512.png");
  await b.close();
})();
