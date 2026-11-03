/* =====================================================================
 * 어떤 카드 낼까 — 휴가 관리 · 휴가 달력 (leave.js)
 * ---------------------------------------------------------------------
 * 입대한 달부터 전역하는 달까지 한 달씩 넘겨 보는 "휴가 달력"이에요.
 * 위에서 종류(연가·포상·위로·청원·성과제 외박…)를 고르고 날짜를 누르면 그 색으로 칠해져요. 같은 색을 다시 누르면 지워져요.
 * 받은 휴가(종류·일수)를 넣어 두면 종류별로 남은 날을 세어 주고, 다음 휴가 D-day와
 * 휴가 때 쓸 만한 내 카드 혜택(기차·버스·영화·외식…)도 보여줘요.
 *
 *   - leaveSummary(d)  : 종류별 받은 날·쓴 날·남은 날, 지금·다음 휴가 (화면 없이 숫자만)
 *   - leaveTrips()     : 칠한 날을 이어진 덩어리(한 번 나간 휴가)로 묶기
 *   - leaveTypeOn(day) : 그날 휴가 종류 (가계부 달력도 이 색으로 칠해요, book.js)
 *   - leaveHtml() / bindLeave() : "군 생활" 탭의 휴가 칸 (달력 + 받은 휴가)
 *     달력 보기는 두 가지: 한 달(칠하기) · 전체(입대 달~전역 달을 작은 달력으로 한눈에, leaveAllHtml)
 *     버튼이나 두 손가락 오므리기·벌리기(핀치)로 바꿔요. 전체 보기에서 달을 누르면 그 달로 확대
 *   - leaveEvents(ym)  : 가계부 달력 일정의 🏖️ 휴가 날
 *
 * 저장: S.leave = { annual:{이병:3, 일병:5, …}, grants:[{id, type, days, memo}], days:{"2026-11-20":"연가", …} }
 *   - annual: 연가를 계급별로 몇 일 받았는지 (사회복무요원은 {전체:n}). 연가 일수는 군·복무 기간마다 달라서 사용자가 넣어요
 *   - grants: 포상·위로·청원 등 받을 때마다 한 줄. memo = 비고 (포상·위로·청원은 꼭 적어요: "사격 1등", "조부상" 등)
 *             예전에 grants로 넣은 연가(type "연가")도 그대로 세요
 *   - days  : 날짜마다 휴가 종류 하나 (칠한 날 = 그 종류 1일). 하루에 두 종류는 못 칠해요
 *   - 예전(2026-11 이전)에는 plans:[{type, from, to, days}](시작~끝)로 저장했어요.
 *     읽을 때 날짜별로 풀어서 옮기고(leaveState), 다음에 저장할 때 plans는 지워져요.
 * 휴가 일수 규정(연가 며칠 등)은 숫자를 지어내지 않으려고 넣지 않았어요.
 * ===================================================================== */

// 휴가 종류와 색 (사용자가 정한 색: 연가 연주황, 포상 연노랑, 위로 연두, 청원 보라, 성과제 외박 살구)
//   글자는 어두운 색으로 고정해요 (어두운 화면에서도 연한 배경 위라 잘 보이게)
//   air: true 인 종류는 공군일 때만 고를 수 있어요 (이미 칠해 둔 날이 있으면 다른 군이어도 보여줘요)
const LEAVE_KINDS = [
  {type:"연가",        color:"#FFC48A"},
  {type:"포상휴가",    color:"#FFEE99"},
  {type:"위로휴가",    color:"#C8EE9C"},
  {type:"청원휴가",    color:"#CDB6F2"},
  {type:"성과제 외박", color:"#F9CDB6", air:true},
  {type:"기타",        color:"#D7DDE6"},
];
const LEAVE_TYPES = LEAVE_KINDS.map(k=>k.type);
const leaveColor = t => (LEAVE_KINDS.find(k=>k.type===t)||LEAVE_KINDS[LEAVE_KINDS.length-1]).color;
// 휴가 때 자주 쓰는 분류 (내 카드 혜택 보여줄 때)
const LEAVE_CATS = ["기차·버스", "대중교통", "택시", "영화", "놀이공원", "외식", "커피", "여행·레저"];

// 달력 화면 상태 (저장 안 해요): 보고 있는 달, 고른 종류(붓, "erase"는 지우개), 보기("month" 한 달 | "all" 군 생활 전체)
let lvMonth = null, lvBrush = "연가", lvZoom = "month";

