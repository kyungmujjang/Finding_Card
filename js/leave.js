/* =====================================================================
 * 맞후임 — 휴가 관리 · 휴가 달력 (leave.js)
 * ---------------------------------------------------------------------
 * 휴가 칠하기는 "달력·가계부" 탭 달력에서 해요 (2026-11, 휴가 달력과 가계부 달력을 하나로 합침).
 * 달력 위 버튼에서 종류를 고르고 날짜를 누르면 칠해져요. 빈 곳을 누르면 고른 게 풀려요 (bindLeavePaint).
 * 받은 휴가(종류·일수)를 넣어 두면 종류별로 남은 날을 세어 주고, 다음 휴가 D-day와
 * 휴가 때 쓸 만한 내 카드 혜택(기차·버스·영화·외식…)도 보여줘요.
 *
 *   - leaveSummary(d)  : 종류별 받은 날·쓴 날·남은 날, 지금·다음 휴가 (화면 없이 숫자만)
 *   - leaveTrips()     : 칠한 날을 이어진 덩어리(한 번 나간 휴가)로 묶기
 *   - leaveTypeOn(day) : 그날 휴가 종류 (가계부 달력도 이 색으로 칠해요, book.js)
 *   - leaveHtml() / bindLeave() : "군 생활" 탭의 휴가 칸 (다음 휴가·휴가 정리 표·받은 휴가·군 생활 전체 보기)
 *   - leaveBrushHtml() / bindLeavePaint() : 달력·가계부 탭 달력 위 종류 버튼 + 눌러서 칠하기
 *   - leaveEvents(ym)  : 가계부 달력 일정의 🏖️ 휴가 날
 *
 * 저장: S.leave = { annual:{이병:3, 일병:5, …}, grants:[{id, type, days, memo}], days:{"2026-11-20":"연가", …} }
 *   - annual: 연가를 계급별로 몇 일 받았는지 (사회복무요원은 {전체:n}). 연가 일수는 군·복무 기간마다 달라서 사용자가 넣어요
 *   - grants: 포상·위로·청원 등 받을 때마다 한 줄. memo = 비고 (포상·위로·청원은 꼭 적어요: "사격 1등", "조부상" 등)
 *             예전에 grants로 넣은 연가(type "연가")도 그대로 세요
 *   - days  : 날짜마다 휴가 종류 하나 (칠한 날 = 그 종류 1일). 하루에 두 종류는 못 칠해요
 *   - blocks: 휴가통제·훈련 기간 {"2026-12-01":true, …} (2026-11). 빨간 빗금으로 보여요.
 *             휴가와 따로 저장해서 같은 날에 휴가도 칠할 수 있어요 (통제 중에도 휴가를 쓸 수 있어서요)
 *   - 예전(2026-11 이전)에는 plans:[{type, from, to, days}](시작~끝)로 저장했어요.
 *     읽을 때 날짜별로 풀어서 옮기고(leaveState), 다음에 저장할 때 plans는 지워져요.
 * 휴가 일수 규정(연가 며칠 등)은 숫자를 지어내지 않으려고 넣지 않았어요.
 * ===================================================================== */

// 휴가 종류와 색 (사용자가 정한 계열: 연가 주황, 포상 노랑, 위로 연두, 청원 보라)
//   2026-11: "색 구분이 애매해요" → 색 바퀴에서 서로 멀리 떨어지게 다시 골랐어요 (테스트가 색끼리 거리를 확인해요)
//     연가 주황 · 포상 노랑 · 위로 초록 · 외출 청록 · 외박 파랑 · 청원 보라 · 공가 분홍 · 성과제 외박 갈색 · 기타 회색
//     빨강은 휴가통제·훈련 빗금에만 써요(헷갈리지 않게). 공가·외출·외박은 2026-11에 추가
//   외출은 휴가는 아니지만 달력에 같이 표시하고 싶어서 넣었어요 (사용자 요청). 외박은 휴가로 쳐요
//   글자는 어두운 색으로 고정해요 (어두운 화면에서도 연한 배경 위라 잘 보이게)
//   air: true 인 종류는 공군일 때만 고를 수 있어요 (이미 칠해 둔 날이 있으면 다른 군이어도 보여줘요)
const LEAVE_KINDS = [
  {type:"연가",        color:"#FF8C3A"},
  {type:"포상휴가",    color:"#FFE14D"},
  {type:"위로휴가",    color:"#8BD867"},
  {type:"청원휴가",    color:"#B794F6"},
  {type:"성과제 외박", color:"#B08A63", air:true},
  {type:"공가",        color:"#F78CC5"},
  {type:"외출",        color:"#4FD1C5"},
  {type:"외박",        color:"#4D8DFF"},
  {type:"기타",        color:"#E2E5EA"},
];
const LEAVE_TYPES = LEAVE_KINDS.map(k=>k.type);
// 휴가가 아닌 외출: 달력엔 칠하지만 "한 번 나간 휴가"(leaveTrips)로 안 세요
//   → 다음 휴가 D-day·휴가 중·휴가비 예산·🏖️ 일정·받은/남은 휴가 합계에서 빠져요 (2026-11 사용자 요청)
//   외박·성과제 외박은 휴가로 쳐요 (2026-11 사용자 결정) → 다음 휴가 D-day·휴가비 예산·합계에 들어가요
const LEAVE_OUTING = new Set(["외출"]);
const leaveColor = t => (LEAVE_KINDS.find(k=>k.type===t)||LEAVE_KINDS[LEAVE_KINDS.length-1]).color;
// 휴가 때 자주 쓰는 분류 (내 카드 혜택 보여줄 때)
const LEAVE_CATS = ["기차·버스", "대중교통", "택시", "영화", "놀이공원", "외식", "커피", "여행·레저"];

