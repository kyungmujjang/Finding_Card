/* =====================================================================
 * 맞후임 — 화면 시나리오 테스트 (Playwright, 2026-11)
 * ---------------------------------------------------------------------
 * 실제 브라우저로 앱을 열어서 "사람이 쓰는 것처럼" 확인해요. 계산만 보는 tests/check_service.js·run_cases.js가
 * 못 잡는 문제(화면 흐름·시간대·저장)를 잡으려고 만들었어요. 여기 있는 확인은 모두 예전에 실제로 생긴 버그예요.
 *
 * 실행 (레포 맨 위에서)
 *   cd tests/ui && npm install && npx playwright install chromium   (처음 한 번)
 *   node tests/ui/scenario.js
 * GitHub Actions(.github/workflows/data-check.yml "화면 시나리오 테스트")가 PR마다 돌려요.
 *
 * 이 파일이 직접 레포 폴더를 작은 웹 서버로 띄워요(서버 /api/data는 없어서 앱은 js/data.js를 써요).
 * 날짜는 브라우저 시계를 바꿔서(page.clock) 정해요 — 앱의 "날짜 바꿔서 테스트"(S.testDate)와 달리 시각까지 정할 수 있어요.
 * ===================================================================== */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..", "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

let fail = 0, pass = 0;
const ok = (name, cond, got) => { if (cond) { pass++; console.log("✓ " + name); } else { fail++; console.log("✗ " + name + (got !== undefined ? " → " + JSON.stringify(got) : "")); } };

// 작은 웹 서버 (레포 폴더 그대로)
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
      rsp.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(rsp);
    }).listen(0, "127.0.0.1", () => res(srv));
  });
}

