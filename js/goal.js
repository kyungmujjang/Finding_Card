/* =====================================================================
 * 맞후임 — 전역 때 목돈 예상 (goal.js)
 * ---------------------------------------------------------------------
 * "이대로면 전역할 때 약 ○만원"을 보여줘요. 군돌이 같은 앱의 D-day가 "날짜"를 센다면,
 * 이 앱은 "돈"을 세요 (월급 → 적금 → 가계부 → 전역 때 목돈).
 *
 *   목돈 = ① 장병내일준비적금 만기 받는 돈 (원금 + 이자 + 매칭지원금, savings.js savingsInfo)
 *        + ② 남은 월급에서 남는 돈: 남은 달마다 (그달 쓸 수 있는 돈 − 한 달에 쓰는 돈)을 더해요.
 *          모자라는 달(−)도 같이 더하고, 합계만 0보다 작으면 0이에요. 예전엔 달마다 0으로 잘라서
 *          "상병 때 매달 10만원 모자라고 병장 때 20만원 남는" 사람의 목돈이 실제보다 크게 나왔어요 (2026-11 테스트에서 발견)
 *            · 그달 쓸 수 있는 돈 = 봉급 − 적금 (pay.js payInfo, 진급하면 봉급도 바뀌어요)
 *            · 한 달에 쓰는 돈 = 직접 넣은 값 → 없으면 가계부 기록의 지난 달들 평균(최근 3달) → 없으면 가계부 예산
 *            · 이번 달 월급날이 지났으면 이번 달은 빼요 (이미 받은 돈은 ③에 넣어 주세요)
 *        + ③ 지금 모아 둔 돈 (사용자가 직접 넣어요, 안 넣으면 0)
 *
 *   - goalInfo(d)  : 계산만 (화면 없이 숫자, tests/check_service.js가 확인해요)
 *   - goalHtml() / bindGoal() : 가계부 탭 "🎯 전역 때 목돈" 칸 (service.js MONEY_PARTS)
 *   - 군 생활 탭 맨 위 상자에도 한 줄로 나와요 (service.js renderSvcTab)
 *
 * 저장: S.goal = { now:지금 모아 둔 돈(원), spend:한 달에 쓰는 돈(원, 비우면 자동) }
 * ⚠ 예상일 뿐이에요. 봉급표(PAY_TABLE)·매칭 비율이 "확인 필요"면 화면에도 그대로 알려요.
 *   소비를 부추기지 않게 "더 쓸 수 있어요" 같은 말은 안 써요.
 * ===================================================================== */

const GOAL_AVG_MONTHS = 3;   // 한 달 지출 평균을 낼 때 볼 지난 달 수

function goalState(){ return S.goal || {}; }

// 가계부 기록으로 한 달 평균 지출: 이번 달은 빼고 지난 달 중 기록이 있는 달만, 최근 GOAL_AVG_MONTHS달
function goalAvgSpend(d){
  const cur=iso(d).slice(0,7), by={};
  S.usage.forEach(u=>{ const m=u.date.slice(0,7); if(m<cur) by[m]=(by[m]||0)+(+u.amount||0); });
  const ms=Object.keys(by).sort().slice(-GOAL_AVG_MONTHS);
  return ms.length ? {value:Math.round(ms.reduce((t,m)=>t+by[m],0)/ms.length), months:ms.length} : null;
}

// 이번 달 쓰는 속도로 본 한 달 지출: 이번 달 7일 넘게 지났고 기록이 있을 때만 (쓴 돈 ÷ 지난 날 × 그달 날 수)
function goalPaceSpend(d){
  const day=d.getDate(); if(day<8) return null;
  const spent=typeof monthSpent==="function" ? monthSpent(d) : 0; if(!spent) return null;
  const dim=new Date(d.getFullYear(), d.getMonth()+1, 0).getDate();
  return Math.round(spent/day*dim);
}
// 계산 기준을 사람 말로 (군 생활 맨 위·목돈 칸에 같이 보여줘요)
const GOAL_FROM = {user:"직접 넣은 값", record:"지난 달 평균", pace:"이번 달 쓰는 속도", budget:"예산"};

