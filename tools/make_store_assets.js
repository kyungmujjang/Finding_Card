// 플레이스토어 등록 그림 만들기 — app/store/android/ (2026-11)
// 실행: node tools/make_store_assets.js   (레포 맨 위에서. Playwright 크롬으로 앱을 직접 열어서 찍어요)
//
// 만드는 것
//   phone-1~5.png        휴대전화 스크린샷 1080×1920 (9:16). 가상의 사용자 "민수"(2026-01-15 입대 육군)로 찍어요 — 실제 사람 정보 아님
//   feature-1024x500.png 그래픽 이미지(스토어 맨 위 큰 그림)
//   icon-512.png         고해상도 아이콘 512×512 (모서리 없이 꽉 채움 — 플레이스토어가 둥글게 잘라요)
// 화면을 바꾸면 다시 돌려서 새로 올려요. 설명 글은 app/store/android/listing.md
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "app", "store", "android");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

// 가상의 사용자 (스크린샷용)
const DEMO = (() => {
  const cards = ["신한 나라사랑", "하나 나라사랑", "KB국민 나라사랑", "IBK 나라사랑"];
  // (PX는 빼요: 기록에 PX가 많으면 2번 스크린샷 "PX 2만원" 추천에 "이번 달 한도 끝" 스티커가 떠요)
  const places = [["CU", "편의점", 6000], ["스타벅스", "커피", 6500], ["배달의민족", "배달", 21000], ["올리브영", "뷰티", 18000], ["택시", "교통", 9000]];
  const usage = []; let i = 0;
  for (let d = new Date(2026, 8, 1, 12); d <= new Date(2026, 10, 9, 12); d.setDate(d.getDate() + 2)) {
    const pl = places[i % places.length];
    usage.push({ id: "d" + i, date: d.toISOString().slice(0, 10), place: pl[0], cat: pl[1], card: cards[i % 4], amount: pl[2] }); i++;
  }
  const days = {}; for (const k of ["2026-11-20", "2026-11-21", "2026-11-22", "2026-11-23"]) days[k] = "연가";
  return {
    started: { v: 1 }, nick: "민수", service: { start: "2026-01-15", branch: "army" }, promoSeen: "상병", guideHide: true,
    myCards: cards, last: Object.fromEntries(cards.map(c => [c, 300000])), lastSrc: Object.fromEntries(cards.map(c => [c, "user"])), perfMonth: "2026-11",
    savings: { a1: 300000, a2: 250000 }, salaryAccts: [{ bank: "KB", amount: 0 }], salary: "KB", carrier: "SKT", lastBackup: "2026-11-01",
    leave: { days, annual: { 이병: 2, 일병: 7, 상병: 8 }, grants: [{ id: "g1", type: "포상휴가", days: 2, memo: "사격 1등" }] },
    others: [{ id: "o1", name: "동기 철수", start: "2026-01-15", branch: "army" }, { id: "o2", name: "동생", start: "2026-09-01", branch: "air" }],
    usage, tipNext: 0,
  };
})();

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
    rsp.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(rsp);
  }).listen(0, "127.0.0.1");
  await new Promise(r => srv.on("listening", r));
  const URL = `http://127.0.0.1:${srv.address().port}/index.html`;
  const b = await chromium.launch();
  // 360×640 화면을 3배로 찍으면 1080×1920
  const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, timezoneId: "Asia/Seoul", serviceWorkers: "block" });
  // 안드로이드 앱 화면(WebView)엔 음성 인식이 없어서 🎤 버튼이 숨어요 → 스크린샷도 앱과 똑같이 (voice.js)
  await ctx.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date("2026-11-10T12:00:00+09:00") });   // 월급날(10일) 낮 — 💸·TIP이 자연스럽게 보이는 날
  await p.goto(URL); await p.evaluate(s => localStorage.setItem("card-reco", JSON.stringify(s)), DEMO); await p.reload();
  await p.waitForFunction(() => typeof S !== "undefined" && document.querySelector("#svc .hero"));
  await p.addStyleTag({ content: "#tip{display:none!important}" });   // 💡 TIP 카드는 날마다 바뀌어서 빼요
  await p.waitForTimeout(800);
  const shot = async n => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `phone-${n}.png`) }); };

  // 1. 군 생활: D-day 상자
  await shot(1);
  // 2. 카드 추천: "PX 1만원" (2만원이면 한 번에 하나 PX 한도 5천원을 넘어서 "이번 달 한도 끝" 스티커가 떠요)
  await p.click("#t-reco"); await p.fill("#q", "PX 1만원"); await p.press("#q", "Enter"); await p.evaluate(() => document.activeElement.blur()); await shot(2);
  // 3. 달력·가계부: 휴가가 칠해진 달력
  await p.click("#t-book"); await shot(3);
  // 4. 군 생활: 놓치면 손해·퀘스트 (D-day 상자 아래로)
  await p.click("#t-svc"); await p.evaluate(() => { const m = document.querySelector('[data-key="sec-miss"]') || document.querySelector('[data-key="sec-quest"]'); if (m) window.scrollTo(0, m.getBoundingClientRect().top + scrollY - 70); }); await shot(4);
  // 5. 할인업소
  await p.evaluate(() => window.scrollTo(0, 0)); await p.click("#t-dc"); await p.waitForTimeout(800); await shot(5);
  await ctx.close();

  // 그래픽 이미지 1024×500: 국방색 바탕 + 아이콘 + 이름 + 한 줄
  const svg = fs.readFileSync(path.join(ROOT, "icons", "icon.svg"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const fonts = `<link rel="stylesheet" href="${URL.replace("index.html", "fonts/fonts.css")}">`;
  const g = await b.newPage({ viewport: { width: 1024, height: 500 } });
  await g.goto(URL.replace("index.html", "blank"));   // 우리 서버 주소에서 그려야 글꼴을 받을 수 있어요 (다른 주소면 글꼴이 막혀요)
  await g.setContent(`<html><head>${fonts}</head><body style="margin:0;width:1024px;height:500px;display:flex;align-items:center;gap:56px;padding:0 80px;box-sizing:border-box;
    background:radial-gradient(120% 120% at 20% 30%,#5C7034 0%,#34411F 70%);font-family:'IBM Plex Sans KR',sans-serif;color:#E9DFC0">
    <div style="width:260px;height:260px;flex:none;filter:drop-shadow(0 12px 24px rgba(0,0,0,.35))">${svg.replace('width="512" height="512"', 'width="260" height="260"')}</div>
    <div><div style="font-family:'Black Han Sans';font-size:96px;line-height:1;color:#fff">맞후임</div>
      <div style="font-size:30px;margin-top:22px;line-height:1.45">전역까지 D-day · 나라사랑카드 추천<br>휴가 · 월급 · 적금을 한 곳에서</div></div></body></html>`, { waitUntil: "networkidle" });
  await g.evaluate(() => document.fonts.ready);
  await g.screenshot({ path: path.join(OUT, "feature-1024x500.png") });
  // 고해상도 아이콘 512: 둥근 판 대신 꽉 찬 바탕
  const full = svg.replace(/<rect id="plate"[^>]*\/>/, '<rect width="512" height="512" fill="url(#bg)"/>');
  await g.setViewportSize({ width: 512, height: 512 });
  await g.setContent(`<html><body style="margin:0">${full}</body></html>`);
  await g.screenshot({ path: path.join(OUT, "icon-512.png"), clip: { x: 0, y: 0, width: 512, height: 512 } });
  await b.close(); srv.close();
  console.log("✓ app/store/android/ 에 스크린샷 5장·그래픽 이미지·아이콘을 만들었어요");
})();
