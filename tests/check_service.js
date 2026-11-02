// 군 복무 기능 테스트 — 전역일·진급일(js/service.js)과 장병내일준비적금(js/savings.js) 계산이 맞는지 확인해요.
// 실행: node tests/check_service.js   (GitHub Actions가 PR마다 실행해요)
// 화면 없이 계산 함수만 써요. 기대값은 법·국방부 자료에 있는 예시로 정했어요.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const ctx = { console, Date, Math, JSON, Intl, S:{}, window:{} };
vm.createContext(ctx);
for (const f of ["util", "service", "savings"]) {
  // const/let은 vm 전역에 안 남아서 var로 바꿔 읽어요 (테스트에서만)
  const src = fs.readFileSync(path.join(ROOT, "js", f + ".js"), "utf8").replace(/^(const|let) /gm, "var ");
  vm.runInContext(src, ctx, { filename: f + ".js" });
}
let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` → 기대 ${JSON.stringify(want)}, 실제 ${JSON.stringify(got)}`}`);
};
const run = code => vm.runInContext(code, ctx);

// ---------- 전역일·진급일 ----------
// 전역일 = 입대일 + 복무 개월 − 1일, 끝나는 달에 같은 날이 없으면 그 달 마지막 날 (민법 제160조)
const svc = (start, branch, on = "2026-11-02") => run(`S.service=${JSON.stringify({ start, branch })};
  (()=>{ const i=svcInfo(svcDate(${JSON.stringify(on)})); return {end:iso(i.end), promos:i.promos.map(p=>p.rank+" "+iso(p.date)), rank:i.rank}; })()`);
eq("육군 2026-01-15 입대 → 2027-07-14 전역", svc("2026-01-15", "army").end, "2027-07-14");
eq("육군 진급 예정일 (이병 2 → 일병 6 → 상병 6개월)", svc("2026-01-15", "army").promos, ["일병 2026-03-01", "상병 2026-09-01", "병장 2027-03-01"]);
eq("해군 1월 31일 입대 → 9월 31일이 없어서 9월 30일", svc("2026-01-31", "navy").end, "2027-09-30");
eq("육군 1일 입대 → 앞 달 마지막 날", svc("2024-12-01", "army").end, "2026-05-31");
eq("공군 21개월", svc("2025-03-03", "air").end, "2026-12-02");
eq("사회복무요원은 진급 없음", svc("2026-02-10", "social").promos, []);

// ---------- 장병내일준비적금 ----------
const calc = p => run(`savingsCalc(${JSON.stringify(p)})`);
// 국방부 자료 예시: "'24년 납입금액부터, 육군 18개월 / 월 40만원" → 원금 720만 + 이자 28.5만 + 매칭 720만 = 약 1,468.5만원
const ex = calc({ from: "2024-01", n: 18, a1: 200000, a2: 200000, rate: 0.05 });
eq("자료 예시: 원금 720만원", ex.principal, 7200000);
eq("자료 예시: 은행 이자(5%) 28.5만원", ex.interest, 285000);
eq("자료 예시: 매칭지원금 720만원 (원금의 100%)", ex.match, 7200000);
eq("자료 예시: 합계 1,468.5만원", ex.total, 14685000);
eq("자료 예시: 2024년 한도(계좌당 20만, 합계 40만) 안이라 경고 없음", ex.warn, []);
eq("2024~2025년 납입분은 확인된 비율이라 '확인 필요' 없음", calc({ from: "2024-07", n: 18, a1: 200000, a2: 200000, rate: 0.05 }).check, []);
// 2025년 1월부터 한도: 계좌당 30만원, 한 사람 55만원
eq("2025년: 계좌당 30만원 넘으면 경고", calc({ from: "2025-03", n: 18, a1: 350000, a2: 0, rate: 0.05 }).warn.length, 1);
eq("2025년: 30만+25만=55만원은 괜찮음", calc({ from: "2025-03", n: 18, a1: 300000, a2: 250000, rate: 0.05 }).warn, []);
eq("2024년: 계좌당 30만원은 그때 한도(20만원) 초과", calc({ from: "2024-03", n: 18, a1: 300000, a2: 0, rate: 0.05 }).warn.length > 0, true);
eq("5만원 단위가 아니면 경고", calc({ from: "2025-03", n: 18, a1: 120000, a2: 0, rate: 0.05 }).warn.length, 1);
// 2026년 이후 납입분 매칭 비율은 자료(2025-01 기준)에 없어서 100%로 가정 + "확인 필요"
const y26 = calc({ from: "2025-09", n: 18, a1: 300000, a2: 250000, rate: 0.05 });
eq("2026년 이후 납입분이 있으면 '확인 필요'", y26.check.length, 1);
eq("2026년 이후도 원금의 100%로 가정해서 계산", y26.match, 550000 * 18);
// 2023년 이전 납입분은 계산 방식이 달라서(원리금 기준) 빼요
eq("2023년 납입분은 매칭에서 빼고 안내", calc({ from: "2023-07", n: 18, a1: 200000, a2: 0, rate: 0.05 }).match, 200000 * 12);

console.log(`\n군 복무 계산 테스트 실패 ${fail}개`);
process.exit(fail ? 1 : 0);
