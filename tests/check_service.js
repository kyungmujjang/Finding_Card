// 군 생활 기능 테스트 — 전역일·진급일(service.js), 장병내일준비적금(savings.js), 월급(pay.js), 휴가(leave.js),
//   전역 준비(checklist.js), 전역 때 목돈(goal.js), 놓치면 손해(miss.js) 계산이 맞는지 확인해요. (자기개발비 칸은 2026-11에 뺐어요)
// 실행: node tests/check_service.js   (GitHub Actions가 PR마다 실행해요)
// 화면 없이 계산 함수만 써요. 기대값은 법·국방부 자료에 있는 예시로 정했어요.
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
const ctx = { console, Date, Math, JSON, Intl, S:{} };
ctx.window = ctx;   // 화면 코드가 window[함수 이름]으로 다른 파일 함수를 찾아서, 전역과 같게 둬요
vm.createContext(ctx);
// newId(기록 id 만들기)는 state.js에 있는데, state.js는 저장소를 읽어서 여기선 흉내만 내요
ctx.newId = () => Math.random().toString(36).slice(2);
// 가진 카드·급여 계좌도 state.js에 있어서 흉내만 내요 (테스트에서 S.__mine, S.salaryAccts로 바꿔요)
ctx.myCards = () => ctx.S.__mine || [];
ctx.salaryAcctsOf = () => ctx.S.salaryAccts || [];
ctx.salaryBanks = () => ctx.salaryAcctsOf().map(a => a.bank);
for (const f of ["util", "service", "savings", "pay", "goal", "leave", "checklist", "quests", "miss", "discounts", "discounts_data", "tone", "contact", "others", "widget"]) {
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
// 진급일: 이병은 만 2개월을 채운 뒤 오는 1일에 일병 (2026-11 사용자 확인) → 일병 6개월 → 상병 6개월 → 병장
eq("1월 15일 입대: 3/15에 2개월 → 4/1 일병 → 10/1 상병 → 다음 해 4/1 병장", svc("2026-01-15", "army").promos, ["일병 2026-04-01", "상병 2026-10-01", "병장 2027-04-01"]);
eq("1일 입대면 딱 2개월 뒤 1일에 일병 (4/1 → 6/1)", svc("2025-04-01", "army").promos, ["일병 2025-06-01", "상병 2025-12-01", "병장 2026-06-01"]);
eq("2일 입대부터는 다음 달 1일 (4/2 → 7/1)", svc("2025-04-02", "army").promos[0], "일병 2025-07-01");
eq("공군도 같은 규칙 (4/14 입대 → 일병 7/1 · 상병 1/1 · 병장 7/1, 실제 진급일)", svc("2025-04-14", "air").promos, ["일병 2025-07-01", "상병 2026-01-01", "병장 2026-07-01"]);
eq("해군 1월 31일 입대 → 9월 31일이 없어서 9월 30일", svc("2026-01-31", "navy").end, "2027-09-30");
eq("육군 1일 입대 → 앞 달 마지막 날", svc("2024-12-01", "army").end, "2026-05-31");
eq("공군 21개월", svc("2025-03-03", "air").end, "2026-12-02");

// 아침에 앱을 열어도 진급일·입대일 당일이면 그 계급으로 (예전엔 날짜를 낮 12시로 만들어서 오전엔 하루 늦게 바뀌었어요, 2026-11)
eq("진급 당일 아침 9시에도 일병, 입대 당일 아침에도 이병", run(`(()=>{ S.service={start:"2026-11-11",branch:"army"};
  const a=svcInfo(new Date(2027,1,1,9)), b=svcInfo(new Date(2026,10,11,0,5)), c=svcRankAt(a, new Date(2027,1,1,9)); S.service={start:"2026-01-15",branch:"army"};
  return [a.rank, a.next.rank, b.rank, b.before, c]; })()`), ["일병","상병","이병",false,"일병"]);
// 진급 누락·조기 진급: 고친 계급 뒤는 그 날부터 다시 세요 (4/20 입대 → 계산은 일병 7/1 · 상병 1/1 · 병장 7/1)
eq("상병 누락(+1달) → 병장도 한 달 밀려요", run(`(()=>{ S.service={start:"2025-04-20",branch:"army",promo:{상병:"2026-02-01"}}; const i=svcInfo(svcDate("2026-03-03")); return i.promos.map(p=>p.rank+" "+iso(p.date)); })()`), ["일병 2025-07-01","상병 2026-02-01","병장 2026-08-01"]);
eq("일병 조기 진급(−1달) → 뒤 계급도 한 달 당겨져요", run(`(()=>{ S.service={start:"2025-04-20",branch:"army",promo:{일병:"2025-06-01"}}; const i=svcInfo(svcDate("2026-03-03")); return i.promos.map(p=>p.rank+" "+iso(p.date)); })()`), ["일병 2025-06-01","상병 2025-12-01","병장 2026-06-01"]);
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
const y26 = calc({ from: "2025-07", n: 18, a1: 300000, a2: 250000, rate: 0.05 });
eq("2026년 납입분은 원금의 100% (2026-11 확인) → '확인 필요' 없음", y26.check, []);
eq("2025-07부터 18달 (2026-12까지) 매칭 = 원금", y26.match, 550000 * 18);
// 2027년 이후 납입분 비율은 아직 확인 전 → 100%로 가정 + "확인 필요"
const y27 = calc({ from: "2026-06", n: 18, a1: 300000, a2: 250000, rate: 0.05 });
eq("2027년 이후 납입분이 있으면 '확인 필요'", y27.check.length, 1);
eq("2027년 이후도 원금의 100%로 가정", y27.match, 550000 * 18);
// 2023년 이전 납입분은 계산 방식이 달라서(원리금 기준) 빼요
eq("2023년 납입분은 매칭에서 빼고 안내", calc({ from: "2023-07", n: 18, a1: 200000, a2: 0, rate: 0.05 }).match, 200000 * 12);

// ---------- 월급 ----------
// 육군 2026-01-15 입대: 2026-11은 상병(10/1 진급), 2027-04부터 병장. 적금 55만원이면 남는 돈 = 봉급 − 55만
run(`S.service={start:"2026-01-15",branch:"army"}; S.savings={a1:300000,a2:250000}; S.pay={};`);
const pay = on => run(`(()=>{ const p=payInfo(svcDate(${JSON.stringify(on)})); return p && {rank:p.rank, amount:p.amount, left:p.left, day:iso(p.day)}; })()`);
eq("2026-11 월급: 상병, 10일", pay("2026-11-02"), { rank: "상병", amount: 1200000, left: 650000, day: "2026-11-10" });
eq("2027-03 월급: 아직 상병", pay("2027-03-20").rank, "상병");
eq("2027-04 월급: 병장 (4/1 진급)", pay("2027-04-20").rank, "병장");
eq("입대 전 달은 월급 없음", pay("2025-12-20"), null);
eq("봉급표: 2026년은 확인됨, 2027년은 2026년 표 + 확인 필요", run(`[payTableFor(2026).confirmed, payTableFor(2027).confirmed, payTableFor(2027).year]`), [true, false, 2026]);
eq("전역한 다음 달은 월급 없음", pay("2027-08-10"), null);
run(`S.pay={amounts:{상병:1250000}}`);
eq("직접 고친 봉급을 먼저 써요", pay("2026-11-02").amount, 1250000);
eq("달력: 월급날 💵", run(`payEvents("2026-11").map(e=>e.day+e.icon)`), ["2026-11-10💵"]);

// 급여를 두 계좌로 나눠 받으면: 금액을 적은 계좌는 그대로, 비운 계좌는 나머지 (상병 120만 − 적금 55만 = 65만)
run(`S.pay={}; S.salaryAccts=[{bank:"KB",amount:600000},{bank:"신한",amount:0}]`);
eq("급여 두 계좌: KB 60만 + 신한 나머지 5만", run(`payInfo(svcDate("2026-11-02")).accts`), [{ bank: "KB", amount: 600000 }, { bank: "신한", amount: 50000 }]);
run(`S.salaryAccts=[{bank:"KB",amount:500000},{bank:"신한",amount:100000}]`);
eq("두 계좌 금액을 다 적으면 그 합계가 쓸 수 있는 돈", run(`(()=>{ const p=payInfo(svcDate("2026-11-02")); return [p.byAccts, p.left]; })()`), [true, 600000]);
run(`S.salaryAccts=[]`);

// ---------- 휴가 ----------
eq("휴가 날 수: 11/20~11/24 = 5일 (주말 포함)", run(`leaveDays("2026-11-20","2026-11-24")`), 5);
// 예전 저장 모양(plans: 시작~끝)도 읽을 때 날짜별로 옮겨서 똑같이 세요 (2026-11 휴가 달력으로 바꾸기 전 사용자)
run(`S.leave={grants:[{id:"g1",type:"연가",days:10},{id:"g2",type:"포상휴가",days:2}],
  plans:[{id:"p1",type:"연가",from:"2026-08-01",to:"2026-08-04",days:4},{id:"p2",type:"연가",from:"2026-11-20",to:"2026-11-24",days:5}]}`);
const L = run(`(()=>{ const L=leaveSummary(svcDate("2026-11-02")); return {byType:L.byType, left:L.left, next:L.next&&[L.next.plan.from,L.next.inDays]}; })()`);
eq("예전 기록: 연가 받음 10 · 씀 4 · 계획 5 → 남은 1일", L.byType[0], { type: "연가", granted: 10, used: 4, planned: 5, left: 1 });
eq("남은 휴가 합계 (포상 2일 포함)", L.left, 3);
eq("다음 휴가 D-18", L.next, ["2026-11-20", 18]);
eq("가계부 달력: 휴가 날마다 🏖️ (며칠째인지)", run(`leaveEvents("2026-11").map(e=>e.text)`), ["연가 (1/5일째)","연가 (2/5일째)","연가 (3/5일째)","연가 (4/5일째)","연가 (5/5일째) · 복귀"]);
eq("저장하면 새 모양(days)으로만 남아요", run(`(()=>{ saveLeave(leaveState()); return [Object.keys(S.leave.days).length, "plans" in S.leave]; })()`), [9, false]);
// 휴가 달력: 날짜마다 종류. 이어진 날은 한 번 나간 휴가로 묶어요 (종류가 섞여도)
run(`S.leave={grants:[{id:"g",type:"연가",days:10}], days:{"2026-12-01":"연가","2026-12-02":"연가","2026-12-03":"포상휴가","2026-12-10":"청원휴가"}}`);
eq("이어진 날 묶기: 12/1~3(연가+포상) · 12/10(청원)", run(`leaveTrips().map(t=>[t.from,t.to,t.days,t.type])`), [["2026-12-01","2026-12-03",3,"연가"],["2026-12-10","2026-12-10",1,"청원휴가"]]);
eq("그날 종류 (가계부 칸 색칠용)", run(`[leaveTypeOn("2026-12-03"), leaveTypeOn("2026-12-04")]`), ["포상휴가", null]);
eq("종류별로 세기: 연가 2 · 포상 1 · 청원 1", run(`leaveSummary(svcDate("2026-11-02")).byType.map(t=>t.type+":"+t.planned)`), ["연가:2","포상휴가:1","청원휴가:1"]);
// 휴가 달력 전체 보기: 입대한 달부터 전역하는 달까지 (육군 2026-01-15 → 2027-07-14: 19개월, 공군 21개월 → 2027-10까지 22개월)
const months = (start, branch) => run(`(()=>{ S.service={start:${JSON.stringify(start)},branch:${JSON.stringify(branch)}}; const m=leaveMonths(svcInfo(svcDate("2026-11-02"))); S.service={start:"2026-01-15",branch:"army"}; return [m.length, m[0], m[m.length-1]]; })()`);
eq("전체 보기 달 수: 육군 19개월", months("2026-01-15", "army"), [19, "2026-01", "2027-07"]);
eq("전체 보기 달 수: 공군 22개월", months("2026-01-15", "air"), [22, "2026-01", "2027-10"]);
// 연가는 계급별로 받은 일수를 더해요 (+ 예전에 한 줄로 넣은 연가). 포상·위로·청원은 한 줄씩 (비고 포함)
run(`S.leave={annual:{이병:3,일병:5,상병:4}, grants:[{id:"o",type:"연가",days:2},{id:"r",type:"포상휴가",days:2,memo:"사격 1등"}], days:{"2026-12-01":"연가","2026-12-02":"포상휴가"}}`);
eq("연가 받음 = 계급별 3+5+4 + 예전 2 = 14일", run(`leaveSummary(svcDate("2026-11-02")).byType.find(t=>t.type==="연가").granted`), 14);
eq("남은 휴가 합계: (14−1) + (2−1) = 14일", run(`leaveSummary(svcDate("2026-11-02")).left`), 14);
eq("저장해도 계급별 연가·비고가 남아요", run(`(()=>{ saveLeave(leaveState()); return [S.leave.annual.일병, S.leave.grants[1].memo]; })()`), [5, "사격 1등"]);
eq("연가 계급 칸: 육군은 이병~병장", run(`leaveAnnualKeys({br:{ranks:true}})`), ["이병","일병","상병","병장"]);
eq("연가 계급 칸: 사회복무요원은 하나", run(`leaveAnnualKeys({br:{ranks:false}})`), ["전체"]);
eq("포상·위로·청원은 비고가 꼭 필요해요", run(`["포상휴가","위로휴가","청원휴가","연가","기타"].map(t=>LEAVE_MEMO_NEED.has(t))`), [true,true,true,false,false]);
// 성과제 외박은 공군만 고를 수 있어요 (이미 칠한 날이 있으면 다른 군이어도 보여줘요)
eq("육군: 성과제 외박 없음", run(`leaveKindsFor({br:{id:"army"}}, {}).some(k=>k.type==="성과제 외박")`), false);
eq("공군: 성과제 외박 있음", run(`leaveKindsFor({br:{id:"air"}}, {}).some(k=>k.type==="성과제 외박")`), true);
// 휴가 색은 눈으로 확실히 구분돼야 해요 (2026-11: 연가·성과제 외박, 외출·위로처럼 비슷한 색이 있었어요)
//   색끼리 RGB 거리가 가장 가까운 쌍도 80 넘게 (눈대중 기준. 비슷한 계열 연주황·살구는 40쯤이었어요)
eq("휴가 종류 색이 서로 확실히 달라요", run(`(()=>{ const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  let min=999; for(let i=0;i<LEAVE_KINDS.length;i++) for(let j=i+1;j<LEAVE_KINDS.length;j++){
    const a=rgb(LEAVE_KINDS[i].color), b=rgb(LEAVE_KINDS[j].color); min=Math.min(min, Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])); }
  return min>80; })()`), true);
eq("공가·외출·외박이 있어요", run(`["공가","외출","외박"].every(t=>LEAVE_TYPES.includes(t))`), true);
// 버튼 고르고 날짜 누르기 (leavePaintDay): 칠하기 → 같은 종류 다시 = 지우기, 통제·훈련은 휴가와 따로, 지우개는 둘 다
eq("눌러서 칠하기", run(`(()=>{ let st={days:{}, blocks:{}}; const D="2026-11-20", r=[];
  st=leavePaintDay(st,D,"연가"); r.push(st.days[D]);
  st=leavePaintDay(st,D,"block"); r.push(st.days[D], !!st.blocks[D]);
  st=leavePaintDay(st,D,"외박"); r.push(st.days[D]);
  st=leavePaintDay(st,D,"외박"); r.push(st.days[D]||null);
  st=leavePaintDay(leavePaintDay(st,D,"연가"),D,"erase"); r.push(st.days[D]||null, !!st.blocks[D]);
  return r; })()`), ["연가","연가",true,"외박",null,null,false]);
// 외출은 "한 번 나간 휴가"가 아니에요 → 다음 휴가 D-day·합계에서 빠져요. 외박은 휴가로 쳐요. 휴가통제·훈련(blocks)은 휴가와 따로 저장
eq("외출은 휴가 D-day에서 빠지고 외박은 휴가", run(`(()=>{ const keep=S.leave;
  S.leave={annual:{}, grants:[], days:{"2026-11-10":"외출","2026-11-12":"외박","2026-11-20":"연가"}, blocks:{"2026-11-20":true}};
  const L=leaveSummary(svcDate("2026-11-05")), r=[L.next.plan.from, leaveTrips().length, L.left, leaveBlockOn("2026-11-20"), leaveTypeOn("2026-11-20")];
  saveLeave(leaveState()); r.push(!!S.leave.blocks["2026-11-20"]); S.leave=keep; return r; })()`), ["2026-11-12", 2, -2, true, "연가", true]);
eq("휴가 중 쓴 돈 (가계부 기록)", run(`(()=>{ const keep=S.usage; S.usage=[{date:"2026-12-02",amount:30000},{date:"2026-12-05",amount:9000}]; const v=leaveSpent(leaveTrips()[0]); S.usage=keep; return v; })()`), 30000);

// ---------- 전역 준비 ----------
run(`S.checklist={}; S.leave={grants:[{id:"g1",type:"연가",days:10}],plans:[]};`);
const ids = run(`checklistItems(svcDate("2026-11-02")).map(i=>i.id)`);
eq("할 일: 휴가·적금·예비군이 날짜 순으로", ids, ["leave-last", "sv-close", "sv-match", "reserve"]);

// ---------- 퀘스트 ----------
// 적금을 넣었으면 "적금 가입" 퀘스트는 자동 완료, 급여 은행이 가진 카드 은행과 같으면 "급여 은행" 퀘스트도 자동 완료
run(`S.quests={}; S.__mine=[{name:"신한 나라사랑",bank:"신한"},{name:"IBK 나라사랑",bank:"IBK"}]; S.salaryAccts=[{bank:"신한",amount:0}]; S.savings={a1:300000,a2:250000};`);
const ql = () => run(`questList(svcDate("2026-11-02")).map(x=>x.q.id+(x.done?"✓":""))`);
// (자기개발비는 앱이 알 수 없어서 자동 완료가 없어요. 단계를 체크해야 완료돼요)
// 육군 2026-01-15 입대 → 2027-07-14 전역, 복무율 50%는 2026-10월 중순. IBK 현역병·e-book 퀘스트는 2026-11에 뺐어요
eq("보여줄 퀘스트와 자동 완료 (구직 청원휴가는 복무율 50%부터)", ql(), ["sv-join✓", "sal-bank✓", "selfdev", "memorial-leave", "job-leave"]);
run(`S.quests={"memorial-leave":{steps:[true,true,true]}}`);
eq("단계를 다 체크하면 완료", ql().includes("memorial-leave✓"), true);
eq("복무율 50% 전이면 구직 청원휴가는 안 보여요", run(`questList(svcDate("2026-09-01")).some(x=>x.q.id==="job-leave")`), false);
eq("이름 옆엔 단계 수(0/3) 대신 받을 수 있는 횟수", run(`(()=>{ S.quests={"job-leave":{steps:[true]}}; return questList(svcDate("2026-11-02")).filter(x=>x.q.badge).map(questBadge); })()`), ["휴가 1회 · 외출 1회", "최대 2일 · 진행 중"]);

// ---------- 전역 숫자 자세히 (svcStats) ----------
// 육군 2026-01-15 입대 → 2027-07-14 전역. 11월 2일 기준: 내일(11-03)부터 전역일까지
run(`S.service={start:"2026-01-15",branch:"army"}`);
eq("남은 날·기간·월급날·밥 (11/3~7/14)", run(`(()=>{ const s=svcStats(svcInfo(svcDate("2026-11-02")), svcDate("2026-11-02")); return [s.days, s.leftMonths, s.leftDaysPart, s.paydays, s.meals, s.weeks, s.weekends]; })()`),
  [254, 8, 12, 9, 762, 36, 72]);
eq("직접 고친 전역일로 계산 (8월 5일로 늦춤)", run(`(()=>{ S.service={start:"2026-01-15",branch:"army",end:"2027-08-05"}; const i=svcInfo(svcDate("2026-11-02")); S.service={start:"2026-01-15",branch:"army"}; return iso(i.end); })()`), "2027-08-05");
eq("실시간 복무율은 0~100 사이", run(`(()=>{ const v=svcLivePct(svcInfo(svcDate("2026-11-02")), svcDate("2026-11-02")); return v>0 && v<100; })()`), true);

// ---------- 전역 때 목돈 (goal.js) ----------
// 적금: 1월부터 18달 × 55만 → 원금 990만 + 이자 391,875 + 매칭 990만 = 20,191,875
// 월급: 11월~7월 9달 (상병 120만 5달, 병장 150만 4달) − 적금 55만 = 65만×5 + 95만×4 = 705만, 한 달 30만씩 쓰면 270만 빠져서 435만
run(`S.pay={}; S.salaryAccts=[]; S.savings={a1:300000,a2:250000}; S.usage=[]; S.budget=0; S.goal={now:1000000, spend:300000};`);
const G = run(`(()=>{ const g=goalInfo(svcDate("2026-11-02")); return [g.savings, g.months.length, g.fromPay, g.now, g.total, g.spendFrom]; })()`);
eq("목돈 = 적금 만기 + 남은 월급에서 남는 돈 + 모아 둔 돈", G, [20191875, 9, 4350000, 1000000, 25541875, "user"]);
run(`S.goal={}; S.usage=[{date:"2026-09-03",amount:100000},{date:"2026-10-03",amount:300000},{date:"2026-11-01",amount:999999}]`);
eq("한 달 쓰는 돈을 안 넣으면 지난 달 기록 평균 (이번 달은 빼요)", run(`(()=>{ const g=goalInfo(svcDate("2026-11-02")); return [g.spend, g.spendFrom]; })()`), [200000, "record"]);
run(`S.usage=[]`);
eq("쓰는 돈을 모르면 월급 부분은 빼고 적금만", run(`(()=>{ const g=goalInfo(svcDate("2026-11-02")); return [g.spend, g.fromPay, g.total]; })()`), [null, 0, 20191875]);
// 모자라는 달은 남는 달에서 빼요: 상병(120만) − 적금 55만 = 65만, 병장(150만) − 55만 = 95만. 한 달 80만원 쓰면
//   상병 5달(11~3월) × −15만 + 병장 4달(4~7월) × +15만 = −15만 → 합계가 0보다 작아서 0 (예전엔 달마다 0으로 잘라서 +60만)
run(`S.goal={spend:800000}; S.usage=[]`);
eq("목돈: 모자라는 달(−)도 같이 더해요 (합계만 0 아래면 0)", run(`goalInfo(svcDate("2026-11-02")).fromPay`), 0);
run(`S.goal={spend:700000}`);
eq("목돈: 한 달 70만원 → 상병 5달 × −5만 + 병장 4달 × +25만 = 75만", run(`goalInfo(svcDate("2026-11-02")).fromPay`), 750000);
run(`S.goal={}; S.usage=[{date:"2026-09-03",amount:100000},{date:"2026-10-03",amount:300000},{date:"2026-11-01",amount:999999}]`);
eq("월급날(10일)이 지났으면 이번 달은 빼요", run(`goalInfo(svcDate("2026-11-15")).months[0].ym`), "2026-12");

// ---------- 놓치면 손해 (자기개발비·휴가비, miss.js) ----------
run(`S.quests={selfdev:{year:2026,limit:100000,claimed:30000}}`);
eq("자기개발비 남은 금액 = 올해 한도 − 청구", run(`selfdevLeft(svcDate("2026-11-02")).left`), 70000);
eq("해가 바뀌면 다시 넣어야 해요", run(`selfdevLeft(svcDate("2027-01-02"))`), null);
run(`S.leave={days:{"2026-11-02":"연가","2026-11-03":"연가"}, budget:100000}; S.usage=[{id:"x",date:"2026-11-02",amount:40000,place:"KTX"}];`);
eq("휴가 중: 쓴 돈 / 예산", run(`(()=>{ const b=leaveBudgetInfo(svcDate("2026-11-02")); return [b.now, b.spent, b.left, b.over]; })()`), [true, 40000, 60000, false]);
eq("휴가비 예산은 저장해도 남아요", run(`(()=>{ saveLeave(leaveState()); return S.leave.budget; })()`), 100000);
// 2026-11-02엔 복무율 50%가 넘어서 구직 청원휴가(job)도 나와요 (퀘스트를 끝내거나 숨기면 빠져요)
eq("놓치면 손해 목록: 자기개발비 → 휴가비 → 구직 청원휴가", run(`missItems(svcDate("2026-11-02")).map(x=>x.k)`), ["sd", "lvb", "job"]);
eq("입대 전엔 놓치면 손해를 숨겨요 (적금 첫 달 등)", run(`(()=>{ const k=S.service, sv=S.savings; S.service={start:"2026-11-11",branch:"army"}; S.savings={a1:300000,a2:250000};
  const r=[missItems(svcDate("2026-11-04")).length, missItems(svcDate("2026-11-11")).some(x=>x.k==="svf")]; S.service=k; S.savings=sv; return r; })()`), [0, true]);
eq("구직 청원휴가는 퀘스트를 끝내면 빠져요", run(`(()=>{ const keep=S.quests; S.quests={...(keep||{}), "job-leave":{done:true}}; const r=missItems(svcDate("2026-11-02")).map(x=>x.k); S.quests=keep; return r; })()`), ["sd", "lvb"]);
run(`S.usage=[]; S.leave={}; S.quests={}; S.goal={};`);

// ---------- 계급 따라 바뀌는 말투 (tone.js) ----------
// 일병부터는 앱이 후임(다나까), 이병은 앱이 선임(반말). 화면 문구는 해요체로 쓰고 끝말만 바꿔요
const tw = (w, m) => run(`toneWord(${JSON.stringify(w)}, ${JSON.stringify(m)})`);
eq("다나까: 있어요·넣어 주세요·추천해요·받아요", ["있어요","주세요","추천해요","받아요"].map(w=>tw(w,"up")), ["있습니다","주십시오","추천합니다","받습니다"]);
eq("다나까: 물음 (쓰세요? · 지울까요? · 있어요?)", ["쓰세요?","지울까요?","있어요?"].map(w=>tw(w,"up")), ["쓰시겠습니까?","지우겠습니까?","있습니까?"]);
eq("다나까: 줄어든 꼴·불규칙 (나와요·눌러요·어려워요·카드예요)", ["나와요","눌러요","어려워요","카드예요"].map(w=>tw(w,"up")), ["나옵니다","누릅니다","어렵습니다","카드입니다"]);
eq("반말: 있어요→있어, 쓰세요→써, 하세요→해, 이에요→이야, 드려요→줄게", ["있어요","쓰세요","하세요","값이에요","드려요"].map(w=>tw(w,"down")), ["있어","써","해","값이야","줄게"]);
eq("문장 끝이 아닌 낱말·가게 이름은 그대로 (주요·요기요)", ["주요","요기요"].map(w=>tw(w,"up")), ["주요","요기요"]);
eq("문장 전체: 다나까", run(`toneText("이번 달 한도가 남았어요. 지금 넣어 주세요!", "up")`), "이번 달 한도가 남았습니다. 지금 넣어 주십시오!");
run(`S.service={start:"2026-08-03",branch:"army"}; S.nick="민수"; S.toneMode="rank";`);
// today()는 state.js에 있어서 여기선 날짜를 정해 두고 흉내만 내요
run(`var today = () => svcDate(S.__today || "2026-11-12");`);
eq("일병부터 앱이 후임 (다나까) · \"민수 일병님\"", run(`[toneMode(), toneAddr()]`), ["up", "민수 일병님"]);
eq("이병도 앱은 후임 (다나까) · \"민수 이병님\" (2026-11 처음부터 끝까지 후임)", run(`(()=>{ const k=S.service; S.service={start:"2026-10-05",branch:"army"}; const r=[toneMode(), toneAddr()]; S.service=k; return r; })()`), ["up", "민수 이병님"]);
eq("상병이면 앱이 후임 (다나까) · \"민수 상병님\"", run(`(()=>{ S.service={start:"2025-12-01",branch:"army"}; S.__today="2026-11-12"; return [toneMode(), toneAddr()]; })()`), ["up", "민수 상병님"]);
eq("입대일이 없어도 다나까 · \"민수님\"", run(`(()=>{ const k=S.service; S.service={}; const r=[toneMode(), toneAddr()]; S.service=k; return r; })()`), ["up", "민수님"]);
eq("사용자 말(버튼)은 앱과 반대 말투 · 계급을 모르면 둘 다 다나까", run(`[toneUserMode("up"), toneUserMode("down"), toneUserMode("plain"), toneUserMode("up", true)]`), ["down","up","plain","up"]);
eq("버튼 예: 결제했어요 → 결제했어 (앱이 후임이라 사용자는 반말)", tw("결제했어요","down"), "결제했어");
eq("앱 이름: 이병도 일병도 \"맞후임\"", run(`(()=>{ const k=S.service; S.service={start:"2026-10-05",branch:"army"}; const a=toneAppName(); S.service={start:"2026-08-03",branch:"army"}; const b=toneAppName(); S.service=k; return [a,b]; })()`), ["맞후임","맞후임"]);
// 진급 축하 상자: 처음 쓰는 사람은 조용히 기억만, 계급이 오르면 한 번, 확인하면 안 떠요, 예전 이병 말투 알림을 본 사람은 일병 축하
eq("진급 축하 상자 (일병·상병·병장)", run(`(()=>{ const k=S.service; S.service={start:"2026-11-11",branch:"army"}; const at=d=>svcPromoNote(svcInfo(svcDate(d)));
  delete S.promoSeen; delete S.toneSeen; const r=[];
  r.push(at("2027-02-01")); S.promoSeen="이병"; r.push(at("2027-02-01")); S.promoSeen="일병"; r.push(at("2027-02-15")); r.push(at("2027-08-01")); S.promoSeen="상병"; r.push(at("2028-02-01"));
  S.promoSeen="병장"; r.push(at("2027-09-01")); delete S.promoSeen; S.toneSeen="down"; r.push(at("2027-02-03")); r.push(at("2026-11-04"));
  S.service=k; delete S.promoSeen; delete S.toneSeen; return r.map(x=>x?x.rank+":"+x.kind:null); })()`),
  ["일병:remember","일병:show",null,"상병:show","병장:show","상병:remember","일병:show",null]);
eq("말투 고르기: 해요체로 두면 안 바꿔요", run(`(()=>{ S.toneMode="plain"; const m=toneMode(); S.toneMode="rank"; return m; })()`), "plain");
run(`S.service={start:"2026-01-15",branch:"army"}; S.nick=""; S.toneMode=undefined;`);

// ---------- 장병 할인업소 ----------
const dc = opt => run(`(()=>{ const r=discountsFilter(DISCOUNTS, ${JSON.stringify(opt)}); return {n:r.list.length, total:r.total, names:r.list.slice(0,3).map(p=>p.n), cats:r.cats}; })()`);
const paju = dc({ src: "paju", cat: "전체", q: "", today: "2026-11-02" });
eq("파주: 원본 186곳이 다 들어와요", paju.total, 186);
eq("파주 미용 분류", dc({ src: "paju", cat: "미용", q: "", today: "2026-11-02" }).n, paju.cats["미용"]);
eq("검색어는 띄어쓰기를 무시해요 ('양평 해장국' → 여명양평해장국 등)", dc({ src: "paju", cat: "전체", q: "양평 해장국", today: "2026-11-02" }).n >= 2, true);
eq("포천: 대상(병사·부사관·장교) 칸을 읽어요", run(`DISCOUNTS.places.find(p=>p.s==="pocheon" && p.n==="카페베네(포천 일동점)").w`), "병사");
// 전국 제휴는 종료일이 지나면 빠져요 (2026-07-31에 끝나는 에어부산 제휴: 7월엔 보이고 11월엔 안 보여요)
const has = (today) => run(`DISCOUNTS.places.filter(p=>p.s==="mnd").some(p=>p.to==="2026-07-31") && discountsFilter(DISCOUNTS,{src:"mnd",cat:"전체",q:"",today:${JSON.stringify(today)}}).list.some(p=>p.to==="2026-07-31")`);
eq("전국 제휴: 끝나기 전엔 보여요", has("2026-07-01"), true);
eq("전국 제휴: 종료일이 지나면 빠져요", has("2026-11-02"), false);
eq("원본에서 빠진 '~' 되살리기 ('40%75%' → '40%~75%')", run(`DISCOUNTS.places.some(p=>p.d.includes("40%75%"))`), false);

// ---------- 지도 앱 주소 ----------
const ml = (q, which) => run(`mapLinks(${JSON.stringify(q)}, ${JSON.stringify(which)})`);
const withXY = { n: "게이트호텔", a: "경기도 파주시 광탄면 보광로 505", lat: 37.7536402, lng: 126.9107623 };
const noXY = { n: "카페베네(포천 일동점)", a: "경기도 포천시 일동면 화동로 1054, 1층" };
eq("네이버: 좌표가 있으면 그 자리에 핀 (nmap://place)", ml(withXY, "naver").app.startsWith("nmap://place?lat=37.7536402&lng=126.9107623&name=%EA%B2%8C"), true);
eq("네이버: 좌표가 없으면 이름+주소로 검색 (nmap://search, 주소의 ', 1층'은 빼요)", ml(noXY, "naver").app, "nmap://search?query=" + encodeURIComponent("카페베네(포천 일동점) 경기도 포천시 일동면 화동로 1054") + "&appname=card-for-me.sam030216.workers.dev");
eq("네이버: 앱이 없을 때 웹 주소", ml(noXY, "naver").web, "https://map.naver.com/p/search/" + encodeURIComponent("카페베네(포천 일동점) 경기도 포천시 일동면 화동로 1054"));
eq("카카오: 앱 주소 없이 링크만 (카카오가 앱으로 넘겨줘요)", ml(withXY, "kakao"), { app: null, web: "https://map.kakao.com/link/map/" + encodeURIComponent("게이트호텔") + ",37.7536402,126.9107623" });

// ---------- 👥 다른 사람 D-day (others.js) ----------
eq("다른 사람 순서: 복무 중(전역 가까운 순) → 입대 전 → 전역한 사람", run(`othersSorted([
  {id:"a",name:"전역",start:"2024-01-02",branch:"army"}, {id:"b",name:"늦게",start:"2026-09-01",branch:"air"},
  {id:"c",name:"입대전",start:"2026-12-01",branch:"army"}, {id:"d",name:"빨리",start:"2025-09-01",branch:"army"},
  {id:"e",name:"입대일 없음",start:"",branch:"army"}], svcDate("2026-11-04")).map(x=>x.p.name)`), ["빨리","늦게","입대전","전역"]);
eq("다른 사람 계산은 내 것과 같아요 (직접 넣은 전역일 포함)", run(`(()=>{ const a=svcInfoOf({start:"2026-11-11",branch:"army"}, svcDate("2027-02-01")), b=svcInfoOf({start:"2026-11-11",branch:"army",end:"2028-05-20"}, svcDate("2027-02-01"));
  return [iso(a.end), a.rank, iso(b.end), svcInfoOf({}, svcDate("2027-02-01"))]; })()`), ["2028-05-10","일병","2028-05-20",null]);

// ---------- 바탕화면 위젯 데이터 (widget.js) ----------
eq("위젯 데이터: 날짜만, 지난 휴가는 빼고, 입대일 없으면 null", run(`(()=>{ const w=widgetPayload({start:"2026-11-11",branch:"army"}, " 민수 ", [{from:"2027-01-03"},{from:"2027-02-15"},{from:"2027-05-01"}], svcDate("2027-02-01"));
  return [w.start, w.end, w.endWord, w.base, w.nick, w.promos.map(p=>p.join(" ")).join(","), w.leaves.join(","), widgetPayload({}, "", [], svcDate("2027-02-01")), widgetPayload({start:"2026-11-11",branch:"social"}, "", [], svcDate("2027-02-01")).base]; })()`),
  ["2026-11-11","2028-05-10","전역","이병","민수","일병 2027-02-01,상병 2027-08-01,병장 2028-02-01","2027-02-15,2027-05-01",null,"사회복무요원"]);

// ---------- 문의하기 메일 주소 (contact.js) ----------
eq("문의: 받는 주소가 없으면 메일 주소를 안 만들어요", run(`contactMailto("", "bug", "안녕", [])`), null);
eq("문의: 제목에 종류, 내용·앱 정보는 줄바꿈까지 그대로", run(`contactMailto("a@b.kr", "data", " 혜택이 달라요 ", ["화면: 390×844"])`),
  "mailto:a@b.kr?subject=" + encodeURIComponent("[맞후임] 카드 혜택이 달라요") + "&body=" + encodeURIComponent("혜택이 달라요\n\n---- 앱 정보 ----\n화면: 390×844"));
eq("문의: 모르는 종류는 '기타 문의'", run(`contactMailto("a@b.kr", "zzz", "x", [])`).includes(encodeURIComponent("기타 문의")), true);

console.log(`\n군 생활 계산 테스트 실패 ${fail}개`);
process.exit(fail ? 1 : 0);