// 달력 화면 상태 (저장 안 해요): 보고 있는 달, 고른 종류(붓, "erase"는 지우개), 보기("month" 한 달 | "all" 군 생활 전체)
// lvBrush: 달력 위 버튼에서 고른 것 (휴가 종류 이름 · "block" 통제·훈련 · "erase" 지우개). null이면 안 고른 상태(날짜를 누르면 그날 보기)
let lvBrush = null;

// 저장된 휴가 읽기. 예전 plans(시작~끝)가 있으면 날짜별로 풀어서 days에 합쳐요 (days에 이미 있는 날은 그대로)
function leaveState(){
  const l=S.leave||{}, days={...(l.days||{})};
  for(const p of l.plans||[]){
    if(!p.from) continue;
    for(let d=svcDate(p.from); iso(d)<=(p.to||p.from); d.setDate(d.getDate()+1)) if(!days[iso(d)]) days[iso(d)]=p.type||"기타";
  }
  // 전역일(소집해제일) 당일부터는 휴가가 아니에요 (2026-11 사용자 확인 "전역일 당일은 휴가 아니야").
  //   예전에 전역일까지 칠해 둔 날은 여기서 빼고 읽어요 → 받은·쓴·남은 휴가, 다음 휴가, 달력 색에 안 들어가요
  const info=typeof svcInfo==="function" && typeof today==="function" ? svcInfo(today()) : null;
  if(info){ const e=iso(info.end); Object.keys(days).forEach(k=>{ if(k>=e) delete days[k]; }); }
  return {annual:l.annual||{}, grants:l.grants||[], days, budget:+l.budget||0, blocks:{...(l.blocks||{})}};
}
// 저장할 때는 새 모양으로만 (plans는 버려요. 이미 days로 옮겼으니까요)
function saveLeave(l){ S.leave={annual:l.annual||{}, grants:l.grants, days:l.days, budget:+l.budget||0, blocks:l.blocks||{}}; }
// 휴가비 예산 (2026-11, "놓치면 손해"): 휴가 한 번에 쓸 돈을 정해 두면 지금(또는 다음) 휴가에 쓴 돈과 비교해요
//   S.leave.budget: 휴가 한 번 예산(원). 쓴 돈은 그 휴가 날짜의 가계부 기록 합계(leaveSpent)
//   돌려주는 값: null(예산 없음 또는 지금·다음 휴가 없음) 또는 {budget, trip, now:휴가 중인지, spent, left, over}
function leaveBudgetInfo(d){
  const {budget}=leaveState(); if(!(budget>0)) return null;
  const L=leaveSummary(d), trip=L.now||(L.next&&L.next.plan); if(!trip) return null;
  const spent=L.now ? leaveSpent(trip) : 0;
  return {budget, trip, now:!!L.now, spent, left:budget-spent, over:spent>budget, inDays:L.next&&!L.now?L.next.inDays:0};
}
// 연가 계급 칸: 계급이 있는 군은 이병~병장, 사회복무요원은 칸 하나("전체")
function leaveAnnualKeys(info){ return info && !info.br.ranks ? ["전체"] : ["이병", ...SVC_RANKS.map(r=>r[0])]; }
// 비고를 꼭 적어야 하는 종류 (언제·왜 받았는지 남겨 두면 나중에 확인하기 쉬워요)
const LEAVE_MEMO_NEED = new Set(["포상휴가","위로휴가","청원휴가"]);
// 시작일~끝일 날 수 (둘 다 포함)
function leaveDays(from, to){ return from && to && to>=from ? svcDays(svcDate(from), svcDate(to))+1 : 0; }
function leaveTypeOn(day){ return leaveState().days[day] || null; }
// 휴가 못 쓰는 날인지 (빨간 빗금). 예전 화면 이름 "휴가통제·훈련" — 2026-11에 "휴가 못 쓰는 날"로 바꿨어요:
//   부대 훈련 일정은 부대 보안 사항일 수 있어서, 앱이 "훈련"을 적게 하지 않아요 (개인 폰에만 저장되더라도 백업 파일·화면 캡처로 나갈 수 있어요)
//   저장 이름(S.leave.blocks)은 그대로라 예전에 칠한 날도 그대로 보여요
function leaveBlockOn(day){ return !!leaveState().blocks[day]; }