// 저장된 휴가 읽기. 예전 plans(시작~끝)가 있으면 날짜별로 풀어서 days에 합쳐요 (days에 이미 있는 날은 그대로)
function leaveState(){
  const l=S.leave||{}, days={...(l.days||{})};
  for(const p of l.plans||[]){
    if(!p.from) continue;
    for(let d=svcDate(p.from); iso(d)<=(p.to||p.from); d.setDate(d.getDate()+1)) if(!days[iso(d)]) days[iso(d)]=p.type||"기타";
  }
  return {annual:l.annual||{}, grants:l.grants||[], days, budget:+l.budget||0};
}
// 저장할 때는 새 모양으로만 (plans는 버려요. 이미 days로 옮겼으니까요)
function saveLeave(l){ S.leave={annual:l.annual||{}, grants:l.grants, days:l.days, budget:+l.budget||0}; }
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

// 칠한 날을 하루도 안 끊기고 이어진 덩어리로 묶어요 = 한 번 나간 휴가 (종류가 섞여도 한 번으로 봐요. 예: 연가 3일 + 포상 2일)
// 돌려주는 값: [{from, to, days, type(가장 많은 종류), types:{연가:3, 포상휴가:2}}]
function leaveTrips(){
  const keys=Object.keys(leaveState().days).sort(), days=leaveState().days, out=[];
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
  return {byType, granted:byType.reduce((s,t)=>s+t.granted,0), left:byType.reduce((s,t)=>s+t.left,0),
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

// 보기 바꾸기 버튼 ("한 달 | 전체"). 두 손가락으로 오므리기·벌리기로도 바뀌어요 (bindLeave의 핀치)
function leaveZoomBar(){
  return `<div class="lvzoom" role="group" aria-label="달력 보기">
    <button type="button" data-lvzoom="month" aria-pressed="${lvZoom==="month"}" class="${lvZoom==="month"?"on":""}">🔍 한 달</button>
    <button type="button" data-lvzoom="all" aria-pressed="${lvZoom==="all"}" class="${lvZoom==="all"?"on":""}">🗓️ 전체</button></div>`;
}

// 전체 보기: 군 생활 전체(입대 달~전역 달)를 작은 달력으로 한 화면에. 칸은 누를 수 없고(너무 작아서), 달을 누르면 그 달로 확대해요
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
      const cls=[day<s||day>e?"out":"", day===t?"t":"", day===e?"end":"", promo.has(day)?"pr":""].filter(Boolean).join(" ");
      c+=`<i${cls?` class="${cls}"`:""}${ty?` style="background:${leaveColor(ty)}"`:""}></i>`;
    }
    const n=Object.keys(days).filter(k=>k.startsWith(ym)).length;
    const label=`${String(y).slice(2)}년 ${m}월`;
    return `<button type="button" class="lvmini${ym===t.slice(0,7)?" now":""}" data-lvopen="${ym}" aria-label="${y}년 ${m}월 크게 보기${n?`, 휴가 ${n}일`:""}">
      <b>${label}${n?` <small>${n}일</small>`:""}${ym===e.slice(0,7)?" 🎉":""}</b><span class="lvmg">${c}</span></button>`;
  };
  return `<p class="ddsub">군 생활 ${months.length}개월 한눈에 · 휴가 칠한 날 <b>${total}일</b> · 달을 누르면 크게 보고 칠할 수 있어요</p>
    <div class="lvall swipe-no">${months.map(mini).join("")}</div>
    <p class="ddnote lvlegend"><i class="lvdot pr"></i>진급 · <i class="lvdot end"></i>전역 · <i class="lvdot t"></i>오늘 · 두 손가락으로 벌리면 한 달 보기로 돌아가요</p>`;
}