// 돌려주는 값: null(입대일 없음·전역함) 또는
//   {total, savings:적금 만기(원), savingsInfo, fromPay:월급에서 남는 돈 합계, months:[{ym, left, keep}], spend, spendFrom:"user"|"record"|"budget"|null,
//    now, unconfirmed:bool(봉급표·매칭이 확인 전), end}
function goalInfo(d){
  const info=typeof svcInfo==="function" ? svcInfo(d) : null;
  if(!info || info.done) return null;
  const g=goalState();
  const sv=typeof savingsInfo==="function" ? savingsInfo(d) : null;
  // 한 달에 쓰는 돈
  //   직접 넣은 값 → 지난 달 기록 평균 → 이번 달 쓰는 속도(7일 넘게 기록했을 때) → 직접 넣은 예산
  //   "이번 달 쓰는 속도"는 2026-11에 넣었어요: 처음 쓰는 달엔 지난 달 기록이 없어서, 2주에 47만원을 써도
  //   목돈이 적금만으로 계산돼 실제보다 커 보였어요
  let spend=null, spendFrom=null;
  if(+g.spend>0){ spend=+g.spend; spendFrom="user"; }
  else { const a=goalAvgSpend(d), pace=goalPaceSpend(d);
    if(a){ spend=a.value; spendFrom="record"; }
    else if(pace){ spend=pace; spendFrom="pace"; }
    else if(+S.budget>0){ spend=+S.budget; spendFrom="budget"; } }
  // 남은 달: 이번 달(월급날 전이면) ~ 전역하는 달
  const months=[]; let unconfirmed=!!(sv && sv.check && sv.check.length);
  const endYm=iso(info.end).slice(0,7);
  for(let ym=iso(d).slice(0,7); ym<=endYm; ym=ymAdd(ym,1)){
    const [y,m]=ym.split("-").map(Number);
    const p=typeof payInfo==="function" ? payInfo(new Date(y, m-1, PAY_DAY, 12)) : null;
    if(!p || !p.amount) continue;
    if(p.day<d && iso(p.day)!==iso(d)) continue;                 // 이번 달 월급날이 이미 지났어요
    if(!p.confirmed) unconfirmed=true;
    months.push({ym, left:p.left, keep: spend==null ? null : p.left-spend});   // 모자라는 달은 − (위 ② 설명)
  }
  const fromPay = spend==null ? 0 : Math.max(0, months.reduce((t,x)=>t+x.keep,0));
  const savings = sv ? sv.total : 0, now=Math.max(0,+g.now||0);
  return {total:savings+fromPay+now, savings, savingsInfo:sv, fromPay, months, spend, spendFrom, now, unconfirmed, end:info.end};
}

// ---------- 가계부 탭의 "전역 때 목돈" 칸 ----------
function goalHtml(){
  const G=goalInfo(today()), g=goalState();
  if(!G) return `<div class="ddh"><b>🎯 전역 때 목돈</b></div><p class="ddsub">복무 중일 때 계산해요.</p>`;
  const endWord=svcInfo(today()).br.end;
  return `<div class="ddh"><b>🎯 ${endWord} 때 목돈</b><span class="ddd sm">${manRound(G.total)}</span></div>
    <p class="ddsub">${svcMd(G.end)} ${endWord} 때 예상</p>
    <div class="ddlist">
      <div><span>💰 적금 만기 (원금+이자+매칭)</span><span>${G.savingsInfo?`${won(G.savings)}원`:"적금 칸에 납입액을 넣어 주세요"}</span></div>
      <div><span>💵 남은 월급에서 남는 돈 <small class="muted">${G.months.length}달${G.spend!=null?` · 한 달 ${man(G.spend)} 쓴다고 보면 (${GOAL_FROM[G.spendFrom]})`:""}</small></span><span>${G.spend!=null?`${won(G.fromPay)}원`:"-"}</span></div>
      <div><span>🏦 지금 모아 둔 돈</span><span>${won(G.now)}원</span></div>
    </div>
    ${G.spend==null?`<p class="ddnote">한 달에 쓰는 돈을 넣으면 월급에서 남는 돈도 더해요.</p>`
      :""}
    ${G.unconfirmed?warnTag("확인 필요", "봉급표·적금 매칭 비율 일부가 확인 전 값이라 실제와 다를 수 있어요."):""}
    <details class="fold" data-key="goal-form"><summary>금액 넣기·고치기</summary><div class="svform">
      <label>지금 모아 둔 돈 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="glNow" value="${+g.now||""}" placeholder="통장 잔액"></label>
      <label>한 달에 쓰는 돈 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="glSpend" value="${+g.spend||""}" placeholder="${G.spendFrom&&G.spendFrom!=="user"?`비우면 ${won(G.spend)}`:"비우면 가계부 평균"}"></label>
      <button type="button" class="ddok" id="glSave">계산하기</button></div></details>`;
}
function bindGoal(){
  if($("glSave")) $("glSave").onclick=()=>{
    S.goal={...goalState(), now:Math.max(0,+$("glNow").value||0), spend:Math.max(0,+$("glSpend").value||0)};
    svcChanged();
  };
}