// 칠한 날을 하루도 안 끊기고 이어진 덩어리로 묶어요 = 한 번 나간 휴가 (종류가 섞여도 한 번으로 봐요. 예: 연가 3일 + 포상 2일)
//   외출(LEAVE_OUTING)은 휴가가 아니라서 빼요
// 돌려주는 값: [{from, to, days, type(가장 많은 종류), types:{연가:3, 포상휴가:2}}]
function leaveTrips(){
  const days=leaveState().days, keys=Object.keys(days).filter(k=>!LEAVE_OUTING.has(days[k])).sort(), out=[];
  for(const k of keys){
    const last=out[out.length-1];
    if(last && svcDays(svcDate(last.to), svcDate(k))===1){ last.to=k; last.days++; last.types[days[k]]=(last.types[days[k]]||0)+1; }
    else out.push({from:k, to:k, days:1, types:{[days[k]]:1}});
  }
  out.forEach(t=>{ t.type=Object.entries(t.types).sort((a,b)=>b[1]-a[1])[0][0]; });
  return out;
}

// ---------- 계산 ----------
// 돌려주는 값: { byType:[{type, granted, used, planned, left}], granted, left, next:{plan, inDays}|null, now:plan|null }
//   used: 오늘보다 앞의 칠한 날, planned: 오늘 포함 뒤의 칠한 날. plan = leaveTrips()의 한 덩어리
//   (받은 휴가를 안 넣은 종류는 화면에서 "남은 −N일" 대신 "칠한 날 N일"로 보여줘요)
function leaveSummary(d){
  const {annual, grants, days}=leaveState(), today_=iso(d);
  const annualSum=Object.values(annual).reduce((s,v)=>s+(+v||0),0);
  const types=[...new Set([...grants.map(g=>g.type), ...Object.values(days), ...(annualSum?["연가"]:[])])];
  const byType=LEAVE_TYPES.filter(t=>types.includes(t)).map(type=>{
    // 연가 = 계급별로 넣은 일수 + 예전에 한 줄씩 넣은 연가
    const granted=grants.filter(g=>g.type===type).reduce((s,g)=>s+(+g.days||0),0) + (type==="연가"?annualSum:0);
    const mine=Object.entries(days).filter(([,t])=>t===type).map(([k])=>k);
    const used=mine.filter(k=>k<today_).length, planned=mine.length-used;
    return {type, granted, used, planned, left:granted-used-planned};
  });
  const trips=leaveTrips();
  const now=trips.find(p=>p.from<=today_ && p.to>=today_) || null;
  const nx=trips.find(p=>p.from>today_);
  // 합계(받은·남은 휴가)는 휴가만. 외출은 줄은 있어도 합계에 안 넣어요 (받은 일수 없이 칠하면 남은 휴가가 줄어 보여서)
  const leaves=byType.filter(t=>!LEAVE_OUTING.has(t.type));
  return {byType, granted:leaves.reduce((s,t)=>s+t.granted,0), left:leaves.reduce((s,t)=>s+t.left,0),
    now, next: nx ? {plan:nx, inDays:svcDays(d, svcDate(nx.from))} : null, trips};
}

// 휴가 날(d) 기준으로 받을 수 있는 내 카드 혜택: 분류마다 가장 큰 것 하나 (plan.js planEligible·planName을 써요)
function leaveBenefits(d){
  if(typeof planEligible!=="function") return [];
  const out=[];
  for(const cat of LEAVE_CATS){
    const list=DATA.benefits.filter(b=>b.cat===cat && planEligible(b,d) && (b.rate||b.fixed));
    if(!list.length) continue;
    // 정률은 2만원 결제 기준으로 비교 (planPerUse와 같은 기준)
    list.sort((a,b)=>planPerUse(b)-planPerUse(a));
    out.push({cat, b:list[0]});
  }
  return out;
}
// 한 번 나간 휴가 동안 가계부에 기록한 돈 (가계부와 이어지는 부분)
function leaveSpent(trip){ return S.usage.filter(u=>u.date>=trip.from && u.date<=trip.to).reduce((s,u)=>s+u.amount,0); }