function leaveCalHtml(info, days){
  const first=iso(info.start).slice(0,7), last=iso(info.end).slice(0,7);
  const cur=iso(today()).slice(0,7);
  if(!lvMonth) lvMonth = cur<first ? first : cur>last ? last : cur;
  if(lvMonth<first) lvMonth=first; if(lvMonth>last) lvMonth=last;   // 입대일·군 종류를 바꿔서 범위가 달라졌을 때
  if(lvZoom==="all") return `<div class="lvwrap">${leaveZoomBar()}${leaveAllHtml(info, days)}</div>`;
  const [y,m]=lvMonth.split("-").map(Number), dim=new Date(y,m,0).getDate(), pad=new Date(y,m-1,1).getDay();
  const s=iso(info.start), e=iso(info.end), t=iso(today());
  let cells=""; for(let i=0;i<pad;i++) cells+=`<span class="lvc empty"></span>`;
  for(let dd=1; dd<=dim; dd++){
    const day=`${lvMonth}-${String(dd).padStart(2,"0")}`, ty=days[day], out=day<s || day>e;
    cells+=`<button type="button" class="lvc${ty?" on":""}${day===t?" today":""}" data-lvday="${day}" ${out?"disabled":""}
      ${ty?`style="background:${leaveColor(ty)}"`:""} aria-label="${m}월 ${dd}일${ty?`, ${ty}`:""}">${dd}</button>`;
  }
  const kinds=leaveKindsFor(info, days);
  if(lvBrush!=="erase" && !kinds.some(k=>k.type===lvBrush)) lvBrush=kinds[0].type;
  const n=Object.keys(days).filter(k=>k.startsWith(lvMonth)).length;
  return `<div class="lvwrap">${leaveZoomBar()}<div class="lvbrush swipe-no" role="radiogroup" aria-label="칠할 휴가 종류">
      ${kinds.map(k=>`<button type="button" role="radio" aria-checked="${lvBrush===k.type}" class="${lvBrush===k.type?"on":""}" data-lvbrush="${k.type}"><i style="background:${k.color}"></i>${k.type}</button>`).join("")}
      <button type="button" role="radio" aria-checked="${lvBrush==="erase"}" class="${lvBrush==="erase"?"on":""}" data-lvbrush="erase">🧽 지우개</button></div>
    <div class="mnav lvnav"><button type="button" id="lvPrev" aria-label="이전 달" ${lvMonth<=first?"disabled":""}>‹</button>
      <b>${y}년 ${m}월${n?` <small class="muted">${n}일</small>`:""}</b>
      <button type="button" id="lvNext" aria-label="다음 달" ${lvMonth>=last?"disabled":""}>›</button></div>
    <div class="lvcal swipe-no">${"일월화수목금토".split("").map(w=>`<span class="wd">${w}</span>`).join("")}${cells}</div>
    <p class="ddnote">종류를 고르고 날짜를 누르면 칠해져요. 같은 색을 다시 누르면 지워져요. 달력은 입대한 달부터 전역하는 달까지예요. 두 손가락으로 오므리면 군 생활 전체가 보여요.</p></div>`;
}