(async () => {
  const srv = await serve(), URL = `http://127.0.0.1:${srv.address().port}/index.html`;
  const browser = await chromium.launch();
  // 새 창 하나 열기: time(이 시각으로 시계 고정), state(저장된 설정·기록, 없으면 처음 쓰는 사람)
  const open = async (time, state, vw = 390) => {
    const ctx = await browser.newContext({ viewport: { width: vw, height: 844 }, timezoneId: "Asia/Seoul", serviceWorkers: "block" });
    const page = await ctx.newPage(); page.errs = [];
    page.on("pageerror", e => page.errs.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) page.errs.push(m.text()); });
    page.on("dialog", d => d.accept());
    await page.clock.install({ time: new Date(time) });
    await page.goto(URL);
    // 저장된 상태로 여는 사람은 카드 추천 첫 안내(recotour.js)를 이미 본 사람으로 (안내를 보는 시나리오는 recoTourSeen:false를 직접 줘요)
    if (state) { await page.evaluate(s => localStorage.setItem("card-reco", JSON.stringify({ recoTourSeen: true, ...s })), state); await page.reload(); }
    await page.waitForFunction(() => typeof S !== "undefined" && document.getElementById("svc").innerHTML.length > 0, null, { timeout: 15000 });
    await page.waitForTimeout(300);
    return page;
  };
  const txt = async (p, sel) => (await p.locator(sel).first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const base = { started: { v: 1 }, onboardedAt: "2026-11-01", nick: "민수", service: { start: "2026-11-11", branch: "army" }, promoSeen: "이병" };

  // ---------- 1. 처음 쓰는 사람: 동의 체크 없이 시작 → 이름 → 입대일 건너뛰기 → 카드 → 실적 → 급여 → 끝 ----------
  {
    const p = await open("2026-11-04T09:00:00+09:00");
    ok("처음 쓰는 사람에게 처음 화면", await p.locator("#onboard").isVisible());
    // 보안 정책(CSP, index.html): 앱 서버 주소(boot.js APP_SERVER_URL)가 허락 목록에 있어야 앱에서 카드 데이터를 받아요.
    // CSP가 막은 것(인라인 onerror 등)은 콘솔 오류 "Refused to …"로 나와서 아래 "오류 없음" 검사에 걸려요 (2026-11 보안 점검)
    const csp = await p.evaluate(() => [document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || "", typeof APP_SERVER_URL === "string" ? APP_SERVER_URL : ""]);
    ok("보안 정책(CSP)에 앱 서버 주소가 있음", csp[1] && csp[0].includes("script-src 'self' " + csp[1]) && csp[0].includes("connect-src 'self' " + csp[1]), csp);
    ok("동의 체크칸 없이 '시작하면 동의' 한 줄", (await txt(p, "#onboard")).includes("동의한 것으로") && !(await p.locator("#ob-all").count()));
    await p.click("#ob-next"); await p.fill("#ob-nick", "민수"); await p.click("#ob-next");
    // 입대일은 휠 피커 (2026-11): 열면 오늘(2026년 11월 4일)이 가운데 띠에 와 있어야 해요.
    // 예전 버그: 창이 뜨기 전에 줄 위치를 넣어서 무시됐고, 맨 위 칸(10년 전)으로 열렸어요
    await p.click("#ob-start"); await p.waitForTimeout(300);
    { const r = await p.evaluate(() => { const b = document.getElementById("dpdlg").getBoundingClientRect(); return [Math.round(b.bottom), innerHeight]; });
      ok("날짜 창은 바텀시트 (화면 아래에 붙어요)", Math.abs(r[0] - r[1]) <= 1, r); }
    const wheelMid = () => p.evaluate(() => [...document.querySelectorAll("#dpdlg .dpcol")].map(c => c.children[Math.round(c.scrollTop / c.firstElementChild.offsetHeight)].textContent).join(" "));
    ok("입대일은 휠 피커 · 오늘이 가운데", (await wheelMid()) === "2026년 11월 4일" && !(await p.locator("#dpdlg .dpg").count()), await wheelMid());
    await p.evaluate(() => { const c = document.querySelector('#dpdlg [data-dpcol="y"]'); c.scrollTop -= c.firstElementChild.offsetHeight; });
    await p.waitForTimeout(300); await p.click("#dpWOk");
    ok("년도를 한 칸 돌리고 [확인] → 2025-11-04", (await p.inputValue("#ob-start")) === "2025-11-04", await p.inputValue("#ob-start"));
    // 입대일을 고르면 바로 전역일·지금 계급 확인 줄 (2026-11 사용자 테스트: 맞게 넣었는지 볼 곳이 없었어요)
    ok("입대일 아래 '전역 27.5.3 (월) · 지금 상병'", (await txt(p, "#ob-prev")) === "전역 27.5.3 (월) · 지금 상병", await txt(p, "#ob-prev"));
    await p.click("#ob-skip");
    await p.click('label:has([data-card="신한 나라사랑"])'); await p.click("#ob-next"); await p.click('[data-obsp="100000"]');
    await p.click("#ob-next"); await p.click("#ob-next"); await p.waitForTimeout(300);
    ok("처음 화면 끝나면 닫힘", !(await p.locator("#onboard").isVisible()));
    await p.reload(); await p.waitForTimeout(400);
    ok("다시 열면 처음 화면이 또 안 떠요", !(await p.locator("#onboard").isVisible()));
    ok("콘솔 오류 없음 (처음 쓰는 사람)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 1-2. 처음 화면 도중(카드 고르기 전)에 앱을 끄면 이어서 다시 떠요 (2026-11 사용 후기) ----------
  //   예전엔 첫 화면 "시작하기"만 눌러도 다시 안 떠서, 카드를 안 고른 채 4장 다 가진 것으로 시작됐어요
  {
    const p = await open("2026-11-04T09:00:00+09:00");
    await p.click("#ob-next"); await p.fill("#ob-nick", "민수"); await p.click("#ob-next");
    await p.reload(); await p.waitForTimeout(400);
    ok("처음 화면 도중에 끄면 다시 떠요 (이름 칸부터, 이름은 그대로)", await p.locator("#onboard").isVisible() && (await p.inputValue("#ob-nick")) === "민수");
    await p.context().close();
  }
  // ---------- 2. 예전 동의(S.consent)를 거친 사람은 처음 화면이 안 떠요 ----------
  {
    const p = await open("2026-11-04T09:00:00+09:00", { consent: { version: "2026-11-04", at: "x", items: {} }, myCards: ["신한 나라사랑"] });
    ok("예전에 동의한 사람은 처음 화면 안 뜸", !(await p.locator("#onboard").isVisible()));
    await p.context().close();
  }
  // ---------- 3. 날짜·시각: 진급일·입대일 아침에도 바로 바뀌어요 (예전엔 낮 12시가 지나야 바뀌었어요) ----------
  {
    let p = await open("2026-11-11T08:00:00+09:00", { ...base, promoSeen: undefined });
    ok("입대 당일 아침 8시에 이병 (입대 전 아님)", (await txt(p, "#svc .hero")).includes("이병"), await txt(p, "#svc .hero .ddh"));
    await p.context().close();
    p = await open("2027-02-01T08:00:00+09:00", base);
    ok("일병 진급일 아침 8시에 진급 축하 창", (await p.locator("#promoFull").count()) === 1 && (await txt(p, "#promoFull")).includes("일병"));
    ok("진급 축하 창에 색종이 (컨페티)", (await p.locator("#promoFull .pfconf i").count()) > 20);
    await p.click("#promoOk"); await p.reload(); await p.waitForTimeout(300);
    ok("확인 누르면 다시 안 떠요", (await p.locator("#promoFull").count()) === 0);
    ok("앱 이름은 늘 맞후임", (await txt(p, "#appname")) === "맞후임");
    await p.context().close();
    p = await open("2026-11-04T09:00:00+09:00", { ...base, savings: { a1: 300000, a2: 250000 } });
    ok("입대 전엔 '입대까지 D-7'이 크게", (await txt(p, "#svc .hero .ddh")).includes("입대까지") && (await txt(p, "#svc .hero .ddd")) === "D-7");
    ok("입대 전엔 💸 놓치면 손해가 안 보여요", (await p.locator('[data-sec="miss"]').count()) === 0);
    // 적금 칸은 자세하게 (2026-11 사용자 의견 "적금 넣었을 때 정보가 너무 없어"), 월급 칸엔 "가계부 예산으로" 버튼이 없어요
    //   (사용자 의견 "반영되는지 모르겠고 왜 있는지 모르겠어" — 예산은 직접 넣을 때만)
    await p.click("#t-book"); await p.waitForTimeout(250);
    { const sv = await p.evaluate(() => document.querySelector('[data-key="sec-save"]')?.textContent.replace(/\s+/g, " ") || "");
      ok("적금 칸: 남은 달·전역 때 받을 돈·받는 날·계좌·직접 넣는 달·매칭 비율", ["남은 달", "전역 때 받을 돈", "매칭지원금 들어오는 날", "첫 번째 계좌", "직접 넣어야 하는 달", "매칭 비율"].every(k => sv.includes(k)), sv.slice(0, 200));
      ok("월급 칸에 '가계부 예산으로' 버튼 없음", !(await p.locator("#payBudget").count()) && !/예산으로/.test(await p.evaluate(() => document.querySelector('[data-key="sec-pay"]')?.textContent || ""))); }
    await p.context().close();
  }
  // ---------- 4. 기록이 600건을 넘어도 지워지지 않아요 (예전엔 말없이 잘랐어요) ----------
  {
    const usage = []; for (let i = 0; i < 700; i++) { const d = new Date(2026, 0, 20 + Math.floor(i / 2), 12); usage.push({ id: "u" + i, date: d.toISOString().slice(0, 10), place: "CU", cat: "편의점", card: "신한 나라사랑", amount: 5000 }); }
    const p = await open("2027-03-10T12:00:00+09:00", { ...base, promoSeen: "상병", service: { start: "2026-01-15", branch: "army" }, myCards: ["신한 나라사랑"], usage });
    await p.click("#t-reco"); await p.fill("#q", "PX 2만원"); await p.press("#q", "Enter"); await p.waitForTimeout(200);
    await p.locator("#result button.pay").first().click();
    // 버튼 모핑 (2026-11): 누르자마자 그 자리에서 "✓ 20,000원 기록됨"으로 바뀌고 꺼져요(두 번 기록 막기), 0.2초 뒤 기록
    { const m = await p.evaluate(() => { const b = document.querySelector("#result button.pay"); return b ? [b.classList.contains("morph"), b.disabled, b.textContent] : null; });
      ok("결제 버튼을 누르면 그 자리에서 '✓ ○원 기록됨'", !m || (m[0] && m[1] && /✓ 20,000원 기록됨/.test(m[2])), m); }
    await p.waitForTimeout(500);
    ok("700건 + 1건 기록 → 701건 그대로", (await p.evaluate(() => S.usage.length)) === 701, await p.evaluate(() => S.usage.length));
    const ms = await p.evaluate(() => { const t = performance.now(); recalcAll(); return performance.now() - t; });
    ok(`기록 701건 다시 계산이 느리지 않아요 (${ms.toFixed(0)}ms < 400ms)`, ms < 400);
    ok("콘솔 오류 없음 (기록 많은 사람)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5. 입력 문장 (CLAUDE.md "확인 방법") ----------
  {
    const p = await open("2026-12-05T12:00:00+09:00", { ...base, myCards: ["신한 나라사랑", "하나 나라사랑", "KB국민 나라사랑", "IBK 나라사랑"],
      last: { "신한 나라사랑": 300000, "하나 나라사랑": 300000, "KB국민 나라사랑": 300000, "IBK 나라사랑": 300000 },
      lastSrc: { "신한 나라사랑": "user", "하나 나라사랑": "user", "KB국민 나라사랑": "user", "IBK 나라사랑": "user" }, perfMonth: "2026-12" });
    await p.click("#t-reco");
    const ask = async q => { await p.fill("#q", q); await p.press("#q", "Enter"); await p.waitForTimeout(150); return (await txt(p, "#result")) + " | " + (await txt(p, "#hint")); };
    for (const q of ["PX 2만원", "PX 3만원", "CU 5천원", "스벅 1만원", "스벅", "카페", "교통", "쿠팡 3만원", "배민 2만원", "넷플릭스 13500원", "택시 1만원", "해외 10만원", "동네 세탁소 3만원"]) await ask(q);
    { const t = await ask("종로 김밥 5천원");   // 목록에 없는 곳도 "동네 세탁소"처럼 한 줄 "혜택 없음" (2026-11 사용 후기)
      ok("'종로 김밥 5천원' → 사용처 '종로 김밥' · 한 줄 '혜택 없음'", /종로 김밥 5,000원/.test(t) && /혜택 없음/.test(t) && !/종 김밥/.test(t), t); }
    // 혜택이 없으면 카드를 골라 주지 않아요: "실적은 ○○에 쌓기" 대신 가진 카드마다 [이번 달 사용액 / 다음 실적] 게이지 줄 (2026-11 사용자 결정)
    //   목록에 없는 곳(종로 김밥)도, 분류만 아는 곳(동네 세탁소)도 같은 모양이에요
    for (const q of ["종로 김밥 5천원", "동네 세탁소 3만원"]) {
      await ask(q);
      const z = await p.evaluate(() => [document.querySelectorAll("#result button.zp").length, /쌓기/.test(document.getElementById("result").textContent), document.querySelectorAll("#result button.zp .pbar").length]);
      ok(`'${q}' → 카드 4장 모두 게이지 줄 · '쌓기' 추천 없음`, z[0] === 4 && !z[1] && z[2] >= 1, z);
    }
    // "CGV 2장 3만원": 장당 15,000원 × 2장 → 2 × (15,000 − 6,000) = 18,000원. 예전엔 1장 3만원으로 쳐서 24,000원이었어요 (2026-11 사용자 테스트)
    { const v = await p.evaluate(() => { const r = recommend("CGV 2장 3만원").rank.find(x => x.card.name === "신한 나라사랑"); return r && r.total; });
      ok("'CGV 2장 3만원' → 신한 18,000원 (2장 기준)", v === 18000, v); }
    ok("분류 낱말은 사용자가 쓴 모양 그대로 ('PC방' → 'PC방')", (await ask("PC방 5천원")).startsWith("PC방 5,000원"));
    // 결과 아래 버튼: 기록하는 것(테두리 버튼)과 보러 가는 것(한 줄 메뉴)을 나눴어요. 예전 [현금·다른 카드]는 알약 모양인데
    //   누르자마자 현금으로 기록됐어요 (2026-11 사용자 의견 "버튼 세 개가 똑같이 생겨서 헷갈려요")
    { await ask("PX 2만원"); const n0 = await p.evaluate(() => S.usage.length);
      await p.click("#payAlt"); await p.waitForTimeout(200);
      const sh = await p.evaluate(() => [document.getElementById("altdlg")?.open, document.querySelectorAll("#altdlg [data-altpay]").length]);
      ok("[다른 카드·현금으로 냈어요] → 바텀시트(카드 3장 + 현금), 아직 기록 안 함", sh[0] && sh[1] === 4 && (await p.evaluate(() => S.usage.length)) === n0, sh);
      await p.click('#altdlg [data-altpay="현금"]'); await p.waitForTimeout(300);
      const u = await p.evaluate(() => S.usage[S.usage.length - 1]);
      ok("바텀시트에서 현금·기타를 고르면 그때 기록", (await p.evaluate(() => S.usage.length)) === n0 + 1 && u.card === "현금" && u.amount === 20000, u);
      await p.evaluate(() => { S.usage.pop(); recalcAll(); save(); }); }
    // 이번 달 중간에 앱을 처음 쓴 사람은 그 달 실적 팁("실적 20만원까지 약 7만원")을 안 띄워요 — 앱 쓰기 전 결제가 기록에 없어서 (2026-11 사용자 테스트)
    { const m = await p.evaluate(() => { const keep = S.onboardedAt, r = [];
        S.onboardedAt = "2026-11-01"; r.push(monthRecorded("신한 나라사랑", today()));
        S.onboardedAt = "2026-12-03"; r.push(monthRecorded("신한 나라사랑", today()));
        S.onboardedAt = keep; return r; });
      ok("이번 달 중간에 시작했으면 실적 팁 없음", JSON.stringify(m) === "[true,false]", m); }
    // 기록 고치기 창의 "받은 혜택" 칸도 앱 말투(다나까). 예전엔 칸 이름이 말투를 안 바꾸는 .why라 "혜택이 없어요"로 남았어요 (2026-11 사용자 테스트)
    { await p.evaluate(() => { S.usage.push({ id: "tw1", date: iso(today()), card: "KB국민 나라사랑", place: "동네 세탁소", cat: "생활", amount: 30000, value: 0, items: [] }); recalcAll(); openEntry("tw1"); });
      await p.waitForTimeout(250);
      const w = await txt(p, "#f-why");
      ok("기록 고치기 '혜택 없음' 설명도 다나까", /없습니다/.test(w) && !/없어요/.test(w), w);
      await p.evaluate(() => { document.querySelector("dialog[open]")?.close(); S.usage = S.usage.filter(u => u.id !== "tw1"); recalcAll(); }); }
    ok("'어제 편의점 썼어' → 금액을 물어봐요", /얼마/.test(await ask("어제 편의점 썼어")));
    ok("'신한으로 스벅 1만원 썼어' → 바로 기록", /기록/.test(await ask("신한으로 스벅 1만원 썼어")));
    // 2026-11 카드 추천 리뷰: 분류만 말해서 0원이면 가맹점 버튼, 나눠 결제 한 줄, 결제 문자 붙여넣기
    // 실적 때문에 못 받는 혜택은 기준과 지난달 값을 같이 (2026-11, 예전엔 "실적 부족"만, 신한은 기준도 안 보였어요)
    { const save = await p.evaluate(() => { const k = S.last["신한 나라사랑"]; S.last["신한 나라사랑"] = 40000; return k; });
      await ask("편의점");   // 혜택 목록은 "모두 보기" 새 창(접힌 details) 안이라 innerText 대신 textContent로 봐요 (2026-11 한 화면 결과)
      ok("실적 부족 혜택에 '실적 10만↑부터 · 지난달 4만원'", /실적 10만↑부터 · 지난달 4만원/.test(await p.evaluate(() => document.getElementById("result").textContent.replace(/\s+/g, " "))));
      await p.evaluate(k => { S.last["신한 나라사랑"] = k; }, save); }
    await ask("영화 15000원"); ok("'영화 15000원' → 혜택 있는 가맹점 버튼 [CGV]", /CGV/.test(await txt(p, "#result .brandpick")));
    ok("'PX 3만원' → ✂️ 나눠 내기 경우의 수 (새 창 안에 여러 가지)", /나눠 내기/.test(await ask("PX 3만원")) && await p.locator("#result .rsfold.split .splitopt").count() > 1);
    ok("결제 버튼이 화면 안에 보여요 (PX 3만원)", await p.evaluate(() => document.querySelector("#result button.pay").getBoundingClientRect().bottom <= innerHeight));
    ok("결제 문자 붙여넣기 → 기록 미리 보기", /결제 문자 1건/.test(await ask("[Web발신]신한체크승인 김*수 3,000원 12/05 13:22 CU")));
    ok("콘솔 오류 없음 (입력 문장)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5-1. 결제 문자를 주소로 받기 (?sms=, 아이폰 단축어·웹) → 📲 결제 알림 미리 보기 → 저장 ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul", serviceWorkers: "block" });
    const p = await ctx.newPage(); p.errs = [];
    p.on("pageerror", e => p.errs.push(e.message));
    await p.clock.install({ time: new Date("2026-11-05T12:00:00+09:00") });
    await p.goto(URL);
    await p.evaluate(s => localStorage.setItem("card-reco", JSON.stringify(s)), { ...base, myCards: ["신한 나라사랑", "하나 나라사랑", "KB국민 나라사랑", "IBK 나라사랑"] });
    await p.goto(URL + "?sms=" + encodeURIComponent("[Web발신] 신한체크승인 김*수 3,000원 11/05 13:22 CU"));
    await p.waitForFunction(() => typeof S !== "undefined" && document.getElementById("result").innerText.length > 0, null, { timeout: 15000 });
    ok("?sms= 주소 → 결제 알림 미리 보기", /결제 알림 1건/.test(await txt(p, "#result")));
    ok("주소에서 ?sms=를 지워요 (새로고침해도 또 안 들어가게)", !(await p.evaluate(() => location.search)).includes("sms"));
    await p.click("#smsSave"); await p.waitForTimeout(200);
    const st = await p.evaluate(() => [S.usage.length, (S.notiInbox || []).length, !!document.getElementById("notiInbox").hidden]);
    ok("저장하면 기록 1건 · 받은 함 비움 · 알림 줄 숨김", JSON.stringify(st) === "[1,0,true]", st);
    // 한도 스티커는 언제 끝나는지(오늘·이번 달)를 같이 써요 (2026-11 6개월 사용 후기: 매달 첫 PX에도 "한도 거의 다 씀"이 떠서 이번 달 한도인 줄 알았어요)
    await p.evaluate(() => { showTab("reco"); $("q").value = "PX 1만2천원"; run("PX 1만2천원", false); }); await p.waitForTimeout(150);
    const lt = await p.evaluate(() => [...document.querySelectorAll("#result .wtags summary")].map(x => x.innerText.replace(/\s+/g, " ").trim()).join(","));
    ok("한도 스티커에 '오늘'·'이번 달'이 붙어요 (그냥 '한도 거의 다 씀' 없음)", !/한도 거의 다 씀/.test(lt) && (!/한도/.test(lt) || /(오늘|이번 달)/.test(lt)), lt);
    ok("콘솔 오류 없음 (결제 알림)", !p.errs.length, p.errs);
    await ctx.close();
  }
  // ---------- 5-1. 카드 추천 탭은 스크롤 없이 한 화면 (2026-11 "탭에서 위아래로 자꾸 스크롤 돼요") ----------
  //   예전엔 앱을 켤 때 뜨는 TIP 카드가 탭 내용을 230px 밀어서 입력 칸이 화면 밖으로 나갔어요. 이제 TIP은 떠 있는 창이에요
  {
    const p = await open("2026-11-12T12:00:00+09:00", { ...base, service: { start: "2025-08-04", branch: "army" }, promoSeen: "병장",
      myCards: ["신한 나라사랑", "하나 나라사랑", "KB국민 나라사랑", "IBK 나라사랑"], last: { "신한 나라사랑": 150000, "하나 나라사랑": 320000, "KB국민 나라사랑": 40000, "IBK 나라사랑": 90000 },
      lastSrc: { "신한 나라사랑": "user", "하나 나라사랑": "user", "KB국민 나라사랑": "user", "IBK 나라사랑": "user" }, perfMonth: "2026-11", baseMonth: "2026-11", guideHide: true });
    await p.evaluate(() => showTip(0)); await p.waitForTimeout(100);
    ok("TIP 창이 떠 있어도 탭 줄은 안 가려요", await p.evaluate(() => document.getElementById("tip").getBoundingClientRect().top >= document.querySelector(".tabs").getBoundingClientRect().bottom));
    await p.click("#t-reco"); await p.waitForTimeout(250);
    ok("탭을 바꾸면 TIP 창이 닫혀요", await p.locator("#tip").isHidden());
    await p.evaluate(() => showTip(0)); await p.waitForTimeout(100);
    ok("카드 추천 탭: TIP이 떠 있어도 위아래 스크롤 없음 (390×844)", await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), await p.evaluate(() => document.documentElement.scrollHeight - innerHeight));
    await p.mouse.click(200, 800); await p.waitForTimeout(100);
    ok("빈 곳을 누르면 TIP 창이 닫혀요", await p.locator("#tip").isHidden());
    await p.click("#t-svc"); await p.waitForTimeout(250);
    ok("군 생활 탭에 날짜 고치기 칸이 없어요 (설정 탭 군 복무로)", await p.locator('#svc [data-key="sec-svedit"]').count() === 0 && await p.locator("#svEditGo").count() === 1);
    await p.locator("#svc .ddmore summary").click(); await p.locator("#svEditGo").click(); await p.waitForTimeout(300);
    ok("[진급일 고치기]를 누르면 설정 탭 군 복무 칸이 펼쳐져요", await p.locator("#tab-set").isVisible() && await p.locator('#setform [data-key="st-svc"]').evaluate(d => d.open));
    // 칸은 화면 전체를 덮는 창이라(main.js "새 창 + 뒤로가기") 뒤로가기로 닫고 탭을 바꿔요
    await p.goBack(); await p.waitForTimeout(250);
    ok("뒤로가기를 누르면 열린 창이 닫혀요", await p.evaluate(() => !pageOpenNow()));
    await p.click("#t-reco"); await p.waitForTimeout(200);
    await p.setViewportSize({ width: 375, height: 667 }); await p.waitForTimeout(200);
    ok("카드 추천 탭: 작은 폰(375×667)도 스크롤 없음", await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), await p.evaluate(() => document.documentElement.scrollHeight - innerHeight));
    // 입력 칸은 탭 맨 위 (2026-11 "입력 칸이 맨 위, 카드 목록이 그 다음"). 예전엔 화면 아래에 붙여서 아이패드에서 화면 밖으로 밀렸어요
    ok("입력 칸이 카드 목록보다 위에, 화면 안에", await p.evaluate(() => { const q = document.getElementById("q").getBoundingClientRect(), m = document.getElementById("mycards").getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && q.bottom <= m.top; }));
    // 결과가 나와도 스크롤 없음 (2026-11 "아직도 위아래로 스크롤돼요"): 자세한 건 "자세히" 새 창으로
    await p.fill("#q", "PX 2만원"); await p.press("#q", "Enter"); await p.waitForTimeout(250);
    ok("카드 추천 결과도 스크롤 없음 (375×667)", await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), await p.evaluate(() => document.documentElement.scrollHeight - innerHeight));
    ok("결제 버튼이 화면 안에 보여요", await p.evaluate(() => document.querySelector("#result button.pay").getBoundingClientRect().bottom <= innerHeight));
    ok("분야·예시 버튼 줄은 옆으로 안 밀려요", await p.evaluate(() => ["bschips", "chips"].every(id => { const e = document.getElementById(id); return e.scrollWidth <= e.clientWidth + 1; })));
    await p.click('[data-key="rs-more"] summary'); await p.waitForTimeout(150);
    ok("'자세히'는 새 창으로 열리고 뒤로가기로 닫혀요", await p.evaluate(() => !!pageOpenNow()) && (await p.goBack(), await p.waitForTimeout(200), await p.evaluate(() => !pageOpenNow())));
    // TIP: 큰 × 버튼, 밀어서 닫기 (2026-11 "TIP 닫는 버튼이 너무 작아요")
    await p.evaluate(() => showTip(0)); await p.waitForTimeout(100);
    ok("TIP 닫기 버튼이 44px 이상", await p.evaluate(() => { const r = document.getElementById("tipClose").getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
    { const r = await p.locator("#tip .tipt").boundingBox(); await p.mouse.move(r.x + 20, r.y + 10); await p.mouse.down(); await p.mouse.move(r.x + 140, r.y + 10, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300); }
    // 밀어 닫으면 0.18초 동안 민 쪽으로 빠지며 사라져서 0.3초 기다려요. TIP을 밀었는데 탭까지 넘어가던 버그(2026-11)도 같이 봐요
    ok("TIP 창을 옆으로 밀면 닫혀요", await p.locator("#tip").isHidden());
    ok("TIP을 밀어도 탭은 그대로 (카드 추천)", await p.evaluate(() => curTab()) === "reco");
    // 음성: 입력 칸 안 작은 🎤 (글자가 있으면 그 자리에 ×). 누르면 말하기 창 (2026-11, 탭 꾹 누르기는 없앴어요)
    await p.click("#clr"); await p.waitForTimeout(100);
    ok("입력 칸이 비면 🎤, 글자가 있으면 ×", await p.locator("#mic").isVisible() && await p.locator("#clr").isHidden());
    await p.click("#mic"); await p.waitForTimeout(150);
    ok("🎤를 누르면 말하기 창", await p.evaluate(() => document.getElementById("vdlg").open));
    await p.evaluate(() => voiceClose());
    // 내 카드 한 장을 누르면 새 창 (2026-11 "접힌 상자 말고 뒤로가기 있는 새 창")
    await p.evaluate(() => renderResult(null)); await p.waitForTimeout(100);   // 결과가 있으면 내 카드 상자는 숨어요
    await p.locator("#mycards details.mcpage summary").first().click(); await p.waitForTimeout(200);
    ok("카드를 누르면 화면 전체 새 창 (혜택 목록이 바로 보여요)", await p.evaluate(() => { const d = document.querySelector("#mycards details.mcpage[open]"); if (!d) return false; const r = d.getBoundingClientRect(); return r.top === 0 && r.height >= innerHeight - 1 && d.querySelectorAll(".bens .brow").length > 0; }));
    ok("카드 창이 아래 입력 칸보다 위에 떠요", await p.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight - 30); return !!(e && e.closest("details.mcpage")); }));
    await p.goBack(); await p.waitForTimeout(200);
    ok("뒤로가기로 카드 창이 닫혀요", await p.evaluate(() => !document.querySelector("#mycards details.mcpage[open]")));
    await p.context().close();
  }
  // ---------- 5-1b. 지난달 실적을 안 넣었으면 4장 모두 "입력 전" (2026-11 "똑같이 안 넣었는데 IBK만 0원이라고 나와요") ----------
  {
    const p = await open("2026-11-07T12:00:00+09:00", { ...base, myCards: ["신한 나라사랑", "하나 나라사랑", "KB국민 나라사랑", "IBK 나라사랑"], guideHide: true });
    await p.click("#t-reco"); await p.waitForTimeout(200);
    const st = await p.evaluate(() => [...document.querySelectorAll("#mycards .mcst")].map(e => e.textContent.trim()));
    ok("지난달 실적 안 넣은 카드는 모두 '입력 전'", st.length === 4 && st.every(t => /입력 전/.test(t)), st);
    // 0원으로 넣었으면 4장 모두 "부족" (IBK만 "실적 0원 / 8만원"으로 나왔어요)
    await p.evaluate(() => { CARDS.forEach(c => setLast(c.name, 0, "user")); renderMyCards(); });
    const st2 = await p.evaluate(() => [...document.querySelectorAll("#mycards .mcst")].map(e => e.textContent.trim()));
    ok("지난달 실적 0원이면 4장 모두 '부족'", st2.length === 4 && st2.every(t => /부족/.test(t)), st2);
    // 카드 창(새 창)은 지금 보이는 화면 높이만큼만, 맨 아래 줄까지 스크롤돼요. 머리줄 바탕·밑줄은 양옆 끝까지 (2026-11 아이패드 사파리에서
    //   창이 화면보다 길게 잡혀 맨 아래 "알라딘·YES24"가 잘리고, 머리줄 옆으로 아래 내용이 비쳤어요 — 사파리는 여기서 못 돌려서 모양만 확인)
    { await p.click('details.mcpage[data-mcname="신한 나라사랑"] > summary'); await p.waitForTimeout(250);
      const m = await p.evaluate(() => { const d = document.querySelector("details.mcpage[open]"); d.scrollTop = d.scrollHeight;
        const last = [...d.querySelectorAll(".bens > *")].pop().getBoundingClientRect();
        return [Math.round(d.getBoundingClientRect().height) === innerHeight, last.bottom <= innerHeight - 20, /gradient/.test(getComputedStyle(d.querySelector("summary")).borderImageSource)]; });
      ok("카드 창: 화면 높이만큼 · 맨 아래 혜택 줄까지 보임 · 머리줄 양옆 끝까지", m.every(Boolean), m);
      await p.goBack(); await p.waitForTimeout(200); }
    // 카드 4장이면 혜택 없음 화면에 게이지 줄이 4개 → 320×568에서도 스크롤 없이 (2026-11 PR 전 점검: 37px 넘쳤어요)
    await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(200);
    await p.fill("#q", "동네 세탁소 3만원"); await p.press("#q", "Enter"); await p.waitForTimeout(250);
    { const o = await p.evaluate(() => [document.querySelectorAll("#result button.zp").length, document.scrollingElement.scrollHeight - innerHeight]);
      ok("320×568: 카드 4장 '혜택 없음' 게이지 화면도 스크롤 없음", o[0] === 4 && o[1] <= 0, o); }
    await p.context().close();
  }
  // ---------- 5-1b. 지난달 실적 "모르겠어요"(입력 전): PX는 실적 없이 먼저, 혜택 없음엔 까닭 스티커 (2026-11 사용 후기 2) ----------
  {
    const p = await open("2026-11-11T12:00:00+09:00", { ...base, service: { start: "2026-06-02", branch: "air" }, promoSeen: "일병", myCards: ["KB국민 나라사랑", "IBK 나라사랑"] }, 375);
    await p.click("#t-reco"); await p.waitForTimeout(250);
    ok("실적 입력 전: 실적 넣기 상자 맨 위에 'PX 할인은 지난달 실적 없이' 한 줄", /PX 할인은 지난달 실적 없이/.test(await txt(p, "#perfask")) && /2만원이면 .+원/.test(await txt(p, "#perfask")), await txt(p, "#perfask"));
    await p.setViewportSize({ width: 375, height: 667 }); await p.waitForTimeout(250);
    { const o = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
      ok("실적 입력 전: PX 줄이 생겨도 카드 추천 탭 스크롤 없음 (375×667)", o <= 0, o); }
    // 1세대 iPhone SE(320×568)도 탭·결과 모두 스크롤 없이 (2026-11: 실적 넣기 상자가 있으면 144px 넘쳤어요)
    await p.setViewportSize({ width: 320, height: 568 }); await p.waitForTimeout(250);
    { const o = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
      ok("실적 입력 전: 320×568에서도 카드 추천 탭 스크롤 없음", o <= 0, o); }
    for (const q of ["PX 2만원", "스벅"]) {
      await p.fill("#q", q); await p.press("#q", "Enter"); await p.waitForTimeout(250);
      const o = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
      ok(`320×568: '${q}' 결과도 스크롤 없음`, o <= 0, o);
    }
    await p.fill("#q", ""); await p.evaluate(() => renderResult(null));
    await p.setViewportSize({ width: 375, height: 667 }); await p.waitForTimeout(250);
    await p.click("[data-pxnow]"); await p.waitForTimeout(250);
    ok("PX 줄을 누르면 PX 2만원 결과", /PX 20,000원/.test(await txt(p, "#result")) && await p.locator("#result .slab:not(.none)").count() === 1);
    await p.fill("#q", "CGV 1만5천원"); await p.press("#q", "Enter"); await p.waitForTimeout(250);
    ok("혜택 없음이 실적 입력 전 때문이면 '⚠ 지난달 실적 입력 전' 스티커", /지난달 실적 입력 전/.test(await txt(p, "#result .wtags")) && /10만원 이상부터/.test(await p.locator("#result .wtags").textContent()));
    await p.locator("#result .wtag summary", { hasText: "실적 입력 전" }).click(); await p.click("[data-perfgo]"); await p.waitForTimeout(250);
    ok("스티커의 '지난달 실적 넣기' → 결과 닫고 실적 넣기 상자가 펼쳐져요", (await p.locator("#result .slab").count()) === 0 && await p.locator("#perfask details[open]").count() === 1);
    ok("콘솔 오류 없음 (실적 입력 전)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5-1c. 사용 후기 2: 할인업소·다른 사람·한도 표시·확인 필요 스티커 (2026-11) ----------
  {
    const p = await open("2026-11-11T12:00:00+09:00", { ...base, service: { start: "2026-06-02", branch: "air" }, promoSeen: "일병", myCards: ["KB국민 나라사랑", "IBK 나라사랑"],
      last: { "KB국민 나라사랑": 100000, "IBK 나라사랑": 80000 }, lastSrc: { "KB국민 나라사랑": "user", "IBK 나라사랑": "user" }, perfMonth: "2026-11" });
    await p.click("#t-reco"); await p.waitForTimeout(200);
    const ask = async q => { await p.fill("#q", q); await p.press("#q", "Enter"); await p.waitForTimeout(200); return txt(p, "#result"); };
    ok("혜택 한도에 걸리면 '(이번 달 혜택 한도 남은 ○원)'", /이번 달 혜택 한도 남은 5,000원/.test(await ask("CGV 1만5천원")));
    { const t = await ask("PX 2만원");
      ok("받는 방식만 확인할 일은 스티커 대신 [자세히]에", !/확인 필요/.test(await txt(p, "#result .wtags")) && /할인 방식/.test(await p.locator("#result .notes").textContent()), t); }
    // 스켈레톤 (2026-11): 데이터를 받는 동안 회색 틀. 받는 걸 0.6초 늦춰서 그 사이를 봐요
    await p.route("**/discounts_data.js", async r => { await new Promise(s => setTimeout(s, 600)); await r.continue(); });
    await p.click("#t-dc"); await p.waitForTimeout(150);
    ok("할인업소: 받는 동안 스켈레톤(회색 틀)", (await p.locator("#tab-dc .dcskel .sk").count()) > 5);
    await p.waitForFunction(() => window.DISCOUNTS, null, { timeout: 10000 }); await p.waitForTimeout(200);
    ok("할인업소: 다 받으면 스켈레톤이 사라져요", (await p.locator("#tab-dc .dcskel").count()) === 0 && (await p.locator(".dcrow").count()) > 0);
    // 검색 결과 없음 + 버튼 (2026-11): [검색어 지우기]를 누르면 목록이 다시 나와요
    await p.fill("#dcQ", "없는가게이름zz"); await p.waitForTimeout(200);
    ok("할인업소: 찾은 가게가 없으면 [검색어 지우기]", (await p.locator(".dcempty #dcClearQ").count()) === 1);
    await p.click("#dcClearQ"); await p.waitForTimeout(200);
    ok("[검색어 지우기] → 검색 칸 비우고 목록 다시", (await p.inputValue("#dcQ")) === "" && (await p.locator(".dcrow").count()) > 0);
    await p.fill("#dcQ", "치킨"); await p.waitForTimeout(200);
    { const n = await p.locator(".dcrow").count(), chip = await txt(p, '#dcChips [data-dccat="전체"]');
      ok("할인업소: 검색하면 분류 숫자도 검색 결과 수로", chip === `전체 ${n}`, [chip, n]); }
    ok("할인업소: 현금만 할인되는 가게엔 [낼 카드]가 없어요", await p.evaluate(() => [...document.querySelectorAll(".dcrow")].every(r => !/현금/.test(r.querySelector(".dcd").textContent) || /카드/.test(r.querySelector(".dcd").textContent) || !r.querySelector("[data-dccard]"))));
    { const name = await p.locator("[data-dccard]").first().getAttribute("data-dccard");
      await p.locator("[data-dccard]").first().click(); await p.waitForTimeout(200);
      ok("할인업소 [낼 카드] → 입력 칸에 가게 이름 + 금액을 붙이라는 안내", (await p.inputValue("#q")).trim() === name && /금액/.test(await txt(p, "#hint")), [await p.inputValue("#q"), await txt(p, "#hint")]); }
    await p.click("#t-svc"); await p.waitForTimeout(200);
    // 모두 완료 (2026-11): 복무 중인데 챙길 게 없으면 칸째 사라지지 않고 "다 챙겼어요" 한 줄
    ok("놓치면 손해: 챙길 게 없으면 '다 챙겼' 한 줄", await p.evaluate(() => { const o = missItems; missItems = () => []; const h = missHtml(); missItems = o; return /다 챙겼/.test(h); }));
    // 스테퍼 (2026-11): 받은 연가 일수는 [−] 숫자 [+], 눌러도 숫자 자판이 안 떠요(readonly)
    { const st = await p.evaluate(() => { const i = document.querySelector('.stepper input[data-lvann]'); if (!i) return null;
        const w = i.parentNode, v0 = i.value; w.querySelector('[data-step="1"]').click(); w.querySelector('[data-step="1"]').click(); const v1 = i.value; w.querySelector('[data-step="-1"]').click();
        return [v0, v1, i.value, i.readOnly]; });
      ok("받은 연가는 스테퍼: + + − → 1", st && st[0] === "" && st[1] === "2" && st[2] === "1" && st[3], st); }
    // 작은 창은 모두 바텀시트 (2026-11 통일성 점검): TIP 전체·직접 기록·분야 더 보기가 화면 아래에 붙고, 손잡이 줄이 있어요.
    //   직접 기록의 결제 수단은 고르기 상자 대신 큰 버튼 줄
    { const sh = await p.evaluate(async () => {
        const at = id => { const d = document.getElementById(id), b = d.getBoundingClientRect(); const r = [d.classList.contains("sheet"), !!d.querySelector(".shead .sgrab"), Math.abs(b.bottom - innerHeight) <= 1]; d.close(); return r.every(Boolean); };
        const wait = () => new Promise(r => setTimeout(r, 300));
        openTipList(); await wait(); const tip = at("tipdlg");
        openEntry(null, iso(today())); await wait(); const pick = !!document.querySelector('#dlg [data-brfor="f-card"] button') && !document.querySelector("#dlg select#f-card"); const ent = at("dlg");
        bsAllOpen(THEMES.filter(t => t.ico), () => {}); await wait(); const bs = at("bsdlg");
        return { tip, ent, pick, bs }; });
      ok("작은 창은 모두 바텀시트 (TIP 전체·직접 기록·분야 더 보기)", sh.tip && sh.ent && sh.bs, sh);
      ok("직접 기록의 결제 수단은 큰 버튼 줄", sh.pick, sh); }
    await p.evaluate(() => { S.others = [{ id: "a", name: "민호", start: "2026-03-10", branch: "army" }]; save(); renderSvcTab(); });
    const oth = p.locator("details.svfold", { hasText: "다른 사람 D-day" }).first();
    await oth.locator("summary").first().click(); await p.waitForTimeout(200);
    await p.fill("#otName", "민호"); await p.evaluate(() => { const i = $("otStart"); i.value = "2026-03-10"; });
    await p.click("#otSave"); await p.waitForTimeout(200);
    ok("다른 사람: 같은 이름·입대일은 두 번 안 들어가요", await p.evaluate(() => S.others.length) === 1 && /이미/.test(await txt(p, "#otMsg")));
    ok("콘솔 오류 없음 (사용 후기 2)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5-1d. 사용 후기 3: 가계부·기록 지우기·직접 기록 (2026-11) ----------
  {
    const p = await open("2026-11-11T12:00:00+09:00", { ...base, myCards: ["신한 나라사랑", "하나 나라사랑"] });
    ok("달력 칸 금액: 반올림 없이 정확한 금액 (9,800 · 6,500 · 125,000)", await p.evaluate(() => [calWon(9800), calWon(6500), calWon(125000)].join("|")) === "9,800|6,500|125,000");
    await p.click("#t-book"); await p.waitForTimeout(200);
    await p.click("#addEntry"); await p.waitForTimeout(150);
    await p.fill("#f-amount", "7000"); await p.fill("#f-place", "부대 앞 분식");
    ok("직접 기록: 사용처를 치면 분류가 바로 맞춰져요 (분식 → 외식)", await p.inputValue("#f-cat") === "외식");
    await p.locator("dialog[open] button", { hasText: "저장" }).click(); await p.waitForTimeout(200);
    const n1 = await p.evaluate(() => S.usage.length); let native = false; p.on("dialog", d => { native = true; d.accept(); });
    await p.evaluate(() => openEntry(S.usage[S.usage.length - 1].id)); await p.click("#f-del"); await p.waitForTimeout(200);
    ok("기록 지우기: 폰 기본 창 없이 바로 지우고 '되돌리기' 줄", !native && await p.evaluate(() => S.usage.length) === n1 - 1 && await p.locator("#snack:not([hidden])").count() === 1);
    await p.click("#snack button"); await p.waitForTimeout(200);
    ok("되돌리기를 누르면 기록이 돌아와요", await p.evaluate(() => S.usage.length) === n1);
    ok("콘솔 오류 없음 (사용 후기 3)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5-1e. 사용 후기 4: 입대 1주 전 (KB 한 장, 지난달 "10만원 안 됨") ----------
  {
    const p = await open("2026-11-11T12:00:00+09:00", { ...base, service: { start: "2026-11-18", branch: "army" }, promoSeen: null, myCards: ["KB국민 나라사랑"],
      last: { "KB국민 나라사랑": 0 }, lastSrc: { "KB국민 나라사랑": "rough" }, perfMonth: "2026-11", recoTourSeen: false }, 375);
    ok("입대 1주 전: 전역 준비 칸은 아직 안 보여요 (전역 6개월 전부터)", (await p.locator('[data-key="sec-ck"]').count()) === 0);
    await p.click("#t-reco"); await p.waitForTimeout(250);
    ok("카드 추천 탭 처음: 화면 가득 안내가 떠요", await p.locator("#rtour").isVisible());
    ok("안내 첫 쪽: 설명 칸 두 개(입력 칸·카드 그림)", await p.locator("#rtour .rt-sec").count() === 2);
    ok("안내 첫 쪽: 입대하면(11/18부터) 혜택이 나오는 예시를 실제 계산으로", /입대하면 \(11\/18부터\)/.test(await txt(p, "#rtour")) && /원 아/.test(await txt(p, "#rtour .slab")), await txt(p, "#rtour"));
    while (await p.locator("#rt-next").count()) { await p.click("#rt-next"); await p.waitForTimeout(100); }
    ok("입대 전 예시면 마지막 쪽에 [예시로 해 보기]가 없어요 (앞날짜 기록 방지)", await p.locator("#rt-try").count() === 0);
    await p.click("#rt-close"); await p.waitForTimeout(200);
    ok("안내를 닫으면 다시 안 떠요", !(await p.locator("#rtour").isVisible()) && await p.evaluate(() => S.recoTourSeen === true));
    ok("입대 전엔 예시 버튼 맨 앞이 PX가 아니에요", !/^PX/.test(await p.locator("#chips button").first().innerText()));
    const ask = async q => { await p.fill("#q", q); await p.press("#q", "Enter"); await p.waitForTimeout(200); return p.locator("#result .wtags").textContent().catch(() => ""); };
    ok("입대 전 PX: '⚠ 입대 후부터 · 11/18' 스티커", /입대 후부터 · 11\/18/.test(await ask("PX 2만원")));
    ok("실적을 넣었는데 모자라면: '⚠ 지난달 실적 부족' 스티커", /지난달 실적 부족/.test(await ask("스벅 1만원")));
    ok("새 달 실적 확인 상자 설명은 한 줄", await p.evaluate(() => { S.testDate = "2027-01-01"; checkRollover(); changed(); return document.querySelectorAll("#rollover p").length; }) <= 1);
    ok("콘솔 오류 없음 (사용 후기 4)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 5-2. 입대일 없이 쓰기 (2026-11 사용자 의견 "입대일 안 넣어도 쓸 수 있게") ----------
  {
    const p = await open("2026-11-06T12:00:00+09:00", { started: { v: 1 }, onboardedAt: "2026-11-01", nick: "민수" });
    ok("입대일 없이: 군 생활 탭에 퀘스트·휴가가 보여요", (await p.locator('[data-key="sec-quest"]').count()) === 1 && (await p.locator('[data-key="sec-leave"]').count()) === 1);
    ok("입대일 없이: 전역일이 필요한 전역 준비는 안 보여요", (await p.locator('[data-key="sec-ck"]').count()) === 0);
    await p.click("#t-book"); await p.waitForTimeout(250);
    ok("입대일 없이: 달력·가계부 탭 맨 위에 [가계부] [휴가 칠하기] 같은 크기 버튼", await p.evaluate(() => { const b = [...document.querySelectorAll("#bk-mode [data-bkmode]")]; return b.length === 2 && Math.abs(b[0].offsetWidth - b[1].offsetWidth) <= 1 && b[0].offsetHeight === b[1].offsetHeight; }));
    await p.click('[data-bkmode="leave"]'); await p.waitForTimeout(150);
    ok("휴가 칠하기를 누르면 종류 버튼이 펼쳐지고(연가 골라짐) 가계부 칸은 숨어요", await p.locator(".lvbrush button.on").count() === 1 && await p.locator("#tab-book .bkonly").isHidden());
    await p.locator('.cal [data-bday="2026-11-20"]').click(); await p.waitForTimeout(150);
    ok("휴가 칠하기 모드에서 날짜를 누르면 바로 칠해져요", await p.evaluate(() => (S.leave.days || {})["2026-11-20"]) === "연가");
    // 칠하는 동안엔 "날짜를 누르면 그날 기록을 볼 수 있어요" 안내가 틀린 말이라 안 보여요 (2026-11 사용자 테스트)
    await p.click("#mnext"); await p.waitForTimeout(150);
    // 년·월을 누르면 달 고르기 바텀시트 → 몇 달 뒤로 바로 (2026-11 사용자 의견 "위에 년 월 눌러서 다른 날짜로 이동")
    { await p.click("#mlabel"); await p.waitForTimeout(200);
      const open = await p.evaluate(() => document.getElementById("mpdlg")?.open);
      await p.click("#mpNext"); await p.click('[data-mpm="2027-03"]'); await p.waitForTimeout(200);
      ok("년·월 눌러 2027년 3월로 바로 가기 (휴가 칠하기 그대로)", open && (await txt(p, "#mlabel")) === "2027년 3월" && await p.evaluate(() => lvOpen), await txt(p, "#mlabel"));
      await p.click("#mlabel"); await p.click("#mpToday"); await p.waitForTimeout(200); }
    ok("휴가 칠하기 중엔 '그날 기록 보기' 안내 없음", !(await txt(p, "#bk-day")).includes("기록과 혜택"), await txt(p, "#bk-day"));
    await p.click("#mprev"); await p.waitForTimeout(150);
    // 되돌리기 스낵바는 화면 폭만큼 넓어져요. 예전엔 left:50% 때문에 폭이 화면 절반이라 글이 4줄로 접혔어요 (2026-11 사용자 테스트)
    { const h = await p.evaluate(() => { undoSnack("맘스터치광탄점 9,500원 기록을 지웠어요", () => {}); const r = document.getElementById("snack").getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
      ok("되돌리기 스낵바가 좁게 접히지 않아요", h[0] > 250 && h[1] < 70, h); }
    await p.click('[data-bkmode="book"]'); await p.waitForTimeout(150);
    await p.evaluate(() => { const d = document.querySelector('[data-key="sec-pay"]'); if (d) d.open = true; });
    await p.selectOption("#payRank", "일병"); await p.waitForTimeout(250);
    ok("입대일 없이: 계급을 고르면 월급 계산", /쓸 수 있는 돈/.test(await txt(p, '[data-key="sec-pay"]')));
    // 메뉴 아이콘은 이모지가 아니라 같은 모양의 선 아이콘 배지(.ib, util.js ICONS)예요 (2026-11 "B 모래색 네모 배지")
    //   설정 탭을 열어서 JS가 그린 설정 줄(내 카드·지난달 실적…)까지 봐요. 예전엔 안 열고 index.html에 적힌 칸(문의하기·앱 정보) 두 개로
    //   "2개 이상"을 채웠는데, 문의하기를 없애서(2026-11) 하나만 남았어요
    await p.evaluate(() => showTab("set")); await p.waitForTimeout(200);
    ok("메뉴 이름 앞엔 이모지 대신 아이콘 배지 (설정·분야 버튼·TIP)", !/\p{Extended_Pictographic}/u.test((await txt(p, "#setform")) + (await txt(p, "#bschips")) + (await txt(p, "#tipBtn")))
      && await p.locator("#tab-set summary .ib svg").count() >= 2 && await p.locator("#tipBtn .ib svg").count() === 1 && await p.locator("#tab-set [data-ico]").count() === 0);
    ok("콘솔 오류 없음 (입대일 없이)", !p.errs.length, p.errs);
    await p.context().close();
  }
  // ---------- 6. 다른 사람 D-day · 백업 없음 · 좁은 화면 ----------
  {
    const usage = Array.from({ length: 25 }, (_, i) => ({ id: "u" + i, date: "2027-01-" + String(1 + i).padStart(2, "0"), place: "PX", cat: "PX", card: "신한 나라사랑", amount: 10000 }));
    const p = await open("2027-03-10T12:00:00+09:00", { ...base, promoSeen: "일병", usage, others: [{ id: "o1", name: "철수", start: "2026-05-12", branch: "army" }] }, 320);
    ok("다른 사람 D-day 보여요", (await txt(p, '[data-key="sec-others"]')).includes("철수"));
    // 💾 기록 백업은 2026-11에 없앴어요 (사용자 결정 "폰을 바꾸면 그냥 다시 입력") → 놓치면 손해·설정 탭에 백업이 없어야 해요
    ok("백업 알림·백업 칸이 없어요", !(await txt(p, '[data-sec="miss"]')).includes("백업") && await p.locator('[data-key="st-backup"]').count() === 0);
    for (const t of ["svc", "reco", "book", "dc", "set"]) { await p.click("#t-" + t); await p.waitForTimeout(250); }
    await p.click("#t-svc"); await p.evaluate(() => document.querySelectorAll("#svc details").forEach(d => d.open = true)); await p.waitForTimeout(200);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`320px 화면에서 옆으로 안 밀려요 (${w}px)`, w <= 320);
    ok("콘솔 오류 없음 (모든 탭)", !p.errs.length, p.errs);
    await p.context().close();
  }

  // ---------- 7. 앱(안드로이드)에서는 🎤 숨기기 (2026-11 사용자 결정 "앱에서는 키보드 마이크로") ----------
  //   앱 화면(웹뷰)엔 브라우저 음성 인식이 거의 안 돼서 voice.js voiceOk가 🎤와 🎤 TIP을 빼요. 웹(크롬)에선 그대로
  {
    const st = { ...base, myCards: ["하나 나라사랑"] };
    let p = await open("2026-11-12T12:00:00+09:00", st);
    await p.click("#t-reco"); await p.waitForTimeout(200);
    ok("웹: 입력 칸 안 🎤가 보여요", await p.locator("#mic").isVisible());
    await p.context().close();
    // 앱인 척: Capacitor가 "네이티브"라고 답하게 (앱 서버 주소는 테스트에서 못 닿아서 4초 뒤 js/data.js로 넘어가요)
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Seoul", serviceWorkers: "block" });
    await ctx.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; });
    p = await ctx.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
    await p.clock.install({ time: new Date("2026-11-12T12:00:00+09:00") });
    await p.goto(URL); await p.evaluate(s => localStorage.setItem("card-reco", JSON.stringify({ recoTourSeen: true, ...s })), st); await p.reload();
    await p.waitForFunction(() => typeof S !== "undefined" && document.getElementById("svc").innerHTML.length > 0, null, { timeout: 15000 });
    await p.click("#t-reco"); await p.waitForTimeout(200);
    const m = await p.evaluate(() => [isNativeApp(), document.getElementById("mic").hidden, tipShown().some(t => t.k === "ref:voice")]);
    ok("앱: 🎤 숨김 · 🎤 TIP 없음", JSON.stringify(m) === "[true,true,false]", m);
    await p.fill("#q", "PX"); await p.fill("#q", ""); await p.waitForTimeout(100);
    ok("앱: 글자를 지워도 🎤가 다시 안 나와요", await p.evaluate(() => document.getElementById("mic").hidden));
    await ctx.close();
  }

  // ---------- 8. 실사용 테스트 (2026-11-16): 이달 중간에 처음 켠 일병, 신한·KB ----------
  {
    const st = { ...base, onboardedAt: "2026-11-16", promoSeen: "일병", service: { start: "2026-06-02", branch: "army" }, myCards: ["신한 나라사랑", "KB국민 나라사랑"],
      usage: [{ id: "a", date: "2026-11-16", place: "스타벅스", cat: "커피", card: "신한 나라사랑", amount: 10000 }] };
    let p = await open("2026-11-16T19:30:00+09:00", st);
    await p.click("#t-reco"); await p.fill("#q", "해외 10만원"); await p.press("#q", "Enter"); await p.waitForTimeout(200);
    // 11/1~15 결제가 기록에 없어서 "이번 결제로 실적 10만원 달성"은 틀릴 수 있어요(TIP 실적 팁과 같은 규칙 monthRecorded)
    ok("이달 중간에 처음 쓴 사람: 결과에 '실적 ○만원 달성' 안 띄움", !/달성/.test(await txt(p, "#result")), await txt(p, "#result"));
    await p.click("#t-book"); await p.click("[data-bkmode='leave']"); await p.click("#mnext"); await p.waitForTimeout(200);
    ok("휴가 칠하기 중 다음 달로 넘기면 빈 그날 보기 상자가 안 보여요", !(await p.locator("#bk-day").isVisible()));
    ok("휴가 칠하기 아래 '휴가 정리' 제목은 한 번만", ((await txt(p, "#bk-leave")).match(/휴가 정리/g) || []).length === 1, await txt(p, "#bk-leave"));
    await p.click("#t-set"); await p.click("details[data-key='st-svc'] > summary"); await p.waitForTimeout(200);
    { const w = await p.evaluate(() => [document.getElementById("svStart").offsetWidth, document.getElementById("svEnd").offsetWidth]);
      ok("설정 군 복무: 입대일 칸도 전역일 칸과 같은 폭", w[0] === w[1], w); }
    await p.context().close();
    p = await open("2026-11-16T19:30:00+09:00", st, 320);
    await p.setViewportSize({ width: 320, height: 568 });
    await p.click("#t-reco"); await p.evaluate(() => typeof tipHide === "function" && tipHide());
    await p.fill("#q", "통신비 5만원"); await p.press("#q", "Enter"); await p.waitForTimeout(250);
    ok("320×568 통신사 묻는 줄이 있어도 스크롤 없음 · 알뜰폰까지 보여요", await p.evaluate(() => { const c = document.querySelector(".chips.carrier");
      return document.scrollingElement.scrollHeight <= innerHeight && c && c.scrollWidth <= c.clientWidth; }));
    await p.fill("#q", "PX 2만원"); await p.press("#q", "Enter"); await p.waitForTimeout(250);
    ok("320px [나눠 내기 +1,000원] 금액이 안 잘려요", await p.evaluate(() => { const v = document.querySelector("#result .rsrow summary .stv"); return !v || v.scrollWidth <= v.clientWidth; }));
    ok("콘솔 오류 없음 (실사용 테스트)", !p.errs.length, p.errs);
    await p.context().close();
  }

  await browser.close(); srv.close();
  console.log(`\n화면 시나리오 ${pass + fail}개 중 실패 ${fail}개`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("✗ 테스트를 돌리다 멈췄어요:", e.message); process.exit(1); });