// ---------- 휴가 달력 ----------
// 고를 수 있는 종류: 공군만 "성과제 외박". 이미 칠해 둔 종류는 군이 바뀌어도 보여줘요
function leaveKindsFor(info, days){
  const used=new Set(Object.values(days));
  return LEAVE_KINDS.filter(k=>!k.air || (info && info.br.id==="air") || used.has(k.type));
}
// 입대한 달부터 전역하는 달까지 "YYYY-MM" 목록 (전체 보기·달 넘기기 범위)
function leaveMonths(info){
  const out=[], last=iso(info.end).slice(0,7);
  for(let d=new Date(info.start.getFullYear(), info.start.getMonth(), 1, 12); iso(d).slice(0,7)<=last; d.setMonth(d.getMonth()+1)) out.push(iso(d).slice(0,7));
  return out;
}

// 전체 보기: 군 생활 전체(입대 달~전역 달)를 작은 달력으로 한 화면에. 칸은 누를 수 없고(너무 작아서),
//   달을 누르면 "달력·가계부" 탭의 그 달로 가요. 휴가 칠하기는 거기서 날짜를 꾹 눌러서 해요 (2026-11, 달력을 하나로 합침)
//   표시: 휴가 색 · 오늘(테두리) · 진급일 🎖️(진한 점) · 전역일 🎉(진한 칸) · 복무 기간 밖은 흐리게
function leaveAllHtml(info, days){
  const s=iso(info.start), e=iso(info.end), t=iso(today());
  const promo=new Map(info.promos.map(p=>[iso(p.date), p.rank]));
  const months=leaveMonths(info);
  const total=Object.keys(days).filter(k=>k>=s && k<=e).length;
  const mini=ym=>{
    const [y,m]=ym.split("-").map(Number), dim=new Date(y,m,0).getDate(), pad=new Date(y,m-1,1).getDay();
    let c=""; for(let i=0;i<pad;i++) c+=`<i class="e"></i>`;
    for(let dd=1; dd<=dim; dd++){
      const day=`${ym}-${String(dd).padStart(2,"0")}`, ty=days[day];
      const cls=[day<s||day>e?"out":"", day===t?"t":"", day===e?"end":"", promo.has(day)?"pr":"", leaveBlockOn(day)?"blk":""].filter(Boolean).join(" ");
      c+=`<i${cls?` class="${cls}"`:""}${ty?` style="background:${leaveColor(ty)}"`:""}></i>`;
    }
    const n=Object.keys(days).filter(k=>k.startsWith(ym)).length;
    const label=`${String(y).slice(2)}년 ${m}월`;
    return `<button type="button" class="lvmini${ym===t.slice(0,7)?" now":""}" data-lvopen="${ym}" aria-label="${y}년 ${m}월 달력에서 보기${n?`, 휴가 ${n}일`:""}">
      <b>${label}${n?` <small>${n}일</small>`:""}${ym===e.slice(0,7)?" 🎉":""}</b><span class="lvmg">${c}</span></button>`;
  };
  return `<p class="ddsub">군 생활 ${months.length}개월 · 칠한 날 <b>${total}일</b> </p>
    <div class="lvall">${months.map(mini).join("")}</div>
    <p class="ddnote lvlegend"><i class="lvdot pr"></i>진급 · <i class="lvdot end"></i>전역 · <i class="lvdot t"></i>오늘</p>`;
}

// ---------- 휴가 정리 표 ----------
// 종류별 받음·씀·계획·남음 + 합계. 연가·포상·위로·청원은 0일이어도 늘 보여줘요 (무엇을 넣으면 되는지 보이게)
//   씀 = 오늘 앞의 칠한 날, 계획 = 오늘부터 뒤의 칠한 날, 남음 = 받음 − 씀 − 계획
function leaveTableHtml(L, info, days){
  const always=["연가","포상휴가","위로휴가","청원휴가"];
  const shown=leaveKindsFor(info, days).map(k=>k.type).filter(t=>always.includes(t) || L.byType.some(x=>x.type===t));
  const row=t=>L.byType.find(x=>x.type===t) || {type:t, granted:0, used:0, planned:0, left:0};
  const rows=shown.map(row);
  const sum=k=>rows.filter(r=>!LEAVE_OUTING.has(r.type)).reduce((s,r)=>s+r[k],0);   // 합계는 휴가만 (외출 빼고)
  // 남음: 받은 일수를 아직 안 넣은 종류는 "-" (칠하기만 했는데 −2처럼 빨갛게 나오면 틀린 것처럼 보여서요)
  const cell=(r,k)=> k==="left" ? (r.granted ? `<td class="${r.left<0?"over":""}">${r.left}</td>` : `<td class="muted">-</td>`) : `<td${r[k]?"":` class="muted"`}>${r[k]||"-"}</td>`;
  // 제목 앞은 이모지 대신 모래색 선 아이콘 배지 (2026-11 통일성 점검, CLAUDE.md "메뉴·칸 이름 앞 아이콘")
  return `<table class="lvsum"><caption>${ico("list")}휴가 정리 <small>단위: 일</small></caption>
    <thead><tr><th>종류</th><th>받음</th><th>씀</th><th>계획</th><th>남음</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><th><i class="lvdot" style="background:${leaveColor(r.type)}"></i>${esc(r.type.replace("휴가",""))}</th>${["granted","used","planned","left"].map(k=>cell(r,k)).join("")}</tr>`).join("")}</tbody>
    <tfoot><tr><th>합계</th><td>${sum("granted")}</td><td>${sum("used")}</td><td>${sum("planned")}</td>${sum("granted")?`<td class="${sum("left")<0?"over":""}">${sum("left")}</td>`:`<td class="muted">-</td>`}</tr></tfoot></table>
