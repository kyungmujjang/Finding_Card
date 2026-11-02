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
 *   - leaveEvents(ym)  : 가계부 달력 일정의 🏖️ 휴가 날
 *
 * 저장: S.leave = { grants:[{id, type, days, memo}], days:{"2026-11-20":"연가", …} }
 *   - grants: 받은 휴가. 연가 일수도 사람마다(군·복무 기간) 달라서 앱이 정하지 않고 직접 넣어요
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

// 달력 화면 상태 (저장 안 해요): 보고 있는 달, 고른 종류(붓). "erase"는 지우개
let lvMonth = null, lvBrush = "연가";

// 저장된 휴가 읽기. 예전 plans(시작~끝)가 있으면 날짜별로 풀어서 days에 합쳐요 (days에 이미 있는 날은 그대로)
function leaveState(){
  const l=S.leave||{}, days={...(l.days||{})};
  for(const p of l.plans||[]){
    if(!p.from) continue;
    for(let d=svcDate(p.from); iso(d)<=(p.to||p.from); d.setDate(d.getDate()+1)) if(!days[iso(d)]) days[iso(d)]=p.type||"기타";
  }
  return {grants:l.grants||[], days};
}
// 저장할 때는 새 모양으로만 (plans는 버려요. 이미 days로 옮겼으니까요)
function saveLeave(l){ S.leave={grants:l.grants, days:l.days}; }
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
  const {grants, days}=leaveState(), today_=iso(d);
  const types=[...new Set([...grants.map(g=>g.type), ...Object.values(days)])];
  const byType=LEAVE_TYPES.filter(t=>types.includes(t)).map(type=>{
    const granted=grants.filter(g=>g.type===type).reduce((s,g)=>s+(+g.days||0),0);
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
function leaveCalHtml(info, days){
  const first=iso(info.start).slice(0,7), last=iso(info.end).slice(0,7);
  const cur=iso(today()).slice(0,7);
  if(!lvMonth) lvMonth = cur<first ? first : cur>last ? last : cur;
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
  return `<div class="lvbrush swipe-no" role="radiogroup" aria-label="칠할 휴가 종류">
      ${kinds.map(k=>`<button type="button" role="radio" aria-checked="${lvBrush===k.type}" class="${lvBrush===k.type?"on":""}" data-lvbrush="${k.type}"><i style="background:${k.color}"></i>${k.type}</button>`).join("")}
      <button type="button" role="radio" aria-checked="${lvBrush==="erase"}" class="${lvBrush==="erase"?"on":""}" data-lvbrush="erase">🧽 지우개</button></div>
    <div class="mnav lvnav"><button type="button" id="lvPrev" aria-label="이전 달" ${lvMonth<=first?"disabled":""}>‹</button>
      <b>${y}년 ${m}월${n?` <small class="muted">${n}일</small>`:""}</b>
      <button type="button" id="lvNext" aria-label="다음 달" ${lvMonth>=last?"disabled":""}>›</button></div>
    <div class="lvcal swipe-no">${"일월화수목금토".split("").map(w=>`<span class="wd">${w}</span>`).join("")}${cells}</div>
    <p class="ddnote">종류를 고르고 날짜를 누르면 칠해져요. 같은 색을 다시 누르면 지워져요. 달력은 입대한 달부터 전역하는 달까지예요.</p>`;
}

// ---------- "군 생활" 탭의 휴가 칸 ----------
function leaveHtml(){
  const {grants, days}=leaveState(), L=leaveSummary(today()), info=svcInfo(today());
  const md=s=>{ const d=svcDate(s); return `${d.getMonth()+1}/${d.getDate()}`; };
  const typeSel=id=>`<select id="${id}">${leaveKindsFor(info, days).map(k=>`<option>${k.type}</option>`).join("")}</select>`;
  const headRight = L.now ? `<span class="ddd sm">휴가 중</span>` : L.next ? `<span class="ddd sm">${svcD(L.next.inDays)}</span>` : "";
  const sub = L.now ? `${esc(L.now.type)} ${md(L.now.from)}~${md(L.now.to)} · 잘 쉬고 오세요`
    : L.next ? `다음 휴가: ${esc(L.next.plan.type)} ${md(L.next.plan.from)}~${md(L.next.plan.to)} (${L.next.plan.days}일)`
    : grants.length ? "아직 칠한 휴가가 없어요. 아래 달력에서 날짜를 눌러 보세요." : "받은 휴가를 넣고 달력에 칠하면 남은 날을 세어 드려요.";
  // 다음(또는 지금) 휴가 날 기준 카드 혜택
  const lp=L.now||(L.next&&L.next.plan), ben=lp ? leaveBenefits(svcDate(lp.from)) : [];
  // 가장 최근에 다녀온 휴가에 쓴 돈 (가계부 기록 기준)
  const past=L.trips.filter(p=>p.to<iso(today())).pop(), pastSpent=past ? leaveSpent(past) : 0;
  return `<div class="ddh"><b>🏖️ 휴가</b>${headRight}</div>
    <p class="ddsub">${sub}</p>
    ${info?leaveCalHtml(info, days):""}
    ${L.byType.length?`<div class="ddlist">${L.byType.map(t=>`<div><span><i class="lvdot" style="background:${leaveColor(t.type)}"></i>${esc(t.type)} <small class="muted">${t.granted?`받음 ${t.granted}일 · `:""}씀 ${t.used}일${t.planned?` · 계획 ${t.planned}일`:""}</small></span>${t.granted
        ? `<span${t.left<0?' class="over"':""}>남은 ${t.left}일</span>`
        : `<span class="muted">칠한 날 ${t.used+t.planned}일</span>`}</div>`).join("")}
      ${L.granted?`<div><b>남은 휴가 합계</b><b>${L.left}일</b></div>`:`<p class="ddnote">아래 "받은 휴가 넣기"에 받은 일수를 넣으면 종류별로 남은 날을 세어 드려요.</p>`}</div>`:""}
    ${past&&pastSpent?`<p class="ddsub">지난 휴가(${md(past.from)}~${md(past.to)})에 쓴 돈 <b>${won(pastSpent)}원</b> · 가계부 기록 기준</p>`:""}
    ${ben.length?`<div class="svben"><b>휴가 때 쓸 만한 내 카드 혜택</b>${ben.map(x=>`<div><span>${esc(x.cat)}</span><span>${esc(planName(x.b))}</span></div>`).join("")}
      <p class="ddnote">어차피 쓸 일이 있으면 이 카드로 내세요. 실적·한도 조건은 결제할 때 카드 추천에서 다시 계산해요.</p></div>`:""}
    <details class="fold" data-key="lg-form"${grants.length?"":" open"}><summary>받은 휴가 넣기</summary>
      ${grants.length?`<div class="ddlist">${grants.map(g=>`<div><span><i class="lvdot" style="background:${leaveColor(g.type)}"></i>${esc(g.type)} ${g.days}일${g.memo?` <small class="muted">${esc(g.memo)}</small>`:""}</span><button type="button" class="ddx" data-lgdel="${g.id}">지우기</button></div>`).join("")}</div>`:""}
      <div class="svform">
      <label>종류${typeSel("lgType")}</label>
      <label>일수<input type="number" inputmode="numeric" min="1" id="lgDays" placeholder="예: 4"></label>
      <label>메모 <small>선택</small><input id="lgMemo" placeholder="예: 사격 포상"></label>
      <button type="button" class="ddok" id="lgAdd">넣기</button></div>
      <p class="ddnote">연가 일수는 군과 복무 기간마다 달라요. 부대에서 안내받은 일수를 넣어 주세요.</p></details>`;
}
function bindLeave(){
  const upd=l=>{ saveLeave(l); svcChanged(); };
  // 달력: 붓 고르기 · 달 넘기기는 저장할 게 없어서 휴가 칸만 다시 그려요(renderSvcTab). 날짜 누르기는 저장까지
  document.querySelectorAll("[data-lvbrush]").forEach(b=>b.onclick=()=>{ lvBrush=b.dataset.lvbrush; renderSvcTab(); });
  const move=n=>{ const [y,m]=lvMonth.split("-").map(Number); lvMonth=iso(new Date(y,m-1+n,1,12)).slice(0,7); renderSvcTab(); };
  if($("lvPrev")) $("lvPrev").onclick=()=>move(-1);
  if($("lvNext")) $("lvNext").onclick=()=>move(1);
  document.querySelectorAll("[data-lvday]").forEach(b=>b.onclick=()=>{
    const l=leaveState(), day=b.dataset.lvday, days={...l.days};
    if(lvBrush==="erase" || days[day]===lvBrush) delete days[day]; else days[day]=lvBrush;
    upd({...l, days});
  });
  if($("lgAdd")) $("lgAdd").onclick=()=>{
    const days=+$("lgDays").value; if(!(days>0)){ $("lgDays").focus(); return; }
    const l=leaveState(); upd({...l, grants:[...l.grants, {id:newId(), type:$("lgType").value, days, memo:$("lgMemo").value.trim()}]});
  };
  document.querySelectorAll("[data-lgdel]").forEach(b=>b.onclick=()=>{ const l=leaveState(); upd({...l, grants:l.grants.filter(g=>g.id!==b.dataset.lgdel)}); });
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