// ---------- 휴가 정리 표 ----------
// 종류별 받음·씀·계획·남음 + 합계. 연가·포상·위로·청원은 0일이어도 늘 보여줘요 (무엇을 넣으면 되는지 보이게)
//   씀 = 오늘 앞의 칠한 날, 계획 = 오늘부터 뒤의 칠한 날, 남음 = 받음 − 씀 − 계획
function leaveTableHtml(L, info, days){
  const always=["연가","포상휴가","위로휴가","청원휴가"];
  const shown=leaveKindsFor(info, days).map(k=>k.type).filter(t=>always.includes(t) || L.byType.some(x=>x.type===t));
  const row=t=>L.byType.find(x=>x.type===t) || {type:t, granted:0, used:0, planned:0, left:0};
  const rows=shown.map(row);
  const sum=k=>rows.reduce((s,r)=>s+r[k],0);
  // 남음: 받은 일수를 아직 안 넣은 종류는 "-" (칠하기만 했는데 −2처럼 빨갛게 나오면 틀린 것처럼 보여서요)
  const cell=(r,k)=> k==="left" ? (r.granted ? `<td class="${r.left<0?"over":""}">${r.left}</td>` : `<td class="muted">-</td>`) : `<td${r[k]?"":` class="muted"`}>${r[k]||"-"}</td>`;
  return `<table class="lvsum"><caption>📋 휴가 정리 <small>단위: 일</small></caption>
    <thead><tr><th>종류</th><th>받음</th><th>씀</th><th>계획</th><th>남음</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><th><i class="lvdot" style="background:${leaveColor(r.type)}"></i>${esc(r.type.replace("휴가",""))}</th>${["granted","used","planned","left"].map(k=>cell(r,k)).join("")}</tr>`).join("")}</tbody>
    <tfoot><tr><th>합계</th><td>${sum("granted")}</td><td>${sum("used")}</td><td>${sum("planned")}</td>${sum("granted")?`<td class="${sum("left")<0?"over":""}">${sum("left")}</td>`:`<td class="muted">-</td>`}</tr></tfoot></table>
    ${sum("granted")?"":`<p class="ddnote">아래 "받은 휴가 넣기"에 연가(계급별)와 포상·위로·청원 휴가를 넣으면 남은 날을 세어 드려요.</p>`}`;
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
      <div class="svform lvann">${keys.map(k=>`<label${k===now?` class="now"`:""}>${k}${k===now?" · 지금":""}<input type="number" inputmode="numeric" min="0" data-lvann="${k}" value="${+annual[k]||""}" placeholder="0"></label>`).join("")}
        <button type="button" class="ddok" id="lvAnnSave">연가 저장</button></div>
      ${oldAnnual.length?`<div class="ddlist">${oldAnnual.map(g=>`<div><span>예전에 넣은 연가 ${g.days}일${g.memo?` <small class="muted">${esc(g.memo)}</small>`:""}</span><button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:""}</div>
    <div class="lvgrp"><b>포상 · 위로 · 청원 휴가 <small class="muted">받을 때마다 한 줄씩</small></b>
      ${list.length?`<div class="ddlist lvgl">${list.map(g=>`<div><span><i class="lvdot" style="background:${leaveColor(g.type)}"></i><b>${esc(g.type)} ${g.days}일</b>
          <small class="${g.memo?"":"over"}">${g.memo?`비고: ${esc(g.memo)}`:"비고 없음"}</small>${g.at?` <small class="muted">${md(g.at)} 넣음</small>`:""}</span>
          <button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:`<p class="ddnote">아직 넣은 게 없어요.</p>`}
      <div class="svform">
        <label>종류<select id="lgType">${others.map(k=>`<option>${k.type}</option>`).join("")}</select></label>
        <label>일수<input type="number" inputmode="numeric" min="1" id="lgDays" placeholder="예: 2"></label>
        <label class="lvmemo">비고 <small id="lgMemoNeed">포상·위로·청원은 꼭 적어요</small><input id="lgMemo" placeholder="예: 사격 1등, 조부상, 구직 면접" maxlength="40"></label>
        <button type="button" class="ddok" id="lgAdd">넣기</button></div></div>
    <p class="ddnote">휴가 일수는 군·부대·복무 기간마다 달라요. 부대에서 안내받은 일수를 넣어 주세요.</p></details>`;
}

// ---------- "군 생활" 탭의 휴가 칸 ----------
function leaveHtml(){
  const {grants, days}=leaveState(), L=leaveSummary(today()), info=svcInfo(today());
  const md=s=>{ const d=svcDate(s); return `${d.getMonth()+1}/${d.getDate()}`; };
  const headRight = L.now ? `<span class="ddd sm">휴가 중</span>` : L.next ? `<span class="ddd sm">${svcD(L.next.inDays)}</span>` : "";
  const sub = L.now ? `${esc(L.now.type)} ${md(L.now.from)}~${md(L.now.to)} · 잘 쉬고 오세요`
    : L.next ? `다음 휴가: ${esc(L.next.plan.type)} ${md(L.next.plan.from)}~${md(L.next.plan.to)} (${L.next.plan.days}일)`
    : L.granted ? `남은 휴가 ${L.left}일 · 아직 칠한 휴가가 없어요. 아래 달력에서 날짜를 눌러 보세요.` : "받은 휴가를 넣고 달력에 칠하면 남은 날을 세어 드려요.";
  // 다음(또는 지금) 휴가 날 기준 카드 혜택
  const lp=L.now||(L.next&&L.next.plan), ben=lp ? leaveBenefits(svcDate(lp.from)) : [];
  // 가장 최근에 다녀온 휴가에 쓴 돈 (가계부 기록 기준)
  const past=L.trips.filter(p=>p.to<iso(today())).pop(), pastSpent=past ? leaveSpent(past) : 0;
  return `<div class="ddh"><b>🏖️ 휴가</b>${headRight}</div>
    <p class="ddsub">${sub}</p>
    ${info?leaveCalHtml(info, days):""}
    ${leaveTableHtml(L, info, days)}
    ${past&&pastSpent?`<p class="ddsub">지난 휴가(${md(past.from)}~${md(past.to)})에 쓴 돈 <b>${won(pastSpent)}원</b> · 가계부 기록 기준</p>`:""}
    ${lvBudgetHtml(L, past, pastSpent)}
    ${ben.length?`<div class="svben"><b>휴가 때 쓸 만한 내 카드 혜택</b>${ben.map(x=>`<div><span>${esc(x.cat)}</span><span>${esc(planName(x.b))}</span></div>`).join("")}
      <p class="ddnote">어차피 쓸 일이 있으면 이 카드로 내세요. 실적·한도 조건은 결제할 때 카드 추천에서 다시 계산해요.</p></div>`:""}
    ${leaveGrantsHtml(info, days)}`;
}
function bindLeave(){
  const upd=l=>{ saveLeave(l); svcChanged(); };
  // 달력: 붓 고르기 · 달 넘기기는 저장할 게 없어서 휴가 칸만 다시 그려요(renderSvcTab). 날짜 누르기는 저장까지
  document.querySelectorAll("[data-lvbrush]").forEach(b=>b.onclick=()=>{ lvBrush=b.dataset.lvbrush; renderSvcTab(); });
  const move=n=>{ const [y,m]=lvMonth.split("-").map(Number); lvMonth=iso(new Date(y,m-1+n,1,12)).slice(0,7); renderSvcTab(); };
  if($("lvPrev")) $("lvPrev").onclick=()=>move(-1);
  if($("lvNext")) $("lvNext").onclick=()=>move(1);
  // 확대·축소: 버튼, 전체 보기에서 달 누르기, 두 손가락 오므리기(→ 전체)·벌리기(→ 한 달), 컴퓨터는 Ctrl+휠(트랙패드 핀치)
  const zoom=(z, ym)=>{ if(ym) lvMonth=ym; if(lvZoom===z && !ym) return; lvZoom=z; renderSvcTab(); };
  document.querySelectorAll("[data-lvzoom]").forEach(b=>b.onclick=()=>zoom(b.dataset.lvzoom));
  document.querySelectorAll("[data-lvopen]").forEach(b=>b.onclick=()=>zoom("month", b.dataset.lvopen));
  const wrap=document.querySelector(".lvwrap");
  if(wrap){
    // 두 손가락 사이 거리가 처음보다 0.8배 아래로 줄면 축소, 1.25배 넘게 늘면 확대. 손을 뗄 때 한 번만 바꿔요
    let d0=0, ratio=1, at=null;
    const dist=t=>Math.hypot(t[0].clientX-t[1].clientX, t[0].clientY-t[1].clientY);
    wrap.addEventListener("touchstart", e=>{ if(e.touches.length===2){ d0=dist(e.touches); ratio=1;
      // 벌릴 때 어느 달로 들어갈지: 두 손가락 가운데에 있는 작은 달
      const x=(e.touches[0].clientX+e.touches[1].clientX)/2, y=(e.touches[0].clientY+e.touches[1].clientY)/2;
      const el=document.elementFromPoint(x,y); at=el && el.closest("[data-lvopen]") ? el.closest("[data-lvopen]").dataset.lvopen : null; } }, {passive:true});
    // 두 손가락일 때는 화면 전체가 확대되지 않게 막아요 (이 달력 안에서만)
    wrap.addEventListener("touchmove", e=>{ if(e.touches.length===2 && d0){ e.preventDefault(); ratio=dist(e.touches)/d0; } }, {passive:false});
    wrap.addEventListener("touchend", e=>{ if(!d0 || e.touches.length) return;
      const r=ratio; d0=0; ratio=1;
      if(r<0.8) zoom("all"); else if(r>1.25) zoom("month", lvZoom==="all" ? at : null); });
    wrap.addEventListener("wheel", e=>{ if(!e.ctrlKey) return; e.preventDefault();
      if(e.deltaY>0) zoom("all"); else if(e.deltaY<0){ const el=e.target.closest("[data-lvopen]"); zoom("month", el?el.dataset.lvopen:null); } }, {passive:false});
  }
  document.querySelectorAll("[data-lvday]").forEach(b=>b.onclick=()=>{
    const l=leaveState(), day=b.dataset.lvday, days={...l.days};
    if(lvBrush==="erase" || days[day]===lvBrush) delete days[day]; else days[day]=lvBrush;
    upd({...l, days});
  });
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
  return `<div class="svben lvbud"><b>💸 휴가비 예산</b>${line?`<p class="ddsub">${line}</p>`:""}
    <div class="svform"><label>휴가 한 번에 쓸 돈 (원)<input type="number" inputmode="numeric" step="10000" min="0" id="lvBudget" value="${budget||""}" placeholder="예: 200000"></label>
    <button type="button" class="ddok" id="lvBudgetSave">저장</button></div>
    <p class="ddnote">휴가 날짜에 가계부에 기록한 돈을 더해서 예산과 비교해요. 예산을 넘기면 💸 놓치면 손해 칸에서 알려 드려요.</p></div>`;
}

// ---------- 가계부 달력 일정 ----------
// 휴가 날마다 🏖️ 한 줄 ("연가 (2/5일째)"). 칸 배경색은 book.js가 leaveTypeOn으로 칠해요
function leaveEvents(ym){
  const out=[];
  for(const t of leaveTrips()){
    let i=0;
    for(let d=svcDate(t.from); iso(d)<=t.to; d.setDate(d.getDate()+1)){
      i++;
      if(iso(d).startsWith(ym)) out.push({day:iso(d), icon:"🏖️", text:`${leaveState().days[iso(d)]} (${i}/${t.days}일째)${iso(d)===t.to?" · 복귀":""}`});
    }
  }
  return out;
}