`;
}

// ---------- 받은 휴가 넣기·고치기 ----------
//   ① 연가: 계급별 칸에 받은 일수 → "연가 저장"
//   ② 포상·위로·청원(+ 성과제 외박·기타): 받을 때마다 한 줄 (일수 + 비고). 포상·위로·청원은 비고가 꼭 있어야 넣어져요
function leaveGrantsHtml(info, days){
  const {annual, grants}=leaveState();
  const keys=leaveAnnualKeys(info), now=info ? svcRankAt(info, today()) : null;
  const others=leaveKindsFor(info, days).filter(k=>k.type!=="연가");
  const oldAnnual=grants.filter(g=>g.type==="연가");          // 예전 방식으로 넣은 연가 (그대로 세요)
  const list=grants.filter(g=>g.type!=="연가");
  const md=s=>s?`${+s.slice(5,7)}/${+s.slice(8)}`:"";
  const open = !Object.keys(annual).length && !grants.length;
  return `<details class="fold" data-key="lg-form"${open?" open":""}><summary>받은 휴가 넣기·고치기</summary>
    <div class="lvgrp"><b><i class="lvdot" style="background:${leaveColor("연가")}"></i>연가 <small class="muted">계급별로 받은 일수</small></b>
      <div class="svform lvann">${keys.map(k=>`<label${k===now?` class="now"`:""}>${k}${k===now?" · 지금":""}<input type="number" inputmode="numeric" min="0" max="99" data-stepper data-lvann="${k}" value="${+annual[k]||""}" placeholder="0"></label>`).join("")}
        <button type="button" class="ddok" id="lvAnnSave">연가 저장</button></div>
      ${oldAnnual.length?`<div class="ddlist">${oldAnnual.map(g=>`<div><span>예전에 넣은 연가 ${g.days}일${g.memo?` <small class="muted">${esc(g.memo)}</small>`:""}</span><button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:""}</div>
    <div class="lvgrp"><b>포상 · 위로 · 청원 휴가 <small class="muted">받을 때마다 한 줄씩</small></b>
      ${list.length?`<div class="ddlist lvgl">${list.map(g=>`<div><span><i class="lvdot" style="background:${leaveColor(g.type)}"></i><b>${esc(g.type)} ${g.days}일</b>
          <small class="${g.memo?"":"over"}">${g.memo?`비고: ${esc(g.memo)}`:"비고 없음"}</small>${g.at?` <small class="muted">${md(g.at)} 넣음</small>`:""}</span>
          <button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:`<p class="ddnote">아직 넣은 게 없어요.</p>`}
      <div class="svform">
        <label>종류<select id="lgType">${others.map(k=>`<option>${k.type}</option>`).join("")}</select></label>
        <label>일수<input type="number" inputmode="numeric" min="1" max="99" data-stepper id="lgDays" value="1"></label>
        <label class="lvmemo">비고 <small id="lgMemoNeed">포상·위로·청원은 꼭 적어 주세요</small><input id="lgMemo" placeholder="예: 사격 1등, 조부상, 구직 면접" maxlength="40"></label>
        <button type="button" class="ddok" id="lgAdd">넣기</button></div></div>
    <p class="ddnote">부대에서 안내받은 일수를 넣어 주세요.</p></details>`;
}

// ---------- "군 생활" 탭의 휴가 칸 ----------
// 2026-11부터 여기엔 한 달 달력이 없어요. 칠하기는 "달력·가계부" 탭에서 꾹 눌러서 하고(bindLeavePaint),
// 여기는 숫자(다음 휴가·휴가 정리 표·받은 휴가)와 접힌 "군 생활 전체 보기"(작은 달력 19~21개월)만 둬요
function leaveHtml(){
  const {grants, days}=leaveState(), L=leaveSummary(today()), info=svcInfo(today());
  const md=s=>{ const d=svcDate(s); return `${d.getMonth()+1}/${d.getDate()}`; };
  const headRight = L.now ? `<span class="ddd sm">휴가 중</span>` : L.next ? `<span class="ddd sm">${svcD(L.next.inDays)}</span>` : "";
  const sub = L.now ? `${esc(L.now.type)} ${md(L.now.from)}~${md(L.now.to)} · 잘 쉬고 오세요`
    : L.next ? `다음 휴가: ${esc(L.next.plan.type)} ${md(L.next.plan.from)}~${md(L.next.plan.to)} (${L.next.plan.days}일)`
    : L.granted ? `남은 휴가 ${L.left}일` : "";
  // 다음(또는 지금) 휴가 날 기준 카드 혜택
  const lp=L.now||(L.next&&L.next.plan), ben=lp ? leaveBenefits(svcDate(lp.from)) : [];
  // 가장 최근에 다녀온 휴가에 쓴 돈 (가계부 기록 기준)
  const past=L.trips.filter(p=>p.to<iso(today())).pop(), pastSpent=past ? leaveSpent(past) : 0;
  return `<div class="ddh"><b>휴가</b>${headRight}</div>
    ${sub?`<p class="ddsub">${sub}</p>`:""}
    ${/* 받은 휴가를 아직 안 넣었으면 맨 위 줄을 누르면 아래 "받은 휴가 넣기·고치기"로 바로 가요.
         예전엔 "받은 휴가를 넣어 주세요" 글만 있고 넣는 칸은 표·휴가비 예산 아래라 찾기 어려웠어요 (2026-11 사용 후기 2) */""}
    ${!L.now && !L.next && !L.granted?`<button type="button" class="ddlink lvgrantgo" id="lvGrantGo">받은 휴가 넣기 ›</button>`:""}
    ${info?`<div class="svbtns"><button type="button" class="ddok" id="lvGoCal">달력에서 휴가 칠하기</button></div>
    <details class="fold" data-key="lv-all"><summary>군 생활 전체 보기</summary>${leaveAllHtml(info, days)}</details>`:""}
    ${leaveTableHtml(L, info, days)}
    ${past&&pastSpent?`<p class="ddsub">지난 휴가(${md(past.from)}~${md(past.to)})에 쓴 돈 <b>${won(pastSpent)}원</b></p>`:""}
    ${lvBudgetHtml(L, past, pastSpent)}
    ${ben.length?`<details class="fold" data-key="lv-ben"><summary>휴가 때 쓸 카드 ${ben.length}</summary><div class="svben">${ben.map(x=>`<div><span>${esc(x.cat)}</span><span>${esc(planName(x.b))}</span></div>`).join("")}</div></details>`:""}
    ${leaveGrantsHtml(info, days)}`;
}
function bindLeave(){
  const upd=l=>{ saveLeave(l); svcChanged(); };
  // 휴가 칠하기는 "달력·가계부" 탭 달력에서 날짜를 꾹 눌러서 해요 (bindLeavePaint). 여기선 그 탭으로 보내기만
  if($("lvGoCal")) $("lvGoCal").onclick=()=>leaveOpenCal(iso(today()).slice(0,7));
  if($("lvGrantGo")) $("lvGrantGo").onclick=()=>{
    const f=document.querySelector('[data-key="lg-form"]'); if(!f) return;
    f.open=true; f.scrollIntoView({block:"start", behavior:"smooth"});
  };
  document.querySelectorAll("[data-lvopen]").forEach(b=>b.onclick=()=>leaveOpenCal(b.dataset.lvopen));
  // 연가 계급별 저장 (비운 칸은 0으로 봐서 빼요)
  if($("lvAnnSave")) $("lvAnnSave").onclick=()=>{
    const annual={}; document.querySelectorAll("[data-lvann]").forEach(i=>{ const v=Math.max(0,+i.value||0); if(v) annual[i.dataset.lvann]=v; });
    upd({...leaveState(), annual});
  };
  if($("lgAdd")) $("lgAdd").onclick=()=>{
    const type=$("lgType").value, days=+$("lgDays").value, memo=$("lgMemo").value.trim();
    if(!(days>0)){ $("lgDays").focus(); return; }
    if(LEAVE_MEMO_NEED.has(type) && !memo){ $("lgMemo").setCustomValidity(`${type}는 비고를 적어 주세요 (예: 사격 1등, 조부상)`); $("lgMemo").reportValidity(); return; }
    const l=leaveState(); upd({...l, grants:[...l.grants, {id:newId(), type, days, memo, at:iso(today())}]});
  };
  if($("lvBudgetSave")) $("lvBudgetSave").onclick=()=>upd({...leaveState(), budget:Math.max(0,+$("lvBudget").value||0)});
  if($("lgMemo")) $("lgMemo").oninput=()=>$("lgMemo").setCustomValidity("");
  document.querySelectorAll("[data-lgdel]").forEach(b=>b.onclick=()=>{ const l=leaveState(); upd({...l, grants:l.grants.filter(g=>g.id!==b.dataset.lgdel)}); });
}

// 휴가비 예산 줄: 예산 넣기 + 지금 휴가에 쓴 돈 / 예산
function lvBudgetHtml(L, past, pastSpent){
  const {budget}=leaveState(), B=leaveBudgetInfo(today());
  const line = B ? (B.now ? `이번 휴가 ${won(B.spent)}원 썼어요 · 예산 ${won(B.budget)}원 중 ${B.over?`<b class="over">${won(-B.left)}원 넘었어요</b>`:`${won(B.left)}원 남음`}`
                           : `다음 휴가 예산 ${won(B.budget)}원${past&&pastSpent?` · 지난 휴가엔 ${won(pastSpent)}원 썼어요`:""}`) : "";
  return `<details class="fold" data-key="lv-bud"><summary>휴가비 예산${budget?` ${man(budget)}`:""}</summary><div class="svben lvbud">${line?`<p class="ddsub">${line}</p>`:""}
    <div class="svform"><label>휴가 한 번에 쓸 돈 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="lvBudget" value="${budget||""}" placeholder="예: 200000"></label>
    <button type="button" class="ddok" id="lvBudgetSave">저장</button></div></div></details>`;
}

// ---------- 가계부 달력 일정 ----------
// 휴가 날마다 🏖️ 한 줄 ("연가 (2/5일째)"). 칸 배경색은 book.js가 leaveTypeOn으로 칠해요
function leaveEvents(ym){
  const out=[], st=leaveState();
  // 외출: 휴가 줄(🏖️) 대신 한 줄씩. 휴가통제·훈련: 그날 보기에만 (칸엔 빗금이 있어서 아이콘은 안 그려요, cell:false)
  for(const [k,t] of Object.entries(st.days)) if(LEAVE_OUTING.has(t) && k.startsWith(ym)) out.push({day:k, icon:"🚶", text:t});
  for(const k of Object.keys(st.blocks)) if(k.startsWith(ym)) out.push({day:k, icon:"🚫", text:"휴가 못 쓰는 날", cell:false});
  for(const t of leaveTrips()){
    let i=0;
    for(let d=svcDate(t.from); iso(d)<=t.to; d.setDate(d.getDate()+1)){
      i++;
      if(iso(d).startsWith(ym)) out.push({day:iso(d), icon:"🏖️", text:`${leaveState().days[iso(d)]} (${i}/${t.days}일째)${iso(d)===t.to?" · 복귀":""}`});
    }
  }
  return out;
}


// ---------- 달력·가계부 탭에서 휴가 칠하기 (2026-11) ----------
// 예전엔 휴가 달력(군 생활 탭)과 가계부 달력이 따로 있어서 "어디서 고치지?"가 헷갈렸어요. 그래서 달력은 하나만 둬요.
//   ① 달력 위 버튼에서 종류를 골라요 (모든 종류가 스크롤 없이 한눈에 보이게 여러 줄로)
//   ② 고른 채로 날짜를 누르면 그 종류로 칠해요. 같은 종류로 칠한 날을 다시 누르면 지워져요
//      🧽 지우개는 휴가와 통제·훈련 빗금을 다 지워요. "통제·훈련"은 휴가와 따로라 휴가 위에 겹쳐 칠해져요
//   ③ 고른 버튼을 다시 누르면 풀려요 → 날짜를 누르면 그날 보기
// (2026-11 사용자 결정: 꾹 누르기·5방향 고르기·끌어서 기간 칠하기는 없앴어요. 버튼 고르고 누르기만)
//
// 가계부 ↔ 휴가 칠하기 (2026-11 사용자 의견 "휴가 칠하기 버튼이 너무 작고 눈에 안 띄어요. 가계부와 휴가 칠하기 둘 다
//   메인 기능이라 대등해야 해요"): 달력·가계부 탭 맨 위에 같은 크기 버튼 두 개 [가계부] [휴가 칠하기] (bookModeHtml).
//   - 가계부: 예전 그대로 (날짜 누르기 = 그날 보기, 아래 쓴 돈·예산·월급·적금…)
//   - 휴가 칠하기(lvOpen=true): 달력 위에 종류 버튼이 늘 펼쳐지고 처음엔 연가가 골라져 있어서 날짜를 누르면 바로 칠해요.
//     아래쪽 가계부 칸(.bkonly)은 숨기고 📋 휴가 정리 표를 보여줘요 (#bk-leave)
//   예전 "빈 곳을 누르면 풀림"은 없앴어요 — 이제 맨 위 버튼으로 무엇을 하는 중인지 늘 보여서요
let lvRedraw = null;   // 고른 게 바뀌었을 때 달력을 다시 그리는 함수 (book.js가 넘겨줘요)
let lvOpen = false;    // true = 휴가 칠하기 모드

// 군 생활 탭 → 달력·가계부 탭의 그 달로 가기
function leaveOpenCal(ym){
  if(typeof viewMonth!=="undefined") viewMonth=ym;
  leaveMode(true);   // 칠하러 온 거라 휴가 칠하기 모드로
  showTab("book"); if(typeof renderBook==="function") renderBook();
  const el=$("bk-cal"); if(el) el.scrollIntoView({block:"start"});
}

// 달력 위 종류 버튼 (book.js renderBookCal이 달력 위에 그려요)
//   이름은 짧게("포상휴가" → "포상") 해서 320px 폭에서도 옆으로 밀지 않고 다 보이게 해요
//   입대일이 없어도 칠할 수 있어요 (2026-11). 그땐 복무 기간 제한만 없어요
function leaveBrushHtml(){
  const info=svcInfo(today());
  const kinds=leaveKindsFor(info, leaveState().days);
  if(lvBrush && lvBrush!=="erase" && lvBrush!=="block" && !kinds.some(k=>k.type===lvBrush)) lvBrush=null;
  if(!lvOpen) return "";
  const btn=(v, inner)=>`<button type="button" role="radio" aria-checked="${lvBrush===v}" class="${lvBrush===v?"on":""}" data-lvbrush="${esc(v)}">${inner}</button>`;
  return `<div class="lvbrush${lvBrush?" picked":""}" role="radiogroup" aria-label="칠할 휴가 종류">
      ${kinds.map(k=>btn(k.type, `<i style="background:${k.color}"></i>${esc(k.type.replace("휴가",""))}`)).join("")}
      ${btn("block", `<i class="lvblk"></i>휴가 못 쓰는 날`)}
      ${btn("erase", `지우개`)}</div>`;
}

// 모드 바꾸기: 휴가 칠하기로 들어가면 첫 종류(연가)를 골라 둬요 → 날짜를 누르면 바로 칠해져요
function leaveMode(on){
  lvOpen=!!on;
  if(lvOpen && !lvBrush){ const k=leaveKindsFor(svcInfo(today()), leaveState().days)[0]; lvBrush=k ? k.type : null; }
  if(!lvOpen) lvBrush=null;
}
// 달력·가계부 탭 맨 위 [가계부] [휴가 칠하기] — 같은 크기 버튼 두 개 (book.js renderBookCal이 #bk-mode에 그려요)
function bookModeHtml(){
  const b=(on, mode, icon, label)=>`<button type="button" role="tab" aria-selected="${on}" class="${on?"on":""}" data-bkmode="${mode}">${ico(icon)}<span>${label}</span></button>`;
  return b(!lvOpen, "book", "wallet", "가계부")+b(lvOpen, "leave", "calendar", "휴가 칠하기");
}
// 휴가 칠하기 모드일 때 달력 아래: 종류별 받음·씀·계획·남음 표 (군 생활 탭 🏖️ 휴가 칸과 같은 표)
function bookLeaveHtml(){
  const L=leaveSummary(today()), info=svcInfo(today());
  // 제목은 표의 caption("휴가 정리 단위: 일")이 달아요. 예전엔 h2 제목을 또 붙여서 "휴가 정리"가 두 번 나왔어요 (2026-11 실사용 테스트)
  return leaveTableHtml(L, info, leaveState().days);
}

// 고른 종류로 그날 칠하기 (순수하게 days·blocks만 바꿔서 돌려줘요, 테스트 있어요)
function leavePaintDay(st, day, brush){
  const days={...st.days}, blocks={...st.blocks};
  if(brush==="erase"){ delete days[day]; delete blocks[day]; }
  else if(brush==="block"){ if(blocks[day]) delete blocks[day]; else blocks[day]=true; }
  else if(days[day]===brush) delete days[day];
  else days[day]=brush;
  return {...st, days, blocks};
}

// 버튼·날짜 누르기 연결. root: 버튼 줄과 달력이 든 상자, redraw: 다시 그리기
function bindLeavePaint(root, redraw){
  const info=svcInfo(today()); if(!root) return;
  lvRedraw=redraw;
  root.querySelectorAll("[data-lvbrush]").forEach(b=>b.onclick=()=>{ lvBrush = lvBrush===b.dataset.lvbrush ? null : b.dataset.lvbrush; redraw(); });
  const cal=root.querySelector(".cal"); if(!cal) return;
  cal.classList.toggle("painting", !!lvBrush);
  const s=info ? iso(info.start) : "0000", e=info ? iso(info.end) : "9999";   // 입대일이 없으면 기간 제한 없이
  // 고른 게 있으면 날짜 누르기 = 칠하기. 날짜 칸의 원래 "그날 보기"보다 먼저 받아서(capture) 막아요
  cal.addEventListener("click", ev=>{
    if(!lvBrush) return;
    const b=ev.target.closest("[data-bday]"); if(!b) return;
    ev.stopPropagation(); ev.preventDefault();
    const day=b.dataset.bday; if(day<s || day>=e) return;    // 복무 기간 밖은 안 칠해요. 전역일 당일도 휴가가 아니라서 안 칠해요 (2026-11)
    saveLeave(leavePaintDay(leaveState(), day, lvBrush)); svcChanged();
  }, true);
}
